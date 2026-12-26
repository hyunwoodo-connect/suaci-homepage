import { ease } from "@/lib/avatar/motion";
import type { Rig } from "@/lib/avatar/rig-body";
import { followHand } from "@/lib/avatar/rig-hand";
import { poseBone } from "@/lib/avatar/rig-pose";
import type { Actor } from "@/lib/game-kit/actor";
import { BODY_CENTER } from "@/lib/game-kit/actor";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import { swing } from "./maths";

// 탁자 뒤에 서서 내려다보는 내 아바타. 끌려가는 구슬을 눈으로 좇고, 줄이 더 꼬이면 갸웃하고, 풀리면 두 팔을 번쩍 든다

/** 몸짓: 지켜보기 · 갸웃 · 번쩍 · 화들짝(고양이) · 감기 · 주머니에 넣기 · 어이없어하기(고개를 들고 두 손을 펼친다) */
export type HeroMood = "watch" | "puzzled" | "cheer" | "startled" | "wind" | "tuck" | "aghast";

/** 이번 프레임 */
export interface HeroFrame {
  dt: number;
  mood: HeroMood;
  /** 눈길이 가는 판 위의 자리(m) */
  lookX: number;
  lookY: number;
  /** 감는 손이 돈 각(라디안) */
  crank: number;
}

/** 몸의 크기 · 탁자 위(높이 0)에서 발까지 내려간 깊이 · 탁자 뒤에 선 자리 */
const BODY_SCALE = 1.25,
  FLOOR_DROP = 0.8,
  STAND_Z = -1.08;
/** 어이없을 때 고개를 드는 각(라디안) */
const HEAD_UP = 0.5;
const MOODS: readonly HeroMood[] = [
  "watch",
  "puzzled",
  "cheer",
  "startled",
  "wind",
  "tuck",
  "aghast",
];

/** 내 아바타 */
export class Hero {
  private readonly weight: Record<HeroMood, number> = {
    watch: 1,
    puzzled: 0,
    cheer: 0,
    startled: 0,
    wind: 0,
    tuck: 0,
    aghast: 0,
  };
  private time = 0;
  private lookX = 0;
  private lookY = 0;

  constructor(private readonly actor: Actor) {
    actor.root.scale.setScalar(BODY_SCALE);
    actor.root.position.set(0, -FLOOR_DROP, STAND_Z);
    if (actor.rig) this.pose(actor.rig, 0);
  }

  /** 장면에 올릴 것 */
  get root() {
    return this.actor.root;
  }

  /** 한 프레임 */
  update({ dt, mood, lookX, lookY, crank }: HeroFrame) {
    this.time += dt;
    for (const each of MOODS) {
      const goal = Number(each === mood),
        rate = each === "startled" ? 20 : 11;
      this.weight[each] += (goal - this.weight[each]) * ease(rate, dt);
    }
    this.lookX += (lookX - this.lookX) * ease(9, dt);
    this.lookY += (lookY - this.lookY) * ease(9, dt);
    const { rig, tilt } = this.actor;
    if (!rig) return;
    this.actor.hideBoard();
    const { cheer, startled, aghast } = this.weight;
    // 번쩍 들 때는 폴짝폴짝, 놀라면 바르르
    const bounce = swing(this.time, 9),
      hop = REDUCED_MOTION ? 0 : Math.abs(bounce) * 0.06 * cheer,
      shiver = REDUCED_MOTION ? 0 : swing(this.time, 46) * 0.012 * startled,
      height = BODY_CENTER + hop - aghast * 0.02;
    tilt.position.set(shiver, height, 0);
    this.pose(rig, crank);
  }

  dispose() {
    this.actor.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  private pose(rig: Rig, crank: number) {
    const { puzzled, cheer, startled, wind, tuck, aghast } = this.weight;
    const breath = swing(this.time, 2.1) * 0.02;
    // 몸통: 탁자 위로 숙인다. 번쩍 들거나 놀라면 젖힌다(+가 뒤)
    const bow = -0.07 + 0.2 * aghast + 0.1 * cheer + 0.22 * startled;
    const hips = bow * 0.6,
      spine = bow + breath;
    poseBone(rig, "Hips", hips, 0);
    poseBone(rig, "Spine01", spine, 0);
    poseBone(rig, "neck", 0, 0);
    // 머리: 구슬을 좇아 숙이고 돌린다. 갸웃하면 옆으로 기운다
    // 어이없을 때는 고개를 들어 화면 밖의 나를 본다 — 얼굴이 보여야 농담이 된다
    const down = 0.1 - 0.07 * this.lookY + HEAD_UP * aghast + 0.22 * cheer + 0.2 * startled,
      side = puzzled * 0.34 + aghast * 0.16 + swing(this.time, 1.3) * 0.03,
      around = -this.lookX * 0.75 * (1 - cheer) * (1 - aghast);
    poseBone(rig, "Head", down, side, around);
    // 팔: sw 는 앞으로 뻗기, lo 는 내리기(음수면 든다)
    const busy = Math.max(cheer, startled),
      rest = 1 - busy;
    // 어이없을 때는 두 팔을 옆으로 벌리고 팔꿈치를 굽혀 손바닥을 든다("왜 또?")
    const reach = 0.62 * rest * (1 - aghast) + 0.3 * aghast,
      hang = 0.72 * rest * (1 - aghast) + 0.28 * aghast - 1.15 * cheer - 0.35 * startled,
      elbow = 0.35 + 1.25 * aghast,
      wave = swing(this.time, 14) * 0.2 * cheer;
    // 오른손: 갸웃하면 턱으로, 감을 때는 빙빙 돌리고, 넣을 때는 주머니로
    const lone = Math.max(puzzled, wind, tuck) * rest,
      rightReach =
        reach * (1 - lone) + puzzled * 1.05 + wind * (0.8 + 0.28 * Math.sin(crank)) - tuck * 0.25,
      rightHang =
        hang * (1 - lone) + puzzled * 0.85 + wind * (0.5 + 0.28 * Math.cos(crank)) + tuck * 0.9,
      rightElbow = elbow + puzzled * 1.75 + wind * 0.5 + tuck * 0.9;
    const leftSide = (hang + wave) * rig.leftDir,
      rightSide = -(rightHang - wave) * rig.leftDir;
    poseBone(rig, "LeftArm", reach, leftSide);
    poseBone(rig, "RightArm", rightReach, rightSide);
    poseBone(rig, "LeftForeArm", elbow, 0);
    poseBone(rig, "RightForeArm", rightElbow, 0);
    poseBone(rig, "LeftUpLeg", 0, 0);
    poseBone(rig, "RightUpLeg", 0, 0);
    poseBone(rig, "LeftLeg", 0, 0);
    poseBone(rig, "RightLeg", 0, 0);
    followHand(rig);
  }
}
