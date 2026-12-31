import type { Rng } from "@/lib/game-kit/random";
import { seeded } from "@/lib/game-kit/random";

import { distance } from "./math";
import { CAR_NEED, NEED, Round, SPAN } from "./round";
import { blockGap, EDGE } from "./town";

// 손 모형: 화면을 보고 끄는 손. 테스트와 개발 빌드의 자동 손이 같이 쓴다

/** 손의 솜씨 */
export interface Skill {
  /** 다시 보고 고치는 틈(초) */
  every: number;
  /** 끄는 쪽이 흔들리는 폭(rad) */
  shaky: number;
  /** 앞을 내다보는 거리(m) */
  ahead: number;
  /** 멈칫하는 비율 */
  pause: number;
  /** 크기 막대를 다시 보는 틈(초) */
  glance: number;
}

/** 잘하는·보통·서툰 손 */
export const SKILLS = {
  good: { every: 0.1, shaky: 0.1, ahead: 3.2, pause: 0, glance: 0.15 },
  usual: { every: 0.36, shaky: 0.6, ahead: 1.8, pause: 0.12, glance: 0.9 },
  poor: { every: 0.6, shaky: 1.2, ahead: 1.2, pause: 0.3, glance: 2.2 },
} as const satisfies Record<string, Skill>;

const WAYS = 24;

/** 보고 끄는 손 */
export class Hand {
  private wait = 0;
  private x = 0;
  private z = 0;
  private size: -1 | 0 | 1 = -1;
  private look = 0;
  /** 가까워지지 못한 시간 · 가장 가까웠던 거리 · 돌아가는 쪽과 남은 시간 */
  private bored = 0;
  private nearest = Infinity;
  private detour = { x: 0, z: 0, left: 0 };

  constructor(
    private readonly skill: Skill,
    private readonly rng: Rng,
  ) {}

  /** 지금 끌 쪽 */
  steer(round: Round, dt: number): { x: number; z: number } {
    this.look -= dt;
    this.fidget(round, dt);
    if (this.look <= 0 || round.leap) {
      this.size = round.leap ? -1 : sizeSeen(round, this.size);
      this.look = this.skill.glance;
    }
    this.wait -= dt;
    if (this.wait > 0) return { x: this.x, z: this.z };
    const { every, shaky, pause } = this.skill;
    this.wait = every * (0.7 + this.rng() * 0.6);
    if (this.rng() < pause) {
      this.x = 0;
      this.z = 0;
      return { x: 0, z: 0 };
    }
    let best = -Infinity,
      way = 0;
    for (let i = 0; i < WAYS; i += 1) {
      const angle = (i / WAYS) * Math.PI * 2,
        wx = Math.cos(angle),
        wz = Math.sin(angle),
        worth = this.judge(round, wx, wz);
      if (worth > best) {
        best = worth;
        way = angle;
      }
    }
    way += (this.rng() + this.rng() - 1) * shaky;
    this.x = Math.cos(way);
    this.z = Math.sin(way);
    return { x: this.x, z: this.z };
  }

  /* ─── 내부 ─────────────────────────── */

  // 맴돌기만 하면 옆으로 돌아간다
  private fidget(round: Round, dt: number) {
    const { ball, site } = round,
      far = distance(ball, site);
    this.detour.left -= dt;
    if (round.leap || round.size !== 0 || far < this.nearest - 0.3) {
      this.nearest = round.size === 0 ? far : Infinity;
      this.bored = 0;
      return;
    }
    this.bored += dt;
    if (this.bored < 1.6) return;
    this.bored = 0;
    const angle = this.rng() * Math.PI * 2;
    this.detour = { x: Math.cos(angle), z: Math.sin(angle), left: 1.1 };
  }

