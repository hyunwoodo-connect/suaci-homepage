import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

import { ease } from "@/lib/avatar/motion";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import type { WorldUniforms } from "./bend";
import { wave } from "./motion";
import { SKY_LOW } from "./palette";

// 그리는 틀: 렌더러·장면·카메라·햇빛. 카메라는 사람 뒤에서 낮게 따라가며, 강아지까지 한 화면에 담는다

/** 카메라의 자리 하나 */
interface Shot {
  fov: number;
  /** 사람 뒤로·위로·옆으로(m) */
  back: number;
  up: number;
  aside: number;
  /** 보는 자리: 사람 앞으로·위로(m) */
  ahead: number;
  aim: number;
}

/** 세로 화면: 달릴 때 · 기다릴 때 · 폭주할 때 · 넘어졌을 때 · 다 모아 앞에서 볼 때 */
const SHOTS = {
  run: { fov: 60, back: 5.1, up: 3.0, aside: 0, ahead: 5.2, aim: 0.95 },
  wait: { fov: 50, back: 4.5, up: 1.75, aside: 0.12, ahead: 1.2, aim: 0.98 },
  // 동작 줄이기면 화각을 넓히지 않는다
  turbo: { fov: REDUCED_MOTION ? 60 : 74, back: 4.2, up: 2.5, aside: 0, ahead: 6, aim: 1.5 },
  fallen: { fov: 52, back: 4.3, up: 2.3, aside: 0, ahead: 1.5, aim: 0.85 },
  finale: { fov: 46, back: -6.4, up: 1.5, aside: 2.5, ahead: 0.9, aim: 1.02 },
} as const satisfies Record<string, Shot>;

/** 그 자리로 옮겨 가는 빠르기(초당) */
const SETTLE: Readonly<Record<keyof typeof SHOTS, number>> = {
  run: 3.6,
  wait: 5,
  turbo: 5,
  fallen: 5,
  finale: 2.8,
};

/** 카메라의 자리 이름 */
export type ShotName = keyof typeof SHOTS;

const PARTS = ["fov", "back", "up", "aside", "ahead", "aim"] as const;
/** 카메라가 옆으로 나가는 끝(m) */
const EYE_REACH = 2.7;
/** 길이 휘는 되풀이(1m 에 도는 라디안) */
const WINDING = 1 / 95;
/** 그림자가 드는 네모(m): 앞이 뒤보다 길다 */
const SHADOW_REACH = 13;

/** 그리는 틀 */
export class Stage {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(60, 1, 0.1, 400);
  private readonly renderer: THREE.WebGLRenderer;
  private readonly reflection: THREE.Texture;
  private readonly sun = new THREE.DirectionalLight("#fff1d6", 2.5);
  private readonly now: Shot = { ...SHOTS.wait };
  private x = 0;
  private shake = 0;
  private roll = 0;
  /** 화면이 낮은 만큼(0..1, 눕힌 전화가 1) */
  private low = 0;
  private time = 0;
  private readonly spot = new THREE.Vector3();

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly world: WorldUniforms,
  ) {
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    // 배율을 올리면 그릴 픽셀 수가 제곱으로 는다 — 고해상도 화면도 2 까지만
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(ratio);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer = renderer;
    this.scene.fog = new THREE.Fog(SKY_LOW, 38, 76);
    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    this.reflection = pmrem.fromScene(room, 0.04).texture;
    pmrem.dispose();
    this.scene.environment = this.reflection;
    const sky = new THREE.HemisphereLight("#dcefff", "#cfe8a8", 1.95);
    const { sun } = this;
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.035;
    Object.assign(sun.shadow.camera, {
      left: -SHADOW_REACH,
      right: SHADOW_REACH,
      top: SHADOW_REACH,
      bottom: -SHADOW_REACH,
      near: 1,
      far: 48,
    });
    this.scene.add(sky, sun, sun.target);
    this.resize();
  }

  /** 캔버스 크기에 맞춘다 */
  resize() {
    const width = this.canvas.clientWidth || innerWidth,
      height = this.canvas.clientHeight || innerHeight;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    const short = (600 - height) / 180;
    this.low = THREE.MathUtils.clamp(short, 0, 1);
    this.camera.updateProjectionMatrix();
  }

  /** 화면을 흔든다(0..1) */
  bump(power: number) {
    if (!REDUCED_MOTION) this.shake = Math.max(this.shake, power);
  }

  /** 카메라를 그 자리로 바로 옮긴다(새 판) */
  jumpTo(shot: ShotName, x: number) {
    Object.assign(this.now, SHOTS[shot]);
    this.x = x;
    this.shake = 0;
  }

  /** s 의 사람을 따라가며 옆으로는 x 를 가운데 둔다. drift: 옆으로 가는 빠르기(m/초) */
  follow(shot: ShotName, x: number, s: number, drift: number, dt: number) {
    this.time += dt;
    const { now, camera } = this;
    const target = SHOTS[shot],
      rate = SETTLE[shot],
      mix = ease(rate, dt);
    for (const part of PARTS) now[part] += (target[part] - now[part]) * mix;
    this.x += (x - this.x) * ease(9, dt);
    this.shake *= 1 - ease(6, dt);
    const lean = REDUCED_MOTION ? 0 : -drift * 0.006;
    this.roll += (lean - this.roll) * ease(8, dt);

    // 가로로 넓은 화면은 화각을 좁혀 사람이 작아지지 않게 하고, 길은 이미 다 들어온다
    const spread = (camera.aspect - 0.5) / 1.1,
      wide = THREE.MathUtils.clamp(spread, 0, 1);
    camera.fov = now.fov * (1 - 0.26 * wide);
    camera.updateProjectionMatrix();
    const jitterX = wave(this.time, 65) * 0.14 * this.shake,
      jitterY = wave(this.time, 84, 1.5) * 0.12 * this.shake;
    // 길 밖(난간·사람) 으로는 나가지 않는다
    const wished = this.x + now.aside,
      stand = THREE.MathUtils.clamp(wished, -EYE_REACH, EYE_REACH);
    const eyeX = stand + jitterX,
      eyeY = now.up + jitterY,
      eyeZ = now.back + wide * (now.back > 0 ? 0.9 : 0) - s;
    camera.position.set(eyeX, eyeY, eyeZ);
    const aimX = this.x + now.aside * 0.12,
      aimZ = -s - now.ahead;
    // 낮은 화면은 아래를 더 보여 준다 — 발치가 안내 글에 가리지 않게
    const isBehind = now.back > 0,
      sink = isBehind ? 0.5 * wide + 0.36 * this.low : 0,
      aimY = now.aim - sink;
    camera.lookAt(aimX, aimY, aimZ);
    camera.rotateZ(this.roll);

    // 길이 왼쪽으로, 오른쪽으로 천천히 휜다
    const winding = wave(s, WINDING) * 0.0016;
    this.world.uSide.value = REDUCED_MOTION ? 0 : winding;

    // 해는 왼쪽 뒤에서 비스듬히 — 등이 환하고 그림자가 앞 오른쪽으로 길게 눕는다.
    // 그림자 그림의 한 칸씩만 옮겨 가장자리가 자글거리지 않게 한다
    const texel = (SHADOW_REACH * 2) / 1024,
      ahead = (s + 7.5) / texel,
      snapped = Math.round(ahead) * texel,
      sunZ = 9.5 - snapped;
    this.sun.target.position.set(0, 0, -snapped);
    this.sun.position.set(-11, 13.5, sunZ);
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
