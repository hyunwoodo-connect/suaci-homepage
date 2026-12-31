import * as THREE from "three";

import type { ArmSide } from "@/lib/avatar/rig-arm";
import { pointArm } from "@/lib/avatar/rig-arm";
import { followHand } from "@/lib/avatar/rig-hand";
import { poseBone } from "@/lib/avatar/rig-pose";
import type { Actor } from "@/lib/game-kit/actor";
import { Solid } from "@/lib/game-kit/solid";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import type { Hug } from "./hug";
import { CORD, SIZE, TUBE } from "./hug";
import type { Crane } from "./rules";

// 매달린 사람: 허리에 두툼한 띠를 두르고, 띠의 두 날개에서 올라간 끈이 머리 위의 가로대에 걸린다. 몸은 거의 서 있고
// 다리는 흔들림보다 늦게 따라온다. 떨어지면 만세, 빠지면 찌그러지고, 붙은 인형을 달고 대롱거리며 올라온다

/** 띠의 높이(발밑에서, 크기를 곱하기 전) */
const WAIST = 0.8;
/** 앞으로 숙인 각(rad) · 비스듬히 선 각 */
const LEAN = 0.16,
  ASIDE = 0.26;
/** 허리에서 가로대의 고리까지(m) — 머리보다 높다 */
const HUB = 1.06;
/** 끝: 줄이 내려 주는 시간 · 뒤로 넘어가는 시간(초) */
export const LOWER = 0.9;
const TIP_OVER = 0.5,
  /** 튜브가 부풀다 펑 터지기까지(초) */
  SWELL = 0.12;
/** 다 누웠다(초) */
export const LAID = LOWER + TIP_OVER;
/** 튜브가 터지는 때(초) — 그 바람에 뒤로 넘어간다. 누운 몸 곁에는 튜브가 없다 */
export const POPPED = LOWER - 0.02;
const SIDES: readonly ArmSide[] = ["left", "right"],
  /** 팔의 자리: 매달렸을 때 · 인형을 품고 끈을 잡았을 때 · 떨어질 때 · 빠졌을 때 · 놓을 때 · 누웠을 때(몸 기준) */
  HANG = new THREE.Vector3(0.66, -0.3, 0.62),
  GRIP = new THREE.Vector3(0.66, 0.74, 0.02),
  DROP = new THREE.Vector3(0.62, 0.72, 0.2),
  HUG = new THREE.Vector3(0.86, 0.1, 0.42),
  WIDE = new THREE.Vector3(0.95, 0.2, 0.3),
  TUMMY = new THREE.Vector3(0.1, -0.62, 0.78),
  FLAT = new THREE.Vector3(0.7, 0.72, 0.16);

/** 내 아바타 */
export class Hero {
  /** 허리가 원점이고 줄을 따라 기운다 */
  readonly pivot = new THREE.Group();
  /** 비스듬히 선 몸과 끈 */
  private readonly turner = new THREE.Group();
  private readonly pitch = new THREE.Group();
  private readonly rigging: THREE.Mesh;
  private readonly belt: THREE.Mesh;
  private readonly body: THREE.Group;
  /** 떨어짐 · 처짐 · 빠짐(0..1) · 아야(1 → 0) · 고개 돌림 */
  private drop = 0;
  private sag = 0;
  private hug = 0;
  private pain = 0;
  private turn = 0;
  /** 놓고 활짝(1 → 0) · 버둥거림(0..1) · 다리를 흔드는 정도(품이 차면 줄어든다) */
  private open = 0;
  private paddle = 0;
  private free = 1;
  /** 끈을 잡은 정도(0..1) */
  private carry = 0;
  /** 누웠을 때 뒤쪽에 있는 팔 */
  private backArm: ArmSide = "right";
  /** 몸의 기울기를 늦게 따라오는 다리 */
  private tail = 0;
  private tailSpeed = 0;
  private squash = 0;
  private squashSpeed = 0;
  private readonly way = new THREE.Vector3();
  private readonly from = new THREE.Vector3();
  /** 끝 장면이 시작돼 떠난 자리를 잡아 두었다 */
  private hasLeft = false;
  private readonly spot = new THREE.Vector3();
  private readonly upright = new THREE.Quaternion();
  private readonly flat = new THREE.Quaternion();

