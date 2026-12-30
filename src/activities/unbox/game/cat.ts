import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";
import { Solid, toyMaterial } from "@/lib/game-kit/solid";

import { BOX_HEIGHT } from "./field";
import { CAT, CAT_PINK, CAT_WHITE, EYE } from "./palette";
import { EMPTY_SCALE } from "./parcel";

// 짝: 빈 상자만 보면 들어가는 고양이. 상자가 하나 뜯길 때마다 방금 빈 상자로 폴짝 옮겨 가 고개만 내민다.
// 삐끗하면 놀라서 쏙 숨는다. 셋째 상자에서는 뜯을 상자 위에 올라앉아 테이프를 깔고 앉는다 — 칼로 콕 건드리면 제 상자로 돌아간다

/** 빈 상자가 놓이는 두 자리(m) — 번갈아 쓴다 */
export const NOOKS = [new THREE.Vector3(-0.42, 0, -0.98), new THREE.Vector3(-0.52, 0, -0.42)];
/** 눕힌 폰: 화면이 낮아 상자 뒤가 안 보인다 — 빈 상자는 상자 왼쪽에 놓인다 */
export const WIDE_NOOKS = [new THREE.Vector3(-0.6, 0, -0.3), new THREE.Vector3(-0.92, 0, -0.62)];
/** 끝 장면: 사람이 누울 자리를 비우게 빈 상자들이 왼쪽 벽 쪽으로 밀려난다(상자 셋의 자리) */
export const END_NOOKS = [
  new THREE.Vector3(-0.86, 0, -0.95),
  new THREE.Vector3(-0.92, 0, -0.36),
  new THREE.Vector3(-0.98, 0, 0.22),
];
/** 옮겨 가는 데 걸리는 시간(초) · 뛰는 높이(m) */
const LEAP_SECONDS = 0.4,
  LEAP_HIGH = 0.45;
/** 뜯을 상자 위로 뛸 때의 높이(m) · 거기 앉았을 때의 크기(배) — 사람 얼굴과 남은 테이프를 덜 가리게 낮게 뛰고 작게 웅크린다 */
const HOP_HIGH = 0.16,
  PERCHED_SIZE = 0.64;
/** 상자 속에 앉았을 때 몸의 높이(m) · 숨었을 때 더 내려가는 깊이(m) */
const SIT_Y = BOX_HEIGHT * EMPTY_SCALE - 0.21,
  DUCK = 0.2;

/** 고양이 */
export class Cat {
  readonly root = new THREE.Group();
  private readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
  private readonly from = new THREE.Vector3();
  private readonly to = new THREE.Vector3();
  /** 옮겨 가는 길에서 간 만큼(0..1) · 떠나기 전 기다리는 시간(초) */
  private leap = 1;
  private wait = 0;
  private duck = 1;
  private wantDuck = 1;
  /** 앉은 높이(m): 떠난 데 · 갈 데 */
  private fromSit = SIT_Y;
  private sit = SIT_Y;
  /** 건드려져 꿈틀하는 만큼(0..1) */
  private wiggle = 0;
  private readonly home = new THREE.Vector3();
  private time = 0;

  constructor() {
    const fur = toyMaterial(0.75);
    this.mesh = buildCat().mesh(fur);
    this.root.add(this.mesh);
    this.root.visible = false;
  }

  /** 새 판: 아직 빈 상자가 없다 — 보이지 않는다 */
  reset() {
    this.root.visible = false;
    this.leap = 1;
    this.wait = 0;
    this.sit = SIT_Y;
    this.fromSit = SIT_Y;
    this.wiggle = 0;
    this.root.scale.setScalar(1);
  }

  /** 빈 상자가 spot 에 놓인다: delay 초 뒤(상자가 닿을 때)에 거기로 뛰어든다 */
  moveTo(spot: THREE.Vector3, delay: number) {
    const isFirst = !this.root.visible;
    const start = isFirst ? spot : this.to;
    this.from.copy(start);
    this.to.copy(spot);
    this.home.copy(spot);
    this.fromSit = this.sit;
    this.sit = SIT_Y;
    this.wait = delay;
    this.leap = isFirst ? 1 : 0;
    this.duck = 1;
    this.wantDuck = 0;
  }

  /** 뜯을 상자 위(spot)에 올라앉는다: delay 초 뒤(상자가 놓일 때)에 뛰어오른다 */
  perch(spot: THREE.Vector3, delay: number) {
    this.from.copy(this.to);
    this.to.copy(spot);
    this.fromSit = this.sit;
    this.sit = spot.y;
    this.to.y = 0;
    this.wait = delay;
    this.leap = 0;
    this.wantDuck = 0;
  }

