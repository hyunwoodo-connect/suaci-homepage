import * as THREE from "three";

import { Solid, toyMaterial } from "@/lib/game-kit/solid";

import { HALL } from "./rules";

// 옷장: 복도 끝 오른쪽 벽에 문을 열고 서 있다. 아래는 서랍, 위는 선반, 맨 위 칸에는 이불과 모자 상자 — 카메라가 열린 앞으로 선반을 들여다보고,
// 아바타는 왼쪽 옆으로 더미를 밀어 넣는다. 다 넣으면 문이 닫힌다

/** 옷장의 자리(m): 왼쪽 옆(mouth)에서 오른쪽 벽(wall)까지, 가운데 z, 앞뒤 반폭, 선반 판의 윗면·맨 위 칸의 판·지붕, 더미가 놓이는 두 줄(x) */
export const CLOSET = {
  mouth: 0.6,
  wall: 1.3,
  z: HALL,
  half: 0.41,
  board: 0.55,
  loft: 1.3,
  top: 1.72,
  front: 0.765,
  back: 1.055,
} as const;
/** 문이 다 열린 각(rad) — 오른쪽 벽에 붙어 카메라 쪽으로 서 있다 */
const OPEN = Math.PI / 2;
const WOOD = "#d99a6c",
  INSIDE = "#fff1dc",
  PALE = "#f3d3a4";

/** 옷장 */
export class Closet {
  readonly root = new THREE.Group();
  private readonly door = new THREE.Group();
  private readonly material = toyMaterial();

  constructor() {
    const { mouth, wall, z, half, board, loft, top } = CLOSET;
    const wide = wall - mouth,
      midX = (mouth + wall) / 2,
      deep = half * 2,
      far = z - half,
      near = z + half,
      chestY = board / 2 - 0.01,
      chestTall = board - 0.02,
      boardY = board - 0.015,
      roofY = top + 0.02,
      upper = top - board,
      upperY = board + upper / 2,
      backX = wall - 0.04,
      farZ = far + 0.015,
      loftY = loft + 0.015,
      quiltX = wall - 0.3,
      quiltY = loft + 0.11,
      quiltTopY = loft + 0.24,
      boxX = mouth + 0.17,
      lidY = loft + 0.2,
      faceZ = near + 0.004;
    const solid = new Solid()
      // 서랍장
      .box([wide, chestTall, deep], WOOD, { at: [midX, chestY, z] }, 0.02)
      .box([wide, 0.03, deep], PALE, { at: [midX, boardY, z] }, 0.012)
      // 뒤판(벽 쪽)·먼 쪽 옆판·지붕
      .box([0.08, upper, deep], INSIDE, { at: [backX, upperY, z] }, 0.01)
      .box([wide, upper, 0.03], INSIDE, { at: [midX, upperY, farZ] }, 0.01)
      .box([wide, 0.04, deep], WOOD, { at: [midX, roofY, z] }, 0.015)
      // 맨 위 칸: 판 위에 갠 이불과 모자 상자
      .box([wide, 0.03, deep], PALE, { at: [midX, loftY, z] }, 0.012)
      .box([0.34, 0.16, 0.5], "#bfe3ff", { at: [quiltX, quiltY, z] }, 0.06)
      .box([0.32, 0.1, 0.46], "#ffd6e0", { at: [quiltX, quiltTopY, z] }, 0.045)
      .tube(0.11, 0.11, 0.16, "#ff8fa3", { at: [boxX, quiltY, z] })
      .tube(0.118, 0.118, 0.04, "#fff7ec", { at: [boxX, lidY, z] });
    // 서랍 앞판 둘과 손잡이
    const drawerWide = wide - 0.08,
      knobZ = faceZ + 0.012;
    for (const y of [0.15, 0.39]) {
      solid.box([drawerWide, 0.19, 0.012], PALE, { at: [midX, y, faceZ] }, 0.006);
      solid.ball(0.022, "#ffd23f", { at: [midX, y, knobZ] });
    }
    const body = solid.mesh(this.material);
    this.root.add(body);
    // 문: 오른쪽 벽 쪽 모서리에 달려 앞을 덮는다
    const doorTall = top - 0.04,
      doorY = top / 2 + 0.01,
      doorX = -wide / 2,
      handleX = -wide + 0.07,
      panelWide = wide * 0.7,
      panelTall = doorTall * 0.36;
    const leaf = new Solid()
      .box([wide, doorTall, 0.03], PALE, { at: [doorX, doorY, 0] }, 0.012)
      .box([panelWide, panelTall, 0.012], "#ffe9c9", { at: [doorX, 1.26, 0.016] }, 0.006)
      .box([panelWide, panelTall, 0.012], "#ffe9c9", { at: [doorX, 0.5, 0.016] }, 0.006)
      .ball(0.028, "#ffd23f", { at: [handleX, 0.88, 0.03] })
      .mesh(this.material);
    this.door.add(leaf);
    const hingeX = wall - 0.02,
      hingeZ = near + 0.02;
    this.door.position.set(hingeX, 0, hingeZ);
    this.root.add(this.door);
    this.swing(1);
  }

  /** 문을 연다(1)·닫는다(0) */
  swing(open: number) {
    this.door.rotation.y = open * OPEN;
  }

  dispose() {
    this.root.traverse((node) => {
      if (node instanceof THREE.Mesh) node.geometry.dispose();
    });
    this.material.dispose();
  }
}
