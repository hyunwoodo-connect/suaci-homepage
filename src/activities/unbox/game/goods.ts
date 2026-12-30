import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";
import { seeded } from "@/lib/game-kit/random";
import { Solid, toyMaterial } from "@/lib/game-kit/solid";

import { BOX_HEIGHT } from "./field";
import { EYE, GLINT } from "./palette";
import { GOAL } from "./tapes";

// 상자에서 나온 물건들: 눈 달린 풍선 장난감(받은 모델). 판마다 묶음에서 열 개를 다른 차례로 뽑는다.
// 뜯기면 상자에서 튀어 올라 사람 옆으로 포물선을 그리며 상자 앞 바닥의 제자리에 통 내려앉는다 — 얼굴도 다음 테이프도 가리지 않는다.
// 끝에는 누운 사람의 양옆으로 줄지어 들썩인다

/** 튀어 올라 바닥에 내려앉기까지(초) */
const FLY_SECONDS = 0.78;
/** 날아가는 길이 가장 불룩한 데: 옆으로(m) · 높이(m) · 앞뒤(z, m) — 상자 옆 모서리 바깥, 사람 어깨 아래를 지난다 */
const SWING_X = 0.5,
  SWING_Y = 0.95,
  SWING_Z = -0.1;
/** 한 줄에 놓는 수 · 옆 칸까지(m) · 첫 줄과 둘째 줄의 자리(z, m) */
const PER_ROW = GOAL / 2,
  GAP = 0.135,
  ROWS = [0.35, 0.45] as const;
/** 눕힌 폰: 상자 앞 바닥이 화면 밖이라 상자 오른쪽에 두 줄로 세운다 — 첫 줄의 자리(x, m) · 옆 줄까지(m) · 맨 뒤(z, m) · 다음 것까지(m) */
const WIDE_X = 0.43,
  WIDE_GAP = 0.15,
  WIDE_Z = -0.24,
  WIDE_STEP = 0.125;
/** 끝 장면: 누운 사람의 양옆에 다섯씩 — 옆으로 비킨 자리(m) · 가운데가 불룩한 만큼(m) · 머리맡(z, m) · 다음 것까지(m) · 커지는 배 */
const SIDE_X = 0.42,
  BULGE = 0.06,
  SIDE_Z = -0.46,
  SIDE_GAP = 0.22,
  GROW = 0.15;

/** 물건 한 가지: 받을 모델의 이름 · 얼굴이 우리 쪽을 보게 돌리는 각(rad) · 눈 높이(키의 몇 배) · 눈 사이의 반(m) */
interface Kind {
  key: string;
  turn: number;
  eyeY: number;
  gap: number;
  /** 얼굴이 이미 그려져 있는 모델 — 눈을 붙이지 않는다 */
  hasFace?: boolean;
}

/** 받은 모델은 얼굴이 +x 를 본다 — 우리 쪽(+z)으로 돌린다 */
const FACE = -Math.PI / 2;
/** 물건의 묶음 — 판마다 여기서 열 개를 뽑는다 */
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
  { key: "lime", turn: FACE, eyeY: 0.5, gap: 0.03 },
  { key: "sofa", turn: FACE, eyeY: 0.6, gap: 0.034 },
  { key: "sheep", turn: FACE, eyeY: 0.5, gap: 0.02, hasFace: true },
  { key: "gumball", turn: FACE, eyeY: 0.62, gap: 0.026 },
  { key: "lollipop", turn: FACE, eyeY: 0.72, gap: 0.022 },
  { key: "bell", turn: FACE, eyeY: 0.42, gap: 0.02 },
];
/** 물건의 가장 긴 변(m) */
const FIT = 0.165;

/** 물건 하나의 움직임: 상자 속 · 날아가는 중 · 바닥 */
type Step = "packed" | "fly" | "shelf";

interface Item {
  mesh: THREE.Group;
  step: Step;
  age: number;
  /** 놓일 칸(0부터) */
  slot: number;
}

/** 끝 장면에 물건이 모일 때 넘어가는 높이(m) — 누운 몸보다 높다 */
const LEAP = 0.6;

/** 꺼낸 물건들 */
export class Goods {
  readonly root = new THREE.Group();
  private readonly material = toyMaterial(0.3);
  private readonly items: Item[] = [];
  /** 이번 판에 상자마다 나올 물건(items 의 차례) */
  private order: number[] = [];
  private readonly spot = new THREE.Vector3();
  private readonly from = new THREE.Vector3(0, BOX_HEIGHT, 0);
  private readonly swing = new THREE.Vector3();
  private readonly caster = new THREE.Raycaster();
  private time = 0;
  /** 끝 장면: 사람 곁으로 모인 만큼(0..1) */
  private gather = 0;
  private isGathering = false;
  private isWide = false;

  constructor() {
    KINDS.forEach((_, index) => {
      const mesh = new THREE.Group();
      mesh.visible = false;
      this.items.push({ mesh, step: "packed", age: 0, slot: 0 });
      this.order.push(index);
      this.root.add(mesh);
    });
  }

  /** 받은 모델 하나를 제 물건으로 앉힌다: 바닥에 세우고, 크기를 맞추고, 눈을 붙인다 */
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

