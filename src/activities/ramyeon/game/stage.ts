import * as THREE from "three";

import { isPcScreen } from "@/lib/game-kit/dom";
import { Solid, toyMaterial } from "@/lib/game-kit/solid";
import { BaseStage } from "@/lib/game-kit/stage";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

// 무대: 퇴근 뒤의 작은 부엌. 아바타는 낮은 조리대 뒤에 서 있고, 냄비는 그 앞(카메라 쪽)에 있다

/** 조리대 윗면의 높이(m) — 낮다: 냄비를 들여다보는 얼굴과 두 손이 조리대 위로 다 보인다 */
export const COUNTER = 0.48;
/** 냄비의 가운데(바닥) */
export const POT = { x: 0.08, y: COUNTER + 0.05, z: 0.45 } as const;
/** 불 다이얼의 가운데 — 조리대 앞면(가스레인지의 얼굴)에 붙어 있다 */
export const DIAL = { x: POT.x, y: COUNTER - 0.17, z: 0.7 } as const;
/** 라면 봉지(재료가 여기서 날아든다)와 전화가 놓인 자리 */
export const PACK = { x: 0.57, y: COUNTER + 0.1, z: 0.4 } as const;
/** 전화가 놓인 자리 */
export const PHONE = { x: -0.44, y: COUNTER + 0.012, z: 0.42 } as const;
/** 밥상의 윗면 높이와 가운데 */
export const SUPPER = { y: 0.325, z: 1.25 } as const;
/** 끓일 때와 저녁상에서의 카메라: 자리와 보는 곳 — 머리 장식이 가장 큰 차림이 넘쳐서 벌떡 물러서도 머리 끝이 위쪽 시계 판과 한마디 아래에 온다.
 * 저녁상은 양옆 그릇까지 다 들어오는 거리다 */
const COOK = { eye: [0, 2.98, 3.92], look: [0, 0.84, 0.2] } as const,
  EAT = { eye: [0, 1.08, 4.5], look: [0, 0.6, 1.3] } as const;
/** 눕힌 화면의 카메라: 낮게 본다 — 머리 장식이 가장 큰 차림이 넘쳐서 벌떡 물러선 자세에서도 머리 꼭대기가 위쪽 시계 판 아래에 다 들어오는 거리다.
 * 끓일 때도 아래의 밥상에 놓인 완성 그릇이 통째로 보인다.
 * 끓일 때는 무대를 왼쪽으로 비켜 세워 가운데의 시계가 얼굴을 덮지 않고 오른쪽 빈 곳에 한마디와 안내가 놓인다.
 * 저녁상은 화면 한가운데에 둔다 — 그릇 셋이 다 들어오고 머리는 시계 판 아래에 온다 */
const COOK_WIDE = { eye: [0.86, 1.98, 4.45], look: [0.86, 1.02, 0.3] } as const,
  EAT_WIDE = { eye: [0, 1, 4], look: [0, 0.78, 1.3] } as const;
/** PC 화면의 카메라: 눕힌 화면과 같은 높이에서 무대를 한가운데에 둔다 — 안내와 막대는 위아래에 놓인다 */
const COOK_PC = { eye: [0, 1.98, 4.6], look: [0, 0.98, 0.3] } as const;
/** 뒷벽의 밤 창: 가운데와 크기(m) — 퇴근한 밤이다. 달은 눕힌 화면에서도 보이게 낮게 건다 */
const WINDOW = { x: 0, y: 1.3, wide: 1.9, tall: 0.86 } as const,
  MOON = { x: 0.6, y: 0.955 } as const;
/** 창밖의 별(창 가운데에서, m) */
const STARS: readonly (readonly [number, number, number])[] = [
  [-0.82, 0.3, 0.014],
  [-0.4, -0.3, 0.011],
  [-0.3, 0.2, 0.012],
  [0.36, 0.33, 0.012],
  [0.3, -0.3, 0.014],
  [0.8, 0.12, 0.011],
  [-0.6, 0.02, 0.009],
  [-0.84, -0.12, 0.009],
];

