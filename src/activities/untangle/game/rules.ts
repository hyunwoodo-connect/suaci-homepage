// 꼬인 하루의 숫자들. 판정(round)과 그리기가 같이 읽는다 — 길이는 탁자 위의 m, 시간은 초

/** 구슬이 놓이는 판의 반 너비·반 깊이(m). x 는 옆, y 는 앞(+가 내 쪽) */
export const HALF_W = 0.5,
  HALF_H = 0.62;
/** 구슬은 판의 가장자리에서 이만큼 안쪽까지만 간다 */
export const EDGE_PAD = 0.07;
/** 구슬의 반지름과, 두 구슬의 가운데가 떨어져 있어야 하는 거리 */
export const BEAD_RADIUS = 0.052,
  BEAD_GAP = 0.135;
/** 손가락에서 이 안에 있는 가장 가까운 구슬을 집는다 — 그림(반지름)보다 훨씬 넓다 */
export const PICK_REACH = 0.19;
/** 끌려가는 구슬의 가장 빠른 빠르기(m/초) — 손보다 조금 묵직하게 따라온다 */
export const BEAD_SPEED = 2.2;
/** 놓은 구슬이 탁자에 내려앉기까지 — 그 뒤에 풀렸는지 본다 */
export const DROP_SECONDS = 0.2;
/** 이만큼도 안 옮긴 것은 옮긴 것으로 세지 않는다(톡 건드린 것) */
export const MOVE_MIN = 0.03;
/** 풀린 줄이 팽팽히 펴져 치워지기까지 · 다음 줄이 탁자에 쏟아져 자리 잡기까지 */
export const SNAP_SECONDS = 1.5,
  DEAL_SECONDS = 1.55;
/** 마지막에 이어폰을 감는 바퀴 수 · 감기는 가장 빠른 빠르기(바퀴/초) · 감기 전에 이어폰이 펼쳐지는 시간 */
export const WIND_TURNS = 11,
  WIND_RATE = 1.5,
  WIND_INTRO = 1.3;
/** 손이 앞서 돌려 둔 만큼만 더 감긴다(바퀴) — 손을 멈추면 곧 멈춘다 */
export const WIND_SLACK = 0.2;
/** 고양이가 발을 내밀기 시작하는 때와 줄을 치는 때(그 줄을 받은 뒤, 초) */
export const CAT_TELL_AT = 6.2,
  CAT_SWAT_AT = 7.6;
/** 고양이가 한 번에 치는 구슬 수 */
export const CAT_SWATS = 2;
/** 나아지지 않은 채 이만큼 지나면 옮길 구슬이 반짝인다: 처음 · 앞의 줄에서도 막혔을 때 · 같은 줄에서 다시 */
export const HINT_FIRST = 7,
  HINT_SOON = 4,
  HINT_AGAIN = 0.7;
/** 한 줄에 오래 머물면(이 시간 + 옮길 구슬마다 더) 반짝임이 이어서 온다 */
export const SLOW_BASE = 3,
  SLOW_PER_MOVE = 0.8;
/** 반짝이는 자리에 이만큼 가까이 놓으면 제자리에 붙는다 */
export const HINT_SNAP = 0.1;
