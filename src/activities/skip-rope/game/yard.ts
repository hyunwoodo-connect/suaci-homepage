import * as THREE from "three";

import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import { Cable } from "./cable";
import { Friend, Turner } from "./crew";
import { MAT } from "./roof";
import type { Pass } from "./rope";
import type { Guest, Round } from "./rules";
import { DOWN, LEAD } from "./rules";

// 줄이 도는 마당: 줄 두 가닥, 돌리는 곰과 토끼, 끼어드는 고양이와 부장 곰. 규칙(Round)을 보고 몸짓을 정한다

/** 동료가 끼면 나와 동료가 비켜 서는 거리(m) */
const ASIDE = { cat: { me: 0.4, guest: 0.56 }, boss: { me: 0.48, guest: 0.6 } } as const;
/** 동료가 기다리는 자리(x): 곰·토끼·나 사이로 얼굴이 보이는 곳. 넓은 화면에서는 고양이가 더 오른쪽이다 */
const WAIT = { cat: -0.1, boss: -2.2 } as const,
  WIDE_CAT = 0.14;
/** 동료가 끼면 줄 잡는 곰이 물러서 자리를 내주는 거리(m) */
const ROOM = { cat: 0.22, boss: 0.5 } as const;
/** 둘째 줄: 이만큼(초) 앞서 손부터 들고, 손이 다 오르면 이만큼(초)에 걸쳐 손에서 자란다 */
const HAND_FIRST = 0.95,
  GROW = 0.26,
  HAND_UP = 0.95;
/** 줄 뒤로 드나들 수 있는 줄의 바퀴: 들어올 때는 뒤에서 오르는 줄을 따라 들어가고, 나갈 때는 줄이 머리 위를 넘은 다음이다 */
const OPEN = { enter: 0.16, leave: 0.46, till: 0.7 } as const;
/** 드나드는 데 필요한 남은 시간(초) — 들어온 동료는 내려서서 한 번 더 뛸 틈이 있어야 한다 */
const ENTER = 0.54,
  EXIT = 0.36;
/** 둘째 줄이 이보다(초) 가까우면 드나들지 않는다 */
const ALONE = 0.5;
/** 머리에 맞은 줄이 온 길로 튕겨 오르는 바퀴 — 얼굴 앞에 걸려 있거나 숙인 동료 위로 떨어지지 않는다 */
const BOUNCE = 0.36;
/** 그동안 동료가 더 숙이고 있는 시간(초) */
const BOWED = 0.3;