  /** 상자 위에 앉아 있나 */
  get isPerched(): boolean {
    return this.sit !== SIT_Y;
  }

  /** 건드려졌다: 꿈틀한다 */
  poke() {
    this.wiggle = 1;
  }

  /** 제 상자로 돌아간다 */
  goHome() {
    this.moveTo(this.home, 0);
    this.leap = 0;
  }

  /** 놀랐다: 상자 속으로 쏙 숨었다가 다시 내민다(상자 위에 앉아 있을 때는 꿈틀만 한다) */
  startle() {
    if (this.isPerched) this.poke();
    else this.duck = 1;
  }

  /** 한 프레임 */
  update(dt: number) {
    this.time += dt;
    const { root, from, to } = this;
    if (this.wait > 0) {
      this.wait -= dt;
      if (this.wait <= 0) root.visible = true;
      // 떠날 상자에서 기다리는 동안은 그대로 있는다
      if (this.leap >= 1) return;
    }
    this.duck += (this.wantDuck - this.duck) * ease(5, dt);
    const size = this.isPerched ? PERCHED_SIZE : 1,
      grown = root.scale.x + (size - root.scale.x) * ease(8, dt);
    root.scale.setScalar(grown);
    this.wiggle *= 1 - ease(4, dt);
    if (this.leap < 1 && this.wait <= 0) {
      const leapt = this.leap + dt / LEAP_SECONDS;
      this.leap = Math.min(1, leapt);
      const swing = this.leap * Math.PI,
        isOnBox = this.isPerched || this.fromSit !== SIT_Y,
        high = isOnBox ? HOP_HIGH : LEAP_HIGH,
        arc = Math.sin(swing) * high,
        dx = to.x - from.x,
        dz = to.z - from.z;
      const sitY = this.fromSit + (this.sit - this.fromSit) * this.leap;
      root.position.lerpVectors(from, to, this.leap);
      root.position.y += sitY + arc;
      root.rotation.y = Math.atan2(dx, dz);
      return;
    }
    const breath = this.time * 2.4,
      bob = Math.sin(breath) * 0.008,
      y = this.sit + bob - this.duck * DUCK,
      towardBox = 0.3 - to.z,
      sway = this.time * 1.7,
      shiver = this.time * 30,
      squirm = Math.sin(shiver) * 0.25 * this.wiggle;
    root.position.set(to.x, y, to.z);
    // 사람이 뜯는 상자 쪽을 본다(상자 위에서는 우리 쪽)
    root.rotation.y = this.isPerched ? 0 : Math.atan2(-to.x, towardBox);
    this.mesh.rotation.z = Math.sin(sway) * 0.06 + squirm;
  }

  /** 치운다 */
  dispose() {
    this.root.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

/* ─── 내부 ─────────────────────────── */

// 통통한 치즈 고양이: 몸·머리·귀·앞발·꼬리. 발밑이 원점이고 +z 를 본다
function buildCat(): Solid {
  const solid = new Solid();
  solid.ball(0.11, CAT, { at: [0, 0.1, 0], size: [1, 0.95, 1.05] });
  solid.ball(0.07, CAT_WHITE, { at: [0, 0.1, 0.06], size: [0.9, 0.9, 0.7] });
  solid.ball(0.1, CAT, { at: [0, 0.26, 0.03], size: [1.12, 0.92, 0.95] });
  for (const side of [-1, 1]) {
    const earX = side * 0.065,
      eyeX = side * 0.042,
      pawX = side * 0.05,
      lean = side * -0.35;
    solid.tube(0, 0.04, 0.075, CAT, { at: [earX, 0.355, 0.02], turn: [0, 0, lean] });
    solid.tube(0, 0.02, 0.04, CAT_PINK, { at: [earX, 0.35, 0.034], turn: [0, 0, lean] });
    solid.ball(0.017, EYE, { at: [eyeX, 0.275, 0.115], size: [1, 1.25, 0.6] });
    // 상자 가장자리에 걸친 앞발
    solid.ball(0.032, CAT_WHITE, { at: [pawX, 0.2, 0.12], size: [1, 0.75, 1.1] });
  }
  solid.ball(0.04, CAT_WHITE, { at: [0, 0.24, 0.105], size: [1.3, 0.8, 0.7] });
  solid.ball(0.012, CAT_PINK, { at: [0, 0.252, 0.132] });
  solid.tube(0.02, 0.025, 0.2, CAT, { at: [0.07, 0.2, -0.1], turn: [0.5, 0, -0.4] });
  return solid;
}
