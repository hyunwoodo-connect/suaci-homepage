import * as THREE from "three";

import { danceFrame, stepOf } from "@/lib/avatar/dance";
import { poseBone } from "@/lib/avatar/rig-pose";
import type { Actor } from "@/lib/game-kit/actor";
import { BODY_CENTER } from "@/lib/game-kit/actor";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import { FACING, follow } from "./world";

// 카트에 선 사람. 팔은 몸 옆에 내리고 있다가 일이 생길 때만 쓴다:
// 꺾으면 온몸이 가던 쪽으로 기울고 고개가 갈 쪽을 본다 · 딱 붙어 꺾으면 두 팔을 뒤로 흘리며 웅크린다 ·
// 담으면 통 튀며 한 팔을 든다 · 젖은 바닥에서는 두 팔을 번갈아 젓는다 · 박으면 앞으로 크게 접혔다가 튕겨 오른다

/** 카메라 쪽에서 좌우로 도는 폭 */
const TWIST = 0.45;
/** 몸이 기우는 한도(라디안, 15도 남짓) */
const MOST = 0.27;
/** 몸짓마다의 길이(초) */
const HOP = 0.5,
  FOLD = 0.3,
  REBOUND = 0.5,
  POP = 0.34,
  LOOK = 0.42,
  DASH = 0.6,
  SLIP = 0.85;
/** 팔의 높이: 몸 옆에 내림 · 어깨 높이 */
const DOWN = 0.4,
  LEVEL = -0.72;

/** 한 순간의 몸을 정하는 값 */
export interface HeroFrame {
  dt: number;
  time: number;
  /** 발이 놓이는 자리(세계) */
  feet: THREE.Vector3;
  /** 카트가 가는 쪽: 0 = ↗, 1 = ↖ */
  way: number;
  isRiding: boolean;
  /** 0~1: 고개를 젖혀 달을 보는 정도 */
  gaze?: number;
  /** 카메라가 눈높이에 있다(고개를 들지 않는다) */
  isLevel?: boolean;
}

/** 내 아바타의 몸짓 */
export class Hero {
  /** 쏠린 정도(세계 x·z) 와 그 빠르기 */
  private readonly lean = new THREE.Vector2();
  private readonly push = new THREE.Vector2();
  private way = 0;
  private hop = 9;
  private jolt = 9;
  private pop = 9;
  private look = 9;
  private lookWay = 0;
  private dash = 9;
  private slip = 9;
  private hand = 1;
  private spin = 0;
  private readonly axis = new THREE.Vector3();
  private readonly tilt = new THREE.Quaternion();

  constructor(private readonly actor: Actor) {}

  reset() {
    this.lean.set(0, 0);
    this.push.set(0, 0);
    this.way = 0;
    this.hop = 9;
    this.jolt = 9;
    this.pop = 9;
    this.look = 9;
    this.dash = 9;
    this.slip = 9;
    this.spin = 0;
    this.actor.root.scale.setScalar(1);
  }

  /** (x, z) 쪽으로 몸이 쏠린다 */
  sway(x: number, z: number) {
    this.push.x += x;
    this.push.y += z;
  }

  /** 꺾었다: 몸은 가던 쪽으로 쏠리고 고개는 갈 쪽을 본다. way: 갈 쪽(화면에서 오른쪽 = 1, 왼쪽 = -1) */
  turn(way: number, isWet: boolean) {
    const force = isWet ? 7.5 : 6.2,
      push = -way * force;
    this.sway(push, push);
    this.look = 0;
    this.lookWay = way;
    if (isWet) this.slip = 0;
  }

  /** 딱 붙어 꺾어 빨라졌다 */
  rush() {
    this.dash = 0;
  }

  /** 폴짝. isSpun: 한 바퀴 돈다 */
  cheer(isSpun: boolean) {
    this.hop = 0;
    if (isSpun && !REDUCED_MOTION) this.spin = Math.PI * 2;
  }

  /** 간식이 담겼다: 통 튀며 한 팔을 든다 */
  bounce() {
    this.pop = 0;
    this.hand = -this.hand;
  }

  /** 박았다: 앞으로 접혔다가 크게 한 번 튕긴다 */
  stagger() {
    this.jolt = 0;
    this.hop = 9;
    this.dash = 9;
    this.slip = 9;
    this.spin = 0;
  }

