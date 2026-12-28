import type { GameHost } from "@/activities/game";
import { recordSeconds } from "@/lib/game-kit/frame";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";
import { recordLine, recordText } from "@/lib/game-labels";

import type { Cell, Move } from "./board";
import { MINE, reachOf, SIZE } from "./board";
import { dealFree, dealRound } from "./deal";
import { farewell } from "./farewell";
import { buzz } from "./feel";
import { Hud } from "./hud";
import type { Layout } from "./layout";
import { layoutOf } from "./layout";
import type { Bump, Pushes, Scene, Shout } from "./paint";
import { paintCall, paintGround, paintLot } from "./paint";
import type { Round } from "./round";
import { CALL_RING_PART, FLOORS } from "./rules";

/** 화면 배율의 위 끝 — 그 위로는 눈에 안 띄고 느려지기만 한다 */
const RATIO_MAX = 2;
/** 놓은 차가 제 칸으로 붙는 빠르기(1/초) */
const SETTLE_RATE = 28;
/** 덜컹임이 가라앉는 빠르기(1/초) */
const BUMP_FADE = 3.6;
/** 막힌 쪽으로 민 차가 눌리는 만큼(민 것의 비율)과 그 끝(칸) */
const SQUEEZE = 0.12,
  SQUEEZE_MAX = 0.09;
/** 내 차가 출구 밖으로 달려 나가는 거리(칸)와, 넘어가는 시간 가운데 달리는 몫 */
const DRIVE_CELLS = 3.2,
  DRIVE_PART = 0.45;
/** 한 프레임이 이보다 길게 건너뛰지 않는다(초) — 탭을 벗어났다 돌아와도 차가 튀지 않는다 */
const FRAME_MAX = 0.05;
/** 짚어 주는 손짓 한 번의 길이(ms) */
const HINT_BEAT_MS = 1500;
/** 끝 화면이 뜨기까지 · 떠 있는 동안(ms) · 번지기 시작하는 높이(%) */
const ENDING_AFTER_MS = 750,
  ENDING_MS = 2300,
  ENDING_FROM = 30;
/** 전화가 올 때 폰이 떠는 박자(ms: 떨고·쉬고·떨고) */
const CALL_BUZZ = [70, 90, 70];
/** 사이드 풀린 차가 굴러올 때 뜨는 한마디와 떠 있는 시간(ms) */
const ROLL_SHOUT = "어어, 굴러온다!",
  SHOUT_MS = 1700;
/** 굴러온 차가 서는 순간 폰이 떠는 박자(ms) */
const ROLL_BUZZ = [40, 50, 25];
/** 밀기 눈금이 처음 나타날 때 전화기가 튀는 시간(ms) */
const GAUGE_POP_MS = 800;
/** 조작 안내 한 줄이 들어갈 아래 자리(px) — 이만큼 안 남으면 안내를 감춘다(눕힌 폰) */
const TIP_ROOM = 100;

