import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";

import { BOX_HEIGHT } from "./field";
import { EYE, GLINT } from "./palette";
import { Solid, toyMaterial } from "./solid";
import { GOAL } from "./tapes";

// 상자에서 나온 물건들: 눈 달린 풍선 장난감 열 가지(받은 모델). 뜯기면 상자에서 튀어 올라 사람 손에 들려 우리 쪽에 내밀렸다가,
// 상자 앞 바닥의 제자리로 통 내려앉는다. 끝에는 사람 앞으로 둥글게 모여 들썩인다

/** 튀어 올라 손에 닿기까지(초) · 손에서 바닥에 내려앉기까지(초) */
const RISE_SECONDS = 0.28,
  LAND_SECONDS = 0.38;
/** 한 줄에 놓는 수 · 옆 칸까지(m) · 첫 줄과 둘째 줄의 자리(z, m) */
const PER_ROW = GOAL / 2,
  GAP = 0.135,
  ROWS = [0.35, 0.45] as const;
/** 끝 장면: 두 줄이 사람 무릎 앞으로 당겨 와(z, m) 가운데가 우리 쪽으로 불룩한 둥근 줄이 된다 · 불룩한 깊이(m) · 커지는 배 */
const FRONT_ROWS = [-0.24, -0.03] as const,
  BULGE = 0.08,
  GROW = 0.3;

/** 물건 한 가지: 받을 모델의 이름 · 얼굴이 우리 쪽을 보게 돌리는 각(rad) · 눈 높이(키의 몇 배) · 눈 사이의 반(m) */
interface Kind {
  key: string;
  turn: number;
  eyeY: number;
  gap: number;
}

/** 받은 모델은 얼굴이 +x 를 본다 — 우리 쪽(+z)으로 돌린다 */
const FACE = -Math.PI / 2;
/** 상자에서 나오는 차례대로 */
const KINDS: readonly Kind[] = [
  { key: "teapot", turn: FACE, eyeY: 0.5, gap: 0.026 },
  { key: "donut", turn: FACE, eyeY: 0.3, gap: 0.03 },
  { key: "clock", turn: FACE, eyeY: 0.36, gap: 0.024 },
  { key: "macaron", turn: FACE, eyeY: 0.5, gap: 0.026 },
  { key: "board", turn: 0, eyeY: 0.5, gap: 0.03 },
  { key: "cupcake", turn: FACE, eyeY: 0.28, gap: 0.024 },
  { key: "bag", turn: FACE, eyeY: 0.3, gap: 0.028 },
  { key: "top", turn: FACE, eyeY: 0.6, gap: 0.028 },
  { key: "bouquet", turn: FACE, eyeY: 0.25, gap: 0.018 },
  { key: "pup", turn: FACE, eyeY: 0.8, gap: 0.016 },
];
/** 물건의 가장 긴 변(m) */
const FIT = 0.165;

/** 물건 하나의 움직임: 상자 속 · 올라가는 중 · 손에 들림 · 내려가는 중 · 바닥 */
type Step = "packed" | "rise" | "held" | "land" | "shelf";

interface Item {
  mesh: THREE.Group;
  step: Step;
  age: number;
  from: THREE.Vector3;
}

/** 꺼낸 물건들 */
export class Goods {
  readonly root = new THREE.Group();
  private readonly material = toyMaterial(0.3);
  private readonly items: Item[] = [];
  private readonly spot = new THREE.Vector3();
  private readonly caster = new THREE.Raycaster();
  private time = 0;
  /** 끝 장면: 사람을 둘러싼 만큼(0..1) */
  private gather = 0;
  private isGathering = false;

  constructor() {
    KINDS.forEach(() => {
      const mesh = new THREE.Group();
      mesh.visible = false;
      const from = new THREE.Vector3();
      this.items.push({ mesh, step: "packed", age: 0, from });
      this.root.add(mesh);
    });
  }

  /** 받은 모델 하나를 제 차례의 물건으로 앉힌다: 바닥에 세우고, 크기를 맞추고, 눈을 붙인다 */
  deliver(key: string, scene: THREE.Group) {
    const index = KINDS.findIndex((kind) => kind.key === key);
    if (index < 0) return;
    const kind = KINDS[index],
      box = new THREE.Box3().setFromObject(scene),
      size = new THREE.Vector3(),
      middle = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(middle);
    const longest = Math.max(size.x, size.y, size.z),
      scale = FIT / longest,
      holder = new THREE.Group();
    scene.position.set(-middle.x, -box.min.y, -middle.z).multiplyScalar(scale);
    scene.scale.setScalar(scale);
    scene.traverse((part) => {
      part.castShadow = true;
      const { material } = part as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
      if (material) material.envMapIntensity = 0.5;
    });
    holder.rotation.y = kind.turn;
    holder.add(scene);
    holder.updateMatrixWorld(true);
    const height = size.y * scale,
      eyes = this.eyesOn(holder, kind, height);
    this.items[index].mesh.add(holder, eyes);
  }

  /** 새 판: 모두 상자 속으로 */
  reset() {
    this.isGathering = false;
    this.gather = 0;
    for (const item of this.items) {
      item.step = "packed";
      item.mesh.visible = false;
    }
  }