  constructor(
    private readonly actor: Actor,
    toy: THREE.Material,
  ) {
    this.body = actor.root;
    const wing = CORD / SIZE;
    const quarter = Math.PI / 2,
      belt = new Solid().ring(TUBE.ring, TUBE.thick, "#ffd23f", { turn: [quarter, 0, 0] });
    for (const side of [-1, 1]) {
      const near = side * 0.34,
        far = side * wing;
      belt
        .box([0.2, 0.075, 0.1], "#ff7d9c", { at: [near, 0, 0] }, 0.03)
        .ball(0.055, "#fff3e2", { at: [far, 0, 0] });
    }
    // 띠의 앞 버클
    belt.box([0.15, 0.11, 0.05], "#ff7d9c", { at: [0, 0, 0.32] }, 0.025);
    this.belt = belt.mesh(toy);
    const bar = CORD * 2 + 0.1,
      long = HUB - 0.12,
      half = long / 2,
      above = HUB + 0.07,
      ball = HUB - 0.04,
      cross = HUB - 0.12;
    const rigging = new Solid()
      .box([bar, 0.1, 0.13], "#ff7d9c", { at: [0, cross, 0] }, 0.05)
      .ball(0.13, "#ffd23f", { at: [0, ball, 0], size: [1.2, 0.8, 1] })
      .ring(0.05, 0.018, "#5b5560", { at: [0, above, 0] });
    for (const side of [-1, 1]) {
      const x = side * CORD;
      rigging.tube(0.022, 0.022, long, "#fff3e2", { at: [x, half, 0] });
    }
    this.rigging = rigging.mesh(toy);
    this.pivot.add(this.turner);
    this.turner.add(this.pitch, this.rigging);
    this.reset();
  }

  reset() {
    this.pitch.add(this.body);
    this.body.add(this.belt);
    this.belt.position.set(0, WAIST, 0);
    this.belt.rotation.set(0, 0, 0);
    this.belt.scale.setScalar(1);
    this.belt.visible = true;
    this.hasLeft = false;
    this.body.rotation.set(0, 0, 0);
    this.fitBody(1);
    this.pitch.rotation.set(LEAN, 0, 0);
    this.turner.rotation.set(0, ASIDE, 0);
    this.pivot.rotation.set(0, 0, 0);
    this.rigging.visible = true;
    this.drop = 0;
    this.sag = 0;
    this.hug = 0;
    this.pain = 0;
    this.turn = 0;
    this.open = 0;
    this.paddle = 0;
    this.free = 1;
    this.carry = 0;
    this.tail = 0;
    this.tailSpeed = 0;
    this.squash = 0;
    this.squashSpeed = 0;
  }

  /** 인형 더미에 빠졌다 */
  splash() {
    this.squashSpeed = -7;
  }

  /** 품을 활짝 열어 인형을 놓았다 */
  fling() {
    this.open = 1;
    this.squashSpeed = 4;
  }

  /** 선인장을 덮쳤다 */
  sting() {
    this.pain = 1;
    this.squashSpeed = -4;
  }

  /** 줄이 걸리는 가로대의 고리(세계의 자리)를 out 에 담는다 */
  hubAt(out: THREE.Vector3): THREE.Vector3 {
    const high = HUB + 0.1;
    out.set(0, high, 0);
    return this.pivot.localToWorld(out);
  }

