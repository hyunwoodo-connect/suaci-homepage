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

/**
 * 지하 3층부터 지상까지. 층마다 최소 수가 정해져 있어 어느 판이 걸려도 어려움이 같다(pool.test 가 지킨다).
 * 지하 1층은 길이 뚫린 순간 차가 굴러와 한 번 더 막으므로(roll.ts) 손은 깔린 판의 수보다 한 수를 더 둔다
 */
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
/** 남은 밀기가 이만큼 이하면 눈금 대신 큰 숫자("4번 남음")로 바꿔 보인다 */
export const PUSHES_LOW = 4;

/** 손가락에서 이만큼 안에 있는 가장 가까운 차를 잡는다 — 차 사이 틈을 눌러도 잡힌다 */
export const GRAB_REACH = 0.3;
/** 길이 뚫린 내 차는 이만큼만 밀어도 출구까지 나간다 */
export const EXIT_FLICK = 0.5;
/** 막힌 쪽으로 이만큼 더 밀면 막은 것이 덜컹한다 */
export const BUMP_PUSH = 0.18;
/** 내 차가 빠져나간 뒤 다음 층이 열리기까지 */
export const LEAVE_MS = 700;
/**
 * 풀이에 다가서지 못한 채 이만큼 지나면 다음 한 수를 손으로 짚어 준다. 첫 층은 배우는 층이라 짧다.
 * 2·1층은 오래 기다린다 — 짚어 주기만 기다리는 손이 스스로 푸는 서툰 손보다 훨씬 느려야 한다
 * (짚어 주기는 영 막힌 사람을 꺼내는 것이지 정답지가 아니다). 짚어 준 대로 따라온 손에게도 다음 수는 한참 뒤에 짚는다
 */
export const HINT_WAIT_MS = 20000,
  HINT_AGAIN_MS = 12000,
  FIRST_HINT_WAIT_MS = 2500;
/** 2·1층에서 이만큼 못 다가서면 먼저 밀어야 할 차만 깜빡인다(어디로 밀지는 안 알려 준다) */
export const NUDGE_WAIT_MS = 4500;
/** 마지막 층에서 길이 뚫린 순간 굴러오는 차가 다 굴러오기까지 — 그동안은 손을 듣지 않는다 */
export const ROLL_MS = 650;
/** 차가 굴러온 뒤, 찬찬히 밀어 온 손에게 적어도 남겨 주는 밀기(도로 밀고 나가는 두 수의 세 배) — 다 온 데서 전화가 오면 너무 아프다 */
export const ROLL_SPARE = 6;
/**
 * 찬찬히 밀다가 전화를 받은 손에게는 새 판을 풀이의 처음 두 수를 미리 둔 채로 깐다 — 헤매는 손이 같은 깊이를 처음부터 다시 하지 않게.
 * "찬찬히"는 그 판에서 둔 수 하나에 평균 이만큼(ms) 넘게 쓴 것. 마구 미는 손은 이보다 훨씬 빨라서 늘 온전한 판을 받는다.
 * 차가 굴러온 뒤에 밀기를 남겨 주는 것도 찬찬히 민 손에게만이다
 */
export const REDEAL_HEAD_START = 2,
  CAREFUL_MOVE_MS = 1500;
