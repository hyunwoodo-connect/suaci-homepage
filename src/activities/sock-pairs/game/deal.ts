import type { Rng, SockKind } from "./kinds";
import { pickIndex, shuffled } from "./kinds";

// 양말의 무늬는 깔 때가 아니라 처음 뒤집는 순간에 정해진다(어느 자리를 누르든 다음 무늬가 나온다).
// 그래서 운이 기록을 가르지 않는다: 처음 보는 양말 둘이 우연히 짝인 일이 없고,
// 한 통을 하나도 안 틀리고 개는 데 드는 판의 수가 판마다 같다. 남는 것은 외운 만큼과 손의 빠르기다.

/**
 * 뒤집는 판 하나의 모양(하나도 안 틀리는 손 기준).
 * pair: 처음 보는 무늬 둘 / mate: 아까 본 양말의 짝 하나 / mix: 처음 보는 무늬 하나와 아까 본 다른 양말의 짝
 * gift: 같은 무늬 둘 — 한 판의 맨 처음에만 온다(첫 두 장은 무엇을 눌러도 맞는다)
 */
export type Turn = "pair" | "mate" | "mix" | "gift";

/** 한 번에 짝 없이 외우고 있어야 하는 양말의 최대 수 */
export const LOAD_CAP = 4;

/**
 * 한 통(pairs 켤레)을 개는 판의 순서. doubles 는 pair 판의 수.
 * isOpening 이면 한 켤레를 거저 맞는 첫 두 장(gift)으로 떼고, 그다음을 '둘 보고 → 바로 짝'으로 둔다
 */
export function turnsFor(pairs: number, doubles: number, rng: Rng, isOpening: boolean): Turn[] {
  if (isOpening) {
    const others = pairs - 1,
      rest = orderedTurns(others, doubles, rng, true);
    return ["gift", ...rest];
  }
  return orderedTurns(pairs, doubles, rng, false);
}

/** 판의 순서를 양말이 나오는 순서로 푼다(kinds: 이 통의 무늬) */
export function schedule(kinds: readonly SockKind[], turns: readonly Turn[], rng: Rng): SockKind[] {
  const fresh = shuffled(kinds, rng),
    waiting: SockKind[] = [],
    out: SockKind[] = [];
  const takeFresh = () => {
    const kind = fresh.pop();
    if (kind === undefined) throw new Error("sock-pairs: 무늬가 모자란다");
    return kind;
  };
  const takeWaiting = () => {
    const at = pickIndex(waiting.length, rng);
    return waiting.splice(at, 1)[0];
  };
  for (const turn of turns) {
    if (turn === "gift") {
      const kind = takeFresh();
      out.push(kind, kind);
    } else if (turn === "pair") {
      const first = takeFresh(),
        second = takeFresh();
      out.push(first, second);
      waiting.push(first, second);
    } else if (turn === "mate") {
      const mate = takeWaiting();
      out.push(mate);
    } else {
      // 짝을 먼저 뽑아 둔다 — 방금 나온 새 무늬의 짝이 같은 판에 나오지 않게
      const mate = takeWaiting(),
        first = takeFresh();
      out.push(first, mate);
      waiting.push(first);
    }
  }
  return out;
}

/** 다음에 뒤집힐 무늬를 꺼낸다(pool 에서 뺀다). avoid: 지금 열려 있는 양말의 무늬 — 다른 것이 남아 있는 한 그 짝은 내지 않는다 */
export function draw(pool: SockKind[], avoid: SockKind | null): SockKind {
  const other = pool.findIndex((kind) => kind !== avoid),
    at = Math.max(other, 0);
  return pool.splice(at, 1)[0];
}

/* ─── 내부 ─────────────────────────── */

function orderedTurns(pairs: number, doubles: number, rng: Rng, isPairFirst: boolean): Turn[] {
  const mates = doubles * 2,
    mixes = pairs - mates;
  const bag: Turn[] = [
    ...filled("pair", doubles),
    ...filled("mate", mates),
    ...filled("mix", mixes),
  ];
  // 통이 작아(많아야 여덟 판) 되는 순서가 나올 때까지 다시 섞는 편이 가장 읽기 쉽다
  for (;;) {
    const order = shuffled(bag, rng);
    if (isPairFirst && (order[0] !== "pair" || order[1] !== "mate")) continue;
    if (isPlayable(order)) return order;
  }
}

function filled(turn: Turn, count: number): Turn[] {
  return Array.from({ length: count }, () => turn);
}

// 짝 없는 양말이 있어야 그 짝이 나올 수 있고, 외울 것이 LOAD_CAP 을 넘지 않아야 한다
function isPlayable(order: readonly Turn[]): boolean {
  let waiting = 0;
  for (const turn of order) {
    if (turn !== "pair" && waiting === 0) return false;
    // mix 판은 새 무늬가 먼저 나오고 짝이 뒤따라, 잠깐 하나를 더 외운다
    const peak = turn === "pair" ? waiting + 2 : turn === "mix" ? waiting + 1 : waiting;
    if (peak > LOAD_CAP) return false;
    if (turn === "pair") waiting += 2;
    else if (turn === "mate") waiting -= 1;
  }
  return true;
}
