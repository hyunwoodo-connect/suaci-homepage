import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";

import * as C from "./palette";
import type { Lump } from "./solid";
import { Solid, toyMaterial } from "./solid";

// 짝: 주황 고양이. 소파 팔걸이에 앉아 청소기를 눈으로 좇다가, 터보가 걸리면 폴짝 뛰어 청소기 등에 올라탄다. 판정은 모른다

/** 고양이가 뛰는 데 걸리는 시간(초) */
const LEAP_SECONDS = 0.55;

/** 고양이 */
export class Cat {
  readonly root = new THREE.Group();
  private readonly body: Lump;
  private readonly head: Lump;
  private readonly tail: Lump;
  private readonly material = toyMaterial(0.6);
  private readonly from = new THREE.Vector3();
  private readonly home = new THREE.Vector3();
  private homeYaw = 0;
  /** perch: 팔걸이 · out: 청소기로 뛰는 중 · ride: 타고 있다 · back: 돌아가는 중 */
  private mode: "perch" | "out" | "ride" | "back" = "perch";
  private leap = 0;
  private perk = 0;
  /** 청소기 등에 맞춰 몸을 줄인 정도(0..1) */
  private tucked = 0;

  constructor() {
    const body = new Solid();
    body.ball(0.3, C.CAT, { at: [0, 0.26, -0.04], size: [0.95, 0.9, 1.1] });
    body.ball(0.18, C.CAT_BELLY, { at: [0, 0.22, 0.16], size: [0.9, 1, 0.7] });
    body.ball(0.09, C.CAT_BELLY, { at: [-0.12, 0.06, 0.24], size: [1, 0.7, 1.2] });
    body.ball(0.09, C.CAT_BELLY, { at: [0.12, 0.06, 0.24], size: [1, 0.7, 1.2] });
    this.body = body.mesh(this.material);
    const head = new Solid();
    head.ball(0.24, C.CAT, { size: [1.1, 0.95, 1] });
    head.cone(0.1, 0.18, C.CAT, { at: [-0.15, 0.22, 0], turn: [0, 0, 0.3] });
    head.cone(0.1, 0.18, C.CAT, { at: [0.15, 0.22, 0], turn: [0, 0, -0.3] });
    head.cone(0.05, 0.1, C.CAT_EAR, { at: [-0.15, 0.21, 0.03], turn: [0, 0, 0.3] });
    head.cone(0.05, 0.1, C.CAT_EAR, { at: [0.15, 0.21, 0.03], turn: [0, 0, -0.3] });
    head.ball(0.1, C.CAT_BELLY, { at: [0, -0.07, 0.19], size: [1.2, 0.7, 0.6] });
    head.ball(0.045, C.EYE, { at: [-0.1, 0.03, 0.22] });
    head.ball(0.045, C.EYE, { at: [0.1, 0.03, 0.22] });
    head.ball(0.025, C.CAT_EAR, { at: [0, -0.04, 0.26] });
    this.head = head.mesh(this.material);
    this.head.position.set(0, 0.6, 0.1);
    const tail = new Solid();
    tail.tube(0.05, 0.06, 0.4, C.CAT, { at: [0, 0.2, 0] });
    tail.ball(0.07, C.CAT_BELLY, { at: [0, 0.42, 0] });
    this.tail = tail.mesh(this.material);
    this.tail.position.set(0, 0.16, -0.32);
    this.root.add(this.body, this.head, this.tail);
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
    this.leap = 0;
  }

  /** 귀가 쫑긋 선다(무언가 재미있는 일이 났다) */
  notice() {
    this.perk = 1;
  }

  /** 한 프레임. bot: 청소기의 등(세계의 자리), botYaw: 청소기가 보는 쪽, sleep: 잠든 정도 */
  update(dt: number, time: number, bot: THREE.Vector3, botYaw: number, sleep: number) {
    this.perk *= 1 - ease(3, dt);
    this.leap = Math.min(1, this.leap + dt / LEAP_SECONDS);
    if (this.leap >= 1 && this.mode === "out") this.mode = "ride";
    if (this.leap >= 1 && this.mode === "back") this.mode = "perch";
    const { root } = this,
      isFlying = this.mode === "out" || this.mode === "back",
      goal = this.isRiding ? bot : this.home;
    if (isFlying) {
      const arc = Math.sin(this.leap * Math.PI) * 2.2;
      root.position.lerpVectors(this.from, goal, this.leap);
      root.position.y += arc;
    } else root.position.copy(goal);
    const toBot = Math.atan2(bot.x - root.position.x, bot.z - root.position.z),
      yaw = this.mode === "ride" ? botYaw : this.homeYaw,
      look = this.mode === "perch" ? toBot - this.homeYaw : 0,
      wrapped = Math.atan2(Math.sin(look), Math.cos(look)),
      turn = THREE.MathUtils.clamp(wrapped, -1.1, 1.1);
    root.rotation.y = isFlying ? toBot : yaw;
    this.tucked += (Number(this.isRiding) - this.tucked) * ease(6, dt);
    const size = 1.5 - this.tucked * 0.62,
      tall = size * (1 + this.perk * 0.12) * (1 - sleep * 0.25);
    root.scale.set(size, tall, size);
    this.head.rotation.y += (turn - this.head.rotation.y) * ease(8, dt);
    this.head.rotation.x = sleep * 0.5 + Math.sin(time * 1.7) * 0.04;
    this.head.position.y = 0.6 - sleep * 0.12;
    const swish = this.mode === "ride" ? 9 : 2.4;
    this.tail.rotation.z = Math.sin(time * swish) * 0.5 * (1 - sleep);
    this.tail.rotation.x = -0.5;
  }

  /** 치운다 */
  dispose() {
    for (const part of [this.body, this.head, this.tail]) part.geometry.dispose();
    this.material.dispose();
    this.root.removeFromParent();
  }
}
