import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

import { ease } from "@/lib/avatar/motion";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import { BEYOND } from "./palette";

// 그리는 틀: 렌더러·장면·카메라·빛. 카메라는 주차장을 출구 맞은편 위에서 비스듬히 내려다본다 —
// 장난감 상자를 들여다보듯. 화면이 세로든 가로든 주차장과 출구가 다 들어오게 물러선다

/** 카메라가 보는 곳과, 거기서 카메라 쪽으로의 방향(위로 44도쯤) */
const AIM = new THREE.Vector3(0, 0.3, -1.5),
  TOWARD_EYE = new THREE.Vector3(0, 0.7, 0.72).normalize();
/** 화각 */
const FOV = 34;
/** 화면에 꼭 들어와야 하는 곳들: 앞 둘레의 두 귀퉁이, 출구 너머의 두 귀퉁이 */
const MUST_SEE = [
  new THREE.Vector3(-3.4, 0, 4.3),
  new THREE.Vector3(3.4, 0, 4.3),
  new THREE.Vector3(-3.4, 1.8, -3.5),
  new THREE.Vector3(3.4, 1.8, -3.5),
  new THREE.Vector3(0, 1.7, -5.4),
];
/** 화면의 이만큼(-1..1)까지만 쓴다: 옆 · 위(HUD 아래) · 아래(안내 한 줄 위) */
const FIT_SIDE = 0.97,
  FIT_TOP = 0.72,
  FIT_BOTTOM = -0.74;
/** 물러서는 거리의 범위(m) */
const NEAR_MOST = 9,
  FAR_MOST = 60;
/** 그림자가 드는 네모의 반 크기(m) */
const SHADOW_REACH = 8;
/** 손가락이 닿는 높이(m) — 차의 허리. 바닥으로 재면 비스듬한 카메라에서 한 칸 뒤의 차가 잡힌다 */
const TOUCH_HEIGHT = 0.4;

/** 그리는 틀 */
export class Stage {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(FOV, 1, 0.5, 120);
  readonly renderer: THREE.WebGLRenderer;
  private readonly reflection: THREE.Texture;
  private readonly sun = new THREE.DirectionalLight(0xfff4e2, 1.35);
  private readonly eye = new THREE.Vector3();
  private readonly spot = new THREE.Vector3();
  private readonly ray = new THREE.Raycaster();
  private readonly pointer = new THREE.Vector2();
  private readonly touchPlane = new THREE.Plane(THREE.Object3D.DEFAULT_UP, -TOUCH_HEIGHT);
  private shake = 0;
  private time = 0;

  constructor(private readonly canvas: HTMLCanvasElement) {
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    // 배율을 올리면 그릴 픽셀 수가 제곱으로 는다 — 고해상도 화면도 2 까지만
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(ratio);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer = renderer;
    this.scene.background = new THREE.Color(BEYOND);
    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    this.reflection = pmrem.fromScene(room, 0.04).texture;
    pmrem.dispose();
    this.scene.environment = this.reflection;
    const sky = new THREE.HemisphereLight(0xf4f1ff, 0xffc9a8, 0.78);
    const sun = this.sun;
    sun.position.set(-4.5, 11, 5.5);
    sun.target.position.set(0, 0, -0.5);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.03;
    Object.assign(sun.shadow.camera, {
      left: -SHADOW_REACH,
      right: SHADOW_REACH,
      top: SHADOW_REACH,
      bottom: -SHADOW_REACH,
      near: 1,
      far: 34,
    });
    this.scene.add(sky, sun, sun.target);
    this.resize();
    this.update(0);
  }

  /** 캔버스 크기에 맞춘다: 주차장이 다 들어올 때까지 물러선다 */
  resize() {
    const width = this.canvas.clientWidth || innerWidth,
      height = this.canvas.clientHeight || innerHeight;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    let near = NEAR_MOST,
      far = FAR_MOST;
    // 다 보이는 가장 가까운 거리를 반씩 좁혀 찾는다
    for (let step = 0; step < 14; step += 1) {
      const middle = (near + far) / 2;
      if (this.seesAllFrom(middle)) far = middle;
      else near = middle;
    }
    this.standAt(far);
  }

  /** 화면을 흔든다(0..1) */
  bump(power: number) {
    if (!REDUCED_MOTION) this.shake = Math.max(this.shake, power);
  }

  /** 한 프레임 */
  update(dt: number) {
    this.time += dt;
    this.shake *= 1 - ease(9, dt);
    const phase = this.time * 62,
      jitter = Math.sin(phase) * 0.09 * this.shake;
    this.camera.position.copy(this.eye);
    this.camera.position.y += jitter;
    this.camera.lookAt(AIM);
  }

  /** 세계의 자리 → 캔버스의 자리(px) */
  project(at: THREE.Vector3): { x: number; y: number } {
    this.spot.copy(at).project(this.camera);
    return {
      x: ((this.spot.x + 1) / 2) * this.canvas.clientWidth,
      y: ((1 - this.spot.y) / 2) * this.canvas.clientHeight,
    };
  }

  /** 화면의 자리(창 기준 px) → 손가락이 닿은 무대의 자리(차의 허리 높이). 하늘을 짚었으면 false */
  touch(clientX: number, clientY: number, out: THREE.Vector3): boolean {
    const box = this.canvas.getBoundingClientRect(),
      x = ((clientX - box.left) / box.width) * 2 - 1,
      y = 1 - ((clientY - box.top) / box.height) * 2;
    this.pointer.set(x, y);
    this.ray.setFromCamera(this.pointer, this.camera);
    return this.ray.ray.intersectPlane(this.touchPlane, out) !== null;
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }

  /** 치운다 */
  dispose() {
    this.sun.shadow.map?.dispose();
    this.reflection.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }

  /* ─── 내부 ─────────────────────────── */

  private standAt(distance: number) {
    this.eye.copy(AIM).addScaledVector(TOWARD_EYE, distance);
    this.camera.position.copy(this.eye);
    this.camera.lookAt(AIM);
    this.camera.updateMatrixWorld();
  }

  // 이만큼 물러서면 꼭 보여야 하는 곳들이 다 화면 안에 드나
  private seesAllFrom(distance: number): boolean {
    this.standAt(distance);
    for (const point of MUST_SEE) {
      this.spot.copy(point).project(this.camera);
      const { x, y } = this.spot;
      if (Math.abs(x) > FIT_SIDE || y > FIT_TOP || y < FIT_BOTTOM) return false;
    }
    return true;
  }
}
