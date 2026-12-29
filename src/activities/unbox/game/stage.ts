import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

import { ease } from "@/lib/avatar/motion";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import { rampColor } from "./dusk";
import { BOX_SIZE, TOP_Y } from "./field";
import { WALL } from "./palette";

// 그리는 틀: 렌더러·장면·카메라·빛. 카메라는 상자 앞 위에서 내려다본다 — 상자 윗면이 화면 가운데에 크게,
// 상자 너머에 무릎 꿇은 사람이 우리를 보고, 상자 앞 바닥에 꺼낸 물건이 놓인다

/** 카메라가 보는 곳(상자 윗면의 조금 뒤) · 내려다보는 각(라디안) */
const AIM = new THREE.Vector3(0, 0.56, -0.08),
  PITCH = 0.7;
/** 눕힌 폰: 상자 왼쪽 옆에 앉은 사람과 상자를 나란히 담는다 — 얼굴이 다 보이고 상자가 화면 높이의 절반을 넘는다 */
const WIDE_AIM = new THREE.Vector3(0, 0.57, -0.07),
  WIDE_PITCH = 0.7;
/** 세로 화면 · 가로 화면의 화각 */
const TALL_FOV = 48,
  WIDE_FOV = 36;
/** 상자의 우리 쪽 모서리가 화면 폭의 이만큼을 차지한다 · 위아래로 담을 높이(m): 세로 화면 · 눕힌 폰 */
const BOX_SHARE = 0.73,
  TALL_SPAN = 1.4,
  WIDE_SPAN = 1;
/** 끝 장면: 비스듬히 내려다본다(바닥에 누운 것이 읽힌다) — 그 각 · 보는 곳(누운 몸의 한가운데) · 위아래로 · 옆으로 담을 길이(m) */
const END_PITCH = 0.98,
  END_AIM = new THREE.Vector3(0, 0.1, -0.3),
  END_SPAN = 1.7,
  END_WIDE = 1.55;
/** 머리 장식이 큰 사람에게 물러날 때 한 번에 물러나는 비율 · 가장 멀리 */
const BACK_OFF = 1.03,
  BACK_MOST = 1.5;
/** 낮 → 노을 → 보랏빛 → 밤: 해 · 하늘빛 · 바닥에서 되비치는 빛 · 화면에 곱해 덮는 빛 */
const SUN = [0xfff1dd, 0xff6a2e, 0xc07ae0, 0x8a94e0].map(toColor),
  AIR = [0xfff6ea, 0xff9a6c, 0xb090e6, 0x8088d8].map(toColor),
  BOUNCE = [0xffb48a, 0xd06a78, 0x8a62a8, 0x5a5290].map(toColor),
  VEIL = [0xffffff, 0xffc49a, 0xc79ce6, 0x6c74c2].map(toColor);
