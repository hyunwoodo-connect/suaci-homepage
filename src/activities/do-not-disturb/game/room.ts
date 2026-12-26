import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

import { ease } from "@/lib/avatar/motion";

import {
  CUSHION,
  CUSHION_PALE,
  FLOOR,
  FRAME,
  LAMP_GLOW,
  LAMP_POLE,
  LAMP_SHADE,
  LEAF,
  PICTURE,
  POT,
  RUG,
  RUG_RING,
  SHELF,
  SOFA,
  SOFA_DARK,
  WALL,
  WALL_LOW,
} from "./palette";
import type { Placement, Triple } from "./solid";
import { join, part } from "./solid";
import { Sky } from "./sky";

// 퇴근한 저녁의 거실: 귤색 소파, 그 위의 창, 휘어진 스탠드. 가구는 모두 한 덩어리로 합쳐 한 번에 그린다.
// 알림을 끌수록 창밖이 밤이 되고 달이 뜬다 — 다 끄면 방의 불이 낮아지고 스탠드만 남는다

/** 소파에 앉는 자리: 방석 윗면의 높이·앞뒤(m) */
export const SEAT = { y: 0.52, z: -0.02 } as const;
/** 벽의 z */
const WALL_Z = -0.78;
/** 창의 가운데와 크기 */
const WINDOW = { x: 0.16, y: 2.12, width: 1.12, height: 1.36 } as const;
/** 스탠드 갓의 자리 */
const SHADE_AT = [-0.62, 1.86, 0.02] as const;
/** 갓 아래 벽에 번지는 불빛, 창밖 하늘의 자리 */
const GLOW_AT = [SHADE_AT[0], SHADE_AT[1] - 0.25, WALL_Z + 0.02] as const,
  SKY_AT = [WINDOW.x, WINDOW.y, WALL_Z + 0.005] as const;
const TURN = Math.PI * 2,
  QUARTER = Math.PI / 2;

/** 거실 */
export class Room {
  readonly root = new THREE.Group();
  private readonly solid: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private readonly shade: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private readonly glow: THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>;
  private readonly glowMap: THREE.CanvasTexture;
  private readonly sky: Sky;
  private night = 0;
  private cozy = 0;

  constructor() {
    const parts = [...buildShell(), ...buildSofa(), ...buildLamp(), ...buildDecor()];
    const geometry = join(parts);
    const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78 });
    this.solid = new THREE.Mesh(geometry, material);
    this.solid.castShadow = true;
    this.solid.receiveShadow = true;

    const dome = new THREE.SphereGeometry(0.2, 20, 10, 0, TURN, 0, QUARTER);
    const shadeMaterial = new THREE.MeshStandardMaterial({
      color: LAMP_SHADE,
      emissive: LAMP_GLOW,
      emissiveIntensity: 0.35,
      roughness: 0.5,
      side: THREE.DoubleSide,
    });
    this.shade = new THREE.Mesh(dome, shadeMaterial);
    this.shade.position.set(...SHADE_AT);

    this.glowMap = paintGlow();
    const pool = new THREE.CircleGeometry(1.1, 32);
    const glowMaterial = new THREE.MeshBasicMaterial({
      map: this.glowMap,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      opacity: 0.14,
    });
    this.glow = new THREE.Mesh(pool, glowMaterial);
    this.glow.position.set(...GLOW_AT);

    this.sky = new Sky(WINDOW.width, WINDOW.height);
    this.sky.root.position.set(...SKY_AT);
    this.root.add(this.solid, this.shade, this.glow, this.sky.root);
  }

  /** 한 프레임: progress(0..1)만큼 밤이 깊고, isOff 면 방의 불이 낮아진다. 지금의 어둑함(0..1)을 돌려준다 */
  update(dt: number, progress: number, isOff: boolean): number {
    this.night += (progress - this.night) * ease(2.5, dt);
    this.cozy += (Number(isOff) - this.cozy) * ease(3, dt);
    this.sky.update(dt, this.night, this.cozy);
    this.shade.material.emissiveIntensity = 0.35 + 0.9 * this.cozy;
    this.glow.material.opacity = 0.14 + 0.2 * this.cozy;
    return this.cozy;
  }

  /** 다시 저녁으로(판을 새로 시작할 때) */
  reset() {
    this.night = 0;
    this.cozy = 0;
  }

  /** 치운다 */
  dispose() {
    this.solid.geometry.dispose();
    this.solid.material.dispose();
    this.shade.geometry.dispose();
    this.shade.material.dispose();
    this.glow.geometry.dispose();
    this.glow.material.dispose();
    this.glowMap.dispose();
    this.sky.dispose();
  }
}

