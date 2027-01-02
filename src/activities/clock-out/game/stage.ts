import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";
import { isPcScreen } from "@/lib/game-kit/dom";
import { BaseStage } from "@/lib/game-kit/stage";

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
/** PC: 아래 가운데의 안내가 사람을 덮지 않게 조금 더 물러서서 덜 앞을 본다(m) */
const PC_NEAREST = 10.4,
  PC_AHEAD = 2;
/** 그림자가 드는 네모의 반 크기(m) */
const SHADOW_REACH = 8;

/** 그리는 틀 */
export class Stage extends BaseStage {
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
  /** PC 화면인가 */
  isPc = false;

  constructor(canvas: HTMLCanvasElement) {
    const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 60);
    super(canvas, camera);
    const backdrop = new THREE.Color(BACKDROP);
    this.scene.background = backdrop;
    this.scene.fog = new THREE.Fog(backdrop, 17, 30);
    this.reflect();
    const sky = new THREE.HemisphereLight(0xffffff, 0xb4bbb7, 1.15);
    const sun = this.sun;
    this.shade(sun, { reach: SHADOW_REACH });
    this.scene.add(sky, sun, sun.target);
    this.resize();
  }

  /** 캔버스 크기에 맞춘다 */
  resize() {
    const { width, height } = this.fitCanvas();
    this.isPc = isPcScreen(this.canvas);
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
    const nearest = this.isPc ? PC_NEAREST : NEAREST,
      fitted = THREE.MathUtils.clamp(wide, nearest, FARTHEST);
    const distance = fitted * (1 - 0.34 * this.closeUp);
    const pitch = PITCH - 0.3 * this.closeUp;
    const ahead = (this.isPc ? PC_AHEAD : LOOK_AHEAD) * (1 - this.closeUp);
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
}
