import { add, isPcScreen } from "@/lib/game-kit/dom";
import { INK, LIME, REDUCED_MOTION } from "@/lib/game-kit/theme";

import type { Phase } from "./acting";
import { isStanding } from "./acting";
import { countDown } from "./motion";
import { LANES } from "./rules";
import type { Run } from "./run";
import { moveAhead } from "./run";
import type { Move } from "./swipe";

// 손 그림 시연: 글을 읽지 않아도 미는 법이 보이게, 라임 동그라미 안에서 손이 그 방향으로 미끄러진다.
// 출발 전에는 네 방향을 돌아가며, 배우는 줄 앞에서는 해야 할 그 손짓을, 달리다 톡 치기만 하면 지금 할 손짓을 한 번 보여 준다

/** 동그라미의 지름·손끝이 가는 반 길이(px) */
const SIZE = 108,
  REACH = 25;
/** 화면 가운데에서 동그라미까지(px) */
const GAP = 58;
/** 화면 아래에서 동그라미까지 — PC 는 안내 글이 커서 더 올린다 */
const BOTTOM = "calc(104px + env(safe-area-inset-bottom))",
  BOTTOM_PC = "136px";
/** 손 그림의 크기와 그 안의 손끝 자리(px) */
const HAND_WIDTH = 38,
  HAND_HEIGHT = 50,
  TIP_X = 17,
  TIP_Y = 4;
/** 한 번 미는 시간(초) — 출발 전에는 이만큼마다 방향을 바꾼다 */
const STROKE_SECONDS = 1;
/** 처음 온 사람에게는 이만큼 앞에서부터 보여 준다(m) */
const SIGHT_NEW = 11;
/** 톡 쳤을 때: 손 그림을 띄워 두는 시간(초)과 살피는 거리(m) */
const POKE_SECONDS = 1,
  POKE_SIGHT = 30;
/** 서서 이만큼 기다리면 한 번 재촉한다(초) */
const NAG_SECONDS = 3.5;
const DEMO: readonly Move[] = ["right", "left", "up", "down"];
const WAYS: Readonly<Record<Move, readonly [number, number]>> = {
  left: [-1, 0],
  right: [1, 0],
  up: [0, -1],
  down: [0, 1],
};
const HAND = `<svg viewBox="0 0 40 52" width="${HAND_WIDTH}" height="${HAND_HEIGHT}" fill="${INK}" stroke="${LIME}" stroke-width="2.5" stroke-linejoin="round" aria-hidden="true"><path d="M13 26V8a5 5 0 0 1 10 0v12h6a7 7 0 0 1 7 7v8a13 13 0 0 1-13 13h-3a13 13 0 0 1-11-6L3 33a4 4 0 0 1 6-5z"/></svg>`;

/** 손 그림 시연 */
export class Coach {
  private readonly badge: HTMLElement;
  private readonly arrow: HTMLElement;
  private readonly hand: HTMLElement;
  private shown: Move | null = null;
  private stroke: Animation | null = null;
  private time = 0;
  private poked = 0;
  private pokedMove: Move = "up";
  /** 아직 한 번도 못 깬 사람 — 배우는 줄에서 미리 보여 준다 */
  private isNew = true;
  private side = 0;
  /** 배우는 줄 앞에 서 있은 시간(초) */
  private stood = 0;

  constructor(private readonly root: HTMLElement) {
    this.badge = add(root, "div", {
      position: "absolute",
      left: "50%",
      bottom: BOTTOM,
      width: `${SIZE}px`,
      height: `${SIZE}px`,
      borderRadius: "50%",
      background: LIME,
      opacity: "0",
      transform: "scale(.6)",
      transformOrigin: "50% 100%",
      transition: "opacity .16s, transform .16s cubic-bezier(.3,1.5,.5,1)",
    });
    this.arrow = add(this.badge, "div", { position: "absolute", inset: "0" });
    this.hand = add(this.badge, "div", {
      position: "absolute",
      left: `${SIZE / 2 - TIP_X}px`,
      top: `${SIZE / 2 - TIP_Y}px`,
      width: `${HAND_WIDTH}px`,
      height: `${HAND_HEIGHT}px`,
    });
    this.hand.innerHTML = HAND;
  }

  /** 새 판. isNew: 아직 한 번도 못 깼다 */
  reset(isNew: boolean) {
    this.isNew = isNew;
    this.time = 0;
    this.poked = 0;
  }

