import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";
import type { Bits } from "@/lib/game-kit/bits";
import { FLOPPED } from "@/lib/game-kit/flop";

import type { SnowAngel } from "./angel";
import type { Hero } from "./hero";
import { ANGEL } from "./hero";
import type { Round } from "./rules";
import { SMALLEST } from "./rules";
import type { Snowball } from "./snowball";
import { SUNK } from "./snowball";
import type { Snowmen } from "./snowmen";
import type { Spot } from "./town";

// 끝 장면: 눈덩이가 폭 꺼지고, 사람이 마지막 눈사람 앞으로 뛰어가 벌렁 누워 눈 천사를 만든다. 먼저 선 둘이 곁으로 모인다

/** 뛰어내리기까지의 틈 · 눈사람을 돌아가는 한 번의 뜀 · 다 된 눈 천사를 보여 주는 시간(초) */
const PAUSE = 0.35,
  DETOUR = 0.5,
  HOLD = 0.9;
/** 끝 화면이 뜰 때(깬 뒤, 초) */
export const ENDING = PAUSE + DETOUR + FLOPPED + ANGEL + HOLD;
/** 눈사람 가운데에서 이만큼은 비켜 뛴다(m) · 누운 몸의 반 길이(m) */
const BERTH = 1.8,
  HALF_BODY = 0.6;
const WHITE = ["#ffffff", "#dfeaff", "#ffffff"];

/** 끝 장면이 움직이는 것들 */
export interface Cast {
  hero: Hero | null;
  ball: Snowball;
  men: Snowmen;
  angel: SnowAngel;
  bits: Bits;
  /** 눕는 순간 */
  onFlop: () => void;
}

/** 끝 장면 */
export class Ending {
  /** 누울 자리(발) · 눈사람 뒤에서 깼을 때 거쳐 갈 옆자리 */
  readonly to = new THREE.Vector3();
  private readonly aside = new THREE.Vector3();
  private readonly from = new THREE.Vector3();
  private isAround = false;
  private hasFallen = false;

  /** 카메라가 볼 자리: 돌아가는 동안은 그쪽, 그 뒤로는 누운 몸의 가운데 */
  focus(rested: number): Spot {
    const isPassing = this.isAround && rested < PAUSE + DETOUR;
    return isPassing ? this.aside : { x: this.to.x + HALF_BODY, z: this.to.z };
  }

  /** 끝 장면이 시작됐나(눈덩이에서 내려섰나) */
  isOn(rested: number): boolean {
    return rested >= PAUSE;
  }

  /** 깬 순간: 누울 자리와 가는 길을 정한다 */
  plan(round: Round) {
    const { ball, town, built } = round,
      last = town.sites.length - 1,
      site = town.sites[last],
      [body] = built[last],
      // 발을 왼쪽에 두어 누운 몸이 눈사람 앞 가운데에 온다
      x = site.x - HALF_BODY,
      z = site.z + body + 1.5;
    this.to.set(x, 0.01, z);
    this.hasFallen = false;
    // 곧장 뛰면 눈사람을 지나는지 본다. 지나면 옆을 거쳐 간다
    const dx = x - ball.x,
      dz = z - ball.z,
      long = Math.hypot(dx, dz) || 1,
      toX = site.x - ball.x,
      toZ = site.z - ball.z,
      along = (toX * dx + toZ * dz) / long,
      off = (toX * dz - toZ * dx) / long,
      side = ball.x < site.x ? -1 : 1;
    this.isAround = along > 0 && along < long && Math.abs(off) < BERTH;
    const besideX = site.x + side * 2.55,
      besideZ = site.z + 0.4;
    this.aside.set(besideX, 0, besideZ);
  }

  /** 한 장. rested: 깬 뒤 지난 시간(초) */
  play(cast: Cast, round: Round, rested: number, dt: number) {
    const { hero, angel, men } = cast,
      { to } = this,
      { ball } = round,
      detour = this.isAround ? DETOUR : 0,
      since = rested - PAUSE,
      t = since - detour,
      left = 1 - rested / PAUSE,
      share = Math.max(0, left),
      shrunk = SMALLEST * share,
      r = Math.max(0.01, shrunk),
      low = r - SUNK,
      gathered = t - 0.55;
    men.gather(gathered);
    cast.ball.root.visible = share > 0;
    cast.ball.put(ball.x, low, ball.z, r);
    if (since <= 0) {
      // 눈덩이가 폭 꺼지며 사람을 내려놓는다
      const y = r * 2 - SUNK;
      hero?.ride(dt, rested, { x: ball.x, y, z: ball.z, r: SMALLEST, vx: 0, vz: 0 });
      this.from.set(ball.x, 0, ball.z);
      return;
    }
    if (t <= 0) {
      const gone = since / detour;
      hero?.leap(this.from, this.aside, gone, false);
      return;
    }
    const start = this.isAround ? this.aside : this.from,
      wave = hero?.rest(start, to, t) ?? 0,
      lain = t - FLOPPED;
    if (t > FLOPPED - 0.12 && !this.hasFallen) {
      this.hasFallen = true;
      const middle = to.x + HALF_BODY;
      angel.lay(middle, to.z);
      cast.bits.burst([to.x, 0.2, to.z], 34, WHITE, 2.8);
      cast.onFlop();
    }
    if (!this.hasFallen || !hero || lain > ANGEL) return;
    const pressed = ease(5, dt),
      limbs = hero.limbs();
    angel.press(limbs, pressed);
    if (Math.abs(wave) > 0.97 && lain > 0.3) {
      const x = to.x + 0.5 + Math.random() * 0.4,
        z = to.z + 0.7;
      cast.bits.burst([x, 0.1, z], 2, WHITE, 1);
    }
  }
}
