import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

import { ease } from "@/lib/avatar/motion";

import { BACKDROP } from "./palette";

// 그리는 틀: 렌더러·장면·카메라·빛. 카메라는 금고 앞에 서서 움직이지 않는다 — 떨어지는 자리를 눈으로 재려면 화면이 가만히 있어야 한다

/** 화각(좁아서 옆에서 본 그림처럼 납작하다 — 가로 자리가 헷갈리지 않는다) */
const FOV = 26;
/** 꼭 보여야 하는 너비와 높이(m), 보는 가운데의 높이(m) */
const FRAME_WIDTH = 4.4,
  FRAME_HEIGHT = 8.9,
  CENTER_Y = 3.05;
/** 누운 화면은 높이가 모자라 사람이 콩알만 해진다 — 꼭대기를 조금 잘라 크게 본다(바닥의 그림자가 먼저 알려 준다) */
const WIDE_HEIGHT = 6.2,
  WIDE_CENTER_Y = 2.55;
/** 카메라가 가운데보다 높이 있는 만큼(m) — 살짝 내려다봐야 바닥의 그림자가 보인다 */
const EYE_ABOVE = 1.25;
/** 그림자가 드는 네모의 반 크기(m) */
const SHADOW_REACH = 3.4;

/** 그리는 틀 */
export class Stage {
  private centerY = CENTER_Y;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(FOV, 1, 1, 80);
  readonly renderer: THREE.WebGLRenderer;
  private readonly reflection: THREE.Texture;
  private readonly sun = new THREE.DirectionalLight("#ffffff", 1.5);
  private distance = 18;
  /** 흔들림(아래로 쿵)과 당김(금화를 받은 순간 살짝 다가간다) */
  private shake = 0;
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
    this.renderer = renderer;
    this.scene.background = new THREE.Color(BACKDROP);
    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    this.reflection = pmrem.fromScene(room, 0.04).texture;
    pmrem.dispose();
    this.scene.environment = this.reflection;
    const sky = new THREE.HemisphereLight("#ffffff", "#8e97ff", 1.25);
    const sun = this.sun;
    sun.position.set(-2.2, 9, 6);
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
      far: 24,
    });
    sun.target.position.set(0, 0.8, 0);
    this.scene.add(sky, sun, sun.target);
    this.resize();
  }

  /** 캔버스 크기에 맞춘다: 좁은 화면은 너비에, 넓은 화면은 높이에 맞춰 물러선다 */
  resize() {
    const width = this.canvas.clientWidth || innerWidth,
      height = this.canvas.clientHeight || innerHeight;
    this.renderer.setSize(width, height, false);
    const aspect = width / height;
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    const halfFov = THREE.MathUtils.degToRad(FOV) / 2,
      slope = Math.tan(halfFov);
    const isWide = aspect > 1,
      frameHeight = isWide ? WIDE_HEIGHT : FRAME_HEIGHT;
    this.centerY = isWide ? WIDE_CENTER_Y : CENTER_Y;
    const forWidth = FRAME_WIDTH / 2 / (slope * aspect),
      forHeight = frameHeight / 2 / slope;
    this.distance = Math.max(forWidth, forHeight);
    this.place(0);
  }

  /** 받는 자리(z=0)에서 화면 1px 이 몇 m 인가 — 손가락이 민 만큼 그대로 움직이게 한다 */
  get metersPerPixel(): number {
    const halfFov = THREE.MathUtils.degToRad(FOV) / 2;
    const tall = 2 * this.distance * Math.tan(halfFov);
    return tall / (this.canvas.clientHeight || innerHeight);
  }

  /** 화면을 아래로 쿵 흔든다(0..1) */
  bump(power: number) {
    this.shake = Math.max(this.shake, power);
  }

  /** 살짝 다가갔다 돌아온다(0..1) */
  zoom(power: number) {
    this.punch = Math.max(this.punch, power);
  }

  /** 흔들림과 당김을 가라앉힌다 */
  update(dt: number) {
    this.time += dt;
    this.shake *= 1 - ease(9, dt);
    this.punch *= 1 - ease(7, dt);
    this.place(dt);
  }

  /** 세계의 자리 → 캔버스의 자리(px) */
  project(x: number, y: number): { x: number; y: number } {
    this.spot.set(x, y, 0).project(this.camera);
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
    this.reflection.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }

  /* ─── 내부 ─────────────────────────── */

  private place(dt: number) {
    const phase = this.time * 46,
      wave = Math.sin(phase),
      drop = Math.abs(wave) * 0.2 * this.shake,
      near = this.distance * (1 - 0.035 * this.punch);
    const settle = dt > 0 ? -drop : 0;
    const eyeY = this.centerY + EYE_ABOVE + settle,
      aimY = this.centerY + settle * 0.6;
    this.camera.position.set(0, eyeY, near);
    this.camera.lookAt(0, aimY, 0);
  }
}
