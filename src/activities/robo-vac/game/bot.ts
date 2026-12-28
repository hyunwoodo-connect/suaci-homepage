import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";

import { sway, wrapAngle } from "./fit";
import * as C from "./palette";
import type { Props } from "./props";
import { fitProp } from "./props";
import type { Dir } from "./room";
import { stride } from "./room";
import type { Lump } from "./solid";
import { Solid, toyMaterial } from "./solid";

// 로봇청소기: 받은 장난감 모델(크림색 둥근 몸에 라임 범퍼, 뒤에 더듬이). 표정은 모델에 그려진 눈 위에 눈을 얹어 낸다 —
// 가는 쪽으로 몸을 돌리고, 먹으면 꿀꺽 부풀고, 박으면 눈을 질끈 감고 별이 돌고, 터보에는 더듬이 불이 깜빡이고,
// 충전대에 누우면 눈을 감는다. 몸은 한 칸보다 크게 보인다(판정은 칸 그대로). isGhost 면 시연에 쓰는 비치는 몸이다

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

/** 보이는 몸의 지름(칸). 판정은 한 칸이다 */
export const BOT_WIDE = 1.66;
/** 받은 모델의 지름과 바닥에서 가운데까지의 높이(모델 단위) — 얹는 것들은 이 단위로 놓는다 */
const MODEL_WIDE = 0.948,
  MODEL_LIFT = 0.231;
/** 모델 단위 → 칸 */
const MODEL_SCALE = BOT_WIDE / MODEL_WIDE;
/** 모델에 그려진 눈의 자리(모델 단위: 옆·높이·앞)와 얹는 눈의 크기 */
const EYE_SIDE = 0.15,
  EYE_HEIGHT = MODEL_LIFT + 0.07,
  EYE_FRONT = 0.258,
  EYE_SIZE = 0.066;
/** 더듬이 끝의 자리(모델 단위) */
const TIP: readonly [number, number, number] = [0, MODEL_LIFT + 0.205, -0.268];
/** 눈꺼풀의 색(모델의 몸 색) */
const LID = "#f3ecdc";

/** 청소기 */
export class Bot {
  readonly root = new THREE.Group();
  private readonly eyes: Lump;
  private readonly lids: Lump;
  private readonly stars: Lump;
  private readonly siren: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>;
  private readonly material = toyMaterial(0.3);
  private readonly skins: THREE.Material[] = [];
  private yaw = 0;

  constructor(props: Props, isGhost = false) {
    const body = fitProp(props, "bot", { wide: BOT_WIDE });
    if (isGhost) {
      Object.assign(this.material, { transparent: true, opacity: 0.5, depthWrite: false });
      this.seeThrough(body);
    }
    const eyes = new Solid(),
      lids = new Solid();
    for (const side of [-1, 1]) {
      const x = side * EYE_SIDE,
        glintX = x + 0.018,
        glintY = EYE_HEIGHT + 0.03,
        glintZ = EYE_FRONT + 0.05,
        lashZ = EYE_FRONT + 0.03;
      eyes.ball(EYE_SIZE, C.EYE, { at: [x, EYE_HEIGHT, EYE_FRONT] });
      eyes.ball(0.02, C.TRIM, { at: [glintX, glintY, glintZ] });
      lids.ball(EYE_SIZE, LID, { at: [x, EYE_HEIGHT, EYE_FRONT], size: [1.04, 1.04, 0.9] });
      lids.ball(0.058, C.EYE, { at: [x, EYE_HEIGHT, lashZ], size: [1, 0.16, 0.7] });
    }
    this.eyes = eyes.mesh(this.material, false);
    this.lids = lids.mesh(this.material, false);
    const stars = new Solid();
    stars.ball(0.06, C.CUSHION, { at: [0.26, 0, 0] });
    stars.ball(0.06, C.CUSHION, { at: [-0.26, 0, 0] });
    stars.ball(0.045, C.TRIM, { at: [0, 0, 0.26] });
    this.stars = stars.mesh(this.material, false);
    this.stars.position.y = 0.66;
    const bulb = new THREE.SphereGeometry(0.04, 10, 8),
      glow = new THREE.MeshBasicMaterial({ color: C.SIREN, transparent: isGhost, opacity: 0.5 });
    this.siren = new THREE.Mesh(bulb, glow);
    this.siren.position.set(...TIP);
    const face = new THREE.Group();
    face.scale.setScalar(MODEL_SCALE);
    face.add(this.eyes, this.lids, this.stars, this.siren);
    this.root.add(body, face);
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
      wide = 1 + gulp * 0.16 + breath,
      tall = 1 - gulp * 0.12 + breath;
    this.root.position.set(x, 0, z);
    this.root.rotation.set(0, spin, lean);
    this.root.scale.set(wide, tall, wide);
    // 깜빡임: 2.6초마다 한 번. 멈칫하면 질끈, 잠들면 감는다 — 감은 눈은 그려진 눈을 덮는 눈꺼풀이다
    const isBlinking = time % 2.6 < 0.1,
      isShut = isStunned || isBlinking || sleep > 0.5;
    this.eyes.visible = !isShut;
    this.lids.visible = isShut;
    this.stars.visible = isStunned;
    this.stars.rotation.y = time * 9;
    // 터보에는 더듬이 끝이 빨갛게 깜빡인다
    const isLit = isTurbo && time % 0.3 < 0.15;
    this.siren.visible = isLit;
    this.siren.scale.setScalar(1.5);
  }

  /** 비치는 몸의 흐린 정도(시연) */
  fade(opacity: number) {
    this.material.opacity = 0.5 * opacity;
    for (const skin of this.skins) skin.opacity = 0.5 * opacity;
    this.siren.material.opacity = 0.5 * opacity;
    this.root.visible = opacity > 0.01;
  }

  /** 치운다 */
  dispose() {
    for (const part of [this.eyes, this.lids, this.stars, this.siren]) part.geometry.dispose();
    for (const skin of this.skins) skin.dispose();
    this.material.dispose();
    this.siren.material.dispose();
    this.root.removeFromParent();
  }

  /* ─── 내부 ─────────────────────────── */

  // 받은 모델을 비치게: 재질을 한 벌 더 떠서 흐리게 하고 그림자를 끈다(재질은 다른 몸과 같이 쓰는 것이다)
  private seeThrough(body: THREE.Group) {
    body.traverse((part) => {
      const mesh = part as THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
      if (!mesh.isMesh) return;
      const skin = mesh.material.clone();
      Object.assign(skin, { transparent: true, opacity: 0.5, depthWrite: false });
      mesh.material = skin;
      mesh.castShadow = false;
      this.skins.push(skin);
    });
  }
}