  private judge(round: Round, wx: number, wz: number): number {
    const { ball, town, field, site, band } = round,
      { size } = this,
      { ahead } = this.skill;
    const isShort = size < 0;
    let worth = 0;
    const speed = Math.hypot(ball.vx, ball.vz) || 1;
    worth += ((ball.vx * wx + ball.vz * wz) / speed) * 0.35;
    const dx = site.x - ball.x,
      dz = site.z - ball.z,
      far = Math.hypot(dx, dz) || 1,
      toward = (dx * wx + dz * wz) / far;
    if (size === 0) worth += toward * 3;
    // 해가 나서 자리 둘레의 눈이 못 쓰게 되면 눈이 남은 동네 가운데로 나간다
    else if (isShort && round.isThaw && far < 6) {
      const middle = Math.hypot(ball.x, ball.z) || 1;
      worth -= ((ball.x * wx + ball.z * wz) / middle) * 1.2;
    } else if (isShort) worth += toward * 0.35;
    const { detour } = this;
    if (detour.left > 0) worth += (detour.x * wx + detour.z * wz) * 5;
    const lag = 0.25;
    for (let d = 0.4; d <= ahead; d += 0.4) {
      const x = ball.x + ball.vx * lag + wx * d,
        z = ball.z + ball.vz * lag + wz * d,
        near = 1 - d / (ahead + 0.6);
      const spot = { x, z },
        roomX = EDGE.x - Math.abs(x),
        roomZ = EDGE.z - Math.abs(z);
      let gap = Math.min(roomX, roomZ);
      for (const block of town.blocks) {
        const isPrize = isShort && block.hasSnow && ball.r >= CAR_NEED && band.high > 1;
        const room = blockGap(block, x, z);
        if (isPrize) worth += room < ball.r ? 1.5 * near : 0;
        else gap = Math.min(gap, room);
      }
      for (const [i, one] of round.standing().entries()) {
        if (i === round.stage && size === 0) continue;
        const room = distance(spot, one) - one.r - 0.3;
        gap = Math.min(gap, room);
      }
      for (const thing of town.things) {
        if (thing.isTaken) continue;
        const apart = distance(spot, thing),
          away = apart - 0.2 - thing.size * 0.16,
          eased = apart - SPAN[thing.size] + 0.1;
        if (ball.r < NEED[thing.size]) gap = Math.min(gap, eased);
        else if (away < ball.r * 0.8) worth += isShort ? 1.1 * near : -0.7 * near;
      }
      const room = gap - Math.max(0.52, ball.r);
      if (room < 0.12) worth -= 4 * near;
      const across = z - round.plow.z;
      if (round.plow.state !== "away" && Math.abs(across) < 1.4 + ball.r) worth -= 2.2 * near;
      for (const sunny of town.sunny)
        if (distance(spot, sunny) < sunny.r + 0.2) worth += size > 0 ? 2.5 * near : -1.6 * near;
      if (isShort) worth += (field.at(x, z) - 0.16) * 0.75 * near;
      else worth -= field.at(x, z) * 0.12 * near;
    }
    if (size > 0 && round.isThaw) worth += toward * 3;
    else if (size > 0) {
      let nearest = Infinity,
        pull = 0;
      for (const sunny of town.sunny) {
        const sx = sunny.x - ball.x,
          sz = sunny.z - ball.z,
          long = Math.hypot(sx, sz) || 1;
        if (long >= nearest) continue;
        nearest = long;
        pull = (sx * wx + sz * wz) / long;
      }
      worth += pull * 2;
    }
    const { dog } = round;
    if (dog.mood === "aim" || dog.mood === "dash") {
      // 달려드는 줄에서 옆으로 비킨다
      const aside = wx * dog.wayZ - wz * dog.wayX;
      worth += Math.abs(aside) * 1.2;
    }
    return worth;
  }
}

// 막대를 읽은 크기. 해가 난 뒤에는 가는 동안 녹을 만큼 더 키워서 나서고, 나섰으면 돌아서지 않는다
function sizeSeen(round: Round, before: -1 | 0 | 1): -1 | 0 | 1 {
  const { ball, site, band, size } = round;
  if (!round.isThaw || size !== 0 || before === 0) return size;
  const far = distance(ball, site),
    spare = far * 0.012;
  return ball.r < band.low + spare ? -1 : 0;
}

/** 그 솜씨로 한 판을 논다. 걸린 시간(못 깨면 Infinity)과 실패. shift: 같은 동네를 다른 손놀림으로 */
export function play(seed: number, skill: Skill, limit = 240, shift = 0) {
  const layout = seeded(seed),
    round = new Round(layout),
    other = seed + 5000 + shift,
    shake = seeded(other),
    hand = new Hand(skill, shake);
  return run(round, limit, (dt) => hand.steer(round, dt));
}

/** steer 가 끄는 대로 한 판을 돌린다 */
export function run(
  round: Round,
  limit: number,
  steer: (dt: number, clock: number) => { x: number; z: number },
) {
  const dt = 1 / 60;
  const splits: number[] = [];
  while (round.clock < limit && !round.isClear) {
    const want = steer(dt, round.clock);
    for (const one of round.step(dt, want.x, want.z))
      if (one.type === "place") {
        const at = Math.round(round.clock);
        splits.push(at);
      }
  }
  return { seconds: round.isClear ? round.clock : Infinity, misses: round.misses, splits };
}
