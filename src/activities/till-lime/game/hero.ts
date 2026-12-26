import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";
import type { Rig, SkinPoint } from "@/lib/avatar/rig-body";
import { followHand, handSkinPoints, palmCenter } from "@/lib/avatar/rig-hand";
import { poseBone } from "@/lib/avatar/rig-pose";
import type { Actor } from "@/lib/game-kit/actor";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import { radiusOf } from "./fruits";
import type { FruitView } from "./fruitView";
import { IRON, ROPE, WOOD } from "./palette";
import { DROP_GAP } from "./round";
import { RAIL_Y } from "./shop";
import { disposeTimber, joinPlanks, timberMaterial } from "./timber";

// 그네에 앉은 내 아바타: 손가락을 따라 줄을 타고 옮겨 다니며 두 손의 과일을 놓는다. 다음 과일은 머리 위에 얹고 있다가,
// 손이 비면 굴려 내려 받는다

/** 몸짓: 겨누기 · 만세 · 넘칠까 봐 발을 들기 · 밑판이 열려 놀라기 */
export type HeroAct = "aim" | "cheer" | "panic" | "startled";

/** 이번 프레임 */
export interface HeroFrame {
  dt: number;
  act: HeroAct;
  /** 있어야 할 가로 자리(m) */
  x: number;
  held: number;
  next: number;
  /** 다음 과일을 놓을 수 있기까지(초) — 손이 비어 있는 동안 */
  gap: number;
  /** 방금 놓은 과일이 빗맞았는지 가리는 중인가 — 그동안은 다음 과일이 손으로 내려오지 않는다 */
  isJudged: boolean;
}

/** 그네 널의 높이와 앞뒤 자리(m) — 과일은 z = 0 에서 떨어지므로 사람은 그 뒤에 앉는다 */
const SEAT_Y = 3.16,
  SEAT_Z = -0.5;
/** 널에서 무릎 위 과일까지(m) */
const LAP_RISE = 0.2;
/** 앉은 몸의 크기 */
const BODY_SCALE = 1.17;
/** 머리 위에 얹은 과일은 조금 작게 보인다 */
const PERCH_SCALE = 0.82;
/** 놓은 뒤 머리 위의 과일이 굴러 내려 손에 들어오기까지(초) */
const HANDOVER_FROM = 0.16,
  HANDOVER_TO = 0.5;
/** 늦게 시작한 넘겨받기가 다 내려오는 데 걸리는 시간(초) */
const HANDOVER_CATCH_UP = 0.22;

/** 그네와 사람 */
export class Hero {
  private readonly swing = new THREE.Group();
  /** 줄을 타는 도르래까지 함께 */
  readonly root = new THREE.Group();
  private readonly timber = timberMaterial();
  private readonly ropeMaterial = new THREE.MeshStandardMaterial({ color: ROPE, roughness: 0.9 });
  private readonly ironMaterial = new THREE.MeshStandardMaterial({ color: IRON, roughness: 0.4 });
  private readonly solids: THREE.Mesh<THREE.BufferGeometry, THREE.Material>[] = [];
  private readonly palms: readonly [SkinPoint[], SkinPoint[]];
  private readonly head = new THREE.Vector3();
  private readonly hands = new THREE.Vector3();
  private readonly palm = new THREE.Vector3();
  private readonly spot = new THREE.Vector3();
  /** 머리뼈에서 머리 꼭대기까지(m) */
  private crownRise = 0.6;
  private x = 0;
  private sway = 0;
  /** 머리 위 과일이 손으로 내려온 정도(0..1) */
  private handed = 1;
  private swaySpeed = 0;
  private time = 0;
  private cheer = 0;
  private panic = 0;
  private startled = 0;
  private open = 0;
  private look = 0;

  constructor(
    private readonly actor: Actor,
    private readonly fruits: FruitView,
  ) {
    const { rig } = actor;
    this.palms = rig
      ? [handSkinPoints(rig, rig.leftDir), handSkinPoints(rig, -rig.leftDir)]
      : [[], []];
    this.buildSwing();
    actor.root.scale.setScalar(BODY_SCALE);
    this.swing.add(actor.root);
    this.swing.position.y = SEAT_Y;
    this.root.add(this.swing);
    if (rig) {
      this.emptyHands(rig);
      this.pose(rig);
      this.measureCrown(rig);
    }
  }

