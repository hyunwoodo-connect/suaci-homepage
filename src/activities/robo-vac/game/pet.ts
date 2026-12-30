import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";

import { wrapAngle } from "./fit";
import type { Props } from "./props";
import { fitProp } from "./props";

// 짝: 복슬복슬한 양 인형. 먼지 뭉치처럼 생겨서 청소기가 자꾸 신경 쓰인다 — 소파 팔걸이에 앉아 청소기를 눈으로 좇다가,
// 터보가 걸리면 폴짝 뛰어 청소기 등에 올라탄다. 받은 모델은 굳은 장난감이라 통통 튀고 기우뚱거리는 것으로 말한다. 판정은 모른다

/** 뛰는 데 걸리는 시간(초) */
const LEAP_SECONDS = 0.55;
/** 팔걸이에 앉았을 때의 크기(가로)와, 청소기 등에 탔을 때 줄어드는 비율 */
const WIDE = 1.5,
  RIDING = 0.48;
/** 받은 모델의 앞을 +z 로 돌리는 각 */
const FRONT = 0;

/** 짝 */
export class Pet {
  readonly root = new THREE.Group();
  private readonly body: THREE.Group;
  private readonly from = new THREE.Vector3();
  private readonly home = new THREE.Vector3();
  private homeYaw = 0;
  /** perch: 팔걸이 · out: 청소기로 뛰는 중 · ride: 타고 있다 · back: 돌아가는 중 */
  private mode: "perch" | "out" | "ride" | "back" = "perch";
  private leap = 1;
  private perk = 0;
  private yaw = 0;
  /** 청소기 등에 맞춰 몸을 줄인 정도(0..1) */
  private tucked = 0;

  constructor(props: Props) {
    this.body = fitProp(props, "sheep", { wide: WIDE, yaw: FRONT });
    this.root.add(this.body);
  }

  /** 앉아 있을 자리(세계의 자리와 몸이 보는 쪽) */
  sitAt(home: THREE.Vector3, yaw: number) {
    this.home.copy(home);
    this.homeYaw = yaw;
  }

  /** 타고 있거나 타러 가는 중인가 */
  get isRiding(): boolean {
    return this.mode === "out" || this.mode === "ride";
  }

  /** 청소기에 올라타러 뛴다 */
  hopOn() {
    if (this.isRiding) return;
    this.from.copy(this.root.position);
    this.mode = "out";
    this.leap = 0;
  }

  /** 팔걸이로 돌아간다. isSnapped 면 바로 그 자리에 */
  goHome(isSnapped: boolean) {
    if (this.mode === "perch") return;
    this.from.copy(this.root.position);
    this.mode = isSnapped ? "perch" : "back";
    this.leap = isSnapped ? 1 : 0;
  }

  /** 깜짝 놀라 폴짝 뛴다(무언가 재미있는 일이 났다) */
  notice() {
    this.perk = 1;
  }

  /** 한 프레임. bot: 청소기의 등(세계의 자리), botYaw: 청소기가 보는 쪽, sleep: 잠든 정도 */
  update(dt: number, time: number, bot: THREE.Vector3, botYaw: number, sleep: number) {
    this.perk *= 1 - ease(4, dt);
    const stepped = this.leap + dt / LEAP_SECONDS;
    this.leap = Math.min(1, stepped);
    if (this.leap >= 1 && this.mode === "out") this.mode = "ride";
    if (this.leap >= 1 && this.mode === "back") this.mode = "perch";
    const { root } = this,
      isFlying = this.mode === "out" || this.mode === "back",
      goal = this.isRiding ? bot : this.home;
    if (isFlying) root.position.lerpVectors(this.from, goal, this.leap);
    else root.position.copy(goal);
    const swing = this.leap * Math.PI,
      arc = isFlying ? Math.sin(swing) * 2.4 : 0,
      beat = time * 5,
      bounce = Math.sin(beat),
      hop = Math.abs(bounce) * 0.5 * this.perk;
    root.position.y += arc + hop;
    const dx = bot.x - root.position.x,
      dz = bot.z - root.position.z,
      toBot = Math.atan2(dx, dz),
      want = this.mode === "ride" ? botYaw : toBot,
      gap = want - this.yaw,
      turn = wrapAngle(gap);
    this.yaw += turn * ease(7, dt);
    root.rotation.y = this.mode === "perch" ? this.facing(toBot) : this.yaw;
    this.tucked += (Number(this.isRiding) - this.tucked) * ease(6, dt);
    const size = 1 - this.tucked * (1 - RIDING),
      sway = time * (this.mode === "ride" ? 11 : 2.2),
      rock = Math.sin(sway) * (this.mode === "ride" ? 0.12 : 0.05) * (1 - sleep),
      tall = size * (1 - sleep * 0.22);
    root.scale.set(size, tall, size);
    this.body.rotation.z = rock;
  }

  /** 치운다 */
  dispose() {
    this.root.removeFromParent();
  }

  /* ─── 내부 ─────────────────────────── */

  // 팔걸이에서는 몸을 반쯤만 돌려 청소기를 좇는다(등을 보이지 않게)
  private facing(toBot: number): number {
    const gap = toBot - this.homeYaw,
      wrapped = wrapAngle(gap),
      turn = THREE.MathUtils.clamp(wrapped, -0.9, 0.9);
    return this.homeYaw + turn;
  }
}
