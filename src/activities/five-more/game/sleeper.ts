import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";
import type { Rig } from "@/lib/avatar/rig-body";
import { poseBone } from "@/lib/avatar/rig-pose";
import type { Actor } from "@/lib/game-kit/actor";
import { BODY_CENTER } from "@/lib/game-kit/actor";

import type { Bump } from "./blanket";
import { hill, swing, unit } from "./curve";
import { SleepMask } from "./mask";
import type { SleepPose } from "./poses";
import { SLEEP_POSES } from "./poses";
import { BED } from "./spots";
import { paintTexture } from "./texture";

// 자는 사람: 사이트의 내 아바타가 지금 차림 그대로 누워 있다. 이불은 뼈가 있는 자리만큼 부풀어서 자세가 그대로 비친다.
// 시끄러우면 귀를 막고 움찔거리고, 잠이 바닥나면 벌떡 앉았다가 도로 쓰러진다

/** 이번 프레임 */
export interface SleeperFrame {
  dt: number;
  /** 자세의 차례(poses) */
  pose: number;
  /** 얼마나 시끄러운가(0..1)와 남은 잠(0..1) */
  noise: number;
  sleep: number;
  isSitting: boolean;
  /** 이불을 머리끝까지 뒤집어썼다 */
  isHiding: boolean;
}

/** 사람의 크기(배)와 엉덩이가 놓이는 z */
const SIZE = 1.28,
  HIP_Z = -0.32;
/** 누웠을 때와 앉았을 때 몸의 기울기(라디안) */
const LYING = -Math.PI / 2 + 0.13,
  SITTING = -0.2;
/** 누운 몸의 가운데 높이(m) */
const BODY_HEIGHT = BED.top + 0.2;
/** 목에서 머리 가운데까지와 머리의 반지름(m) */
const HEAD_REACH = 0.3,
  HEAD_RADIUS = 0.36;
/** 이불이 머리를 덮는 반지름(m) — 머리보다 넓어야 옆머리가 뚫고 나오지 않는다 */
const HEAD_ROOM = 0.54;
/** 숨쉬는 빠르기(1초에 도는 라디안) */
const BREATH = 1.9;
/** 앉는 용수철 */
const SIT_STIFF = 190,
  SIT_DAMP = 15;
/** 뒤집어쓸 때 이불이 올라오는 길이(m) */
const HIDE_PULL = 1.3;

/** 이불을 밀어 올리는 뼈와 그 둘레의 반지름(m). 앉으면 눕지 않은 위쪽 뼈는 뺀다 */
const BONES = [
  { name: "Spine02", radius: 0.27, isUpper: true, out: null },
  { name: "Spine01", radius: 0.27, isUpper: true, out: null },
  { name: "Hips", radius: 0.3, isUpper: false, out: null },
  { name: "LeftUpLeg", radius: 0.24, isUpper: false, out: null },
  { name: "RightUpLeg", radius: 0.24, isUpper: false, out: null },
  { name: "LeftLeg", radius: 0.12, isUpper: false, out: "outL" },
  { name: "RightLeg", radius: 0.12, isUpper: false, out: "outR" },
  { name: "LeftFoot", radius: 0.4, isUpper: false, out: "outL" },
  { name: "RightFoot", radius: 0.4, isUpper: false, out: "outR" },
] as const;

/** 이불 밑에 있는 발의 크기(배) */
const COVERED_FOOT = 0.45;

const POSE_KEYS = Object.keys(SLEEP_POSES[0]) as (keyof SleepPose)[];
const SNORES = 3;

/** 자는 사람 */
export class Sleeper {
  readonly root = new THREE.Group();
  /** 얼굴 위(말풍선과 고양이가 오는 자리)·지금 이불 윗자락이 올라간 길이 */
  readonly face = new THREE.Vector3();
  pull = 0;
  private readonly lie = new THREE.Group();
  private readonly now: SleepPose = { ...SLEEP_POSES[0] };
  private readonly hipHeight: number;
  private readonly snores: THREE.Sprite[] = [];
  private readonly spot = new THREE.Vector3();
  private readonly mask: SleepMask | null;
  private sit = 0;
  private sitSpeed = 0;
  private hide = 0;
  private noise = 0;
  private flinch = 0;
  private time = 0;

