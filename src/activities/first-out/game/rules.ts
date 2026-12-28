// 먼저 나갈게요의 숫자들. 판정(round)과 그리기가 같이 읽는다 — 길이는 칸, 시간은 ms

/** 한 층: 화면에 적는 이름, 바닥에 크게 적는 표시, 그 층의 모든 판이 똑같이 갖는 최소 수 */
export interface Floor {
  name: string;
  mark: string;
  moves: number;
}

/** 지하 3층부터 지상까지. 층마다 최소 수가 정해져 있어 어느 판이 걸려도 어려움이 같다(pool.test 가 지킨다) */
export const FLOORS: readonly Floor[] = [
  { name: "지하 3층", mark: "B3", moves: 3 },
  { name: "지하 2층", mark: "B2", moves: 6 },
  { name: "지하 1층", mark: "B1", moves: 9 },
];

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
