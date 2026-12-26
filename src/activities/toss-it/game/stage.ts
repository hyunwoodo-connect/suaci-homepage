import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

import { ease } from "@/lib/avatar/motion";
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
  WIDE = { fov: 40, eye: new THREE.Vector3(0.3, 3.4, 3.6), aim: new THREE.Vector3(0, 0.75, -2.6) };
/** 이 가로세로비부터 가로 화면의 카메라로 바뀌기 시작해, 정사각에서 다 바뀐다 */
const TALL_ASPECT = 0.62,
  WIDE_ASPECT = 1;
/** 그림자가 드는 네모의 반 크기(m) */
const SHADOW_REACH = 7;
/** 카메라가 날아가는 종이를 따라 고개를 돌리는 정도 */
const FOLLOW = 0.07;

/** 그리는 틀 */
export class Stage {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(TALL.fov, 1, 0.1, 60);
  readonly renderer: THREE.WebGLRenderer;
  private readonly reflection: THREE.Texture;
  private readonly sun = new THREE.DirectionalLight(0xfff1dd, 1.5);
  private readonly eye = new THREE.Vector3();
  private readonly aim = new THREE.Vector3();
  private readonly gaze = new THREE.Vector3();
  private readonly spot = new THREE.Vector3();
  private shake = 0;
  /** 다가간 정도(0..1) — 마지막 골에 통 쪽으로 다가간다 */
  private closeUp = 0;
  private time = 0;

  constructor(private readonly canvas: HTMLCanvasElement) {
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    // 배율을 올리면 그릴 픽셀 수가 제곱으로 는다 — 고해상도 화면도 2 까지만
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(ratio);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer = renderer;
    this.scene.background = new THREE.Color(WALL);
    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    this.reflection = pmrem.fromScene(room, 0.04).texture;
    pmrem.dispose();
    this.scene.environment = this.reflection;
    const sky = new THREE.HemisphereLight(0xdfe6ff, 0xff9d7a, 0.95);
    const sun = this.sun;
    sun.position.set(-3.2, 9, 4.5);
    sun.target.position.set(0, 0, -3);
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
    this.gaze.copy(TALL.aim);
    this.resize();
    this.update(0, null, false);
  }

  /** 캔버스 크기에 맞춘다 */
  resize() {
    const width = this.canvas.clientWidth || innerWidth,
      height = this.canvas.clientHeight || innerHeight;
    this.renderer.setSize(width, height, false);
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
      near = 1 - 0.16 * this.closeUp;
    this.camera.position.copy(this.gaze).lerp(this.eye, near);
    this.camera.position.y += jitter;
    this.camera.lookAt(this.gaze);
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
