import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";
import { swing } from "@/lib/game-kit/maths";

import type { Cat } from "./cat";
import { layOn } from "./layout";
import { FUR, NOSE, PATCH_DARK, PATCH_ORANGE } from "./palette";
import { paint, piece, scrap, weld } from "./solid";

// 고양이의 그림: 삼색 고양이 장난감. 판에 안 오는 동안에는 상자 곁 제자리에 식빵처럼 앉아 구경하고,
// 판 위에서는 걸어가 눕고, 건드리면 털을 세우고 펄쩍 뛴다. 깨면 상자 안으로 들어간다

/** 몸의 길이·굵기(m) — 누우면 방울 두 칸쯤을 덮는다 */
const LONG = 0.2,
  THICK = 0.068;
const UP = new THREE.Vector3(0, 1, 0);
/** 판의 가까운 쪽(보는 사람 쪽)을 향한 각 */
const FACING_US = -Math.PI / 2;
const QUARTER = Math.PI / 2,
  TRUNK_LONG = LONG - THICK;
/** 머리가 붙는 자리·꼬리가 붙는 자리·꼬리 마디 사이(m) */
const NECK = { x: LONG * 0.5, y: THICK * 0.55 },
  RUMP = { x: -LONG * 0.48, y: THICK * 0.2 },
  TAIL_JOINT = 0.062;
/** 이보다 멀면 폴짝 뛰는 높이가 더 늘지 않는다(m) */
const LEAP_FROM = 0.33;

/** 고양이의 그림 */
export class CatView {
  readonly root = new THREE.Group();
  private readonly body: THREE.Mesh;
  private readonly head: THREE.Group;
  private readonly eyes: THREE.Mesh;
  private readonly legs: THREE.Mesh[] = [];
  private readonly tail: THREE.Group[] = [];
  private time = 0;
  private stride = 0;
  /** 누운 정도·털이 선 정도·걷는 정도(0..1) */
  private loaf = 1;
  private poof = 0;
  private gait = 0;
  private heading = -1.25;
  private readonly goal = new THREE.Vector3();
  private readonly ground = new THREE.Vector3();
  private isPlaced = false;
  private leap = 0;
  private readonly walked = new THREE.Vector3();
  private readonly facing = new THREE.Quaternion();
  private readonly yaw = new THREE.Quaternion();

  constructor() {
    this.body = buildBody();
    this.head = new THREE.Group();
    const skull = buildHead();
    const pupil = new THREE.SphereGeometry(0.0085, 8, 6),
      twin = pupil.clone();
    const pupils = [
      piece(twin, PATCH_DARK, [0.047, 0.012, 0.024]),
      piece(pupil, PATCH_DARK, [0.047, 0.012, -0.024]),
    ];
    this.eyes = weld(pupils, 0.2);
    this.eyes.castShadow = false;
    this.head.add(skull, this.eyes);
    this.head.scale.setScalar(1.3);
    this.head.position.set(NECK.x, NECK.y, 0);
    const leg = new THREE.CapsuleGeometry(0.017, 0.045, 3, 8);
    const fur = new THREE.MeshStandardMaterial({ color: FUR, roughness: 0.55 });
    const corners: readonly (readonly [number, number])[] = [
      [0.07, 0.04],
      [0.07, -0.04],
      [-0.07, 0.04],
      [-0.07, -0.04],
    ];
    for (const [x, z] of corners) {
      const paw = new THREE.Mesh(leg, fur);
      paw.position.set(x, 0, z);
      paw.castShadow = true;
      this.legs.push(paw);
    }
    // 꼬리는 세 마디가 줄줄이 이어진다
    const bone = new THREE.CapsuleGeometry(0.014, 0.05, 3, 8);
    bone.translate(0, 0.032, 0);
    const tip = new THREE.MeshStandardMaterial({ color: PATCH_ORANGE, roughness: 0.55 });
    let parent: THREE.Object3D = this.root;
    for (let i = 0; i < 3; i += 1) {
      const joint = new THREE.Group();
      const mesh = new THREE.Mesh(bone, tip);
      mesh.castShadow = true;
      joint.add(mesh);
      if (i === 0) joint.position.set(RUMP.x, RUMP.y, 0);
      else joint.position.set(0, TAIL_JOINT, 0);
      parent.add(joint);
      parent = joint;
      this.tail.push(joint);
    }
    this.root.add(this.body, this.head, ...this.legs);
    this.root.scale.setScalar(1.25);
    this.pose();
  }

