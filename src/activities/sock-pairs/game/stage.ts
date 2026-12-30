import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

import { ease } from "@/lib/avatar/motion";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import { WALL } from "./palette";

// 그리는 틀: 렌더러·장면·카메라·빛. 카메라는 러그 앞에서 방을 내려다본다 — 방을 뛰어다니는 내 얼굴이 보이는 높이다.
// 화면 위쪽에 소파와 서랍장, 가운데 양옆에 건조대와 화분, 아래 양옆에 바구니와 고양이, 그 한가운데에 내가 선다

/** 끝 장면에서 다가가 보는 곳 */
export type Cut = "chest" | "bed";

/** 카메라 한 벌: 화각·자리·보는 곳 */
interface View {
  fov: number;
  eye: THREE.Vector3;
  aim: THREE.Vector3;
}

/** 세운 화면과 눕힌 화면 */
const TALL: View = {
    fov: 40,
    eye: new THREE.Vector3(0, 4.25, 6.75),
    aim: new THREE.Vector3(0, 1.1, -0.2),
  },
  // 눕힌 화면: 물러나서 본다 — 뒷줄(소파·서랍장)에 선 내 머리가 위쪽 알약 아래에 다 들어오고 러그 앞 끝이 화면 바닥에 닿는다
  WIDE: View = {
    fov: 34,
    eye: new THREE.Vector3(0, 3.6, 6.9),
    aim: new THREE.Vector3(0, 0.88, 0.2),
  };
/** 끝 장면의 두 컷: 서랍이 탁 닫히는 것을 가까이서, 그다음 침대 쪽으로 */
const CUTS: Record<Cut, View> = {
  chest: {
    fov: 40,
    eye: new THREE.Vector3(0.2, 3.3, 0.7),
    aim: new THREE.Vector3(1.08, 0.2, -1.55),
  },
  bed: {
    fov: 40,
    eye: new THREE.Vector3(-5.3, 4.5, 6.4),
    aim: new THREE.Vector3(-5.3, 0.95, -1.9),
  },
};
/** 이 가로세로비부터 눕힌 화면의 카메라로 바뀌기 시작해, 여기서 다 바뀐다 */
const TALL_ASPECT = 0.7,
  WIDE_ASPECT = 1.5;
/** 그림자가 드는 네모의 반 크기(m) */
const SHADOW_REACH = 4.6;

/** 저녁과 밤의 빛: 해·하늘의 세기, 스탠드 불빛의 세기 */
const EVENING = { sun: 1.35, sky: 1.05, lamp: 0 },
  NIGHT = { sun: 0.55, sky: 0.62, lamp: 5 };
const WALL_EVENING = new THREE.Color(WALL),
  WALL_NIGHT = new THREE.Color("#8d7ba6");
/** 스탠드 불빛이 있는 자리 */
const LAMP_AT = [1.9, 1.5, -1.5] as const;

/** 그리는 틀 */
export class Stage {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(TALL.fov, 1, 0.1, 60);
  readonly renderer: THREE.WebGLRenderer;
  private readonly reflection: THREE.Texture;
  private readonly sun = new THREE.DirectionalLight(0xffe6c9, 1.35);
  /** 방 전체를 보는 카메라(화면 크기에 맞춘 것) */
  private readonly room: View = {
    fov: TALL.fov,
    eye: new THREE.Vector3(),
    aim: new THREE.Vector3(),
  };
  private readonly gaze = new THREE.Vector3();
  private readonly spot = new THREE.Vector3();
  private shake = 0;
  private readonly sky = new THREE.HemisphereLight(0xfff1e0, 0xffb38a, EVENING.sky);
  private readonly lamp = new THREE.PointLight(0xffd08a, 0, 6, 1.6);
  private readonly wall = new THREE.Color(WALL);
  /** 저문 정도(0 = 노을, 1 = 밤)와 가려는 쪽 */
  private night = 0;
  private nightGoal = 0;
  /** 지금 카메라가 있는 곳·보는 곳(가려는 컷으로 따라간다). 아직 한 번도 잡지 않았으면 바로 간다 */
  private readonly at = new THREE.Vector3();
  private readonly cutEye = new THREE.Vector3();
  /** 눕힌 정도(0 = 세운 화면, 1 = 눕힌 화면) — 눕힌 화면은 위아래가 좁아 컷을 더 다가가서 잡는다 */
  private wide = 0;
  private isPlaced = false;
  private lastCut: Cut | null = null;
  private time = 0;

