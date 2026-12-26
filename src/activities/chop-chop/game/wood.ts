import * as THREE from "three";

import type { Kind } from "./rules";
import {
  BARK,
  BARK_BIRCH,
  BARK_THICK,
  BARK_WET,
  GOLD,
  HEARTWOOD,
  KNOT,
  MOSS,
  RINGS,
} from "./palette";

// 나무의 모양과 재질: 통나무(껍질 + 나이테가 보이는 윗면), 옹이(잘린 가지), 쪼갠 반쪽. 모든 통나무가 같은 모양·재질을 나눠 쓴다

/** 통나무의 반지름·높이(m). 굵은 것은 THICK_SCALE 배 */
export const LOG_RADIUS = 0.2,
  LOG_HEIGHT = 0.46,
  THICK_SCALE = 1.5;
const LOG_WIDE = LOG_RADIUS * 2,
  FULL_TURN = Math.PI * 2;

/** 종류마다의 껍질 재질 */
type Barks = Record<Kind, THREE.MeshStandardMaterial>;

/** 나무의 모양과 재질 묶음 */
export class Wood {
  /** 온 통나무의 옆면·윗면, 반쪽의 옆면·자른 면·윗면, 옹이 */
  readonly side = new THREE.CylinderGeometry(LOG_RADIUS, LOG_RADIUS, LOG_HEIGHT, 22, 1, true);
  readonly cap = new THREE.CircleGeometry(LOG_RADIUS, 22);
  readonly halfSide: THREE.CylinderGeometry;
  readonly halfCap: THREE.CircleGeometry;
  readonly cut = new THREE.PlaneGeometry(LOG_WIDE, LOG_HEIGHT);
  readonly stub = new THREE.CylinderGeometry(0.09, 0.105, 0.24, 12);
  readonly stubCap = new THREE.CircleGeometry(0.09, 14);
  readonly barks: Barks;
  readonly heart: THREE.MeshStandardMaterial;
  readonly goldHeart: THREE.MeshStandardMaterial;
  readonly flesh: THREE.MeshStandardMaterial;
  readonly knot: THREE.MeshStandardMaterial;
  private readonly textures: THREE.Texture[] = [];

  constructor() {
    const half = Math.PI;
    this.halfSide = new THREE.CylinderGeometry(
      LOG_RADIUS,
      LOG_RADIUS,
      LOG_HEIGHT,
      12,
      1,
      true,
      0,
      half,
    );
    this.halfCap = new THREE.CircleGeometry(LOG_RADIUS, 12, 0, half);
    const drawn = ringsTexture(),
      rings = this.keep(drawn);
    this.barks = {
      plain: this.bark(BARK_BIRCH, "#5b4636", 0.7, 0),
      knot: this.bark(BARK, "#5f381f", 0.8, 0),
      squirrel: this.bark(BARK, "#5f381f", 0.8, 0),
      thick: this.bark(BARK_THICK, "#3f2416", 0.85, 0),
      wet: this.bark(BARK_WET, MOSS, 0.16, 0),
      gold: this.bark(GOLD, "#fff3a8", 0.3, 0.35),
    };
    this.barks.gold.emissive.set("#b07000");
    this.heart = new THREE.MeshStandardMaterial({ map: rings, roughness: 0.75 });
    this.goldHeart = new THREE.MeshStandardMaterial({
      color: "#ffe27a",
      roughness: 0.3,
      metalness: 0.3,
      emissive: "#a06a00",
    });
    this.flesh = new THREE.MeshStandardMaterial({
      color: HEARTWOOD,
      roughness: 0.8,
      side: THREE.DoubleSide,
    });
    this.knot = new THREE.MeshStandardMaterial({ color: KNOT, roughness: 0.9 });
  }

  /** 그 종류의 윗면 재질 */
  heartOf(kind: Kind): THREE.MeshStandardMaterial {
    return kind === "gold" ? this.goldHeart : this.heart;
  }

  /** 치운다 */
  dispose() {
    const shapes = [this.side, this.cap, this.halfSide, this.halfCap, this.cut, this.stub];
    for (const shape of shapes) shape.dispose();
    this.stubCap.dispose();
    for (const material of Object.values(this.barks)) material.dispose();
    for (const material of [this.heart, this.goldHeart, this.flesh, this.knot]) material.dispose();
    for (const texture of this.textures) texture.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  private keep<T extends THREE.Texture>(texture: T): T {
    this.textures.push(texture);
    return texture;
  }

  private bark(base: string, mark: string, roughness: number, metalness: number) {
    const drawn = barkTexture(base, mark),
      map = this.keep(drawn);
    return new THREE.MeshStandardMaterial({ map, roughness, metalness });
  }
}

/* ─── 내부 ─────────────────────────── */

// 껍질: 바탕색에 세로로 긴 줄무늬(자작은 가로 줄)
function barkTexture(base: string, mark: string): THREE.CanvasTexture {
  const size = 128;
  const pad = document.createElement("canvas");
  pad.width = size;
  pad.height = size;
  const pen = pad.getContext("2d");
  let state = 5;
  const rand = () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
  const isBirch = base === BARK_BIRCH;
  if (pen) {
    pen.fillStyle = base;
    pen.fillRect(0, 0, size, size);
    pen.fillStyle = mark;
    pen.globalAlpha = isBirch ? 0.8 : 0.55;
    for (let i = 0; i < 26; i += 1) {
      const x = rand() * size,
        y = rand() * size,
        long = 10 + rand() * 26,
        thin = 2 + rand() * 3;
      const short = long * 0.7;
      if (isBirch) pen.fillRect(x, y, short, thin);
      else pen.fillRect(x, y, thin, long);
    }
  }
  const map = new THREE.CanvasTexture(pad);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.repeat.x = 3;
  return map;
}

// 나이테가 보이는 속살
function ringsTexture(): THREE.CanvasTexture {
  const size = 128,
    half = size / 2;
  const pad = document.createElement("canvas");
  pad.width = size;
  pad.height = size;
  const pen = pad.getContext("2d");
  if (pen) {
    pen.fillStyle = HEARTWOOD;
    pen.fillRect(0, 0, size, size);
    pen.strokeStyle = RINGS;
    pen.lineWidth = 3;
    for (const r of [10, 24, 38, 52]) {
      pen.beginPath();
      pen.arc(half, half, r, 0, FULL_TURN);
      pen.stroke();
    }
    pen.lineWidth = 9;
    pen.strokeStyle = "#b9763f";
    pen.beginPath();
    pen.arc(half, half, 60, 0, FULL_TURN);
    pen.stroke();
  }
  const map = new THREE.CanvasTexture(pad);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}