/* ─── 내부 ─────────────────────────── */

/** 상자 하나: 크기·색·자리(·돌림). round 가 있으면 모서리를 굴린다 */
interface Slab extends Placement {
  box: Triple;
  color: string;
  round?: number;
}

const FLAT: Triple = [-Math.PI / 2, 0, 0];
/** 벽의 두께 가운데 */
const WALL_MID = WALL_Z - 0.05;
/** 벽에 붙은 것들의 z: 걸레받이·창틀·창턱·액자·액자 속·선반·낮은 장·장의 윗판 */
const SKIRT_Z = WALL_Z + 0.025,
  PANE_Z = WALL_Z + 0.04,
  SILL_Z = WALL_Z + 0.08,
  FRAME_Z = WALL_Z + 0.03,
  ART_Z = WALL_Z + 0.035,
  SHELF_Z = WALL_Z + 0.12,
  CHEST_Z = WALL_Z + 0.26,
  CHEST_TOP_Z = WALL_Z + 0.27,
  CHEST_PLANT_Z = WALL_Z + 0.28;
/** 창틀의 바깥 가장자리 */
const EDGE = {
  left: WINDOW.x - WINDOW.width / 2 - 0.04,
  right: WINDOW.x + WINDOW.width / 2 + 0.04,
  top: WINDOW.y + WINDOW.height / 2 + 0.04,
  bottom: WINDOW.y - WINDOW.height / 2 - 0.04,
} as const;
const EDGE_WIDTH = EDGE.right - EDGE.left;

// 바닥, 창 자리를 비우고 네 조각으로 두른 벽, 걸레받이, 창틀
const SHELL: readonly Slab[] = [
  { box: [16, 0.1, 9], color: FLOOR, at: [0, -0.05, 1.5] },
  { box: [8 + EDGE.left, 8, 0.1], color: WALL, at: [(EDGE.left - 8) / 2, 4, WALL_MID] },
  { box: [8 - EDGE.right, 8, 0.1], color: WALL, at: [(EDGE.right + 8) / 2, 4, WALL_MID] },
  {
    box: [EDGE_WIDTH, 8 - EDGE.top, 0.1],
    color: WALL,
    at: [WINDOW.x, (EDGE.top + 8) / 2, WALL_MID],
  },
  { box: [EDGE_WIDTH, EDGE.bottom, 0.1], color: WALL, at: [WINDOW.x, EDGE.bottom / 2, WALL_MID] },
  { box: [16, 0.16, 0.05], color: WALL_LOW, at: [0, 0.08, SKIRT_Z] },
  { box: [WINDOW.width + 0.16, 0.08, 0.1], color: FRAME, at: [WINDOW.x, EDGE.top, PANE_Z] },
  { box: [WINDOW.width + 0.28, 0.09, 0.2], color: FRAME, at: [WINDOW.x, EDGE.bottom, SILL_Z] },
  { box: [0.08, WINDOW.height + 0.08, 0.1], color: FRAME, at: [EDGE.left, WINDOW.y, PANE_Z] },
  { box: [0.08, WINDOW.height + 0.08, 0.1], color: FRAME, at: [EDGE.right, WINDOW.y, PANE_Z] },
  { box: [0.045, WINDOW.height, 0.06], color: FRAME, at: [WINDOW.x, WINDOW.y, PANE_Z] },
  { box: [WINDOW.width, 0.045, 0.06], color: FRAME, at: [WINDOW.x, WINDOW.y + 0.12, PANE_Z] },
];