  /** 밀지 않고 톡 치기만 했다 → 지금 할 손짓을 한 번 보여 준다 */
  poke(run: Run) {
    const hint = moveAhead(run, POKE_SIGHT);
    this.pokedMove = hint?.move ?? "up";
    this.poked = POKE_SECONDS;
  }

  /** 지금 보여 줄 손짓을 고른다. 돌려주는 것: 서서 오래 기다렸다 — 이번에 한 번 재촉할 때인가(손 그림도 한 번 튄다) */
  update(dt: number, phase: Phase, run: Run): boolean {
    const isStuck = phase === "play" && isStanding(run);
    this.stood = isStuck ? this.stood + dt : 0;
    const isNagging = this.stood > NAG_SECONDS;
    if (isNagging) this.nag();
    this.time += dt;
    this.poked = countDown(this.poked, dt);
    const move = this.pick(phase, run);
    this.show(move);
    // 가운데의 사람을 가리지 않게 옆에 둔다: 보통은 오른쪽 아래(엄지 쪽), 사람이 오른쪽 줄이면 왼쪽
    const side = run.lane === LANES - 1 ? -SIZE - GAP : GAP;
    if (side !== this.side) this.badge.style.marginLeft = `${side}px`;
    this.side = side;
    return isNagging;
  }

  /* ─── 내부 ─────────────────────────── */

  private nag() {
    this.stood = 0;
    if (REDUCED_MOTION) return;
    const leap = [{ transform: "scale(1.35)" }, { transform: "none" }];
    this.badge.animate(leap, { duration: 420, easing: "cubic-bezier(.3,1.6,.5,1)" });
  }

  private pick(phase: Phase, run: Run): Move | null {
    if (phase === "ready") {
      const strokes = this.time / STROKE_SECONDS,
        turn = Math.floor(strokes);
      return DEMO[turn % DEMO.length];
    }
    if (phase !== "play") return null;
    const sight = this.isNew ? SIGHT_NEW : Infinity,
      lesson = moveAhead(run, sight, true);
    if (lesson && (this.isNew || run.isHeld)) return lesson.move;
    return this.poked > 0 ? this.pokedMove : null;
  }

  private show(move: Move | null) {
    if (move === this.shown) return;
    this.shown = move;
    this.stroke?.cancel();
    this.stroke = null;
    this.badge.style.opacity = move ? "0.94" : "0";
    this.badge.style.transform = move ? "none" : "scale(.6)";
    if (!move) return;
    this.badge.style.bottom = isPcScreen(this.root) ? BOTTOM_PC : BOTTOM;
    const [x, y] = WAYS[move];
    this.arrow.innerHTML = arrowOf(x, y);
    const from = `translate(${-x * REACH}px, ${-y * REACH}px)`,
      to = `translate(${x * REACH}px, ${y * REACH}px)`;
    this.hand.style.transform = to;
    if (REDUCED_MOTION) return;
    const frames = [
      { transform: from, opacity: 0, offset: 0 },
      { transform: from, opacity: 1, offset: 0.16 },
      { transform: to, opacity: 1, offset: 0.62, easing: "cubic-bezier(.2,.7,.2,1)" },
      { transform: to, opacity: 0, offset: 1 },
    ];
    this.stroke = this.hand.animate(frames, {
      duration: STROKE_SECONDS * 1000,
      iterations: Infinity,
    });
  }
}

// 가운데를 지나 그 방향을 가리키는 화살표
function arrowOf(x: number, y: number): string {
  const middle = SIZE / 2,
    long = REACH + 12,
    wing = 9;
  const tailX = middle - x * long,
    tailY = middle - y * long,
    headX = middle + x * long,
    headY = middle + y * long;
  // 화살촉의 두 날개: 뒤로 물러난 자리에서 옆으로 벌린다
  const backX = headX - x * wing,
    backY = headY - y * wing;
  const wings = `M${backX - y * wing} ${backY + x * wing}L${headX} ${headY}L${backX + y * wing} ${backY - x * wing}`;
  return `<svg viewBox="0 0 ${SIZE} ${SIZE}" width="${SIZE}" height="${SIZE}" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" stroke-opacity=".42" aria-hidden="true"><path d="M${tailX} ${tailY}L${headX} ${headY}${wings}"/></svg>`;
}
