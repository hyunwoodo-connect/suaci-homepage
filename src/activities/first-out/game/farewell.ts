/** 끝 화면의 한 줄들 — 주차장을 빠져나온 사람이 단톡방에 쓸 말 */
export const FAREWELLS = [
  "전화 안 받으셔서 밀었어요",
  "사이드 풀어 두셔서 살았다",
  "내일은 지상에 댈게요 진짜",
  "밀다 보니 팔 운동 다 했네",
] as const;

/** 끝 화면의 한 줄을 고른다. last 는 바로 앞 판에 나온 줄 — 연달아 같은 말을 하지 않는다 */
export function farewell(random: () => number, last = ""): string {
  const fresh = FAREWELLS.filter((line) => line !== last),
    roll = random() * fresh.length,
    at = Math.floor(roll);
  return fresh[at];
}
