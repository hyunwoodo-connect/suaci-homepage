import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";
import { isPcScreen } from "@/lib/game-kit/dom";
import { BaseStage } from "@/lib/game-kit/stage";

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
/** PC 화면: 꼭대기는 그대로 두고 바닥을 더 보인다 — 아래 가운데의 큰 안내가 발을 덮지 않는다 */
const PC_HEIGHT = 6.5,
  PC_CENTER_Y = 2.4;
/** 카메라가 가운데보다 높이 있는 만큼(m) — 살짝 내려다봐야 바닥의 그림자가 보인다 */
const EYE_ABOVE = 1.25;
/** 그림자가 드는 네모의 반 크기(m) */
const SHADOW_REACH = 3.4;

/** 그리는 틀 */
export class Stage extends BaseStage {
  private centerY = CENTER_Y;
  private readonly sun = new THREE.DirectionalLight("#ffffff", 1.5);
  private distance = 18;
  /** 흔들림(아래로 쿵)과 당김(금화를 받은 순간 살짝 다가간다) */
  private shake = 0;
  private punch = 0;
  private time = 0;

  constructor(canvas: HTMLCanvasElement) {
    const camera = new THREE.PerspectiveCamera(FOV, 1, 1, 80);
    super(canvas, camera);
    this.scene.background = new THREE.Color(BACKDROP);
    this.reflect();
    const sky = new THREE.HemisphereLight("#ffffff", "#8e97ff", 1.25);
    const sun = this.sun;
    sun.position.set(-2.2, 9, 6);
    this.shade(sun, { reach: SHADOW_REACH, far: 24 });
    sun.target.position.set(0, 0.8, 0);
    this.scene.add(sky, sun, sun.target);
    this.resize();
  }

  /** 캔버스 크기에 맞춘다: 좁은 화면은 너비에, 넓은 화면은 높이에 맞춰 물러선다 */
  resize() {
    const { width, height } = this.fitCanvas();
    const aspect = width / height;
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    const halfFov = THREE.MathUtils.degToRad(FOV) / 2,
      slope = Math.tan(halfFov);
    const isWide = aspect > 1,
      isPc = isPcScreen(this.canvas),
      wideHeight = isPc ? PC_HEIGHT : WIDE_HEIGHT,
      wideCenter = isPc ? PC_CENTER_Y : WIDE_CENTER_Y,
      frameHeight = isWide ? wideHeight : FRAME_HEIGHT;
    this.centerY = isWide ? wideCenter : CENTER_Y;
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
