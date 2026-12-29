import * as THREE from "three";

import { Solid, toyMaterial } from "@/lib/game-kit/solid";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

// 무대: 퇴근 뒤의 작은 부엌. 아바타는 낮은 조리대 뒤에 서 있고, 냄비는 그 앞(카메라 쪽)에 있다

/** 조리대 윗면의 높이(m) — 낮다: 손이 어깨에서 앞으로 뻗어 냄비와 손잡이에 닿는다 */
export const COUNTER = 0.48;
/** 냄비의 가운데(바닥) */
export const POT = { x: 0.08, y: COUNTER + 0.05, z: 0.45 } as const;
/** 불 손잡이(앞뒤로 미는 막대)의 축 — 조리대 위의 받침에 꽂혀 있다 */
export const LEVER = { x: -0.3, y: COUNTER + 0.09, z: 0.28 } as const;
/** 라면 봉지(재료가 여기서 날아든다)와 전화가 놓인 자리 */
export const PACK = { x: 0.72, y: COUNTER + 0.1, z: 0.4 } as const;
/** 전화가 놓인 자리 */
export const PHONE = { x: -0.66, y: COUNTER + 0.012, z: 0.42 } as const;
/** 밥상의 윗면 높이와 가운데 */
export const SUPPER = { y: 0.325, z: 1.25 } as const;
/** 끓일 때와 저녁상에서의 카메라: 자리와 보는 곳 */
const COOK = { eye: [0, 2.6, 3.3], look: [0, 0.72, 0.2] } as const,
  EAT = { eye: [0, 1.4, 3.95], look: [0, 0.6, 1.35] } as const;
/** 눕힌 화면의 카메라: 낮고 멀리서 본다 — 머리 위부터 앞의 밥상까지 든다. 무대를 왼쪽으로 비켜 세워 가운데의 시계·한마디가 얼굴을 덮지 않는다 */
const COOK_WIDE = { eye: [0.9, 1.7, 4.2], look: [0.9, 0.8, 0.5] } as const,
  EAT_WIDE = { eye: [0.9, 1.2, 4.7], look: [0.9, 0.62, 1.35] } as const;

/** 장면과 카메라 */
export class Stage {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(36, 1, 0.1, 40);
  private readonly renderer: THREE.WebGLRenderer;
  private readonly material = toyMaterial();
  private shake = 0;
  private seat = 0;
  private isSeated = false;
  private isWide = false;
  private held: { eye: readonly number[]; look: readonly number[] } | null = null;
  private readonly eye = new THREE.Vector3();
  private readonly look = new THREE.Vector3();
  private readonly far = new THREE.Vector3();

  constructor(private readonly canvas: HTMLCanvasElement) {
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    const ratio = Math.min(2, window.devicePixelRatio);
    renderer.setPixelRatio(ratio);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer = renderer;
    this.scene.background = new THREE.Color("#ffe2c2");
    const sky = new THREE.HemisphereLight("#ffffff", "#ffd2b0", 1.25),
      sun = new THREE.DirectionalLight("#fff3dc", 1.3);
    sun.position.set(-2, 4.5, 4);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    const box = sun.shadow.camera;
    box.left = -2.5;
    box.right = 2.5;
    box.top = 3;
    box.bottom = -1;
    box.far = 14;
    const room = this.room();
    this.scene.add(sky, sun, room);
    this.resize();
  }

  resize() {
    const width = this.canvas.clientWidth,
      height = Math.max(1, this.canvas.clientHeight),
      isWide = width > height;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.isWide = isWide;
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
    if (isSudden) this.seat = isSeated ? 1 : 0;
  }

  /** 개발 빌드의 확인 도구가 쓴다: 카메라를 그 자리에 붙들어 둔다(옆·위에서 자세를 본다) */
  peek(eye: readonly number[], look: readonly number[]) {
    this.held = { eye, look };
  }

