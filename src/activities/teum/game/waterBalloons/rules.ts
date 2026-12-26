// 물풍선 놀이의 셈: 닿았나 · 가장 가까운 남은 물풍선 · 걸린 시간 글 · 화면 안 물풍선의 핀 자리 · 화면 밖 물풍선을 가리키는 자리
// · 끝 장면의 라임 물결이 퍼진 넓이.
// 장면도 화면도 모른다 — 수만 받아 수를 돌려준다

/** 세계 위의 한 점(m) */
export interface Point {
  x: number;
  y: number;
  z: number;
}

/** 화살표가 다닐 수 있는 화면 칸(px) — 위쪽 개수 알약·아래쪽 옷장 단추를 피해 안쪽으로 들인다 */
export interface HintBox {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** 화면 가장자리의 화살표: 자리(px)와 가리키는 각(라디안, 오른쪽이 0 · 아래쪽이 +) */
export interface EdgeHint {
  x: number;
  y: number;
  angle: number;
}

/** 끝 장면의 라임 물결: 처음 반지름(m) · 처음 빠르기(m/s) · 빨라지는 정도(m/s²) — 눈앞에서는 퍼지는 것이 보이고, 먼 곳은 금방 덮는다 */
const FLOOD_START = 12,
  FLOOD_SPEED = 90,
  FLOOD_RUSH = 60;

/**
 * 마지막 물풍선을 먹고 seconds 초 뒤에 라임 물결이 퍼진 반지름(땅 위 거리 m)을, 행성(반지름 planet m) 가운데에서 본 각의 코사인으로.
 * 온 행성을 덮으면 null — 더 셀 것이 없다
 */
export function floodCos(seconds: number, planet: number): number | null {
  const elapsed = Math.max(0, seconds),
    reach = FLOOD_START + FLOOD_SPEED * elapsed + FLOOD_RUSH * elapsed * elapsed,
    angle = reach / planet;
  if (angle >= Math.PI) return null;
  return Math.cos(angle);
}

/**
 * 몸이 before 에서 now 로 간 사이에 닿은 물풍선의 차례들: 가운데에서 그 길까지가 reach(m) 안인 남은 물풍선.
 * reach 는 모두 같은 값 하나, 또는 물풍선마다의 값(놀이기구 위의 것은 더 넉넉하다).
 * 점이 아니라 지나온 길로 재는 까닭 — 로켓처럼 빠르면 한 프레임에 몇 m 씩 가서, 점만 보면 뚫고 지나간다
 */
export function touchedBalloons(
  before: Point,
  now: Point,
  centres: readonly Point[],
  eaten: readonly boolean[],
  reach: number | readonly number[],
): number[] {
  const touched: number[] = [];
  for (let i = 0; i < centres.length; i++) {
    if (eaten[i]) continue;
    const own = typeof reach === "number" ? reach : reach[i];
    if (pathDistanceSq(centres[i], before, now) <= own * own) touched.push(i);
  }
  return touched;
}

/**
 * 몸이 기류 기둥 속 물풍선의 위에 떠 있나: 물풍선을 지나는 수직선에서 column(m) 안이고, 물풍선보다 높다.
 * 기둥에 위에서 들어서면 꼭대기까지 실려 올라가 그 아래 물풍선으로는 내려갈 길이 없다 — 그때도 먹은 것으로 친다
 */
export function isAboveInColumn(body: Point, balloon: Point, column: number): boolean {
  const high = Math.hypot(balloon.x, balloon.y, balloon.z),
    dot = body.x * balloon.x + body.y * balloon.y + body.z * balloon.z,
    along = dot / high,
    bodySq = body.x * body.x + body.y * body.y + body.z * body.z,
    sideSq = bodySq - along * along;
  return along > high && sideSq <= column * column;
}

/** from 에서 가장 가까운 남은 물풍선의 차례(다 먹었으면 -1) */
export function nearestRemaining(
  from: Point,
  centres: readonly Point[],
  eaten: readonly boolean[],
): number {
  let nearest = -1,
    nearestSq = Infinity;
  for (let i = 0; i < centres.length; i++) {
    if (eaten[i]) continue;
    const distSq = pathDistanceSq(centres[i], from, from);
    if (distSq < nearestSq) {
      nearestSq = distSq;
      nearest = i;
    }
  }
  return nearest;
}

/**
 * 화면 안에 보이는 물풍선 위에 얹을 핀의 자리(px). 화면 밖(또는 등 뒤)이면 null — 그때는 가장자리 화살표가 가리킨다.
 * view: 카메라에서 본 자리(오른쪽 +x, 위 +y, 앞이 -z), tanX·tanY: 시야 절반 각의 탄젠트, width·height: 화면 크기(px)
 */
export function screenPin(
  view: Point,
  tanX: number,
  tanY: number,
  width: number,
  height: number,
): { x: number; y: number } | null {
  if (view.z >= 0) return null;
  const depth = -view.z,
    acrossX = view.x / (depth * tanX),
    acrossY = view.y / (depth * tanY);
  if (Math.abs(acrossX) > 1 || Math.abs(acrossY) > 1) return null;
  return { x: (acrossX * 0.5 + 0.5) * width, y: (0.5 - acrossY * 0.5) * height };
}

/** 물풍선이 바로 위에 있나 아래에 있나 */
export type Climb = "up" | "down";

/** 땅 위 거리가 이만큼(m) 안이면 '곁' · 높이가 이만큼(m) 넘게 벌어지면 위·아래를 알린다(닿는 거리 5m 보다 조금 크게) */
const CLIMB_NEAR = 18,
  CLIMB_GAP = 6;

/**
 * 가장 가까운 물풍선이 곁에 있는데 높이가 벌어졌으면 그쪽(위·아래). 아니면 null.
 * ground: 땅 위 거리(m), height: 물풍선이 나보다 높은 만큼(m, 낮으면 −).
 * 가장자리 화살표는 방향만 가리켜서, 다 와서도 안 먹히는 까닭(놀이기구를 타고 올라야 한다 · 기류가 띄워 놓았다)을 이것이 알린다
 */
export function climbHint(ground: number, height: number): Climb | null {
  if (ground > CLIMB_NEAR || Math.abs(height) <= CLIMB_GAP) return null;
  return height > 0 ? "up" : "down";
}

/**
 * 눈(eye)에서 target 을 볼 때 행성(반지름 planet m, 가운데가 원점)에 가려지나 — 지평선 아래나 행성 반대편.
 * 눈과 target 을 잇는 선분이 행성 공을 지나면 가려진 것이다
 */
export function isOverHorizon(eye: Point, target: Point, planet: number): boolean {
  // pathDistanceSq(원점, eye, target): 행성 가운데에서 그 선분까지
  const fromCentreSq = pathDistanceSq(ORIGIN, eye, target);
  return fromCentreSq < planet * planet;
}

/** 핀의 진하기(0..1): near(m) 안에서는 안 보이고(물풍선이 바로 보인다) far(m)부터 다 보인다 */
export function pinFade(distance: number, near: number, far: number): number {
  const along = (distance - near) / (far - near),
    low = Math.max(0, along);
  return Math.min(1, low);
}

/** 걸린 시간 글: 151.9 → "2분 31초", 42 → "42초"(초 아래는 버린다) */
export function formatElapsed(seconds: number): string {
  const whole = Math.max(0, seconds),
    total = Math.floor(whole),
    rest = total % 60,
    minutes = (total - rest) / 60;
  if (minutes === 0) return `${rest}초`;
  return `${minutes}분 ${rest}초`;
}

/**
 * 화면 밖(또는 등 뒤) 물풍선을 가리킬 화살표. 화면 안에 보이면 null.
 * view: 카메라에서 본 자리(오른쪽 +x, 위 +y, 앞이 -z), tanX·tanY: 시야 절반 각의 탄젠트(가로·세로).
 * 화면에서의 방향은 앞이든 뒤든 (x, -y) 다 — 등 뒤 것도 왼쪽에 있으면 왼쪽을 가리킨다
 */
export function edgeHint(view: Point, tanX: number, tanY: number, box: HintBox): EdgeHint | null {
  if (view.z < 0) {
    const depth = -view.z,
      reachX = depth * tanX,
      reachY = depth * tanY;
    if (Math.abs(view.x) <= reachX && Math.abs(view.y) <= reachY) return null;
  }
  // 정확히 등 뒤면 어느 쪽도 아니다 — 돌아서라는 뜻으로 아래를 가리킨다
  const isDeadBehind = Math.abs(view.x) < 1e-6 && Math.abs(view.y) < 1e-6;
  // 0 에서 빼서 -0 을 만들지 않는다(-0 이면 왼쪽을 가리키는 각이 π 가 아니라 -π 로 나온다)
  const dx = isDeadBehind ? 0 : view.x,
    dy = isDeadBehind ? 1 : 0 - view.y;
  const halfW = (box.right - box.left) / 2,
    halfH = (box.bottom - box.top) / 2,
    stepX = Math.abs(dx) / halfW,
    stepY = Math.abs(dy) / halfH,
    // 칸 가운데에서 그 방향으로 가다 먼저 닿는 변까지
    toEdge = 1 / Math.max(stepX, stepY);
  return {
    x: box.left + halfW + dx * toEdge,
    y: box.top + halfH + dy * toEdge,
    angle: Math.atan2(dy, dx),
  };
}

/* ─── 내부 ─────────────────────────── */

const ORIGIN: Point = { x: 0, y: 0, z: 0 };

// 점 c 에서 선분 a→b 까지 거리의 제곱(a 와 b 가 같으면 점까지)
function pathDistanceSq(c: Point, a: Point, b: Point): number {
  const abX = b.x - a.x,
    abY = b.y - a.y,
    abZ = b.z - a.z,
    acX = c.x - a.x,
    acY = c.y - a.y,
    acZ = c.z - a.z;
  const lengthSq = abX * abX + abY * abY + abZ * abZ,
    dot = acX * abX + acY * abY + acZ * abZ;
  let along = 0;
  if (lengthSq > 0) {
    const ratio = dot / lengthSq,
      capped = Math.min(1, ratio);
    along = Math.max(0, capped);
  }
  const offX = acX - abX * along,
    offY = acY - abY * along,
    offZ = acZ - abZ * along;
  return offX * offX + offY * offY + offZ * offZ;
}