/** 사람·상자·물건에 닿는 빛이 낮의 빛깔로 남는 몫(0..1) */
const LIGHT_KEPT = 0.6;
/** 스탠드가 켜졌을 때 그 둘레에 덮는 빛 */
const VEIL_LAMP = new THREE.Color(0xffe6b4);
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
  private readonly sky = new THREE.HemisphereLight(0xfff6ea, 0xffb48a, 1);
  private readonly aim = new THREE.Vector3();
  private pitch = PITCH;
  /** 끝 장면에서 물러날 거리(m) · 머리 장식 때문에 더 물러난 비율 */
  private farDistance = 2;
  private extra = 1;
  /** 화면에 곱해 덮는 저녁 빛 — 빛만으로는 방이 어두워지는 것이 잘 안 보인다 */
  private readonly veil = document.createElement("div");
  private readonly veilColor = new THREE.Color();
  private readonly lampColor = new THREE.Color();
  private veilPaint = "";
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
    const { sun, sky } = this;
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
    Object.assign(this.veil.style, {
      position: "absolute",
      inset: "0",
      pointerEvents: "none",
      mixBlendMode: "multiply",
    });
    canvas.after(this.veil);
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
      span = isWide ? WIDE_SPAN : TALL_SPAN,
      forHeight = span / (2 * slope),
      forBody = END_SPAN / (2 * slope),
      // 누운 사람 양옆의 물건까지 담기게
      forRing = END_WIDE / (2 * slope * aspect);
    this.renderer.setSize(width, height, false);
    this.distance = Math.max(forWidth, forHeight);
    this.farDistance = Math.max(forBody, forRing);
    this.extra = 1;
    const aim = isWide ? WIDE_AIM : AIM;
    this.aim.copy(aim);
    this.pitch = isWide ? WIDE_PITCH : PITCH;
    this.camera.aspect = aspect;
    this.camera.fov = fov;
    this.camera.updateProjectionMatrix();
    this.update(0, false);
  }

  /** 화면을 흔든다(0..1) */
  bump(power: number) {
    if (!REDUCED_MOTION) this.shake = Math.max(this.shake, power);
  }

  /** 머리 꼭대기가 위 판에 가리면 부른다: 조금 물러난다(더 물러날 수 없으면 false) */
  backOff(): boolean {
    if (this.extra >= BACK_MOST) return false;
    this.extra *= BACK_OFF;
    this.update(0, false);
    return true;
  }

  /** 저녁이 온 만큼(level 0..1: 낮 → 노을 → 보랏빛 → 밤)과 스탠드가 켜진 만큼(lamp 0..1, lampAt: 스탠드의 화면 자리 px) —
   * 해가 기울며 빛깔이 바뀌고 방이 어둑해진다. 스탠드가 켜지면 그 둘레만 따뜻하게 남는다 */
  setDusk(level: number, lamp: number, lampAt: { x: number; y: number }) {
    const { sun, sky, veilColor, lampColor } = this,
      sunX = -1.6 - level * 2.4,
      sunY = 4.5 - level * 2.3;
    // 저녁 빛은 방(창·벽·바닥 가장자리)이 말한다 — 사람·상자·물건에 닿는 빛은 조금만 물든다
    rampColor(SUN, level, sun.color).lerp(SUN[0], LIGHT_KEPT);
    sun.intensity = 1.6 - level * 0.45;
    sun.position.set(sunX, sunY, 2.6);
    rampColor(AIR, level, sky.color).lerp(AIR[0], LIGHT_KEPT);
    rampColor(BOUNCE, level, sky.groundColor).lerp(BOUNCE[0], LIGHT_KEPT);
    sky.intensity = 1 - level * 0.2;
    rampColor(VEIL, level, veilColor);
    lampColor.copy(veilColor).lerp(VEIL_LAMP, lamp);
    // 덮는 빛은 화면 가운데(사람·상자·물건)를 비워 두고 가장자리로 갈수록 짙다. 스탠드가 켜지면 그 둘레가 따뜻하다
    const around = `#${veilColor.getHexString()}`,
      warm = `#${lampColor.getHexString()}`,
      x = Math.round(lampAt.x),
      y = Math.round(lampAt.y),
      long = Math.max(this.canvas.clientWidth, this.canvas.clientHeight),
      far = long * 0.4,
      reach = Math.round(far),
      rim = `radial-gradient(ellipse 78% 74% at 50% 56%, transparent 0, transparent 46%, ${around} 100%)`,
      lit = `radial-gradient(circle ${reach}px at ${x}px ${y}px, ${warm} 0, transparent 100%)`,
      paint = lamp > 0.02 ? `${lit}, ${rim}` : rim;
    if (paint === this.veilPaint) return;
    this.veilPaint = paint;
    this.veil.style.background = paint;
  }

  /** 한 프레임. isFar: 끝 장면 — 천장으로 올라가 물건 사이에 누운 사람을 내려다본다 */
  update(dt: number, isFar: boolean) {
    this.time += dt;
    this.shake *= 1 - ease(9, dt);
    const far = Number(isFar);
    this.back += (far - this.back) * ease(3, dt);
    const phase = this.time * 62,
      jitter = Math.sin(phase) * 0.012 * this.shake,
      near = this.distance * this.extra,
      reach = near + (this.farDistance - near) * this.back,
      pitch = this.pitch + (END_PITCH - this.pitch) * this.back,
      up = Math.sin(pitch) * reach,
      out = Math.cos(pitch) * reach;
    this.gaze.lerpVectors(this.aim, END_AIM, this.back);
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
    this.veil.remove();
    this.sun.shadow.map?.dispose();
    this.reflection.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}

/* ─── 내부 ─────────────────────────── */

function toColor(hex: number): THREE.Color {
  return new THREE.Color(hex);
}
