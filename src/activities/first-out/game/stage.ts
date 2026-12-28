import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

import { ease } from "@/lib/avatar/motion";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

// 그리는 틀: 렌더러·장면·카메라·빛. 카메라는 아바타의 왼쪽 어깨 뒤에 낮게 붙어 따라간다 —
// 아바타가 화면 아래 3할 넘게 서고, 그 앞으로 미는 차와 빈 칸, 멀리 차단기가 보인다. 다 깨면 앞으로 돌아가 얼굴을 본다

/** 카메라의 자리와 보는 곳(아바타의 발밑에서, m): 세운 폰 · 눕힌 폰 · 다 깬 뒤 */
interface View {
  eye: THREE.Vector3;
  aim: THREE.Vector3;
}
const TALL: View = { eye: new THREE.Vector3(-1.55, 3.45, 5), aim: new THREE.Vector3(-0.1, 1.15, -4.6) }, // prettier-ignore
  WIDE: View = { eye: new THREE.Vector3(-3.1, 2.8, 4.5), aim: new THREE.Vector3(-1.5, 1.2, -5.5) }, // prettier-ignore
  FINALE: View = { eye: new THREE.Vector3(1.7, 2.3, -5.6), aim: new THREE.Vector3(0, 1.85, 0) }, // prettier-ignore
  FINALE_WIDE: View = { eye: new THREE.Vector3(-0.4, 2, -4.4), aim: new THREE.Vector3(-1.5, 1.6, 0) }; // prettier-ignore
const FOV = 50;
/** 해가 뜬 곳과 비추는 곳(아바타의 발밑에서) */
const SUN_FROM = new THREE.Vector3(-5.5, 13, 6.5),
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
  readonly camera = new THREE.PerspectiveCamera(FOV, 1, 0.5, 160);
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
    this.camera.updateProjectionMatrix();
    this.hasView = false;
  }

  /** 화면을 흔든다(0..1) */
  bump(power: number) {
    if (!REDUCED_MOTION) this.shake = Math.max(this.shake, power);
  }

  /** 한 프레임: 그 자리(아바타의 발밑, 세계)를 따라간다. isFinale 이면 앞으로 돌아가 얼굴을 본다 */
  follow(target: THREE.Vector3, dt: number, isFinale: boolean) {
    this.time += dt;
    this.shake *= 1 - ease(9, dt);
    const isWide = this.camera.aspect > 1.2,
      behind = isWide ? WIDE : TALL,
      front = isWide ? FINALE_WIDE : FINALE,
      view = isFinale ? front : behind;
    this.wantEye.copy(target).add(view.eye);
    this.wantAim.copy(target).add(view.aim);
    const rate = isFinale ? 2.6 : 9,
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
