import * as THREE from "three";

import { seeded } from "@/lib/game-kit/random";

import type { WorldUniforms } from "./bend";
import { toyMaterial } from "./materials";
import type { Section } from "./rules";
import { SECTION_LENGTH, sectionAt } from "./rules";
import type { SceneryModel } from "./scenery-models";
import { SCENERY_BUILDERS } from "./scenery-models";

// 길가를 심는 법: 무엇을 어느 구간에 몇 m 마다 어디쯤 놓나. 앞으로 간 만큼 앞에 새로 심고,
// 가장 오래된(이미 지나간) 자리를 돌려쓴다 — 끝없이 달려도 만드는 것이 없다

/** 심기 한 줄 */
interface Planting {
  model: SceneryModel;
  /** 심는 구간(없으면 어디나) */
  section?: Section;
  /** 몇 m 마다·처음 어긋남 */
  every: number;
  from?: number;
  /** 길 가운데에서 떨어진 거리(m)의 가까운 쪽과 먼 쪽 */
  near: number;
  far: number;
  /** 양쪽·왼쪽만·오른쪽만·가운데(길 위에 걸린 것) */
  side: "both" | "left" | "right" | "over";
  scale?: readonly [number, number];
  /** 길을 보게 돌린다(아니면 아무렇게나) */
  isFacing?: boolean;
  isShadowed?: boolean;
}

const PLANTINGS: readonly Planting[] = [
  { model: "arch", every: SECTION_LENGTH, from: SECTION_LENGTH, near: 0, far: 0, side: "over" },
  // ---- 공원 ----
  { model: "blossom", section: "park", every: 7.5, near: 4.3, far: 6, side: "both", scale: [0.95, 1.35], isShadowed: true }, // prettier-ignore
  { model: "tree", section: "park", every: 6, from: 3, near: 8, far: 15, side: "both", scale: [1.1, 1.8] }, // prettier-ignore
  { model: "bush", section: "park", every: 4.2, near: 3.6, far: 7.5, side: "both", scale: [0.7, 1.2] }, // prettier-ignore
  { model: "flowers", section: "park", every: 2.7, near: 3, far: 5.4, side: "both", scale: [0.9, 1.5] }, // prettier-ignore
  { model: "sitter", section: "park", every: 23, from: 14, near: 5.2, far: 6.2, side: "both", isFacing: true }, // prettier-ignore
  { model: "walker", section: "park", every: 17, from: 9, near: 3.5, far: 4, side: "both", isFacing: true, isShadowed: true }, // prettier-ignore
  // ---- 시장 골목 ----
  { model: "houseA", section: "market", every: 13.8, from: 0, near: 5.3, far: 5.3, side: "both", isFacing: true }, // prettier-ignore
  { model: "houseB", section: "market", every: 13.8, from: 4.6, near: 5.3, far: 5.3, side: "both", isFacing: true }, // prettier-ignore
  { model: "houseC", section: "market", every: 13.8, from: 9.2, near: 5.3, far: 5.3, side: "both", isFacing: true }, // prettier-ignore
  { model: "stall", section: "market", every: 9.2, from: 2.3, near: 3.75, far: 3.85, side: "both", isFacing: true, isShadowed: true }, // prettier-ignore
  { model: "shopper", section: "market", every: 11, from: 6.4, near: 3.4, far: 3.7, side: "both", isFacing: true, isShadowed: true }, // prettier-ignore
  { model: "bunting", section: "market", every: 11.5, from: 5, near: 0, far: 0, side: "over" },
  // ---- 분수 광장 ----
  { model: "fountain", section: "plaza", every: 27, from: 13, near: 7.2, far: 7.2, side: "both", isShadowed: true }, // prettier-ignore
  { model: "topiary", section: "plaza", every: 6.75, from: 0, near: 3.7, far: 3.7, side: "both", isShadowed: true }, // prettier-ignore
  { model: "statue", section: "plaza", every: 27, from: 26, near: 5.6, far: 5.6, side: "both", isFacing: true, isShadowed: true }, // prettier-ignore
  { model: "balloons", section: "plaza", every: 13.5, from: 6, near: 4.6, far: 5.4, side: "both", scale: [1, 1.2], isShadowed: true }, // prettier-ignore
  { model: "blossom", section: "plaza", every: 9, from: 2, near: 11, far: 15, side: "both", scale: [1.2, 1.7] }, // prettier-ignore
  { model: "shopper", section: "plaza", every: 13.5, from: 10, near: 4.2, far: 6, side: "both", isFacing: true }, // prettier-ignore
  // ---- 강둑 ----
  { model: "blossom", section: "river", every: 6, from: 0, near: 4.2, far: 5.2, side: "left", scale: [1.1, 1.5], isShadowed: true }, // prettier-ignore
  { model: "tree", section: "river", every: 5, from: 2, near: 8, far: 14, side: "left", scale: [1.1, 1.8] }, // prettier-ignore
  { model: "flowers", section: "river", every: 2.2, near: 3, far: 5, side: "left", scale: [0.9, 1.5] }, // prettier-ignore
  { model: "railing", section: "river", every: 4, near: 3.25, far: 3.25, side: "right", isFacing: true, isShadowed: true }, // prettier-ignore
  { model: "lamp", section: "river", every: 16, from: 6, near: 3.05, far: 3.05, side: "right", isFacing: true, isShadowed: true }, // prettier-ignore
  { model: "boat", section: "river", every: 15, from: 9, near: 7, far: 13, side: "right", scale: [0.9, 1.25] }, // prettier-ignore
  { model: "walker", section: "river", every: 20, from: 12, near: 3.5, far: 3.8, side: "left", isFacing: true }, // prettier-ignore
];

