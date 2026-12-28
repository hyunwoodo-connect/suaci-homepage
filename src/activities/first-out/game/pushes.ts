// 밀기 세기. 판정(round)과 판 캐기(testing/mine)가 같은 셈으로 센다

/** 이 층에서 쓴 밀기: 센 횟수, 마지막으로 민 차(없으면 null)와 그 차가 밀리기 전에 서 있던 칸 */
export interface Pushes {
  used: number;
  car: number | null;
  from: number;
}

/** 아직 한 번도 안 민 층 */
export const NO_PUSHES: Pushes = { used: 0, car: null, from: 0 };

/**
 * 차를 from 에서 to 로 민 뒤의 셈. 같은 차를 이어서 민 것은 한 번으로 치고(한 칸 모자라게 놓고 다시 민 손),
 * 밀었다가 제자리로 돌려놓으면 안 민 것으로 친다 — 판이 그대로라 얻은 것이 없다
 */
export function countPush(pushes: Pushes, car: number, from: number, to: number): Pushes {
  if (pushes.car !== car) return { used: pushes.used + 1, car, from };
  if (to !== pushes.from) return pushes;
  return { used: pushes.used - 1, car: null, from: 0 };
}

/** 남은 밀기(limit 에서 쓴 것을 뺀 것)가 atLeast 보다 적으면 그만큼은 남게 채운다. 이어 밀던 차의 셈은 끊는다 */
export function topUp(pushes: Pushes, limit: number, atLeast: number): Pushes {
  const room = limit - atLeast,
    most = Math.max(0, room),
    used = Math.min(pushes.used, most);
  return { used, car: null, from: 0 };
}
