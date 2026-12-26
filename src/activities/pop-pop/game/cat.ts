import { drain } from "./maths";
import type { Bubble, Spot } from "./sheets";
import { apart, COLS, ROWS } from "./sheets";

// 판 위의 고양이(판정): 한자리에 누워 자다가 일어나 다른 자리로 옮긴다. 걸어가며 밟은 방울은 터진다(도와주는 셈).
// 건드리면 안 되는 것은 '누워 있을 때'뿐이다 — 걸어오는 고양이가 손가락 밑으로 들어와 억울하게 혼나는 일이 없게

/** 고양이 */
export interface Cat extends Spot {
  /** 가는 곳 */
  to: Spot;
  /** walk: 걸어간다 · nap: 누워 있다 · poof: 건드려서 털이 섰다 */
  mode: "walk" | "nap" | "poof";
  /** 지금 상태로 더 있을 시간(초) */
  timer: number;
  /** 막 누워서 아직 봐주는 시간(초) */
  grace: number;
  /** 다음 발을 디딜 때까지(초)와 디딘 수 */
  pawIn: number;
  paws: number;
}

/** 누운 고양이가 덮는(건드리면 혼나는) 반지름(칸) — 보이는 몸보다 작다 */
export const CAT_REACH = 0.85;
/** 한자리에 누워 있는 시간·털이 서 있는 시간·눕자마자 봐주는 시간(초) */
const NAP = 3.6,
  POOF = 0.7,
  GRACE = 0.7;
/** 걷는 빠르기(칸/초)와 발을 디디는 사이(초) */
const SPEED = 3.2,
  PAW_EVERY = 0.2;
/** 고양이가 판에 올라서는 자리(먼 쪽 가장자리 밖 — 상자에서 뛰어온다) */
const CAT_HOME: Spot = { u: COLS - 0.6, v: -0.8 };
/** 누울 만한 자리들 */
const BEDS: readonly Spot[] = [1.5, 3, 4.5].flatMap((u) => [1.5, 3, 4.5, 6].map((v) => ({ u, v })));

/** 고양이가 판 밖에서 걸어 들어온다 */
export function callCat(bed: Spot): Cat {
  return { ...CAT_HOME, to: bed, mode: "walk", timer: 0, grace: 0, pawIn: PAW_EVERY, paws: 0 };
}

/** 누워 있는 고양이를 그 자리에서 건드리게 되나 */
export function isOnCat(cat: Cat | null, spot: Spot): boolean {
  if (!cat || cat.mode !== "nap") return false;
  return apart(spot, cat) < CAT_REACH;
}

/** 건드렸다: 털을 세우고, 조금 뒤 다른 자리로 간다 */
export function startle(cat: Cat) {
  cat.mode = "poof";
  cat.timer = POOF;
}

/** 고양이가 한 프레임에 한 일 */
export interface CatMove {
  /** 발로 밟은 자리(없으면 null) */
  paw: Spot | null;
  /** 일어나 걷기 시작했다 · 새 자리에 누웠다 */
  hasLeft: boolean;
  hasSettled: boolean;
}

/** 고양이를 dt 만큼 움직인다. bubbles: 지금 판의 방울, finger: 손가락(없으면 null), rand: 0..1 */
export function stepCat(
  cat: Cat,
  bubbles: readonly Bubble[],
  finger: Spot | null,
  rand: () => number,
  dt: number,
): CatMove {
  const move: CatMove = { paw: null, hasLeft: false, hasSettled: false };
  cat.grace = drain(cat.grace, 1, dt);
  if (cat.mode !== "walk") {
    cat.timer -= dt;
    // 남은 방울이 전부 몸 밑이면 기다리게 하지 않고 바로 비켜 준다
    const isHogging = cat.mode === "nap" && !hasFreeBubble(cat, bubbles) && hasBubble(bubbles);
    if (isHogging) cat.timer = Math.min(cat.timer, 0.25);
    if (cat.timer > 0) return move;
    cat.to = pickBed(cat, bubbles, finger, rand);
    cat.mode = "walk";
    cat.pawIn = PAW_EVERY;
    move.hasLeft = true;
    return move;
  }
  const du = cat.to.u - cat.u,
    dv = cat.to.v - cat.v,
    far = Math.hypot(du, dv),
    reach = SPEED * dt;
  if (far <= reach) {
    cat.u = cat.to.u;
    cat.v = cat.to.v;
    cat.mode = "nap";
    cat.timer = NAP;
    cat.grace = GRACE;
    move.hasSettled = true;
    return move;
  }
  cat.u += (du / far) * reach;
  cat.v += (dv / far) * reach;
  cat.pawIn -= dt;
  if (cat.pawIn > 0) return move;
  cat.pawIn += PAW_EVERY;
  cat.paws += 1;
  // 왼발 오른발 번갈아 — 가는 길의 옆으로 조금씩 벌려 디딘다
  const side = cat.paws % 2 === 0 ? 0.3 : -0.3;
  move.paw = { u: cat.u - (dv / far) * side, v: cat.v + (du / far) * side };
  return move;
}

/* ─── 내부 ─────────────────────────── */

function hasBubble(bubbles: readonly Bubble[]): boolean {
  return bubbles.some((bubble) => bubble.state === "up");
}

function hasFreeBubble(cat: Cat, bubbles: readonly Bubble[]): boolean {
  return bubbles.some((bubble) => bubble.state === "up" && apart(bubble, cat) >= CAT_REACH);
}

// 다음에 누울 자리: 지금 자리와 손가락에서 떨어진 곳 가운데, 안 터진 방울이 많은 쪽을 좋아한다(꼭 하려는 데 앉는다)
function pickBed(
  cat: Cat,
  bubbles: readonly Bubble[],
  finger: Spot | null,
  rand: () => number,
): Spot {
  const scored = BEDS.filter((bed) => {
    const fromCat = apart(bed, cat),
      fromFinger = finger ? apart(bed, finger) : ROWS;
    return fromCat >= 2 && fromFinger >= 1.8;
  }).map((bed) => {
    const near = bubbles.filter((bubble) => {
      const away = apart(bubble, bed);
      return bubble.state === "up" && away < 1.6;
    });
    return { bed, score: near.length + rand() * 3 };
  });
  scored.sort((a, b) => b.score - a.score);
  return scored[0]?.bed ?? BEDS[0];
}
