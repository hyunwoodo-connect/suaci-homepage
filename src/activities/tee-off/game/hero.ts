import * as THREE from "three";

import type { ArmSide } from "@/lib/avatar/rig-arm";
import { AVATAR_BODY_B, PARTS } from "@/lib/avatar/parts";
import { pointArm } from "@/lib/avatar/rig-arm";
import { followHand } from "@/lib/avatar/rig-hand";
import { poseBone } from "@/lib/avatar/rig-pose";
import type { Actor } from "@/lib/game-kit/actor";
import { clamp, smooth, swing, unit } from "@/lib/game-kit/maths";
import { Solid } from "@/lib/game-kit/solid";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import { pace, QUARTER, share } from "./measure";
import { BALL } from "./ground";
import { Shell } from "./shell";
import type { Edge } from "./wears";
import { BANGS, bangsOf, edgesOf, sizeOf } from "./wears";

// 공과 그 속의 나. 서 있을 때는 발로 바닥을 딛고, 구르면 팔다리를 벌려 껍데기를 짚은 채 같이 돈다.
// 세게 박으면 얼굴이 앞 유리에 납작하게 붙고, 멈추면 비틀거리며 별이 돈다

/** 유리의 안쪽(m) */
const GLASS = BALL * 0.93;
/** 몸의 끝에 있는 뼈와, 그 뼈에서 살갗까지(몸의 크기를 곱하기 전, m) */
const TIPS: readonly (readonly [string, number])[] = [
  ["LeftHand", 0.1],
  ["RightHand", 0.1],
  ["LeftFoot", 0.15],
  ["RightFoot", 0.15],
  ["LeftToeBase", 0.1],
  ["RightToeBase", 0.1],
];
/** 공 속의 몸 크기(키 1.5 에 곱한다) */
const SIZE = 0.75;
/** 도장에 눌린 두께(공의 지름에 대한 몫) */
export const PANCAKE = 0.1;
/** 내려다보는 카메라를 마주 보는 각 */
const FACING = 0.92;
/** 고개를 드는 각(라디안): 여느 차림 · 가장 많이 들 때(더 들면 턱만 보인다) · 눈이 높은 몸 b 와 한 벌 옷이 더 드는 만큼 */
const CHIN = 0.42,
  CHIN_MOST = 0.8,
  CHIN_TALL = 0.28;
/** 머리카락과 모자를 살짝 걷어 올리는 높이(m): 고개만 들어서는 숱 많은 앞머리가 눈을 덮는다 */
const TUFT = 0.024;
/** 한 장에 몸이 도는 한도(라디안) — 넘으면 튀어 보인다 */
const SWING = 0.5;
/** 몸 가운데의 높이(발밑에서, 크기를 곱하기 전) */
const MIDDLE = 0.75;
const SIDES: readonly ArmSide[] = ["left", "right"],
  /** 팔의 자리(몸 기준): 서 있을 때 · 버틸 때 · 구를 때 · 유리에 붙었을 때 · 만세 · 누웠을 때 */
  STAND = new THREE.Vector3(0.72, -0.5, 0.3),
  BRACE = new THREE.Vector3(0.85, 0.3, 0.45),
  STAR = new THREE.Vector3(0.9, 0.42, 0.12),
  PRESS = new THREE.Vector3(0.82, 0.5, 0.3),
  CHEER = new THREE.Vector3(0.62, 0.78, 0.1),
  FLAT = new THREE.Vector3(0.94, 0.12, 0.12);

/** 공이 지금 어떤가 — 게임이 장마다 준다 */
export interface Look {
  /** 구르는 빠르기(m/s) */
  speed: number;
  /** 당긴 정도(0..1, 안 당기면 0) · 겨눈 각(평면) */
  pull: number;
  angle: number;
  /** 카메라가 있는 쪽(세계의 y 둘레 각) */
  front: number;
  /** 날아가는 중 */
  isFlying: boolean;
  /** 이보다 높아질 수 없다(m) — 튕기는 힘이 커도 위의 도장을 안 뚫는다 */
  high?: number;
  /** 옆으로 퍼질 수 있는 반지름(m) — 벽 옆에서는 덜 퍼진다 */
  wide?: number;
  /** 머리 위의 빈 높이(m). 도장이 내려오면 이만큼으로 납작해진다 */
  roof: number;
}

