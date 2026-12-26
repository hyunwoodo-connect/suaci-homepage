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
/** 끌려가는 구슬의 가장 빠른 빠르기(m/초) — 손을 바짝 따라오되 순간 이동은 하지 않는다 */
export const BEAD_SPEED = 6;
/** 놓은 구슬이 탁자에 내려앉기까지 — 그 뒤에 풀렸는지 본다 */
export const DROP_SECONDS = 0.12;
/** 이만큼도 안 옮긴 것은 옮긴 것으로 세지 않는다(톡 건드린 것) */
export const MOVE_MIN = 0.03;
/** 풀린 줄이 팽팽히 펴져 치워지기까지 · 다음 줄이 쏟아진 뒤 저절로 판이 열리기까지 · 쏟아지는 중에도 이때부터는 집을 수 있다 */
export const SNAP_SECONDS = 0.7,
  DEAL_SECONDS = 0.6,
  DEAL_GRAB = 0.2;
/** 마지막에 이어폰을 감는 바퀴 수 · 감기는 가장 빠른 빠르기(바퀴/초) · 감기 전에 이어폰이 펼쳐지는 시간 */
export const WIND_TURNS = 6,
  WIND_RATE = 5,
  WIND_INTRO = 0.5;
/** 손이 앞서 돌려 둔 만큼만 더 감긴다(바퀴) — 손을 멈추면 곧 멈춘다 */
export const WIND_SLACK = 0.4;
/** 고양이가 발을 내밀기 시작하는 때와 줄을 치는 때(그 줄을 받은 뒤, 초) — 그 사이에 발을 누르면 쫓겨난다 */
export const CAT_TELL_AT = 6,
  CAT_SWAT_AT = 8.5;
/** 고양이가 한 번에 치는 구슬 수 */
export const CAT_SWATS = 2;
/** 고양이 발이 나오는 자리(판의 오른쪽 위 — 엄지가 덜 가리는 곳)와, 눌러 쫓을 때 닿는 거리 */
export const CAT_X = 0.34,
  CAT_Y = -0.5,
  CAT_REACH = 0.22;
/** 나아지지 않은 채 이만큼 지나면 옮길 구슬이 반짝인다: 처음 · 한 번 본 줄에서 · 헤매는 손에게 · 알려 준 대로 놓은 뒤 */
export const HINT_FIRST = 5.5,
  HINT_NEXT = 4,
  HINT_LOST = 1.5,
  HINT_AGAIN = 1.5;
/** 구슬이 반짝인 뒤에도 그대로면 놓을 자리(고리)까지 보인다: 처음 · 알려 준 대로 놓은 뒤 · 헤매는 손에게 */
export const SPOT_FIRST = 2.5,
  SPOT_AGAIN = 1.2,
  SPOT_LOST = 0.4;
/** 헤매는 손으로 치는 것: 이만큼(m) 넘게 옮긴 것만 세고, 그 줄을 받은 지 이만큼(초) 지나야 한다 — 제자리에서 흔들어 답을 얻지 못하게 */
export const STRAY_MIN = 0.1,
  LOST_FROM = 8;
/** 반짝이는 자리에 이만큼 가까이 놓으면 제자리에 붙는다 */
export const HINT_SNAP = 0.1;