  /** index 번째 물건이 상자에서 튀어 오른다 */
  pop(index: number) {
    const item = this.items[index % GOAL];
    item.step = "rise";
    item.age = 0;
    item.from.set(0, BOX_HEIGHT, 0);
    item.mesh.visible = true;
  }

  /** 손에 든 것을 내려놓는다(다시 칼을 쥐었다) */
  release() {
    for (const item of this.items) if (item.step === "held") this.land(item);
  }

  /** 끝 장면: 사람 둘레로 모인다 */
  surround() {
    this.release();
    this.isGathering = true;
  }

  /** 한 프레임. hands: 사람이 내민 두 손의 자리 */
  update(dt: number, hands: THREE.Vector3) {
    this.time += dt;
    const target = Number(this.isGathering),
      pull = ease(3.5, dt);
    this.gather += (target - this.gather) * pull;
    this.items.forEach((item, index) => this.move(item, index, dt, hands));
  }

  /** 치운다 */
  dispose() {
    this.root.removeFromParent();
    this.root.traverse((part) => {
      const { geometry, material } = part as THREE.Mesh<
        THREE.BufferGeometry,
        THREE.MeshStandardMaterial
      >;
      geometry?.dispose();
      if (!material || material === this.material) return;
      material.map?.dispose();
      material.dispose();
    });
    this.material.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  // 눈 둘: 모델의 앞면에 빛을 쏘아 닿은 자리에 붙인다(모양이 저마다 달라 자리를 정해 둘 수 없다)
  private eyesOn(holder: THREE.Group, kind: Kind, height: number): THREE.Mesh {
    const solid = new Solid(),
      y = height * kind.eyeY;
    for (const side of [-1, 1]) {
      const x = side * kind.gap;
      this.caster.ray.origin.set(x, y, 1);
      this.caster.ray.direction.set(0, 0, -1);
      const [hit] = this.caster.intersectObject(holder, true),
        z = hit ? hit.point.z : 0,
        glintX = x + 0.005,
        glintY = y + 0.006,
        glintZ = z + 0.011;
      solid.ball(0.014, EYE, { at: [x, y, z] });
      solid.ball(0.005, GLINT, { at: [glintX, glintY, glintZ] });
    }
    return solid.mesh(this.material);
  }

  private land(item: Item) {
    item.step = "land";
    item.age = 0;
    item.from.copy(item.mesh.position);
  }

  private move(item: Item, index: number, dt: number, hands: THREE.Vector3) {
    const { mesh } = item;
    if (item.step === "packed") return;
    item.age += dt;
    if (item.step === "rise") {
      const share = item.age / RISE_SECONDS,
        along = Math.min(1, share),
        swing = along * Math.PI,
        arc = Math.sin(swing) * 0.08,
        size = 0.3 + along * 0.9;
      mesh.position.lerpVectors(item.from, hands, along);
      mesh.position.y += arc;
      mesh.scale.setScalar(size);
      mesh.rotation.y = along * 6;
      if (along >= 1) item.step = "held";
      return;
    }
    if (item.step === "held") {
      mesh.position.copy(hands);
      const wiggle = this.time * 9;
      mesh.rotation.y = Math.sin(wiggle) * 0.3;
      if (item.age > 1.1) this.land(item);
      return;
    }
    const column = index % PER_ROW,
      row = (index - column) / PER_ROW,
      shelfX = (column - (PER_ROW - 1) / 2) * GAP,
      fromMiddle = column - (PER_ROW - 1) / 2,
      edge = (fromMiddle * 2) / (PER_ROW - 1),
      ringZ = FRONT_ROWS[row] + (1 - edge * edge) * BULGE,
      size = 0.85 + GROW * this.gather,
      // 깬 뒤에는 저마다 엇박자로 들썩인다
      beat = this.time * 7 + index,
      bounce = Math.sin(beat),
      hop = Math.abs(bounce) * 0.06 * this.gather;
    this.spot.set(shelfX, hop, ROWS[row]);
    this.spot.z += (ringZ - ROWS[row]) * this.gather;
    if (item.step === "land") {
      const share = item.age / LAND_SECONDS,
        along = Math.min(1, share),
        swing = along * Math.PI,
        arc = Math.sin(swing) * 0.3;
      mesh.position.lerpVectors(item.from, this.spot, along);
      mesh.position.y += arc;
      mesh.rotation.y = (1 - along) * 4;
      if (along >= 1) item.step = "shelf";
      return;
    }
    // 내려앉은 직후 통 하고 눌렸다 편다
    const left = 1 - (item.age - LAND_SECONDS) * 5,
      settle = Math.max(0, left),
      press = settle * Math.PI,
      squash = 1 - Math.sin(press) * 0.22,
      tall = size * squash,
      // 저마다 조금씩 다른 쪽을 본다
      askew = index * 2.3;
    mesh.position.copy(this.spot);
    mesh.scale.set(size, tall, size);
    mesh.rotation.y = Math.sin(askew) * 0.4;
  }
}