/** 공 속의 나 */
export class Hero {
  readonly root = new THREE.Group();
  readonly shell = new Shell();
  /** 껍데기와 몸이 같이 눌린다 */
  private readonly squash = new THREE.Group();
  /** 몸이 도는 축. 어디를 보는지가 여기 담긴다 */
  readonly pivot = new THREE.Group();
  private readonly stars: THREE.Mesh;
  private readonly upright = new THREE.Quaternion();
  private readonly axis = new THREE.Vector3();
  private readonly step = new THREE.Quaternion();
  private readonly way = new THREE.Vector3();
  private readonly lean = new THREE.Euler(0, 0, 0, "YXZ");
  /** 몸의 크기: 챙 넓은 모자는 공 밖으로 나가므로 몸째 조금 줄인다 */
  private size = SIZE;
  /** 서 있을 때 고개를 드는 각: 앞머리가 눈을 덮는 차림일수록 더 든다 */
  private chin = CHIN;
  private crown: THREE.Object3D | undefined;
  private locks: THREE.Object3D | undefined;
  /** 머리에 얹은 것의 가장 먼 점들 */
  private edges: Edge[] = [];
  /** 구름(0..1) · 버팀 · 만세 · 얼굴 붙음(1 → 0) · 어지러움(1 → 0) · 도장에 눌림(1 → 0) */
  private spin = 0;
  private brace = 0;
  private cheer = 0;
  private stuck = 0;
  /** 얼굴이 유리에 붙어 펴진 정도(stuck 을 몇 장에 걸쳐 따라간다) */
  private held = 0;
  /** 막 선 몸: 첫 장에는 바로 제자리를 본다 */
  private isFresh = true;
  private dizzy = 0;
  private flat = 0;
  private yaw = 0;
  private bounce = 0;
  private bounceSpeed = 0;

  constructor(
    private readonly actor: Actor,
    toy: THREE.Material,
  ) {
    this.root.add(this.squash);
    this.squash.add(this.shell.root, this.pivot);
    const stars = new Solid();
    for (let i = 0; i < 4; i += 1) {
      const angle = (i / 4) * Math.PI * 2,
        x = Math.cos(angle) * 0.36,
        z = Math.sin(angle) * 0.36;
      const color = i % 2 ? "#ffffff" : "#ffd23f",
        shape = star();
      stars.add(shape, color, { at: [x, 0, z], turn: [0, -angle, 0] });
    }
    this.stars = stars.mesh(toy, false);
    this.root.add(this.stars);
    this.reset();
  }

  reset() {
    this.pivot.add(this.actor.root);
    this.actor.root.position.set(0, -MIDDLE, 0);
    this.actor.root.rotation.set(0, 0, 0);
    this.actor.root.scale.setScalar(1);
    this.pivot.scale.setScalar(this.size);
    this.shell.close();
    this.shell.root.position.set(0, 0, 0);
    this.squash.scale.setScalar(1);
    this.root.scale.setScalar(1);
    this.root.rotation.set(0, 0, 0);
    this.isFresh = true;
    this.held = 0;
    this.spin = this.brace = this.cheer = this.stuck = this.dizzy = this.flat = 0;
    this.bounce = this.bounceSpeed = 0;
    this.stars.visible = false;
  }

  /** 세게 박았다: 얼굴이 유리에 붙는다 */
  smoosh(power: number) {
    const pressed = clamp(power, 0.5, 1);
    this.stuck = Math.max(this.stuck, pressed);
  }

  /** 통 찌그러졌다 편다 */
  jolt(speed: number) {
    this.bounceSpeed -= speed;
  }

