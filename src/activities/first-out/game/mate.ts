import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import { ARROW, FLUFF, FLUFF_FACE, PUPIL } from "./palette";
import { fit } from "./props";
import type { Lump } from "./solid";
import { scrap, Solid, toyMaterial } from "./solid";

// 주차장의 짝(솜뭉치 양): 뒷벽 위에 앉아 구경한다. 내가 한참 헤매면 밀 차의 지붕으로 폴짝 건너가
// 밀 쪽으로 화살표를 띄우고, 엉덩방아에는 깔깔 뛰고, 차가 굴러가면 같이 타고 간다

/** 건너뛰는 시간(초)과 높이(m) */
const HOP_SECONDS = 0.34,
  HOP_HEIGHT = 0.9;
/** 화살표가 차 위에 뜨는 높이 · 오가는 거리(m) */
const ARROW_HEIGHT = 0.75,
  ARROW_SWING = 0.3;

/** 받은 양의 키(m)와, 얼굴을 +z 로 돌리는 각 */
const SHEEP_TALL = 0.74,
  SHEEP_TURN = 0;

/** 짝과 짚어 주는 화살표 */
export class Mate {
  readonly root = new THREE.Group();
  private readonly body = new THREE.Group();
  private readonly stand: Lump;
  private readonly arrow: Lump;
  private readonly at = new THREE.Vector3();
  private readonly from = new THREE.Vector3();
  private readonly goal = new THREE.Vector3();
  private hop = 1;
  private giggle = 0;
  private time = 0;
  /** 화살표가 가리키는 쪽(라디안, 0 이 +z). 안 짚을 때는 null */
  private pointing: number | null = null;

  constructor(home: THREE.Vector3) {
    this.stand = buildPuff();
    this.body.add(this.stand);
    this.arrow = buildArrow();
    this.arrow.visible = false;
    this.root.add(this.body, this.arrow);
    this.at.copy(home);
    this.goal.copy(home);
  }

  /** 받은 양 모델로 갈아입는다(못 받으면 도형으로 조립한 짝이 그대로 있다) */
  wear(model: THREE.Object3D) {
    const sheep = fit(model, { tall: SHEEP_TALL }, SHEEP_TURN);
    this.stand.visible = false;
    this.body.add(sheep);
  }

  /** 앉을 자리(세계). 멀어졌으면 폴짝 건너뛴다 — 차 지붕에 앉았으면 차를 따라간다 */
  sitAt(spot: THREE.Vector3) {
    if (this.goal.distanceToSquared(spot) > 0.6) {
      this.from.copy(this.at);
      this.hop = 0;
    }
    this.goal.copy(spot);
  }

  /** 밀 쪽을 짚는다(라디안). null 이면 거둔다 */
  point(facing: number | null) {
    this.pointing = facing;
  }

  /** 깔깔 뛴다 */
  laugh() {
    this.giggle = 1;
  }

  /** 한 프레임 */
  update(dt: number) {
    this.time += dt;
    const hopped = this.hop + dt / HOP_SECONDS;
    this.hop = Math.min(1, hopped);
    this.giggle *= 1 - ease(2.2, dt);
    const t = REDUCED_MOTION ? 1 : this.hop,
      arcPhase = t * Math.PI,
      arc = Math.sin(arcPhase) * HOP_HEIGHT,
      gigglePhase = this.time * 17,
      giggleWave = Math.sin(gigglePhase),
      bounce = Math.abs(giggleWave) * 0.22 * this.giggle;
    if (t < 1) this.at.lerpVectors(this.from, this.goal, t);
    else this.at.copy(this.goal);
    this.body.position.copy(this.at);
    this.body.position.y += arc + bounce;
    // 꼬리 쪽으로 살랑살랑 몸을 흔든다
    const swayPhase = this.time * 2.2;
    this.body.rotation.y = 0.35 + Math.sin(swayPhase) * 0.12;
    this.body.rotation.z = Math.sin(gigglePhase) * 0.16 * this.giggle;
    this.showArrow();
  }

  /** 치운다 */
  dispose() {
    scrap(this.stand);
    scrap(this.arrow);
    this.root.removeFromParent();
  }

  /* ─── 내부 ─────────────────────────── */

  private showArrow() {
    const { arrow, pointing } = this;
    arrow.visible = pointing !== null && this.hop >= 1;
    if (pointing === null) return;
    const swingPhase = this.time * 5.2,
      wave = REDUCED_MOTION ? 0.6 : (swingPhase % Math.PI) / Math.PI,
      swing = wave * ARROW_SWING + 0.15,
      x = Math.sin(pointing),
      z = Math.cos(pointing);
    arrow.position.copy(this.goal);
    arrow.position.x += x * swing;
    arrow.position.z += z * swing;
    arrow.position.y += ARROW_HEIGHT;
    arrow.rotation.y = pointing;
  }
}

/* ─── 내부 ─────────────────────────── */

// 양을 못 받았을 때의 짝: 솜뭉치 몸에 분홍 얼굴. 앞(+z)을 본다
function buildPuff(): Lump {
  const solid = new Solid();
  solid.ball(0.26, FLUFF, { at: [0, 0.3, 0], size: [1.1, 0.95, 1.2] });
  for (const x of [-0.17, 0.17]) {
    solid.ball(0.15, FLUFF, { at: [x, 0.46, -0.04] });
    solid.ball(0.13, FLUFF, { at: [x, 0.2, 0.1] });
    const inner = x * 0.42;
    solid.ball(0.024, PUPIL, { at: [inner, 0.35, 0.36], size: [1, 1.25, 0.6] });
  }
  solid.ball(0.15, FLUFF, { at: [0, 0.54, 0.06] });
  solid.ball(0.13, FLUFF_FACE, { at: [0, 0.32, 0.25], size: [1.1, 0.9, 0.9] });
  const material = toyMaterial(0.7);
  return solid.mesh(material);
}

// 화살표: +z 를 가리키는 통통한 세모와 꼬리
function buildArrow(): Lump {
  const solid = new Solid();
  solid.box([0.16, 0.1, 0.3], ARROW, { at: [0, 0, -0.1] }, 0.04);
  solid.tube(0, 0.22, 0.3, ARROW, {
    at: [0, 0, 0.18],
    turn: [Math.PI / 2, 0, 0],
    size: [1, 1, 0.45],
  });
  const material = toyMaterial(0.4);
  material.emissive.set(ARROW);
  material.emissiveIntensity = 0.35;
  return solid.mesh(material);
}