  /** 한 프레임 — 손과 머리 위의 과일도 같이 그린다(FruitView 의 begin 과 end 사이에 부른다) */
  update(frame: HeroFrame) {
    const { dt, act, x } = frame;
    this.time += dt;
    const was = this.x;
    this.x += (x - this.x) * ease(34, dt);
    // 줄에 매달린 몸이 끌려가며 기운다
    const speed = dt > 0 ? (this.x - was) / dt : 0,
      pull = THREE.MathUtils.clamp(speed, -7, 7) * (REDUCED_MOTION ? 0.01 : 0.045);
    this.swaySpeed += (-70 * (this.sway - pull) - 7 * this.swaySpeed) * dt;
    this.sway += this.swaySpeed * dt;
    this.cheer += (Number(act === "cheer") - this.cheer) * ease(12, dt);
    this.panic += (Number(act === "panic") - this.panic) * ease(12, dt);
    this.startled += (Number(act === "startled") - this.startled) * ease(18, dt);
    const isEmpty = frame.gap > DROP_GAP - HANDOVER_FROM;
    this.open += (Number(isEmpty) - this.open) * ease(24, dt);
    this.look += (-this.x * 0.22 - this.look) * ease(6, dt);

    const long = RAIL_Y - SEAT_Y;
    this.root.position.set(this.x, 0, SEAT_Z);
    // 손이 겨눈 자리에 남도록 널을 축으로 돌고 도르래가 뒤처진다
    this.swing.rotation.z = this.sway;
    this.pulley.position.x = -Math.sin(this.sway) * long;
    for (const wheel of this.wheels) wheel.rotation.z = -this.x * 9;

    const { rig } = this.actor;
    if (!rig) return;
    this.emptyHands(rig);
    this.pose(rig);
    this.carry(rig, frame);
  }

  /** 지금 손에 든 과일의 가운데(세계의 자리) */
  get grip(): THREE.Vector3 {
    return this.hands;
  }