  reel(power = 1) {
    this.dizzy = Math.max(this.dizzy, power);
  }

  /** 도장에 찍혔다: 벌렁 누워 납작해진다 */
  press() {
    this.stuck = 0;
  }

  /** 공이 (dx, dz) 만큼 굴렀다: 껍데기와 몸이 같이 돈다 */
  roll(dx: number, dz: number) {
    this.shell.roll(dx, dz);
    const far = Math.hypot(dx, dz);
    if (far < 1e-5) return;
    const ax = dz / far,
      az = -dx / far,
      // 몸은 껍데기보다 조금 덜 돈다: 얼굴이 읽힌다
      // 덜 구르거나 얼굴이 붙어 있는 만큼 덜 돈다
      turn = (far / BALL) * 0.8 * this.spin * (1 - this.held);
    this.axis.set(ax, 0, az);
    this.step.setFromAxisAngle(this.axis, turn);
    this.pivot.quaternion.premultiply(this.step).normalize();
  }

  update(look: Look, dt: number, time: number) {
    this.measure();
    const { speed, pull, angle, front, isFlying, roof } = look,
      quick = pace(13, dt),
      slow = pace(7, dt),
      fast = share(speed, 0.7, 2.9),
      rolling = isFlying ? 0 : smooth(fast);
    this.spin += (rolling - this.spin) * (rolling > this.spin ? quick : slow);
    this.brace += ((pull > 0 ? 0.35 + pull * 0.65 : 0) - this.brace) * quick;
    this.cheer += ((isFlying ? 1 : 0) - this.cheer) * slow;
    const unstick = dt * 1.4,
      sober = dt * 0.75;
    this.stuck = fade(this.stuck, unstick);
    // 도장이 누르는 대로 바로 눌리고, 치워지면 튀어 오른다
    const room = roof / (BALL * 2),
      crushed = 1 - clamp(room, PANCAKE, 1),
      rising = this.flat - dt * 9;
    this.flat = Math.max(crushed, rising);
    if (this.flat > 0.3) this.stuck = 0;
    if (speed < 1) this.dizzy = fade(this.dizzy, sober);
    const pullBack = -this.bounce * 420 - this.bounceSpeed * 15;
    this.bounceSpeed += pullBack * dt;
    const bounced = this.bounce + this.bounceSpeed * dt;
    this.bounce = clamp(bounced, -0.32, 0.25);

    // 보는 쪽: 쉴 때는 보는 사람을, 겨누면 가는 쪽으로 반쯤 돌아선다(얼굴은 계속 보인다)
    const ahead = Math.PI - angle - front,
      sin = Math.sin(ahead),
      cos = Math.cos(ahead),
      off = Math.atan2(sin, cos),
      // 바로 뒤로 도는 겨눔은 어느 쪽으로든 조금만 돌면 된다
      turned = clamp(off, -0.75, 0.75) * (Math.abs(off) > 2.6 ? 0.35 : 1),
      wanted = pull > 0 ? turned : swing(time, 0.9) * 0.14;
    this.yaw += (wanted - this.yaw) * slow;
    // 유리에 붙은 동안은 보는 사람을 똑바로 본다
    // 붙는 것도 세 장쯤에 걸친다
    const sticking = this.stuck * 2.4,
      closer = this.held + dt * 20,
      wantedHold = smooth(sticking);
    this.held = Math.min(closer, wantedHold);
    const { held } = this;
    const sway = this.dizzy * (REDUCED_MOTION ? 0.25 : 1);
    const pitch = (-0.62 - this.brace * 0.14 + swing(time, 5.2) * sway * 0.2) * (1 - held),
      bowed = pitch - held * FACING,
      faced = front + this.yaw * (1 - held),
      rocked = swing(time, 4.1, 1) * sway * 0.34 * (1 - held);
    this.lean.set(bowed, faced, rocked);
    this.upright.setFromEuler(this.lean);
    const loose = this.spin * (1 - held);
    // 눌리면 얼굴을 위로 하고 벌렁 눕는다: 위에서 얼굴이 보이고, 두께가 다 도장 밑에 든다
    const lying = this.flat * 1.6,
      lain = smooth(lying);
    this.lean.set(-QUARTER, front, 0);
    this.step.setFromEuler(this.lean);
    this.upright.slerp(this.step, lain);
    // 구르는 몸을 바로 세우거나 얼굴을 붙이는 것은 늘 지금 자세에서 가까운 쪽으로, 한 장에 조금씩 돈다
    const grip = (1 - loose) * 14 + Math.max(held, lain) * 32,
      able = grip * dt,
      most = Math.min(SWING, able);
    const step = this.isFresh ? Math.PI : most;
    this.pivot.quaternion.rotateTowards(this.upright, step);
    this.isFresh = false;
    const floor = -BALL + 0.05 + MIDDLE * this.size,
      toFront = held * 0.34,
      flatFront = Math.cos(FACING) * toFront,
      back = -this.brace * 0.1,
      stood = 1 - lain,
      x = Math.sin(front) * flatFront + Math.sin(angle) * back,
      y = floor * (1 - loose) * (1 - held) + Math.sin(FACING) * toFront,
      z = Math.cos(front) * flatFront - Math.cos(angle) * back;
    this.pivot.position.set(x, y, z).multiplyScalar(stood);
    this.pivot.scale.setScalar(this.size);
    const spread = Math.max(loose, lain);
    this.pose(time, spread, held);
    // 납작해지는 것은 자세를 다 잡은 뒤에: 눌린 채로 팔을 풀면 어깨가 어긋난다
    this.pivot.scale.x *= 1 + held * 0.42;
    this.pivot.scale.y *= 1 + held * 0.06;
    this.pivot.scale.z *= 1 - held * 0.68;
    this.contain();
    const strain = this.brace * 0.07,
      tremble = this.brace > 0.8 && !REDUCED_MOTION ? swing(time, 60) * 0.012 : 0,
      sprung = 1 + (this.bounce - strain + tremble) * (1 - lain),
      above = (look.high ?? Infinity) / (BALL * 2),
      under = Math.max(PANCAKE, above),
      risen = sprung * (1 - this.flat),
      tall = Math.min(under, risen),
      thin = Math.max(0.42, tall),
      spreading = 1 / Math.sqrt(thin),
      free = Math.max(BALL, look.wide ?? Infinity) / BALL,
      wide = Math.min(spreading, free);
    this.squash.scale.set(wide, tall, wide);
    this.squash.position.y = -BALL * (1 - tall);
    this.stars.visible = this.dizzy > 0.05 && this.spin < 0.5 && this.flat < 0.05;
    // 정수리 뒤에서 돈다: 앞으로 온 별이 눈을 덮지 않는다
    const starX = -Math.sin(front) * 0.34,
      starY = BALL + 0.26,
      starZ = -Math.cos(front) * 0.34;
    this.stars.position.set(starX, starY, starZ);
    this.stars.rotation.y = time * 5;
    const showing = this.dizzy * 3,
      starry = unit(showing);
    this.stars.scale.setScalar(starry);
  }

