import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import { MID } from "./course";
import { ease, wave } from "./motion";

// 그리는 틀: 렌더러·장면·카메라·빛. 카메라는 비행기의 뒤 옆에서 비스듬히 앞을 본다 —
// 비행기는 가까이 크게, 날아갈 길은 멀리까지 보인다. 높이는 비행기를 따라가서 같은 높이의 것은 화면에서도 같은 높이에 온다

/** 카메라의 자리 하나 */
interface Shot {
  fov: number;
  /** 비행기 뒤로·위로·앞쪽(화면 밖)으로(m) */
  back: number;
  up: number;
  depth: number;
  /** 보는 자리: 비행기 앞으로·위로(m) */
  ahead: number;
  aim: number;
  /** 비행기의 높이를 따라가는 정도(0..1) */
  follow: number;
}

/** 세로 화면에서 날 때 · 가로 화면에서 날 때 · 섬에 내려 가까이 볼 때 */
const SHOTS = {
  tall: { fov: 52, back: 8.1, up: 0.22, depth: 5.9, ahead: 1.64, aim: 1.4, follow: 0.9 },
  wide: { fov: 36, back: 5.2, up: 0.3, depth: 10.5, ahead: 4.4, aim: 0.9, follow: 0.9 },
  beach: { fov: 48, back: 2, up: 0.9, depth: 9.5, ahead: 0.8, aim: 1.35, follow: 1 },
} as const satisfies Record<string, Shot>;
const PARTS = ["fov", "back", "up", "depth", "ahead", "aim", "follow"] as const;
/** 그림자가 드는 네모의 반(m) — 비행기와 그 위의 사람만 담는다 */
const SHADOW_REACH = 3.2;

/** 해가 비치는 쪽(비행기에서 본 자리, m) */
const SUN_FROM = new THREE.Vector3(-5, 12, 7);

/** 그리는 틀 */
export class Stage {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(50, 1, 0.3, 320);
  readonly sun = new THREE.DirectionalLight("#fff4dc", 2.3);
  readonly skyLight = new THREE.HemisphereLight("#d6ecff", "#f0dcc4", 1.7);
  private readonly renderer: THREE.WebGLRenderer;
  private readonly reflection: THREE.Texture;
  private readonly now: Shot = { ...SHOTS.tall };
  private readonly flying: Shot = { ...SHOTS.tall };
  private height = MID;
  private shake = 0;
  private kick = 0;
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
    this.scene.fog = new THREE.Fog("#c4eaff", 42, 150);
    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    this.reflection = pmrem.fromScene(room, 0.04).texture;
    pmrem.dispose();
    this.scene.environment = this.reflection;
    const { sun } = this;
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.bias = -0.0008;
    sun.shadow.normalBias = 0.03;
    Object.assign(sun.shadow.camera, {
      left: -SHADOW_REACH,
      right: SHADOW_REACH,
      top: SHADOW_REACH,
      bottom: -SHADOW_REACH,
      near: 1,
      far: 30,
    });
    this.scene.add(this.skyLight, sun, sun.target);
    this.resize();
  }

  /** 캔버스 크기에 맞춘다 */
  resize() {
    const width = this.canvas.clientWidth || innerWidth,
      height = this.canvas.clientHeight || innerHeight;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    // 세로로 긴 화면과 가로로 넓은 화면 사이를 고르게 잇는다
    const spread = (this.camera.aspect - 0.62) / 1.1,
      wide = THREE.MathUtils.clamp(spread, 0, 1);
    for (const part of PARTS)
      this.flying[part] = THREE.MathUtils.lerp(SHOTS.tall[part], SHOTS.wide[part], wide);
    this.camera.updateProjectionMatrix();
  }

  /** 화면의 가로세로 비 */
  get aspect(): number {
    return this.camera.aspect;
  }

  /** 화면을 흔든다(0..1) */
  bump(power: number) {
    if (!REDUCED_MOTION) this.shake = Math.max(this.shake, power);
  }

  /** 앞으로 톡 민다(좋은 일) — 흔들림 없이 살짝 당겨졌다 돌아온다 */
  nudge(power: number) {
    if (!REDUCED_MOTION) this.kick = Math.max(this.kick, power);
  }

  /** 카메라를 그 자리로 바로 옮긴다(새 판) */
  jumpTo(y: number) {
    Object.assign(this.now, this.flying);
    this.height = y;
    this.shake = 0;
    this.kick = 0;
  }

  /** (x, y)의 비행기를 따라간다. isLanded: 섬에 내렸다, rush: 빠른 정도(0..1) */
  follow(x: number, y: number, isLanded: boolean, rush: number, dt: number) {
    this.time += dt;
    const { now, camera } = this;
    const target = isLanded ? SHOTS.beach : this.flying,
      // 섬에 내리면 천천히 돌아 들어간다
      quick = isLanded ? 2.2 : 6,
      mix = ease(quick, dt);
    for (const part of PARTS) now[part] += (target[part] - now[part]) * mix;
    const wanted = MID + (y - MID) * now.follow;
    this.height += (wanted - this.height) * ease(9, dt);
    this.shake *= 1 - ease(7, dt);
    this.kick *= 1 - ease(5, dt);
    const widen = REDUCED_MOTION ? 0 : rush * 4 + this.kick * 3;
    camera.fov = now.fov + widen;
    camera.updateProjectionMatrix();
    const jitterX = wave(this.time, 71) * 0.16 * this.shake,
      jitterY = wave(this.time, 89, 1.5) * 0.16 * this.shake;
    const eyeX = x - now.back + jitterX,
      eyeY = this.height + now.up + jitterY;
    camera.position.set(eyeX, eyeY, now.depth);
    const aimX = x + now.ahead,
      aimY = this.height + now.aim;
    camera.lookAt(aimX, aimY, 0);
    // 해는 왼쪽 위 앞에서 — 사람의 그림자가 종이 날개에 진다
    this.sun.target.position.set(x, y, 0);
    this.sun.position.set(x, y, 0).add(SUN_FROM);
  }

  /** 세계의 자리 → 캔버스의 자리(px) */
  project(x: number, y: number, z = 0): { x: number; y: number } {
    this.spot.set(x, y, z).project(this.camera);
    return {
      x: ((this.spot.x + 1) / 2) * this.canvas.clientWidth,
      y: ((1 - this.spot.y) / 2) * this.canvas.clientHeight,
    };
  }

  /** 그린 것의 수(드로콜·삼각형) — 한 프레임 동안 그림자까지 더한 값 */
  get drawn(): { calls: number; triangles: number } {
    const { calls, triangles } = this.renderer.info.render;
    return { calls, triangles };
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
