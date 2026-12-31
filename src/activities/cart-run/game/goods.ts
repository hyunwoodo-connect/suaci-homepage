import * as THREE from "three";

import { Solid } from "@/lib/game-kit/solid";

import { KINDS } from "./course";

// 간식 여덟 가지. 바닥에 놓인 것, 카트로 날아드는 것, 카트에 담긴 것, 쏟아진 것을 모두 한 묶음으로 그린다

const MOST = 48;
/** 간식마다 밑바닥에서 한가운데까지의 높이(m) */
const MIDDLE = [0.17, 0.186, 0.18, 0.18, 0.15, 0.17, 0.19, 0.167] as const;

/** 한 장마다 다시 놓는 간식들 */
export class Goods {
  readonly root = new THREE.Group();
  private readonly piles: THREE.InstancedMesh[] = [];
  private readonly counts: number[] = [];
  private readonly spot = new THREE.Object3D();
  private readonly foot = new THREE.Vector3();

  constructor(toy: THREE.Material) {
    for (let kind = 0; kind < KINDS; kind += 1) {
      const { geometry } = shapeOf(kind).mesh(toy),
        pile = new THREE.InstancedMesh(geometry, toy, MOST);
      pile.castShadow = true;
      pile.frustumCulled = false;
      this.piles.push(pile);
      this.counts.push(0);
      this.root.add(pile);
    }
  }

  /** 한 장의 처음 */
  begin() {
    this.counts.fill(0);
  }

  /** 하나를 놓는다(바닥 가운데가 원점, 키는 0.36m 쯤) */
  put(kind: number, at: THREE.Vector3, turn: THREE.Euler, size: number) {
    const index = this.counts[kind];
    if (index >= MOST) return;
    this.counts[kind] = index + 1;
    const { spot } = this;
    spot.position.copy(at);
    spot.rotation.copy(turn);
    spot.scale.setScalar(size);
    spot.updateMatrix();
    this.piles[kind].setMatrixAt(index, spot.matrix);
  }

  /** 하나를 한가운데가 at 에 오게 비스듬히 놓는다 */
  lay(kind: number, at: THREE.Vector3, turn: THREE.Euler, size: number) {
    const down = -MIDDLE[kind] * size;
    this.foot.set(0, down, 0).applyEuler(turn).add(at);
    this.put(kind, this.foot, turn, size);
  }

  /** 한 장의 끝 */
  end() {
    for (const [kind, pile] of this.piles.entries()) {
      pile.count = this.counts[kind];
      pile.instanceMatrix.needsUpdate = true;
    }
  }

  dispose() {
    for (const pile of this.piles) pile.dispose();
  }
}

/* ─── 내부 ─────────────────────────── */

function shapeOf(kind: number): Solid {
  const solid = new Solid(),
    lying = Math.PI / 2;
  if (kind === 0) {
    // 삼각김밥
    const rice = new THREE.CylinderGeometry(0.21, 0.21, 0.13, 3, 1),
      point = Math.PI;
    return solid
      .add(rice, "#fffdf6", { at: [0, 0.13, 0], turn: [lying, point, 0] })
      .box([0.14, 0.13, 0.15], "#2c3a35", { at: [0, 0.075, 0] }, 0.02);
  }
  if (kind === 1)
    // 바나나 우유
    return solid
      .ball(0.13, "#ffe26a", { at: [0, 0.13, 0], size: [1, 1.05, 1] })
      .tube(0.075, 0.1, 0.14, "#fff2a8", { at: [0, 0.27, 0] })
      .tube(0.085, 0.085, 0.045, "#58c26a", { at: [0, 0.35, 0] });
  if (kind === 2) {
    // 도넛
    solid
      .ring(0.12, 0.07, "#e9b36b", { at: [0, 0.18, 0] })
      .ring(0.12, 0.066, "#ff86b6", { at: [0, 0.18, 0.018] });
    for (let i = 0; i < 9; i += 1) {
      const angle = (i / 9) * Math.PI * 2,
        x = Math.cos(angle) * 0.12,
        y = 0.18 + Math.sin(angle) * 0.12,
        color = ["#fff6d0", "#7fd8ff", "#caf15e"][i % 3];
      solid.ball(0.015, color, { at: [x, y, 0.083] });
    }
    return solid;
  }
  if (kind === 3)
    // 막대 아이스크림
    return solid
      .box([0.2, 0.27, 0.09], "#6fd3f2", { at: [0, 0.23, 0] }, 0.045)
      .box([0.2, 0.12, 0.092], "#fff7ea", { at: [0, 0.31, 0] }, 0.045)
      .box([0.045, 0.12, 0.03], "#e8c48f", { at: [0, 0.06, 0] }, 0.012);
  if (kind === 4)
    // 푸딩
    return solid
      .tube(0.12, 0.16, 0.18, "#ffd36b", { at: [0, 0.12, 0] })
      .tube(0.115, 0.124, 0.05, "#a85a2c", { at: [0, 0.225, 0] })
      .tube(0.19, 0.17, 0.03, "#ffffff", { at: [0, 0.015, 0] })
      .ball(0.035, "#ff5a6e", { at: [0, 0.27, 0] });
  if (kind === 5)
    // 감자칩 통
    return solid
      .tube(0.105, 0.105, 0.31, "#ff6a55", { at: [0, 0.16, 0] })
      .tube(0.108, 0.108, 0.09, "#fff2d6", { at: [0, 0.16, 0] })
      .tube(0.112, 0.112, 0.035, "#fffaf0", { at: [0, 0.325, 0] });
  if (kind === 6) {
    // 딸기
    const berry = new THREE.SphereGeometry(0.15, 14, 10);
    return solid
      .add(berry, "#ff4f62", { at: [0, 0.16, 0], size: [1, 1.12, 1] })
      .ball(0.07, "#59b957", { at: [0, 0.315, 0], size: [1.5, 0.45, 1.5] })
      .tube(0.012, 0.015, 0.07, "#59b957", { at: [0, 0.35, 0] });
  }
  // 식빵
  return solid
    .box([0.3, 0.24, 0.12], "#d99a55", { at: [0, 0.13, 0] }, 0.04)
    .tube(0.085, 0.085, 0.12, "#d99a55", { at: [-0.075, 0.25, 0], turn: [lying, 0, 0] })
    .tube(0.085, 0.085, 0.12, "#d99a55", { at: [0.075, 0.25, 0], turn: [lying, 0, 0] })
    .box([0.25, 0.23, 0.126], "#fff0cf", { at: [0, 0.145, 0] }, 0.04);
}
