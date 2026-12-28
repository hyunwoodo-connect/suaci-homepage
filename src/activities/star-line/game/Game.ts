import type { GameHost } from "@/activities/game";
import { recordSeconds } from "@/lib/game-kit/frame";
import { isOnTop } from "@/lib/game-kit/input";
import { Sounds } from "@/lib/game-kit/sound";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";
import { recordLine, recordText } from "@/lib/game-labels";

import { SOUNDS } from "./assets";
import { Hud } from "./hud";
import type { Dust } from "./paint";
import {
  paintBed,
  paintCross,
  paintGhost,
  paintNight,
  paintRubber,
  paintSky,
  paintStreak,
  scatterDust,
} from "./paint";
import { pick } from "./rng";
import type { Round, Stroke } from "./round";
import {
  GOAL,
  HINT_AFTER,
  NEXT_MS,
  SLIP_MS,
  drag,
  goOn,
  isCleared,
  isHinting,
  lift,
  press,
  startRound,
} from "./round";
import type { Point, Sky } from "./sky";
import { STAGES } from "./sky";
import type { View } from "./view";
import { fitView, skyAngle, toScreen, toSky } from "./view";
import {
  HINT_WORD,
  NO_HINT_WORD,
  REFUSED_WORD,
  SLIP_WORDS,
  SPIN_WORD,
  farewell,
  namedWord,
  shuffleNames,
} from "./words";

// 별 보러 갈래: 별을 누른 채 선을 따라 이어 별자리를 한 번에 그린다. 여덟을 그리면 깬다.
// 판정은 round, 별자리 짓기는 sky, 그리기는 paint, 글자는 hud 가 한다. 여기서는 손가락을 받아 한 판의 흐름을 잡는다

/** 시연 한 바퀴의 길이(ms)와 그 안의 때(0..1): 누른다 · 다 그었다 */
const DEMO_MS = 2600,
  DEMO_PRESS = 0.14,
  DEMO_DONE = 0.8;
/** 다 그린 별자리가 번쩍이며 퍼지는 시간(ms) */
const FLASH_MS = 520;
/** 끝 연출(초): 돗자리가 올라오고(BED) 별똥별이 지나가고(STREAK) 끝 화면이 뜨고(SHOW) 박스로 넘어간다(SHOWN 뒤) */
const BED_AT = 0.25,
  BED_SECONDS = 0.7,
  STREAK_AT = 0.7,
  STREAK_SECONDS = 0.8,
  SHOW_AT = 1.9,
  SHOWN_SECONDS = 2.2;
/** 깬 순간부터 이만큼(초)은 눌러도 넘어가지 않는다 — 긋던 손에 끝 장면이 날아가지 않게 */
const SKIP_FROM = 0.8;
/** 끝 화면이 번져 나오는 자리(화면 높이의 %) — 돗자리 */
const ENDING_FROM = 92;
/** 배경 잔별의 수 */
const DUST = 46;
/** 선을 그었을 때·틀렸을 때의 떨림(ms) */
const BUZZ_LINE = 8,
  BUZZ_SLIP = 40;

/** 무엇을 하는 중: 첫 손길 기다리기 · 놀기 · 깨고 나서 */
type Phase = "ready" | "play" | "ending";

/** 틀려서 떨어지는 선들 */
interface Fall {
  taken: boolean[];
  star: number | null;
  at: number;
}

/** 다 그려서 번쩍이는 별자리 */
interface Flash {
  sky: Sky;
  view: View;
  at: number;
}