  /** 튜브에 붙은 인형의 가운데(세계의 자리)를 out 에 담는다 */
  slotAt({ x, y, z }: Hug, out: THREE.Vector3): THREE.Vector3 {
    out.set(x, y, z).divideScalar(SIZE);
    out.y += WAIST;
    return this.body.localToWorld(out);
  }

  /** 붙은 인형이 따라 도는 몸의 방향 */
  facing(out: THREE.Quaternion): THREE.Quaternion {
    return this.body.getWorldQuaternion(out);
  }

  /** 매달려 노는 동안 */
  update(crane: Crane, dt: number, time: number) {
    const { phase, flip } = crane,
      isFalling = phase === "fall",
      isDown = phase === "dip",
      quickFade = -14 * dt,
      quick = 1 - Math.exp(quickFade),
      slowFade = -7 * dt,
      slow = 1 - Math.exp(slowFade),
      falling = isFalling ? 1 : 0,
      rising = phase === "rise" || crane.held.length > 0 ? 1 : 0,
      hugging = isDown ? 1 : 0;
    this.drop += (falling - this.drop) * quick;
    this.sag += (rising - this.sag) * slow;
    this.hug += (hugging - this.hug) * quick;
    const eased = this.pain - dt * 1.3,
      closing = this.open - dt * 1.6;
    this.pain = Math.max(0, eased);
    this.open = Math.max(0, closing);
    const run = flip * (crane.cartSpeed + crane.swing * crane.rope),
      toward = run * 0.3,
      looking = THREE.MathUtils.clamp(toward, -0.45, 0.45),
      effort = Math.abs(run) * 0.55,
      busy = Math.min(1, effort),
      isLoaded = crane.held.length > 0,
      loose = isLoaded ? 0.3 : 1,
      gripping = isLoaded && !isDown ? 1 : 0;
    this.carry += (gripping - this.carry) * slow;
    this.turn += (looking - this.turn) * slow;
    this.paddle += (busy - this.paddle) * slow;
    this.free += (loose - this.free) * quick;
    const pull = -this.squash * 260 - this.squashSpeed * 14;
    this.squashSpeed += pull * dt;
    this.squash += this.squashSpeed * dt;

    // 떨어져 파묻히는 동안 줄은 풀려 있다: 몸이 바로 선다
    const isSlack = isFalling || isDown,
      lean = isSlack ? 0 : flip * crane.angle,
      settle = isSlack ? quick * 0.6 : 1;
    this.pivot.rotation.z += (lean - this.pivot.rotation.z) * settle;
    const late = this.pivot.rotation.z - this.tail;
    this.tailSpeed += (late * 75 - this.tailSpeed * 6) * dt;
    this.tail += this.tailSpeed * dt;
    const sunk = this.squash * 0.3,
      x = flip * crane.x,
      y = crane.y + sunk;
    this.pivot.position.set(x, y, 0);
    const wagPhase = time * 26,
      calm = REDUCED_MOTION ? 0 : 1,
      wag = Math.sin(wagPhase) * this.pain * 0.2 * calm,
      driftPhase = time * 1.6,
      drift = Math.sin(driftPhase) * 0.05 * calm,
      // 품이 차면 정면을 본다: 옆에 붙은 인형이 벽 쪽으로 돌지 않는다
      still = 1 - this.carry * 0.85,
      yaw = (flip * ASIDE * (1 - this.hug * 0.6) + this.turn * 0.6) * still + wag + drift;
    this.turner.rotation.set(0, yaw, 0);
    this.pitch.rotation.x = LEAN + this.drop * 0.16 + this.hug * 0.1;
    const thin = 1 + this.squash * 0.7,
      tall = THREE.MathUtils.clamp(thin, 0.76, 1.12);
    this.fitBody(tall);
    this.pose(time, 0);
  }

