import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

import { ease } from "@/lib/avatar/motion";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import { SKY_LOW, SKY_MID, SKY_TOP } from "./palette";
import { drawTexture } from "./solid";

// 그리는 틀: 렌더러·장면·카메라·빛. 카메라는 돗자리에 앉은 사람의 등 뒤 낮은 데서 하늘을 올려다본다 —
// 사람의 뒤통수와 뻗은 팔이 화면 아래에, 하늘이 위 3분의 2 에 온다.
// 하늘의 것(별·선·구름·장난감)은 카메라에 매단 한 겹(sky)에 화면의 px 자리로 놓는다 — 손가락이 닿는 자리와 그림이 어긋나지 않는다

/** 카메라: 화각·자리·보는 곳. 끝 장면에서는 위로 올라가 누운 사람과 하늘을 같이 본다 */
const PLAY = { eye: new THREE.Vector3(0, 1.05, 4.6), aim: new THREE.Vector3(0, 3.02, -3.4) },
  REST = { eye: new THREE.Vector3(0, 2.7, 4.5), aim: new THREE.Vector3(0, 1.7, -3.4) };
const FOV_TALL = 56,
  FOV_WIDE = 44;
/** 이 가로세로비부터 가로 화면의 화각으로 바뀌기 시작해, 이 비에서 다 바뀐다 */
const TALL_ASPECT = 0.62,
  WIDE_ASPECT = 1.4;
/** 하늘의 겹이 카메라에서 떨어진 거리(m) — 난간보다 멀고 건너편 건물보다 가깝다 */
const SKY_DEPTH = 9;
/** 그림자가 드는 네모의 반 크기(m) */
const SHADOW_REACH = 4;

/** 그리는 틀 */
export class Stage {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(FOV_TALL, 1, 0.1, 80);
  /** 하늘의 겹: 자식의 자리는 화면 가운데에서 잰 px(x 오른쪽, y 위) */
  readonly sky = new THREE.Group();
  readonly renderer: THREE.WebGLRenderer;
  private readonly reflection: THREE.Texture;
  private readonly backdrop: THREE.Texture;
  private readonly moon = new THREE.DirectionalLight(0xdfe6ff, 1.5);
  private readonly eye = new THREE.Vector3();
  private readonly aim = new THREE.Vector3();
  private readonly spot = new THREE.Vector3();
  private shake = 0;
  /** 끝 장면으로 넘어간 정도(0..1) */
  private rest = 0;
  private time = 0;
  private width = 1;
  private height = 1;

  constructor(private readonly canvas: HTMLCanvasElement) {
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    // 배율을 올리면 그릴 픽셀 수가 제곱으로 는다 — 고해상도 화면도 2 까지만
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(ratio);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer = renderer;
    this.backdrop = drawTexture(4, 256, paintNight);
    this.scene.background = this.backdrop;
    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    this.reflection = pmrem.fromScene(room, 0.04).texture;
    pmrem.dispose();
    this.scene.environment = this.reflection;
    const glow = new THREE.HemisphereLight(0xc9d2ff, 0xffb38a, 1.15);
    const moon = this.moon;
    moon.position.set(-3, 7, 5);
    moon.target.position.set(0, 0, -0.5);
    moon.castShadow = true;
    moon.shadow.mapSize.set(1024, 1024);
    moon.shadow.bias = -0.0006;
    moon.shadow.normalBias = 0.03;
    Object.assign(moon.shadow.camera, {
      left: -SHADOW_REACH,
      right: SHADOW_REACH,
      top: SHADOW_REACH,
      bottom: -SHADOW_REACH,
      near: 1,
      far: 24,
    });
    // 하늘의 것들은 스스로 빛난다 — 달빛이 뒤에서 와도 얼굴이 어둡지 않게 카메라 쪽에서 한 번 더 비춘다
    const face = new THREE.DirectionalLight(0xffffff, 1.1);
    face.position.set(0, 0.4, 1);
    this.camera.add(this.sky, face);
    this.scene.add(glow, moon, moon.target, this.camera);
    this.resize();
    this.update(0, false);
  }

  /** 캔버스 크기에 맞춘다 */
  resize() {
    const width = this.canvas.clientWidth || innerWidth,
      height = this.canvas.clientHeight || innerHeight;
    this.width = width;
    this.height = height;
    this.renderer.setSize(width, height, false);
    const aspect = width / height;
    const along = (aspect - TALL_ASPECT) / (WIDE_ASPECT - TALL_ASPECT),
      wide = THREE.MathUtils.clamp(along, 0, 1);
    this.camera.aspect = aspect;
    this.camera.fov = FOV_TALL + (FOV_WIDE - FOV_TALL) * wide;
    this.camera.updateProjectionMatrix();
    // 하늘의 겹에서 1 은 화면의 1px
    const half = this.camera.fov / 2,
      halfFov = THREE.MathUtils.degToRad(half),
      perPixel = (2 * SKY_DEPTH * Math.tan(halfFov)) / height;
    this.sky.position.set(0, 0, -SKY_DEPTH);
    this.sky.scale.setScalar(perPixel);
  }

  /** 화면을 흔든다(0..1) */
  bump(power: number) {
    if (!REDUCED_MOTION) this.shake = Math.max(this.shake, power);
  }

  /** 한 프레임. isResting: 끝 장면(카메라가 올라가 누운 사람을 본다) */
  update(dt: number, isResting: boolean) {
    this.time += dt;
    this.shake *= 1 - ease(9, dt);
    const goal = Number(isResting);
    this.rest = REDUCED_MOTION ? goal : this.rest + (goal - this.rest) * ease(1.6, dt);
    this.eye.lerpVectors(PLAY.eye, REST.eye, this.rest);
    this.aim.lerpVectors(PLAY.aim, REST.aim, this.rest);
    const phase = this.time * 62,
      jitter = Math.sin(phase) * 0.03 * this.shake;
    this.camera.position.copy(this.eye);
    this.camera.position.y += jitter;
    this.camera.lookAt(this.aim);
    this.camera.updateMatrixWorld(true);
  }

  /** 화면의 자리(px) → 하늘의 겹 안의 자리 */
  toSky(x: number, y: number, out: THREE.Vector3): THREE.Vector3 {
    const right = x - this.width / 2,
      up = this.height / 2 - y;
    return out.set(right, up, 0);
  }

  /** 세계의 자리 → 하늘의 겹 안의 자리(그 자리를 보는 눈길이 겹과 만나는 곳) */
  onSky(world: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 {
    this.spot.copy(world).project(this.camera);
    const right = (this.spot.x * this.width) / 2,
      up = (this.spot.y * this.height) / 2;
    return out.set(right, up, 0);
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }

  /** 치운다 */
  dispose() {
    this.moon.shadow.map?.dispose();
    this.reflection.dispose();
    this.backdrop.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}

/* ─── 내부 ─────────────────────────── */

// 밤하늘: 위는 짙은 남색, 아래로 갈수록 도시 불빛이 번진 보라
function paintNight(pen: CanvasRenderingContext2D) {
  const fade = pen.createLinearGradient(0, 0, 0, 256);
  fade.addColorStop(0, SKY_TOP);
  fade.addColorStop(0.55, SKY_MID);
  fade.addColorStop(0.82, SKY_LOW);
  fade.addColorStop(1, SKY_LOW);
  pen.fillStyle = fade;
  pen.fillRect(0, 0, 4, 256);
}
