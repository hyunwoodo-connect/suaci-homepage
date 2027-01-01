import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";
import { clamp, smooth, swing } from "@/lib/game-kit/maths";
import { Solid } from "@/lib/game-kit/solid";

import { fade, hump, ramp } from "./beat";
import type { Diver } from "./rules";
import { FLOP, PERCH, SIT, UNDER } from "./rules";

// 옥상 수영장의 장난감 고래. 물러나서 떨어지는 사람을 눈으로 좇고, 밑으로 헤엄쳐 들어가 머리에 얹고, 볼을 부풀려 쏜다.
// 볼이 클수록 높이 쏜다

const SKIN = "#5aa9f2",
  DARK = "#3f8be0",
  CREAM = "#fff6e6",
  BLUSH = "#ff9dbb",
  INK = "#26324d";
/** 물 위로 나온 머리의 높이(m) — 그 위에 사람이 선다 */
export const CROWN = 1.02;
/** 볼을 다 부풀리는 데 · 물속으로 비키는 데 걸리는 시간(초) */
const FILL = SIT * 0.8,
  LEAVE = UNDER / 1.7;
/** 잘 들어간 몸을 태우러 내려가는 깊이(m): 태운 머리끝까지 물에 잠긴다 · 떠오르기 시작하는 때와 걸리는 시간(초). 볼을 부풀리는 동안(SIT) 마저 떠오른다 */
const FETCH = 3.05,
  SURGE = { at: 0.38, long: 0.24 } as const;
/** 물러나 있는 자리 */
const AWAY = -2.53,
  CUT = { corner: 2, radius: 0.05, sides: 28, ball: [32, 20] } as const;

/** 고래가 태우는 사람 */
interface Rider {
  pivot: THREE.Object3D;
  /** 튜브에 끼어 물에 잠기지 않는다 */
  isStuck: boolean;
}

/** 고래 */
export class Whale {
  readonly root = new THREE.Group();
  private readonly body = new THREE.Group();
  private readonly cheeks: THREE.Mesh[] = [];
  private readonly pupils: THREE.Mesh[] = [];
  private readonly lids: THREE.Mesh[] = [];
  private readonly fins: THREE.Mesh[] = [];
  private readonly tail: THREE.Mesh;
  private readonly mouth: THREE.Mesh;
  private puff = 0;
  private flinch = 0;
  private jolt = 0;
  /** 물속에서 몸을 태우고 올라온다 */
  private isFetching = false;
  private readonly look = new THREE.Vector2();

  constructor(toy: THREE.Material) {
    const flat = Math.PI / 2,
      rim = CROWN - 0.01,
      hole = CROWN - 0.05;
    const hull = new Solid(CUT)
      .ball(1, SKIN, { at: [0, 0.1, -0.35], size: [1.22, 0.92, 1.5] })
      .ball(1, CREAM, { at: [0, -0.16, -0.26], size: [1.15, 0.74, 1.47] })
      .ring(0.15, 0.05, DARK, { at: [0, rim, -0.1], turn: [flat, 0, 0] })
      .ball(0.13, INK, { at: [0, hole, -0.1], size: [1, 0.35, 1] });
    for (const x of [-0.56, 0.56])
      hull.ball(0.19, "#ffffff", { at: [x, 0.43, 0.86], size: [1, 1.12, 0.62] });
    // 등의 점무늬
    for (const [x, y, z] of [
      [0.62, 0.72, -0.5],
      [-0.7, 0.64, -0.3],
      [-0.5, 0.8, -0.85],
    ])
      hull.ball(0.1, "#8cc8ff", { at: [x, y, z], size: [1, 0.5, 1] });
    const back = hull.mesh(toy);
    this.body.add(back);
    for (const x of [-1, 1]) {
      const eyeX = x * 0.56,
        cheekX = x * 0.66,
        finX = x * 1.06,
        blushX = x * 0.08,
        tipX = x * 0.4;
      const pupil = new Solid(CUT)
          .ball(0.105, INK, { size: [1, 1.1, 0.5] })
          .ball(0.036, "#ffffff", { at: [-0.032, 0.045, 0.05], size: [1, 1, 0.5] })
          .mesh(toy, false),
        cheek = new Solid(CUT)
          .ball(0.3, SKIN)
          .ball(0.17, BLUSH, { at: [blushX, 0.02, 0.17], size: [1, 0.8, 0.85] })
          .mesh(toy),
        fin = new Solid(CUT).ball(0.5, DARK, { at: [tipX, 0, 0], size: [1, 0.2, 0.55] }).mesh(toy),
        lid = new Solid(CUT).ball(0.205, SKIN, { size: [1.04, 1.15, 0.68] }).mesh(toy, false);
      pupil.position.set(eyeX, 0.43, 0.97);
      cheek.position.set(cheekX, 0.12, 0.72);
      fin.position.set(finX, 0.02, -0.1);
      lid.position.set(eyeX, 0.45, 0.87);
      lid.visible = false;
      this.pupils.push(pupil);
      this.cheeks.push(cheek);
      this.fins.push(fin);
      this.lids.push(lid);
      this.body.add(pupil, cheek, fin, lid);
    }
    this.mouth = new Solid(CUT).ball(0.1, "#d9476b", { size: [1.5, 1, 0.5] }).mesh(toy, false);
    this.mouth.position.set(0, 0.12, 1.14);
    const tail = new Solid(CUT).ball(0.3, SKIN, { at: [0, 0.1, 0], size: [0.9, 1.5, 0.7] });
    for (const x of [-1, 1])
      tail.ball(0.42, DARK, {
        at: [x * 0.36, 0.62, 0],
        size: [1, 0.42, 0.32],
        turn: [0, 0, x * 0.5],
      });
    this.tail = tail.mesh(toy);
    this.tail.position.set(0, 0.35, -1.9);
    this.body.add(this.mouth, this.tail);
    this.root.add(this.body);
    this.reset();
  }

