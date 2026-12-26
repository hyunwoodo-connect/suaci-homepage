import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

import { ease } from "@/lib/avatar/motion";

import type { Plan } from "./layout";
import { arrange, FILM_Y, spotOf, xOf, zOf } from "./layout";
import { FLOOR } from "./palette";
import type { Spot } from "./sheets";
import { COLS, ROWS } from "./sheets";

// 그리는 틀: 렌더러·빛·카메라. 카메라는 비스듬히 세운 판과 그 뒤의 아바타를 내려다보고, 화면 크기가 바뀔 때마다
// 둘이 위의 HUD 와 아래 안내를 피해 꽉 차게 들어오는 거리를 다시 잰다. 가로로 긴 화면에서는 배치가 바뀐다(layout)

/** 화각(좁게 — 멀리 있는 줄의 방울이 덜 작아진다) */
const FOV = 24;
/** 내려다보는 각(도): 세로 화면·가로 화면 */
const PITCH_TALL = 33,
  PITCH_WIDE = 56;
/** 이보다 가로로 길면 판을 돌린다(가로/세로) */
const WIDE_ASPECT = 1.15;
/** 화면 가장자리에서 비우는 만큼(px): 위는 HUD, 아래는 안내 한 줄 */
const INSET = { top: 80, side: 10, bottom: 72 };
/** 꼭 보여야 하는 판의 여백(칸)과 무릎 꿇은 아바타의 키·어깨(m) */
const SHEET_MARGIN = 0.35,
  HERO_TOP = 1.38,
  HERO_HALF = 0.34;
/** 그림자가 드는 네모의 반 크기(m) */
const SHADOW_REACH = 1.5;

/** 세로 화면의 키가 이보다 낮으면 '낮은 화면'(px) */
const SHORT_BELOW = 720;
const HALF_FOV = THREE.MathUtils.degToRad(FOV) / 2;
/** 판의 오른쪽·가까운 쪽 끝(여백까지, 칸) */
const RIGHT_EDGE = COLS + SHEET_MARGIN,
  NEAR_EDGE = ROWS + SHEET_MARGIN;

/** 그리는 틀 */
export class Stage {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(FOV, 1, 0.5, 40);
  readonly renderer: THREE.WebGLRenderer;
  /** 비스듬히 선 골판지와, 그 위에서 뽁뽁이가 놓이는 자리(가로 화면에서는 돌려 눕힌다) */
  readonly board = new THREE.Group();
  readonly mat = new THREE.Group();
  /** 가로로 긴 화면인가 · 지금의 배치 */
  isWide = false;
  plan: Plan = arrange(false, false);
  private readonly reflection: THREE.Texture;
  private readonly sun = new THREE.DirectionalLight("#fff3dc", 1.45);
  private readonly ray = new THREE.Raycaster();
  private readonly inverse = new THREE.Matrix4();
  private readonly spot = new THREE.Vector3();
  private readonly aim = new THREE.Vector2();
  /** 카메라가 보는 마루 위의 점과 거리 */
  private readonly target = new THREE.Vector3();
  private distance = 4;
  private shake = 0;
  private punch = 0;
  private time = 0;

  constructor(private readonly canvas: HTMLCanvasElement) {
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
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
    this.scene.background = new THREE.Color(FLOOR);
    const sky = new THREE.HemisphereLight("#fff7ea", "#f0b060", 0.6);
    const { sun } = this;
    sun.position.set(-1.5, 3.6, 2.6);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.012;
    sun.shadow.radius = 4;
    Object.assign(sun.shadow.camera, {
      left: -SHADOW_REACH,
      right: SHADOW_REACH,
      top: SHADOW_REACH,
      bottom: -SHADOW_REACH,
      near: 1,
      far: 12,
    });
    this.board.add(this.mat);
    this.scene.add(sky, sun, sun.target, this.board);
    this.resize();
  }

  /** 캔버스 크기에 맞춰 판의 방향과 카메라를 다시 잡는다 */
  resize() {
    const width = this.canvas.clientWidth || innerWidth,
      height = this.canvas.clientHeight || innerHeight;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.isWide = this.camera.aspect > WIDE_ASPECT;
    const isShort = !this.isWide && height < SHORT_BELOW;
    this.plan = arrange(this.isWide, isShort);
    const { board } = this.plan;
    this.board.position.set(board.x, board.y, board.z);
    this.board.rotation.x = board.tilt;
    this.mat.rotation.y = this.plan.matTurn;
    this.board.updateMatrixWorld(true);
    this.fit(width, height);
    this.placeCamera();
  }

  /** 화면의 자리(px) → 판 위의 자리(칸). 판의 면과 만나지 않으면 null */
  spotAt(clientX: number, clientY: number): Spot | null {
    const box = this.canvas.getBoundingClientRect();
    const x = ((clientX - box.left) / box.width) * 2 - 1,
      y = 1 - ((clientY - box.top) / box.height) * 2;
    this.aim.set(x, y);
    this.ray.setFromCamera(this.aim, this.camera);
    // 판 안의 자리로 옮겨서 판의 면(y = FILM_Y)과 만나는 곳을 찾는다
    const { ray } = this.ray;
    this.inverse.copy(this.mat.matrixWorld).invert();
    ray.applyMatrix4(this.inverse);
    if (Math.abs(ray.direction.y) < 1e-6) return null;
    const along = (FILM_Y - ray.origin.y) / ray.direction.y;
    if (along < 0) return null;
    ray.at(along, this.spot);
    return spotOf(this.spot.x, this.spot.z);
  }