  /** 지금 자리(방 안, m) */
  get place(): THREE.Vector3 {
    return this.root.position;
  }

  /** cat: 판 위의 고양이(없으면 상자로 돌아가 앉는다). mat: 판이 놓인 자리, box: 상자의 입구 */
  update(cat: Cat | null, mat: THREE.Object3D, box: THREE.Vector3, dt: number) {
    this.time += dt;
    const { root, goal, facing } = this;
    if (cat) {
      layOn(goal, cat, 0);
      mat.localToWorld(goal);
      const du = cat.to.u - cat.u,
        dv = cat.to.v - cat.v;
      if (Math.hypot(du, dv) > 0.05) this.heading = Math.atan2(-dv, du);
      // 누우면 얼굴이 보이게 이쪽을 보고 눕는다
      else if (cat.mode !== "walk") this.heading = FACING_US;
      mat.getWorldQuaternion(facing);
    } else {
      goal.copy(box);
      this.heading = -1.25;
      facing.identity();
    }
    this.yaw.setFromAxisAngle(UP, this.heading);
    facing.multiply(this.yaw);
    // 상자와 판 사이처럼 먼 길은 폴짝 뛰어 건넌다: 바닥의 자리(ground)가 따라가고, 남은 길만큼 몸이 뜬다
    const { ground } = this;
    if (!this.isPlaced) ground.copy(goal);
    this.isPlaced = true;
    const before = this.walked.copy(ground);
    const pace = ease(9, dt);
    ground.lerp(goal, pace);
    const far = ground.distanceTo(goal),
      arc = far < LEAP_FROM ? far * 0.6 : LEAP_FROM * 0.6;
    this.leap += (arc - this.leap) * ease(16, dt);
    root.position.copy(ground);
    root.position.y += this.leap;
    const swivel = ease(10, dt);
    root.quaternion.slerp(facing, swivel);
    const moved = before.distanceTo(ground);
    const isWalking = cat !== null && cat.mode === "walk";
    if (isWalking) this.stride += moved * 62;
    const wantsLoaf = cat === null || cat.mode === "nap" ? 1 : 0,
      wantsPoof = cat !== null && cat.mode === "poof" ? 1 : 0;
    this.loaf += (wantsLoaf - this.loaf) * ease(9, dt);
    this.poof += (wantsPoof - this.poof) * ease(18, dt);
    this.gait += (Number(isWalking) - this.gait) * ease(10, dt);
    this.pose();
  }

  dispose() {
    scrap(this.root);
  }

  /* ─── 내부 ─────────────────────────── */