/** 차 좀 뺄게요: 주차장 세 층에서 막은 차를 밀고 내 차를 뺀다 */
export class Game {
  private readonly ctx: CanvasRenderingContext2D | null;
  private readonly hud: Hud;
  private readonly sizer: ResizeObserver;
  private readonly touchAction: string;
  private round!: Round;
  // 바로 앞 판에 나온 층들 — 한 번 더 할 때 피한다
  private picks: string[] = [];
  // 바로 앞 판의 끝 화면 한 줄
  private note = "";
  private shown: number[] = [];
  private layout: Layout = { cell: 1, left: 0, top: 0 };
  private width = 0;
  private height = 0;
  private isGoalOn = true;
  private opened = 0;
  private bump: Bump | null = null;
  private wasBlocked = false;
  // 내 차의 길이 뚫린 때(막혀 있으면 null)
  private openSince: number | null = null;
  private hinted: { move: Move; since: number } | null = null;
  // 차가 굴러오기 시작한 때와 그 차(이번 판에 굴러온 적이 없으면 null)
  private rolled: { car: number; since: number } | null = null;
  // 밀기 눈금이 이번 판에 처음 나타난 때(아직이면 null)
  private gaugeSince: number | null = null;
  private raf = 0;
  private last = 0;
  private stopped = false;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly host: GameHost,
  ) {
    this.ctx = canvas.getContext("2d");
    const parent = canvas.parentElement ?? document.body;
    this.hud = new Hud(parent, { onLeave: () => host.onLeave(), onMute: () => {} });
    this.touchAction = canvas.style.touchAction;
    canvas.style.touchAction = "none";
    this.deal();
    this.sizer = new ResizeObserver(() => this.resize());
    this.sizer.observe(canvas);
    canvas.addEventListener("pointerdown", this.onDown);
    canvas.addEventListener("pointermove", this.onMove);
    canvas.addEventListener("pointerup", this.onUp);
    canvas.addEventListener("pointercancel", this.onUp);
  }

  /** 받을 것이 없으니 바로 첫 층을 그린다 */
  open() {
    if (!this.ctx) {
      this.host.onFail();
      return;
    }
    this.resize();
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.tick);
    this.host.onProgress(1);
  }

  /** 한 번 더: 지하 3층부터, 다른 판으로 */
  playAgain() {
    this.hud.frame.clear();
    this.isGoalOn = true;
    this.deal();
  }

  /** 박스를 닫고 계속 논다: 지하 1층의 판이 끝없이 나온다(시계 없이) */
  keepPlaying() {
    this.hud.frame.clear();
    this.isGoalOn = false;
    this.dealFree();
  }

  /** 멈추고 만든 것을 모두 치운다 */
  stop() {
    this.stopped = true;
    cancelAnimationFrame(this.raf);
    this.sizer.disconnect();
    this.canvas.removeEventListener("pointerdown", this.onDown);
    this.canvas.removeEventListener("pointermove", this.onMove);
    this.canvas.removeEventListener("pointerup", this.onUp);
    this.canvas.removeEventListener("pointercancel", this.onUp);
    this.canvas.style.touchAction = this.touchAction;
    this.hud.frame.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  // 새 판: 층마다 하나씩 골라 편다. 깬 적이 있는 사람은 첫 층이 한 수 더 깊다
  private deal() {
    const isBack = this.host.best() !== undefined,
      dealt = dealRound(Math.random, this.picks, isBack);
    this.picks = dealt.seen;
    this.enter(dealt.round);
    this.hud.frame.setClock(0);
  }

  private dealFree() {
    const dealt = dealFree(Math.random, this.picks);
    this.picks = dealt.seen;
    this.enter(dealt.round);
    this.hud.frame.setClock(null);
  }

  private enter(round: Round) {
    this.round = round;
    this.opened = 0;
    this.bump = null;
    this.wasBlocked = false;
    this.openSince = null;
    this.hinted = null;
    this.rolled = null;
    this.gaugeSince = null;
    this.settle();
    this.showFloor();
    this.showTip();
  }

  // 차들을 제 칸에 바로 세운다(층이 바뀌었을 때)
  private settle() {
    this.shown = this.round.board.cars.map((car) => car.at);
  }

  private showFloor() {
    const floorAt = this.isGoalOn ? this.round.floorAt : null;
    this.hud.setFloor(floorAt, this.opened);
  }

  // 안내 한 줄은 손을 대기 전에만, 주차장 아래에 자리가 있을 때만
  private showTip() {
    const bottom = this.layout.top + this.layout.cell * SIZE,
      hasRoom = this.height - bottom >= TIP_ROOM,
      isFresh = this.isGoalOn && this.round.startedAt === null;
    this.hud.frame.showTip(isFresh && hasRoom);
  }

  private resize() {
    const { canvas } = this,
      ratio = Math.min(window.devicePixelRatio || 1, RATIO_MAX);
    this.width = canvas.clientWidth;
    this.height = canvas.clientHeight;
    const wide = this.width * ratio,
      tall = this.height * ratio,
      now = performance.now();
    canvas.width = Math.round(wide);
    canvas.height = Math.round(tall);
    this.ctx?.setTransform(ratio, 0, 0, ratio, 0, 0);
    this.layout = layoutOf(this.width, this.height);
    this.showTip();
    this.paint(now);
  }

  // 손가락의 자리를 칸으로
  private spotOf(e: PointerEvent): Cell {
    const box = this.canvas.getBoundingClientRect(),
      { cell, left, top } = this.layout;
    return {
      x: (e.clientX - box.left - left) / cell,
      y: (e.clientY - box.top - top) / cell,
    };
  }

  private readonly onDown = (e: PointerEvent) => {
    const now = performance.now(),
      spot = this.spotOf(e),
      wasStarted = this.round.startedAt !== null;
    if (!this.round.grab(e.pointerId, spot, now)) return;
    this.canvas.setPointerCapture(e.pointerId);
    this.wasBlocked = false;
    // 시계는 처음 차를 잡은 순간부터 — 그때 틀에 판이 시작됐다고 알린다
    if (!wasStarted && this.isGoalOn) this.host.onRound();
    this.showTip();
  };

  private readonly onMove = (e: PointerEvent) => {
    const spot = this.spotOf(e);
    this.round.drag(e.pointerId, spot);
    const blocker = this.round.blocker(),
      isBlocked = blocker !== null;
    // 막힌 데 부딪힌 순간에만 한 번 덜컹한다
    if (isBlocked && !this.wasBlocked) {
      this.bump = this.bumpOf(blocker);
      buzz(12);
    }
    this.wasBlocked = isBlocked;
  };

  // 막은 것이 밀린 쪽으로 덜컹한다(움직임을 줄였으면 번쩍이기만)
  private bumpOf(blocker: number | "wall"): Bump {
    const held = this.round.held,
      car = blocker === "wall" ? null : blocker;
    if (!held || REDUCED_MOTION) return { car, power: 1, dx: 0, dy: 0 };
    const way = Math.sign(held.push),
      isAcross = this.round.board.cars[held.car].axis === "x";
    return { car, power: 1, dx: isAcross ? way : 0, dy: isAcross ? 0 : way };
  }

  private readonly onUp = (e: PointerEvent) => {
    const now = performance.now(),
      dropped = this.round.release(e.pointerId, now);
    if (dropped === "none" || dropped === "moved") return;
    if (dropped === "rolled" && this.round.rolling) {
      this.rolled = { car: this.round.rolling.car, since: now };
      return;
    }
    if (dropped === "called") {
      buzz(CALL_BUZZ);
      return;
    }
    buzz(20);
    this.opened += 1;
    this.showFloor();
    if (dropped === "cleared") this.finish(now);
  };

  // 마지막 층을 빠져나갔다
  private finish(now: number) {
    const { frame } = this.hud;
    if (!this.isGoalOn) {
      frame.after(ENDING_AFTER_MS, () => this.dealFree());
      return;
    }
    const elapsed = this.round.elapsed(now),
      record = recordSeconds(elapsed),
      // 알리기 전에 읽는다 — 알리고 나면 이번 기록이 곧 최고다
      best = this.host.best(),
      seconds = elapsed / 1000;
    frame.setClock(seconds);
    this.host.onClear({ seconds: record });
    frame.after(ENDING_AFTER_MS, () => {
      const note = farewell(Math.random, this.note, this.round.calls),
        title = recordText(record),
        line = recordLine(record, best) ?? "";
      this.note = note;
      frame.showEnding(note, title, ENDING_FROM, line);
    });
    frame.after(ENDING_AFTER_MS + ENDING_MS, () => this.host.onFinished());
  }

  private readonly tick = (now: number) => {
    if (this.stopped) return;
    this.raf = requestAnimationFrame(this.tick);
    const elapsed = (now - this.last) / 1000,
      dt = Math.min(FRAME_MAX, elapsed);
    this.last = now;
    const rolling = this.round.rolling;
    if (this.round.tick(now)) {
      this.settle();
      this.showFloor();
      // 눈금은 지하 2층에서 처음 나온다 — 그때 한 번만 전화기가 튄다
      if (this.round.pushLimit !== null) this.gaugeSince ??= now;
    }
    if (rolling && !this.round.rolling) this.land(rolling);
    this.follow(dt, now);
    if (this.isGoalOn && !this.round.isCleared) {
      const seconds = this.round.elapsed(now) / 1000;
      this.hud.frame.setClock(seconds);
    }
    this.paint(now);
  };

  // 굴러온 차가 내 차의 줄에 섰다: 굴러온 쪽으로 덜컹하고 폰이 떤다
  private land(rolling: { car: number; from: number }) {
    const came = this.round.board.cars[rolling.car].at - rolling.from,
      way = Math.sign(came);
    this.bump = { car: rolling.car, power: 1, dx: REDUCED_MOTION ? 0 : way, dy: 0 };
    buzz(ROLL_BUZZ);
  }

  // 보이는 자리가 진짜 자리를 따라간다: 든 차는 손에 바로, 놓은 차는 제 칸으로 빠르게, 굴러오는 차는 점점 빨라지며
  private follow(dt: number, now: number) {
    const { board, held, rolling } = this.round,
      rolled = REDUCED_MOTION ? 1 : this.round.rolled(now),
      decay = -SETTLE_RATE * dt,
      pull = 1 - Math.exp(decay);
    for (const [index, car] of board.cars.entries()) {
      if (held && held.car === index) {
        const pressed = held.push * SQUEEZE,
          capped = Math.min(SQUEEZE_MAX, pressed),
          give = Math.max(-SQUEEZE_MAX, capped);
        this.shown[index] = held.at + (REDUCED_MOTION ? 0 : give);
      } else if (rolling && rolling.car === index)
        this.shown[index] = rolling.from + (car.at - rolling.from) * rolled * rolled;
      else this.shown[index] += (car.at - this.shown[index]) * pull;
    }
    if (!this.bump) return;
    this.bump.power -= BUMP_FADE * dt;
    if (this.bump.power <= 0) this.bump = null;
  }

  // 짚어 줄 수가 바뀌면 손짓을 처음부터
  private hintAt(now: number): Scene["hint"] {
    const move = this.round.hint(now);
    if (!move) {
      this.hinted = null;
      return null;
    }
    const isSame =
      this.hinted !== null && this.hinted.move.car === move.car && this.hinted.move.to === move.to;
    if (!this.hinted || !isSame) this.hinted = { move, since: now };
    const beat = ((now - this.hinted.since) % HINT_BEAT_MS) / HINT_BEAT_MS;
    return { move, beat: REDUCED_MOTION ? 0.6 : beat };
  }

  private paint(now: number) {
    const { ctx, round } = this;
    if (!ctx) return;
    paintGround(ctx, this.width, this.height);
    const leaving = REDUCED_MOTION ? 0 : round.leaving(now),
      driveRaw = leaving / DRIVE_PART,
      drive = Math.min(1, driveRaw),
      slideRaw = (leaving - DRIVE_PART) / (1 - DRIVE_PART),
      slide = Math.max(0, slideRaw),
      eased = slide * slide * (3 - 2 * slide),
      next = round.nextBoard,
      shift = next ? eased * this.height : 0;
    const shown = this.shown.slice();
    shown[MINE] -= drive * drive * DRIVE_CELLS;
    // 전화가 오면: 울리는 동안은 그대로 있다가, 끊으면 그 층이 내려가고 새 판이 위에서 내려온다
    const calling = round.calling(now),
      ring = calling / CALL_RING_PART,
      swapRaw = (calling - CALL_RING_PART) / (1 - CALL_RING_PART),
      swap = Math.max(0, swapRaw),
      swapEased = swap * swap * (3 - 2 * swap),
      swapShift = REDUCED_MOTION ? 0 : swapEased * this.height;
    const mark = this.isGoalOn ? FLOORS[round.floorAt].mark : "",
      limit = round.pushLimit,
      left = round.pushesLeft ?? 0,
      time = now / 1000;
    paintLot(ctx, this.layout, {
      board: round.board,
      shown,
      mark,
      shift: shift + swapShift,
      held: round.held ? round.held.car : null,
      bump: this.bump,
      nudge: round.nudge(now),
      openFor: this.openFor(now),
      isLast: next === null,
      pushes: limit === null ? null : { left, of: limit, pop: this.gaugePop(now) },
      shout: this.shoutAt(now),
      hint: this.hintAt(now),
      time,
    });
    const above = {
      held: null,
      bump: null,
      nudge: null,
      openFor: null,
      hint: null,
      shout: null,
      time,
    };
    if (next && shift > 0) {
      // 다음 층이 위에서 내려온다
      const nextLimit = FLOORS[round.floorAt + 1].pushes;
      paintLot(ctx, this.layout, {
        ...above,
        board: next,
        shown: next.cars.map((car) => car.at),
        mark: FLOORS[round.floorAt + 1].mark,
        shift: shift - this.height,
        isLast: round.floorAt + 2 >= FLOORS.length,
        pushes: nextLimit === null ? null : fullGauge(nextLimit),
      });
    }
    if (calling === 0) return;
    if (round.incoming && swapShift > 0 && limit !== null)
      paintLot(ctx, this.layout, {
        ...above,
        board: round.incoming,
        shown: round.incoming.cars.map((car) => car.at),
        mark,
        shift: swapShift - this.height,
        isLast: next === null,
        pushes: fullGauge(limit),
      });
    const rung = Math.min(1, ring),
      shake = REDUCED_MOTION ? 0 : 1;
    paintCall(ctx, this.layout, { ring: rung, fade: swap, shake });
  }

  // 눈금의 전화기가 튄 만큼(0..1). 눈금이 나온 지 오래됐으면 1
  private gaugePop(now: number): number {
    if (this.gaugeSince === null || REDUCED_MOTION) return 1;
    const ratio = (now - this.gaugeSince) / GAUGE_POP_MS;
    return Math.min(1, ratio);
  }

  // 차가 굴러오기 시작한 뒤 잠깐, 그 차의 줄 위에 한마디가 뜬다
  private shoutAt(now: number): Shout | null {
    if (!this.rolled) return null;
    const life = (now - this.rolled.since) / SHOUT_MS,
      car = this.round.board.cars[this.rolled.car];
    if (life >= 1 || !car) return null;
    return { text: ROLL_SHOUT, row: car.lane, life };
  }

  // 내 차의 길이 뚫린 지 몇 초 됐나. 뚫린 순간에 폰이 한 번 떤다
  private openFor(now: number): number | null {
    const { round } = this,
      isOpen = round.isLeaving || reachOf(round.board, MINE).min === 0;
    if (!isOpen) {
      this.openSince = null;
      return null;
    }
    if (this.openSince === null) {
      this.openSince = now;
      const strength = round.nextBoard ? 15 : 40;
      buzz(strength);
    }
    return (now - this.openSince) / 1000;
  }
}

// 아직 한 번도 안 민 눈금(내려오는 층에 그린다)
function fullGauge(limit: number): Pushes {
  return { left: limit, of: limit, pop: 1 };
}
