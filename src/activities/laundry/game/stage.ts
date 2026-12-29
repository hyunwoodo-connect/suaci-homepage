import * as THREE from "three";

import { Solid, toyMaterial } from "@/lib/game-kit/solid";

import { HALL, RUG } from "./rules";

// 무대: 빨래방에서 옷장까지 이어진 복도. 아바타가 카메라 쪽으로 걸어오고 카메라는 뒷걸음으로 따라간다 —
// 발 앞에 놓인 것(장난감·고양이·러그)이 화면 아래쪽에 먼저 보인다

/** 복도의 반폭(m) */
export const HALF = 1.3;
/** 옷장이 선 자리(오른쪽 벽) */
export const CLOSET = { x: 1.02, z: HALL + 0.15 } as const;
/** 카메라: 아바타보다 이만큼 앞에서, 이 높이로 */
const AHEAD = 4.9,
  EYE = 2.3,
  LOOK = { y: 0.78, ahead: 1.1 } as const;

/** 장면과 카메라 */
export class Stage {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(40, 1, 0.1, 60);
  /** 러그를 얻었을 때 번쩍이는 고리 */
  readonly rugGlow: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly sun = new THREE.DirectionalLight("#fff4e0", 1.5);
  private readonly material = toyMaterial();

  constructor(private readonly canvas: HTMLCanvasElement) {
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    const ratio = Math.min(2, window.devicePixelRatio);
    renderer.setPixelRatio(ratio);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer = renderer;
    this.scene.background = new THREE.Color("#ffe3c7");
    const sky = new THREE.HemisphereLight("#ffffff", "#f2b98f", 1.25);
    const { sun } = this;
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    const box = sun.shadow.camera;
    box.left = -3;
    box.right = 3;
    box.top = 4;
    box.bottom = -4;
    box.far = 20;
    const hall = this.hall();
    this.scene.add(sky, sun, sun.target, hall);
    const ring = new THREE.RingGeometry(0.62, 0.82, 40),
      glow = new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0 });
    this.rugGlow = new THREE.Mesh(ring, glow);
    this.rugGlow.rotation.x = -Math.PI / 2;
    this.rugGlow.position.set(0, 0.03, RUG);
    this.scene.add(this.rugGlow);
    this.resize();
  }

  resize() {
    const width = this.canvas.clientWidth,
      height = Math.max(1, this.canvas.clientHeight);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    // 눕힌 화면은 가까이서, 세운 화면은 넓게
    this.camera.fov = width > height ? 30 : 40;
    this.camera.updateProjectionMatrix();
  }

  /** 아바타(z)를 따라간다. jolt: 휘청일 때 화면이 흔들리는 정도(m) */
  follow(z: number, jolt: number) {
    const { camera, sun } = this;
    const eyeZ = z + AHEAD,
      lookZ = z + LOOK.ahead,
      sunZ = z + 3.5;
    camera.position.set(jolt, EYE, eyeZ);
    camera.lookAt(0, LOOK.y, lookZ);
    sun.position.set(2.2, 5, sunZ);
    sun.target.position.set(0, 0, z);
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.scene.traverse((node) => {
      if (node instanceof THREE.Mesh) node.geometry.dispose();
    });
    this.material.dispose();
    this.rugGlow.material.dispose();
    this.renderer.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  // 복도: 마루·양쪽 벽·걸레받이·문과 액자·러그·빨래방의 건조대·옷장
  private hall(): THREE.Object3D {
    const solid = new Solid();
    const from = -3.5,
      upto = HALL + 8,
      long = upto - from,
      mid = (from + upto) / 2;
    const wide = HALF * 2,
      slab = wide + 0.4;
    solid.box([slab, 0.2, long], "#f4c99a", { at: [0, -0.1, mid] }, 0.01);
    for (let z = from; z < upto; z += 1.1)
      solid.box([wide, 0.012, 0.03], "#e2ab76", { at: [0, 0.004, z] }, 0.004);
    for (const side of [-1, 1]) {
      const x = side * (HALF + 0.1);
      solid.box([0.2, 2.6, long], "#fff3e2", { at: [x, 1.3, mid] }, 0.01);
      solid.box([0.24, 0.16, long], "#ffd8b0", { at: [x, 0.08, mid] }, 0.02);
    }
    // 왼쪽 벽: 문과 액자가 번갈아 지나간다
    const wall = -HALF + 0.02,
      knobX = wall + 0.06,
      paperX = wall + 0.01;
    for (let z = 1.2, n = 0; z < HALL + 4; z += 2.6, n += 1) {
      if (n % 2 === 0) {
        solid.box([0.06, 1.9, 0.9], "#bfe3d0", { at: [wall, 0.95, z] }, 0.03);
        const knobZ = z + 0.32;
        solid.ball(0.045, "#ffd23f", { at: [knobX, 0.95, knobZ] });
      } else {
        solid.box([0.05, 0.5, 0.6], "#ff9e7a", { at: [wall, 1.45, z] }, 0.03);
        solid.box([0.06, 0.36, 0.46], "#fff7ec", { at: [paperX, 1.45, z] }, 0.02);
      }
    }
    // 러그: 여기까지 가눈 채 오면 다음에는 여기서 든다
    solid.tube(0.62, 0.62, 0.02, "#ff8fa3", { at: [0, 0.01, RUG] });
    solid.tube(0.44, 0.44, 0.024, "#ffd6de", { at: [0, 0.012, RUG] });
    // 빨래방: 건조대와 바구니
    solid.box([1.5, 0.04, 0.05], "#c9d6e8", { at: [0, 1.05, -1.5] }, 0.02);
    solid.box([1.5, 0.04, 0.05], "#c9d6e8", { at: [0, 1.05, -1.9] }, 0.02);
    for (const x of [-0.75, 0.75]) {
      solid.box([0.05, 1.05, 0.05], "#c9d6e8", { at: [x, 0.53, -1.5] }, 0.02);
      solid.box([0.05, 1.05, 0.05], "#c9d6e8", { at: [x, 0.53, -1.9] }, 0.02);
    }
    for (const [x, color] of [
      [-0.45, "#bfe3ff"],
      [0, "#ffd6e0"],
      [0.42, "#fff2a8"],
    ] as const)
      solid.box([0.36, 0.5, 0.03], color, { at: [x, 0.8, -1.5] }, 0.012);
    solid.tube(0.34, 0.27, 0.36, "#ffb347", { at: [-0.85, 0.18, -0.55] });
    solid.box([0.5, 2.4, 0.2], "#fff3e2", { at: [0, 1.2, -3.1], size: [5.6, 1, 1] }, 0.01);
    // 옷장: 오른쪽 벽에 문을 열고 서 있다
    const { x, z } = CLOSET;
    solid.box([0.5, 1.9, 1.3], "#d99a6c", { at: [x, 0.95, z] }, 0.04);
    const innerX = x - 0.06,
      shelfX = x - 0.05,
      doorX = x - 0.5,
      doorZ = z - 0.68;
    solid.box([0.42, 1.7, 1.14], "#8a5a3c", { at: [innerX, 0.95, z] }, 0.02);
    for (const y of [0.45, 0.95, 1.45])
      solid.box([0.44, 0.04, 1.14], "#d99a6c", { at: [shelfX, y, z] }, 0.01);
    // 문은 먼 쪽 한 짝만 — 가까운 쪽 문은 카메라와 아바타 사이를 가린다
    solid.box([0.56, 1.86, 0.05], "#e8b184", { at: [doorX, 0.95, doorZ] }, 0.02);
    const hall = solid.mesh(this.material);
    // 벽이 그림자를 드리우면 복도의 절반이 어두워진다
    hall.castShadow = false;
    return hall;
  }
}
