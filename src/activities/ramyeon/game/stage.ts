import * as THREE from "three";

import { Solid, toyMaterial } from "@/lib/game-kit/solid";

// 무대: 퇴근 뒤의 작은 부엌. 아바타는 낮은 조리대 뒤에 서 있고, 냄비는 그 앞(카메라 쪽)에 있다

/** 조리대 윗면의 높이(m)와 냄비가 놓인 자리 */
export const COUNTER = 0.55;
/** 냄비의 가운데(바닥) */
export const POT = { x: 0.06, y: COUNTER + 0.05, z: 0.4 } as const;
/** 불 조절 손잡이의 자리(조리대 뒤쪽에 선 기둥 위 — 손이 닿는 높이) */
export const KNOB = { x: -0.3, y: 0.76, z: 0.16 } as const;
/** 카메라의 자리와 보는 곳 */
const EYE = { y: 2.75, z: 3.3 } as const,
  LOOK = { y: 0.78, z: 0.16 } as const;

/** 장면과 카메라 */
export class Stage {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(36, 1, 0.1, 40);
  private readonly renderer: THREE.WebGLRenderer;
  private readonly material = toyMaterial();
  private shake = 0;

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
    this.camera.fov = isWide ? 24 : 40;
    this.camera.updateProjectionMatrix();
  }

  /** 넘쳤을 때 화면을 잠깐 흔든다 */
  jolt() {
    this.shake = 1;
  }

  render(dt: number, time: number) {
    const calmer = this.shake - dt * 3;
    this.shake = Math.max(0, calmer);
    const phase = time * 46,
      sway = Math.sin(phase) * 0.03 * this.shake;
    this.camera.position.set(sway, EYE.y, EYE.z);
    this.camera.lookAt(0, LOOK.y, LOOK.z);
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
      knobY = KNOB.y - 0.04,
      postY = (COUNTER + KNOB.y) / 2 - 0.03,
      postTall = KNOB.y - COUNTER - 0.05,
      packY = COUNTER + 0.1;
    solid.box([7, 0.2, 6], "#f3c9a0", { at: [0, -0.1, 0.5] }, 0.01);
    solid.box([7, 3.2, 0.2], "#fff1dc", { at: [0, 1.6, -1.1] }, 0.01);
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
    solid.box([1.9, tall, 0.5], "#ffffff", { at: [0, body, 0.4] }, 0.04);
    solid.box([1.96, 0.06, 0.56], "#e8b184", { at: [0, top, 0.4] }, 0.02);
    solid.box([0.62, 0.03, 0.46], "#3a3a44", { at: [POT.x, hob, POT.z] }, 0.012);
    solid.ring(0.13, 0.014, "#6a6a78", { at: [POT.x, burner, POT.z], turn: [1.5708, 0, 0] });
    solid.tube(0.03, 0.04, postTall, "#6a6a78", { at: [KNOB.x, postY, KNOB.z] });
    solid.tube(0.026, 0.026, 0.17, "#ff5a5a", {
      at: [KNOB.x, knobY, KNOB.z],
      turn: [0, 0, 1.5708],
    });
    solid.box([0.16, 0.2, 0.12], "#ff5a3c", { at: [0.72, packY, 0.36] }, 0.02);
    solid.box([0.1, 0.06, 0.122], "#fff2a8", { at: [0.72, packY, 0.361] }, 0.01);
    // 앞의 낮은 밥상: 다 끓인 그릇이 여기 놓인다
    solid.box([1.3, 0.05, 0.5], "#d9a273", { at: [0, 0.3, 1.25] }, 0.03);
    solid.box([1.1, 0.28, 0.36], "#c48a5c", { at: [0, 0.14, 1.25] }, 0.03);
    const room = solid.mesh(this.material);
    room.castShadow = false;
    return room;
  }
}
