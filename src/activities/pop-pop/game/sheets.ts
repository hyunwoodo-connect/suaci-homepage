// 뽁뽁이 판의 생김새. 칸은 가로 COLS × 세로 ROWS, 자리는 칸 단위(u: 가로, v: 세로 — 0 이 아바타 쪽)
// 첫 판은 맨 방울이고, 그 뒤로는 변주가 판마다 다른 차례로 섞여 나온다: 큰 방울(꾹 눌러야 터진다)·테이프(끝을 잡고 뜯어야 그 밑이 터진다)·고양이(건드리면 안 된다)

import { shuffled } from "@/lib/game-kit/random";
import type { Rng } from "@/lib/game-kit/random";

/** 두 자리 사이의 거리(칸) */
export function apart(a: Spot, b: Spot): number {
  const du = a.u - b.u,
    dv = a.v - b.v;
  return Math.hypot(du, dv);
}

/** 판의 칸 수 */
export const COLS = 6,
  ROWS = 8;

/** 판 위의 자리(칸 단위) */
export interface Spot {
  u: number;
  v: number;
}

/** 방울 하나 */
export interface Bubble {
  id: number;
  /** 큰 방울은 네 칸을 차지하고 꾹 눌러야 터진다 */
  isBig: boolean;
  u: number;
  v: number;
  /** up: 부풀어 있다 · down: 눌려서 터질 차례를 기다린다 · flat: 터졌다 */
  state: "up" | "down" | "flat";
  /** 덮고 있는 테이프(없으면 null)와, 그 테이프의 잡는 끝에서 얼마나 먼가(0..1) */
  tape: number | null;
  along: number;
  /** 큰 방울: 지금까지 눌린 시간(초) — 손이 떠나면 천천히 빠진다 */
  held: number;
}

/** 테이프 한 줄. tab: 잡는 끝(접혀 올라와 있다) */
export interface Tape {
  from: Spot;
  to: Spot;
  tab: Spot;
  /** 손이 당긴 데까지(0..1)와 실제로 뜯긴 데까지 */
  pull: number;
  peel: number;
  isOff: boolean;
  /** 테이프 위를 문지른 횟수 — 많이 문지르면 들떠서 저절로 떨어진다 */
  wear: number;
  /** 방금 문질러서, 다시 문지른 것으로 쳐 주기까지 남은 시간(초) */
  rest: number;
}

/** 판 하나의 설계: map 의 글자는 o 방울 · B 큰 방울의 왼쪽 위 · b 큰 방울이 덮은 칸 · . 빈 칸 */
interface SheetPlan {
  map: readonly string[];
  /** 테이프: [잡는 끝의 칸, 반대쪽 끝의 칸] */
  tapes: readonly (readonly [Spot, Spot])[];
  /** 고양이가 처음 눕는 자리(없으면 고양이가 안 오는 판) */
  cat: Spot | null;
}

/** 막 깔린 판 */
export interface Sheet {
  bubbles: Bubble[];
  tapes: Tape[];
  /** 칸 → 그 칸의 방울 번호(없으면 -1) */
  cells: number[];
  cat: Spot | null;
}

const FULL = ["oooooo", "oooooo", "oooooo", "oooooo", "oooooo", "oooooo", "oooooo", "oooooo"];
const ROUNDED = ["..oo..", "oooooo", "oooooo", "oooooo", "oooooo", "oooooo", "oooooo", "..oo.."];
const RING = [".oooo.", "oooooo", "oooooo", "oo..oo", "oo..oo", "oooooo", "oooooo", ".oooo."];
const DIAMOND = ["..oo..", ".oooo.", "oooooo", "oooooo", "oooooo", "oooooo", ".oooo.", "..oo.."];
const HEART = [".o..o.", "oooooo", "oooooo", "oooooo", ".oooo.", ".oooo.", "..oo..", "......"];
const row = (v: number, isTabLeft: boolean): readonly [Spot, Spot] => {
  const left = { u: 0, v },
    right = { u: COLS - 1, v };
  return isTabLeft ? [left, right] : [right, left];
};
// 세로 테이프의 잡는 끝은 손 가까운 아래쪽에 둔다
const column = (u: number): readonly [Spot, Spot] => [
  { u, v: ROWS - 1 },
  { u, v: 0 },
];

/** 깨는 판의 순서 — 뒤로 갈수록 변주가 겹친다 */
const PLANS: readonly SheetPlan[] = [
  { map: FULL, tapes: [], cat: null },
  {
    map: ["oooooo", "oBbooo", "obbooo", "oooBbo", "ooobbo", "oBbooo", "obbooo", "oooooo"],
    tapes: [],
    cat: null,
  },
  { map: ROUNDED, tapes: [row(2, true), row(5, false)], cat: { u: 4.5, v: 6 } },
  { map: RING, tapes: [], cat: { u: 3, v: 4 } },
  {
    map: ["oooooo", "oooooo", "oBbooo", "obbooo", "ooooBb", "oooobb", "oooooo", "oooooo"],
    tapes: [row(1, false), row(6, true)],
    cat: { u: 1.5, v: 4.5 },
  },
  {
    map: ["ooooBb", "oooobb", "oooooo", "Bboooo", "bboooo", "oooooo", "ooBboo", "oobboo"],
    tapes: [],
    cat: { u: 4, v: 3.5 },
  },
  { map: DIAMOND, tapes: [column(1), column(4)], cat: { u: 3, v: 2 } },
  // 숨 돌리는 판: 방해 없이 하트만
  { map: HEART, tapes: [], cat: null },
  {
    map: ["oooooo", "oooooo", "oBbooo", "obbooo", "oooBbo", "ooobbo", "oooooo", "oooooo"],
    tapes: [row(0, true), row(7, false)],
    cat: { u: 4.5, v: 2.5 },
  },
];

