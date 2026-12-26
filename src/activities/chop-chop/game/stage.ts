import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

import { ease } from "@/lib/avatar/motion";

// 그리는 틀: 렌더러·장면·카메라. 카메라는 그루터기 앞에서 살짝 내려다본다 — 세로 화면은 폭에, 가로 화면은 높이에 맞춰 물러난다.
// 도끼가 내려칠 때의 밀림·흔들림과 끝 장면의 다가가기도 여기서 한다

/** 화각(세로) */
const FOV = 36;
/** 늘 화면에 들어와야 하는 반 너비·반 높이(m) */
const HALF_WIDE = 1.33,
  HALF_TALL = 1.75;
/** 가로로 낮은 화면에서 늘 들어와야 하는 반 높이(m) — 사람이 작아지지 않게 딱 맞춘다 */
const LOW_TALL = 1.32;
/** 보는 자리의 높이·깊이(m)와 내려다보는 각(라디안) */
const AIM_Y = 0.98,
  AIM_Z = 0.35,
  PITCH = 0.17;
/** 세로로 남는 자리의 이만큼은 하늘에 준다 */
const SKY_SHARE = 0.3;
/** 끝 장면: 다가가는 정도와 보는 자리, 내려다보는 각(불 너머로 사람이 보이게 더 위에서) */
const CLOSE_RATE = 0.62,
  CLOSE_Y = 0.78,
  CLOSE_Z = 0.85,
  CLOSE_PITCH = 0.4;
/** 가로로 낮은 화면의 끝 장면: 이미 가까우니 조금만 다가가고, 불이 아래로 잘리지 않게 화덕 쪽 낮은 데를 본다 */
const LOW_CLOSE_RATE = 0.86,
  LOW_CLOSE_Y = 0.6,
  LOW_CLOSE_Z = 1.25,
  LOW_CLOSE_PITCH = 0.52;

/** 그리는 틀 */
export class Stage {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(FOV, 1, 0.5, 120);
  readonly renderer: THREE.WebGLRenderer;
  private readonly reflection: THREE.Texture;
  /** 밀림(m, 방향 있음)·흔들림(0..1)·끝 장면으로 다가간 정도(0..1) */
  private readonly push = new THREE.Vector2();
  private shake = 0;
  private close = 0;
  private closeGoal = 0;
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
    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    this.reflection = pmrem.fromScene(room, 0.04).texture;
    pmrem.dispose();
    this.scene.environment = this.reflection;
    this.scene.add(this.camera);
    this.resize();
  }

  /** 가로로 낮은 화면인가(안내 글의 자리를 옮긴다) */
  get isLow(): boolean {
    return this.camera.aspect > 1.3;
  }

  /** 캔버스 크기에 맞춘다 */
  resize() {
    const width = this.canvas.clientWidth || innerWidth,
      height = this.canvas.clientHeight || innerHeight;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.place();
  }

  /** 도끼가 내려친 쪽으로 화면을 민다(side: -1 왼쪽·1 오른쪽, power: 0..1) */
  jolt(side: number, power: number) {
    const aside = side * 0.07 * power,
      down = -0.05 * power,
      punch = power * 0.5;
    this.push.set(aside, down);
    this.punch = Math.max(this.punch, punch);
  }

  /** 화면을 흔든다(0..1) */
  bump(power: number) {
    this.shake = Math.max(this.shake, power);
  }

  /** 끝 장면으로 다가간다(0..1). isNow 면 바로 */
  closeIn(amount: number, isNow = false) {
    this.closeGoal = amount;
    if (isNow) this.close = amount;
  }

  /** 한 프레임 */
  update(dt: number) {
    this.time += dt;
    const kept = 1 - ease(13, dt);
    this.push.multiplyScalar(kept);
    this.shake *= 1 - ease(8, dt);
    this.punch *= 1 - ease(10, dt);
    this.close += (this.closeGoal - this.close) * ease(2.6, dt);
    this.place();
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
    this.reflection.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }

  /* ─── 내부 ─────────────────────────── */

  // 화면 비율에 맞춰 물러나고, 밀림·흔들림·다가가기를 얹는다
  private place() {
    const { camera, close } = this;
    const halfFov = THREE.MathUtils.degToRad(FOV) / 2,
      slope = Math.tan(halfFov);
    const byWidth = HALF_WIDE / (slope * camera.aspect),
      byHeight = LOW_TALL / slope,
      far = Math.max(byWidth, byHeight);
    // 세로로 긴 화면은 위아래가 남는다 — 그루터기를 화면 가운데보다 조금 아래에 두고 남는 자리를 하늘에 준다
    const room = far * slope - HALF_TALL,
      spare = Math.max(0, room),
      lift = spare * SKY_SHARE;
    const { isLow } = this;
    const closeRate = isLow ? LOW_CLOSE_RATE : CLOSE_RATE,
      closeY = isLow ? LOW_CLOSE_Y : CLOSE_Y,
      closeZ = isLow ? LOW_CLOSE_Z : CLOSE_Z,
      closePitch = isLow ? LOW_CLOSE_PITCH : CLOSE_PITCH;
    const distance = far * (1 - (1 - closeRate) * close) * (1 - this.punch * 0.035);
    const aimY = AIM_Y + lift + (closeY - AIM_Y - lift) * close,
      aimZ = AIM_Z + (closeZ - AIM_Z) * close;
    const phase = this.time * 62,
      wobble = Math.sin(phase) * 0.05 * this.shake;
    const x = this.push.x + wobble,
      y = aimY + this.push.y,
      pitch = PITCH + (closePitch - PITCH) * close,
      eyeY = y + Math.sin(pitch) * distance,
      eyeZ = aimZ + Math.cos(pitch) * distance;
    camera.position.set(x, eyeY, eyeZ);
    camera.lookAt(x, y, aimZ);
  }
}
