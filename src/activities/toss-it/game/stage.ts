import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";
import { isPcScreen } from "@/lib/game-kit/dom";
import { BaseStage } from "@/lib/game-kit/stage";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import { WALL } from "./palette";

// 그리는 틀: 렌더러·장면·카메라·빛. 카메라는 앉은 사람의 오른쪽 어깨 뒤 위에서 휴지통 쪽을 내려다본다 —
// 사람은 화면 아래 왼쪽, 통은 가운데 위. 세로 화면은 더 넓은 화각으로 선풍기까지 담는다

/** 세로 화면과 가로 화면의 카메라(화각·자리·보는 곳) */
const TALL = {
    fov: 50,
    eye: new THREE.Vector3(0.2, 4.2, 4.2),
    aim: new THREE.Vector3(0, 0.8, -2.8),
  },
  WIDE = { fov: 42, eye: new THREE.Vector3(0.3, 3.7, 4), aim: new THREE.Vector3(0, 1.05, -2.6) };
/** 이 가로세로비부터 가로 화면의 카메라로 바뀌기 시작해, 정사각에서 다 바뀐다 */
const TALL_ASPECT = 0.62,
  WIDE_ASPECT = 1;
/** 그림자가 드는 네모의 반 크기(m) */
const SHADOW_REACH = 7;
/** 카메라가 날아가는 종이를 따라 고개를 돌리는 정도 */
const FOLLOW = 0.07;

/** 마지막 골에 통 쪽으로 다가가는 정도(거리의 비율). PC 는 사람이 화면 아래에 걸리므로 덜 다가가고 이만큼(m) 아래를 본다 */
const CLOSER = 0.16,
  PC_CLOSER = 0.1,
  PC_SINK = 0.45;

/** 그리는 틀 */
export class Stage extends BaseStage {
  private readonly sun = new THREE.DirectionalLight(0xfff1dd, 1.5);
  private readonly eye = new THREE.Vector3();
  private readonly aim = new THREE.Vector3();
  private readonly gaze = new THREE.Vector3();
  private shake = 0;
  /** 다가간 정도(0..1) — 마지막 골에 통 쪽으로 다가간다 */
  private closeUp = 0;
  private isPc = false;
  private time = 0;

  constructor(canvas: HTMLCanvasElement) {
    const camera = new THREE.PerspectiveCamera(TALL.fov, 1, 0.1, 60);
    super(canvas, camera);
    this.scene.background = new THREE.Color(WALL);
    this.reflect();
    const sky = new THREE.HemisphereLight(0xdfe6ff, 0xff9d7a, 0.95);
    const sun = this.sun;
    sun.position.set(-3.2, 9, 4.5);
    sun.target.position.set(0, 0, -3);
    this.shade(sun, { reach: SHADOW_REACH });
    this.scene.add(sky, sun, sun.target);
    this.gaze.copy(TALL.aim);
    this.resize();
    this.update(0, null, false);
  }

  /** 캔버스 크기에 맞춘다 */
  resize() {
    const { width, height } = this.fitCanvas();
    this.isPc = isPcScreen(this.canvas);
    const aspect = width / height;
    const along = (aspect - TALL_ASPECT) / (WIDE_ASPECT - TALL_ASPECT),
      wide = THREE.MathUtils.clamp(along, 0, 1);
    this.camera.aspect = aspect;
    this.camera.fov = TALL.fov + (WIDE.fov - TALL.fov) * wide;
    this.eye.lerpVectors(TALL.eye, WIDE.eye, wide);
    this.aim.lerpVectors(TALL.aim, WIDE.aim, wide);
    this.camera.updateProjectionMatrix();
  }

  /** 화면을 흔든다(0..1) */
  bump(power: number) {
    if (!REDUCED_MOTION) this.shake = Math.max(this.shake, power);
  }

  /** 한 프레임. watch: 눈으로 따라갈 것(날아가는 종이, 없으면 null). isClosing: 통 쪽으로 다가간다 */
  update(dt: number, watch: THREE.Vector3 | null, isClosing: boolean) {
    this.time += dt;
    this.shake *= 1 - ease(9, dt);
    const closing = REDUCED_MOTION ? 0 : Number(isClosing);
    this.closeUp += (closing - this.closeUp) * ease(3, dt);
    this.spot.copy(this.aim);
    if (watch && !REDUCED_MOTION) this.spot.lerp(watch, FOLLOW);
    const pull = ease(5, dt);
    this.gaze.lerp(this.spot, pull);
    const phase = this.time * 62,
      jitter = Math.sin(phase) * 0.07 * this.shake,
      near = 1 - (this.isPc ? PC_CLOSER : CLOSER) * this.closeUp,
      sink = this.isPc ? PC_SINK * this.closeUp : 0,
      lookY = this.gaze.y - sink;
    this.camera.position.copy(this.gaze).lerp(this.eye, near);
    this.camera.position.y += jitter;
    this.camera.lookAt(this.gaze.x, lookY, this.gaze.z);
  }
}
