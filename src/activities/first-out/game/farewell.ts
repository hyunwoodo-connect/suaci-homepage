/** 쿵도 전화도 없이 나온 판의 한 줄들 — 주차장을 빠져나온 사람이 단톡방에 쓸 말 */
export const FAREWELLS = [
  "전화 한 통 없이 뺐다",
  "사이드 풀어 두셔서 살았다",
  "내일은 지상에 댈게요 진짜",
  "밀다 보니 팔 운동 다 했네",
] as const;

/**
 * 전화를 받은 판의 한 줄들: 몇 통 받았는지를 싣는다 — "그 전화만 아니었으면"이 다음 판의 이유다.
 * "전화 안 받으셔서"는 전화가 오간 판에서만 말이 된다
 */
export function calledFarewells(calls: number): string[] {
  return [
    `전화 ${calls}통 받고 겨우 뺐다`,
    `전화 ${calls}통, 내일은 지상에`,
    "전화 안 받으셔서 밀었어요",
  ];
}

/** 전화는 안 왔지만 쿵 한 판의 한 줄들: 몇 번 박았는지를 싣는다 */
export function bumpedFarewells(bumps: number): string[] {
  return [`쿵 ${bumps}번, 전화는 안 왔다`, `쿵 ${bumps}번은 비밀로 해 주세요`];
}

/**
 * 끝 화면의 한 줄을 고른다. last 는 바로 앞 판에 나온 줄(연달아 같은 말을 하지 않는다),
 * calls 는 이번 판에 받은 전화의 수, bumps 는 쿵 한 수
 */
export function farewell(random: () => number, last = "", calls = 0, bumps = 0): string {
  const clean: readonly string[] = bumps > 0 ? bumpedFarewells(bumps) : FAREWELLS,
    lines = calls > 0 ? calledFarewells(calls) : clean,
    fresh = lines.filter((line) => line !== last),
    roll = random() * fresh.length,
    at = Math.floor(roll);
  return fresh[at];
}

/**
 * 그 판에서 시간을 잃은 곳 한 줄: 쿵이 가장 많았던 요일("화요일 쿵 3번"). 쿵이 없었으면 그것을 적는다.
 * names 는 요일의 이름들, bumpsByDay 는 요일마다의 쿵
 */
export function lostLine(names: readonly string[], bumpsByDay: readonly number[]): string {
  const most = Math.max(0, ...bumpsByDay);
  if (most === 0) return "쿵 한 번 없이";
  const at = bumpsByDay.indexOf(most);
  return `${names[at]} 쿵 ${most}번`;
}
