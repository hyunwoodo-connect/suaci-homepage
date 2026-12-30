import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";
import { Solid, toyMaterial } from "@/lib/game-kit/solid";

import { BOX_HEIGHT, BOX_SIZE } from "./field";
import { CARDBOARD, CARDBOARD_DARK, INSIDE, LABEL } from "./palette";

// 택배 상자 하나: 몸통과 좌우로 벌어지는 뚜껑 날개 둘. 뜯는 상자는 무대 한가운데에 있고,
// 다 뜯기면 날개가 벌어진 채 고양이 자리로 날아가 빈 상자로 남는다

/** 뚜껑 날개의 두께(m) · 다 벌어진 각(라디안) */
const FLAP_THICK = 0.012,
  FLAP_OPEN = 2.2;
/** 새 상자가 떨어져 놓이는 높이(m) · 빈 상자가 날아가며 솟는 높이(m) */
const DROP_FROM = 0.5,
  FLY_HIGH = 0.45;
/** 뜯긴 상자가 제자리에서 줄어드는 데 쓰는 몫(0..1) — 나머지는 빈 상자 자리에서 자라난다 */
const FOLD_UNTIL = 0.4;
/** 빈 상자의 크기(배) — 뒤에 놓이면 작아 보이게 */
export const EMPTY_SCALE = 0.62;

/** 택배 상자 */
export class Parcel {
  readonly root = new THREE.Group();
  private readonly material = toyMaterial(0.7);
  private readonly flaps: THREE.Group[] = [];
  /** 날개가 벌어진 정도(0..1)와 가려는 값 */
  private open = 0;
  private wantOpen = 0;
  /** 떨어져 놓이는 중이면 남은 높이(0..1) */
  private drop = 0;
  /** 날아가는 길: 떠난 자리 · 닿을 자리 · 간 만큼(0..1, 1 = 닿았다) */
  private readonly from = new THREE.Vector3();
  private readonly to = new THREE.Vector3();
  private flight = 1;
  private shake = 0;
  private time = 0;

  constructor() {
    const body = buildBody().mesh(this.material);
    this.root.add(body);
    for (const side of [-1, 1]) {
      const hinge = new THREE.Group(),
        flap = buildFlap(side).mesh(this.material);
      const hingeX = (side * BOX_SIZE) / 2,
        hingeY = BOX_HEIGHT - FLAP_THICK;
      hinge.position.set(hingeX, hingeY, 0);
      hinge.add(flap);
      this.flaps.push(hinge);
      this.root.add(hinge);
    }
  }

  /** 닫힌 새 상자로 무대 한가운데에 놓는다(isDropping: 위에서 툭 떨어진다) */
  place(isDropping: boolean) {
    this.open = 0;
    this.wantOpen = 0;
    this.flight = 1;
    this.drop = Number(isDropping);
    this.to.set(0, 0, 0);
    this.root.rotation.set(0, 0, 0);
    this.root.scale.setScalar(1);
    this.root.visible = true;
  }

  /** 뜯겼다: 날개를 벌리고 spot 으로 날아가 빈 상자가 된다 */
  fling(spot: THREE.Vector3) {
    this.wantOpen = 1;
    this.from.copy(this.root.position);
    this.to.copy(spot);
    this.flight = 0;
  }

  /** 삐끗: 상자가 부르르 떤다 */
  rattle() {
    this.shake = 1;
  }

  /** 한 프레임 */
  update(dt: number) {
    this.time += dt;
    this.shake *= 1 - ease(8, dt);
    this.open += (this.wantOpen - this.open) * ease(14, dt);
    this.drop *= 1 - ease(18, dt);
    this.flaps.forEach((hinge, index) => {
      const side = index === 0 ? 1 : -1;
      hinge.rotation.z = side * this.open * FLAP_OPEN;
    });
    const { root, from, to } = this;
    if (this.flight < 1) {
      const flown = this.flight + dt / 0.42;
      this.flight = Math.min(1, flown);
      // 사람 몸을 가로질러 날지 않는다: 제자리에서 쏙 줄어든 뒤, 빈 상자 자리에서 톡 자라난다
      const along = this.flight,
        isGone = along >= FOLD_UNTIL,
        fold = along / FOLD_UNTIL,
        grown = (along - FOLD_UNTIL) / (1 - FOLD_UNTIL),
        size = isGone ? EMPTY_SCALE * grown : 1 - fold * 0.96,
        swing = grown * Math.PI,
        bump = Math.sin(swing) * FLY_HIGH * 0.3,
        hop = isGone ? bump : 0;
      const spot = isGone ? to : from;
      root.position.copy(spot);
      root.position.y += hop;
      root.rotation.y = isGone ? to.x : 0;
      const shown = Math.max(0.02, size);
      root.scale.setScalar(shown);
      return;
    }
    const phase = this.time * 70,
      tremble = Math.sin(phase) * 0.012 * this.shake,
      // 바닥에 닿는 순간 살짝 눌렸다 편다
      press = this.drop * Math.PI,
      squash = 1 - Math.sin(press) * 0.12,
      x = to.x + tremble,
      y = to.y + this.drop * DROP_FROM;
    root.position.set(x, y, to.z);
    if (to.lengthSq() === 0) root.scale.set(1, squash, 1);
  }

  /** 치운다 */
  dispose() {
    this.root.removeFromParent();
    this.root.traverse((child) => {
      if (child instanceof THREE.Mesh) child.geometry.dispose();
    });
    this.material.dispose();
  }
}

/* ─── 내부 ─────────────────────────── */

// 몸통: 속이 어두워 날개가 벌어지면 빈 상자로 보인다
function buildBody(): Solid {
  const solid = new Solid(),
    wall = BOX_HEIGHT - FLAP_THICK,
    middle = wall / 2,
    inner = BOX_SIZE - 0.04,
    front = BOX_SIZE / 2 + 0.002;
  solid.box([BOX_SIZE, wall, BOX_SIZE], CARDBOARD, { at: [0, middle, 0] }, 0.012);
  solid.box([inner, 0.004, inner], INSIDE, { at: [0, wall, 0] }, 0.001);
  solid.box([BOX_SIZE, 0.03, BOX_SIZE], CARDBOARD_DARK, { at: [0, 0.015, 0] }, 0.01);
  // 운송장
  solid.box([0.2, 0.12, 0.004], LABEL, { at: [0.08, middle, front] }, 0.002);
  solid.box([0.12, 0.012, 0.006], CARDBOARD_DARK, { at: [0.06, middle, front] }, 0.001);
  return solid;
}

// 뚜껑 날개 하나(side: -1 왼쪽 · 1 오른쪽). 경첩(상자 옆 모서리)이 원점이다
function buildFlap(side: number): Solid {
  const solid = new Solid(),
    half = BOX_SIZE / 2,
    x = (-side * half) / 2,
    y = FLAP_THICK / 2;
  return solid.box([half, FLAP_THICK, BOX_SIZE], CARDBOARD, { at: [x, y, 0] }, 0.005);
}
