import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

import { ease } from "@/lib/avatar/motion";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import { WALL } from "./palette";

// 그리는 틀: 렌더러·장면·카메라·빛. 카메라는 러그 앞 위에서 내려다본다 —
// 화면 위쪽에 바닥에 앉은 나와 서랍과 침대, 그 아래 엄지가 닿는 곳에 흩어진 양말

/** 카메라 한 벌: 화각·자리·보는 곳 */
interface View {
  fov: number;
  eye: THREE.Vector3;
  aim: THREE.Vector3;
}

/** 세운 화면과 눕힌 화면 */
const TALL: View = {
    fov: 38,
    eye: new THREE.Vector3(0, 4.6, 7.6),
    aim: new THREE.Vector3(0, 0.4, 0.45),
  },
  WIDE: View = {
    fov: 27,
    eye: new THREE.Vector3(0.75, 3.9, 7),
    aim: new THREE.Vector3(0.75, 0.85, -0.5),
  };
/** 끝 장면: 침대 쪽으로 다가가 본다 */
const REST: View = {
  fov: 40,
  eye: new THREE.Vector3(-0.75, 3.5, 4.5),
  aim: new THREE.Vector3(-0.75, 0.6, -2),
};
/** 이 가로세로비부터 눕힌 화면의 카메라로 바뀌기 시작해, 여기서 다 바뀐다 */
const TALL_ASPECT = 0.7,
  WIDE_ASPECT = 1.5;
/** 그림자가 드는 네모의 반 크기(m) */
const SHADOW_REACH = 4.6;

/** 그리는 틀 */
export class Stage {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(TALL.fov, 1, 0.1, 60);
  readonly renderer: THREE.WebGLRenderer;
  /** 눕힌 화면인가(양말의 줄이 달라진다) */
  isWide = false;
  private readonly reflection: THREE.Texture;
  private readonly sun = new THREE.DirectionalLight(0xffe6c9, 1.35);
  private readonly eye = new THREE.Vector3();
  private readonly aim = new THREE.Vector3();
  private readonly gaze = new THREE.Vector3();
  private readonly spot = new THREE.Vector3();
  private fov = TALL.fov;
  private shake = 0;
  /** 침대 쪽으로 다가간 정도(0..1) */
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
    const sky = new THREE.HemisphereLight(0xfff1e0, 0xffb38a, 1.05);
    const sun = this.sun;
    sun.position.set(-3.4, 8, 5);
    sun.target.position.set(0, 0, -0.4);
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
    this.scene.add(sky, sun, sun.target);
    this.resize();
    this.update(0, false);
  }

  /** 캔버스 크기에 맞춘다 */
  resize() {
    const width = this.canvas.clientWidth || innerWidth,
      height = this.canvas.clientHeight || innerHeight;
    this.renderer.setSize(width, height, false);
    const aspect = width / height;
    const along = (aspect - TALL_ASPECT) / (WIDE_ASPECT - TALL_ASPECT),
      wide = THREE.MathUtils.clamp(along, 0, 1);
    this.isWide = aspect > 1;
    this.camera.aspect = aspect;
    this.fov = TALL.fov + (WIDE.fov - TALL.fov) * wide;
    // 좁은 화면일수록 물러나야 러그의 양옆이 다 들어온다
    const slim = 0.46 / aspect,
      narrow = Math.max(1, slim);
    this.aim.lerpVectors(TALL.aim, WIDE.aim, wide);
    this.eye.lerpVectors(TALL.eye, WIDE.eye, wide).sub(this.aim);
    this.eye.multiplyScalar(narrow).add(this.aim);
    this.camera.updateProjectionMatrix();
  }

  /** 화면을 흔든다(0..1) */
  bump(power: number) {
    if (!REDUCED_MOTION) this.shake = Math.max(this.shake, power);
  }

  /** 한 프레임. isResting: 침대 쪽으로 다가간다(끝 장면) */
  update(dt: number, isResting: boolean) {
    this.time += dt;
    this.shake *= 1 - ease(9, dt);
    const wanted = Number(isResting),
      pull = REDUCED_MOTION ? 1 : ease(2.6, dt);
    this.closeUp += (wanted - this.closeUp) * pull;
    const near = this.closeUp * this.closeUp * (3 - 2 * this.closeUp);
    const phase = this.time * 62,
      jitter = Math.sin(phase) * 0.05 * this.shake;
    this.gaze.lerpVectors(this.aim, REST.aim, near);
    this.camera.position.lerpVectors(this.eye, REST.eye, near);
    this.camera.position.y += jitter;
    const fov = this.fov + (REST.fov - this.fov) * near;
    if (fov !== this.camera.fov) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
    this.camera.lookAt(this.gaze);
    this.camera.updateMatrixWorld();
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