/** 장면과 카메라 */
export class Stage extends BaseStage {
  private readonly material = toyMaterial();
  private readonly range: THREE.Mesh;
  private shake = 0;
  private seat = 0;
  private isSeated = false;
  private isWide = false;
  private isPc = false;
  private readonly annex: THREE.Mesh;
  private held: { eye: readonly number[]; look: readonly number[] } | null = null;
  private readonly eye = new THREE.Vector3();
  private readonly look = new THREE.Vector3();
  private readonly far = new THREE.Vector3();

  constructor(canvas: HTMLCanvasElement) {
    const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 40);
    super(canvas, camera);
    this.scene.background = new THREE.Color("#ffe2c2");
    const sky = new THREE.HemisphereLight("#ffffff", "#ffd2b0", 1.25),
      sun = new THREE.DirectionalLight("#fff3dc", 1.3);
    sun.position.set(-2, 4.5, 4);
    const view = { left: -2.5, right: 2.5, top: 3, bottom: -1, far: 14 };
    this.shade(sun, { view, bias: 0, normalBias: 0 });
    const room = this.room();
    this.range = this.cooker();
    this.annex = this.kitchen();
    this.scene.add(sky, sun, room, this.range, this.annex);
    this.resize();
  }

  resize() {
    const width = this.canvas.clientWidth,
      height = Math.max(1, this.canvas.clientHeight),
      isWide = width > height;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.isWide = isWide;
    this.isPc = isWide && isPcScreen(this.canvas);
    this.annex.visible = this.isPc;
    this.camera.fov = isWide ? 32 : 40;
    this.camera.updateProjectionMatrix();
  }

  /** 넘쳤을 때 화면을 잠깐 흔든다 */
  jolt() {
    this.shake = 1;
  }

  /** 저녁상을 본다(true) · 냄비 앞으로 돌아온다(false). isSudden 이면 옮겨 가는 길 없이 바로 */
  sit(isSeated: boolean, isSudden = false) {
    this.isSeated = isSeated;
    // 저녁상에서는 가스레인지·전화·라면 봉지를 치운다 — 앉은 머리 뒤에 걸려 떠 보이지 않게
    this.range.visible = !isSeated;
    if (isSudden) this.seat = isSeated ? 1 : 0;
  }

  /** 개발 빌드의 확인 도구가 쓴다: 카메라를 그 자리에 붙들어 둔다(옆·위에서 자세를 본다) */
  peek(eye: readonly number[], look: readonly number[]) {
    this.held = { eye, look };
  }

  /** 카메라를 옮긴다: 끓일 때와 앉아 먹을 때 사이, 흔들림 */
  update(dt: number, time: number) {
    const calmer = this.shake - dt * 3;
    this.shake = Math.max(0, calmer);
    const goal = this.isSeated ? 1 : 0,
      quick = dt * 3,
      ease = Math.min(1, quick);
    this.seat += (goal - this.seat) * ease;
    const phase = time * 46,
      sway = REDUCED_MOTION ? 0 : Math.sin(phase) * 0.03 * this.shake;
    const wideCook = this.isPc ? COOK_PC : COOK_WIDE,
      cook = this.isWide ? wideCook : COOK,
      eat = this.isWide ? EAT_WIDE : EAT;
    this.eye.fromArray(cook.eye);
    this.far.fromArray(eat.eye);
    this.eye.lerp(this.far, this.seat);
    this.look.fromArray(cook.look);
    this.far.fromArray(eat.look);
    this.look.lerp(this.far, this.seat);
    if (this.held) {
      this.eye.fromArray(this.held.eye);
      this.look.fromArray(this.held.look);
    }
    const x = this.eye.x + sway;
    this.camera.position.set(x, this.eye.y, this.eye.z);
    this.camera.lookAt(this.look);
  }

  dispose() {
    this.scene.traverse((node) => {
      if (node instanceof THREE.Mesh) node.geometry.dispose();
    });
    this.material.dispose();
    super.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  // 부엌: 바닥, 타일 벽과 선반, 조리대
  private room(): THREE.Object3D {
    const solid = new Solid(),
      top = COUNTER - 0.03,
      body = COUNTER / 2 - 0.03,
      tall = COUNTER - 0.06;
    solid.box([14, 0.2, 9], "#f3c9a0", { at: [0, -0.1, 1.5] }, 0.01);
    solid.box([14, 3.2, 0.2], "#fff1dc", { at: [0, 1.6, -1.1] }, 0.01);
    for (const column of [-3, 3])
      for (const row of [1.05, 1.5]) {
        const x = column * 0.46,
          tint = (column + row * 2) % 2 === 0 ? "#bfe6d8" : "#d7f0e6";
        solid.box([0.42, 0.42, 0.03], tint, { at: [x, row, -0.99] }, 0.03);
      }
    solid.box([1.5, 0.05, 0.26], "#d9a273", { at: [-0.75, 2.02, -0.88] }, 0.02);
    solid.tube(0.08, 0.06, 0.16, "#ff8a5c", { at: [-1.2, 2.13, -0.88] });
    solid.tube(0.07, 0.07, 0.2, "#8fd6c0", { at: [-0.9, 2.15, -0.88] });
    solid.ball(0.09, "#ffd23f", { at: [-0.55, 2.13, -0.88] });
    this.nightWindow(solid);
    // 조리대는 낮다 — 아바타의 손이 얼굴을 가리지 않고 냄비 위에 온다
    solid.box([1.9, tall, 0.5], "#ffffff", { at: [0, body, 0.42] }, 0.04);
    solid.box([1.96, 0.06, 0.56], "#e8b184", { at: [0, top, 0.42] }, 0.02);
    const room = solid.mesh(this.material);
    room.castShadow = false;
    return room;
  }

  // PC 화면에서만 보이는 부엌의 양옆: 왼쪽에 냉장고와 화분, 오른쪽에 밥솥과 주전자를 올린 찬장
  private kitchen(): THREE.Mesh {
    const solid = new Solid(),
      back = -0.66,
      face = -0.33,
      knob = face + 0.02,
      note = face + 0.01,
      door = face - 0.01;
    solid.box([0.92, 1.24, 0.66], "#8fd6c0", { at: [-2.45, 0.66, back] }, 0.07);
    solid.box([0.92, 0.56, 0.66], "#8fd6c0", { at: [-2.45, 1.58, back] }, 0.07);
    solid.box([0.05, 0.4, 0.05], "#ffffff", { at: [-2.12, 1, knob] }, 0.02);
    solid.box([0.05, 0.24, 0.05], "#ffffff", { at: [-2.12, 1.52, knob] }, 0.02);
    solid.box([0.16, 0.2, 0.02], "#fff2a8", { at: [-2.6, 1.02, note] }, 0.005);
    solid.box([0.13, 0.13, 0.02], "#ff8a5c", { at: [-2.4, 1.62, note] }, 0.005);
    solid.box([1.7, 0.74, 0.62], "#ffffff", { at: [2.6, 0.4, back] }, 0.04);
    solid.box([1.78, 0.07, 0.7], "#e8b184", { at: [2.6, 0.8, back] }, 0.02);
    for (const x of [2.18, 3.02]) {
      solid.box([0.76, 0.56, 0.03], "#d7f0e6", { at: [x, 0.42, door] }, 0.03);
      solid.box([0.2, 0.035, 0.04], "#d9a273", { at: [x, 0.62, knob] }, 0.015);
    }
    solid.box([0.46, 0.34, 0.4], "#ffffff", { at: [2.15, 1, back] }, 0.1);
    solid.box([0.48, 0.05, 0.42], "#ff8a5c", { at: [2.15, 1.08, back] }, 0.02);
    solid.ball(0.04, "#ffd23f", { at: [2.15, 1.18, back] });
    solid.tube(0.11, 0.16, 0.24, "#3aa8ff", { at: [2.78, 0.96, back] });
    solid.ball(0.035, "#fff2a8", { at: [2.78, 1.1, back] });
    solid.ring(0.1, 0.018, "#fff2a8", { at: [2.78, 1.12, back] });
    solid.box([1.3, 0.05, 0.26], "#d9a273", { at: [2.55, 1.62, -0.88] }, 0.02);
    for (const [x, tint] of [
      [2.1, "#ffd23f"],
      [2.38, "#ff8a5c"],
      [2.66, "#8fd6c0"],
      [2.94, "#ff5a3c"],
    ] as const) {
      solid.tube(0.08, 0.08, 0.2, tint, { at: [x, 1.745, -0.88] });
      solid.tube(0.085, 0.085, 0.04, "#ffffff", { at: [x, 1.86, -0.88] });
    }
    return solid.mesh(this.material);
  }

  // 밤 창: 흰 틀 안에 짙은 밤하늘, 달과 별, 창살 하나
  private nightWindow(solid: Solid) {
    const { x, y, wide, tall } = WINDOW,
      frameWide = wide + 0.1,
      frameTall = tall + 0.1,
      sill = y - tall / 2 - 0.05,
      sillWide = wide + 0.22;
    solid.box([frameWide, frameTall, 0.04], "#ffffff", { at: [x, y, -0.99] }, 0.03);
    solid.box([wide, tall, 0.05], "#31407c", { at: [x, y, -0.985] }, 0.02);
    solid.box([0.035, tall, 0.06], "#ffffff", { at: [x, y, -0.98] }, 0.01);
    solid.box([sillWide, 0.05, 0.12], "#ffffff", { at: [x, sill, -0.95] }, 0.02);
    solid.ball(0.075, "#fff3b0", { at: [MOON.x, MOON.y, -0.955], size: [1, 1, 0.25] });
    for (const [dx, dy, radius] of STARS) {
      const starX = x + dx,
        starY = y + dy;
      solid.ball(radius, "#fff8d6", { at: [starX, starY, -0.955], size: [1, 1, 0.4] });
    }
  }

  // 가스레인지(화구와 앞면), 전화, 라면 봉지. 앞면의 다이얼 양옆에 약한 불(작은 파란 점)과 센 불(큰 주황 점)이 있다
  private cooker(): THREE.Mesh {
    const burner = COUNTER + 0.012,
      hob = COUNTER + 0.005,
      faceZ = DIAL.z - 0.02,
      markZ = DIAL.z - 0.004,
      markY = DIAL.y + 0.02,
      weakX = DIAL.x - 0.15,
      strongX = DIAL.x + 0.15,
      phoneY = PHONE.y + 0.004,
      labelZ = PACK.z + 0.001;
    const range = new Solid()
      .box([0.62, 0.03, 0.46], "#3a3a44", { at: [POT.x, hob, POT.z] }, 0.012)
      .ring(0.13, 0.014, "#6a6a78", { at: [POT.x, burner, POT.z], turn: [1.5708, 0, 0] })
      .box([0.62, 0.2, 0.04], "#3a3a44", { at: [DIAL.x, DIAL.y, faceZ] }, 0.015)
      .ball(0.02, "#3aa8ff", { at: [weakX, markY, markZ], size: [1, 1, 0.4] })
      .ball(0.04, "#ff8a3c", { at: [strongX, markY, markZ], size: [1, 1, 0.4] })
      .box([0.1, 0.014, 0.18], "#2f3a4a", { at: [PHONE.x, phoneY, PHONE.z] }, 0.006)
      .box([0.16, 0.2, 0.12], "#ff5a3c", { at: [PACK.x, PACK.y, PACK.z] }, 0.02)
      .box([0.1, 0.06, 0.122], "#fff2a8", { at: [PACK.x, PACK.y, labelZ] }, 0.01)
      .mesh(this.material);
    range.castShadow = false;
    return range;
  }
}
