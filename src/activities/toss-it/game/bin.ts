import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";
import { Solid, drawTexture, toyMaterial } from "@/lib/game-kit/solid";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import type { Target } from "./flight";
import { BIN_HEIGHT, FOOT_RADIUS, RIM_RADIUS } from "./flight";
import { BIN, BIN_INSIDE, ROBOT, ROBOT_LIGHT, ROBOT_RING } from "./palette";
import { ROBOT_HEIGHT } from "./round";
import type { Spot } from "./stages";

// 휴지통: 노란 철망 통. 들어가면 꿀꺽 삼키듯 눌렸다 튀고, 테두리에 맞으면 팽이처럼 비틀거린다.
// 로봇청소기에 실리면 그 위에 얹혀 좌우로 오간다 — 오가는 길과 머무는 양 끝은 바닥에 그려 둔다(앞서 겨눌 단서).
// 같은 자리에서 여러 번 흘리면 통이 넓어진다(판정과 같은 너비로 그린다)

/** 눌림·기울기가 제자리로 돌아오는 세기와 잦아드는 정도 */
const SPRING = 190,
  DAMPING = 9;
/** 고리를 눕히는 돌림 */
const FLAT: [number, number, number] = [Math.PI / 2, 0, 0];

/** 휴지통과 로봇청소기 */
export class Bin {
  readonly root = new THREE.Group();
  /** 통의 입구 한가운데(세계의 자리) */
  readonly mouth = new THREE.Vector3();
  private readonly basket = new THREE.Group();
  private readonly robot: THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
  /** 로봇청소기의 길: 선 하나와 양 끝의 고리 */
  private readonly track = new THREE.Group();
  private readonly lane: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private readonly stops: THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>[] = [];
  private wide = 1;
  private readonly lattice: THREE.CanvasTexture;
  private readonly parts: THREE.Mesh<THREE.BufferGeometry, THREE.Material>[] = [];
  private squash = 0;
  private squashSpeed = 0;
  private tip = 0;
  private tipSpeed = 0;
  /** 기우는 쪽(라디안) */
  private tipTurn = 0;
  private hop = 0;
  private hopSpeed = 0;
  private ride = 0;
  private time = 0;

