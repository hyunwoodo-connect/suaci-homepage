import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";
import { isPcScreen } from "@/lib/game-kit/dom";
import { BaseStage } from "@/lib/game-kit/stage";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import type { Point } from "./geometry";
import { GLOW, NIGHT } from "./palette";
import { BEAD_RADIUS, HALF_H, HALF_W } from "./rules";

// 그리는 틀: 렌더러·장면·카메라·빛. 카메라는 책상 앞 위에서 살짝 비스듬히 내려다본다 — 탁자 뒤에 선 사람까지 한 화면에.
// 판의 한 점(x, y)은 세계의 (x, 0, y) 다: 탁자 위가 높이 0 이고 +z 가 내 쪽

/** 화각 · 내려다보는 각(라디안): 세로 화면 · 낮은 화면 — 낮은 화면은 더 위에서 봐야 판이 크게 담긴다 · 카메라가 보는 자리 */
const FOV = 36,
  PITCH = 0.9,
  PITCH_LOW = 1.12,
  AIM = new THREE.Vector3(0, 0.18, -0.2);
/** 화면에 다 들어와야 하는 것: 판의 네 귀(옆과 앞으로 조금 더)와 탁자 뒤에 선 사람의 얼굴.
 * 머리 꼭대기는 잘려도 된다 — 그만큼 판이 커진다. 낮은 화면에서는 턱까지만 담는다 */
const SIDE = HALF_W - 0.01,
  FRONT = HALF_H + 0.09,
  HEAD = new THREE.Vector3(0, 1.1, -1.08),
  HEAD_LOW = 0.62,
  HEAD_HALF = 0.32;
/** 위와 아래에 비워 두는 자리(px): 세로 화면은 위의 판과 아래 안내 글, 낮은 화면은 둘 다 옆으로 비켜 있다.
 * PC 는 위의 판이 크고 자리도 넉넉해 머리 꼭대기까지 담는다 */
const TOP_ROOM = 70,
  TOP_ROOM_PC = 112,
  BOTTOM_ROOM = 104,
  LOW_ROOM = 10;
/** 이보다 낮으면(px) 낮은 화면이다(눕힌 폰) */
const LOW_HEIGHT = 520;
/** 위쪽 */
const UP = new THREE.Vector3(0, 1, 0);
/** 스탠드 불빛이 내리는 자리 */
const LAMP_AT = new THREE.Vector3(-0.5, 1.7, -0.5);

/** 그리는 틀 */
export class Stage extends BaseStage {
  private readonly lamp = new THREE.SpotLight(GLOW, 24, 9, 0.56, 0.9, 1.6);
  private readonly rays = new THREE.Raycaster();
  // 손가락은 구슬의 한가운데(탁자에서 구슬 반지름만큼 위)를 짚는다 — 탁자 면으로 재면 비스듬한 만큼 뒤의 구슬이 집힌다
  private readonly table = new THREE.Plane(UP, -BEAD_RADIUS);
  private readonly pointer = new THREE.Vector2();
  private readonly hit = new THREE.Vector3();
  private distance = 4;
  private pitch = PITCH;
  private headHigh = HEAD.y;
  /** 큰 모자가 기본 머리보다 더 높은 만큼(m) — PC 에서만 더 담는다 */
  private above = 0;
  /** 위아래로 옮겨 담는 양(px) */
  private shift = 0;
  /** 흔들림(용수철로 돌아온다)과 다가감 */
  private readonly push = new THREE.Vector2();
  private readonly pushSpeed = new THREE.Vector2();
  private zoom = 0;
  private zoomGoal = 0;

  constructor(canvas: HTMLCanvasElement) {
    const camera = new THREE.PerspectiveCamera(FOV, 1, 0.2, 40);
    super(canvas, camera);
    this.scene.background = new THREE.Color(NIGHT);
    this.reflect();
    const { lamp } = this;
    lamp.position.copy(LAMP_AT);
    lamp.target.position.set(0.02, 0, -0.02);
    this.shade(lamp, { bias: -0.0008, normalBias: 0.012, radius: 4 });
    // 밤의 남색 공기와, 창 쪽에서 드는 푸른 달빛
    const night = new THREE.HemisphereLight(0x6f86ff, 0x1a1f4a, 0.42),
      moon = new THREE.DirectionalLight(0x8fa8ff, 0.5);
    moon.position.set(2.5, 2.2, -2.5);
    // 탁자에서 되비친 빛이 내려다보는 사람의 앞을 밝힌다
    const bounce = new THREE.PointLight(0xffc98a, 2.2, 4, 1.4);
    bounce.position.set(0.1, 0.55, 0.25);
    this.scene.add(lamp, lamp.target, night, moon, bounce);
    this.resize();
  }

  /** 가로로 눕힌 폰처럼 낮은 화면인가 */
  get isLow(): boolean {
    const height = this.canvas.clientHeight || innerHeight;
    return height < LOW_HEIGHT;
  }

  /** 화면의 높이(px) */
  get height(): number {
    return this.canvas.clientHeight || innerHeight;
  }

