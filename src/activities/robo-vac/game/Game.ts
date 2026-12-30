import type { GameHost } from "@/activities/game";
import { recordSeconds } from "@/lib/game-kit/frame";
import { MUTED_KEY } from "@/lib/game-kit/sound";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";
import { recordLine, recordText } from "@/lib/game-labels";
import { tallyLine } from "@/lib/game-words";

import { ballSpot } from "./ball";
import { Controls } from "./controls";
import type { Probe } from "./debug";
import { exposeProbe } from "./debug";
import type { Demo } from "./demo";
import { demoAt } from "./demo";
import { toRoom } from "./fit";
import { Homing } from "./homing";
import { Hud } from "./hud";
import { makeLayout } from "./layout";
import type { Dir } from "./room";
import { stride, xOf, yOf } from "./room";
import type { Run, RunEvent } from "./run";
import { advance, newRun, turn, wayOut } from "./run";
import type { View } from "./view";

// 청소는 얘가 해요: 내 아바타가 올라탄 청소기는 혼자 가고, 손은 방향만 꺾는다. 판정은 run, 그리기와 소리는 view(3D 무대), 여기는 둘을 잇고 틀에 알린다

/** ready: 첫 손짓을 기다린다 · play: 도는 중 · home: 깨고 충전대로 돌아가 눕는 중(끝 화면까지) */
type Phase = "ready" | "play" | "home";

/** 한 프레임에 흘리는 시간의 한도(ms) — 탭을 덮었다 돌아오면 청소기는 그 자리에 있고 시계만 흘러 있다 */
const MAX_FRAME_MS = 100;
/** 그려지는 청소기가 판정의 자리를 따라붙는 빠르기(1/초) — 꺾는 순간이 튀지 않는다 */
const GLIDE = 38;
/** 배우는 동안 이만큼(초) 서 있으면 어디로 밀지 귀띔한다 — 바로 미는 손에게는 뜨지 않는다 */
const HINT_AFTER = 0.7;
/** 끝 화면의 라임이 번지기 시작하는 높이(화면 높이의 %) — 끝 화면의 글자가 없는 아래쪽(작은 동그라미 안에 글자가 잘려 보이지 않게) */
const ENDING_FROM = 74;

/** 무대를 세우는 일: 받는 사이에 게임이 멈췄으면 null, 못 받으면 던진다 */
export type OpenView = (
  canvas: HTMLCanvasElement,
  host: GameHost,
  isStopped: () => boolean,
) => Promise<View | null>;

// 새 판: 판마다 다른 방과 먼지
function deal(isEndless: boolean): Run {
  const seed = Math.random() * 0x7fffffff,
    layout = makeLayout(seed);
  return newRun(layout, isEndless);
}

// 소리 단추의 처음 모습: refresh 가 기억해 둔 끄기(소리판은 무대와 같이 나중에 선다)
function wasMuted(): boolean {
  try {
    return localStorage.getItem(MUTED_KEY) === "1";
  } catch {
    return false;
  }
}

