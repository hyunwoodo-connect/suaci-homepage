import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";

import { DUSK_MIDDLE } from "./palette";

// 그리는 틀: 렌더러·장면·카메라·빛. 카메라는 가게를 정면으로 보고, 라임이 나오면 그쪽으로 다가간다

/** 화각 — 좁게 잡아야 옆의 과일도 앞에서 본 원으로 보인다(판정이 원이다) */
const FOV = 20;
/** 화면에 다 들어와야 하는 네모(m): 세로 화면의 폭, 위와 아래 */
const FRAME_WIDTH = 3.02,
  FRAME_TOP = 5.62,
  FRAME_BOTTOM = -1.42;
/** 낮고 넓은 화면은 바닥을 덜 보여 주고 사람과 상자를 키운다. 위는 머리 장식이 가장 높은 아바타의 머리 위 사과까지 든다 */
const LOW_TOP = 5.56,
  LOW_BOTTOM = -0.62;
/** 이보다 낮으면(px) 낮은 화면이다 */
const LOW_HEIGHT = 520;
/** 카메라가 정면에서 조금 위에 있다(m) */
const RAISE = 1.5;

/** 그리는 틀 */
export class Stage {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(FOV, 1, 1, 80);
  private readonly renderer: THREE.WebGLRenderer;
  private readonly reflection: THREE.Texture;
  private readonly sun = new THREE.DirectionalLight(0xfff0dc, 2.1);
  /** 화면을 다 담는 거리(m)와 바라보는 높이 */
  private distance = 20;
  private middle = 2;
  /** 다가가는 정도(0..1)와 그 자리 */
  private zoom = 0;
  private readonly subject = new THREE.Vector3();
  private shake = 0;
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
    this.scene.background = new THREE.Color(DUSK_MIDDLE);
    this.reflection = bakeReflection(renderer);
    this.scene.environment = this.reflection;
    const sky = new THREE.HemisphereLight(0xfff3e4, 0xe08a5c, 1.25);
    const { sun } = this;
    sun.position.set(-3.2, 9.5, 9);
    sun.target.position.set(0, 1.6, 0);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.025;
    sun.shadow.radius = 3;
    Object.assign(sun.shadow.camera, {
      left: -3,
      right: 3,
      top: 4.2,
      bottom: -3.6,
      near: 2,
      far: 22,
    });
    this.scene.add(sky, sun, sun.target);
    this.resize();
  }

  /** 폭이 높이보다 넓은 화면인가(옆 진열대가 보인다) */
  get isWide(): boolean {
    return this.camera.aspect > 0.62;
  }

  /** 가로로 눕힌 폰처럼 낮은 화면인가 */
  get isLow(): boolean {
    return this.canvas.clientHeight < LOW_HEIGHT;
  }

  /** 캔버스 크기에 맞춘다 */
  resize() {
    const width = this.canvas.clientWidth || innerWidth,
      height = this.canvas.clientHeight || innerHeight;
    this.renderer.setSize(width, height, false);
    const { camera } = this;
    camera.aspect = width / height;
    const isLow = height < LOW_HEIGHT,
      top = isLow ? LOW_TOP : FRAME_TOP,
      bottom = isLow ? LOW_BOTTOM : FRAME_BOTTOM;
    const halfFov = THREE.MathUtils.degToRad(FOV) / 2,
      slope = Math.tan(halfFov);
    const forHeight = (top - bottom) / 2 / slope,
      forWidth = FRAME_WIDTH / 2 / (slope * camera.aspect);
    this.distance = Math.max(forHeight, forWidth);
    this.middle = (top + bottom) / 2;
    camera.updateProjectionMatrix();
  }

  /** 화면을 흔든다(0..1) */
  bump(power: number) {
    this.shake = Math.max(this.shake, power);
  }

  /** at 으로 다가간다(null 이면 제자리로) */
  update(dt: number, at: { x: number; y: number } | null) {
    this.time += dt;
    this.shake *= 1 - ease(8, dt);
    const rate = at ? 7 : 4;
    this.zoom += (Number(at !== null) - this.zoom) * ease(rate, dt);
    if (at) this.subject.set(at.x, at.y, 0);
    const phase = this.time * 62,
      jitter = Math.sin(phase) * 0.05 * this.shake,
      joltPhase = phase * 0.83,
      jolt = Math.cos(joltPhase) * 0.07 * this.shake;
    const lean = this.zoom * 0.12;
    const x = this.subject.x * lean + jitter,
      y = this.middle + (this.subject.y - this.middle) * lean + jolt;
    const distance = this.distance * (1 - 0.09 * this.zoom);
    const eyeY = y + RAISE;
    this.camera.position.set(x, eyeY, distance);
    this.camera.lookAt(x, y, 0);
  }

  /** 세계의 자리 → 캔버스의 자리(px) */
  project(x: number, y: number, z: number): { x: number; y: number } {
    this.spot.set(x, y, z).project(this.camera);
    return {
      x: ((this.spot.x + 1) / 2) * this.canvas.clientWidth,
      y: ((1 - this.spot.y) / 2) * this.canvas.clientHeight,
    };
  }

  /** 캔버스의 자리(px) → 깊이 z 인 면에서의 자리(m). out 에 담는다 */
  unproject(px: number, py: number, z: number, out: THREE.Vector3): THREE.Vector3 {
    const nx = (px / this.canvas.clientWidth) * 2 - 1,
      ny = 1 - (py / this.canvas.clientHeight) * 2;
    out.set(nx, ny, 0.5).unproject(this.camera);
    const eye = this.camera.position,
      t = (z - eye.z) / (out.z - eye.z);
    const x = eye.x + (out.x - eye.x) * t,
      y = eye.y + (out.y - eye.y) * t;
    return out.set(x, y, z);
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

/* ─── 내부 ─────────────────────────── */

// 과일에 비치는 것: 왼쪽 위의 큰 창과 오른쪽의 가는 창 — 반들거리는 하이라이트의 모양이 된다
function bakeReflection(renderer: THREE.WebGLRenderer): THREE.Texture {
  const room = new THREE.Scene();
  room.background = new THREE.Color(0.62, 0.42, 0.32);
  const pane = new THREE.PlaneGeometry(1, 1);
  const glows: THREE.MeshBasicMaterial[] = [];
  const hang = (spot: readonly [number, number, number], w: number, h: number, power: number) => {
    const material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
    material.color.setRGB(1, 0.94, 0.84).multiplyScalar(power);
    glows.push(material);
    const panel = new THREE.Mesh(pane, material);
    panel.position.set(...spot);
    panel.scale.set(w, h, 1);
    panel.lookAt(0, 0, 0);
    room.add(panel);
  };
  hang([-5, 6, 6], 2.9, 2.3, 34);
  hang([7, 2.5, 3], 0.7, 4.2, 14);
  hang([0, 9, -1], 8, 4, 1.6);
  hang([0, -7, 2], 12, 6, 0.5);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const { texture } = pmrem.fromScene(room, 0.015);
  pmrem.dispose();
  pane.dispose();
  for (const material of glows) material.dispose();
  return texture;
}
