import type { PestKind } from "./course";

/** 부딪혔을 때 튀어 오르는 말 — 종류마다 돌아가며 */
const QUIPS: Readonly<Record<PestKind, readonly string[]>> = {
  chat: ["읽어 버림", "1이 사라짐", "답장은 내일"],
  docs: ["서류 받음", "못 본 걸로"],
  invite: ["회의 수락됨", "참석 눌러 버림"],
};

/** kind 에 turn 번째로 부딪혔을 때의 말 */
export function quipOf(kind: PestKind, turn: number): string {
  const lines = QUIPS[kind];
  return lines[turn % lines.length];
}
