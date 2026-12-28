// 차 좀 뺄게요의 숫자들. 판정(round)과 그리기가 같이 읽는다 — 길이는 칸, 시간은 ms

/** 하루: 화면에 적는 이름, 바닥에 크게 적는 표시, 그날의 모든 판이 똑같이 갖는 최소 수(민 차는 끝까지 굴러간다) */
export interface Day {
  name: string;
  mark: string;
  moves: number;
}

/**
 * 월요일부터 금요일까지의 퇴근길 — 주차장은 하나고 날마다 막은 차들이 바뀐다.
 * 날마다 최소 수가 정해져 있어 어느 판이 걸려도 어려움이 같다(pool.test 가 지킨다).
 * 금요일은 길이 뚫린 순간 차가 굴러오므로(roll.ts) 붙잡거나 도로 밀어야 한다
 */
export const DAYS: readonly Day[] = [
  { name: "월요일", mark: "월", moves: 2 },
  { name: "화요일", mark: "화", moves: 3 },
  { name: "수요일", mark: "수", moves: 4 },
  { name: "목요일", mark: "목", moves: 4 },
  { name: "금요일", mark: "금", moves: 4 },
];

/** 깬 적이 있는 사람의 월요일은 한 수 더 깊다 — 두 번째 판부터 첫날이 같은 모양으로 지나가지 않게 */
export const BACK_MOVES = 3;

/** 차를 한 번 밀면 이만큼은 손이 묶인다(달려가 어깨로 밀고 차가 굴러가 설 때까지) */
export const PUSH_MS = 620;
/** 막힌 쪽으로 밀면 미끄러져 엉덩방아를 찧는다 — 일어날 때까지 손이 묶인다 */
export const FLOP_MS = 1250;
/**
 * 엉덩방아를 연달아 이만큼 찧으면 전화가 온다("차 좀 빼 주세요") — 받는 동안 손이 묶인다. 시계는 계속 간다.
 * 전화는 받을 때마다 길어진다: 보지 않고 마구 미는 손은 엉덩방아와 전화로 시간을 다 쓴다
 */
export const FLOPS_TO_CALL = 3;
/** 전화 한 통의 길이와, 받을 때마다 늘어나는 만큼 · 그 끝 */
export const CALL_MS = 2400,
  CALL_MORE_MS = 800,
  CALL_MAX_MS = 6400;

/** 손가락에서 이만큼(칸) 안에 있는 가장 가까운 차를 잡는다 — 차 사이 틈을 눌러도 잡힌다 */
export const GRAB_REACH = 0.3;
/** 내 차가 빠져나간 뒤 다음 날의 차들이 들어서기까지 */
export const LEAVE_MS = 1900;
/**
 * 풀이에 다가서지 못한 채 이만큼 지나면 짝(양)이 다음에 밀 차와 쪽을 짚어 준다. 월요일은 배우는 날이라 짧다.
 * 짚어 주기만 기다리는 손은 스스로 미는 서툰 손보다 느리다(짚어 주기는 영 막힌 사람을 꺼내는 것이지 정답지가 아니다)
 */
export const HINT_WAIT_MS = 9000,
  HINT_AGAIN_MS = 7000,
  FIRST_HINT_WAIT_MS = 2500;
/** 이만큼 못 다가서면 먼저 밀어야 할 차만 눈을 깜빡이며 들썩인다(어느 쪽으로 밀지는 안 알려 준다) */
export const NUDGE_WAIT_MS = 3500;
/** 금요일에 길이 뚫린 순간 사이드 풀린 차가 굴러오는 시간 — 그동안 그 차를 마주 밀면 붙잡는다 */
export const ROLL_MS = 1700;
