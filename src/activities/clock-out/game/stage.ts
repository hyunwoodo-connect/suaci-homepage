import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

import { ease } from "@/lib/avatar/motion";

import { BACKDROP } from "./palette";

// 그리는 틀: 렌더러·장면·카메라·빛. 카메라는 걷는 사람 뒤 위에서 앞의 복도를 내려다보며 따라간다

/** 화각과, 세로 화면에서 복도의 두 벽이 다 들어오게 담는 너비(m) */
const FOV = 46,
  FRAME_WIDTH = 5.5;
/** 카메라가 떨어지는 거리의 처음과 끝(m)·내려다보는 각(라디안) */
const NEAREST = 9.5,
  FARTHEST = 14,
  PITCH = 0.86;
/** 빨리 걸을 때 더 벌어지는 화각(도) */
const RUSH_FOV = 7;
/** 걷는 사람보다 이만큼 앞을 본다(m) — 앞의 눈이 먼저 보이게 */
const LOOK_AHEAD = 2.7;
/** 그림자가 드는 네모의 반 크기(m) */
const SHADOW_REACH = 8;

/** 그리는 틀 */
export class Stage {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 60);
  private readonly renderer: THREE.WebGLRenderer;
  private readonly reflection: THREE.Texture;
  private readonly sun = new THREE.DirectionalLight(0xffffff, 1.35);
  /** 카메라가 보는 자리(m) */
  private focus = 0;
  /** 엘리베이터 앞에서 다가가는 정도(0..1) */
  private closeUp = 0;
  private shake = 0;
  /** 빨리 걷는 정도(0..1) — 화각이 살짝 벌어진다 */
  private speed = 0;
  private isRushing = false;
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
    const backdrop = new THREE.Color(BACKDROP);
    this.scene.background = backdrop;
    this.scene.fog = new THREE.Fog(backdrop, 17, 30);
    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    this.reflection = pmrem.fromScene(room, 0.04).texture;
    pmrem.dispose();
    this.scene.environment = this.reflection;
    const sky = new THREE.HemisphereLight(0xffffff, 0xb4bbb7, 1.15);
    const sun = this.sun;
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
      far: 30,
    });
    this.scene.add(sky, sun, sun.target);
    this.resize();
  }

  /** 캔버스 크기에 맞춘다 */
  resize() {
    const width = this.canvas.clientWidth || innerWidth,
      height = this.canvas.clientHeight || innerHeight;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  /** 카메라를 그 자리로 바로 옮긴다(층이 바뀔 때) */
  jumpTo(s: number) {
    this.focus = s;
    this.closeUp = 0;
    this.shake = 0;
    this.speed = 0;
    this.isRushing = false;
    this.camera.fov = FOV;
    this.camera.updateProjectionMatrix();
  }

  /** 화면을 흔든다(0..1) */
  bump(power: number) {
    this.shake = Math.max(this.shake, power);
  }

  /** 빨리 걷는 중인가 */
  rush(isOn: boolean) {
    this.isRushing = isOn;
  }

  /** 걷는 사람(s m)을 따라간다. isArriving 이면 엘리베이터로 다가간다 */
  follow(s: number, isArriving: boolean, dt: number) {
    this.time += dt;
    this.focus += (s - this.focus) * ease(7, dt);
    this.closeUp += (Number(isArriving) - this.closeUp) * ease(4, dt);
    this.shake *= 1 - ease(7, dt);
    const was = this.speed;
    this.speed += (Number(this.isRushing) - was) * ease(8, dt);
    const change = this.speed - was;
    if (Math.abs(change) > 1e-4) {
      this.camera.fov = FOV + RUSH_FOV * this.speed;
      this.camera.updateProjectionMatrix();
    }
    const halfFov = THREE.MathUtils.degToRad(FOV) / 2;
    const wide = FRAME_WIDTH / 2 / (Math.tan(halfFov) * this.camera.aspect);
    const fitted = THREE.MathUtils.clamp(wide, NEAREST, FARTHEST);
    const distance = fitted * (1 - 0.34 * this.closeUp);
    const pitch = PITCH - 0.3 * this.closeUp;
    const ahead = LOOK_AHEAD * (1 - this.closeUp);
    const z = -(this.focus + ahead);
    const phase = this.time * 70,
      jitter = Math.sin(phase) * 0.16 * this.shake;
    const eyeY = Math.sin(pitch) * distance + 0.5,
      eyeZ = z + Math.cos(pitch) * distance;
    const aimX = jitter * 0.4,
      aimY = 0.5 + 0.5 * this.closeUp,
      sunZ = z + 5;
    this.camera.position.set(jitter, eyeY, eyeZ);
    this.camera.lookAt(aimX, aimY, z);
    this.sun.position.set(-3.5, 11, sunZ);
    this.sun.target.position.set(0, 0, z);
  }

  /** 세계의 자리 → 캔버스의 자리(px) */
  project(at: THREE.Vector3): { x: number; y: number } {
    this.spot.copy(at).project(this.camera);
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
}
