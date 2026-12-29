import type { Room } from "./room";
import { pathBetween, xOf, yOf } from "./room";

// 깬 뒤의 차례: 충전대로 돌아간다 → 잠든다 → 끝 화면 → 박스로. 시간과 자리만 센다 — 그리기는 Game 이 한다

/** 끝 장면에서 차례로 일어나는 일 */
export type Beat = "docked" | "ending" | "finished";

/** 충전대까지 가는 빠르기(칸/초)와, 아무리 멀어도 이 시간(초) 안에는 닿는다 */
const HOME_SPEED = 10;
const HOME_MAX_SECONDS = 1.4;
/** 충전대에 닿은 뒤 끝 화면까지(초) — 청소기가 잠들고, 다가간 화면에서 소파의 사람이 털썩 앉아 조는 것을 볼 틈 */
const NAP_SECONDS = 3.1;
/** 끝 화면이 뜬 뒤 박스까지(초) — 한 줄과 기록, 이번 판의 숫자를 읽을 틈 */
const READ_SECONDS = 2.8;
/** 충전대에 닿고 이만큼(초) 뒤에 화면이 소파 쪽으로 다가가기 시작한다 — 와 다가가는 데 걸리는 시간(초). 사람이 웅크렸다 뛰는 것보다 늦으면 눕힌 화면에서 뛰는 몸이 화면 위로 잘려 나간다 */
const ZOOM_AFTER = 0.1;
const ZOOM_SECONDS = 0.6;
/** 깬 직후의 손짓은 넘기기가 아니다 — 이어서 밀던 손이다(초) */
const SKIP_FROM = 0.6;
/** 눕는 데 걸리는 시간(초) */
const SETTLE_SECONDS = 0.5;

/** 충전대로 돌아가 눕는 끝 장면 */
export class Homing {
  private readonly path: readonly number[];
  private readonly driveSeconds: number;
  private time = 0;
  private told = 0;

  /** from 칸에서 충전대까지 */
  constructor(room: Room, from: number) {
    const way = pathBetween(room, from, room.door);
    this.path = [from, ...way, room.dock];
    const steps = this.path.length - 1,
      plain = steps / HOME_SPEED;
    this.driveSeconds = Math.min(plain, HOME_MAX_SECONDS);
  }

  /** dt 초가 흘렀다 → 이번에 일어난 일들 */
  step(dt: number): Beat[] {
    this.time += dt;
    const marks: readonly (readonly [Beat, number])[] = [
      ["docked", this.driveSeconds],
      ["ending", this.endingAt],
      ["finished", this.endingAt + READ_SECONDS],
    ];
    const reached: Beat[] = [];
    while (this.told < marks.length && this.time >= marks[this.told][1]) {
      reached.push(marks[this.told][0]);
      this.told += 1;
    }
    return reached;
  }

  /** 넘긴다: 끝 화면이 아직이면 끝 화면으로, 떠 있으면 박스로(다음 step 이 알린다) */
  skip() {
    if (this.time < SKIP_FROM) return;
    const next = this.time < this.endingAt ? this.endingAt : this.endingAt + READ_SECONDS;
    this.time = Math.max(this.time, next);
  }

  /** 청소기의 지금 자리(칸 단위, 소수) */
  spot(): { x: number; y: number } {
    const steps = this.path.length - 1,
      share = this.driveSeconds > 0 ? this.time / this.driveSeconds : 1,
      done = Math.min(1, share),
      walked = done * steps,
      whole = Math.floor(walked),
      lastLeg = steps - 1,
      index = Math.min(lastLeg, whole),
      part = walked - index,
      from = this.path[index],
      to = this.path[index + 1];
    return {
      x: xOf(from) + (xOf(to) - xOf(from)) * part,
      y: yOf(from) + (yOf(to) - yOf(from)) * part,
    };
  }

  /** 누워 잠든 정도(0..1) */
  sleep(): number {
    const since = this.time - this.driveSeconds,
      settled = since / SETTLE_SECONDS,
      floored = Math.max(0, settled);
    return Math.min(1, floored);
  }

  /** 화면이 소파 쪽으로 다가간 정도(0..1, 부드럽게) */
  zoom(): number {
    const since = (this.time - this.driveSeconds - ZOOM_AFTER) / ZOOM_SECONDS,
      floored = Math.max(0, since),
      t = Math.min(1, floored);
    return t * t * (3 - 2 * t);
  }

  private get endingAt(): number {
    return this.driveSeconds + NAP_SECONDS;
  }
}