  /** 목의 자리(세계) — 이불은 그 아래만 덮는다 */
  neck(out: THREE.Vector3): THREE.Vector3 {
    const bone = this.actor.root.getObjectByName("Head");
    return bone ? bone.getWorldPosition(out) : this.root.getWorldPosition(out);
  }

  /** 끝 장면: 공 속에 선 몸이 뒤로 벌렁 눕는다. laid 0..1, lying: 누운 몸의 높이(공의 가운데에서, 배수로 나눈 값), along: 머리 쪽으로 밀리는 길이 */
  recline(laid: number, lying: number, along: number, time: number) {
    this.stars.visible = false;
    this.squash.scale.setScalar(1);
    this.squash.position.set(0, 0, 0);
    this.spin = 0;
    this.brace = 0;
    this.dizzy = 0;
    this.cheer = 1 - laid;
    const stood = -BALL + 0.05 + MIDDLE * this.size,
      fallen = -laid * (QUARTER - 0.1),
      high = stood + (lying - stood) * laid,
      back = -laid * (along - 0.36);
    this.pivot.rotation.set(fallen, 0, 0);
    this.pivot.position.set(0, high, back);
    this.pivot.scale.setScalar(this.size);
    this.pose(time, 0, 0, laid);
  }

  /** 공의 가운데에서 가장 먼 손끝·발끝·정수리까지(공이 찌그러지기 전의 자로, m). 유리 안이면 BALL 보다 작다 */
  reach(): number {
    const { rig } = this.actor;
    if (!rig) return 0;
    this.root.updateWorldMatrix(true, true);
    let most = 0;
    for (const [name, flesh] of TIPS) {
      const bone = rig.B[name];
      if (!bone) continue;
      bone.getWorldPosition(this.way);
      this.squash.worldToLocal(this.way);
      const far = this.way.length() + flesh * this.size;
      most = Math.max(most, far);
    }
    for (const { mesh, spot } of this.edges) {
      this.way.copy(spot);
      mesh.localToWorld(this.way);
      this.squash.worldToLocal(this.way);
      const far = this.way.length();
      most = Math.max(most, far);
    }
    return most;
  }