  /** 머리 위에 선 사람의 몸 가운데 높이 */
  get perch(): number {
    return PERCH + this.root.position.y + this.puff * 0.05;
  }

  /** 볼이 부푼 정도(0..1) */
  get puffed(): number {
    return this.puff;
  }

  reset() {
    this.puff = 0;
    this.flinch = 0;
    this.jolt = 0;
    this.isFetching = false;
    this.root.position.set(0, 0, 0);
  }

  /** 큰 물보라에 눈을 질끈 감는다 */
  wince() {
    this.flinch = 1;
  }

  /** 딸꾹 */
  hiccup() {
    this.jolt = 1;
  }

  update(diver: Diver, dt: number, time: number, hero: Rider, swell: number) {
    const { phase, since, jump } = diver,
      target = hero.pivot.position,
      isHic = jump.twist === "hic";
    let z = AWAY,
      y = 0,
      wanted = 0;
    if (phase === "ready" || phase === "sit") {
      z = 0;
      wanted = swell * ramp(since, 0, FILL);
      if (phase === "ready") wanted = 0;
      if (isHic && phase === "sit") {
        const jerk = swing(since, 25);
        y += Math.max(0, jerk) * 0.16;
      }
    } else if (phase === "air") {
      // 쏘고 나서 슬며시 물러난다
      z = AWAY * ramp(since, 0.2, 0.55);
      if (isHic && diver.sinceHic >= 0) z = AWAY * ramp(diver.sinceHic, 0.2, 0.45);
      else if (isHic && diver.vy < 0) {
        // 볼을 부풀린 채 떨어지는 사람 밑으로 다가온다
        z = AWAY * ramp(diver.y, 3.4, 1.8);
        wanted = 0.9;
      }
    } else if (phase === "under") {
      const t = since / UNDER,
        shareOfDive = smooth(t);
      // 먼저 잠기고 나서 다가온다: 물에 뜬 튜브 밑으로 지난다
      z = AWAY * (1 - ramp(since, 0.08, LEAVE));
      this.isFetching = !hero.isStuck;
      y = this.isFetching ? -FETCH * ramp(since, 0, 0.2) : -1.5 * hump(shareOfDive);
    } else if (phase === "ball" || phase === "flop") {
      const long = phase === "flop" ? FLOP : 1,
        t = since - long + 0.42,
        nudged = ramp(since, 0.62, 0.22) * (1 - ramp(t, 0, 0.15)),
        nudging = phase === "flop" ? nudged : 0;
      z = AWAY + nudging * 0.75;
      if (t > 0) {
        const shareOfDive = ramp(t, 0, 0.42);
        z = AWAY * (1 - ramp(t, 0, 0.26));
        y = -1.5 * hump(shareOfDive);
      }
    }
    if (phase !== "under" && phase !== "sit") this.isFetching = false;
    if (this.isFetching) {
      const dived = phase === "sit" ? UNDER + since : since,
        risen = ramp(dived, SURGE.at, SURGE.long);
      y += FETCH * risen - (phase === "sit" ? FETCH : 0);
    }
    const quick = ease(16, dt);
    this.puff += (wanted - this.puff) * quick;
    this.flinch = fade(this.flinch, 1.4, dt);
    this.jolt = fade(this.jolt, 3.5, dt);
    const bob = swing(time, 2.1) * 0.03,
      high = y + bob + this.jolt * 0.2;
    this.root.position.set(0, high, z);
    const fat = 1 + this.puff * 0.1,
      dip = -this.flinch * 0.08;
    const wide = fat + this.flinch * 0.05,
      tall = 1 + this.puff * 0.03 + dip;
    this.body.scale.set(wide, tall, fat);
    this.body.rotation.x = z < -1 ? -0.05 : 0;
    this.body.rotation.z = swing(time, 1.3) * 0.025;
    for (const [i, cheek] of this.cheeks.entries()) {
      const sign = i === 0 ? -1 : 1,
        size = 1 + this.puff * 0.7;
      cheek.scale.setScalar(size);
      cheek.position.x = sign * (0.66 + this.puff * 0.16);
      cheek.position.y = 0.12 - this.puff * 0.1;
      const lag = i * 0.6,
        raised = phase === "flop" ? 0.3 : 0,
        flap = swing(time, 3, lag) * 0.16 + raised;
      this.fins[i].rotation.z = sign * (-0.1 + flap);
      this.lids[i].visible = this.flinch > 0.45 || (time % 3.7 < 0.11 && phase !== "flop");
    }
    // 눈은 사람을 좇는다
    const upward = (target.y - 0.8) * 0.16,
      aside = (target.x - 0) * 0.1;
    this.look.x += (clamp(aside, -0.05, 0.05) - this.look.x) * quick;
    this.look.y += (clamp(upward, -0.05, 0.085) - this.look.y) * quick;
    for (const [i, pupil] of this.pupils.entries()) {
      const sign = i === 0 ? -1 : 1;
      pupil.position.x = sign * 0.56 + this.look.x;
      pupil.position.y = 0.43 + this.look.y;
      pupil.visible = !this.lids[i].visible;
    }
    // 볼을 부풀리면 입이 오므라들고, 놀라면 벌어진다
    const gape = this.flinch * 1.1 + (phase === "air" && diver.y > 6 ? 0.7 : 0),
      small = 1 - this.puff * 0.6,
      opened = 0.35 + gape + this.puff * 0.35;
    this.mouth.scale.set(small, opened, 1);
    this.tail.rotation.x = swing(time, 2.6) * 0.16;
    this.tail.rotation.z = swing(time, 1.9) * 0.1;
  }
}
