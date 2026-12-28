import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";

import { sway, wrapAngle } from "./fit";
import * as C from "./palette";
import type { Dir } from "./room";
import { stride } from "./room";
import type { Lump } from "./solid";
import { Solid, toyMaterial } from "./solid";

// 로봇청소기: 눈이 달린 통통한 노란 원반. 가는 쪽으로 몸을 돌리고, 먹으면 꿀꺽 부풀고, 박으면 별이 돌고, 터보에는 더듬이 불이 깜빡이고,
// 충전대에 누우면 눈을 감는다. isGhost 면 시연에 쓰는 비치는 몸이다

/** 이번 프레임의 청소기 */
export interface BotFrame {
  dt: number;
  time: number;
  /** 세계의 자리 */
  x: number;
  z: number;
  facing: Dir;
  /** 꿀꺽 부푼 정도(0..1) */
  gulp: number;
  /** 멈칫하는 중인가 */
  isStunned: boolean;
  isTurbo: boolean;
  /** 잠든 정도(0..1) */
  sleep: number;
}

/** 꿀꺽 부풀었다 돌아오는 시간(초) */
export const GULP_SECONDS = 0.22;

/** 몸의 크기(지름이 한 칸에 가깝게) */
const SIZE = 1.18;

/** 청소기 */
export class Bot {
  readonly root = new THREE.Group();
  private readonly body: Lump;
  private readonly eyes: Lump;
  private readonly stars: Lump;
  private readonly siren: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>;
  private readonly material = toyMaterial(0.35);
  private yaw = 0;

  constructor(isGhost = false) {
    if (isGhost)
      Object.assign(this.material, { transparent: true, opacity: 0.5, depthWrite: false });
    const body = new Solid();
    body.tube(0.4, 0.43, 0.2, C.BOT, { at: [0, 0.14, 0] });
    body.tube(0.44, 0.44, 0.09, C.BOT_BUMPER, { at: [0, 0.1, 0] });
    body.tube(0.3, 0.33, 0.06, C.BOT_LID, { at: [0, 0.26, 0] });
    body.ball(0.13, C.BOT_LID, { at: [-0.15, 0.3, 0.2] });
    body.ball(0.13, C.BOT_LID, { at: [0.15, 0.3, 0.2] });
    body.ball(0.07, C.SOFA, { at: [-0.3, 0.2, 0.26], size: [1, 0.6, 0.6] });
    body.ball(0.07, C.SOFA, { at: [0.3, 0.2, 0.26], size: [1, 0.6, 0.6] });
    body.tube(0.015, 0.015, 0.26, C.EYE, { at: [0, 0.4, -0.2] });
    this.body = body.mesh(this.material, !isGhost);
    const eyes = new Solid();
    eyes.ball(0.06, C.EYE, { at: [-0.15, 0, 0] });
    eyes.ball(0.06, C.EYE, { at: [0.15, 0, 0] });
    this.eyes = eyes.mesh(this.material, false);
    this.eyes.position.set(0, 0.33, 0.29);
    const stars = new Solid();
    stars.ball(0.07, C.CUSHION, { at: [0.3, 0, 0] });
    stars.ball(0.07, C.CUSHION, { at: [-0.3, 0, 0] });
    stars.ball(0.05, C.TRIM, { at: [0, 0, 0.3] });
    this.stars = stars.mesh(this.material, false);
    this.stars.position.y = 0.7;
    const bulb = new THREE.SphereGeometry(0.06, 10, 8),
      glow = new THREE.MeshBasicMaterial({
        color: C.BOT_LIGHT,
        transparent: isGhost,
        opacity: 0.5,
      });
    this.siren = new THREE.Mesh(bulb, glow);
    this.siren.position.set(0, 0.55, -0.2);
    this.root.add(this.body, this.eyes, this.stars, this.siren);
  }

  /** 한 프레임 */
  update({ dt, time, x, z, facing, gulp, isStunned, isTurbo, sleep }: BotFrame) {
    const [dx, dz] = stride(facing),
      want = Math.atan2(dx, dz),
      gap = want - this.yaw,
      turn = wrapAngle(gap);
    this.yaw += turn * ease(18, dt);
    const shiver = sway(time, 40) * 0.12,
      dizzy = isStunned ? shiver : 0,
      breath = sway(time, 2.2) * 0.03 * sleep,
      spin = this.yaw + dizzy,
      lean = dizzy * 0.5,
      wide = SIZE * (1 + gulp * 0.2 + breath),
      tall = SIZE * (1 - gulp * 0.12 + breath);
    this.root.position.set(x, 0, z);
    this.root.rotation.set(0, spin, lean);
    this.root.scale.set(wide, tall, wide);
    // 깜빡임: 2.6초마다 한 번. 멈칫하면 질끈, 잠들면 감는다
    const blink = time % 2.6 < 0.1 ? 0.15 : 1,
      open = isStunned ? 0.2 : blink * (1 - sleep * 0.88);
    this.eyes.scale.set(1, open, 1);
    this.stars.visible = isStunned;
    this.stars.rotation.y = time * 9;
    const isLit = isTurbo && time % 0.3 < 0.15;
    const light = isLit ? C.SIREN : C.BOT_LIGHT,
      size = isLit ? 1.5 : 1;
    this.siren.material.color.set(light);
    this.siren.scale.setScalar(size);
  }

  /** 비치는 몸의 흐린 정도(시연) */
  fade(opacity: number) {
    this.material.opacity = 0.5 * opacity;
    this.siren.material.opacity = 0.5 * opacity;
    this.root.visible = opacity > 0.01;
  }

  /** 치운다 */
  dispose() {
    for (const part of [this.body, this.eyes, this.stars, this.siren]) part.geometry.dispose();
    this.material.dispose();
    this.siren.material.dispose();
    this.root.removeFromParent();
  }
}
