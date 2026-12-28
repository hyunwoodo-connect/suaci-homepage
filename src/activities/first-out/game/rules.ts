// 차 좀 뺄게요의 숫자들. 판정(round)과 그리기가 같이 읽는다 — 길이는 칸, 시간은 ms

/**
 * 한 층: 화면에 적는 이름, 바닥에 크게 적는 표시, 그 층의 모든 판이 똑같이 갖는 최소 수,
 * 전화가 오기 전까지 밀 수 있는 횟수(최소 수의 두 배. 배우는 첫 층은 제한이 없다 — null)
 */
export interface Floor {
  name: string;
  mark: string;
  moves: number;
  pushes: number | null;
}

/** 지하 3층부터 지상까지. 층마다 최소 수가 정해져 있어 어느 판이 걸려도 어려움이 같다(pool.test 가 지킨다) */
export const FLOORS: readonly Floor[] = [
  { name: "지하 3층", mark: "B3", moves: 3, pushes: null },
  { name: "지하 2층", mark: "B2", moves: 6, pushes: 12 },
  { name: "지하 1층", mark: "B1", moves: 9, pushes: 18 },
];

/** 깬 적이 있는 사람의 첫 층은 한 수 더 깊다 — 두 번째 판부터 첫 층이 같은 모양으로 지나가지 않게 */
export const BACK_MOVES = 4;

/**
 * 밀기를 다 쓰고도 못 나가면 전화가 온다("차 좀 빼 주세요") — 그 층이 새 판으로 다시 깔린다. 시계는 계속 간다.
 * 전화는 받을 때마다 길어진다: 생각 없이 미는 손은 전화만 받다가 시간을 다 쓴다
 */
export const CALL_MS = 2400,
  CALL_MORE_MS = 800,
  CALL_MAX_MS = 6400;
/** 전화가 울리는 몫(나머지 동안 새 판이 내려온다) */
export const CALL_RING_PART = 0.6;
/** 남은 밀기가 이만큼이면 게이지가 깜빡인다 */
export const PUSHES_LOW = 3;

/** 손가락에서 이만큼 안에 있는 가장 가까운 차를 잡는다 — 차 사이 틈을 눌러도 잡힌다 */
export const GRAB_REACH = 0.3;
/** 길이 뚫린 내 차는 이만큼만 밀어도 출구까지 나간다 */
export const EXIT_FLICK = 0.5;
/** 막힌 쪽으로 이만큼 더 밀면 막은 것이 덜컹한다 */
export const BUMP_PUSH = 0.18;
/** 내 차가 빠져나간 뒤 다음 층이 열리기까지 */
export const LEAVE_MS = 700;
/**
 * 풀이에 다가서지 못한 채 이만큼 지나면 다음 한 수를 손으로 짚어 준다. 첫 층은 배우는 층이라 짧고,
 * 짚어 준 대로 따라온 손에게는 다음 수를 더 빨리 짚는다(영 막힌 사람도 2분 안에 나가게).
 * 짚어 주기만 기다리는 손은 한 수에 몇 초씩 걸리므로 스스로 푸는 손을 이길 수 없다
 */
export const HINT_WAIT_MS = 8000,
  HINT_AGAIN_MS = 3500,
  FIRST_HINT_WAIT_MS = 2500;
/** 2·3층에서 이만큼 못 다가서면 먼저 밀어야 할 차만 깜빡인다(어디로 밀지는 아직 안 알려 준다) */
export const NUDGE_WAIT_MS = 4500;
