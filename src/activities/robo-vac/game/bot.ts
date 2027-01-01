import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";
import type { Lump } from "@/lib/game-kit/solid";

import { sway, wrapAngle } from "./fit";
import * as C from "./palette";
import type { Props } from "./props";
import { fitProp } from "./props";
import type { Dir } from "./room";
import { stride } from "./room";
import { Solid, toyMaterial } from "./solid";

// 로봇청소기: 받은 장난감 모델(크림색 둥근 몸에 라임 범퍼, 뒤에 더듬이). 표정은 모델에 그려진 눈 위에 눈을 얹어 낸다 —
// 가는 쪽으로 몸을 돌리고, 먹으면 꿀꺽 부풀고, 박으면 눈을 질끈 감고 별이 돌고, 터보에는 더듬이 불이 깜빡이고,
// 충전대에 누우면 눈을 감는다. 몸은 한 칸보다 크게 보인다(판정은 칸 그대로). 등에는 사람이 탄다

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
export const BOT_WIDE = 1.7;
/** 사람이 올라서는 발판 윗면의 높이(칸) */
const DECK_TALL = 0.74;
/** 발판: 등에 깐 납작하고 둥근 깔개의 반지름·두께(칸) — 두 발이 다 올라간다. 앞의 눈은 덮지 않는다 */
const DECK_WIDE = 0.56,
  DECK_THICK = 0.1;
/** 먼지를 삼킬 때 폴짝 뜨는 높이(칸) — 올라선 사람도 같이 뜬다 */
const GULP_HOP = 0.16;
/** 박고 튕겨 나오는 거리(칸)·솟는 높이와 그 시간(초) */
const RECOIL = 0.42,
  RECOIL_HOP = 0.3,
  RECOIL_SECONDS = 0.38;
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
/** 발판의 색(모델의 범퍼 색) */
const RIM = "#a5cf5a";

/** 청소기 */
export class Bot {
  readonly root = new THREE.Group();
  private readonly eyes: Lump;
  private readonly lids: Lump;
  private readonly stars: Lump;
  private readonly deck: Lump;
  private readonly siren: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>;
  private readonly material = toyMaterial(0.3);
  /** 몸이 보는 쪽(라디안) */
  yaw = 0;
  /** 박은 지(초) */
  private stunAge = 9;

  constructor(props: Props) {
    const body = fitProp(props, "bot", { wide: BOT_WIDE });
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
    stars.ball(0.09, C.CUSHION, { at: [0.5, 0, 0] });
    stars.ball(0.09, C.CUSHION, { at: [-0.5, 0, 0] });
    stars.ball(0.07, C.TRIM, { at: [0, 0, 0.5] });
    stars.ball(0.07, C.TRIM, { at: [0, 0, -0.5] });
    this.stars = stars.mesh(this.material, false);
    this.stars.position.y = 1.5;
    const bulb = new THREE.SphereGeometry(0.04, 10, 8),
      glow = new THREE.MeshBasicMaterial({ color: C.SIREN });
    this.siren = new THREE.Mesh(bulb, glow);
    this.siren.position.set(...TIP);
    const face = new THREE.Group();
    face.scale.setScalar(MODEL_SCALE);
    face.add(this.eyes, this.lids, this.stars, this.siren);
    this.deck = buildDeck(this.material);
    this.root.add(body, face, this.deck);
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
      wide = 1 + gulp * 0.34 + breath,
      tall = 1 - gulp * 0.2 + breath;
    // 박으면 온 쪽으로 통 튕겨 나왔다가 돌아온다
    this.stunAge = isStunned ? this.stunAge + dt : 9;
    const bounced = this.stunAge / RECOIL_SECONDS,
      swing = Math.min(1, bounced) * Math.PI,
      kick = Math.sin(swing),
      away = kick * RECOIL,
      px = x - dx * away,
      pz = z - dz * away,
      py = kick * RECOIL_HOP + gulp * GULP_HOP;
    this.root.position.set(px, py, pz);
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

  /** 사람이 올라서는 발판 윗면(세계)을 out 에 담는다 — 부풀고 튕기는 몸을 따라간다 */
  seat(out: THREE.Vector3) {
    const { position, scale } = this.root,
      y = position.y + DECK_TALL * scale.y;
    out.set(position.x, y, position.z);
  }

  /** 치운다 */
  dispose() {
    for (const part of [this.eyes, this.lids, this.stars, this.siren, this.deck])
      part.geometry.dispose();
    this.material.dispose();
    this.siren.material.dispose();
    this.root.removeFromParent();
  }
}

/* ─── 내부 ─────────────────────────── */

// 등에 까는 발판: 윗면이 평평한 둥근 깔개 — 가장자리는 테를 둘러 둥글린다
function buildDeck(material: THREE.MeshStandardMaterial): Lump {
  const solid = new Solid(),
    half = DECK_THICK / 2,
    middle = DECK_TALL - half,
    inner = DECK_WIDE - half,
    flat = Math.PI / 2,
    rim = new THREE.TorusGeometry(inner, half, 10, 32);
  solid.tube(inner, inner, DECK_THICK, RIM, { at: [0, middle, 0] });
  solid.add(rim, RIM, { at: [0, middle, 0], turn: [flat, 0, 0] });
  return solid.mesh(material);
}