  private pose() {
    const { loaf, poof, gait, time } = this;
    const breath = swing(time, 2.2) * 0.015 * loaf;
    // 털이 서면 펄쩍 뛰어 몸이 부푼다
    const step = Math.sin(this.stride),
      jump = poof * 0.07 + Math.abs(step) * 0.006 * gait,
      stand = (1 - loaf) * 0.045,
      fluff = 1 + poof * 0.32;
    this.body.position.y = THICK * 0.62 + stand + jump;
    const tall = (1 - loaf * 0.14 + breath) * fluff,
      wide = (1 + loaf * 0.1) * fluff;
    this.body.scale.set(fluff, tall, wide);
    this.body.rotation.z = poof * 0.25;
    const shiver = swing(time, 64) * 0.01 * poof,
      headX = LONG * 0.47 + shiver,
      headY = THICK * 0.95 + stand + jump - loaf * 0.022;
    this.head.position.set(headX, headY, 0);
    this.head.rotation.z = -loaf * 0.28 + poof * 0.3;
    this.head.rotation.y = swing(time, 0.7) * 0.12 * (1 - gait) * (1 - loaf);
    // 자는 눈은 실눈, 놀란 눈은 왕방울
    const lid = 1 - loaf * 0.86 + poof * 0.9,
      stare = 1 + poof * 0.5;
    this.eyes.scale.set(1, lid, stare);
    this.legs.forEach((leg, i) => {
      const isFront = i < 2,
        phase = this.stride + (i === 0 || i === 3 ? 0 : Math.PI),
        stride = Math.sin(phase) * 0.6 * gait,
        raised = Math.cos(phase),
        lift = raised > 0 ? raised : 0;
      leg.visible = loaf < 0.8;
      leg.position.y = 0.035 + jump * 0.7 + lift * 0.012 * gait;
      leg.rotation.z = stride + poof * (isFront ? -0.5 : 0.5);
      leg.scale.y = 1 - loaf * 0.6;
    });
    const wag = swing(time, 2.6) * 0.3 * (1 - poof),
      curl = loaf * 0.95 - poof * 0.35;
    const [base, mid, tip] = this.tail;
    base.position.y = THICK * 0.5 + stand + jump;
    const upright = 1 - loaf,
      baseSide = wag * loaf,
      baseUp = 0.55 + loaf * 0.85 - poof * 0.5,
      midSide = wag * 0.6 + curl * 0.9,
      tipSide = wag + curl * 0.9,
      midUp = -0.3 * upright,
      tipUp = -0.35 * upright;
    base.rotation.set(baseSide, 0, baseUp);
    mid.rotation.set(midSide, 0, midUp);
    tip.rotation.set(tipSide, 0, tipUp);
    const bush = 1 + poof * 0.45;
    for (const joint of this.tail) joint.scale.set(bush, 1, bush);
  }
}

// 몸통: 흰 털에 주황·검정 얼룩
function buildBody(): THREE.Mesh {
  const trunk = new THREE.CapsuleGeometry(THICK, TRUNK_LONG, 6, 16);
  trunk.rotateZ(QUARTER);
  const orange = new THREE.SphereGeometry(0.05, 12, 8),
    dark = new THREE.SphereGeometry(0.042, 12, 8),
    chest = new THREE.SphereGeometry(0.03, 10, 8);
  orange.scale(1.2, 0.72, 1);
  dark.scale(1, 0.7, 1.1);
  const parts = [
    paint(trunk, FUR),
    piece(orange, PATCH_ORANGE, [-0.045, 0.035, 0.026]),
    piece(dark, PATCH_DARK, [0.035, 0.036, -0.03]),
    piece(chest, PATCH_ORANGE, [-0.085, 0.02, -0.035]),
  ];
  return weld(parts, 0.55);
}

// 머리: 둥근 얼굴에 세모 귀 둘, 분홍 코, 한쪽 귀와 눈가의 얼룩
function buildHead(): THREE.Mesh {
  const skull = new THREE.SphereGeometry(0.058, 18, 14);
  skull.scale(0.92, 0.86, 1.08);
  const ear = new THREE.ConeGeometry(0.03, 0.056, 4),
    nose = new THREE.SphereGeometry(0.008, 8, 6),
    muzzle = new THREE.SphereGeometry(0.022, 10, 8),
    mask = new THREE.SphereGeometry(0.03, 10, 8);
  muzzle.scale(0.7, 0.6, 1.3);
  mask.scale(0.6, 0.9, 0.9);
  const otherEar = ear.clone();
  const parts = [
    paint(skull, FUR),
    piece(otherEar, PATCH_ORANGE, [-0.006, 0.06, 0.036], [0.35, 0.6, 0]),
    piece(ear, PATCH_DARK, [-0.006, 0.06, -0.036], [-0.35, -0.6, 0]),
    piece(muzzle, FUR, [0.046, -0.012, 0]),
    piece(nose, NOSE, [0.058, -0.004, 0]),
    piece(mask, PATCH_DARK, [0.03, 0.022, -0.03]),
  ];
  return weld(parts, 0.55);
}
