// 판의 치수와 빠르기. 길이는 m, 시간은 초 — 판정(round)과 그리기가 같이 읽는다

/** 공이 도는 네모: 가운데에서 옆벽까지, 천장의 높이 */
export const HALF_WIDTH = 1.8,
  CEILING = 7;
/** 쿠션 윗면의 높이와 쿠션의 두께 — 이 두께 안으로 들어온 공은 아직 받아낸 것으로 친다 */
export const PADDLE_Y = 2.16,
  PADDLE_DEPTH = 0.2;
/** 쿠션의 폭: 보통 때와 넓어졌을 때, 넓어져 있는 시간 */
export const PADDLE_WIDTH = 0.96,
  WIDE_WIDTH = 1.56,
  WIDE_SECONDS = 9;
/** 쿠션 끝에 맞았을 때 튀는 각도(위쪽에서 벌어진 정도, 라디안) */
export const EDGE_ANGLE = 1.02;
/** 공의 반지름과, 이 높이 밑으로 내려가면 놓친 것 */
export const BALL_RADIUS = 0.13,
  LOST_Y = 0.14;
/** 공의 빠르기: 처음과 가장 빠를 때, 그리고 거기에 이르기까지 안 놓치고 받아야 하는 수 */
export const SPEED_FROM = 4.4,
  SPEED_TO = 6.6,
  RALLY_FULL = 18;
/** 공은 이보다 눕지 않는다(빠르기에 대한 위아래 몫) — 옆벽 사이만 오가는 일이 없게 */
export const MIN_RISE = 0.36;
/** 한꺼번에 도는 공은 이만큼까지 */
export const MAX_BALLS = 4;

/** 포스트잇이 붙는 칸: 가로·세로 수, 칸의 크기, 맨 아래 줄 가운데의 높이 */
export const COLS = 8,
  ROWS = 7,
  CELL_WIDTH = 0.44,
  CELL_HEIGHT = 0.4,
  ROW0_Y = 4.12;
/** 포스트잇 한 장이 공을 막는 네모(가운데에서 끝까지) — 칸보다 조금 작아 사이로 벽이 보인다 */
export const NOTE_HALF_WIDTH = 0.2,
  NOTE_HALF_HEIGHT = 0.18;

/** 뗄 장수(goal.ts 의 count 와 같다), 처음 붙어 있는 장수 */
export const GOAL = 72,
  START_NOTES = 36;
/** 나머지는 놀고 있을 때 이만큼씩 더 붙는다: 첫 번째가 붙는 때와, 늦어도 마지막이 붙는 때 */
export const BATCH = 2,
  FIRST_BATCH_AT = 3,
  LAST_BATCH_AT = 40;
/** 벽이 이만큼 비면 때를 기다리지 않고 바로 더 붙는다 — 잘 떼는 사람이 빈 벽 앞에서 기다리지 않게. 묶음 사이는 적어도 BATCH_GAP 초 */
export const LOW_WALL = 10,
  BATCH_GAP = 0.35;
/** 빨리 붙는 데도 한도가 있다: 마지막 묶음은 이때 전에는 안 붙고, 그 앞의 묶음들은 HOLD_EVERY 초씩 먼저다 — 기록의 바닥(서버는 30초 밑을 받지 않는다) */
export const HOLD_UNTIL = 31,
  HOLD_EVERY = 1.2;
/** 공을 놓치면 뗀 것 가운데 이만큼이 다시 붙는다 */
export const REDO = 3;
/** 처음 이만큼은 쿠션이 넓다 — 첫 공은 놓치기 어렵다 */
export const EASY_SECONDS = 9;
/** 판이 길어지면 봐준다: 이때부터 다시 붙는 장수가 하나씩 줄고, 마지막 때부터는 쿠션이 내내 넓다 */
export const MERCY_AT: readonly number[] = [45, 60],
  MERCY_WIDE_AT = 68;
/** 그래도 안 끝나면 이때부터 포스트잇이 제풀에 한 장씩 떨어진다 — 서툰 사람도 한 판이 길어지지 않게 */
export const TIRED_AT = 75,
  TIRED_EVERY = 0.55;
/** 쿠션을 이만큼(초) 안 움직였으면 놀고 있지 않은 것이다 — 손을 놓고 있으면 제풀에 떨어지지 않는다 */
export const IDLE_AFTER = 4;
/** 놓친 뒤 새 공이 쏘아지기까지 */
export const SERVE_SECONDS = 0.8;
/** 이 안에 또 떼면 이어진 것이다 */
export const CHAIN_GAP = 1.15;
/** 이만큼 아무것도 못 맞히면 공이 슬쩍 포스트잇 쪽으로 꺾인다 — 마지막 몇 장에서 헛도는 일이 없게 */
export const STALE_AFTER = 2.8,
  STEER_PER_SECOND = 0.2,
  STEER_MOST = 0.9;
/** 마지막 몇 장(더 붙을 것이 없을 때)에는 더 빨리, 더 많이 꺾는다 */
export const LAST_FEW = 5,
  STALE_AFTER_LAST = 0.3,
  STEER_PER_SECOND_LAST = 1.5,
  STEER_MOST_LAST = 1.4;
/** 갈라져 나온 공은 이만큼만 논다 — 안 놓치는 사람이 공 넷을 끝까지 끌고 가지 못하게 */
export const TWIN_SECONDS = 6;
/** 계속 놀 때 새 포스트잇이 붙는 틈과, 벽에 늘 있게 하는 장수 */
export const FREE_BATCH_EVERY = 1.5,
  FREE_WALL = 16;
