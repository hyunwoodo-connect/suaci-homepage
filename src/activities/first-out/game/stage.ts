import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

import { ease } from "@/lib/avatar/motion";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import { BEYOND } from "./palette";

// 그리는 틀: 렌더러·장면·카메라·빛. 카메라는 주차장을 출구 맞은편 위에서 비스듬히 내려다본다 —
// 주차장이 화면 너비를 채우게 다가서고, 앞마당(아바타가 기다리는 곳)이 화면 아래에 닿게 한다. 위로는 길 건너 동네가 보인다

/** 카메라가 보는 곳의 높이와, 거기서 카메라 쪽으로의 방향(위로 46도쯤) */
const AIM_HEIGHT = 0.3,
  TOWARD_EYE = new THREE.Vector3(0, 0.72, 0.695).normalize();
/** 보는 곳이 앞뒤로 움직일 수 있는 범위(m) — 세로 화면에서는 아바타의 발이 화면 아래에 닿게 민다 */
const AIM_BACK = -5,
  AIM_FRONT = 4;
/** 화각 — 넓게 잡고 다가서야 앞의 아바타가 크고 뒤의 동네가 멀어 보인다 */
const FOV = 44;
/** 화면에 꼭 들어와야 하는 곳들: 주차장 앞의 두 귀퉁이, 뒷벽 위의 두 귀퉁이 */
const MUST_SEE = [
  new THREE.Vector3(-3.62, 0, 3.6),
  new THREE.Vector3(3.62, 0, 3.6),
  new THREE.Vector3(-3.4, 1.8, -3.5),
  new THREE.Vector3(3.4, 1.8, -3.5),
];
/** 아바타가 기다리는 앞마당의 끝 — 화면 아래에 닿는다 */
const FRONT_YARD = new THREE.Vector3(0, 0, 5.8);
/** 화면의 이만큼(-1..1)까지만 쓴다: 옆 · 위(HUD 아래) · 아래(안내 한 줄 위) */
const FIT_SIDE = 0.985,
  FIT_TOP = 0.7,
  FIT_BOTTOM = -0.9;
/** 물러서는 거리의 범위(m) */
const NEAR_MOST = 6,
  FAR_MOST = 60;
/** 그림자가 드는 네모의 반 크기(m) */
const SHADOW_REACH = 10;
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
  private readonly aim = new THREE.Vector3(0, AIM_HEIGHT, 0);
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
    sun.target.position.set(0, 0, 0.5);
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
    // 물러설 거리를 잡고, 남는 세로를 앞마당으로 채우고, 그래서 위가 잘렸으면 한 번 더 물러선다
    this.aim.z = 0;
    let distance = this.fitDistance(NEAR_MOST, false);
    this.slide(distance);
    distance = this.fitDistance(distance, true);
    this.standAt(distance);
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
    this.camera.lookAt(this.aim);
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
    this.eye.copy(this.aim).addScaledVector(TOWARD_EYE, distance);
    this.camera.position.copy(this.eye);
    this.camera.lookAt(this.aim);
    this.camera.updateMatrixWorld();
  }

  // 다 보이는 가장 가까운 거리를 반씩 좁혀 찾는다(atLeast 보다 다가서지는 않는다)
  private fitDistance(atLeast: number, withYard: boolean): number {
    if (this.seesAllFrom(atLeast, withYard)) return atLeast;
    let near = atLeast,
      far = FAR_MOST;
    for (let step = 0; step < 14; step += 1) {
      const middle = (near + far) / 2;
      if (this.seesAllFrom(middle, withYard)) far = middle;
      else near = middle;
    }
    return far;
  }

  // 보는 곳을 앞뒤로 밀어 앞마당의 끝이 화면 아래 끝에 오게 한다
  private slide(distance: number) {
    let back = AIM_BACK,
      front = AIM_FRONT;
    for (let step = 0; step < 14; step += 1) {
      this.aim.z = (back + front) / 2;
      this.standAt(distance);
      this.spot.copy(FRONT_YARD).project(this.camera);
      // 앞마당이 화면 밖으로 나갔으면 보는 곳을 앞으로 당긴다
      if (this.spot.y < FIT_BOTTOM) back = this.aim.z;
      else front = this.aim.z;
    }
  }

  // 이만큼 물러서면 꼭 보여야 하는 곳들이 다 화면 안에 드나
  private seesAllFrom(distance: number, withYard: boolean): boolean {
    this.standAt(distance);
    for (const point of MUST_SEE) {
      this.spot.copy(point).project(this.camera);
      const { x, y } = this.spot;
      if (Math.abs(x) > FIT_SIDE || y > FIT_TOP) return false;
    }
    if (!withYard) return true;
    this.spot.copy(FRONT_YARD).project(this.camera);
    return this.spot.y >= FIT_BOTTOM - 0.01;
  }
}