/** 마당에서 일어난 일 */
export type YardEvent = { type: "held" } | { type: "joined"; x: number };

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
  readonly cables: readonly [Cable, Cable];
  readonly turners: readonly [Turner, Turner];
  readonly friends: readonly Friend[];
  /** 지금 부른 동료 */
  friend: Friend | null = null;
  /** 내가 설 자리(x) */
  x = 0;
  /** 곰이 물러선 거리(m) */
  room = 0;
  turns: [number, number] = [0, 0.5];
  /** 둘째 줄을 쥔 손이 오른 정도와 줄이 자란 정도(0~1) */
  hand = 0;
  grow = 0;
  private slack = 0;
  private big = 0.6;
  /** 발에 걸려 늘어진 줄. 다른 줄은 머리 위에 그대로 있거나 손으로 들어간다 */
  private caught: 0 | 1 | null = null;
  private fallen: 0 | 1 = 0;
  /** 머리에 맞아 튕긴 바퀴와 맞은 자리 */
  private sprung = 0;
  private bonkAt = 0;
  /** 멈칫하는 소리를 낸 줄 */
  private heard = -1;

  constructor(toy: THREE.Material) {
    const bearBed = besideMat(-0.5, 0.04, -0.76),
      rabbitBed = besideMat(-0.5, 0.04, 0.85),
      catBed = besideMat(1.2, 0.04, 0.1),
      bossBed = besideMat(-0.5, 0.04, 1.6);
    this.turners = [
      new Turner(toy, "bear", -1, bearBed, 1.05),
      new Turner(toy, "rabbit", 1, rabbitBed, 1.4),
    ];
    this.cables = [new Cable(toy, ["#ff5c5c", "#fff6ea"]), new Cable(toy, ["#3f74ff", "#ffe27a"])];
    this.friends = [new Friend(toy, "cat", catBed), new Friend(toy, "boss", bossBed)];
  }

  get roots(): THREE.Object3D[] {
    return [...this.turners, ...this.cables, ...this.friends].map((each) => each.root);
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
    this.turns = [0, 0.5];
    this.hand = 0;
    this.grow = 0;
    this.slack = 0;
    this.big = 0.6;
    this.caught = null;
    this.fallen = 0;
    this.sprung = 0;
    this.bonkAt = 0;
    this.heard = -1;
  }

  /** 새 동료를 부른다. 앞의 동료는 틈을 보아 비켜난다 */
  welcome(guest: Guest) {
    this.friend?.leave();
    this.friend = this.friends.find((one) => one.who === guest.who) ?? null;
    this.friend?.call();
  }

  update(frame: YardFrame): YardEvent[] {
    const { dt, round, rested } = frame,
      isTripped = round.down > 0 && round.caughtBy === "low",
      isDown = isTripped || rested >= 0,
      slackTo = isDown ? 1 : 0,
      pace = isDown ? 9 : 12,
      out: YardEvent[] = [];
    this.slack += (slackTo - this.slack) * ease(dt, pace);
    if (!isTripped) this.caught = null;
    else this.caught ??= this.lowest(round);
    this.turnRope(frame, out);
    this.gather(frame, out);
    return out;
  }

  /* ─── 내부 ─────────────────────────── */

  // 줄과 줄잡이: 다음 줄이 느릴수록 팔을 크게 젓는다
  private turnRope(frame: YardFrame, out: YardEvent[]) {
    const { dt, time, round, rested } = frame,
      { turners, cables } = this,
      main = round.ropeAt(0),
      spun = this.bounce(dt, round, main.turn),
      next = round.passes.find((one) => one.rope === 0),
      span = next ? next.at - next.from : 1,
      slow = (span - 0.55) / 0.75,
      wanted = THREE.MathUtils.clamp(slow, 0, 1),
      isHung = next?.shape === "stall" || next?.shape === "snap",
      isHolding = next && isHung && round.time > next.from + span * 0.3,
      passed = next ? shareOf(next, round.time) : 0,
      held = isHolding && passed < 0.72 ? 1 : 0;
    this.big += (wanted - this.big) * ease(dt, 7);
    if (held && next && this.heard !== next.id) {
      this.heard = next.id;
      out.push({ type: "held" });
    }
    const second = this.lift(frame),
      least = Math.max(0.001, dt),
      way = spun - this.turns[0],
      otherWay = second - this.turns[1],
      moved = Math.abs(way) / least,
      swept = Math.abs(otherWay) / least;
    this.turns = [spun, second];
    const swayPhase = time * 5,
      isSwaying = round.waiting !== null && !REDUCED_MOTION,
      sway = isSwaying ? Math.sin(swayPhase) * 0.012 : 0,
      turn = spun + sway,
      { taker } = this,
      roomTo = taker && rested < 0 ? ROOM[taker.who] : 0;
    this.room += (roomTo - this.room) * ease(dt, 9);
    for (const turner of turners)
      turner.update({
        room: turner.side < 0 ? this.room : 0,
        time,
        turns: [turn, second],
        raise: main.raise * (1 - this.slack),
        second: this.hand,
        big: this.big,
        held,
        slack: this.slack,
        rested,
      });
    const [bear, rabbit] = turners,
      // 끝나면 줄을 놓는다: 땅에 떨어진 채 사라진다
      fading = 1 - rested / 0.5,
      show = rested < 0 ? 1 : Math.max(0, fading),
      isFinal = round.isLast && rested < 0;
    cables[0].update({
      left: bear.paws[0],
      right: rabbit.paws[0],
      turn,
      raise: main.raise,
      show,
      grow: 1,
      slack: this.fallen === 0 || rested >= 0 ? this.slack : 0,
      speed: moved,
      glow: isFinal ? 1 : 0,
    });
    cables[1].update({
      left: bear.paws[1],
      right: rabbit.paws[1],
      turn: second,
      raise: 0,
      show,
      grow: this.grow,
      slack: this.fallen === 1 || rested >= 0 ? this.slack : 0,
      speed: swept,
      glow: 0,
    });
  }

  // 두 줄 가운데 땅에 더 가까운 줄 — 발에 걸린 줄이다
  private lowest(round: Round): 0 | 1 {
    const far = ([0, 1] as const).map((rope) => {
      const { turn } = round.ropeAt(rope);
      const off = turn - Math.round(turn);
      return Math.abs(off);
    });
    this.fallen = this.grow > 0 && far[1] < far[0] ? 1 : 0;
    return this.fallen;
  }

  // 머리에 맞은 줄은 튕겨 올라가 있다가, 물러나는 줄이 거기까지 오면 이어서 돈다. 보이는 바퀴를 돌려준다
  private bounce(dt: number, round: Round, turn: number): number {
    if (round.down > 0 && round.caughtBy === "high") {
      this.sprung += (BOUNCE - this.sprung) * ease(dt, 11);
      this.bonkAt = turn;
    }
    const thrown = this.bonkAt - this.sprung;
    if (this.sprung > 0 && turn <= thrown) this.sprung = 0;
    return this.sprung > 0 ? thrown : turn;
  }

  // 둘째 줄: 두 손을 먼저 들고, 다 들면 손에서부터 줄이 자란다. 거둘 때는 거꾸로. 줄의 바퀴를 돌려준다
  private lift({ dt, round, rested }: YardFrame): number {
    const other = round.ropeAt(1),
      coming = round.passes.find((one) => one.rope === 1),
      isNear = coming !== undefined && coming.from - round.time < HAND_FIRST,
      isSpare = this.caught === 0,
      isUsed = rested < 0 && !isSpare && (isNear || other.show > 0),
      handTo = isUsed || this.grow > 0 ? 1 : 0,
      isReady = isUsed && this.hand > HAND_UP,
      grown = this.grow + (isReady ? dt : -dt) / GROW;
    this.hand += (handTo - this.hand) * ease(dt, 15);
    // 손이 오르는 동안의 줄은 아직 없다. 자라던 줄은 쓰는 동안 줄지 않는다
    if (isReady || !isUsed) this.grow = THREE.MathUtils.clamp(grown, 0, 1);
    // 거두는 줄은 있던 자리에서 손으로 들어간다
    return isUsed ? other.turn : this.turns[1];
  }

  // 끼어든 동료와 내 자리
  private gather(frame: YardFrame, out: YardEvent[]) {
    const { dt, time, round, rested, isTalking, isWide } = frame,
      toEnter = this.openFor(round, OPEN.enter),
      toLeave = this.openFor(round, OPEN.leave),
      { y, flat } = mimic(round);
    for (const each of this.friends) {
      // 둘 다 먼 쪽에 선다 — 가까운 쪽이면 내 발을 가린다
      const x = -ASIDE[each.who].guest,
        wasIn = each.isIn,
        waitX = isWide && each.who === "cat" ? WIDE_CAT : WAIT[each.who],
        isTaken = this.friends.some((one) => one !== each && one.isTaking),
        canEnter = toEnter > ENTER && !isTaken && !isTalking,
        canLeave = toLeave > EXIT;
      each.update({ dt, time, y, flat, x, waitX, canEnter, canLeave, rested });
      if (!wasIn && each.isIn) out.push({ type: "joined", x });
    }
    // 앞의 동료가 아직 줄 안에 있으면 그 자리를 비워 둔다
    const { taker } = this,
      goal = taker ? ASIDE[taker.who].me : 0;
    this.x += (goal - this.x) * ease(dt, 13);
  }

  // 줄이 드나들 만한 자리(from 바퀴부터)에 있으면 땅을 칠 때까지 남은 시간(초), 아니면 0
  private openFor(round: Round, from: number): number {
    const next = round.passes.find((one) => one.rope === 0),
      isPaired = round.passes.some((one) => one.rope === 1 && one.from - round.time < ALONE);
    // 머리 위에 떠 기다리는 둘째 줄 아래로는 지나다녀도 된다
    const around = this.turns[1] - Math.floor(this.turns[1]),
      off = around - 0.5,
      isOverhead = Math.abs(off) < 0.08,
      isCrossed = this.grow > 0 && !isOverhead;
    if (!next || isPaired || isCrossed || round.down > 0 || round.waiting) return 0;
    const gone = this.turns[0] - Math.floor(next.start),
      isOver = gone > from && gone < OPEN.till;
    return isOver && next.shape !== "wind" ? next.at - round.time : 0;
  }
}

