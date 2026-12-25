import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

import { ease } from "@/lib/avatar/motion";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import type { Spot } from "./course";
import { SHEET } from "./palette";
import { printGrid } from "./print";

// 그리는 틀: 렌더러·장면·빛, 그리고 비스듬히 내려다보는 직교 카메라. 바닥은 끝없는 달력 종이 한 장이다

/** 내려다보는 각(라디안)과 카메라까지의 거리(m) */
const PITCH = 0.62,
  DISTANCE = 30;
/** 화면이 적어도 담는 너비와 높이(m) — 평소와, 넓은 주말 섬에 있을 때 */
const NEAR_VIEW = { width: 4.75, height: 6.2 },
  WIDE_VIEW = { width: 6.6, height: 7.6 };
/** 보는 자리를 화면 한가운데보다 이만큼 아래에 둔다(화면 높이의 비율) — 앞길이 더 보이게 */
const LOWER = 0.1;
/** 그림자가 드는 네모의 반 크기(m) */
const SHADOW_REACH = 7.5;
/** 바닥 달력 한 칸의 크기(m) */
const GRID = 3.2,
  FLOOR_SIZE = 64;

/** 그리는 틀 */
export class Stage {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 70);
  private readonly renderer: THREE.WebGLRenderer;
  private readonly reflection: THREE.Texture;
  private readonly sun = new THREE.DirectionalLight("#fffdf6", 2.05);
  private readonly floor: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshLambertMaterial>;
  private readonly focus = new THREE.Vector3();
  private readonly spot = new THREE.Vector3();
  private wide = 0;
  private punch = 0;
  private shake = 0;
  private time = 0;
  private width = 0;
  private height = 0;

  constructor(private readonly canvas: HTMLCanvasElement) {
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    // 배율을 올리면 그릴 픽셀 수가 제곱으로 는다 — 고해상도 화면도 2 까지만
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(ratio);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer = renderer;
    this.scene.background = new THREE.Color(SHEET);
    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    this.reflection = pmrem.fromScene(room, 0.04).texture;
    pmrem.dispose();
    this.scene.environment = this.reflection;
    const sky = new THREE.HemisphereLight("#ffffff", "#aebfd2", 1.75);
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
      far: 40,
    });
    const ground = new THREE.PlaneGeometry(FLOOR_SIZE, FLOOR_SIZE);
    const flat = -Math.PI / 2;
    ground.rotateX(flat);
    const grid = printGrid();
    const cells = FLOOR_SIZE / GRID;
    grid.repeat.set(cells, cells);
    const sheet = new THREE.MeshLambertMaterial({ map: grid });
    this.floor = new THREE.Mesh(ground, sheet);
    this.floor.receiveShadow = true;
    this.scene.add(sky, sun, sun.target, this.floor);
    this.frame();
  }

  /** 카메라를 그 자리로 바로 옮긴다 */
  jumpTo(at: Spot) {
    this.focus.set(at.x, 0, at.z);
    this.wide = 0;
    this.shake = 0;
  }

  /** 화면을 흔든다(0..1) */
  bump(power: number) {
    if (REDUCED_MOTION) return;
    this.shake = Math.max(this.shake, power);
  }

  /** 화면을 확 당겼다 놓는다(0..1) */
  zoom(power: number) {
    if (REDUCED_MOTION) return;
    this.punch = Math.max(this.punch, power);
  }

  /** 보는 자리로 따라간다. isWide: 넓게 본다 · rate: 따라가는 빠르기(초당) */
  follow(at: Spot, isWide: boolean, rate: number, dt: number) {
    this.time += dt;
    const step = ease(rate, dt);
    this.focus.x += (at.x - this.focus.x) * step;
    this.focus.z += (at.z - this.focus.z) * step;
    this.wide += (Number(isWide) - this.wide) * ease(3.2, dt);
    this.punch *= 1 - ease(6, dt);
    this.shake *= 1 - ease(8, dt);
    this.frame();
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
    this.floor.geometry.dispose();
    this.floor.material.map?.dispose();
    this.floor.material.dispose();
    this.sun.shadow.map?.dispose();
    this.reflection.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }

  /* ─── 내부 ─────────────────────────── */

  // 캔버스 크기와 보는 자리에 카메라·해·바닥을 맞춘다
  private frame() {
    const { camera, focus, sun, floor } = this;
    const width = this.canvas.clientWidth || innerWidth,
      height = this.canvas.clientHeight || innerHeight;
    if (this.width !== width || this.height !== height) {
      this.width = width;
      this.height = height;
      this.renderer.setSize(width, height, false);
    }
    const aspect = width / height;
    const wantWidth = THREE.MathUtils.lerp(NEAR_VIEW.width, WIDE_VIEW.width, this.wide),
      wantHeight = THREE.MathUtils.lerp(NEAR_VIEW.height, WIDE_VIEW.height, this.wide);
    const heightForWidth = wantWidth / aspect,
      fitted = Math.max(wantHeight, heightForWidth);
    const tall = fitted * (1 - this.punch * 0.07);
    camera.top = tall * (0.5 + LOWER);
    camera.bottom = -tall * (0.5 - LOWER);
    camera.right = (tall * aspect) / 2;
    camera.left = -camera.right;
    camera.updateProjectionMatrix();
    const phase = this.time * 75,
      jitter = Math.sin(phase) * 0.12 * this.shake;
    const flat = Math.cos(PITCH) * DISTANCE * Math.SQRT1_2,
      up = Math.sin(PITCH) * DISTANCE;
    const aimY = 0.9 + jitter;
    const eyeX = focus.x + flat,
      eyeY = up + aimY,
      eyeZ = focus.z + flat;
    camera.position.set(eyeX, eyeY, eyeZ);
    camera.lookAt(focus.x, aimY, focus.z);
    // 해는 화면 왼쪽 앞에서 든다 — 앞을 보는 두 옆면의 밝기가 갈린다
    const sunX = focus.x - 4.5,
      sunZ = focus.z + 7.5;
    sun.position.set(sunX, 13, sunZ);
    sun.target.position.set(focus.x, 0, focus.z);
    // 바닥은 카메라를 따라다니되 찍힌 칸은 제자리에 있게 한 칸씩만 옮긴다
    const columns = focus.x / GRID,
      rows = focus.z / GRID,
      floorX = Math.round(columns) * GRID,
      floorZ = Math.round(rows) * GRID;
    floor.position.set(floorX, 0, floorZ);
  }
}
