import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

import { ease } from "@/lib/avatar/motion";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

// 그리는 틀: 렌더러·장면·카메라·빛. 카메라는 통로의 옆(+x)에 서서 아바타와 미는 차, 빈 칸을 한 화면에 담고 따라간다 —
// 통로는 화면을 왼쪽에서 오른쪽으로 가로지른다. 세운 폰도 눕힌 폰도 옆에서 본다 — 세운 폰은 폭이 좁아 멀리 물러서서 본다

/**
 * 옆에서 보는 자리(아바타의 발밑에서): 통로에서 떨어진 거리(보여 줄 길이의 배수와 그 범위) ·
 * 아바타보다 뒤에 서는 정도(거리의 배수, 음수면 앞) · 통로 쪽으로 튼 각 · 눈높이(거리의 배수 + m) · 보는 높이 · 화각
 */
interface Side {
  perSpan: number;
  least: number;
  most: number;
  behind: number;
  yaw: number;
  rise: number;
  lift: number;
  aimY: number;
  fov: number;
}
const WIDE: Side = { perSpan: 0.8, least: 7.6, most: 9.5, behind: -0.16, yaw: 0.27, rise: 0.3, lift: 0.9, aimY: 1.55, fov: 40 }; // prettier-ignore
/**
 * 세운 폰의 옆모습(아바타의 발밑에서): 화각 · 아바타 뒤와 빈 칸 끝 너머로 더 담는 길이(m) · 통로에서 떨어지는 거리의 범위 ·
 * 아바타 쪽으로 살짝 물러선 각(가까운 아바타가 크고, 통로가 오른쪽 위로 뻗는다) · 눈높이(거리의 배수 + m) · 보는 높이
 */
const TALL = { fov: 50, back: 1, front: 0.2, least: 11.6, most: 17, behind: 0.25, rise: 0.3, lift: 0.4, aimY: 4.4 }; // prettier-ignore
/** 다 깬 뒤: 내 차 곁에서 손 흔드는 아바타를 앞 옆에서 본다(아바타의 발밑에서). 세운 폰은 폭이 좁아 이 배수만큼 물러선다 */
const FINALE_EYE = new THREE.Vector3(4.4, 2.5, -4.4),
  FINALE_AIM = new THREE.Vector3(0, 1.7, 0),
  FINALE_TALL = 1.35;
/** 해가 뜬 곳과 비추는 곳(아바타의 발밑에서) */
const SUN_FROM = new THREE.Vector3(6.5, 13, 5.5),
  SUN_AT = new THREE.Vector3(0, 0, -3);
/** 그림자가 드는 네모의 반 크기(m) */
const SHADOW_REACH = 15;

/** 하늘과 빛: 바탕 · 하늘빛 · 땅빛 · 햇빛 · 햇빛의 세기 */
interface Mood {
  sky: string;
  above: string;
  below: string;
  sun: string;
  power: number;
}
/** 월요일의 낮에서 금요일의 노을까지 — 날이 갈수록 저문다 */
const MOODS: readonly Mood[] = [
  { sky: "#cdeffa", above: "#f4f8ff", below: "#ffd9b8", sun: "#fff4e2", power: 1.35 },
  { sky: "#bfe3ff", above: "#eef4ff", below: "#ffd2b0", sun: "#fff0d6", power: 1.3 },
  { sky: "#ffe3b3", above: "#fff1d9", below: "#ffc59e", sun: "#ffdca8", power: 1.25 },
  { sky: "#aeb7dc", above: "#d5dbf5", below: "#b9a8d0", sun: "#dfe4ff", power: 0.8 },
  { sky: "#ffab8e", above: "#ffd3c2", below: "#c79be0", sun: "#ffb37a", power: 1.15 },
];

/** 그리는 틀 */
export class Stage {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(TALL.fov, 1, 0.5, 160);
  readonly renderer: THREE.WebGLRenderer;
  private readonly reflection: THREE.Texture;
  private readonly sky = new THREE.HemisphereLight(0xf4f1ff, 0xffc9a8, 0.8);
  private readonly sun = new THREE.DirectionalLight(0xfff4e2, 1.35);
  private readonly eye = new THREE.Vector3();
  private readonly aim = new THREE.Vector3();
  private readonly wantEye = new THREE.Vector3();
  private readonly wantAim = new THREE.Vector3();
  private readonly spot = new THREE.Vector3();
  private readonly backdrop = new THREE.Color();
  private hasView = false;
  private shake = 0;
  private time = 0;