  /** 끝: 줄이 더미 위에 내려 주고, 뒤로 벌렁 눕는다. to: 누운 허리의 자리, flip: 통이 있는 쪽 */
  rest(rested: number, to: THREE.Vector3, flip: number, scene: THREE.Scene, time: number) {
    const swelling = (rested - POPPED + SWELL) / SWELL,
      swollen = THREE.MathUtils.clamp(swelling, 0, 1),
      plump = 1 + swollen * 0.28;
    this.belt.scale.setScalar(plump);
    this.belt.visible = rested < POPPED;
    if (this.body.parent !== scene) this.descend(rested, to, flip);
    if (rested < LOWER) return this.pose(time, 0);
    if (this.body.parent !== scene) {
      scene.attach(this.body);
      this.upright.copy(this.body.quaternion);
      this.layDown(flip);
    }
    // 가로대는 줄을 따라 감겨 올라간다
    const t = rested - LOWER,
      wound = THREE.MathUtils.smoothstep(t, 0.05, 1.1);
    this.pivot.position.y = this.spot.y + wound * 4;
    this.rigging.visible = wound < 0.98;
    const tipped = t / TIP_OVER,
      fell = THREE.MathUtils.clamp(tipped, 0, 1),
      laid = fell * fell,
      settling = (t - TIP_OVER) / 0.5,
      after = THREE.MathUtils.clamp(settling, 0, 1),
      bouncePhase = after * Math.PI,
      rebound = REDUCED_MOTION ? 0 : Math.sin(bouncePhase) * (1 - after) * 0.22;
    this.body.quaternion.slerpQuaternions(this.upright, this.flat, laid);
    this.body.scale.setScalar(SIZE);
    const waist = WAIST * SIZE;
    this.way.set(0, waist, 0).applyQuaternion(this.body.quaternion);
    this.body.position.lerpVectors(this.spot, to, laid).sub(this.way);
    this.body.position.y += rebound;
    this.pose(time, laid);
  }

  /* ─── 내부 ─────────────────────────── */

  // 허리는 제자리에 두고 위아래로 늘고 준다
  private fitBody(tall: number) {
    const wide = SIZE / Math.sqrt(tall),
      high = SIZE * tall,
      down = -WAIST * high;
    this.body.scale.set(wide, high, wide);
    this.body.position.set(0, down, 0);
  }

  // 누운 방향: 머리는 통 쪽으로 조금 들고, 얼굴은 위를 보며 앞(보는 사람) 쪽으로 기운다
  private layDown(flip: number) {
    this.backArm = flip > 0 ? "right" : "left";
    const rise = 0.2,
      along = Math.cos(rise) * flip,
      high = Math.sin(rise),
      up = new THREE.Vector3(along, high, 0),
      face = new THREE.Vector3(0, 0.8, 0.6),
      off = face.dot(up);
    face.addScaledVector(up, -off).normalize();
    const side = new THREE.Vector3().crossVectors(up, face),
      turn = new THREE.Matrix4().makeBasis(side, up, face);
    this.flat.setFromRotationMatrix(turn);
  }

  // laid: 끝에서 누운 정도(0..1)
  private descend(rested: number, to: THREE.Vector3, flip: number) {
    if (!this.hasLeft) {
      this.hasLeft = true;
      this.from.copy(this.pivot.position);
      this.spot.copy(to);
      this.spot.y += 0.5;
    }
    const along = THREE.MathUtils.smoothstep(rested, 0, LOWER);
    this.pivot.position.lerpVectors(this.from, this.spot, along);
    this.pivot.rotation.z *= 1 - along;
    this.turner.rotation.y = flip * ASIDE * (1 - along);
    this.pitch.rotation.x = LEAN * (1 - along);
    this.drop = 0;
    this.carry = 0;
    this.hug = 0;
    this.open = 0;
    this.paddle = 0;
    this.tail = this.pivot.rotation.z;
    this.sag = 1 - along;
    this.fitBody(1);
  }

