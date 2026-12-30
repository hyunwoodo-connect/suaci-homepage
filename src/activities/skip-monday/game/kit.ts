import * as THREE from "three";

import { dropUnusedMaps } from "@/lib/asset-kit/material";
import { say } from "@/lib/game-words";

import type { ModelKey } from "./assets";
import { BLUE, RED, TYPE } from "./palette";
import { printBall, printEdges, printNote, printSun, printTorn } from "./print";
import { buildClip, buildMug, buildParasol, buildPencil, buildPin, buildStack } from "./shapes";

// 화면에 나가는 말
const MTG_TEXT = say({ ko: "회의", en: "MTG", ja: "会議" }),
  OT_TEXT = say({ ko: "야근", en: "OT", ja: "残業" }),
  OFF_TEXT = say({ ko: "공휴일", en: "OFF", ja: "祝日" });

// 여러 칸과 섬이 같이 쓰는 모양과 재질. 한 번 만들어 두고 주가 바뀌어도 다시 쓴다

/** 날짜 칸의 높이(m) */
export const BLOCK_HEIGHT = 1.15;

/** 같이 쓰는 모양과 재질 */
export class Kit {
  readonly stacks = [buildStack(1), buildStack(2), buildStack(3)];
  /** 위를 보고 누운 1×1 종이 */
  readonly page = flatPage();
  readonly note = curledNote();
  readonly ring = penRing();
  readonly torn = printTorn();
  private readonly edgeMap = printEdges();
  readonly edge = new THREE.MeshLambertMaterial({ map: this.edgeMap });
  readonly nightEdge = new THREE.MeshLambertMaterial({ map: this.edgeMap, color: "#4a5060" });
  readonly notes = {
    meeting: noteMaterial(MTG_TEXT),
    overtime: noteMaterial(OT_TEXT),
    holiday: noteMaterial(OFF_TEXT),
  };
  readonly pen = new THREE.MeshBasicMaterial({ color: RED });
  /** 꼭짓점 색을 그대로 쓰는 매끈한 장난감 */
  readonly toy = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42 });
  readonly pencil = buildPencil();
  readonly clips = [buildClip(BLUE), buildClip("#8b98a8"), buildClip(TYPE)];
  readonly pins = [buildPin(RED), buildPin(BLUE)];
  readonly mug = buildMug();
  readonly parasols = [buildParasol(RED), buildParasol(BLUE)];
  readonly ball = new THREE.SphereGeometry(0.36, 24, 16);
  readonly ballMap = printBall();
  readonly sunMap = printSun();
  private readonly models = new Map<ModelKey, THREE.Group>();

  constructor() {
    this.toy.envMapIntensity = 0.5;
  }

  /** 받은 모델을 둔다 */
  store(key: ModelKey, scene: THREE.Group) {
    scene.traverse((c) => {
      if (!(c instanceof THREE.Mesh)) return;
      const material = c.material as THREE.MeshStandardMaterial;
      dropUnusedMaps(material);
      material.metalness = 0;
      material.roughness = 0.4;
      material.envMapIntensity = 0.5;
      c.castShadow = true;
      c.receiveShadow = true;
    });
    this.models.set(key, scene);
  }

  /** 모델 한 벌(모양은 같이 쓰고 재질은 새로 — 섬마다 번지는 때가 다르다) */
  copy(key: ModelKey): { root: THREE.Group; materials: THREE.Material[] } {
    const root = this.models.get(key)?.clone() ?? new THREE.Group();
    const materials: THREE.Material[] = [];
    root.traverse((c) => {
      if (!(c instanceof THREE.Mesh)) return;
      const material = (c.material as THREE.Material).clone();
      c.material = material;
      materials.push(material);
    });
    return { root, materials };
  }

  /** 치운다 */
  dispose() {
    const shapes = [
      ...this.stacks,
      ...this.clips,
      ...this.pins,
      ...this.parasols,
      ...[this.page, this.note, this.ring, this.pencil, this.mug, this.ball],
    ];
    for (const shape of shapes) shape.dispose();
    const materials = [this.edge, ...Object.values(this.notes)];
    for (const material of materials) {
      material.map?.dispose();
      material.dispose();
    }
    for (const material of [this.nightEdge, this.pen, this.toy]) material.dispose();
    for (const map of [this.torn, this.ballMap, this.sunMap]) map.dispose();
    for (const scene of this.models.values()) disposeModel(scene);
  }
}

/* ─── 내부 ─────────────────────────── */

/** 서 있는 종이를 눕히는 각 */
const FLAT = -Math.PI / 2;

// 들린 끝의 뒷면도 보인다
function noteMaterial(text: string): THREE.MeshLambertMaterial {
  const map = printNote(text);
  return new THREE.MeshLambertMaterial({ map, side: THREE.DoubleSide });
}

function flatPage(): THREE.PlaneGeometry {
  const page = new THREE.PlaneGeometry(1, 1);
  page.rotateX(FLAT);
  return page;
}

// 쪽지: 윗변만 붙고 아래로 갈수록 들린다
function curledNote(): THREE.PlaneGeometry {
  const note = new THREE.PlaneGeometry(1, 1, 1, 6);
  note.translate(0, -0.5, 0);
  const at = note.attributes.position;
  for (let i = 0; i < at.count; i += 1) {
    const lift = at.getY(i) ** 2 * 0.24;
    at.setZ(i, lift);
  }
  note.computeVertexNormals();
  return note;
}

/** 빨간 펜 동그라미의 마디 수 */
const RING_STEPS = 56;

// 빨간 펜으로 숫자에 친 동그라미(반지름 1). 끝이 처음과 어긋나 손으로 그린 티가 난다. 차례대로 이어져 있어 앞에서부터 조금씩 그려 보일 수 있다
function penRing(): THREE.BufferGeometry {
  const positions: number[] = [],
    index: number[] = [];
  for (let i = 0; i <= RING_STEPS; i += 1) {
    const u = i / RING_STEPS,
      angle = -2.3 + u * Math.PI * 2.16;
    const twice = angle * 2,
      along = u * Math.PI;
    const radius = 1.04 - u * 0.1 + Math.sin(twice) * 0.03,
      pressure = Math.sin(along),
      width = 0.035 + pressure * 0.045;
    for (const side of [-width, width]) {
      const away = radius + side;
      const x = Math.cos(angle) * away * 1.1,
        z = -Math.sin(angle) * away * 0.86;
      positions.push(x, 0, z);
    }
    if (i === RING_STEPS) break;
    const a = i * 2,
      b = a + 1,
      c = a + 2,
      d = a + 3;
    index.push(a, b, c, b, d, c);
  }
  const ring = new THREE.BufferGeometry();
  const attribute = new THREE.Float32BufferAttribute(positions, 3);
  ring.setAttribute("position", attribute);
  ring.setIndex(index);
  return ring;
}

function disposeModel(scene: THREE.Group) {
  scene.traverse((c) => {
    if (!(c instanceof THREE.Mesh)) return;
    const material = c.material as THREE.MeshStandardMaterial;
    c.geometry.dispose();
    material.map?.dispose();
    material.dispose();
  });
}
