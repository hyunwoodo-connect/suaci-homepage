import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

import { ease } from "@/lib/avatar/motion";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import { WALL } from "./palette";
import { COLS } from "./room";

// 그리는 틀: 렌더러·장면·카메라·빛. 카메라는 방을 비스듬히 위에서 내려다보며 청소기에 탄 사람을 가까이서 따라간다 —
// 방을 돌리지 않으므로 화면에서 민 쪽이 늘 방의 그쪽이다. 판이 깔릴 때와 큰 일이 날 때는 방 전체가 보이게 물러나고,
// 끝 장면에는 소파로 다가간다

/** 내려다보는 각(라디안) */
const TILT = 0.72;
/** 따라갈 때 화면에 담는 높이(칸) — 탄 사람의 키가 화면 높이의 2~3할이 된다. 가로로는 이만큼(칸)을 넘지 않는다(눕힌 폰은 더 다가가 방이 가로를 채운다) */
const FOLLOW_TALL = 10.5,
  FOLLOW_WIDE = 13;
/** 따라가는 화면의 가운데가 방 한가운데에서 벗어날 수 있는 거리(칸): 옆벽 바깥은 조금만, 앞뒤로는 소파가 보일 만큼 */
const REACH_X = COLS / 2 + 1.4,
  REACH_Z = 5.5;
/** 따라가는 빠르기(1/초)와 바라보는 높이(탄 사람의 가슴께) */
const CHASE = 4.5,
  GAZE_LIFT = 1.1;
/** 끝 장면에 담는 소파의 너비·높이(칸) */
const SOFA_SPAN = 5.6,
  SOFA_TALL = 5.2;
/** 화각과, 화면 높이의 절반이 거리 1 에서 차지하는 길이 */
const FOV = 30,
  HALF_VIEW = 0.2679;
/** 틀의 단추·판이 차지하는 위쪽(px), 세운 폰에서 엄지가 미는 아래쪽(px), 옆 여백(px) */
const HEAD = 74,
  THUMB = 128,
  FOOT = 14,
  SIDE = 6;
/** 그림자가 드는 네모의 반 크기 */
const SHADOW_REACH = 12;

/** 이번 프레임의 화면 */
export interface Shot {
  /** 따라갈 곳(세계의 바닥 자리) */
  follow: THREE.Vector3;
  /** 방 전체가 보이게 물러난 정도(0..1) */
  wide: number;
  /** 소파(sofa)로 다가간 정도(0..1) */
  closeUp: number;
  sofa: THREE.Vector3;
}