  private pose(time: number, laid: number) {
    const { rig } = this.actor;
    if (!rig) return;
    const { drop, sag, hug, pain, free } = this,
      lively = REDUCED_MOTION ? 0 : 1,
      flapPhase = time * 17,
      flap = Math.sin(flapPhase) * (drop * 0.16 + pain * 0.35) * lively,
      danglePhase = time * 2.6,
      dangle = Math.sin(danglePhase) * 0.1 * (1 - drop) * lively * free,
      otherPhase = time * 2.6 + 1.9,
      other = Math.sin(otherPhase) * 0.1 * (1 - drop) * lively * free,
      swimPhase = time * 11,
      swim = Math.sin(swimPhase) * this.paddle * 0.3 * lively * free,
      openPhase = this.open * Math.PI,
      burst = Math.sin(openPhase),
      standing = 1 - laid,
      late = (this.pivot.rotation.z - this.tail) * 1.5,
      flow = THREE.MathUtils.clamp(late, -0.5, 0.5) * free * standing;
    rig.hold.position.set(0, 0, 0);
    const hips = flow * 0.15;
    poseBone(rig, "Hips", 0, hips);
    const spine = hug * -0.1 + laid * 0.05;
    poseBone(rig, "Spine01", spine, 0);
    // 숙인 만큼 고개를 들어 앞을 본다
    const neck = 0.1 * standing + drop * 0.08,
      nod = (0.1 + drop * 0.12 - sag * 0.05 + pain * 0.2) * standing - laid * 0.12,
      look = -this.turn * 0.5 * standing;
    poseBone(rig, "neck", neck, 0);
    poseBone(rig, "Head", nod, 0, look);
    // 다리는 살짝 뒤로 접혀 신발이 붙은 인형 뒤에 있다. 떨어질 때는 앞으로 벌리고, 누우면 한쪽 무릎을 세운다
    const thigh = 0.12 + drop * 0.5 + burst * 0.4 + hug * 0.2,
      left = (thigh + dangle + flap) * standing + swim + laid * 0.25,
      right = (thigh + other - flap) * standing - swim + laid * 0.75,
      apart = 0.1 + drop * 0.28 + burst * 0.2 + sag * 0.06 + laid * 0.06,
      leftOut = apart - flow,
      rightOut = -apart - flow;
    poseBone(rig, "LeftUpLeg", left, leftOut);
    poseBone(rig, "RightUpLeg", right, rightOut);
    const knee = (-0.5 - sag * 0.35 + drop * 0.2) * standing,
      leftKnee = knee - Math.max(0, dangle) - Math.max(0, swim) - laid * 0.25,
      rightKnee = knee - Math.max(0, other) - Math.max(0, -swim) - laid * 1.1;
    poseBone(rig, "LeftLeg", leftKnee, 0);
    poseBone(rig, "RightLeg", rightKnee, 0);
    const toe = -0.35 * standing;
    poseBone(rig, "LeftFoot", toe, 0);
    poseBone(rig, "RightFoot", toe, 0);
    this.body.updateWorldMatrix(true, true);
    for (const side of SIDES) {
      const sign = side === "left" ? 1 : -1;
      this.way
        .copy(HANG)
        .lerp(GRIP, this.carry)
        .lerp(DROP, drop)
        .lerp(HUG, hug)
        .lerp(WIDE, burst)
        .lerp(FLAT, laid);
      // 팔도 다리처럼 늦게 끌려온다
      this.way.y += (-flow * sign * 0.5 + swim * sign * 0.5 + sag * 0.12) * standing;
      this.way.y += (sign > 0 ? dangle : other) + flap * sign;
      this.way.x *= sign;
      // 누우면 뒤쪽 손은 배에 얹는다: 머리맡의 곰을 건드리지 않는다
      if (side === this.backArm) this.way.lerp(TUMMY, laid);
      pointArm(rig, side, this.way, 0.12);
    }
    followHand(rig);
    if (rig.worn.hand) rig.worn.hand.visible = false;
  }
}