  constructor() {
    this.lattice = drawTexture(256, 128, paintLattice);
    this.lattice.wrapS = THREE.RepeatWrapping;
    this.lattice.repeat.set(3, 1);
    const wall = new THREE.CylinderGeometry(RIM_RADIUS, FOOT_RADIUS, BIN_HEIGHT, 36, 1, true),
      wire = new THREE.MeshStandardMaterial({
        color: BIN,
        map: this.lattice,
        alphaTest: 0.5,
        side: THREE.DoubleSide,
        roughness: 0.4,
      });
    wire.envMapIntensity = 0.5;
    const mesh = new THREE.Mesh(wall, wire);
    mesh.position.y = BIN_HEIGHT / 2;
    const solid = new Solid();
    solid.ring(RIM_RADIUS, 0.026, BIN, { at: [0, BIN_HEIGHT, 0], turn: FLAT });
    solid.ring(FOOT_RADIUS, 0.022, BIN, { at: [0, 0.02, 0], turn: FLAT });
    solid.tube(FOOT_RADIUS, FOOT_RADIUS, 0.02, BIN_INSIDE, { at: [0, 0.015, 0] });
    const glossy = toyMaterial(0.35),
      frame = solid.mesh(glossy);
    for (const part of [mesh, frame]) {
      part.castShadow = true;
      this.basket.add(part);
      this.parts.push(part);
    }
    this.robot = buildRobot();
    this.parts.push(this.robot);
    const chalk = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0 });
    chalk.depthWrite = false;
    const strip = new THREE.PlaneGeometry(1, 0.05),
      pad = new THREE.CircleGeometry(0.07, 20);
    this.lane = new THREE.Mesh(strip, chalk);
    this.track.add(this.lane);
    for (let i = 0; i < 2; i += 1) {
      const stop = new THREE.Mesh(pad, chalk);
      this.stops.push(stop);
      this.track.add(stop);
    }
    this.track.rotation.x = -Math.PI / 2;
    this.track.position.y = 0.012;
    this.root.add(this.basket, this.robot);
  }

  /** 바닥의 길(장면에 따로 건다 — 통을 따라 움직이지 않는다) */
  get floorMarks(): THREE.Object3D {
    return this.track;
  }

  /** 골: 꿀꺽 삼키고 폴짝 뛴다(power: 연속일수록 크게, 0..1) */
  gulp(power: number) {
    this.squashSpeed = 5.5 + 3 * power;
    this.hopSpeed = REDUCED_MOTION ? 0 : 1.4 + 1.4 * power;
  }

  /** 테두리에 맞았다: (dx, dz) 쪽으로 비틀거린다 */
  clank(dx: number, dz: number) {
    this.tipTurn = Math.atan2(dz, dx);
    this.tipSpeed = 3.4;
  }

  /** 한 프레임: 판정의 자리에 놓고 출렁임을 잦아들게 한다 */
  update(target: Target, spot: Spot, dt: number) {
    this.time += dt;
    this.squashSpeed += (-SPRING * this.squash - DAMPING * this.squashSpeed) * dt;
    this.squash += this.squashSpeed * dt;
    this.tipSpeed += (-SPRING * 0.8 * this.tip - DAMPING * 0.55 * this.tipSpeed) * dt;
    this.tip += this.tipSpeed * dt;
    this.hopSpeed -= 14 * dt;
    const height = this.hop + this.hopSpeed * dt;
    this.hop = Math.max(0, height);
    if (this.hop === 0) this.hopSpeed = Math.max(0, this.hopSpeed);
    this.ride += (target.floor / ROBOT_HEIGHT - this.ride) * ease(12, dt);
    this.root.position.set(target.x, 0, target.z);
    const { basket, robot } = this;
    basket.position.y = target.floor + this.hop;
    this.wide += (target.wide - this.wide) * ease(9, dt);
    const tall = 1 - this.squash,
      wide = (1 + this.squash * 0.6) * this.wide;
    basket.scale.set(wide, tall, wide);
    basket.rotation.set(0, 0, 0);
    const axisX = -Math.sin(this.tipTurn),
      axisZ = Math.cos(this.tipTurn);
    this.axis.set(axisX, 0, axisZ);
    basket.rotateOnAxis(this.axis, -this.tip);
    robot.visible = this.ride > 0.02;
    const grown = Math.max(0.001, this.ride),
      top = target.floor + BIN_HEIGHT + this.hop;
    robot.scale.setScalar(grown);
    robot.rotation.y = this.time * 1.3;
    this.mouth.set(target.x, top, target.z);
    this.drawTrack(spot);
  }

  dispose() {
    this.root.removeFromParent();
    this.track.removeFromParent();
    this.lane.geometry.dispose();
    this.lane.material.dispose();
    this.stops[0].geometry.dispose();
    for (const part of this.parts) {
      part.geometry.dispose();
      part.material.dispose();
    }
    this.lattice.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  private readonly axis = new THREE.Vector3();

  private drawTrack(spot: Spot) {
    const { track, lane, stops } = this;
    const shown = spot.sway > 0 ? this.ride : 0;
    track.visible = shown > 0.02;
    lane.material.opacity = 0.5 * shown;
    if (spot.sway <= 0) return;
    track.position.x = spot.x;
    track.position.z = spot.z;
    lane.scale.x = spot.sway * 2;
    stops[0].position.x = -spot.sway;
    stops[1].position.x = spot.sway;
  }
}

/* ─── 내부 ─────────────────────────── */

// 철망: 마름모 구멍. 위아래 끝은 막힌 띠다
function paintLattice(pen: CanvasRenderingContext2D) {
  pen.clearRect(0, 0, 256, 128);
  pen.strokeStyle = "#ffffff";
  pen.lineWidth = 9;
  for (let x = -128; x < 384; x += 32) {
    pen.beginPath();
    const far = x + 76;
    pen.moveTo(x, 0);
    pen.lineTo(far, 128);
    pen.moveTo(far, 0);
    pen.lineTo(x, 128);
    pen.stroke();
  }
  pen.fillStyle = "#ffffff";
  pen.fillRect(0, 0, 256, 12);
  pen.fillRect(0, 116, 256, 12);
}

function buildRobot(): THREE.Mesh<THREE.BufferGeometry, THREE.Material> {
  const solid = new Solid();
  const body = ROBOT_HEIGHT - 0.025;
  const middle = 0.02 + body / 2,
    lid = ROBOT_HEIGHT - 0.004,
    lamp = ROBOT_HEIGHT - 0.01,
    button = ROBOT_HEIGHT - 0.008;
  solid.tube(0.35, 0.36, body, ROBOT, { at: [0, middle, 0] });
  solid.ring(0.355, 0.016, ROBOT_RING, { at: [0, 0.05, 0], turn: FLAT });
  solid.ring(0.26, 0.012, ROBOT_RING, { at: [0, lid, 0], turn: FLAT });
  solid.ball(0.03, ROBOT_LIGHT, { at: [0.31, lamp, 0], size: [1, 0.5, 1] });
  solid.box([0.1, 0.02, 0.05], ROBOT_RING, { at: [-0.3, button, 0] }, 0.008);
  const glossy = toyMaterial(0.3);
  return solid.mesh(glossy);
}
