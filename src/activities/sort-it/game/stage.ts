import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";
import { BaseStage } from "@/lib/game-kit/stage";

import { SKY_LOW, SKY_TOP } from "./palette";

// 그리는 틀: 렌더러·장면·카메라·빛. 카메라는 베란다를 정면에서 살짝 내려다보고, 화면이 어떤 모양이든
// 네 통과 사람이 다 들어오게 물러선다

/** 화각 — 좁게 잡아 통들이 찌그러져 보이지 않게 */
const FOV = 24;
/** 화면에 다 들어와야 하는 네모(m): 폭, 위와 아래 */
const FRAME_WIDTH = 2.62,
  FRAME_TOP = 3.72,
  FRAME_BOTTOM = -0.95;
/** 세로로 남는 자리는 아래에 더 준다 — 위는 판과 단추, 아래는 엄지의 자리다 */
const SPARE_BELOW = 0.4;
/** 카메라가 정면보다 이만큼 위에 있다(m) */
const RAISE = 2.1;

/** 그리는 틀 */
export class Stage extends BaseStage {
  private readonly sky: THREE.Texture;
  private readonly sun = new THREE.DirectionalLight(0xfff1da, 2.0);
  private distance = 14;
  private middle = 1.5;
  private shake = 0;
  private zoom = 0;
  private wantedZoom = 0;
  private time = 0;

  constructor(canvas: HTMLCanvasElement) {
    const camera = new THREE.PerspectiveCamera(FOV, 1, 1, 90);
    super(canvas, camera);
    this.sky = paintSky();
    this.scene.background = this.sky;
    const room = bakeReflection(this.renderer);
    this.reflect(room);
    const air = new THREE.HemisphereLight(0xeaf6ff, 0xf3dcc0, 1.15);
    const { sun } = this;
    sun.position.set(-4.5, 9, 7.5);
    sun.target.position.set(0, 1, 0);
    const view = { left: -3.4, right: 3.4, top: 4.4, bottom: -3, near: 2, far: 24 };
    this.shade(sun, { view, radius: 4 });
    this.scene.add(air, sun, sun.target);
    this.resize();
  }

  /** 가로로 눕힌 폰처럼 낮은 화면인가 */
  get isLow(): boolean {
    return this.canvas.clientHeight < 520;
  }

  /** 캔버스 크기에 맞춘다 */
  resize() {
    const { width, height } = this.fitCanvas();
    const { camera } = this;
    camera.aspect = width / height;
    const halfFov = THREE.MathUtils.degToRad(FOV) / 2,
      slope = Math.tan(halfFov);
    const tall = FRAME_TOP - FRAME_BOTTOM,
      forHeight = tall / 2 / slope,
      forWidth = FRAME_WIDTH / 2 / (slope * camera.aspect);
    this.distance = Math.max(forHeight, forWidth);
    const seen = this.distance * slope * 2,
      spare = seen - tall;
    this.middle = (FRAME_TOP + FRAME_BOTTOM) / 2 + spare * (0.5 - SPARE_BELOW);
    camera.updateProjectionMatrix();
    this.place();
  }

  /** 화면을 흔든다(0..1) */
  bump(power: number) {
    this.shake = Math.max(this.shake, power);
  }

  /** 다가간다(0..1) — 끝 장면 */
  lean(zoom: number) {
    this.wantedZoom = zoom;
  }

  update(dt: number) {
    this.time += dt;
    this.shake *= 1 - ease(9, dt);
    this.zoom += (this.wantedZoom - this.zoom) * ease(2.2, dt);
    this.place();
  }

  /** 치운다 */
  dispose() {
    this.sky.dispose();
    super.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  private place() {
    const phase = this.time * 58,
      jitter = Math.sin(phase) * 0.05 * this.shake,
      joltPhase = phase * 0.81,
      jolt = Math.cos(joltPhase) * 0.07 * this.shake;
    const distance = this.distance * (1 - 0.04 * this.zoom),
      y = this.middle + jolt,
      eyeY = y + RAISE;
    this.camera.position.set(jitter, eyeY, distance);
    this.camera.lookAt(jitter, y, 0);
  }
}

/* ─── 내부 ─────────────────────────── */

// 아침 하늘: 위는 파랗고 난간 너머 지평선은 뿌옇다
function paintSky(): THREE.Texture {
  const pad = document.createElement("canvas");
  pad.width = 4;
  pad.height = 256;
  const pen = pad.getContext("2d");
  if (pen) {
    const fade = pen.createLinearGradient(0, 0, 0, 256);
    fade.addColorStop(0, SKY_TOP);
    fade.addColorStop(0.62, SKY_LOW);
    fade.addColorStop(1, SKY_LOW);
    pen.fillStyle = fade;
    pen.fillRect(0, 0, 4, 256);
  }
  const texture = new THREE.CanvasTexture(pad);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

// 반들거리는 장난감에 비치는 것: 왼쪽 위의 해와 넓은 하늘
function bakeReflection(renderer: THREE.WebGLRenderer): THREE.Texture {
  const room = new THREE.Scene();
  room.background = new THREE.Color(0.55, 0.66, 0.74);
  const pane = new THREE.PlaneGeometry(1, 1);
  const glows: THREE.MeshBasicMaterial[] = [];
  const hang = (spot: readonly [number, number, number], w: number, h: number, power: number) => {
    const material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
    material.color.setRGB(1, 0.97, 0.9).multiplyScalar(power);
    glows.push(material);
    const panel = new THREE.Mesh(pane, material);
    panel.position.set(...spot);
    panel.scale.set(w, h, 1);
    panel.lookAt(0, 0, 0);
    room.add(panel);
  };
  hang([-5, 6, 6], 3, 2.4, 26);
  hang([6, 3, 4], 0.8, 4, 9);
  hang([0, 9, -1], 9, 5, 1.8);
  hang([0, -7, 2], 12, 6, 0.9);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const { texture } = pmrem.fromScene(room, 0.02);
  pmrem.dispose();
  pane.dispose();
  for (const material of glows) material.dispose();
  return texture;
}
