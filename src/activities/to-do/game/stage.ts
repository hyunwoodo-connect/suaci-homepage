import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";

import { BACKDROP } from "./palette";
import { CEILING, HALF_WIDTH } from "./rules";

// 그리는 틀: 렌더러·장면·카메라·빛. 카메라는 벽을 정면에서 보고, 큰일이 나면 맞은 쪽으로 밀린다

/** 화각 — 좁게 잡아야 벽 위의 공이 판정 그대로 보인다 */
const FOV = 20;
/** 화면에 다 들어와야 하는 네모(m): 폭, 위와 아래 */
const FRAME_WIDTH = HALF_WIDTH * 2 + 0.2,
  FRAME_TOP = CEILING + 0.62,
  FRAME_BOTTOM = -0.62;
/** 낮고 넓은 화면은 위아래 여백을 줄여 사람과 벽을 키운다 */
const LOW_TOP = CEILING + 0.2,
  LOW_BOTTOM = -0.3;
/** 이보다 낮으면(px) 낮은 화면이다 */
const LOW_HEIGHT = 520;
/** 카메라가 정면보다 조금 위에 있다(m) — 바닥에 쌓인 종이가 보인다 */
const RAISE = 2.2;

/** 그리는 틀 */
export class Stage {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(FOV, 1, 1, 80);
  readonly renderer: THREE.WebGLRenderer;
  private readonly sun = new THREE.DirectionalLight(0xfff1dd, 1.9);
  private distance = 23;
  private middle = 3.5;
  /** 흔들림: 밀린 자리와 그 빠르기(용수철로 돌아온다) */
  private readonly push = new THREE.Vector2();
  private readonly pushSpeed = new THREE.Vector2();
  /** 다가가는 정도(0..1)와 그 자리 */
  private zoom = 0;
  private readonly subject = new THREE.Vector3();
  private readonly spot = new THREE.Vector3();

  constructor(private readonly canvas: HTMLCanvasElement) {
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    // 배율을 올리면 그릴 픽셀 수가 제곱으로 는다 — 고해상도 화면도 2 까지만
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(ratio);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer = renderer;
    this.scene.background = new THREE.Color(BACKDROP);
    const sky = new THREE.HemisphereLight(0xffffff, 0x6f7cff, 1.5);
    const { sun } = this;
    sun.position.set(-3.4, 9.5, 11);
    sun.target.position.set(0, 3.2, 0);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.02;
    sun.shadow.radius = 3;
    Object.assign(sun.shadow.camera, {
      left: -3.4,
      right: 3.4,
      top: 4.6,
      bottom: -4.6,
      near: 2,
      far: 26,
    });
    this.scene.add(sky, sun, sun.target);
    this.resize();
  }

  /** 가로로 눕힌 폰처럼 낮은 화면인가 */
  get isLow(): boolean {
    return this.canvas.clientHeight < LOW_HEIGHT;
  }

  /** 화면의 1px 이 벽에서 몇 m 인가 — 끌어서 옮기는 길이를 재는 데 쓴다 */
  get metersPerPixel(): number {
    const halfFov = THREE.MathUtils.degToRad(FOV) / 2,
      tall = 2 * this.distance * Math.tan(halfFov),
      height = this.canvas.clientHeight || innerHeight;
    return tall / height;
  }

  /** 캔버스 크기에 맞춘다 */
  resize() {
    const width = this.canvas.clientWidth || innerWidth,
      height = this.canvas.clientHeight || innerHeight;
    this.renderer.setSize(width, height, false);
    const { camera } = this;
    camera.aspect = width / height;
    const isLow = height < LOW_HEIGHT,
      top = isLow ? LOW_TOP : FRAME_TOP,
      bottom = isLow ? LOW_BOTTOM : FRAME_BOTTOM;
    const halfFov = THREE.MathUtils.degToRad(FOV) / 2,
      slope = Math.tan(halfFov);
    const forHeight = (top - bottom) / 2 / slope,
      forWidth = FRAME_WIDTH / 2 / (slope * camera.aspect);
    this.distance = Math.max(forHeight, forWidth);
    this.middle = (top + bottom) / 2;
    camera.updateProjectionMatrix();
    this.update(0, null);
  }

  /** 화면을 (x, y) 쪽으로 민다(m) — 맞은 쪽으로 밀렸다가 돌아온다 */
  bump(x: number, y: number) {
    this.pushSpeed.x += x * 60;
    this.pushSpeed.y += y * 60;
  }

  /** at 으로 다가간다(null 이면 제자리로) */
  update(dt: number, at: { x: number; y: number } | null) {
    const { push, pushSpeed } = this;
    pushSpeed.x += (-420 * push.x - 26 * pushSpeed.x) * dt;
    pushSpeed.y += (-420 * push.y - 26 * pushSpeed.y) * dt;
    push.addScaledVector(pushSpeed, dt);
    const rate = at ? 6 : 3.5;
    this.zoom += (Number(at !== null) - this.zoom) * ease(rate, dt);
    if (at) this.subject.set(at.x, at.y, 0);
    const lean = this.zoom * 0.2;
    const x = this.subject.x * lean + push.x,
      y = this.middle + (this.subject.y - this.middle) * lean + push.y;
    const distance = this.distance * (1 - 0.1 * this.zoom);
    const eye = y + RAISE;
    this.camera.position.set(x, eye, distance);
    this.camera.lookAt(x, y, 0);
  }

  /** 세계의 자리 → 캔버스의 자리(px) */
  project(x: number, y: number, z: number): { x: number; y: number } {
    this.spot.set(x, y, z).project(this.camera);
    return {
      x: ((this.spot.x + 1) / 2) * this.canvas.clientWidth,
      y: ((1 - this.spot.y) / 2) * this.canvas.clientHeight,
    };
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }

  /** 치운다 */
  dispose() {
    this.sun.shadow.map?.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}
