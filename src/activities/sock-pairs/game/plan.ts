import type { Rng } from "@/lib/game-kit/random";
import { shuffled } from "@/lib/game-kit/random";

import type { SockKind } from "./kinds";
import { FOOT_KINDS, PLAIN_KINDS, TWIN_SETS } from "./kinds";

// 한 판의 차림: 어떤 무늬가 어떤 차례로 나오고, 고양이가 언제 끼어드나. 판마다 씨앗으로 달라진다

/** 고양이가 끼어드는 때(맞춘 켤레의 수)와 하는 짓 */
export interface Prank {
  at: number;
  act: "sit" | "run";
}

/** 이 판의 무늬 열둘 */
export interface LineUp {
  /** 처음 바닥에 놓이는 네 켤레 */
  openers: SockKind[];
  /** 쏟아질 차례 */
  deck: SockKind[];
  /** 내 발에 신긴 것 */
  foot: SockKind;
}

/** 이 판의 무늬 열둘: 처음 넷과 내 발의 것은 색만 봐도 갈리는 무늬, 나머지 일곱에는 닮은 쌍 셋이 든다(닮은 둘은 붙어서 나온다) */
export function lineUp(rng: Rng): LineUp {
  const [foot] = shuffled(FOOT_KINDS, rng),
    others = PLAIN_KINDS.filter((kind) => kind !== foot),
    rest = shuffled(others, rng),
    openers = rest.slice(0, 4),
    singles: SockKind[][] = rest.slice(4, 5).map((kind) => [kind]),
    twins: SockKind[][] = shuffled(TWIN_SETS, rng)
      .slice(0, 3)
      .map((set) => shuffled(set, rng)),
    deck = shuffled([...twins, ...singles], rng).flat();
  return { openers, deck, foot };
}

/** 고양이가 끼어드는 때: 처음은 눌러앉기(누르면 비킨다는 것을 배운다), 그다음은 물고 달아나기, 뒤의 둘은 판마다 다르다 */
export function planPranks(rng: Rng): Prank[] {
  const early = rng() < 0.5 ? 2 : 3,
    middle = rng() < 0.5 ? 5 : 6,
    late: Prank["act"][] = rng() < 0.5 ? ["sit", "run"] : ["run", "sit"];
  return [
    { at: early, act: "sit" },
    { at: middle, act: "run" },
    { at: 8, act: late[0] },
    { at: 10, act: late[1] },
  ];
}
