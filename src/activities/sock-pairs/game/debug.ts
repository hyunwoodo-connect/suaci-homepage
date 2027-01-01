import type { SockKind } from "./kinds";

// 개발 중 시험용 — 운영 빌드에서는 NODE_ENV 비교가 상수가 되어 통째로 빠진다.
// ?probe 를 붙이면 window.__sockPairs() 가 지금 화면에 보이는 것을 돌려준다(화면을 읽는 손을 자동으로 흉내 낼 때 쓴다).
// 눈에 보이는 것만 준다 — 내가 든 무늬와 삐져나온 발끝들의 무늬와 자리. 어느 것이 진짜인지는 무늬를 견줘야 안다

/** 시험 창구가 보여 주는 판 */
export interface Probe {
  count: number;
  strikes: number;
  isCleared: boolean;
  isBlocked: boolean;
  /** 내가 든 한 짝의 무늬(몸짓 중에는 null) */
  held: SockKind | null;
  /** 삐져나온 발끝들: 무늬와 누를 자리(px) */
  toes: { place: string; kind: SockKind; x: number; y: number }[];
  /** 당기는 중이면 저쪽이 주는 힘(0..1)과 풀렸나 — 화면에서는 늘어난 양말의 굵기·떨림·색으로 보인다. 아니면 null */
  tug: {
    tension: number;
    isSlack: boolean;
    stage: number;
    need: number;
    strain: number;
    reach: number;
    given: number;
    sinceMs: number;
  } | null;
  /** 고양이와 내 발의 자리(px), 고양이가 내 짝을 물고 있나, 내 발에 양말이 신겨 있나 */
  cat: { x: number; y: number; isBiting: boolean };
  foot: { x: number; y: number; isSocked: boolean };
}

/** 내 몸이 차지한 상자 둘(세계, [작은 x·y·z, 큰 x·y·z]): 무릎 아래(low)와 머리 아래(all) */
export interface BodyBoxes {
  low: number[];
  all: number[];
}

interface DebugWindow {
  __sockPairs?: () => Probe;
  __sockPairsTurn?: (yaw: number) => void;
  __sockPairsBody?: () => BodyBoxes | null;
}

/** ?seed=숫자 가 있으면 그 씨앗(개발에서만). 없으면 null */
export function devSeed(): number | null {
  if (process.env.NODE_ENV === "production") return null;
  const seed = new URLSearchParams(location.search).get("seed");
  if (seed === null) return null;
  const n = Number(seed);
  return n >>> 0;
}

/** ?probe 가 있으면 시험 창구를 창에 건다(개발에서만). turn: 아바타를 선 채로 돌려 세운다(발을 사방에서 본다). body: 내 몸이 차지한 상자를 잰다. 떼는 함수를 돌려준다 */
export function exposeProbe(
  read: () => Probe,
  turn: (yaw: number) => void,
  body: () => BodyBoxes | null,
): () => void {
  if (process.env.NODE_ENV === "production") return () => {};
  if (!new URLSearchParams(location.search).has("probe")) return () => {};
  const w = window as unknown as DebugWindow;
  w.__sockPairs = read;
  w.__sockPairsTurn = turn;
  w.__sockPairsBody = body;
  return () => {
    delete w.__sockPairs;
    delete w.__sockPairsTurn;
    delete w.__sockPairsBody;
  };
}
