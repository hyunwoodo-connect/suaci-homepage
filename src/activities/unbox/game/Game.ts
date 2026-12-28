import type { GameHost } from "@/activities/game";
import { recordSeconds } from "@/lib/game-kit/frame";
import { Sounds } from "@/lib/game-kit/sound";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";
import { recordLine, recordText } from "@/lib/game-labels";

import { SOUNDS } from "./assets";
import type { Fx } from "./fx";
import { burstOpen, freshFx, hopOver, regrip, scratch, stepFx, stickBack } from "./fx";
import { Hud } from "./hud";
import type { Layout } from "./layout";
import { layOut, wordAt } from "./layout";
import { Painter } from "./paint";
import type { Outcome, Round } from "./round";
import { drag, isShortOfSticker, lift, press, startRound } from "./round";
import { GOAL } from "./tapes";
import { boxWord, OPENING, punchline, RING_TIP, RUSH_SLIP, slipWord, STICKER_SLIP } from "./words";

// 택배 왔다: 테이프를 선 따라 그어 상자 열 개를 뜯는다.
// 판정은 round, 자리는 layout, 그리기는 paint, 흔적은 fx, 글자는 hud 가 한다. 여기서는 손과 한 판의 흐름을 잡는다

/** 한 프레임은 길어도 이만큼(초) — 다른 탭에 다녀와도 흔적이 한꺼번에 흐르지 않게(시계는 벽시계라 그대로 흐른다) */
const MAX_STEP = 0.05;
/** 손짓 시연: 긋는 시간(초) · 다 긋고 쉬는 시간(초) */
const DEMO_DRAW = 1.1,
  DEMO_REST = 0.6,
  DEMO_LAP = DEMO_DRAW + DEMO_REST;
/** 끝 연출: 뜯은 것들이 들썩이다가(SHOW_AT 초) 끝 화면이 뜨고, 그 뒤 SHOWN 초에 박스로 넘어간다 */
const SHOW_AT = 1.3,
  SHOWN_SECONDS = 2.4;
/** 끝 화면이 뜰 때 꺼낸 물건들이 글을 비켜 제자리로 옮겨 가는 시간(초) */
const RISE_SECONDS = 0.5;
/** 깬 순간부터 이만큼(초)은 눌러도 넘어가지 않는다 — 마지막을 긋던 손이 다시 닿은 것은 넘기는 손짓이 아니다 */
const SKIP_FROM = 0.8;

/** 무엇을 하는 중: 첫 손길 기다리기 · 뜯기 · 깨고 나서 */
type Phase = "ready" | "play" | "ending";

/** 떨림(되는 기기만) */
function buzz(pattern: number | number[]) {
  if (typeof navigator.vibrate === "function") navigator.vibrate(pattern);
}