  /** 새 판: 모두 상자 속으로. 묶음을 씨앗으로 섞어 이번 판에 나올 차례를 정한다 */
  reset(seed: number) {
    const random = seeded(seed);
    this.isGathering = false;
    this.gather = 0;
    this.order = shuffled(this.order, random);
    for (const item of this.items) {
      item.step = "packed";
      item.mesh.visible = false;
    }
  }

  /** slot 번째 상자의 물건이 튀어 오른다 */
  pop(slot: number) {
    const place = slot % GOAL,
      item = this.items[this.order[place]];
    item.step = "fly";
    item.age = 0;
    item.slot = place;
    item.mesh.visible = true;
  }

  /** 화면에 맞춘다(isWide: 눕힌 폰 — 물건이 상자 오른쪽에 쌓인다) */
  fit(isWide: boolean) {
    this.isWide = isWide;
  }

  /** slot 번째 물건이 날아가는 쪽(-1 왼쪽 · 1 오른쪽) — 사람이 그쪽을 본다 */
  sideOf(slot: number): number {
    if (this.isWide) return 1;
    const column = (slot % GOAL) % PER_ROW,
      middle = (PER_ROW - 1) / 2;
    if (column === middle) return slot % 2 === 0 ? 1 : -1;
    return column < middle ? -1 : 1;
  }

  /** 끝 장면: 누운 사람 곁으로 모인다 */
  surround() {
    this.isGathering = true;
  }

  /** 한 프레임 */
  update(dt: number) {
    this.time += dt;
    const target = Number(this.isGathering),
      pull = ease(3.5, dt);
    this.gather += (target - this.gather) * pull;
    for (const item of this.items) this.move(item, dt);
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
      y = height * kind.eyeY,
      sides = kind.hasFace ? [] : [-1, 1];
    // 눈이 없어도 빈 덩이는 못 만든다 — 보이지 않는 점 하나를 둔다
    if (kind.hasFace) solid.ball(0.0001, EYE);
    for (const side of sides) {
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

  // slot 번째 물건이 지금 있을 바닥의 자리를 spot 에 담는다: 상자 앞의 두 줄, 끝 장면에는 누운 사람의 양옆
  private place(slot: number) {
    const column = slot % PER_ROW,
      row = (slot - column) / PER_ROW,
      tallX = (column - (PER_ROW - 1) / 2) * GAP,
      shelfX = this.isWide ? WIDE_X + row * WIDE_GAP : tallX,
      shelfZ = this.isWide ? WIDE_Z + column * WIDE_STEP : ROWS[row],
      side = row === 0 ? -1 : 1,
      across = column / (PER_ROW - 1),
      curve = across * Math.PI,
      arch = Math.sin(curve) * BULGE,
      sideX = side * (SIDE_X + arch),
      sideZ = SIDE_Z + column * SIDE_GAP,
      // 깬 뒤에는 저마다 엇박자로 들썩인다
      beat = this.time * 7 + slot,
      bounce = Math.sin(beat),
      hop = Math.abs(bounce) * 0.05 * this.gather,
      // 모이는 길은 누운 다리 위를 넘어간다 — 바닥으로 곧장 가면 다리를 뚫는다
      turn = this.gather * Math.PI,
      leap = Math.sin(turn) * LEAP,
      lift = hop + leap;
    this.spot.set(shelfX, lift, shelfZ);
    this.spot.x += (sideX - shelfX) * this.gather;
    this.spot.z += (sideZ - shelfZ) * this.gather;
  }

  private move(item: Item, dt: number) {
    const { mesh, slot } = item;
    if (item.step === "packed") return;
    item.age += dt;
    this.place(slot);
    const size = 0.85 + GROW * this.gather;
    if (item.step === "fly") {
      const share = item.age / FLY_SECONDS,
        along = Math.min(1, share),
        rest = 1 - along,
        side = this.sideOf(slot),
        start = rest * rest,
        middle = 2 * rest * along,
        end = along * along,
        grown = size * (0.3 + along * 0.7),
        swingX = side * SWING_X;
      // 상자에서 옆으로 크게 휘어 제자리로(굽은 길 하나)
      this.swing.set(swingX, SWING_Y, SWING_Z);
      mesh.position.set(0, 0, 0);
      mesh.position.addScaledVector(this.from, start);
      mesh.position.addScaledVector(this.swing, middle);
      mesh.position.addScaledVector(this.spot, end);
      mesh.scale.setScalar(grown);
      mesh.rotation.y = rest * 7 * side;
      if (along >= 1) item.step = "shelf";
      return;
    }
    // 내려앉은 직후 통 하고 눌렸다 편다
    const left = 1 - (item.age - FLY_SECONDS) * 5,
      settle = Math.max(0, left),
      press = settle * Math.PI,
      squash = 1 - Math.sin(press) * 0.22,
      tall = size * squash,
      // 저마다 조금씩 다른 쪽을 본다
      askew = slot * 2.3;
    mesh.position.copy(this.spot);
    mesh.scale.set(size, tall, size);
    mesh.rotation.y = Math.sin(askew) * 0.4;
  }
}

/* ─── 내부 ─────────────────────────── */

// 차례를 섞는다(같은 씨앗이면 같은 차례)
function shuffled(order: readonly number[], random: () => number): number[] {
  const mixed = [...order];
  for (let i = mixed.length - 1; i > 0; i -= 1) {
    const roll = random() * (i + 1),
      j = Math.floor(roll);
    [mixed[i], mixed[j]] = [mixed[j], mixed[i]];
  }
  return mixed;
}
