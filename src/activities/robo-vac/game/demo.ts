import type { Dir, Room } from "./room";
import { isOpen, stepFrom, xOf, yOf } from "./room";

// 첫 화면의 시연(되풀이): 손가락이 쓱 밀면 비치는 청소기가 진짜 먼지 한 줄을 먹으며 간다. 벽에 닿기 전에 또 밀면
// 화살표가 먼저 뜨고, 청소기는 벽 앞 그 칸에서 꺾는다 — 미는 것·먹는 것·미리 밀어 두는 것을 글 없이 보여 준다. 시간만 센다

/** 시연이 지금 어디까지 왔나 */
export interface Demo {
  /** 비치는 청소기의 자리(칸 단위, 소수)와 보는 쪽 */
  x: number;
  y: number;
  heading: Dir;
  /** 한 바퀴의 처음과 끝에서 흐려지는 정도(0..1) */
  fade: number;
  /** 손가락이 민 정도(0..1)와 미는 쪽(방의 쪽) */
  slide: number;
  pushed: Dir;
  /** 이번 프레임에 손가락이 밀기 시작했다 */
  isPushing: boolean;
  /** 미리 밀어 둔 쪽의 화살표(없으면 null) */
  aim: Dir | null;
  isMoving: boolean;
  /** 지나가며 먹은 먼지의 칸 */
  eaten: ReadonlySet<number>;
  /** 막 먹고 부푼 정도(0..1) */
  gulp: number;
}

/** 시연 속 청소기의 빠르기(칸/초)와, 한 번 쓱 미는 데 걸리는 시간(초) */
const SPEED = 3,
  SWIPE = 0.3;
/** 첫 손짓이 끝나는 때(초) · 모퉁이에서 이만큼(칸) 앞에서 미리 민다 · 꺾고 나서 더 가는 칸 · 한 바퀴 끝의 쉼(초) */
const GO_AT = 0.5,
  EARLY = 1.3,
  AFTER = 2,
  REST = 0.7;

/** 시연의 time 초 때 모습. dust: 지금 놓인 먼지 */
export function demoAt(room: Room, dust: ReadonlySet<number>, time: number): Demo {
  const { cells, corner, turn } = demoPath(room),
    steps = cells.length - 1,
    cornerAt = GO_AT + corner / SPEED,
    aimAt = cornerAt - EARLY / SPEED,
    endAt = GO_AT + steps / SPEED,
    lap = endAt + REST,
    now = time % lap,
    gone = (now - GO_AT) * SPEED,
    floored = Math.max(0, gone),
    walked = Math.min(steps, floored),
    whole = Math.floor(walked),
    lastLeg = steps - 1,
    index = Math.min(lastLeg, whole),
    part = walked - index,
    from = cells[index],
    to = cells[index + 1],
    leaving = (lap - now) / 0.3,
    coming = now / 0.2,
    isSecond = now >= aimAt - SWIPE,
    swipeEnd = isSecond ? aimAt : GO_AT,
    swiped = (now - swipeEnd + SWIPE) / SWIPE,
    reached = whole + 1,
    passed = cells.slice(1, reached),
    eaten = new Set(passed.filter((cell) => dust.has(cell))),
    lastEaten = [...eaten].pop();
  return {
    x: xOf(from) + (xOf(to) - xOf(from)) * part,
    y: yOf(from) + (yOf(to) - yOf(from)) * part,
    fade: clamp01(leaving) * clamp01(coming),
    slide: clamp01(swiped),
    pushed: isSecond ? turn : "right",
    isPushing: swiped > 0 && swiped < 0.5,
    heading: now >= cornerAt ? turn : "right",
    aim: now >= aimAt && now < cornerAt ? turn : null,
    isMoving: now >= GO_AT,
    eaten,
    gulp: lastEaten === cells[whole] ? 1 - part : 0,
  };
}

/* ─── 내부 ─────────────────────────── */

function clamp01(value: number): number {
  const floored = Math.max(0, value);
  return Math.min(1, floored);
}

// 시연 속 청소기가 가는 길: 한가운데에서 오른쪽으로 벽 앞까지, 거기서 열린 쪽으로 꺾어 몇 칸
function demoPath(room: Room): { cells: number[]; corner: number; turn: Dir } {
  const cells = [room.start];
  let next = stepFrom(room.start, "right");
  while (isOpen(room, next)) {
    cells.push(next);
    next = stepFrom(next, "right");
  }
  const corner = cells.length - 1,
    above = stepFrom(cells[corner], "up"),
    turn: Dir = isOpen(room, above) ? "up" : "down";
  let after = stepFrom(cells[corner], turn);
  for (let k = 0; k < AFTER && isOpen(room, after); k += 1) {
    cells.push(after);
    after = stepFrom(after, turn);
  }
  return { cells, corner, turn };
}
