import type { GameHost } from "@/activities/game";
import { recordSeconds } from "@/lib/game-kit/frame";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";
import { recordLine, recordText } from "@/lib/game-labels";

import { Controls } from "./controls";
import { farewell, WAVE_LINES } from "./farewell";
import { turned } from "./fit";
import { Fx } from "./fx";
import { Homing } from "./homing";
import { Hud } from "./hud";
import { makeLayout } from "./layout";
import { Painter } from "./paint";
import type { Dir } from "./room";
import { stride, xOf, yOf } from "./room";
import type { Run, RunEvent } from "./run";
import { advance, newRun, turn, wayOut } from "./run";

// 청소는 얘가 해요: 청소기는 혼자 가고, 손은 방향만 꺾는다. 판정은 run, 그리기는 paint, 여기는 둘을 잇고 틀에 알린다

/** ready: 첫 손짓을 기다린다 · play: 도는 중 · home: 깨고 충전대로 돌아가 눕는 중(끝 화면까지) */
type Phase = "ready" | "play" | "home";

/** 한 프레임에 흘리는 시간의 한도(ms) — 탭을 덮었다 돌아오면 청소기는 그 자리에 있고 시계만 흘러 있다 */
const MAX_FRAME_MS = 100;
/** 그려지는 청소기가 판정의 자리를 따라붙는 빠르기(1/초) — 꺾는 순간이 튀지 않는다 */
const GLIDE = 38;
/** 배우는 동안 이만큼(초) 서 있으면 어디로 밀지 귀띔한다 — 바로 미는 손에게는 뜨지 않는다 */
const HINT_AFTER = 0.7;
/** 박았을 때·양말을 먹었을 때 화면이 흔들리는 세기(px) */
const BONK_SHAKE = 4;
const SOCK_SHAKE = 6;

// 새 판: 판마다 다른 방과 먼지
function deal(isEndless: boolean): Run {
  const seed = Math.random() * 0x7fffffff,
    layout = makeLayout(seed);
  return newRun(layout, isEndless);
}

/** 게임 하나 */
export class Game {
  private readonly painter: Painter;
  private readonly hud: Hud;
  private readonly controls: Controls;
  private readonly sizer: ResizeObserver;
  private readonly fx = new Fx();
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
  private time = 0;
  private waveAge = 0;
  /** 판이 도는 동안 청소기가 서 있은 시간(초) */
  private stoodFor = 0;
  private raf = 0;
  private last = 0;
  private stopped = false;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly host: GameHost,
  ) {
    this.painter = new Painter(canvas);
    const parent = canvas.parentElement ?? document.body;
    // 소리는 에셋 단계에서 붙인다(game-kit 의 Sounds) — 지금은 단추만 있다
    this.hud = new Hud(parent, false, { onLeave: () => host.onLeave(), onMute: () => {} });
    this.hud.frame.setClock(0);
    this.sizer = new ResizeObserver(() => this.resize());
    this.sizer.observe(canvas);
    this.controls = new Controls(canvas, {
      onPress: () => this.press(),
      onSwipe: (dir) => this.push(dir),
    });
    this.resize();
    this.place();
  }

  /** 받을 것이 없으니 바로 돈다 */
  open() {
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.tick);
    this.host.onProgress(1);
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
  }

  private redeal(isEndless: boolean) {
    this.hud.frame.clear();
    this.hud.hush();
    this.fx.clear();
    this.run = deal(isEndless);
    this.homing = null;
    this.startedAt = null;
    this.waveAge = 0;
    this.hud.setCount(0, !isEndless);
    this.place();
  }

  private resize() {
    this.painter.resize();
    this.hud.stepAside(this.painter.isTurned);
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
    // 눕힌 화면에서는 방도 누워 있다 — 화면에서 민 쪽을 방의 쪽으로 바꾼다
    const inRoom = turned(dir, this.painter.isTurned),
      events = turn(this.run, inRoom);
    // 민 쪽은 그 순간 화살표로 답한다: 예약됐으면 꺾일 때까지 떠 있다
    this.fx.aimAt(inRoom, this.run.queued === inRoom);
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
    this.time += dt;
    this.waveAge += dt;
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
    this.fx.step(dt);
    this.glide(dt);
    this.painter.draw({
      run: this.run,
      robotX: this.robotX,
      robotY: this.robotY,
      time: this.time,
      waveAge: this.waveAge,
      isWaiting: this.phase === "ready",
      hint: this.hint(),
      sleep: this.homing?.sleep() ?? 0,
      fx: this.fx,
    });
  };

  // 귀띔할 쪽: 첫 묶음에서 멈칫도 없이 한참 서 있을 때만
  private hint(): Dir | null {
    const { run } = this,
      isLearning = run.wave === 0 && !run.isEndless && run.stunMs === 0;
    return isLearning && this.stoodFor >= HINT_AFTER ? wayOut(run) : null;
  }

  // 판정에서 일어난 일을 화면으로
  private react(events: RunEvent[]) {
    for (const event of events) {
      if (event.type === "eat") {
        this.fx.pop(event.cell);
        this.hud.setCount(event.eaten, !this.run.isEndless);
      }
      if (event.type === "go") this.fx.settle(event.dir, "taken");
      if (event.type === "drop") this.fx.settle(event.dir, "dropped");
      if (event.type === "bonk") this.thud("쿵", BONK_SHAKE);
      if (event.type === "sock") this.thud("켁", SOCK_SHAKE);
      // 벽이 답했다 — 화살표는 내린다(다시 밀어야 간다)
      if (event.type === "bonk" || event.type === "wall") this.fx.aim = null;
      if (event.type === "wave") {
        this.waveAge = 0;
        this.hud.say(WAVE_LINES[event.wave]);
      }
      if (event.type === "clear") this.finish();
    }
  }

  private thud(word: string, shake: number) {
    const x = xOf(this.run.at),
      y = yOf(this.run.at);
    this.fx.say(word, x, y);
    if (!REDUCED_MOTION) this.fx.shake(shake);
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
    this.fx.aim = null;
    if (!REDUCED_MOTION) this.fx.shine();
    this.homing = new Homing(this.run.layout.room, this.run.at);
    this.phase = "home";
    this.host.onClear({ seconds: this.record });
  }

  private goHome(dt: number) {
    const { homing } = this;
    if (!homing) return;
    for (const beat of homing.step(dt)) {
      if (beat === "docked") this.run.facing = "up";
      if (beat === "ending") this.showEnding();
      if (beat === "finished") this.host.onFinished();
    }
  }

  private showEnding() {
    const note = farewell(this.run),
      title = recordText(this.record),
      extra = recordLine(this.record, this.bestBefore) ?? "",
      fromY = this.painter.heightShare(this.run.layout.room.dock);
    this.hud.frame.showEnding(note, title, fromY, extra);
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