/** 게임 하나 */
export class Game {
  private view: View | null = null;
  private readonly hud: Hud;
  private readonly controls: Controls;
  private readonly sizer: ResizeObserver;
  private hideProbe: () => void = () => {};
  private run: Run = deal(false);
  private homing: Homing | null = null;
  private phase: Phase = "ready";
  private startedAt: number | null = null;
  /** 이번에 깬 기록(초)과, 그 전까지의 내 최고 */
  private record = 0;
  private bestBefore: number | undefined;
  /** 그려지는 청소기의 자리(칸 단위, 소수) */
  private robotX = 0;
  private robotY = 0;
  /** 첫 손짓을 기다린 시간(초) — 시연이 이 시계로 돈다 */
  private waited = 0;
  /** 판이 도는 동안 청소기가 서 있은 시간(초) */
  private stoodFor = 0;
  private raf = 0;
  private last = 0;
  private stopped = false;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly host: GameHost,
  ) {
    const parent = canvas.parentElement ?? document.body;
    const isMuted = wasMuted();
    this.hud = new Hud(parent, isMuted, {
      onLeave: () => host.onLeave(),
      onMute: (isMuted) => this.view?.setMuted(isMuted),
    });
    this.hud.frame.setClock(0);
    this.sizer = new ResizeObserver(() => this.resize());
    this.sizer.observe(canvas);
    this.controls = new Controls(canvas, {
      onPress: () => this.press(),
      onSwipe: (dir) => this.push(dir),
    });
    this.place();
  }

  /** 내 아바타를 받아 무대를 세우고 돈다 */
  async open(openView: OpenView) {
    try {
      const view = await openView(this.canvas, this.host, () => this.stopped);
      if (!view || this.stopped) {
        view?.dispose();
        return;
      }
      this.view = view;
      view.deal(this.run);
      this.resize();
      this.hideProbe = exposeProbe(() => this.probe());
      this.last = performance.now();
      this.raf = requestAnimationFrame(this.tick);
      this.host.onProgress(1);
    } catch (err) {
      console.error("robo-vac", err);
      if (!this.stopped) this.host.onFail();
    }
  }

  /** 한 번 더: 새 방, 새 먼지 */
  playAgain() {
    this.redeal(false);
    this.phase = "ready";
    this.hud.frame.setClock(0);
    this.hud.frame.showTip(true);
  }

  /** 박스를 닫고 계속 논다: 시계 없이 끝없이 */
  keepPlaying() {
    this.redeal(true);
    this.phase = "play";
    this.hud.frame.setClock(null);
    this.hud.frame.showTip(false);
  }

  /** 멈추고 만든 것을 모두 치운다 */
  stop() {
    this.stopped = true;
    cancelAnimationFrame(this.raf);
    this.sizer.disconnect();
    this.controls.dispose();
    this.hud.dispose();
    this.hideProbe();
    this.view?.dispose();
  }

  private redeal(isEndless: boolean) {
    this.hud.frame.clear();
    this.hud.hush();
    this.run = deal(isEndless);
    this.homing = null;
    this.startedAt = null;
    this.waited = 0;
    this.hud.setCount(0, !isEndless);
    this.view?.deal(this.run);
    this.place();
  }

  private resize() {
    this.view?.resize();
    this.hud.stepAside(this.view?.isTurned ?? false);
  }

  // 그려지는 청소기를 판정의 자리에 바로 놓는다
  private place() {
    this.robotX = xOf(this.run.at);
    this.robotY = yOf(this.run.at);
  }

  private press() {
    // 깬 적 있는 사람은 끝 장면을 기다리지 않는다: 누르면 끝 화면으로, 한 번 더 누르면 박스로
    if (this.phase === "home" && this.bestBefore !== undefined) this.homing?.skip();
  }

  private push(dir: Dir) {
    if (this.phase === "ready") {
      // 시계는 첫 손짓부터 — 그때 틀에 판이 시작됐다고 알린다
      this.startedAt = performance.now();
      this.host.onRound();
      this.phase = "play";
      this.hud.frame.showTip(false);
    }
    if (this.phase !== "play") return;
    // 눕힌 화면은 방을 옆에서 본다 — 화면에서 민 쪽을 방의 쪽으로 바꾼다
    const inRoom = toRoom(dir, this.view?.isTurned ?? false),
      events = turn(this.run, inRoom);
    // 민 쪽은 그 순간 화살표와 탄 사람의 몸으로 답한다: 예약됐으면 꺾일 때까지 떠 있다
    this.view?.pushed(inRoom, this.run.queued === inRoom);
    this.react(events);
  }

  private readonly tick = (now: number) => {
    if (this.stopped) return;
    this.raf = requestAnimationFrame(this.tick);
    const since = now - this.last,
      passed = Math.max(since, 0),
      ms = Math.min(passed, MAX_FRAME_MS),
      dt = ms / 1000;
    this.last = now;
    this.waited = this.phase === "ready" ? this.waited + dt : 0;
    if (this.phase === "play") {
      const events = advance(this.run, ms);
      this.react(events);
    }
    // 시계는 벽시계로 흐른다(화면이 멈췄던 동안도 센다)
    if (this.phase === "play" && this.startedAt !== null) {
      const seconds = (performance.now() - this.startedAt) / 1000;
      this.hud.frame.setClock(seconds);
    }
    if (this.phase === "home") this.goHome(dt);
    this.stoodFor = this.phase === "play" && this.run.dir === null ? this.stoodFor + dt : 0;
    this.glide(dt);
    this.guide();
    const demo = this.demo();
    this.hud.showFinger(demo, this.view?.isTurned ?? false);
    this.view?.draw({
      dt,
      run: this.run,
      robotX: this.robotX,
      robotY: this.robotY,
      demo,
      hint: this.hint(),
      sleep: this.homing?.sleep() ?? 0,
      zoom: REDUCED_MOTION ? 0 : (this.homing?.zoom() ?? 0),
    });
  };

  // 첫 손짓을 기다리는 동안의 시연
  private demo(): Demo | null {
    if (this.phase !== "ready") return null;
    return demoAt(this.run.layout.room, this.waited);
  }

  // 가장 가까운 먼지가 화면 밖이면 가장자리에서 그쪽을 가리킨다(따라가는 화면은 방을 다 담지 않는다)
  private guide() {
    const { run, view } = this;
    if (!view || this.phase !== "play") {
      this.hud.pointTo(null);
      return;
    }
    let nearest: number | null = null,
      least = Infinity;
    for (const cell of run.dust) {
      const dx = xOf(cell) - this.robotX,
        dy = yOf(cell) - this.robotY,
        far = Math.hypot(dx, dy);
      if (far < least) [nearest, least] = [cell, far];
    }
    if (nearest === null) {
      this.hud.pointTo(null);
      return;
    }
    const x = xOf(nearest),
      y = yOf(nearest),
      spot = view.screenOf(x, y);
    this.hud.pointTo(spot);
  }

  // 귀띔할 쪽: 첫 묶음에서 멈칫도 없이 한참 서 있을 때만
  private hint(): Dir | null {
    const { run } = this,
      isLearning = run.wave === 0 && !run.isEndless && run.stunMs === 0;
    return isLearning && this.stoodFor >= HINT_AFTER ? wayOut(run) : null;
  }

  // 판정에서 일어난 일을 화면으로
  private react(events: RunEvent[]) {
    for (const event of events) {
      this.view?.react(event, this.run);
      if (event.type === "eat") this.hud.setCount(event.eaten, !this.run.isEndless);
      if (event.type === "wave") this.hud.say(`WAVE ${event.wave + 1}`);
      if (event.type === "clear") this.finish();
    }
  }

  // 50개째를 먹은 순간이 깬 순간이다. run 이 한 번만 알리므로 여기도 한 번만 온다
  private finish() {
    const started = this.startedAt ?? performance.now(),
      elapsed = performance.now() - started;
    this.startedAt = null;
    this.record = recordSeconds(elapsed);
    // onClear 가 이번 기록을 적기 전에, 그 전까지의 최고를 읽어 둔다
    this.bestBefore = this.host.best();
    this.hud.frame.setClock(this.record);
    this.hud.hush();
    this.homing = new Homing(this.run.layout.room, this.run.at);
    this.phase = "home";
    const note = this.tally();
    this.host.onClear({ seconds: this.record, note });
  }

  private goHome(dt: number) {
    const { homing } = this;
    if (!homing) return;
    for (const beat of homing.step(dt)) {
      // 충전대에 들어가면 방 쪽으로 돌아앉아 잔다
      if (beat === "docked") this.run.facing = toRoom("down", this.view?.isTurned ?? false);
      if (beat === "ending") this.showEnding();
      if (beat === "finished") {
        // 틀이 박스 화면을 얹는다 — 그 위로 비치지 않게 거둔다
        this.host.onFinished();
      }
    }
  }

  // 가구에 박은 것과 먹어 버린 양말을 같이 센다
  private tally(): string {
    const { bonks, socksEaten } = this.run;
    const misses = bonks + socksEaten;
    return tallyLine({ misses });
  }

  private showEnding() {
    const note = this.tally(),
      title = recordText(this.record),
      extra = recordLine(this.record, this.bestBefore) ?? "";
    this.hud.frame.showEnding(note, title, ENDING_FROM, extra);
  }

  // 화면에 보이는 것만 내준다(시험 창구)
  private probe(): Probe {
    const { run } = this,
      ball = run.ball ? { ...ballSpot(run.ball), dir: run.ball.dir } : null;
    const view = this.view,
      cells = run.layout.room.blocked.map((_, cell) => view?.screenOf(xOf(cell), yOf(cell)));
    return {
      robot: { x: this.robotX, y: this.robotY },
      blocked: run.layout.room.blocked,
      dust: [...run.dust],
      socks: [...run.socks, ...run.falling],
      ball,
      eaten: run.eaten,
      isCleared: run.isCleared,
      isTurned: view?.isTurned ?? false,
      robotAt: view?.screenOf(this.robotX, this.robotY) ?? null,
      cellAt: cells.map((spot) => spot ?? null),
    };
  }

  // 그려지는 청소기가 판정의 자리를 따라붙는다. 끝 장면에서는 충전대로 가는 길을 따른다
  private glide(dt: number) {
    const home = this.phase === "home" ? this.homing?.spot() : undefined;
    const { run } = this,
      [dx, dy] = run.dir === null ? [0, 0] : stride(run.dir),
      wantX = home?.x ?? xOf(run.at) + dx * run.progress,
      wantY = home?.y ?? yOf(run.at) + dy * run.progress,
      step = dt * GLIDE,
      pull = Math.min(1, step);
    this.robotX += (wantX - this.robotX) * pull;
    this.robotY += (wantY - this.robotY) * pull;
  }
}