/* ─── 내부 ─────────────────────────── */

// 동료는 줄에 맞춰 뛴다. 멈칫하는 줄에는 속아서 한 번 먼저 뛴다
function mimic(round: Round): { y: number; flat: number } {
  const { time, passes } = round;
  // 줄이 멈추면 동료도 내려서서 기다린다
  if (round.down > 0) {
    const isUnder = round.caughtBy === "high" && round.down > DOWN.bonk - BOWED;
    return { y: 0, flat: isUnder ? 1 : 0 };
  }
  let y = 0,
    flat = 0;
  const last = round.lastPass;
  for (const pass of last ? [last, ...passes] : passes) {
    if (pass.double === "second") continue;
    const since = time - pass.at + LEAD;
    if (pass.kind === "high") {
      const down = THREE.MathUtils.smoothstep(since, -0.24, -0.1),
        up = THREE.MathUtils.smoothstep(since, 0.27, 0.4),
        much = down - up;
      flat = Math.max(flat, much);
      continue;
    }
    const long = pass.double === "first" ? 0.84 : 0.43,
      high = pass.double === "first" ? 0.42 : 0.3,
      hop = arcOf(since, long) * high;
    y = Math.max(y, hop);
    if (pass.shape !== "stall" && pass.shape !== "snap") continue;
    const fooled = time - pass.from - 0.62,
      early = arcOf(fooled, 0.36) * 0.2;
    y = Math.max(y, early);
  }
  return { y, flat };
}

/** 그 줄이 이번 바퀴를 돈 몫 */
function shareOf(pass: Pass, time: number): number {
  return (time - pass.from) / (pass.at - pass.from);
}

/** 돗자리 가운데에서 그만큼 떨어진 자리 */
function besideMat(x: number, y: number, z: number): THREE.Vector3 {
  return new THREE.Vector3(x, y, z).add(MAT);
}

/** 이번 프레임에 다가갈 몫 */
function ease(dt: number, speed: number): number {
  const fade = -speed * dt;
  return 1 - Math.exp(fade);
}

/** 뛰어오른 정도(0~1): since 초 지난 long 초짜리 뜀 */
function arcOf(since: number, long: number): number {
  const along = since / long;
  if (along <= 0 || along >= 1) return 0;
  return 4 * along * (1 - along);
}