  /** 판 안의 자리(m) → 캔버스의 자리(px) */
  project(onMat: THREE.Vector3): Px {
    this.spot.copy(onMat);
    this.mat.localToWorld(this.spot);
    return this.toScreen();
  }

  /** 방 안의 자리(m) → 캔버스의 자리(px) */
  projectRoom(inRoom: THREE.Vector3): Px {
    this.spot.copy(inRoom);
    return this.toScreen();
  }

  /** 화면을 흔든다(0..1) */
  bump(power: number) {
    this.shake = Math.max(this.shake, power);
  }

  /** 화면이 훅 다가왔다 물러난다(0..1) — 큰 방울이 터질 때 */
  zoom(power: number) {
    this.punch = Math.max(this.punch, power);
  }

  /** 한 프레임을 그린다 */
  render(dt: number) {
    this.time += dt;
    this.shake *= 1 - ease(9, dt);
    this.punch *= 1 - ease(11, dt);
    this.placeCamera();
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

  private toScreen(): Px {
    this.spot.project(this.camera);
    return {
      x: ((this.spot.x + 1) / 2) * this.canvas.clientWidth,
      y: ((1 - this.spot.y) / 2) * this.canvas.clientHeight,
    };
  }

  private get pitch(): number {
    const degrees = this.isWide ? PITCH_WIDE : PITCH_TALL;
    return THREE.MathUtils.degToRad(degrees);
  }

  private placeCamera() {
    const { camera, target, pitch } = this;
    const distance = this.distance * (1 - this.punch * 0.035);
    const phase = this.time * 71,
      jitterX = Math.sin(phase) * 0.012 * this.shake,
      sway = phase * 1.3,
      jitterZ = Math.cos(sway) * 0.012 * this.shake;
    const up = Math.sin(pitch) * distance,
      back = Math.cos(pitch) * distance;
    const x = target.x + jitterX,
      z = target.z + back + jitterZ,
      lookX = target.x + jitterX * 0.4;
    camera.position.set(x, up, z);
    camera.lookAt(lookX, 0, target.z);
  }

  // 꼭 보여야 하는 점들이 안쪽 네모(HUD 와 안내를 뺀 자리)에 꽉 차게 들어오는 가장 가까운 거리를 찾는다
  private fit(width: number, height: number) {
    const points = this.mustSee();
    const safe = {
      left: (INSET.side / width) * 2 - 1,
      right: 1 - (INSET.side / width) * 2,
      top: 1 - (INSET.top / height) * 2,
      bottom: (INSET.bottom / height) * 2 - 1,
    };
    let near = 1,
      far = 14;
    for (let i = 0; i < 18; i += 1) {
      const middle = (near + far) / 2;
      if (this.fitsAt(middle, points, safe)) far = middle;
      else near = middle;
    }
    this.fitsAt(far, points, safe);
  }

  // 그 거리에서 점들을 안쪽 네모의 가운데로 옮겨 보고, 다 들어오는지 본다
  private fitsAt(
    distance: number,
    points: readonly THREE.Vector3[],
    safe: { left: number; right: number; top: number; bottom: number },
  ): boolean {
    const { camera, target, pitch } = this;
    this.distance = distance;
    const halfHeight = Math.tan(HALF_FOV) * distance,
      halfWidth = halfHeight * camera.aspect;
    let wide = 0,
      tall = 0;
    for (let pass = 0; pass < 5; pass += 1) {
      this.shake = 0;
      this.punch = 0;
      this.placeCamera();
      camera.updateMatrixWorld(true);
      let left = Infinity,
        right = -Infinity,
        bottom = Infinity,
        top = -Infinity;
      for (const point of points) {
        this.spot.copy(point).project(camera);
        left = Math.min(left, this.spot.x);
        right = Math.max(right, this.spot.x);
        bottom = Math.min(bottom, this.spot.y);
        top = Math.max(top, this.spot.y);
      }
      wide = right - left;
      tall = top - bottom;
      const offX = (left + right) / 2 - (safe.left + safe.right) / 2,
        offY = (top + bottom) / 2 - (safe.top + safe.bottom) / 2;
      target.x += offX * halfWidth;
      target.z -= (offY * halfHeight) / Math.sin(pitch);
    }
    return wide <= safe.right - safe.left && tall <= safe.top - safe.bottom;
  }

  // 판의 네 귀와 앉은 아바타(머리끝·어깨·엉덩이)
  private mustSee(): THREE.Vector3[] {
    const left = xOf(-SHEET_MARGIN),
      right = xOf(RIGHT_EDGE),
      far = zOf(-SHEET_MARGIN),
      near = zOf(NEAR_EDGE);
    const corners: [number, number][] = [
      [left, far],
      [right, far],
      [left, near],
      [right, near],
    ];
    const points = corners.map(([x, z]) => {
      const point = new THREE.Vector3(x, FILM_Y, z);
      return this.mat.localToWorld(point);
    });
    const { seat } = this.plan;
    const reach = seat.x - HERO_HALF,
      shoulder = seat.x + HERO_HALF;
    const top = HERO_TOP - seat.sink;
    const leftEar = new THREE.Vector3(reach, top, seat.z),
      rightEar = new THREE.Vector3(shoulder, top, seat.z);
    points.push(leftEar, rightEar);
    return points;
  }
}

/** 캔버스의 자리(px) */
interface Px {
  x: number;
  y: number;
}