/** 깨는 데 쓰는 판의 수 */
export const SHEET_COUNT = PLANS.length;

/** 이번 판에서 판을 까는 차례와, 판마다 좌우를 뒤집나 */
export interface SheetOrder {
  picks: readonly number[];
  flips: readonly boolean[];
}

/** 설계 그대로의 차례 */
export const PLAIN_ORDER: SheetOrder = {
  picks: PLANS.map((_, i) => i),
  flips: PLANS.map(() => false),
};

/** 이번 판의 차례: 첫 판(맨 방울)과 숨 돌리는 하트·마지막 판은 제자리, 그 사이는 섞이고 판마다 좌우가 뒤집히기도 한다 */
export function drawOrder(rng: Rng): SheetOrder {
  const [first, ...rest] = PLAIN_ORDER.picks,
    inner = rest.slice(0, -2),
    middle = shuffled(inner, rng);
  const picks = [first, ...middle, ...rest.slice(-2)];
  return { picks, flips: picks.map(() => rng() < 0.5) };
}

/** n 번째(0부터) 판을 깐다. 준비한 판을 다 쓰면 변주가 있는 판들을 되풀이한다(계속 놀기) */
export function laySheet(n: number, order: SheetOrder = PLAIN_ORDER): Sheet {
  const extra = n - PLANS.length,
    looped = 1 + (extra % (PLANS.length - 1));
  const at = n < PLANS.length ? n : looped,
    known = PLANS[order.picks[at]],
    plan = order.flips[at] ? mirrored(known) : known;
  const bubbles: Bubble[] = [];
  const cells = new Array<number>(COLS * ROWS).fill(-1);
  plan.map.forEach((line, r) => {
    [...line].forEach((mark, c) => {
      if (mark !== "o" && mark !== "B") return;
      const isBig = mark === "B",
        half = isBig ? 1 : 0.5,
        id = bubbles.length;
      const u = c + half,
        v = r + half;
      bubbles.push({ id, isBig, u, v, state: "up", tape: null, along: 0, held: 0 });
      const span = isBig ? 2 : 1;
      for (let dr = 0; dr < span; dr += 1)
        for (let dc = 0; dc < span; dc += 1) cells[(r + dr) * COLS + c + dc] = id;
    });
  });
  const tapes = plan.tapes.map((ends, i) => stickTape(i, ends, bubbles, cells));
  return { bubbles, tapes, cells, cat: plan.cat };
}

/** 그 자리의 칸에 있는 방울(판 밖이거나 빈 칸이면 null) */
export function bubbleAt(sheet: Pick<Sheet, "bubbles" | "cells">, { u, v }: Spot): Bubble | null {
  if (u < 0 || v < 0 || u >= COLS || v >= ROWS) return null;
  const id = sheet.cells[Math.floor(v) * COLS + Math.floor(u)];
  return id < 0 ? null : sheet.bubbles[id];
}

/** 처음 n 장의 판에 있는 방울의 수 */
export function bubblesIn(n: number): number {
  let sum = 0;
  for (let i = 0; i < n; i += 1) sum += laySheet(i).bubbles.length;
  return sum;
}

/* ─── 내부 ─────────────────────────── */

// 좌우를 뒤집은 판. 큰 방울의 왼쪽 위(B)는 뒤집으면 오른쪽 위가 되므로 다시 왼쪽으로 옮긴다
function mirrored(plan: SheetPlan): SheetPlan {
  const map = plan.map.map((line) => [...line].reverse().join("").replaceAll("bB", "Bb")),
    turn = ({ u, v }: Spot) => ({ u: COLS - 1 - u, v }),
    tapes = plan.tapes.map(([tab, end]) => [turn(tab), turn(end)] as const),
    cat = plan.cat && { u: COLS - plan.cat.u, v: plan.cat.v };
  return { map, tapes, cat };
}

/** 잡는 끝이 첫 칸의 가운데에서 바깥으로 나간 만큼(칸) */
const TAB_OUT = 0.1;

// 칸에서 칸까지 index 번째 테이프를 붙이고, 그 밑의 방울에 테이프 번호를 적는다
function stickTape(
  index: number,
  [tabCell, endCell]: readonly [Spot, Spot],
  bubbles: Bubble[],
  cells: number[],
): Tape {
  const from = { u: tabCell.u + 0.5, v: tabCell.v + 0.5 },
    to = { u: endCell.u + 0.5, v: endCell.v + 0.5 };
  const length = apart(to, from),
    du = (to.u - from.u) / length,
    dv = (to.v - from.v) / length;
  for (let step = 0; step <= length; step += 1) {
    const atU = from.u + du * step,
      atV = from.v + dv * step;
    const u = Math.floor(atU),
      v = Math.floor(atV),
      id = cells[v * COLS + u];
    if (id < 0) continue;
    bubbles[id].tape = index;
    bubbles[id].along = (step + 0.5) / (length + 1);
  }
  const tab = { u: from.u - du * TAB_OUT, v: from.v - dv * TAB_OUT };
  return { from, to, tab, pull: 0, wear: 0, rest: 0, peel: 0, isOff: false };
}
