import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import { Cable } from "./cable";
import { Friend, Turner } from "./crew";
import { MAT } from "./roof";
import type { Guest, Round } from "./rules";
import { DOWN, LEAD } from "./rules";

// 줄이 도는 마당: 긴 줄, 돌리는 곰과 토끼, 끼어드는 고양이와 부장 곰. 규칙(Round)을 보고 몸짓을 정한다

/** 동료가 끼면 나와 동료가 비켜 서는 거리(m) */
const ASIDE = { cat: { me: 0.4, guest: 0.56 }, boss: { me: 0.48, guest: 0.6 } } as const;
/** 동료가 기다리는 자리(x): 곰·토끼·나 사이로 얼굴이 보이는 곳. 넓은 화면에서는 고양이가 더 오른쪽이다 */
const WAIT = { cat: -0.1, boss: -2.2 } as const,
  WIDE_CAT = 0.14;
/** 동료가 끼면 줄 잡는 곰이 물러서 자리를 내주는 거리(m) */
const ROOM = { cat: 0.22, boss: 0.5 } as const;
/** 줄 뒤로 드나들 수 있는 줄의 바퀴: 들어올 때는 뒤에서 오르는 줄을 따라 들어가고, 나갈 때는 줄이 머리 위를 넘은 다음이다 */
const OPEN = { enter: 0.16, leave: 0.46, till: 0.7 } as const;
/** 드나드는 데 필요한 남은 시간(초) — 들어온 동료는 내려서서 한 번 더 뛸 틈이 있어야 한다 */
const ENTER = 0.54,
  EXIT = 0.36;
/** 동료의 뜀: 떠 있는 시간(초)과 높이(m). 부장 곰은 한 박자 굼뜨고 낮다 */
const HOPS = {
  cat: { long: 0.3, high: 0.3, late: 0 },
  boss: { long: 0.36, high: 0.2, late: 0.04 },
};
/** 곰이 수를 세며 까딱이는 시간(초) */
const NOD = 0.28;

/** 마당에서 일어난 일: 동료가 줄 안에 내려섰다 */
export interface YardEvent {
  type: "joined";
  x: number;
}

/** 이번 프레임 */
export interface YardFrame {
  dt: number;
  time: number;
  round: Round;
  rested: number;
  /** 눕힌 화면이다 */
  isWide: boolean;
  /** 동료가 말하는 중이다 — 말을 마치고 뛰어든다 */
  isTalking: boolean;
}

/** 줄과 동료들 */
export class Yard {
  readonly cable: Cable;
  readonly turners: readonly [Turner, Turner];
  readonly friends: readonly Friend[];
  /** 지금 부른 동료 */
  friend: Friend | null = null;
  /** 내가 설 자리(x) */
  x = 0;
  /** 곰이 물러선 거리(m) */
  room = 0;
  /** 줄의 바퀴 */
  turn = 0;
  private slack = 0;
  private big = 0.6;
  private lift = 0;
  /** 곰이 빈 손을 들고 있을 남은 시간(초)과 든 정도 */
  private waving = 0;
  private signal = 0;

  constructor(toy: THREE.Material) {
    const bearBed = besideMat(-0.5, 0.04, -0.76),
      rabbitBed = besideMat(-0.5, 0.04, 0.85),
      catBed = besideMat(1.2, 0.04, 0.1),
      bossBed = besideMat(-0.5, 0.04, 1.6);
    this.turners = [
      new Turner(toy, "bear", -1, bearBed, 1.05),
      new Turner(toy, "rabbit", 1, rabbitBed, 1.4),
    ];
    this.cable = new Cable(toy, ["#ff5c5c", "#fff6ea"]);
    this.friends = [new Friend(toy, "cat", catBed), new Friend(toy, "boss", bossBed)];
  }

  get roots(): THREE.Object3D[] {
    return [...this.turners, this.cable, ...this.friends].map((each) => each.root);
  }

  /** 줄 안에 함께 있는 동료 */
  get taker(): Friend | undefined {
    return this.friends.find((one) => one.isTaking);
  }

  /** 새로 온 동료가 인사할 때다: 자리에 섰고 앞의 동료는 다 비켜났다 */
  get canGreet(): boolean {
    const isCleared = this.friends.every((one) => one === this.friend || !one.isBusy);
    return isCleared && this.friend?.isWaiting === true;
  }

  reset() {
    for (const each of [...this.turners, ...this.friends]) each.reset();
    this.friend = null;
    this.x = 0;
    this.room = 0;
    this.turn = 0;
    this.slack = 0;
    this.big = 0.6;
    this.lift = 0;
    this.waving = 0;
    this.signal = 0;
  }

  /** 새 동료를 부른다. 앞의 동료는 틈을 보아 비켜난다 */
  welcome(guest: Guest) {
    this.friend?.leave();
    this.friend = this.friends.find((one) => one.who === guest.who) ?? null;
    this.friend?.call();
  }

  /** 곰이 빈 손을 번쩍 들어 빠르기가 바뀐다고 알린다 */
  wave(seconds: number) {
    this.waving = seconds;
  }

  update(frame: YardFrame): YardEvent[] {
    const { dt, round, rested } = frame,
      isDown = round.down > 0 || rested >= 0,
      slackTo = isDown ? 1 : 0,
      pace = isDown ? 9 : 12,
      out: YardEvent[] = [];
    this.slack += (slackTo - this.slack) * ease(pace, dt);
    this.turnRope(frame);
    this.gather(frame, out);
    return out;
  }

  /* ─── 내부 ─────────────────────────── */