  constructor(private readonly canvas: HTMLCanvasElement) {
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    // 배율을 올리면 그릴 픽셀 수가 제곱으로 는다 — 고해상도 화면도 2 까지만
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(ratio);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer = renderer;
    this.scene.background = this.backdrop;
    this.scene.fog = new THREE.Fog(this.backdrop, 34, 90);
    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    this.reflection = pmrem.fromScene(room, 0.04).texture;
    pmrem.dispose();
    this.scene.environment = this.reflection;
    const { sun } = this;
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
      far: 44,
    });
    this.scene.add(this.sky, sun, sun.target);
    this.setMood(0);
    this.resize();
  }

  /** 그날의 하늘과 빛 */
  setMood(dayAt: number) {
    const mood = MOODS[dayAt % MOODS.length];
    this.backdrop.set(mood.sky);
    this.scene.fog?.color.set(mood.sky);
    this.sky.color.set(mood.above);
    this.sky.groundColor.set(mood.below);
    this.sun.color.set(mood.sun);
    this.sun.intensity = mood.power;
  }

  /** 캔버스 크기에 맞춘다 */
  resize() {
    const width = this.canvas.clientWidth || innerWidth,
      height = this.canvas.clientHeight || innerHeight;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.fov = width > height * 1.2 ? WIDE.fov : TALL.fov;
    this.camera.updateProjectionMatrix();
    this.hasView = false;
  }

  /** 화면을 흔든다(0..1) */
  bump(power: number) {
    if (!REDUCED_MOTION) this.shake = Math.max(this.shake, power);
  }

  /** 그날의 하늘색 */
  get skyColor(): string {
    return `#${this.backdrop.getHexString()}`;
  }

  /**
   * 한 프레임: 그 자리(아바타의 발밑, 세계)와 그 앞 span m(빈 칸의 끝까지)를 옆에서 한 화면에 담는다.
   * isFinale 이면 차 앞 옆으로 돌아가 얼굴을 본다
   */
  follow(target: THREE.Vector3, span: number, dt: number, isFinale: boolean) {
    this.time += dt;
    this.shake *= 1 - ease(9, dt);
    const isWide = this.camera.aspect > 1.2;
    if (isFinale) {
      const far = isWide ? 1 : FINALE_TALL;
      this.wantEye.copy(FINALE_EYE).multiplyScalar(far).add(target).add(FINALE_AIM);
      this.wantAim.copy(target).add(FINALE_AIM);
    } else if (!isWide) this.profile(target, span);
    else {
      const side = WIDE,
        raw = span * side.perSpan,
        away = THREE.MathUtils.clamp(raw, side.least, side.most),
        back = away * side.behind,
        height = away * side.rise + side.lift,
        ahead = away * Math.tan(side.yaw) - back;
      this.wantEye.set(away, height, back).add(target);
      this.wantAim.set(0, side.aimY, -ahead).add(target);
    }
    const rate = isFinale ? 2.4 : 5,
      mix = this.hasView && !REDUCED_MOTION ? ease(rate, dt) : 1;
    this.hasView = true;
    this.eye.lerp(this.wantEye, mix);
    this.aim.lerp(this.wantAim, mix);
    const phase = this.time * 62,
      jitter = Math.sin(phase) * 0.09 * this.shake;
    this.camera.position.copy(this.eye);
    this.camera.position.y += jitter;
    this.camera.lookAt(this.aim);
    this.sun.position.copy(target).add(SUN_FROM);
    this.sun.target.position.copy(target).add(SUN_AT);
  }

  // 세운 폰: 아바타 뒤에서 빈 칸의 끝까지가 화면 너비에 꼭 차게 통로 옆으로 물러선다
  private profile(target: THREE.Vector3, span: number) {
    const halfAngle = this.camera.fov / 2,
      halfFov = THREE.MathUtils.degToRad(halfAngle),
      spread = Math.tan(halfFov) * this.camera.aspect,
      cos = Math.cos(TALL.behind),
      skew = spread * Math.sin(TALL.behind),
      width = TALL.back + span + TALL.front,
      // 비스듬히 보면 가까운 쪽이 넓게 잡힌다 — 두 끝이 화면의 두 끝에 오는 거리와 보는 자리
      raw = (width * (cos * cos - skew * skew)) / (2 * cos * spread),
      away = THREE.MathUtils.clamp(raw, TALL.least, TALL.most),
      near = (spread * away) / (cos + skew),
      middle = TALL.back - near,
      height = away * TALL.rise + TALL.lift,
      side = away * cos,
      back = middle + away * Math.sin(TALL.behind);
    this.wantEye.set(side, height, back).add(target);
    this.wantAim.set(0, TALL.aimY, middle).add(target);
  }

  /** 카메라를 바로 그 자리로(새 날 — 미끄러져 가지 않는다) */
  cut() {
    this.hasView = false;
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
