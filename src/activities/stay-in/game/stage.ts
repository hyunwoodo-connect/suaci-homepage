import * as THREE from "three";

import { Solid, toyMaterial } from "@/lib/game-kit/solid";

import type { Spot } from "./rules";

// 무대: 주말 아침의 방. 아바타는 이불을 뒤집어쓰고 방 안쪽에 앉아 있고, 물건은 그 앞(카메라 쪽) 바닥에 흩어져 있다.
// 카메라는 앞 위에서 내려다본다 — 손가락이 짚은 바닥이 곧 집게가 갈 자리다

/** 카메라의 자리와 보는 곳 */
const EYE = { y: 4.1, z: 5.9 } as const,
  LOOK = { y: 0.45, z: 1.2 } as const;

/** 장면과 카메라 */
export class Stage {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(36, 1, 0.1, 60);
  private readonly renderer: THREE.WebGLRenderer;
  private readonly material = toyMaterial();
  private readonly ray = new THREE.Raycaster();
  private readonly floor: THREE.Plane;
  private readonly pointer = new THREE.Vector2();
  private readonly hit = new THREE.Vector3();

  constructor(private readonly canvas: HTMLCanvasElement) {
    const up = new THREE.Vector3(0, 1, 0);
    this.floor = new THREE.Plane(up, 0);
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    const ratio = Math.min(2, window.devicePixelRatio);
    renderer.setPixelRatio(ratio);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer = renderer;
    this.scene.background = new THREE.Color("#cfe6ff");
    const sky = new THREE.HemisphereLight("#ffffff", "#ffd9c2", 1.3),
      sun = new THREE.DirectionalLight("#fff1d6", 1.4);
    sun.position.set(-2.5, 6, 4);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    const box = sun.shadow.camera;
    box.left = -3.5;
    box.right = 3.5;
    box.top = 4;
    box.bottom = -4;
    box.far = 20;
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
    // 세운 화면은 방의 폭이 다 들어오게 넓게, 눕힌 화면은 좁게
    this.camera.fov = isWide ? 30 : 47;
    // 눕힌 화면은 위아래가 좁다 — 뒤로 물러나 먼 물건과 얼굴이 다 들어오게 한다
    const back = isWide ? 1.5 : 1,
      eyeY = EYE.y * back,
      eyeZ = EYE.z * back;
    this.camera.position.set(0, eyeY, eyeZ);
    this.camera.lookAt(0, LOOK.y, LOOK.z);
    this.camera.updateProjectionMatrix();
  }

  /** 화면의 한 점(px)이 가리키는 바닥의 자리. 바닥을 가리키지 않으면 null */
  pick(clientX: number, clientY: number, out: Spot): Spot | null {
    const box = this.canvas.getBoundingClientRect(),
      x = ((clientX - box.left) / box.width) * 2 - 1,
      y = 1 - ((clientY - box.top) / box.height) * 2;
    this.pointer.set(x, y);
    this.ray.setFromCamera(this.pointer, this.camera);
    const hit = this.ray.ray.intersectPlane(this.floor, this.hit);
    if (!hit) return null;
    out.x = hit.x;
    out.z = hit.z;
    return out;
  }

  render() {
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

  // 방: 마루와 큰 러그, 뒤쪽 벽과 창, 아바타가 앉은 매트리스
  private room(): THREE.Object3D {
    const solid = new Solid();
    solid.box([9, 0.2, 9], "#f6d7b0", { at: [0, -0.1, 1.5] }, 0.01);
    solid.tube(2.05, 2.05, 0.016, "#ffc2cf", { at: [0, 0.008, 1.75], size: [1, 1, 0.82] });
    solid.tube(1.7, 1.7, 0.02, "#ffe3ea", { at: [0, 0.01, 1.75], size: [1, 1, 0.82] });
    solid.box([9, 3, 0.2], "#fff4e4", { at: [0, 1.5, -1.3] }, 0.01);
    solid.box([1.5, 1.1, 0.06], "#ffffff", { at: [-1.5, 1.7, -1.18] }, 0.04);
    solid.box([1.3, 0.9, 0.07], "#aee0ff", { at: [-1.5, 1.7, -1.17] }, 0.03);
    solid.ball(0.2, "#fff3b0", { at: [-1.2, 1.9, -1.14], size: [1, 1, 0.2] });
    solid.box([2.3, 0.22, 1.5], "#ffffff", { at: [0, 0.11, -0.3] }, 0.1);
    solid.box([0.9, 0.16, 0.5], "#ffe9a8", { at: [0, 0.28, -0.75] }, 0.08);
    solid.box([0.5, 0.5, 0.5], "#d9b08c", { at: [1.75, 0.25, -0.7] }, 0.04);
    solid.tube(0.1, 0.14, 0.28, "#ff9e7a", { at: [1.75, 0.64, -0.7] });
    const room = solid.mesh(this.material);
    room.castShadow = false;
    return room;
  }
}