/** 택배 왔다 */
export class Game {
  private readonly sounds = new Sounds(SOUNDS);
  private readonly hud: Hud;
  private readonly painter: Painter;
  private readonly sizer: ResizeObserver;
  private round: Round = startRound(1);
  private fx: Fx = freshFx();
  private layout: Layout = layOut(1, 1);
  private phase: Phase = "ready";
  private phaseTime = 0;
  private time = 0;
  private isGoalOn = true;
  /** 처음 칼을 쥔 때(performance.now). 시계가 꺼져 있으면 null. 기록은 벽시계로 잰다 — 화면을 떠난 시간도 흐른다 */
  private startedAt: number | null = null;
  /** 누른 손가락이 마지막으로 있던 자리(px) */
  private lastX = 0;
  private lastY = 0;
  private isEndingShown = false;
  /** "고리까지 가서 떼"를 이 판에 이미 말했나 — 한 번만 말한다 */
  private hasToldRing = false;
  /** 끝 화면이 뜬 때(끝 연출이 시작되고 지난 초) */
  private shownAt = 0;
  private endNote = "";
  private endTitle = "";
  private endExtra = "";
  private raf = 0;
  private last = 0;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly host: GameHost,
  ) {
    const parent = canvas.parentElement ?? document.body,
      { sounds } = this;
    this.hud = new Hud(parent, GOAL, sounds.isMuted, {
      onLeave: () => host.onLeave(),
      onMute: (isMuted) => sounds.setMuted(isMuted),
    });
    this.painter = new Painter(canvas, this.hud.top);
    // 긋는 동안 화면이 같이 밀리지 않게
    canvas.style.touchAction = "none";
    canvas.addEventListener("pointerdown", this.onDown);
    canvas.addEventListener("pointermove", this.onMove);
    canvas.addEventListener("pointerup", this.onUp);
    canvas.addEventListener("pointercancel", this.onUp);
    this.sizer = new ResizeObserver(() => this.resize());
    this.sizer.observe(canvas);
  }

  /** 받을 것이 없으니 바로 첫 프레임을 그리고 시작 단추를 연다 */
  open() {
    this.fresh();
    this.resize();
    this.hud.frame.setClock(0);
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.tick);
    this.host.onProgress(1);
  }

  /** 한 번 더: 열 개를 처음부터 */
  playAgain() {
    this.isGoalOn = true;
    this.fresh();
    this.hud.frame.setClock(0);
    this.hud.frame.showTip(true);
  }

  /** 박스를 닫고 계속 논다: 목표도 시계도 없이 상자가 끝없이 온다 */
  keepPlaying() {
    this.isGoalOn = false;
    this.fresh();
    this.hud.frame.setClock(null);
    this.hud.frame.showTip(false);
    this.go("play");
  }

  /** 멈추고 만든 것을 모두 치운다 */
  stop() {
    cancelAnimationFrame(this.raf);
    this.sizer.disconnect();
    const { canvas } = this;
    canvas.removeEventListener("pointerdown", this.onDown);
    canvas.removeEventListener("pointermove", this.onMove);
    canvas.removeEventListener("pointerup", this.onUp);
    canvas.removeEventListener("pointercancel", this.onUp);
    this.hud.dispose();
    this.sounds.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  // 새 판: 테이프가 놓이는 모양을 새로 뽑는다
  private fresh() {
    const pick = Math.random() * 0x7fffffff,
      seed = Math.floor(pick),
      // 목표 없이 계속 놀 때는 열 개를 뜯은 뒤의 상자부터 — 배우는 상자는 다시 나오지 않는다
      from = this.isGoalOn ? 0 : GOAL;
    this.round = startRound(seed, from);
    this.fx = freshFx();
    this.startedAt = null;
    this.isEndingShown = false;
    this.hasToldRing = false;
    this.hud.frame.clear();
    this.go("ready");
    this.greet();
  }

  // 첫 상자 위의 한마디(목표를 세는 판만): 처음 칼을 쥘 때까지 떠 있다
  private greet() {
    this.hud.hush();
    if (this.phase !== "ready" || !this.isGoalOn) return;
    const spot = wordAt(this.layout, this.canvas.clientWidth);
    this.hud.say(OPENING, spot, true);
  }

  private go(phase: Phase) {
    this.phase = phase;
    this.phaseTime = 0;
  }

  private resize() {
    const { width, height } = this.painter.resize();
    this.layout = layOut(width, height);
    this.hud.stepAside(this.layout.isLow);
    this.greet();
    this.paint();
  }

  private readonly tick = (now: number) => {
    const elapsed = (now - this.last) / 1000,
      dt = Math.min(elapsed, MAX_STEP);
    this.last = now;
    this.time += dt;
    this.phaseTime += dt;
    stepFx(this.fx, dt);
    if (this.phase === "ending") this.end();
    if (this.isGoalOn && this.startedAt !== null) {
      const seconds = (performance.now() - this.startedAt) / 1000;
      this.hud.frame.setClock(seconds);
    }
    this.paint();
    this.raf = requestAnimationFrame(this.tick);
  };

  private readonly onDown = (e: PointerEvent) => {
    if (this.phase === "ending") {
      this.skip();
      return;
    }
    const at = e.timeStamp / 1000;
    if (!press(this.round, e.pointerId, at)) return;
    regrip(this.fx);
    this.lastX = e.clientX;
    this.lastY = e.clientY;
    if (this.canvas.hasPointerCapture?.(e.pointerId) === false)
      this.canvas.setPointerCapture(e.pointerId);
    if (this.phase === "ready") this.begin();
  };

  private readonly onMove = (e: PointerEvent) => {
    if (this.round.finger !== e.pointerId || this.phase !== "play") return;
    // 브라우저가 한 프레임에 묶어 준 움직임을 풀어서 본다 — 모서리를 돈 손의 길이 그대로 들어온다
    const packed = e.getCoalescedEvents?.() ?? [],
      moves = packed.length > 0 ? packed : [e];
    for (const move of moves) {
      const dx = (move.clientX - this.lastX) / this.layout.scale,
        dy = (move.clientY - this.lastY) / this.layout.scale,
        // 손길이 온 때로 빠르기를 잰다 — 화면이 끊겨 늦게 받아도 손이 움직인 때 그대로다
        at = move.timeStamp / 1000;
      this.lastX = move.clientX;
      this.lastY = move.clientY;
      const before = this.round.tape,
        out = drag(this.round, e.pointerId, dx, dy, at);
      this.react(out, before);
      if (out === "slip" || out === "open" || out === "clear") break;
    }
  };

  private readonly onUp = (e: PointerEvent) => {
    const { round, fx } = this,
      { tape, cut } = round,
      isShort = round.knife !== null && isShortOfSticker(tape, cut),
      isHop = lift(round, e.pointerId);
    if (isHop) {
      hopOver(fx);
      buzz(10);
      return;
    }
    if (round.cut < cut) stickBack(fx, round.cut, cut);
    if (!isShort || this.hasToldRing || this.phase !== "play") return;
    this.hasToldRing = true;
    this.sayAbove(RING_TIP);
  };

  // 처음 칼을 쥐었다: 시계를 켠다
  private begin() {
    this.startedAt = performance.now();
    this.host.onRound();
    this.go("play");
    this.hud.frame.showTip(false);
    this.hud.hush();
  }

  // 판정의 결과에 화면이 답한다
  private react(out: Outcome, before: Round["tape"]) {
    const { round, fx, hud } = this;
    if (out === "close") fx.close = 1;
    if (out === "slip") {
      const spot = round.slipAt ?? { x: 0, y: 0 },
        said = { sticker: STICKER_SLIP, rush: RUSH_SLIP, edge: slipWord(round.slips) },
        word = said[round.slipCause ?? "edge"];
      fx.restick = null;
      scratch(fx, spot, !REDUCED_MOTION);
      buzz([30, 40, 30]);
      this.sayAbove(word);
    }
    if (out === "open" || out === "clear") {
      const slot = round.opened - 1;
      burstOpen(fx, before, slot);
      buzz(12);
      const word = this.isGoalOn ? boxWord(round.opened) : null;
      if (word) this.sayAbove(word);
      else hud.hush();
    }
    if (out === "clear" && this.isGoalOn) this.finish();
  }

  // 상자 곁에 한마디(세운 폰은 바로 위, 눕힌 폰은 왼쪽 빈 데)
  private sayAbove(word: string) {
    const spot = wordAt(this.layout, this.canvas.clientWidth);
    this.hud.say(word, spot);
  }

  // 깼다: 시계를 멈추고 알린다. 끝 화면에 쓸 글은 이때 정해 둔다(onClear 가 이번 기록을 적기 전에 내 최고를 읽는다)
  private finish() {
    const started = this.startedAt ?? performance.now(),
      elapsed = performance.now() - started,
      seconds = recordSeconds(elapsed),
      before = this.host.best();
    this.startedAt = null;
    this.go("ending");
    this.endNote = punchline(this.round.slips, this.round.slipsBy);
    this.endTitle = recordText(seconds);
    this.endExtra = recordLine(seconds, before) ?? "";
    this.hud.frame.setClock(seconds);
    this.fx.party = 0.001;
    buzz(80);
    this.host.onClear({ seconds });
  }

  // 끝 연출: 뜯은 것들이 들썩이고 → 끝 화면 → 박스
  private end() {
    if (!this.isEndingShown && this.phaseTime >= SHOW_AT) {
      this.isEndingShown = true;
      this.shownAt = this.phaseTime;
      const { boxY, size } = this.layout,
        middle = boxY + size / 2,
        fromY = (middle / this.canvas.clientHeight) * 100;
      this.hud.hush();
      this.hud.frame.showEnding(this.endNote, this.endTitle, fromY, this.endExtra);
      this.hud.frame.after(SHOWN_SECONDS * 1000, () => this.host.onFinished());
    }
  }

  // 끝 연출을 눌러 넘긴다(끝 화면이 뜨기 전에만 — 끝 화면은 기록을 읽을 틈이라 그대로 둔다)
  private skip() {
    if (this.phaseTime < SKIP_FROM) return;
    this.phaseTime = Math.max(this.phaseTime, SHOW_AT);
  }

  private paint() {
    const { round, layout, fx, time, isGoalOn } = this;
    const opened = isGoalOn ? round.opened : round.opened - GOAL;
    this.hud.setOpened(opened, isGoalOn);
    this.painter.draw({
      round,
      layout,
      fx,
      demo: this.demoAlong(),
      isDemoDown: this.phaseTime % DEMO_LAP < DEMO_DRAW,
      rise: this.riseOf(),
      time,
      isGoalOn,
      isDone: this.phase === "ending",
      isCalm: REDUCED_MOTION,
    });
  }

  // 시작 전의 손짓 시연: 첫 테이프를 처음부터 끝까지 긋고, 잠깐 쉬고, 다시
  private demoAlong(): number | null {
    if (this.phase !== "ready") return null;
    const { total } = this.round.tape.line,
      lap = this.phaseTime % DEMO_LAP,
      drawn = lap / DEMO_DRAW,
      ratio = Math.min(1, drawn),
      eased = ratio * ratio * (3 - 2 * ratio);
    return total * eased;
  }

  // 끝 화면이 뜬 뒤 꺼낸 물건들이 제자리로 옮겨 간 만큼(0..1)
  private riseOf(): number {
    if (!this.isEndingShown) return 0;
    const spent = (this.phaseTime - this.shownAt) / RISE_SECONDS,
      ratio = Math.min(1, spent);
    return REDUCED_MOTION ? 1 : ratio * ratio * (3 - 2 * ratio);
  }
}