  // 줄과 줄잡이: 느린 줄일수록 팔을 크게 젓는다. 줄을 세우면 손을 높이 들고 "하나 둘"에 꾸벅인다
  private turnRope(frame: YardFrame) {
    const { dt, time, round, rested } = frame,
      { turners, cable } = this,
      [next] = round.passes,
      period = next?.period ?? 1,
      slow = (period - 0.45) / 0.5,
      wanted = THREE.MathUtils.clamp(slow, 0, 1),
      isHolding = round.isHolding && rested < 0,
      least = Math.max(0.001, dt),
      way = round.turn - this.turn,
      moved = Math.abs(way) / least;
    this.big += (wanted - this.big) * ease(7, dt);
    this.lift += ((isHolding ? 1 : 0) - this.lift) * ease(10, dt);
    this.waving -= dt;
    const isCalling = (isHolding || this.waving > 0) && rested < 0;
    this.signal += ((isCalling ? 1 : 0) - this.signal) * ease(12, dt);
    this.turn = round.turn;
    const since = round.time - round.counted.at,
      fresh = 1 - since / NOD,
      nod = isHolding ? Math.max(0, fresh) : 0,
      // 세워 든 줄은 가만있지 않고 살짝 흔들린다
      swayPhase = time * 5,
      sway = isHolding && !REDUCED_MOTION ? Math.sin(swayPhase) * 0.012 : 0,
      turn = this.turn + sway,
      { taker } = this,
      roomTo = taker && rested < 0 ? ROOM[taker.who] : 0;
    this.room += (roomTo - this.room) * ease(9, dt);
    for (const turner of turners) {
      const isBear = turner.side < 0;
      turner.update({
        room: isBear ? this.room : 0,
        time,
        turn,
        big: this.big,
        lift: this.lift,
        nod,
        signal: isBear ? this.signal : 0,
        slack: this.slack,
        rested,
      });
    }
    const [bear, rabbit] = turners,
      // 끝나면 줄을 놓는다: 땅에 떨어진 채 사라진다
      fading = 1 - rested / 0.5,
      show = rested < 0 ? 1 : Math.max(0, fading),
      isFinal = round.isFinal && !round.isDemo && rested < 0;
    cable.update({
      left: bear.paw,
      right: rabbit.paw,
      turn,
      show,
      slack: this.slack,
      speed: moved,
      glow: isFinal ? 1 : 0,
    });
  }

  // 끼어든 동료와 내 자리
  private gather(frame: YardFrame, out: YardEvent[]) {
    const { dt, time, round, rested, isTalking, isWide } = frame,
      toEnter = this.openFor(round, OPEN.enter),
      toLeave = this.openFor(round, OPEN.leave),
      fell = tumbled(round);
    for (const each of this.friends) {
      // 둘 다 먼 쪽에 선다 — 가까운 쪽이면 내 발을 가린다
      const x = -ASIDE[each.who].guest,
        y = mimic(round, each.who),
        wasIn = each.isIn,
        waitX = isWide && each.who === "cat" ? WIDE_CAT : WAIT[each.who],
        isTaken = this.friends.some((one) => one !== each && one.isTaking),
        canEnter = toEnter > ENTER && !isTaken && !isTalking,
        canLeave = toLeave > EXIT;
      each.update({ dt, time, y, fell, x, waitX, canEnter, canLeave, rested });
      if (!wasIn && each.isIn) out.push({ type: "joined", x });
    }
    // 앞의 동료가 아직 줄 안에 있으면 그 자리를 비워 둔다
    const { taker } = this,
      goal = taker ? ASIDE[taker.who].me : 0;
    this.x += (goal - this.x) * ease(13, dt);
  }

  // 줄이 드나들 만한 자리(from 바퀴부터)에 있으면 발밑을 지날 때까지 남은 시간(초), 아니면 0
  private openFor(round: Round, from: number): number {
    const [next] = round.passes;
    if (!next || round.down > 0 || round.isDemo) return 0;
    const gone = this.turn - Math.floor(this.turn),
      isOver = gone > from && gone < OPEN.till;
    return isOver ? next.at - round.time : 0;
  }
}

/* ─── 내부 ─────────────────────────── */

// 동료는 줄이 바닥을 칠 때마다 따라 뛴다. 줄이 서 있으면 곰이 세는 박자에 까딱인다
function mimic(round: Round, who: Guest["who"]): number {
  if (round.down > 0) return 0;
  const { time, passes, lastPass } = round,
    hop = HOPS[who];
  let y = 0;
  for (const pass of lastPass ? [lastPass, ...passes] : passes) {
    const since = time - pass.at + LEAD - hop.late,
      high = arcOf(since, hop.long) * hop.high;
    y = Math.max(y, high);
  }
  if (!round.isHolding) return y;
  const counted = time - round.counted.at;
  return arcOf(counted, 0.22) * 0.07;
}

// 내가 걸리면 줄 안의 동료도 같이 벌렁 넘어갔다가 일어난다(0~1)
function tumbled(round: Round): number {
  if (round.down <= 0) return 0;
  const gone = DOWN - round.down,
    falling = gone / 0.28,
    fell = THREE.MathUtils.clamp(falling, 0, 1) ** 2,
    upFrom = DOWN - 0.5,
    upTo = DOWN - 0.1,
    rising = THREE.MathUtils.smoothstep(gone, upFrom, upTo);
  return fell * (1 - rising);
}

/** 돗자리 가운데에서 그만큼 떨어진 자리 */
function besideMat(x: number, y: number, z: number): THREE.Vector3 {
  return new THREE.Vector3(x, y, z).add(MAT);
}

/** 뛰어오른 정도(0~1): since 초 지난 long 초짜리 뜀 */
function arcOf(since: number, long: number): number {
  const along = since / long;
  if (along <= 0 || along >= 1) return 0;
  return 4 * along * (1 - along);
}
