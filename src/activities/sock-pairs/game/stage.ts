import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";
import { isPcScreen } from "@/lib/game-kit/dom";
import { BaseStage } from "@/lib/game-kit/stage";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import { WALL } from "./palette";

// 그리는 틀: 렌더러·장면·카메라·빛. 카메라는 러그 위에서 바닥을 깊이 내려다본다 — 흩어진 양말의 무늬가 눌리지 않고 읽히는 각이다.
// 화면 위쪽에 소파·나·바구니·서랍장이 한 줄로 서고, 그 아래 러그가 화면을 채운다

/** 끝 장면에서 다가가 보는 곳 */
export type Cut = "chest" | "sofa";

/** 카메라 한 벌: 화각·자리·보는 곳 */
interface View {
  fov: number;
  eye: THREE.Vector3;
  aim: THREE.Vector3;
}

/** 세운 화면과 눕힌 화면 */
const TALL: View = {
    fov: 40,
    eye: new THREE.Vector3(0, 7.33, 6.55),
    aim: new THREE.Vector3(0, 0, 0.82),
  },
  // 눕힌 화면: 위아래가 좁다 — 뒷줄에 선 내 머리가 위쪽 알약 아래에 들어오고 러그 앞 끝이 화면 바닥의 한 줄 안내 위에 닿는다
  WIDE: View = {
    fov: 36,
    eye: new THREE.Vector3(0, 7.4, 6.5),
    aim: new THREE.Vector3(0, 0.1, 0.8),
  };
/** 끝 장면의 두 컷: 서랍이 탁 닫히는 것을 가까이서, 그다음 소파에 눕는 나를 */
const CUTS: Record<Cut, View> = {
  chest: {
    fov: 40,
    eye: new THREE.Vector3(0.3, 3.4, 1.1),
    aim: new THREE.Vector3(1.08, 0.2, -1.55),
  },
  sofa: {
    fov: 40,
    eye: new THREE.Vector3(-0.98, 3, 3.8),
    aim: new THREE.Vector3(-0.98, 0.55, -1.9),
  },
};
/** 이 가로세로비부터 눕힌 화면의 카메라로 바뀌기 시작해, 여기서 다 바뀐다 */
const TALL_ASPECT = 0.7,
  WIDE_ASPECT = 1.5;
/** 이보다 낮은 PC 화면(px)에서는 낮은 만큼 물러난다 — 커진 위의 판이 내 얼굴을 덮지 않게 */
const PC_ROOMY = 860,
  PC_BACK = 1 / 1800;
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
export class Stage extends BaseStage {
  private readonly sun = new THREE.DirectionalLight(0xffe6c9, 1.35);
  /** 방 전체를 보는 카메라(화면 크기에 맞춘 것) */
  private readonly room: View = {
    fov: TALL.fov,
    eye: new THREE.Vector3(),
    aim: new THREE.Vector3(),
  };
  private readonly gaze = new THREE.Vector3();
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
  private readonly caster = new THREE.Raycaster();
  private readonly pointer = new THREE.Vector2();
  private time = 0;

  constructor(canvas: HTMLCanvasElement) {
    const camera = new THREE.PerspectiveCamera(TALL.fov, 1, 0.1, 60);
    super(canvas, camera);
    this.scene.background = this.wall;
    this.reflect();
    const { sky, sun, lamp } = this;
    lamp.position.set(...LAMP_AT);
    sun.position.set(-3.4, 8, 5);
    sun.target.position.set(0, 0, -0.4);
    this.shade(sun, { reach: SHADOW_REACH, far: 24 });
    this.scene.add(sky, sun, sun.target, lamp);
    this.resize();
    this.update(0, null);
  }

  /** 캔버스 크기에 맞춘다 */
  resize() {
    const { width, height } = this.fitCanvas();
    const aspect = width / height;
    const along = (aspect - TALL_ASPECT) / (WIDE_ASPECT - TALL_ASPECT),
      wide = THREE.MathUtils.clamp(along, 0, 1);
    this.wide = wide;
    this.camera.aspect = aspect;
    this.room.fov = TALL.fov + (WIDE.fov - TALL.fov) * wide;
    // 좁은 화면일수록 물러나야 러그의 양옆이 다 들어온다
    const slim = 0.46 / aspect,
      short = PC_ROOMY - height,
      lacking = isPcScreen(this.canvas) ? Math.max(0, short) : 0,
      narrow = Math.max(1, slim) + lacking * PC_BACK;
    const { eye, aim } = this.room;
    aim.lerpVectors(TALL.aim, WIDE.aim, wide);
    eye.lerpVectors(TALL.eye, WIDE.eye, wide).sub(aim);
    eye.multiplyScalar(narrow).add(aim);
    this.camera.updateProjectionMatrix();
  }

  /** 캔버스의 그 자리(px)를 눌렀을 때 맨 앞에 닿는 것. 없으면 null */
  hit(x: number, y: number, things: readonly THREE.Object3D[]): THREE.Object3D | null {
    const { clientWidth, clientHeight } = this.canvas,
      across = (x / clientWidth) * 2 - 1,
      down = 1 - (y / clientHeight) * 2;
    this.pointer.set(across, down);
    this.caster.setFromCamera(this.pointer, this.camera);
    const [first] = this.caster.intersectObjects([...things], false);
    return first?.object ?? null;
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

  private dim(dt: number) {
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
    this.dim(dt);
    this.shake *= 1 - ease(9, dt);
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
}