/** 앞에 심어 두는 거리와 뒤에 남겨 두는 거리(m) */
const AHEAD = 66,
  BEHIND = 7;
/** 그림자를 드리우는 거리(m) — 그림자 그림이 닿는 앞쪽 끝 */
const SHADOW_AHEAD = 24;
/** 돌아선 카메라 둘레로 비워 두는 거리(m) */
const ELBOW_ROOM = 4;

/** 길가의 풍경 */
export class Scenery {
  readonly root = new THREE.Group();
  private readonly beds: Bed[];

  constructor(world: WorldUniforms) {
    const material = toyMaterial(world);
    const models = [...new Set(PLANTINGS.map((planting) => planting.model))];
    this.beds = models.map((model) => {
      const plantings = PLANTINGS.filter((planting) => planting.model === model);
      return new Bed(model, plantings, material);
    });
    for (const bed of this.beds) this.root.add(bed.mesh);
  }

  /** 처음부터 다시 심는다 */
  reset() {
    for (const bed of this.beds) bed.reset();
  }

  /** s 까지 간 만큼 앞을 심는다 */
  update(s: number) {
    for (const bed of this.beds) bed.plantUntil(s);
  }

  /** eye 코앞에 선 것을 걷는다 — 카메라가 앞으로 돌아갈 때 길가 사람이 화면을 막지 않게 */
  clearNear(eye: THREE.Vector3) {
    for (const bed of this.beds) bed.clearNear(eye);
  }

  /** 치운다 */
  dispose() {
    for (const bed of this.beds) {
      bed.mesh.geometry.dispose();
      bed.mesh.dispose();
    }
    const [first] = this.beds;
    (first.mesh.material as THREE.Material).dispose();
  }
}

/* ─── 내부 ─────────────────────────── */

const spot = new THREE.Object3D();

/** 심은 것 하나: 자리(m)와 놓인 모양 */
interface Sprout {
  at: number;
  matrix: THREE.Matrix4;
}

/** 같은 모양을 심는 밭 하나(그리기 한 번) */
class Bed {
  readonly mesh: THREE.InstancedMesh;
  private rand = seeded(1);
  /** 심기 줄마다 다음 자리(m) */
  private next: number[] = [];
  /** 심어져 있는 것(가까운 것부터)과, 다시 쓸 빈 것 */
  private live: Sprout[] = [];
  private readonly spare: Sprout[] = [];
  /** 그림자를 드리울 만큼 가까운 수 */
  private nearCount = 0;