  /** 캔버스 크기에 맞춰, 판과 사람이 다 들어오는 가장 가까운 자리를 찾는다 */
  resize() {
    const { width, height } = this.fitCanvas();
    const { camera } = this;
    camera.aspect = width / height;
    camera.clearViewOffset();
    camera.updateProjectionMatrix();
    this.pitch = this.isLow ? PITCH_LOW : PITCH;
    const isPc = isPcScreen(this.canvas),
      hatTop = isPc ? HEAD.y + this.above : HEAD.y;
    this.headHigh = this.isLow ? HEAD_LOW : hatTop;
    const usual = isPc ? TOP_ROOM_PC : TOP_ROOM,
      top = this.isLow ? LOW_ROOM : usual,
      bottom = this.isLow ? LOW_ROOM : BOTTOM_ROOM,
      room = (height - top - bottom) / height;
    let near = 1.5,
      far = 12,
      span = { low: 0, high: 0, wide: 0 };
    for (let pass = 0; pass < 22; pass += 1) {
      const middle = (near + far) / 2;
      span = this.frameAt(middle);
      const isFit = span.wide <= 0.97 && span.high - span.low <= room * 2;
      if (isFit) far = middle;
      else near = middle;
    }
    this.distance = far;
    span = this.frameAt(far);
    // 담긴 것의 가운데가 위아래 빈자리의 가운데에 오게 옮긴다
    const middleNow = (1 - (span.high + span.low) / 2) / 2,
      middleWanted = (top + (height - bottom)) / 2 / height;
    this.shift = (middleNow - middleWanted) * height;
    this.place();
  }

  /** 머리에 쓴 것이 기본보다 얼마나 더 높은지(m) 알려 준다 */
  wear(above: number) {
    this.above = above;
    this.resize();
  }

  /** 화면을 (x, y) 쪽으로 민다 — 밀렸다가 돌아온다 */
  bump(x: number, y: number) {
    if (REDUCED_MOTION) return;
    this.pushSpeed.x += x * 14;
    this.pushSpeed.y += y * 14;
  }

  /** 다가가는 정도(0..1)를 정한다 */
  lean(amount: number) {
    this.zoomGoal = REDUCED_MOTION ? 0 : amount;
  }

  /** 한 프레임 */
  update(dt: number) {
    const { push, pushSpeed } = this;
    pushSpeed.x += (-520 * push.x - 30 * pushSpeed.x) * dt;
    pushSpeed.y += (-520 * push.y - 30 * pushSpeed.y) * dt;
    push.addScaledVector(pushSpeed, dt);
    this.zoom += (this.zoomGoal - this.zoom) * ease(5, dt);
    this.place();
  }

  /** 화면의 자리(px, 캔버스 기준) → 판 위의 자리. 탁자를 벗어난 곳이면 false */
  toBoard(x: number, y: number, out: Point): boolean {
    const width = this.canvas.clientWidth || innerWidth,
      height = this.canvas.clientHeight || innerHeight;
    const across = (x / width) * 2 - 1,
      up = 1 - (y / height) * 2;
    this.pointer.set(across, up);
    this.rays.setFromCamera(this.pointer, this.camera);
    if (!this.rays.ray.intersectPlane(this.table, this.hit)) return false;
    out.x = this.hit.x;
    out.y = this.hit.z;
    return true;
  }

  /* ─── 내부 ─────────────────────────── */

  // distance 만큼 떨어져 봤을 때 담겨야 할 것들이 화면의 어디에 오나(-1..1): 아래 끝·위 끝·옆으로 가장 먼 것
  private frameAt(distance: number): { low: number; high: number; wide: number } {
    const { camera, spot } = this;
    this.aimFrom(distance, 0, 0);
    camera.updateMatrixWorld();
    let low = 1,
      high = -1,
      wide = 0;
    const see = (x: number, y: number, z: number) => {
      spot.set(x, y, z).project(camera);
      low = Math.min(low, spot.y);
      high = Math.max(high, spot.y);
      const off = Math.abs(spot.x);
      wide = Math.max(wide, off);
    };
    for (const side of [-1, 1]) {
      const edge = SIDE * side,
        ear = HEAD.x + HEAD_HALF * side;
      see(edge, 0, FRONT);
      see(edge, 0, -HALF_H);
      see(ear, this.headHigh, HEAD.z);
    }
    return { low, high, wide };
  }

  private aimFrom(distance: number, x: number, y: number) {
    const rise = Math.sin(this.pitch) * distance,
      back = Math.cos(this.pitch) * distance;
    const aimX = AIM.x + x,
      aimY = AIM.y + y,
      eyeY = aimY + rise,
      eyeZ = AIM.z + back;
    this.camera.position.set(aimX, eyeY, eyeZ);
    this.camera.lookAt(aimX, aimY, AIM.z);
  }

  private place() {
    const { camera, canvas } = this;
    const width = canvas.clientWidth || innerWidth,
      height = canvas.clientHeight || innerHeight;
    const distance = this.distance * (1 - 0.07 * this.zoom);
    this.aimFrom(distance, this.push.x, this.push.y);
    camera.setViewOffset(width, height, 0, this.shift, width, height);
  }
}