/** 별 보러 갈래 */
export class Game {
  private readonly ctx: CanvasRenderingContext2D | null;
  private readonly sounds = new Sounds(SOUNDS);
  private readonly hud: Hud;
  private readonly sizer: ResizeObserver;
  private round: Round;
  private names: string[] = [];
  private phase: Phase = "ready";
  private isGoalOn = true;
  /** 첫 별을 누른 때(performance.now). 기록은 벽시계로 잰다 — 화면을 떠난 시간도 흐른다 */
  private startedAt: number | null = null;
  private width = 0;
  private height = 0;
  private base: View = fitView(1, 1);
  private dust: Dust[] = [];
  /** 긋는 손가락의 화면 자리와, 마지막으로 판정에 넘긴 자리(별자리 단위) */
  private fingerAt: Point | null = null;
  private lastSky: Point | null = null;
  private fall: Fall | null = null;
  private flash: Flash | null = null;
  private clearedAt = 0;
  /** 끝 연출의 어디까지 왔나: 0 장면 · 1 끝 화면 · 2 넘어갔다 */
  private endStep = 0;
  private endNote = "";
  private endTitle = "";
  private endExtra = "";
  private raf = 0;
  private stopped = false;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly host: GameHost,
  ) {
    this.ctx = canvas.getContext("2d");
    const parent = canvas.parentElement ?? document.body;
    this.hud = new Hud(parent, this.sounds.isMuted, {
      onLeave: () => host.onLeave(),
      onMute: (isMuted) => this.sounds.setMuted(isMuted),
    });
    this.round = this.fresh();
    // 긋는 동안 화면이 같이 밀리지 않게
    canvas.style.touchAction = "none";
    canvas.addEventListener("pointerdown", this.onDown);
    canvas.addEventListener("pointermove", this.onMove);
    canvas.addEventListener("pointerup", this.onUp);
    canvas.addEventListener("pointercancel", this.onUp);
    this.sizer = new ResizeObserver(() => this.resize());
    this.sizer.observe(canvas);
    this.resize();
    this.raf = requestAnimationFrame(this.tick);
    host.onProgress(1);
  }

  /** 한 번 더: 새 판을 깔고 첫 손길을 기다린다 */
  playAgain() {
    this.hud.frame.clear();
    this.isGoalOn = true;
    this.round = this.fresh();
  }

  /** 박스를 닫고 목표 없이 계속 논다 */
  keepPlaying() {
    const now = performance.now();
    this.hud.frame.clear();
    this.isGoalOn = false;
    this.phase = "play";
    goOn(this.round, now);
    this.hud.frame.setClock(null);
    this.hud.setDone(this.round.done, null);
  }

  /** 멈추고 만든 것을 치운다 */
  stop() {
    const { canvas } = this;
    this.stopped = true;
    cancelAnimationFrame(this.raf);
    this.sizer.disconnect();
    canvas.removeEventListener("pointerdown", this.onDown);
    canvas.removeEventListener("pointermove", this.onMove);
    canvas.removeEventListener("pointerup", this.onUp);
    canvas.removeEventListener("pointercancel", this.onUp);
    this.hud.dispose();
    this.sounds.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  // 새 판: 별자리와 이름을 새로 섞고 시계를 0 으로
  private fresh(): Round {
    const now = performance.now(),
      round = startRound(Math.random, now);
    this.names = shuffleNames(Math.random);
    this.phase = "ready";
    this.startedAt = null;
    this.fingerAt = null;
    this.lastSky = null;
    this.fall = null;
    this.flash = null;
    this.endStep = 0;
    this.hud.quiet();
    this.hud.frame.setClock(0);
    this.hud.frame.showTip(true);
    this.hud.setDone(0, GOAL);
    return round;
  }

  private resize() {
    const { canvas, ctx } = this;
    const width = canvas.clientWidth,
      height = canvas.clientHeight,
      ratio = Math.min(window.devicePixelRatio || 1, 3);
    if (width === 0 || height === 0) return;
    this.width = width;
    this.height = height;
    const pixelsWide = width * ratio,
      pixelsHigh = height * ratio;
    canvas.width = Math.round(pixelsWide);
    canvas.height = Math.round(pixelsHigh);
    ctx?.setTransform(ratio, 0, 0, ratio, 0, 0);
    this.base = fitView(width, height);
    this.dust = scatterDust(DUST);
    this.hud.stepAside(height < width);
  }

  // 지금 별자리가 놓인 자리(하늘이 돈 만큼 돌아가 있다)
  private view(now: number): View {
    const { round } = this,
      spin = STAGES[round.stage].spin,
      since = now - round.openedAt,
      angle = skyAngle(spin, since);
    return { ...this.base, angle };
  }

  private spot(e: PointerEvent): Point {
    const box = this.canvas.getBoundingClientRect();
    return { x: e.clientX - box.left, y: e.clientY - box.top };
  }

  private readonly onDown = (e: PointerEvent) => {
    if (!isOnTop(this.canvas)) return;
    const now = performance.now();
    if (this.phase === "ending") return this.skip(now);
    const at = this.spot(e),
      view = this.view(now),
      sky = toSky(view, at.x, at.y),
      result = press(this.round, e.pointerId, sky, now);
    if (result === "refused") this.hud.say(REFUSED_WORD);
    if (result !== "start") return;
    this.canvas.setPointerCapture(e.pointerId);
    this.fingerAt = at;
    this.lastSky = sky;
    this.hud.frame.showTip(false);
    if (this.phase === "ready") this.begin(now);
  };

  private readonly onMove = (e: PointerEvent) => {
    if (e.pointerId !== this.round.finger) return;
    this.fingerAt = this.spot(e);
    const now = performance.now();
    this.feed(now);
  };

  private readonly onUp = (e: PointerEvent) => {
    if (e.pointerId !== this.round.finger) return;
    const now = performance.now(),
      taken = [...this.round.taken],
      slip = lift(this.round, e.pointerId, now);
    this.fingerAt = null;
    this.lastSky = null;
    if (slip) this.slipped(slip, taken, null, now);
  };

  // 첫 별을 눌렀다: 시계를 켜고 틀에 판이 시작됐다고 알린다(목표 없이 놀 때는 시계가 없다)
  private begin(now: number) {
    this.phase = "play";
    if (!this.isGoalOn) return;
    this.startedAt = now;
    this.host.onRound();
  }

  // 손가락이 간 만큼(그리고 하늘이 돈 만큼) 판정에 넘기고, 생긴 일을 화면에 옮긴다
  private feed(now: number) {
    const { round, fingerAt, lastSky } = this;
    if (round.finger === null || !fingerAt || !lastSky) return;
    const view = this.view(now),
      to = toSky(view, fingerAt.x, fingerAt.y),
      before = [...round.taken],
      stage = round.stage;
    const stroke = drag(round, round.finger, lastSky, to, now);
    this.lastSky = to;
    if (stroke.lines.length > 0) buzz(BUZZ_LINE);
    const drawn = mark(before, stroke);
    if (stroke.slip) this.slipped(stroke.slip, drawn, stroke.slipStar, now);
    if (stroke.finished) this.finished(stroke.finished, view, stage, now);
  }

  private slipped(slip: Stroke["slip"], taken: boolean[], star: number | null, now: number) {
    if (!slip) return;
    this.fingerAt = null;
    this.fall = { taken, star, at: now };
    buzz(BUZZ_SLIP);
    const isHintNew = this.round.fails === HINT_AFTER && !STAGES[this.round.stage].isHinted;
    const word = isHintNew ? HINT_WORD : pick(SLIP_WORDS[slip], Math.random);
    this.hud.say(word);
  }

  private finished(sky: Sky, view: View, stage: number, now: number) {
    const { round, hud } = this;
    this.fingerAt = null;
    this.fall = null;
    this.flash = { sky, view, at: now };
    const goal = this.isGoalOn ? GOAL : null;
    hud.setDone(round.done, goal);
    if (isCleared(round)) return this.win(now);
    const name = this.names[(round.done - 1) % this.names.length];
    const word = turnWord(stage, round.stage) ?? namedWord(name);
    hud.say(word);
  }

  // 깼다: 기록을 틀에 알리고(그 전에 지난 최고를 읽어 둔다) 끝 연출로
  private win(now: number) {
    const started = this.startedAt ?? now,
      elapsed = now - started,
      seconds = recordSeconds(elapsed),
      before = this.host.best();
    this.phase = "ending";
    this.clearedAt = now;
    this.endStep = 0;
    this.endNote = farewell(seconds);
    this.endTitle = recordText(seconds);
    this.endExtra = recordLine(seconds, before) ?? "";
    this.hud.frame.setClock(seconds);
    this.hud.quiet();
    this.host.onClear({ seconds });
  }

  // 급한 손은 끝 연출을 한 단계씩 넘긴다
  private skip(now: number) {
    const since = (now - this.clearedAt) / 1000;
    if (since < SKIP_FROM) return;
    if (this.endStep === 0) this.showEnding();
    else this.finish();
  }

  private showEnding() {
    if (this.endStep !== 0) return;
    this.endStep = 1;
    this.hud.frame.showEnding(this.endNote, this.endTitle, ENDING_FROM, this.endExtra);
    this.hud.frame.after(SHOWN_SECONDS * 1000, () => this.finish());
  }

  private finish() {
    if (this.endStep !== 1) return;
    this.endStep = 2;
    this.host.onFinished();
  }

  private readonly tick = () => {
    if (this.stopped) return;
    this.raf = requestAnimationFrame(this.tick);
    const now = performance.now();
    this.feed(now);
    if (this.phase === "play" && this.startedAt !== null) {
      const elapsed = (now - this.startedAt) / 1000;
      this.hud.frame.setClock(elapsed);
    }
    if (this.phase === "ending" && now - this.clearedAt >= SHOW_AT * 1000) this.showEnding();
    this.paint(now);
  };

  private paint(now: number) {
    const { ctx, round, width, height } = this;
    if (!ctx) return;
    paintNight(ctx, width, height, this.dust);
    const view = this.view(now),
      opened = (now - round.openedAt) / NEXT_MS,
      alpha = round.done === 0 ? 1 : Math.min(1, opened),
      isLocked = now < round.lockedUntil,
      ringed = isHinting(round) && round.trail.length === 0 && !isLocked ? round.sky.starts : [],
      beat = (now % 1100) / 1100;
    paintSky(ctx, view, round.sky, {
      taken: round.taken,
      trail: round.trail,
      ringed: this.phase === "ending" ? [] : ringed,
      beat,
      alpha,
      drop: 0,
    });
    this.paintFall(ctx, view, now);
    this.paintFlash(ctx, now);
    const here = round.trail[round.trail.length - 1];
    if (round.finger !== null && this.fingerAt && here !== undefined) {
      const from = toScreen(view, round.sky.stars[here]);
      paintRubber(ctx, from, this.fingerAt);
    }
    if (this.phase === "ready" && round.finger === null) this.paintDemo(ctx, view, now);
    if (this.phase === "ending") this.paintEnding(ctx, now);
  }

  // 틀렸다: 그었던 선이 옅어지며 떨어지고, 틀린 별에 가위표가 뜬다
  private paintFall(ctx: CanvasRenderingContext2D, view: View, now: number) {
    const { fall, round } = this;
    if (!fall) return;
    const along = (now - fall.at) / SLIP_MS;
    if (along >= 1) {
      this.fall = null;
      return;
    }
    const drop = REDUCED_MOTION ? 0 : along * along * 46;
    paintSky(ctx, view, round.sky, {
      taken: fall.taken,
      trail: [],
      ringed: [],
      beat: 0,
      alpha: 1 - along,
      drop,
    });
    if (fall.star === null) return;
    const at = toScreen(view, round.sky.stars[fall.star]);
    const alpha = 1 - along;
    paintCross(ctx, at, alpha);
  }

  // 다 그렸다: 그 별자리가 환하게 퍼지며 사라진다
  private paintFlash(ctx: CanvasRenderingContext2D, now: number) {
    const { flash } = this;
    if (!flash) return;
    const along = (now - flash.at) / FLASH_MS;
    if (along >= 1) {
      this.flash = null;
      return;
    }
    const grow = REDUCED_MOTION ? 1 : 1 + along * 0.22,
      view = { ...flash.view, unit: flash.view.unit * grow },
      trail = flash.sky.stars.map((_, star) => star);
    paintSky(ctx, view, flash.sky, {
      taken: flash.sky.lines.map(() => true),
      trail,
      ringed: [],
      beat: 0,
      alpha: 1 - along,
      drop: 0,
    });
  }

  // 시연: 동그란 손가락이 첫 별자리를 실제 손짓대로 한 번에 긋는다(되풀이)
  private paintDemo(ctx: CanvasRenderingContext2D, view: View, now: number) {
    const { sky } = this.round;
    const turn = (now % DEMO_MS) / DEMO_MS,
      span = DEMO_DONE - DEMO_PRESS,
      raw = (turn - DEMO_PRESS) / span,
      along = clamp(raw) * sky.lines.length,
      line = Math.floor(along),
      last = sky.lines.length - 1,
      whole = Math.min(last, line),
      part = along - whole;
    // 별자리의 선은 지은 순서(한 번에 걸은 순서)로 놓여 있다 — 그 순서가 곧 그리는 길이다
    const [a, b] = sky.lines[whole],
      from = toScreen(view, sky.stars[a]),
      to = toScreen(view, sky.stars[b]),
      at = { x: from.x + (to.x - from.x) * part, y: from.y + (to.y - from.y) * part };
    const taken = sky.lines.map((_, index) => index < whole),
      fade = turn > DEMO_DONE ? 1 - (turn - DEMO_DONE) / (1 - DEMO_DONE) : 1,
      pressed = turn / DEMO_PRESS,
      press = clamp(pressed) * fade,
      alpha = fade * 0.7;
    paintSky(ctx, view, sky, { taken, trail: [], ringed: [], beat: 0, alpha, drop: 0 });
    ctx.globalAlpha = fade;
    if (raw > 0) paintRubber(ctx, from, at);
    paintGhost(ctx, at, press);
  }

  private paintEnding(ctx: CanvasRenderingContext2D, now: number) {
    const since = (now - this.clearedAt) / 1000,
      risen = (since - BED_AT) / BED_SECONDS,
      rise = clamp(risen),
      eased = 1 - (1 - rise) * (1 - rise),
      streak = (since - STREAK_AT) / STREAK_SECONDS;
    paintStreak(ctx, this.width, this.height, streak);
    paintBed(ctx, this.width, this.height, eased);
  }
}

/* ─── 내부 ─────────────────────────── */

// 틀리기 직전에 그어져 있던 선(이번 움직임으로 그은 것까지)
function mark(before: boolean[], stroke: Stroke): boolean[] {
  for (const line of stroke.lines) before[line] = true;
  return before;
}

// 판이 바뀌는 자리의 한마디: 시작 별을 안 알려 주기 시작할 때, 하늘이 돌기 시작할 때
function turnWord(from: number, to: number): string | null {
  const was = STAGES[from],
    next = STAGES[to];
  if (was.isHinted && !next.isHinted) return NO_HINT_WORD;
  if (was.spin === 0 && next.spin !== 0) return SPIN_WORD;
  return null;
}

function clamp(value: number): number {
  if (value < 0) return 0;
  return value > 1 ? 1 : value;
}

function buzz(ms: number) {
  if (REDUCED_MOTION || typeof navigator.vibrate !== "function") return;
  navigator.vibrate(ms);
}