  render(dt: number, time: number) {
    const calmer = this.shake - dt * 3;
    this.shake = Math.max(0, calmer);
    const goal = this.isSeated ? 1 : 0,
      quick = dt * 3,
      ease = Math.min(1, quick);
    this.seat += (goal - this.seat) * ease;
    const phase = time * 46,
      sway = REDUCED_MOTION ? 0 : Math.sin(phase) * 0.03 * this.shake;
    const cook = this.isWide ? COOK_WIDE : COOK,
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
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.scene.traverse((node) => {
      if (node instanceof THREE.Mesh) node.geometry.dispose();
    });
    this.material.dispose();
    this.renderer.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  // 부엌: 바닥, 타일 벽과 선반, 조리대와 가스레인지
  private room(): THREE.Object3D {
    const solid = new Solid(),
      top = COUNTER - 0.03,
      body = COUNTER / 2 - 0.03,
      tall = COUNTER - 0.06,
      burner = COUNTER + 0.012,
      hob = COUNTER + 0.005,
      standY = (COUNTER + LEVER.y) / 2,
      standTall = LEVER.y - COUNTER + 0.02,
      phoneY = PHONE.y + 0.004,
      labelZ = PACK.z + 0.001;
    solid.box([14, 0.2, 9], "#f3c9a0", { at: [0, -0.1, 1.5] }, 0.01);
    solid.box([14, 3.2, 0.2], "#fff1dc", { at: [0, 1.6, -1.1] }, 0.01);
    for (let column = -3; column <= 3; column += 1)
      for (const row of [1.05, 1.5]) {
        const x = column * 0.46,
          tint = (column + row * 2) % 2 === 0 ? "#bfe6d8" : "#d7f0e6";
        solid.box([0.42, 0.42, 0.03], tint, { at: [x, row, -0.99] }, 0.03);
      }
    solid.box([1.5, 0.05, 0.26], "#d9a273", { at: [-0.75, 2.02, -0.88] }, 0.02);
    solid.tube(0.08, 0.06, 0.16, "#ff8a5c", { at: [-1.2, 2.13, -0.88] });
    solid.tube(0.07, 0.07, 0.2, "#8fd6c0", { at: [-0.9, 2.15, -0.88] });
    solid.ball(0.09, "#ffd23f", { at: [-0.55, 2.13, -0.88] });
    solid.box([0.5, 0.62, 0.04], "#ffffff", { at: [1.25, 1.95, -0.98] }, 0.03);
    solid.box([0.42, 0.54, 0.05], "#2f5d8a", { at: [1.25, 1.95, -0.97] }, 0.02);
    solid.ball(0.07, "#fff3b0", { at: [1.33, 2.08, -0.94], size: [1, 1, 0.3] });
    // 조리대는 낮다 — 아바타의 손이 얼굴을 가리지 않고 냄비 위에 온다
    solid.box([1.9, tall, 0.5], "#ffffff", { at: [0, body, 0.42] }, 0.04);
    solid.box([1.96, 0.06, 0.56], "#e8b184", { at: [0, top, 0.42] }, 0.02);
    solid.box([0.62, 0.03, 0.46], "#3a3a44", { at: [POT.x, hob, POT.z] }, 0.012);
    solid.ring(0.13, 0.014, "#6a6a78", { at: [POT.x, burner, POT.z], turn: [1.5708, 0, 0] });
    solid.box([0.13, standTall, 0.2], "#6a6a78", { at: [LEVER.x, standY, LEVER.z] }, 0.03);
    solid.box([0.16, 0.2, 0.12], "#ff5a3c", { at: [PACK.x, PACK.y, PACK.z] }, 0.02);
    solid.box([0.1, 0.06, 0.122], "#fff2a8", { at: [PACK.x, PACK.y, labelZ] }, 0.01);
    solid.box([0.1, 0.014, 0.18], "#2f3a4a", { at: [PHONE.x, phoneY, PHONE.z] }, 0.006);
    // 앞의 낮은 밥상: 다 끓인 그릇이 여기 놓인다
    const room = solid.mesh(this.material);
    room.castShadow = false;
    return room;
  }
}