  constructor(private readonly actor: Actor) {
    const { rig } = actor;
    this.mask = rig ? new SleepMask(rig) : null;
    actor.root.scale.setScalar(SIZE);
    this.lie.add(actor.root);
    this.root.add(this.lie);
    actor.root.updateMatrixWorld(true);
    const hips = rig?.B.Hips;
    this.hipHeight = hips ? hips.getWorldPosition(this.spot).y : 0.5 * SIZE;
    actor.root.position.y = -this.hipHeight;
    const map = paintTexture(96, 96, (pen) => {
      pen.font = "800 104px sans-serif";
      pen.textAlign = "center";
      pen.textBaseline = "middle";
      pen.lineJoin = "round";
      pen.lineWidth = 12;
      pen.strokeStyle = "#3b2f74";
      pen.strokeText("z", 48, 42);
      pen.fillStyle = "#ffffff";
      pen.fillText("z", 48, 42);
    });
    for (let i = 0; i < SNORES; i += 1) {
      const material = new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false });
      const snore = new THREE.Sprite(material);
      snore.renderOrder = 9;
      this.snores.push(snore);
      this.root.add(snore);
    }
  }

  /** 움찔한다(이불을 맞거나 고양이에게 밟혔다) */
  twitch(power: number) {
    this.flinch = Math.max(this.flinch, power);
  }

  /** 한 프레임 */
  update({ dt, pose, noise, sleep, isSitting, isHiding }: SleeperFrame) {
    this.time += dt;
    const wanted = SLEEP_POSES[pose];
    for (const key of POSE_KEYS) this.now[key] += (wanted[key] - this.now[key]) * ease(3.2, dt);
    this.noise += (noise - this.noise) * ease(6, dt);
    this.flinch *= 1 - ease(6, dt);
    this.sitSpeed += ((Number(isSitting) - this.sit) * SIT_STIFF - this.sitSpeed * SIT_DAMP) * dt;
    this.sit += this.sitSpeed * dt;
    // 도로 누울 때 매트리스를 뚫지 않는다 — 부딪히면 조금 튄다
    if (this.sit < 0) {
      this.sit = 0;
      this.sitSpeed *= -0.25;
    }
    const hideRate = isHiding ? 9 : 2.2;
    this.hide += (Number(isHiding) - this.hide) * ease(hideRate, dt);
    this.pull = this.now.pull * (1 - this.hide) + HIDE_PULL * this.hide;
    this.pull += (-0.2 - this.pull) * Math.min(1, this.sit);
    this.settle();
    const { rig } = this.actor;
    if (!rig) return;
    this.actor.hideBoard();
    this.wearMask(rig);
    this.pose(rig);
    this.lie.updateMatrixWorld(true);
    this.findFace(rig);
    this.snore(sleep, isSitting || isHiding);
  }

  /** 이불을 밀어 올리는 뼈들을 bumps 에 더한다 */
  addBumps(bumps: Bump[]) {
    const { rig } = this.actor;
    if (!rig) return;
    const { face } = this;
    const headTop = face.y + 0.06;
    if (this.sit < 0.25) bumps.push({ x: face.x, z: face.z, radius: HEAD_ROOM, top: headTop });
    for (const { name, radius, isUpper, out } of BONES) {
      const bone = rig.B[name];
      if (!bone || (isUpper && this.sit > 0.25)) continue;
      const outside = out ? this.outOf(out) : 0;
      if (outside > 0.5) continue;
      this.spot.setFromMatrixPosition(bone.matrixWorld);
      const { x, y, z } = this.spot;
      const top = y + radius * 0.8;
      bumps.push({ x, z, radius, top });
    }
  }

  /** 치운다 */
  dispose() {
    for (const snore of this.snores) snore.material.dispose();
    this.mask?.dispose();
    this.actor.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  private settle() {
    const { lie, now, time, sit } = this;
    const { tilt } = this.actor;
    const tremble = 0.03 * this.flinch + 0.012 * this.noise,
      shake = swing(time, 47, tremble);
    const x = now.x + shake,
      y = BODY_HEIGHT + now.rise + swing(time, BREATH, 0.012);
    lie.position.set(x, y, HIP_Z);
    lie.rotation.x = LYING + (SITTING - LYING) * sit;
    tilt.position.y = BODY_CENTER;
    tilt.rotation.y = now.roll * (1 - unit(sit)) + shake * 1.5;
  }

  private pose(rig: Rig) {
    const { now, time, sit, noise } = this;
    const up = unit(sit),
      calm = 1 - up;
    // 앉으면 다리는 그대로 이불 밑에 남는다: 몸이 선 만큼 허벅지를 앞으로 든다
    const fold = (SITTING - LYING) * sit;
    poseBone(rig, "Hips", 0, 0);
    const spine = swing(time, BREATH, 0.04) - 0.12 * sit;
    poseBone(rig, "Spine01", spine, 0);
    poseBone(rig, "neck", 0, 0);
    const look = now.face * calm + swing(time, 9, 0.45) * up;
    const nod = (swing(time, BREATH, 0.1, 0.6) - 0.1) * calm;
    poseBone(rig, "Head", nod, 0, look);
    const wiggle = swing(time, 1.1, 0.05);
    const legL = now.legL * calm + fold + wiggle * now.outL,
      legR = now.legR * calm + fold + wiggle * now.outR,
      spreadL = now.spreadL * rig.leftDir * calm,
      spreadR = -now.spreadR * rig.leftDir * calm;
    poseBone(rig, "LeftUpLeg", legL, spreadL);
    poseBone(rig, "RightUpLeg", legR, spreadR);
    const kneeL = now.kneeL * calm,
      kneeR = now.kneeR * calm;
    poseBone(rig, "LeftLeg", kneeL, 0);
    poseBone(rig, "RightLeg", kneeR, 0);
    this.tuck(rig);
    // 이불 밑의 발은 발끝을 펴서 이불을 뚫지 않게
    const toesL = 0.95 * (1 - now.outL),
      toesR = 0.95 * (1 - now.outR);
    poseBone(rig, "LeftFoot", toesL, 0);
    poseBone(rig, "RightFoot", toesR, 0);
    // 시끄러우면 두 손이 귀로 간다. 벌떡 앉으면 만세
    const loud = noise * 1.3,
      cover = unit(loud) * calm,
      flap = swing(time, 17, 0.2) * up;
    const blend = (base: number, ears: number, high: number) =>
      (base * (1 - cover) + ears * cover) * (1 - up) + high * up;
    const swingL = blend(now.armL, 0.35, 0.1),
      swingR = blend(now.armR, 0.35, 0.1);
    const dropL = (blend(now.downL, -0.55, -0.95) + flap) * rig.leftDir,
      dropR = (flap - blend(now.downR, -0.55, -0.95)) * rig.leftDir;
    poseBone(rig, "LeftArm", swingL, dropL);
    poseBone(rig, "RightArm", swingR, dropR);
    const elbowL = blend(now.elbowL, 0.5, 0.2),
      elbowR = blend(now.elbowR, 0.5, 0.2);
    const inwardL = -1.25 * cover * rig.leftDir,
      inwardR = -inwardL;
    poseBone(rig, "LeftForeArm", elbowL, inwardL);
    poseBone(rig, "RightForeArm", elbowR, inwardR);
  }

  // 다리가 이불 밖에 나온 정도(0..1). 일어나 앉거나 이불을 뒤집어쓰면 도로 들어간다
  private outOf(leg: "outL" | "outR"): number {
    const { now, sit, hide } = this,
      covered = Math.max(sit, hide);
    return now[leg] * (1 - unit(covered));
  }

  // 이불 밑에 있는 것은 줄여 둔다: 큰 신발과 틀어 올린 머리, 손에 든 것이 이불을 뚫고 나온다
  private tuck(rig: Rig) {
    const { hide } = this,
      { LeftFoot, RightFoot, LeftArm, RightArm, Head } = rig.B;
    const footL = COVERED_FOOT + (1 - COVERED_FOOT) * this.outOf("outL"),
      footR = COVERED_FOOT + (1 - COVERED_FOOT) * this.outOf("outR"),
      arm = 1 - 0.85 * hide,
      head = 1 - 0.25 * hide;
    LeftFoot.scale.setScalar(footL);
    RightFoot.scale.setScalar(footR);
    LeftArm.scale.setScalar(arm);
    RightArm.scale.setScalar(arm);
    Head.scale.setScalar(head);
  }

  // 자는 동안에는 안경 위에 안대가 겹치지 않게 얼굴의 것을 벗어 둔다
  private wearMask(rig: Rig) {
    this.mask?.lift(this.sit);
    if (rig.worn.face) rig.worn.face.visible = this.sit > 0.4;
  }

  private findFace(rig: Rig) {
    const head = rig.B.Head;
    // 머리뼈는 목에 있다 — 몸이 선 쪽으로 올라간 곳이 머리의 가운데다
    const slope = this.lie.rotation.x;
    this.face.setFromMatrixPosition(head.matrixWorld);
    this.face.y += Math.cos(slope) * HEAD_REACH + HEAD_RADIUS;
    this.face.z += Math.sin(slope) * HEAD_REACH;
  }

  // 코 고는 z: 깊이 잘수록 크고 또렷하다
  private snore(sleep: number, isAwake: boolean) {
    this.snores.forEach((snore, i) => {
      const phase = (this.time * 0.32 + i / SNORES) % 1;
      const drift = swing(phase, 7, 0.07, i);
      const power = isAwake ? 0 : sleep * (1 - this.noise * 0.7);
      const x = this.face.x + 0.28 + phase * 0.28 + drift,
        y = this.face.y + 0.1 + phase * 0.75;
      snore.position.set(x, y, this.face.z);
      const size = (0.13 + phase * 0.2) * (0.55 + 0.45 * sleep),
        swell = hill(phase) * 1.8;
      snore.scale.setScalar(size);
      snore.material.opacity = Math.min(1, swell) * power;
    });
  }
}