/** 그리는 틀 */
export class Stage {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(FOV, 1, 1, 200);
  readonly renderer: THREE.WebGLRenderer;
  /** 방을 돌려 보는가 — 따라가는 화면은 눕힌 폰에서도 돌리지 않는다 */
  readonly isTurned = false;
  private readonly reflection: THREE.Texture;
  private readonly sun = new THREE.DirectionalLight(0xfff3df, 1.55);
  /** 방 전체를 담을 때 보는 곳과 거리 */
  private readonly aim = new THREE.Vector3();
  private far = 40;
  /** 따라갈 때·소파로 다가갔을 때의 거리와, 따라가는 화면에 담기는 가로의 절반(칸) */
  private near = 20;
  private close = 26;
  private halfWide = 2.4;
  private readonly chase = new THREE.Vector3();
  private readonly want = new THREE.Vector3();
  private hasChased = false;
  private readonly gaze = new THREE.Vector3();
  private readonly spot = new THREE.Vector3();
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
    this.scene.background = new THREE.Color(WALL);
    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    this.reflection = pmrem.fromScene(room, 0.04).texture;
    pmrem.dispose();
    this.scene.environment = this.reflection;
    const sky = new THREE.HemisphereLight(0xffffff, 0xffc98f, 0.8);
    const sun = this.sun;
    sun.position.set(-7, 16, 6);
    sun.target.position.set(0, 0, -1);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.04;
    Object.assign(sun.shadow.camera, {
      left: -SHADOW_REACH,
      right: SHADOW_REACH,
      top: SHADOW_REACH,
      bottom: -SHADOW_REACH,
      near: 1,
      far: 50,
    });
    this.scene.add(sky, sun, sun.target);
  }

  /** 캔버스 크기에 맞추고, points(세계의 점들)가 다 들어오게 카메라를 놓는다 */
  resize(all: readonly THREE.Vector3[]) {
    const width = this.canvas.clientWidth || innerWidth,
      height = this.canvas.clientHeight || innerHeight;
    this.renderer.setSize(width, height, false);
    const aspect = width / height,
      fitWide = FOLLOW_WIDE / aspect,
      tall = Math.min(FOLLOW_TALL, fitWide),
      sofaWide = SOFA_SPAN / aspect,
      sofaTall = Math.max(SOFA_TALL, sofaWide);
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    this.near = tall / (2 * HALF_VIEW);
    this.close = sofaTall / (2 * HALF_VIEW);
    this.halfWide = (tall * aspect) / 2;
    const foot = aspect > 1 ? FOOT : THUMB,
      roomTall = 2 * (1 - (HEAD + foot) / height),
      roomWide = 2 * (1 - (SIDE * 2) / width);
    this.aim.set(0, 0, 0);
    // 거리를 맞추고 → 가운데로 옮기기를 몇 번 되풀이하면 자리가 잡힌다
    for (let pass = 0; pass < 5; pass += 1) {
      let near = 6,
        far = 160;
      for (let k = 0; k < 16; k += 1) {
        const mid = (near + far) / 2,
          box = this.boxAt(mid, all);
        if (box.wide <= roomWide && box.tall <= roomTall) far = mid;
        else near = mid;
      }
      this.far = far;
      const box = this.boxAt(far, all),
        reach = far * HALF_VIEW,
        // 방의 앞 끝을 엄지 자리 바로 위에 붙인다 — 남는 높이는 소파 쪽이 갖는다
        lowest = 2 * (foot / height) - 1,
        slip = box.bottom - lowest,
        off = (slip * reach) / Math.sin(TILT),
        side = box.centerX * reach * aspect;
      this.spot.set(side, 0, -off);
      this.aim.add(this.spot);
    }
    this.place(this.aim, this.far);
  }

  /** 화면을 흔든다(0..1) */
  bump(power: number) {
    if (!REDUCED_MOTION) this.shake = Math.max(this.shake, power);
  }

  /** 한 프레임 */
  update(dt: number, { follow, wide, closeUp, sofa }: Shot) {
    this.time += dt;
    this.shake *= 1 - ease(10, dt);
    const slack = REACH_X - this.halfWide,
      reachX = Math.max(0, slack),
      x = THREE.MathUtils.clamp(follow.x, -reachX, reachX),
      z = THREE.MathUtils.clamp(follow.z, -REACH_Z, REACH_Z),
      pull = this.hasChased ? ease(CHASE, dt) : 1;
    this.hasChased = true;
    this.want.set(x, GAZE_LIFT, z);
    this.chase.lerp(this.want, pull);
    this.gaze.copy(this.chase).lerp(this.aim, wide).lerp(sofa, closeUp);
    const loose = this.near + (this.far - this.near) * wide,
      far = loose + (this.close - loose) * closeUp;
    this.place(this.gaze, far);
    const phase = this.time * 70,
      jitter = Math.sin(phase) * 0.22 * this.shake;
    this.camera.position.x += jitter;
    this.camera.position.y += jitter * 0.6;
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

  /* ─── 내부 ─────────────────────────── */

  // 카메라를 at 에서 far 만큼 떨어진 비스듬한 위에 놓는다
  private place(at: THREE.Vector3, far: number) {
    const back = Math.cos(TILT) * far,
      up = Math.sin(TILT) * far;
    this.camera.position.copy(at);
    this.camera.position.y += up;
    this.camera.position.z += back;
    this.camera.lookAt(at);
    this.camera.updateMatrixWorld();
  }

  // far 만큼 떨어져 봤을 때 점들이 화면에서 차지하는 네모(-1..1 의 화면 좌표)
  private boxAt(far: number, points: readonly THREE.Vector3[]) {
    this.place(this.aim, far);
    let left = Infinity,
      right = -Infinity,
      bottom = Infinity,
      top = -Infinity;
    for (const point of points) {
      this.spot.copy(point).project(this.camera);
      left = Math.min(left, this.spot.x);
      right = Math.max(right, this.spot.x);
      bottom = Math.min(bottom, this.spot.y);
      top = Math.max(top, this.spot.y);
    }
    return {
      wide: right - left,
      tall: top - bottom,
      bottom,
      centerX: (left + right) / 2,
      centerY: (bottom + top) / 2,
    };
  }
}
