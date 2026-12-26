import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

import { ease } from "@/lib/avatar/motion";

import { BACKDROP, LAMP_GLOW } from "./palette";

// 그리는 틀: 렌더러·장면·카메라·빛. 카메라는 소파를 정면에서 본다 — 알림이 나는 판(z = PLANE_Z)이 화면과 나란해서
// 손가락의 자리(px)와 판 위의 자리(m)가 곧게 맞는다

/** 알림이 나는 판의 z(m) — 폰을 든 손 바로 앞 */
export const PLANE_Z = 0.55;
/** 화각과, 어떤 화면에서도 들어와야 하는 판의 너비·높이(m) */
const FOV = 26,
  MIN_WIDTH = 1.62,
  MIN_HEIGHT = 3.2;
/** 화면 위 단추 줄의 아래 끝(px), 알림이 떨어질 자리와 화면 옆 가장자리 사이(px) — 가장자리 쓸기(뒤로 가기)와 겹치지 않게 */
const HUD_PIXELS = 66,
  EDGE_PIXELS = 48;
/** 떨어질 자리에서 알림의 반너비만큼 더 안쪽으로(m) */
const EDGE_ROOM = 0.06;
/** 화면 아래 끝의 높이(m) — 발밑 바닥이 조금 보인다 */
const BOTTOM = -0.2;
/** 알림이 퍼지는 반너비의 범위(m) */
const REACH_MIN = 0.62,
  REACH_MAX = 1.2;
/** 그림자가 드는 네모의 반 크기(m) */
const SHADOW_REACH = 2.6;
/** 스탠드 불빛의 자리 */
const LAMP_AT = new THREE.Vector3(-0.62, 1.72, 0.1);

/** 그리는 틀 */
export class Stage {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(FOV, 1, 0.5, 40);
  /** 판에서 화면에 들어오는 너비·높이(m)와 알림이 퍼지는 반너비 */
  width = MIN_WIDTH;
  height = MIN_HEIGHT;
  reach = REACH_MIN;
  /** 화면 위 단추 줄의 아래 끝이 판에서 얼마나 높은가(m) — 알림의 꼭대기가 그 밑으로 들어가지 않게 */
  ceiling = MIN_HEIGHT;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly reflection: THREE.Texture;
  private readonly sky = new THREE.HemisphereLight(0xd9d2ff, 0xffb48a, 0.72);
  private readonly sun = new THREE.DirectionalLight(0xfff1e0, 1.25);
  private readonly lamp = new THREE.PointLight(LAMP_GLOW, 2.2, 5, 1.6);
  private readonly dayTint = new THREE.Color(0xd9d2ff);
  private readonly nightTint = new THREE.Color(0x8f8cf0);
  /** 흔들림: 남은 세기와 방향 */
  private shake = 0;
  private shakeX = 0;
  private shakeY = 0;
  /** 순간 다가감(0..1) */
  private punch = 0;
  private time = 0;
  private readonly spot = new THREE.Vector3();

  constructor(private readonly canvas: HTMLCanvasElement) {
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    // 배율을 올리면 그릴 픽셀 수가 제곱으로 는다 — 고해상도 화면도 2 까지만
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(ratio);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    // 잘린 알림의 반쪽을 가리는 데 쓴다
    renderer.localClippingEnabled = true;
    this.renderer = renderer;
    this.scene.background = new THREE.Color(BACKDROP);
    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    this.reflection = pmrem.fromScene(room, 0.04).texture;
    pmrem.dispose();
    this.scene.environment = this.reflection;
    const { sun } = this;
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
      far: 16,
    });
    sun.position.set(-2.2, 5.2, 5);
    sun.target.position.set(0, 0.6, 0);
    this.lamp.position.copy(LAMP_AT);
    this.scene.add(this.sky, sun, sun.target, this.lamp);
    this.resize();
  }

  /** 캔버스 크기에 맞춘다: 판의 가로·세로가 모두 들어오게 물러선다 */
  resize() {
    const pixelsWide = this.canvas.clientWidth || innerWidth,
      pixelsHigh = this.canvas.clientHeight || innerHeight;
    this.renderer.setSize(pixelsWide, pixelsHigh, false);
    const aspect = pixelsWide / pixelsHigh;
    const tall = MIN_WIDTH / aspect;
    this.height = Math.max(MIN_HEIGHT, tall);
    this.width = this.height * aspect;
    const perPixel = this.height / pixelsHigh,
      side = this.width / 2 - EDGE_PIXELS * perPixel - EDGE_ROOM;
    this.reach = THREE.MathUtils.clamp(side, REACH_MIN, REACH_MAX);
    this.ceiling = BOTTOM + this.height - HUD_PIXELS * perPixel;
    this.camera.aspect = aspect;
    this.place();
  }

  /** 화면을 그 방향으로 턱 민다(세기 0..1) */
  bump(power: number, dx: number, dy: number) {
    this.shake = Math.max(this.shake, power);
    this.shakeX = dx;
    this.shakeY = dy;
  }

  /** 순간 다가갔다 돌아온다(0..1) */
  zoom(power: number) {
    this.punch = Math.max(this.punch, power);
  }

  /** 방의 분위기: night 가 1 이면 불을 낮추고 스탠드만 따뜻하게 남는다 */
  setMood(night: number) {
    this.sky.intensity = 0.72 - 0.3 * night;
    this.sky.color.copy(this.dayTint).lerp(this.nightTint, night);
    this.sun.intensity = 1.25 - 0.6 * night;
    this.lamp.intensity = 2.2 + 3.2 * night;
  }

  /** 한 프레임: 흔들림과 다가감을 가라앉힌다 */
  update(dt: number) {
    this.time += dt;
    this.shake *= 1 - ease(9, dt);
    this.punch *= 1 - ease(8, dt);
    this.place();
  }

  /** 캔버스의 자리(px) → 판 위의 자리(m) */
  toField(x: number, y: number, out: { x: number; y: number }) {
    const pixelsWide = this.canvas.clientWidth || 1,
      pixelsHigh = this.canvas.clientHeight || 1;
    out.x = (x / pixelsWide - 0.5) * this.width;
    out.y = BOTTOM + (1 - y / pixelsHigh) * this.height;
  }

  /** 세계의 자리 → 캔버스의 자리(px) */
  project(at: THREE.Vector3): { x: number; y: number } {
    this.spot.copy(at).project(this.camera);
    return {
      x: ((this.spot.x + 1) / 2) * this.canvas.clientWidth,
      y: ((1 - this.spot.y) / 2) * this.canvas.clientHeight,
    };
  }

  /** 지금 그리는 데 든 호출·삼각형 수 */
  get cost(): { calls: number; triangles: number } {
    const { calls, triangles } = this.renderer.info.render;
    return { calls, triangles };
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

  private place() {
    const halfFov = THREE.MathUtils.degToRad(FOV) / 2,
      distance = this.height / 2 / Math.tan(halfFov);
    const phase = this.time * 62,
      swing = Math.cos(phase) * this.shake * 0.05;
    const x = this.shakeX * swing,
      y = BOTTOM + this.height / 2 + this.shakeY * swing,
      z = PLANE_Z + distance * (1 - 0.035 * this.punch);
    this.camera.position.set(x, y, z);
    this.camera.rotation.set(0, 0, 0);
    this.camera.updateProjectionMatrix();
    // 첫 프레임을 그리기 전에도 화면의 자리를 잴 수 있게
    this.camera.updateMatrixWorld();
  }
}