  dispose() {
    for (const solid of this.solids) solid.geometry.dispose();
    this.ropeMaterial.dispose();
    this.ironMaterial.dispose();
    disposeTimber(this.timber);
    this.actor.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  private readonly pulley = new THREE.Group();
  private readonly wheels: THREE.Mesh[] = [];

  private buildSwing() {
    const board = joinPlanks(
      [{ size: [0.92, 0.07, 0.36], at: [0, 0, 0], color: WOOD }],
      this.timber,
    );
    const long = RAIL_Y - SEAT_Y;
    const rope = new THREE.CylinderGeometry(0.019, 0.019, long, 6);
    const middle = long / 2;
    for (const x of [-0.41, 0.41]) {
      const line = new THREE.Mesh(rope, this.ropeMaterial);
      line.position.set(x, middle, 0);
      line.castShadow = true;
      this.swing.add(line);
      this.solids.push(line);
      const tire = new THREE.TorusGeometry(0.075, 0.032, 8, 18),
        wheel = new THREE.Mesh(tire, this.ironMaterial);
      wheel.position.x = x;
      this.pulley.add(wheel);
      this.wheels.push(wheel);
      this.solids.push(wheel);
    }
    this.pulley.position.y = RAIL_Y + 0.05;
    this.swing.add(board);
    this.root.add(this.pulley);
    this.solids.push(board);
  }

  // 두 손은 과일의 것이다 — 들고 있던 것과 보드는 내려놓는다(늦게 끼워질 수 있어 프레임마다)
  private emptyHands(rig: Rig) {
    this.actor.hideBoard();
    const { hand } = rig.worn;
    if (hand) hand.visible = false;
  }

  // 머리 모양까지 얹은 머리 꼭대기 — 다음 과일이 거기 앉는다
  private measureCrown(rig: Rig) {
    this.root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(rig.hold, true);
    rig.B.Head.getWorldPosition(this.head);
    const rise = box.max.y - this.head.y;
    this.crownRise = THREE.MathUtils.clamp(rise, 0.3, 1.1);
  }

  private pose(rig: Rig) {
    const { cheer, panic, startled, time } = this;
    const kickPhase = time * (2.1 + cheer * 9),
      kick = Math.sin(kickPhase),
      breathPhase = time * 2,
      breath = Math.sin(breathPhase);
    const hopPhase = time * 11,
      hopWave = Math.sin(hopPhase),
      hop = Math.abs(hopWave) * 0.07 * cheer;
    const shiverPhase = time * 50,
      shiver = Math.sin(shiverPhase) * 0.012 * (panic + startled);
    const { tilt } = this.actor;
    // 앉으면 엉덩이가 널에 닿는다
    const seated = 0.27 + hop;
    tilt.position.set(shiver, seated, -0.02);
    const lean = -0.12 + 0.2 * cheer + 0.12 * startled;
    poseBone(rig, "Hips", lean, 0);
    const chest = 0.03 * breath - 0.06;
    poseBone(rig, "Spine01", chest, 0);
    poseBone(rig, "neck", 0, 0);
    // 평소에는 상자를 내려다보고, 신나면 고개를 든다
    const nod = -0.16 + 0.34 * cheer - 0.16 * startled + 0.03 * breath,
      turn = this.look * (1 - cheer);
    poseBone(rig, "Head", nod, 0, turn);
    const shocked = startled * 0.8,
      lifted = Math.max(panic, shocked);
    const thigh = 1.32 + 0.42 * lifted,
      knee = -1.15 + 0.5 * lifted;
    const leftThigh = thigh + kick * 0.09,
      rightThigh = thigh - kick * 0.09,
      spread = 0.1 * rig.leftDir;
    poseBone(rig, "LeftUpLeg", leftThigh, spread);
    poseBone(rig, "RightUpLeg", rightThigh, -spread);
    const leftKnee = knee + kick * 0.34,
      rightKnee = knee - kick * 0.34;
    poseBone(rig, "LeftLeg", leftKnee, 0);
    poseBone(rig, "RightLeg", rightKnee, 0);
    poseBone(rig, "LeftFoot", 0.15, 0);
    poseBone(rig, "RightFoot", 0.15, 0);
    this.poseArms(rig);
    followHand(rig);
  }

  // 두 손을 앞으로 모아 과일을 받쳐 들고, 놓을 때 벌리고, 신나거나 놀라면 번쩍 든다
  private poseArms(rig: Rig) {
    const { cheer, startled, open, time } = this;
    const up = Math.max(cheer, startled);
    const wavePhase = time * 15,
      wave = Math.sin(wavePhase) * 0.18 * cheer;
    const down = 1.18 - 0.3 * open,
      side = down * (1 - up) - 1.75 * up;
    const forward = 1.02 * (1 - up);
    const leftSide = (side + wave) * rig.leftDir,
      rightSide = -(side - wave) * rig.leftDir;
    poseBone(rig, "LeftArm", forward, leftSide);
    poseBone(rig, "RightArm", forward, rightSide);
    const elbow = 0.42 * (1 - up);
    poseBone(rig, "LeftForeArm", elbow, 0);
    poseBone(rig, "RightForeArm", elbow, 0);
  }

  private carry(rig: Rig, { dt, held, next, gap, isJudged }: HeroFrame) {
    this.root.updateMatrixWorld(true);
    this.hands.set(0, 0, 0);
    for (const points of this.palms) {
      if (points.length === 0) continue;
      palmCenter(rig, points, this.palm).applyMatrix4(rig.av.matrixWorld);
      this.hands.addScaledVector(this.palm, 0.5);
    }
    rig.B.Head.getWorldPosition(this.head);
    const sinceDrop = DROP_GAP - gap,
      r = radiusOf(held);
    // 겨누는 동안에는 떨어질 줄(z = 0) 위에 정확히 있다
    const lift = r * 0.2 - 0.12;
    this.hands.y += lift;
    this.hands.x = this.x;
    this.hands.z = 0.02;
    // 두 손을 번쩍 들면 과일은 무릎 위에 둔다 — 손을 따라가면 얼굴을 가린다
    const raised = Math.max(this.cheer, this.startled);
    this.hands.y += (SEAT_Y + LAP_RISE - this.hands.y) * raised;
    const moving = (sinceDrop - HANDOVER_FROM) / (HANDOVER_TO - HANDOVER_FROM),
      due = gap > DROP_GAP || isJudged ? 0 : THREE.MathUtils.clamp(moving, 0, 1),
      // 붙들려 있다가 풀리면 건너뛰지 않고 빠르게 따라잡는다
      caught = this.handed + dt / HANDOVER_CATCH_UP,
      handover = Math.min(due, caught);
    this.handed = handover;
    this.placePerch(held);
    if (handover >= 1 || gap === 0) {
      this.show(held, this.hands, r, 1, 0);
    } else {
      // 머리에서 앞으로 굴러 손으로 — 가운데에서 살짝 뜬다
      const t = handover * handover * (3 - 2 * handover);
      this.spot.lerp(this.hands, t);
      const half = t * Math.PI,
        arc = Math.sin(half),
        turn = half * 2;
      this.spot.y += arc * 0.12;
      this.spot.z += arc * 0.3;
      const size = r * (PERCH_SCALE + (1 - PERCH_SCALE) * t);
      this.show(held, this.spot, size, 1, turn);
    }
    const popping = (sinceDrop - HANDOVER_TO) / 0.2,
      pop = gap === 0 ? 1 : THREE.MathUtils.clamp(popping, 0, 1);
    if (pop <= 0) return;
    this.placePerch(next);
    const halfPop = pop * Math.PI,
      tip = this.sway * 1.6,
      bounce = 1 + Math.sin(halfPop) * 0.25,
      size = radiusOf(next) * PERCH_SCALE * pop * bounce;
    this.show(next, this.spot, size, 2, tip);
  }

  // 머리 위 자리를 spot 에: 그네가 흔들리면 과일도 기우뚱한다
  private placePerch(tier: number) {
    const r = radiusOf(tier) * PERCH_SCALE;
    this.spot.copy(this.head);
    const up = this.crownRise + r * 0.86;
    this.spot.x -= Math.sin(this.sway) * up;
    this.spot.y += up;
    this.spot.z += 0.02;
  }

  private show(tier: number, at: THREE.Vector3, r: number, id: number, angle: number) {
    const { x, y, z } = at;
    this.fruits.put({ tier, x, y, z, r, id, angle });
  }
}