  update(frame: HeroFrame) {
    const { root, rig } = this.actor,
      { dt, time, feet } = frame,
      gaze = frame.gaze ?? 0;
    this.settle(dt);
    this.hop += dt;
    this.jolt += dt;
    this.pop += dt;
    this.look += dt;
    this.dash += dt;
    this.slip += dt;
    const spun = this.spin - dt * 13;
    this.spin = Math.max(0, spun);
    this.way += (frame.way - this.way) * follow(9, dt);
    const side = 1 - this.way * 2,
      yaw = FACING + side * TWIST + this.spin + gaze * 1.35;
    root.position.copy(feet);
    root.quaternion.identity();
    root.rotation.set(0, yaw, 0);
    if (!rig) return;
    const step = stepOf("stand", time),
      { x, y } = this.lean,
      // 화면에서 옆으로 쏠린 만큼(오른쪽 +)
      tipping = (x + y) * Math.SQRT1_2,
      across = THREE.MathUtils.clamp(tipping, -0.7, 0.7),
      popping = swell(this.pop, POP),
      hopping = swell(this.hop, HOP),
      looking = swell(this.look, LOOK),
      dashing = swell(this.dash, DASH),
      slipping = swell(this.slip, SLIP),
      hit = swell(this.jolt, FOLD),
      after = this.jolt - FOLD * 0.9,
      rebound = swell(after, REBOUND),
      ridePhase = time * 8,
      bob = frame.isRiding ? Math.sin(ridePhase) : 0,
      paddlePhase = this.slip * 17,
      paddle = Math.sin(paddlePhase) * slipping;
    step.crouch =
      0.12 +
      bob * 0.05 +
      Math.abs(across) * 0.3 +
      dashing * 0.32 +
      slipping * 0.22 +
      hit * 0.5 -
      rebound * 0.1;
    step.hipSide = across * 0.3 + paddle * 0.12;
    step.chestSide = across * 0.5 - paddle * 0.22;
    step.headSide = -across * 0.3 + paddle * 0.15;
    step.chestTurn = side * 0.1 + this.hand * popping * 0.25;
    // 위에서 내려다보는 카메라에 얼굴이 보이게 고개를 든다
    const raised = frame.isLevel ? 0 : -0.66;
    step.nod = raised + hit * 0.75 - rebound * 0.3 + popping * 0.12 - gaze * 0.62;
    const swing = bob * 0.12,
      // 쏠리는 반대쪽 팔 하나만 균형을 잡느라 올라간다
      leftUp = Math.max(0, across) * 1.25 + slipping * (0.55 + paddle * 0.45) + hopping * 0.75,
      rightUp = Math.max(0, -across) * 1.25 + slipping * (0.55 - paddle * 0.45) + hopping * 0.75,
      leftPick = this.hand > 0 ? popping * 0.95 : 0,
      rightPick = this.hand < 0 ? popping * 0.95 : 0,
      both = rebound * 0.9,
      leftLow = DOWN - leftUp - leftPick - both,
      rightLow = DOWN - rightUp - rightPick - both,
      back = dashing * -0.75 + hit * 0.7;
    step.left = { sw: swing + back, low: Math.max(LEVEL, leftLow), bend: 0.25 };
    step.right = { sw: back - swing, low: Math.max(LEVEL, rightLow), bend: 0.25 };
    const lift = hopping * 0.34 + popping * 0.12 + rebound * 0.5;
    danceFrame(rig, step, -BODY_CENTER, lift);
    // 고개만 갈 쪽으로 홱 돌린다
    const glance = looking * this.lookWay * 0.7,
      tuck = step.headSide * rig.faceDir;
    poseBone(rig, "Head", -step.nod, tuck, glance);
    if (rig.worn.hand) rig.worn.hand.visible = false;
    // 발을 축으로 온몸이 기운다. 자세를 다 잡은 뒤에 얹는다(발 높이를 곧게 선 몸에서 잰다)
    const tipped = this.lean.length() * 0.7,
      much = Math.min(MOST, tipped);
    if (much < 0.001) return;
    this.axis.set(y, 0, -x).normalize();
    this.tilt.setFromAxisAngle(this.axis, much);
    root.quaternion.premultiply(this.tilt);
  }

  /* ─── 내부 ─────────────────────────── */

  // 쏠림은 0.3초쯤에 되돌아온다
  private settle(dt: number) {
    const parts = 4,
      small = dt / parts;
    for (let i = 0; i < parts; i += 1)
      for (const key of ["x", "y"] as const) {
        const pull = -105 * this.lean[key] - 10 * this.push[key];
        this.push[key] += pull * small;
        this.lean[key] += this.push[key] * small;
      }
  }
}

/* ─── 내부 ─────────────────────────── */

// 0 에서 부풀었다 0 으로 돌아오는 몫. 끝났거나 아직이면 0
function swell(since: number, long: number): number {
  if (since <= 0 || since >= long) return 0;
  const phase = (since / long) * Math.PI;
  return Math.sin(phase);
}