  constructor(
    model: SceneryModel,
    private readonly plantings: readonly Planting[],
    material: THREE.Material,
  ) {
    // 한눈에 두 구간까지 들어오지만 그 둘이 자리를 나눠 가진다 — 가장 넓게 쓰는 구간의 몫이면 된다
    const rooms = plantings.map(roomOf);
    const room = Math.max(...rooms);
    const geometry = SCENERY_BUILDERS[model]();
    const mesh = new THREE.InstancedMesh(geometry, material, room);
    mesh.frustumCulled = false;
    mesh.castShadow = plantings.some((p) => p.isShadowed);
    mesh.receiveShadow = true;
    // 그림자 그림에는 가까운 것만 그린다 — 먼 것의 그림자는 어차피 그 밖이다
    mesh.onBeforeShadow = () => {
      mesh.count = this.nearCount;
    };
    mesh.onAfterShadow = () => {
      mesh.count = this.live.length;
    };
    this.mesh = mesh;
    for (let i = 0; i < room; i += 1) {
      const matrix = new THREE.Matrix4();
      this.spare.push({ at: 0, matrix });
    }
    this.reset();
  }

  reset() {
    this.rand = seeded(31);
    this.next = this.plantings.map((p) => (p.from ?? 0) - (p.section === "park" ? BEHIND : 0));
    this.spare.push(...this.live);
    this.live = [];
    this.show();
  }

  plantUntil(s: number) {
    const { live, spare } = this;
    let isChanged = false;
    while (live.length > 0 && live[0].at < s - BEHIND) {
      const [passed] = live.splice(0, 1);
      spare.push(passed);
      isChanged = true;
    }
    this.plantings.forEach((planting, i) => {
      while (this.next[i] < s + AHEAD) {
        const at = this.next[i];
        this.next[i] += planting.every;
        if (at < s - BEHIND) continue;
        if (planting.section && sectionAt(at) !== planting.section) continue;
        this.plant(planting, at);
        isChanged = true;
      }
    });
    if (isChanged) this.show();
    this.nearCount = live.filter(({ at }) => at < s + SHADOW_AHEAD).length;
  }

  clearNear(eye: THREE.Vector3) {
    const kept: Sprout[] = [];
    for (const sprout of this.live) {
      const { elements } = sprout.matrix;
      const dx = elements[12] - eye.x,
        dz = elements[14] - eye.z;
      const isClose = dx * dx + dz * dz < ELBOW_ROOM * ELBOW_ROOM;
      if (isClose) this.spare.push(sprout);
      else kept.push(sprout);
    }
    if (kept.length === this.live.length) return;
    this.live = kept;
    this.nearCount = Math.min(this.nearCount, kept.length);
    this.show();
  }

  private plant(planting: Planting, at: number) {
    const { side } = planting;
    if (side === "over") this.place(planting, at, 0);
    if (side === "both" || side === "left") this.place(planting, at, -1);
    if (side === "both" || side === "right") this.place(planting, at, 1);
  }

  private place(planting: Planting, at: number, side: number) {
    const sprout = this.spare.pop();
    if (!sprout) return;
    const { rand } = this;
    const { near, far, every, scale, isFacing } = planting;
    const away = near + (far - near) * rand();
    // 줄 맞춰 세운 것(가까운 쪽 = 먼 쪽)은 흩트리지 않는다
    const jitter = near === far ? 0 : (rand() - 0.5) * every * 0.6;
    const [small, big] = scale ?? [1, 1];
    const size = small + (big - small) * rand();
    const loose = rand() * Math.PI * 2,
      facing = -side * (Math.PI / 2),
      turn = isFacing || side === 0 ? facing : loose;
    const x = side * away,
      z = -(at + jitter);
    spot.position.set(x, 0, z);
    spot.rotation.set(0, turn, 0);
    spot.scale.setScalar(size);
    spot.updateMatrix();
    sprout.at = at;
    sprout.matrix.copy(spot.matrix);
    this.live.push(sprout);
  }

  private show() {
    const { mesh, live } = this;
    live.forEach(({ matrix }, i) => mesh.setMatrixAt(i, matrix));
    mesh.count = live.length;
    mesh.visible = live.length > 0;
    mesh.instanceMatrix.needsUpdate = true;
  }
}

// 한 줄이 한꺼번에 차지할 수 있는 칸 수
function roomOf({ every, side }: Planting): number {
  const span = AHEAD + BEHIND + every;
  const needed = span / every,
    rows = Math.ceil(needed) + 1;
  return side === "both" ? rows * 2 : rows;
}