  constructor(private readonly canvas: HTMLCanvasElement) {
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    // 배율을 올리면 그릴 픽셀 수가 제곱으로 는다 — 고해상도 화면도 2 까지만
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(ratio);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    // 숨은 양말은 발끝만 그린다(나머지는 재질마다의 자르는 면으로 잘라 낸다)
    renderer.localClippingEnabled = true;
    this.renderer = renderer;
    this.scene.background = this.wall;
    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    this.reflection = pmrem.fromScene(room, 0.04).texture;
    pmrem.dispose();
    this.scene.environment = this.reflection;
    const { sky, sun, lamp } = this;
    lamp.position.set(...LAMP_AT);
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
    this.scene.add(sky, sun, sun.target, lamp);
    this.resize();
    this.update(0, null);
  }

  /** 캔버스 크기에 맞춘다 */
  resize() {
    const width = this.canvas.clientWidth || innerWidth,
      height = this.canvas.clientHeight || innerHeight;
    this.renderer.setSize(width, height, false);
    const aspect = width / height;
    const along = (aspect - TALL_ASPECT) / (WIDE_ASPECT - TALL_ASPECT),
      wide = THREE.MathUtils.clamp(along, 0, 1);
    this.wide = wide;
    this.camera.aspect = aspect;
    this.room.fov = TALL.fov + (WIDE.fov - TALL.fov) * wide;
    // 좁은 화면일수록 물러나야 러그의 양옆이 다 들어온다
    const slim = 0.46 / aspect,
      narrow = Math.max(1, slim);
    const { eye, aim } = this.room;
    aim.lerpVectors(TALL.aim, WIDE.aim, wide);
    eye.lerpVectors(TALL.eye, WIDE.eye, wide).sub(aim);
    eye.multiplyScalar(narrow).add(aim);
    this.camera.updateProjectionMatrix();
  }

  /** 화면을 흔든다(0..1) */
  bump(power: number) {
    if (!REDUCED_MOTION) this.shake = Math.max(this.shake, power);
  }

  /** 해가 지고 스탠드가 켜진다(false 면 바로 노을로 돌아간다) */
  setNight(isNight: boolean) {
    this.nightGoal = isNight ? 1 : 0;
    if (!isNight) this.night = 0;
  }

  /** 지금 저문 정도(0..1) — 창밖도 같이 저문다 */
  get dusk(): number {
    return this.night;
  }

  private shade(dt: number) {
    this.night += (this.nightGoal - this.night) * ease(2.2, dt);
    const { night, sun, sky, lamp, wall } = this,
      mix = THREE.MathUtils.lerp;
    sun.intensity = mix(EVENING.sun, NIGHT.sun, night);
    sky.intensity = mix(EVENING.sky, NIGHT.sky, night);
    lamp.intensity = mix(EVENING.lamp, NIGHT.lamp, night);
    wall.lerpColors(WALL_EVENING, WALL_NIGHT, night);
  }

  /** 한 프레임. cut: 다가가 볼 곳(끝 장면) — null 이면 방 전체 */
  update(dt: number, cut: Cut | null) {
    this.time += dt;
    this.shade(dt);
    this.shake *= 1 - ease(9, dt);
    // 침대는 다른 방이다 — 훑어 가지 않고 바로 넘어간다
    if (cut === "bed" && this.lastCut !== "bed") this.isPlaced = false;
    this.lastCut = cut;
    const view = cut ? CUTS[cut] : this.room,
      isSnap = REDUCED_MOTION || !this.isPlaced,
      rate = cut ? 3.4 : 6,
      eased = ease(rate, dt),
      pull = isSnap ? 1 : eased;
    this.isPlaced = true;
    const near = cut ? 1 - this.wide * 0.45 : 1;
    this.cutEye.subVectors(view.eye, view.aim).multiplyScalar(near).add(view.aim);
    this.at.lerp(this.cutEye, pull);
    this.gaze.lerp(view.aim, pull);
    const phase = this.time * 62,
      jitter = Math.sin(phase) * 0.05 * this.shake;
    this.camera.position.copy(this.at);
    this.camera.position.y += jitter;
    const fov = this.camera.fov + (view.fov - this.camera.fov) * pull;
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
