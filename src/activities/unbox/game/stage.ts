import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

import { ease } from "@/lib/avatar/motion";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import { BOX_SIZE, TOP_Y } from "./field";
import { WALL } from "./palette";

// 그리는 틀: 렌더러·장면·카메라·빛. 카메라는 상자 앞 위에서 내려다본다 — 상자 윗면이 화면 가운데에 크게,
// 상자 너머에 무릎 꿇은 사람이 우리를 보고, 상자 앞 바닥에 꺼낸 물건이 놓인다

/** 카메라가 보는 곳(상자 윗면의 조금 뒤) · 내려다보는 각(라디안) */
const AIM = new THREE.Vector3(0, 0.5, -0.08),
  PITCH = 0.7;
/** 세로 화면 · 가로 화면의 화각 */
const TALL_FOV = 48,
  WIDE_FOV = 36;
/** 상자의 우리 쪽 모서리가 화면 폭의 이만큼을 차지한다 · 위아래로 담을 높이(m) */
const BOX_SHARE = 0.73,
  TALL_SPAN = 1.55;
/** 끝 장면에서 카메라가 물러나는 비율 · 그때 보는 곳(사람의 가슴 앞 — 얼굴과 발치의 물건이 같이 담긴다) */
const PULL_BACK = 0.04,
  FAR_AIM = new THREE.Vector3(0, 0.5, -0.3);
/** 그림자가 드는 네모의 반 크기(m) */
const SHADOW_REACH = 2.4;

const UP = new THREE.Vector3(0, 1, 0);

/** 그리는 틀 */
export class Stage {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(TALL_FOV, 1, 0.1, 30);
  readonly renderer: THREE.WebGLRenderer;
  private readonly reflection: THREE.Texture;
  private readonly sun = new THREE.DirectionalLight(0xfff1dd, 1.6);
  private readonly ray = new THREE.Raycaster();
  private readonly top = new THREE.Plane(UP, -TOP_Y);
  private readonly pointer = new THREE.Vector2();
  private readonly hit = new THREE.Vector3();
  private readonly spot = new THREE.Vector3();
  private readonly gaze = new THREE.Vector3();
  private distance = 2;
  private shake = 0;
  private back = 0;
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
    const sky = new THREE.HemisphereLight(0xfff6ea, 0xffb48a, 1);
    const { sun } = this;
    sun.position.set(-1.6, 4.5, 2.6);
    sun.target.position.set(0, 0, -0.2);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.02;
    Object.assign(sun.shadow.camera, {
      left: -SHADOW_REACH,
      right: SHADOW_REACH,
      top: SHADOW_REACH,
      bottom: -SHADOW_REACH,
      near: 0.5,
      far: 12,
    });
    this.scene.add(sky, sun, sun.target);
    this.resize();
    this.update(0, false);
  }

  /** 캔버스 크기에 맞춘다: 좁은 화면은 상자의 폭에, 낮은 화면은 사람의 키에 맞춰 물러난다 */
  resize() {
    const width = this.canvas.clientWidth || innerWidth,
      height = this.canvas.clientHeight || innerHeight,
      aspect = width / height,
      isWide = aspect > 1,
      fov = isWide ? WIDE_FOV : TALL_FOV,
      half = THREE.MathUtils.degToRad(fov) / 2,
      slope = Math.tan(half),
      // 우리 쪽 모서리는 보는 곳보다 가까워 더 크게 보인다 — 그만큼 더 물러난다
      nearer = (BOX_SIZE / 2) * Math.cos(PITCH),
      forWidth = BOX_SIZE / (2 * slope * aspect * BOX_SHARE) + nearer,
      forHeight = TALL_SPAN / (2 * slope);
    this.renderer.setSize(width, height, false);
    this.distance = Math.max(forWidth, forHeight);
    this.camera.aspect = aspect;
    this.camera.fov = fov;
    this.camera.updateProjectionMatrix();
    this.update(0, false);
  }

  /** 화면을 흔든다(0..1) */
  bump(power: number) {
    if (!REDUCED_MOTION) this.shake = Math.max(this.shake, power);
  }

  /** 한 프레임. isFar: 끝 장면 — 물러나서 물건에 둘러싸인 사람을 다 담는다 */
  update(dt: number, isFar: boolean) {
    this.time += dt;
    this.shake *= 1 - ease(9, dt);
    const far = Number(isFar);
    this.back += (far - this.back) * ease(3, dt);
    const phase = this.time * 62,
      jitter = Math.sin(phase) * 0.012 * this.shake,
      reach = this.distance * (1 + PULL_BACK * this.back),
      up = Math.sin(PITCH) * reach,
      out = Math.cos(PITCH) * reach;
    this.gaze.lerpVectors(AIM, FAR_AIM, this.back);
    this.camera.position.copy(this.gaze);
    this.camera.position.x += jitter;
    this.camera.position.y += up;
    this.camera.position.z += out;
    this.camera.lookAt(this.gaze);
    this.camera.updateMatrixWorld();
  }

  /** 화면의 자리(px) → 상자 윗면 높이의 무대 자리. 하늘을 가리키면 null. 돌려주는 벡터는 다음 부름에 덮인다 */
  onTop(clientX: number, clientY: number): THREE.Vector3 | null {
    const box = this.canvas.getBoundingClientRect(),
      x = ((clientX - box.left) / box.width) * 2 - 1,
      y = 1 - ((clientY - box.top) / box.height) * 2;
    this.pointer.set(x, y);
    this.ray.setFromCamera(this.pointer, this.camera);
    return this.ray.ray.intersectPlane(this.top, this.hit);
  }

  /** 무대의 자리 → 캔버스의 자리(px) */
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
