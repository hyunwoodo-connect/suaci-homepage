import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

import { ease } from "@/lib/avatar/motion";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import { isTurnedFor } from "./fit";
import { WALL } from "./palette";

// 그리는 틀: 렌더러·장면·카메라·빛. 카메라는 방을 비스듬히 위에서 내려다본다 — 세운 폰은 충전대 쪽에서 소파를 마주 보고,
// 눕힌 화면은 방을 옆에서 본다. 담아야 할 점들(방의 네 귀와 소파에 앉은 사람의 머리)이 틀의 단추와 엄지 자리를 비키고 다 들어오게 거리를 맞춘다

/** 내려다보는 각(라디안): 세운 폰·눕힌 화면 */
const TALL_TILT = 0.72,
  WIDE_TILT = 0.7;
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
/** 끝 장면에서 소파로 다가간 거리(처음의 몇 배) */
const CLOSE = 0.62;

/** 그리는 틀 */
export class Stage {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(FOV, 1, 1, 200);
  readonly renderer: THREE.WebGLRenderer;
  /** 방을 옆에서 보는가(눕힌 화면) */
  isTurned = false;
  private readonly reflection: THREE.Texture;
  private readonly sun = new THREE.DirectionalLight(0xfff3df, 1.55);
  /** 방 전체를 담을 때 보는 곳과 거리 */
  private readonly aim = new THREE.Vector3();
  private far = 40;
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
  resize(points: (isTurned: boolean) => readonly THREE.Vector3[]) {
    const width = this.canvas.clientWidth || innerWidth,
      height = this.canvas.clientHeight || innerHeight;
    this.renderer.setSize(width, height, false);
    this.isTurned = isTurnedFor(width, height);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    const foot = this.isTurned ? FOOT : THUMB,
      roomTall = 2 * (1 - (HEAD + foot) / height),
      roomWide = 2 * (1 - (SIDE * 2) / width),
      middle = (foot - HEAD) / height,
      all = points(this.isTurned);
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
        // 세운 폰은 방의 앞 끝을 엄지 자리 바로 위에 붙인다 — 남는 높이는 소파 쪽이 갖는다
        lowest = 2 * (foot / height) - 1,
        slip = this.isTurned ? box.centerY - middle : box.bottom - lowest,
        off = (slip * reach) / Math.sin(this.tilt),
        side = box.centerX * reach * this.camera.aspect;
      if (this.isTurned) this.spot.set(off, 0, side);
      else this.spot.set(side, 0, -off);
      this.aim.add(this.spot);
    }
    this.place(this.aim, this.far);
  }

  /** 화면을 흔든다(0..1) */
  bump(power: number) {
    if (!REDUCED_MOTION) this.shake = Math.max(this.shake, power);
  }

  /** 한 프레임. closeUp: at 쪽으로 다가간 정도(0..1) */
  update(dt: number, closeUp: number, at: THREE.Vector3) {
    this.time += dt;
    this.shake *= 1 - ease(10, dt);
    this.gaze.copy(this.aim).lerp(at, closeUp);
    const far = this.far * (1 - (1 - CLOSE) * closeUp);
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

  private get tilt(): number {
    return this.isTurned ? WIDE_TILT : TALL_TILT;
  }

  // 카메라를 at 에서 far 만큼 떨어진 비스듬한 위에 놓는다
  private place(at: THREE.Vector3, far: number) {
    const back = Math.cos(this.tilt) * far,
      up = Math.sin(this.tilt) * far;
    this.camera.position.copy(at);
    this.camera.position.y += up;
    if (this.isTurned) this.camera.position.x -= back;
    else this.camera.position.z += back;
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
