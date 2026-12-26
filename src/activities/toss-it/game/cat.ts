import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";

import type { Target } from "./flight";
import { BIN_HEIGHT } from "./flight";
import { CAT_LEAP, CAT_WARNING } from "./round";

// 고양이: 평소엔 구석에 앉아 구경하다가, 제 차례가 오면 통 옆으로 와서 통에 들락거린다(들어앉아 있으면 종이가 튕겨 나온다).
// 뛰어들기 전에는 꼭 엉덩이를 오래(종이가 나는 시간보다 길게) 씰룩인다 — 그게 예고다. 받은 모델은 굳은 장난감이라 폴짝폴짝 뛰어 옮겨 다닌다

/** 고양이의 키(m) */
const HEIGHT = 0.46;
/** 구경하는 자리와 통 옆에 앉는 자리(통에서 떨어진 만큼, m) */
const HOME = new THREE.Vector3(1.08, 0, -1.15),
  BESIDE = new THREE.Vector3(0.66, 0, 0.12);
/** 예고가 시작될 때의 몸짓 크기(0..1) — 쉬는 때와 한눈에 달라 보이게 처음부터 크다 */
const ALERT = 0.8;
/** 통 안에 들어앉은 높이(테두리에서 아래로, m) */
const SUNK = 0.3;
/** 고양이가 하는 일 */
export type CatAct = "home" | "away" | "warn" | "in";

/** 한 프레임에 알려 줄 것 */
export interface CatView {
  /** 하는 일과 그 일을 한 시간(초) */
  act: CatAct;
  t: number;
  target: Target;
  /** 바라볼 것(날아가는 종이, 없으면 null) */
  look: THREE.Vector3 | null;
  /** 옆바람 — 선풍기의 반대편에 앉는다(씰룩임이 리본에 묻히지 않게) */
  wind: number;
  dt: number;
}

/** 고양이 */
export class Cat {
  readonly root = new THREE.Group();
  /** 머리 위(세계의 자리) — 말풍선이 여기 뜬다 */
  readonly head = new THREE.Vector3();
  private readonly body = new THREE.Group();
  private readonly at = new THREE.Vector3().copy(HOME);
  private readonly goal = new THREE.Vector3().copy(HOME);
  private readonly from = new THREE.Vector3().copy(HOME);
  /** 지금 뛰는 중이면 0..1, 아니면 1 */
  private hop = 1;
  private hopSeconds = 0.4;
  private hopHeight = 0.3;
  private squash = 0;
  private squashSpeed = 0;
  private spin = 0;
  private facing = -0.5;
  private time = 0;

  /** scene: 받은 고양이 모델 */
  constructor(scene: THREE.Group) {
    const box = new THREE.Box3().setFromObject(scene),
      size = new THREE.Vector3(),
      middle = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(middle);
    // 발이 바닥에, 몸 가운데가 원점에 오게
    const scale = HEIGHT / size.y;
    scene.position.set(-middle.x, -box.min.y, -middle.z).multiplyScalar(scale);
    scene.scale.setScalar(scale);
    scene.traverse((part) => {
      part.castShadow = true;
      const { material } = part as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
      if (material) material.envMapIntensity = 0.5;
    });
    this.body.add(scene);
    this.root.add(this.body);
  }

  /** 맞았다: 납작해졌다가 한 바퀴 돈다 */
  bonk() {
    this.squashSpeed = 7;
    this.spin = Math.PI * 2;
  }

  /** 예고의 시작: 벌떡 일어난다 */
  perk() {
    this.squashSpeed = -5;
  }

  /** 한 프레임 */
  update({ act, t, target, look, wind, dt }: CatView) {
    this.time += dt;
    const { goal } = this;
    const isLeaping = act === "warn" && t > CAT_WARNING - CAT_LEAP + 0.01;
    const seat = target.floor + BIN_HEIGHT - SUNK;
    if (act === "home") goal.copy(HOME);
    else if (act === "in" || isLeaping) goal.set(target.x, seat, target.z);
    else {
      // 선풍기는 바람이 불어 가는 쪽의 반대편에 서 있다 — 고양이는 바람이 불어 가는 쪽에 앉는다
      const side = wind < 0 ? -1 : 1;
      const x = target.x + BESIDE.x * side,
        z = target.z + BESIDE.z;
      goal.set(x, 0, z);
    }
    this.travel(act === "in" || isLeaping, dt);
    this.squashSpeed += (-170 * this.squash - 10 * this.squashSpeed) * dt;
    this.squash += this.squashSpeed * dt;
    this.spin *= 1 - ease(6, dt);
    // 예고: 엉덩이를 씰룩이며 웅크린다
    // 뛸 때가 가까울수록 크게 흔든다 — 얼마나 남았는지가 몸짓으로 읽힌다
    const isWiggling = act === "warn" && !isLeaping,
      rise = (1 - ALERT) * t,
      urgency = isWiggling ? ALERT + rise / CAT_WARNING : 0,
      wigglePhase = this.time * 26,
      wiggle = Math.sin(wigglePhase) * 0.3 * urgency,
      crouch = 0.2 * urgency;
    const breathPhase = this.time * 2.4,
      breath = Math.sin(breathPhase) * 0.012;
    const swing = this.hop * Math.PI,
      arc = Math.sin(swing) * this.hopHeight,
      stretch = this.hop < 1 ? 0.12 : 0;
    const tall = 1 - this.squash - crouch + breath + stretch,
      wide = 1 + (this.squash + crouch) * 0.55;
    const height = this.at.y + arc;
    this.root.position.set(this.at.x, height, this.at.z);
    this.body.scale.set(wide, tall, wide);
    const dx = look ? look.x - this.at.x : -0.5,
      dz = look ? look.z - this.at.z : 0.85,
      watching = Math.atan2(dx, dz),
      wanted = act === "in" ? 0 : watching;
    this.facing += (wanted - this.facing) * ease(6, dt);
    this.body.rotation.y = this.facing + wiggle + this.spin;
    const crown = height + HEIGHT + 0.12;
    this.head.set(this.at.x, crown, this.at.z);
  }

  dispose() {
    this.root.removeFromParent();
    this.root.traverse((part) => {
      const mesh = part as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
      mesh.geometry?.dispose();
      mesh.material?.map?.dispose();
      mesh.material?.dispose();
    });
  }

  /* ─── 내부 ─────────────────────────── */

  // 갈 곳이 바뀌면 폴짝 뛰어 간다. 통은 움직이므로 통 안·통 옆에서는 붙어 다닌다
  private travel(isIntoBin: boolean, dt: number) {
    const { at, goal, from } = this;
    const gap = at.distanceTo(goal);
    if (this.hop >= 1 && gap > 0.25) {
      from.copy(at);
      this.hop = 0;
      const pace = gap * 0.22,
        stroll = THREE.MathUtils.clamp(pace, 0.3, 0.7);
      this.hopSeconds = isIntoBin ? CAT_LEAP : stroll;
      this.hopHeight = isIntoBin ? 0.42 : 0.3;
    }
    if (this.hop < 1) {
      const along = this.hop + dt / this.hopSeconds;
      this.hop = Math.min(1, along);
      const eased = this.hop * this.hop * (3 - 2 * this.hop);
      at.lerpVectors(from, goal, eased);
      if (this.hop === 1) this.squashSpeed = 3.5;
      return;
    }
    const pull = ease(14, dt);
    at.lerp(goal, pull);
  }
}