// 소파: 받침·등받이·등 쿠션 둘·방석 둘·팔걸이 둘, 그리고 쿠션
const SOFA_PARTS: readonly Slab[] = [
  { box: [2.3, 0.26, 0.95], round: 0.08, color: SOFA_DARK, at: [0, 0.26, -0.25] },
  { box: [2.3, 0.8, 0.26], round: 0.12, color: SOFA_DARK, at: [0, 0.7, -0.64], turn: [-0.1, 0, 0] },
  { box: [1.0, 0.66, 0.2], round: 0.1, color: SOFA, at: [-0.52, 0.86, -0.5], turn: [-0.16, 0, 0] },
  { box: [1.0, 0.66, 0.2], round: 0.1, color: SOFA, at: [0.52, 0.86, -0.5], turn: [-0.16, 0, 0] },
  { box: [1.02, 0.17, 0.78], round: 0.075, color: SOFA, at: [-0.52, 0.44, -0.14] },
  { box: [1.02, 0.17, 0.78], round: 0.075, color: SOFA, at: [0.52, 0.44, -0.14] },
  { box: [0.3, 0.62, 0.98], round: 0.12, color: SOFA_DARK, at: [-1.22, 0.44, -0.25] },
  { box: [0.3, 0.62, 0.98], round: 0.12, color: SOFA_DARK, at: [1.22, 0.44, -0.25] },
  {
    box: [0.38, 0.4, 0.15],
    round: 0.07,
    color: CUSHION,
    at: [0.6, 0.76, -0.38],
    turn: [-0.3, -0.25, 0.2],
  },
  {
    box: [0.34, 0.34, 0.14],
    round: 0.065,
    color: CUSHION_PALE,
    at: [-0.62, 0.73, -0.4],
    turn: [-0.3, 0.3, -0.25],
  },
];
/** 소파 다리 넷의 자리 */
const SOFA_LEGS: readonly Triple[] = [
  [-1.1, 0.07, -0.6],
  [-1.1, 0.07, 0.12],
  [1.1, 0.07, -0.6],
  [1.1, 0.07, 0.12],
];

// 넓은 화면에서 보이는 옆 벽: 선반 둘, 액자 둘, 낮은 장, 그리고 책
const DECOR: readonly Slab[] = [
  { box: [0.9, 0.05, 0.24], color: SHELF, at: [-2.3, 1.95, SHELF_Z] },
  { box: [0.9, 0.05, 0.24], color: SHELF, at: [-2.3, 1.4, SHELF_Z] },
  { box: [0.62, 0.8, 0.05], round: 0.02, color: FRAME, at: [1.62, 2.2, FRAME_Z] },
  { box: [0.5, 0.68, 0.06], round: 0.02, color: PICTURE, at: [1.62, 2.2, ART_Z] },
  { box: [0.4, 0.4, 0.05], round: 0.02, color: FRAME, at: [2.3, 2.42, FRAME_Z] },
  { box: [0.3, 0.3, 0.06], round: 0.02, color: CUSHION, at: [2.3, 2.42, ART_Z] },
  { box: [1.3, 0.62, 0.42], round: 0.04, color: FRAME, at: [2.45, 0.4, CHEST_Z] },
  { box: [1.2, 0.02, 0.44], color: WALL_LOW, at: [2.45, 0.42, CHEST_TOP_Z] },
  { box: [0.07, 0.3, 0.17], color: PICTURE, at: [-2.62, 2.125, SHELF_Z] },
  { box: [0.07, 0.24, 0.17], color: CUSHION, at: [-2.54, 2.095, SHELF_Z] },
  { box: [0.07, 0.32, 0.17], color: LAMP_SHADE, at: [-2.46, 2.135, SHELF_Z] },
  { box: [0.07, 0.26, 0.17], color: WALL_LOW, at: [-2.38, 2.105, SHELF_Z] },
  { box: [0.07, 0.22, 0.17], color: SOFA, at: [-2.12, 2.085, SHELF_Z] },
  { box: [0.07, 0.28, 0.17], color: CUSHION_PALE, at: [-2.04, 2.115, SHELF_Z] },
];
/** 화분: 자리와 크기의 배 */
const PLANTS: readonly { at: Triple; size: number }[] = [
  { at: [-2.42, 1.425, SHELF_Z], size: 0.7 },
  { at: [2.2, 0.71, CHEST_PLANT_Z], size: 1 },
  { at: [-3.1, 0, -0.3], size: 2.1 },
];
/** 스탠드의 대가 지나는 점들: 바닥의 받침에서 소파 위로 휘어 올라온다 */
const LAMP_PATH: readonly Triple[] = [
  [-1.62, 0.04, -0.5],
  [-1.62, 1.3, -0.5],
  [-1.4, 2.12, -0.4],
  [-0.9, 2.2, -0.15],
  [SHADE_AT[0], SHADE_AT[1] + 0.19, SHADE_AT[2]],
];

