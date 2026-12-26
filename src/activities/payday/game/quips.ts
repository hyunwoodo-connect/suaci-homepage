import type { Kind } from "./rules";

// 맞았을 때 머리 위에 뜨는 한마디. 월급이 어디로 새는지는 다들 안다

const QUIPS: Readonly<Partial<Record<Kind, readonly string[]>>> = {
  bill: ["관리비", "카드값", "통신비", "가스비", "보험료"],
  sub: ["또 결제됨", "구독 갱신", "안 보는데 결제"],
  gift: ["축의금", "이번 달 세 번째", "경조사비"],
};

/** 그 종류에 맞은 nth 번째의 한마디(차례로 돌아가며 쓴다) */
export function quipFor(kind: Kind, nth: number): string {
  const lines = QUIPS[kind] ?? QUIPS.bill ?? [];
  return lines[nth % lines.length] ?? "";
}