  /* ─── 내부 ─────────────────────────── */

  // 어떤 자세든 유리를 뚫지 않는다: 넘치면 몸째 공의 가운데로 줄인다
  private contain() {
    const most = this.reach();
    if (most <= GLASS) return;
    const fitting = GLASS / most;
    this.pivot.position.multiplyScalar(fitting);
    this.pivot.scale.multiplyScalar(fitting);
  }

  // 머리카락과 모자가 공 안에 들어오게 몸의 크기를 잡는다. 모델이 늦게 올 수 있어 바뀔 때마다 한 번 잰다
  private measure() {
    const { hat, hair } = this.actor.rig?.worn ?? {};
    if (hat === this.crown && hair === this.locks) return;
    // 걷어 올리기 전에 재고, 새로 얹은 것만 한 번 걷어 올린다
    if (hair !== this.locks) this.chin = this.chinFor(hair);
    if (hat !== this.crown) this.lift(hat);
    if (hair !== this.locks) this.lift(hair);
    this.crown = hat;
    this.locks = hair;
    this.size = SIZE;
    this.edges = [hat, hair].flatMap((worn) => (worn ? edgesOf(worn) : []));
    const { root } = this.actor;
    root.updateWorldMatrix(true, true);
    let far = 0;
    for (const { mesh, spot } of this.edges) {
      this.way.copy(spot);
      mesh.localToWorld(this.way);
      root.worldToLocal(this.way);
      this.way.y -= MIDDLE;
      const reach = this.way.length();
      far = Math.max(far, reach);
    }
    if (!far) return;
    const fitting = GLASS / far;
    this.size = clamp(fitting, 0.5, SIZE);
  }

  // 앞머리가 눈 위로 내려온 만큼 고개를 들 각을 정한다
  private chinFor(hair?: THREE.Object3D): number {
    const { rig } = this.actor,
      keys = this.actor.assetKeys(),
      isTall = keys.some((key) => key === AVATAR_BODY_B || PARTS[key]?.slot === "suit"),
      usual = CHIN + (isTall ? CHIN_TALL : 0);
    if (!rig || !hair) return usual;
    const low = bangsOf(rig, hair),
      covered = BANGS - low,
      lifted = usual + covered * 5;
    return Math.min(CHIN_MOST, lifted);
  }