function slab(spec: Slab): THREE.BufferGeometry {
  const [width, height, depth] = spec.box;
  const geometry = spec.round
    ? new RoundedBoxGeometry(width, height, depth, 4, spec.round)
    : new THREE.BoxGeometry(width, height, depth);
  return part(geometry, spec.color, spec);
}

function buildShell(): THREE.BufferGeometry[] {
  const ring = new THREE.RingGeometry(0.7, 0.8, 48),
    rug = new THREE.CircleGeometry(0.95, 48);
  return [
    ...SHELL.map((spec) => slab(spec)),
    part(rug, RUG, { at: [0, 0.004, 0.55], turn: FLAT }),
    part(ring, RUG_RING, { at: [0, 0.007, 0.55], turn: FLAT }),
  ];
}

function buildSofa(): THREE.BufferGeometry[] {
  const legs = SOFA_LEGS.map((at) => {
    const leg = new THREE.CylinderGeometry(0.035, 0.025, 0.14, 10);
    return part(leg, FRAME, { at });
  });
  return [...SOFA_PARTS.map((spec) => slab(spec)), ...legs];
}

function buildLamp(): THREE.BufferGeometry[] {
  const points = LAMP_PATH.map((at) => new THREE.Vector3(...at));
  const path = new THREE.CatmullRomCurve3(points);
  const pole = new THREE.TubeGeometry(path, 40, 0.022, 8),
    foot = new THREE.CylinderGeometry(0.24, 0.26, 0.06, 24);
  return [part(pole, LAMP_POLE), part(foot, LAMP_POLE, { at: [-1.62, 0.03, -0.5] })];
}

function buildDecor(): THREE.BufferGeometry[] {
  return [
    ...DECOR.map((spec) => slab(spec)),
    ...PLANTS.flatMap((spot) => plant(spot.at, spot.size)),
  ];
}

// 화분 하나: 가운데 잎은 곧게, 둘레의 넷은 바깥으로 기운다
function plant(at: Triple, size: number): THREE.BufferGeometry[] {
  const [x, y, z] = at;
  const radius = 0.1 * size,
    foot = 0.075 * size,
    tallPot = 0.17 * size;
  const pot = new THREE.CylinderGeometry(radius, foot, tallPot, 14);
  const potY = y + tallPot / 2;
  const parts = [part(pot, POT, { at: [x, potY, z] })];
  for (let i = 0; i < 5; i += 1) {
    const leaf = new THREE.SphereGeometry(radius, 10, 8);
    const turn = (i / 5) * Math.PI * 2,
      lean = i === 0 ? 0 : 0.55,
      tall = (i === 0 ? 0.42 : 0.3) * size;
    const side = Math.sin(turn) * lean;
    const leafAt: Triple = [x + side * 0.16 * size, y + tallPot + tall * 0.55, z],
      leafSize: Triple = [0.55, tall / (0.2 * size), 0.3];
    const blade = part(leaf, LEAF, { at: leafAt, turn: [0, 0, -side], size: leafSize });
    parts.push(blade);
  }
  return parts;
}

// 스탠드 아래 벽에 번지는 불빛
function paintGlow(): THREE.CanvasTexture {
  const size = 128;
  const pad = document.createElement("canvas");
  pad.width = size;
  pad.height = size;
  const pen = pad.getContext("2d");
  if (pen) {
    const fade = pen.createRadialGradient(64, 64, 4, 64, 64, 64);
    fade.addColorStop(0, "rgba(255,170,90,1)");
    fade.addColorStop(1, "rgba(255,170,90,0)");
    pen.fillStyle = fade;
    pen.fillRect(0, 0, size, size);
  }
  const map = new THREE.CanvasTexture(pad);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}