  private lift(worn?: THREE.Object3D) {
    const { rig } = this.actor;
    if (!rig || !worn) return;
    const { Head } = rig.B,
      { wi } = rig.R0.Head,
      tuft = TUFT * sizeOf(rig.hold, Head);
    this.way.set(0, tuft, 0).applyQuaternion(wi);
    worn.position.add(this.way);
  }

  private pose(time: number, spin: number, held: number, laid = 0) {
    const { rig } = this.actor;
    if (!rig) return;
    const calm = REDUCED_MOTION ? 0 : 1,
      { brace, cheer } = this,
      standing = (1 - spin) * (1 - held) * (1 - laid),
      kick = swing(time, 15) * 0.22 * spin * calm,
      breath = swing(time, 2.3) * 0.03 * calm,
      tread = swing(time, 9) * 0.1 * this.dizzy * calm,
      spine = breath - brace * 0.06 * standing + laid * 0.04;
    rig.hold.position.set(0, 0, 0);
    poseBone(rig, "Hips", 0, 0);
    poseBone(rig, "Spine01", spine, 0);
    poseBone(rig, "neck", 0, 0);
    // 위에서 내려다보는 카메라를 올려다본다
    const up = (this.chin + brace * 0.1) * standing + held * 0.3 - laid * 0.1,
      tilt = swing(time, 1.3) * 0.07 * standing + this.dizzy * swing(time, 4.1) * 0.2 * standing;
    poseBone(rig, "Head", up, tilt);
    const thigh =
        brace * 0.5 * standing + 0.3 * spin + cheer * 0.35 * standing + laid * 0.16 + held * 0.3,
      // 유리에 붙으면 다리를 모아 접는다: 옆으로 늘어나도 발이 공 안에 있다
      apart = 0.08 + brace * 0.16 + spin * 0.5 + laid * 0.16 + held * 0.1,
      knee =
        -brace * 0.75 * standing - spin * 0.55 - cheer * 0.6 * standing - laid * 0.15 - held * 0.75,
      leftThigh = thigh + kick + tread,
      rightThigh = thigh - kick - tread,
      leftKnee = knee - Math.max(0, kick),
      rightKnee = knee - Math.max(0, -kick);
    poseBone(rig, "LeftUpLeg", leftThigh, apart);
    poseBone(rig, "RightUpLeg", rightThigh, -apart);
    poseBone(rig, "LeftLeg", leftKnee, 0);
    poseBone(rig, "RightLeg", rightKnee, 0);
    for (const name of ["LeftFoot", "RightFoot"]) poseBone(rig, name, 0, 0);
    this.actor.root.updateWorldMatrix(true, true);
    const bend = 0.18 + cheer * 0.2 * (1 - laid) + held * 0.55;
    for (const side of SIDES) {
      const sign = side === "left" ? 1 : -1;
      this.way
        .copy(STAND)
        .lerp(CHEER, cheer)
        .lerp(BRACE, brace)
        .lerp(STAR, spin)
        .lerp(PRESS, held)
        .lerp(FLAT, laid);
      this.way.y += kick * sign * 0.5 + swing(time, 2.3, sign) * 0.04 * calm;
      this.way.y += cheer * swing(time, 13, sign) * 0.12 * calm;
      this.way.y += this.dizzy * standing * (0.35 + swing(time, 6, sign) * 0.15);
      this.way.x *= sign;
      pointArm(rig, side, this.way, bend);
    }
    followHand(rig);
    if (rig.worn.hand) rig.worn.hand.visible = false;
  }
}

/* ─── 내부 ─────────────────────────── */

/** 0 까지만 줄인다 */
function fade(value: number, step: number): number {
  const rest = value - step;
  return Math.max(0, rest);
}

function star(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i += 1) {
    const angle = (i / 10) * Math.PI * 2 + Math.PI / 2,
      r = i % 2 ? 0.05 : 0.11,
      x = Math.cos(angle) * r,
      y = Math.sin(angle) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  const made = new THREE.ExtrudeGeometry(shape, { depth: 0.03, bevelEnabled: false });
  return made.rotateY(QUARTER);
}
