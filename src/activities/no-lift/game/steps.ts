import * as THREE from "three";

import { drawTexture, Solid, toyMaterial } from "@/lib/game-kit/solid";

import type { Climb, Step, StepKind } from "./rules";
import { CENTER, FLOOR, HOME_Y, stepX } from "./rules";

// 디딜 것의 모양: 윗면이 원점, 벽(z=0)에서 앞으로 튀어나온다. 앞면 가운데의 라임 띠가 "여기를 밟으면 더 높이"다

/** 벽에서 앞으로 나온 길이(m) */
export const DEPTH = 0.8;
/** 앞뒤의 가운데(m) */
const MID = DEPTH / 2;
const LIME = "#caf15e",
  QUILTS = [
    ["#ff8fa8", "#fff3e6"],
    ["#6fb7ff", "#ffffff"],
    ["#ffc94d", "#ff9550"],
    ["#a98bff", "#ffe3f1"],
  ] as const;
/** 밟혔을 때 눌리는 깊이(m) */
const SAG: Record<StepKind, number> = {
  quilt: 0.16,
  unit: 0.05,
  towel: 0.2,
  lift: 0.12,
  spring: 0.26,
  ledge: 0,
  home: 0.2,
};

/** 바람에 기우는 정도 */
const LIGHT: Record<StepKind, number> = {
  quilt: 0.06,
  unit: 0,
  towel: 0.4,
  lift: 0.24,
  spring: 0,
  ledge: 0,
  home: 0,
};

/** 놓인 디딜 것 하나 */
interface Placed {
  step: Step;
  root: THREE.Group;
  /** 눌렸다 돌아오는 정도와 빠르기 */
  sag: number;
  speed: number;
  /** 떨어지는 수건이 내려간 거리(m) */
  fall: number;
}

/** 건물에 달린 디딜 것 전부 */
export class Steps {
  readonly root = new THREE.Group();
  private readonly material = toyMaterial();
  private readonly signs: THREE.MeshBasicMaterial[] = [];
  private placed: Placed[] = [];

  /** 이번 판의 디딜 것을 새로 단다 */
  lay(steps: readonly Step[]) {
    this.clear();
    this.placed = steps.map((step, i) => {
      const root = new THREE.Group(),
        body = this.build(step, i);
      root.add(body);
      root.position.set(step.x, step.y, 0);
      this.root.add(root);
      return { step, root, sag: 0, speed: 0, fall: 0 };
    });
  }

  /** 밟혔다: 세게 떨어질수록 깊이 눌린다 */
  press(at: number, drop: number) {
    const one = this.placed[at],
      force = 0.6 + drop * 0.18,
      power = Math.min(1.5, force);
    if (one) one.speed = -power * 9;
  }

  /** 지금 눌린 깊이(m) — 밟은 몸이 같이 내려간다 */
  sagOf(at: number): number {
    const one = this.placed[at];
    return one ? one.sag * SAG[one.step.kind] : 0;
  }

  update(climb: Climb, dt: number) {
    for (const [i, one] of this.placed.entries()) {
      const { step, root } = one;
      // 화면에서 먼 것은 그리지 않는다
      const far = step.y - climb.y;
      root.visible = Math.abs(far) < 9;
      const pull = -one.sag * 260 - one.speed * 15;
      one.speed += pull * dt;
      one.sag += one.speed * dt;
      const isThere = climb.isThere(i);
      one.fall = isThere ? 0 : one.fall + dt * (2 + one.fall * 5);
      root.position.x = stepX(step, climb.time);
      root.position.y = step.y + one.sag * SAG[step.kind] - one.fall;
      const beat = climb.time * 9 + i,
        flutter = Math.sin(beat) * 0.35 + 0.65,
        blown = -climb.wind * LIGHT[step.kind] * flutter;
      root.rotation.z = isThere ? blown : one.fall * 0.3;
      if (one.fall > 5) root.visible = false;
    }
  }

  dispose() {
    this.clear();
    this.material.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  private clear() {
    for (const { root } of this.placed)
      root.traverse((c) => {
        if (c instanceof THREE.Mesh) c.geometry.dispose();
      });
    for (const sign of this.signs) {
      sign.map?.dispose();
      sign.dispose();
    }
    this.signs.length = 0;
    this.root.clear();
    this.placed = [];
  }

  private build(step: Step, i: number): THREE.Object3D {
    const solid = new Solid(),
      wide = step.half * 2;
    if (step.kind === "quilt") quilt(solid, wide, i);
    if (step.kind === "unit") unit(solid, wide);
    if (step.kind === "towel") towel(solid, wide, i);
    const left = HOME_Y - step.y;
    if (step.kind === "lift") lift(solid, wide, left);
    if (step.kind === "spring") spring(solid, wide);
    if (step.kind === "ledge") ledge(solid);
    if (step.kind === "home") home(solid);
    const isWide = step.kind === "ledge" || step.kind === "home";
    if (!isWide) mark(solid);
    const mesh = solid.mesh(this.material);
    if (step.kind !== "ledge" || step.y === 0) return mesh;
    // 처마 위의 벽에는 층수가 크게 적혀 있다
    const group = new THREE.Group(),
      floors = step.y / FLOOR,
      nth = Math.round(floors),
      side = nth % 10 === 0 ? 1 : -1,
      sign = this.sign(`${nth}F`, side);
    group.add(mesh, sign);
    return group;
  }

  private sign(text: string, side: number): THREE.Mesh {
    const map = drawTexture(256, 128, (pen) => {
      pen.fillStyle = "#08341e";
      pen.beginPath();
      pen.roundRect(8, 8, 240, 112, 56);
      pen.fill();
      pen.fillStyle = LIME;
      pen.font = "800 78px sans-serif";
      pen.textAlign = "center";
      pen.textBaseline = "middle";
      pen.fillText(text, 128, 68);
    });
    const material = new THREE.MeshBasicMaterial({ map, transparent: true }),
      plate = new THREE.PlaneGeometry(1, 0.5);
    this.signs.push(material);
    const mesh = new THREE.Mesh(plate, material);
    // 가운데는 늘 몸이 지나간다 — 옆 창에 붙인다
    const across = side * 1.25;
    mesh.position.set(across, 0.62, 0.15);
    return mesh;
  }
}

/* ─── 내부 ─────────────────────────── */

// 가운데 띠: 윗면과 앞면에 걸친다
function mark(solid: Solid) {
  const wide = CENTER * 2;
  solid.box([wide, 0.03, 0.7], LIME, { at: [0, 0.005, MID] }, 0.01);
  solid.box([wide, 0.14, 0.03], LIME, { at: [0, -0.07, 0.812] }, 0.01);
}

function quilt(solid: Solid, wide: number, i: number) {
  const band = wide + 0.01,
    rail = wide + 0.24;
  const [main, stripe] = QUILTS[i % QUILTS.length];
  solid.box([wide, 0.14, DEPTH], main, { at: [0, -0.07, MID] }, 0.06);
  // 앞으로 늘어진 자락과 줄무늬
  solid.box([wide, 0.4, 0.09], main, { at: [0, -0.23, 0.76] }, 0.04);
  for (const y of [-0.2, -0.33]) solid.box([band, 0.05, 0.1], stripe, { at: [0, y, 0.762] }, 0.02);
  // 베란다 난간
  solid.box([rail, 0.07, 0.07], "#ffffff", { at: [0, -0.2, 0.62] }, 0.03);
  for (const side of [-1, 1]) {
    const x = side * (wide / 2 + 0.08);
    solid.box([0.06, 0.3, 0.06], "#ffffff", { at: [x, -0.32, 0.62] }, 0.02);
    solid.box([0.06, 0.06, 0.62], "#ffffff", { at: [x, -0.2, 0.31] }, 0.02);
  }
  solid.box([rail, 0.09, 0.72], "#fff3e0", { at: [0, -0.45, 0.36] }, 0.03);
}

function unit(solid: Solid, wide: number) {
  const plate = wide + 0.08;
  const front = 0.78;
  solid.box([wide, 0.44, 0.74], "#f4f6f8", { at: [0, -0.22, MID] }, 0.05);
  solid.ring(0.14, 0.022, "#8d9aa8", { at: [-0.06, -0.27, front] });
  solid.tube(0.05, 0.05, 0.04, "#8d9aa8", {
    at: [-0.06, -0.27, front],
    turn: [Math.PI / 2, 0, 0],
  });
  for (const turn of [0, 1.05, 2.1])
    solid.box(
      [0.25, 0.035, 0.02],
      "#b9c4cf",
      { at: [-0.06, -0.27, front], turn: [0, 0, turn] },
      0.01,
    );
  solid.box([plate, 0.06, 0.6], "#7d8894", { at: [0, -0.46, 0.3] }, 0.02);
}

function towel(solid: Solid, wide: number, i: number) {
  const band = wide + 0.01;
  const [main, stripe] = QUILTS[(i + 1) % QUILTS.length];
  solid.box([wide, 0.05, 0.7], main, { at: [0, -0.025, MID] }, 0.02);
  solid.box([wide, 0.32, 0.05], main, { at: [0, -0.17, 0.74] }, 0.02);
  solid.box([band, 0.07, 0.056], stripe, { at: [0, -0.25, 0.742] }, 0.01);
  // 빨래집게: 곧 떨어질 것처럼 두 개만 물고 있다
  for (const side of [-1, 1]) {
    const x = side * (wide / 2 - 0.07);
    const front = 0.75;
    solid.box([0.05, 0.14, 0.09], "#ff6b5e", { at: [x, 0.03, front] }, 0.015);
  }
}

// left: 옥상까지 남은 높이(m) — 줄은 옥상을 넘어 올라가지 않는다
function lift(solid: Solid, wide: number, left: number) {
  const edge = wide + 0.02,
    bucketX = wide / 2 - 0.14;
  const room = left - 0.75,
    rope = Math.min(5, room),
    middle = rope / 2 - 0.05;
  solid.box([wide, 0.16, DEPTH], "#ffd23f", { at: [0, -0.08, MID] }, 0.04);
  solid.box([edge, 0.05, 0.82], "#2f3b52", { at: [0, -0.14, MID] }, 0.02);
  // 줄은 벽에 바짝 붙어 올라간다(몸을 지나지 않는다)
  for (const side of [-1, 1]) {
    const x = side * (wide / 2 - 0.04);
    solid.tube(0.016, 0.016, rope, "#4b5870", { at: [x, middle, 0.07] });
    solid.ball(0.05, "#2f3b52", { at: [x, -0.02, 0.07] });
  }
  solid.tube(0.09, 0.07, 0.15, "#4aa8ff", { at: [bucketX, -0.26, 0.66] });
}

function spring(solid: Solid, wide: number) {
  const band = wide + 0.012,
    board = wide + 0.1;
  solid.box([wide, 0.22, DEPTH], "#ffffff", { at: [0, -0.11, MID] }, 0.08);
  for (const y of [-0.05, -0.17])
    solid.box([band, 0.03, 0.812], "#ff7fa5", { at: [0, y, MID] }, 0.012);
  for (const side of [-1, 1])
    for (const y of [-0.26, -0.32, -0.38]) {
      const x = side * wide * 0.3;
      const flat = Math.PI / 2;
      solid.ring(0.09, 0.02, "#9aa7b5", { at: [x, y, MID], turn: [flat, 0, 0] });
    }
  solid.box([board, 0.07, 0.74], "#ff7fa5", { at: [0, -0.44, MID] }, 0.02);
}

function ledge(solid: Solid) {
  solid.box([3.9, 0.2, DEPTH], "#fff3e0", { at: [0, -0.1, MID] }, 0.05);
  solid.box([3.95, 0.08, 0.82], "#ff9d7a", { at: [0, -0.2, MID] }, 0.03);
}

// 옥탑방: 옥상 마당의 침대와 불 켜진 작은 집. 매트리스의 윗면이 원점이다
function home(solid: Solid) {
  solid.box([3.96, 0.14, 4.4], "#fff3e0", { at: [0, -0.39, -1.42] }, 0.05);
  solid.box([4.02, 0.07, 4.42], "#ff9d7a", { at: [0, -0.46, -1.42] }, 0.03);
  solid.box([2.7, 0.14, 0.94], "#c98a5a", { at: [0, -0.26, 0.28] }, 0.04);
  solid.box([2.66, 0.2, 0.92], "#ffffff", { at: [0, -0.1, 0.28] }, 0.08);
  solid.box([0.12, 0.8, 0.98], "#c98a5a", { at: [1.38, 0.07, 0.28] }, 0.05);
  solid.box([0.46, 0.14, 0.66], LIME, { at: [1.02, 0.05, 0.28] }, 0.07);
  solid.box([0.5, 0.05, 0.96], "#6fb7ff", { at: [-1.08, 0.005, 0.28] }, 0.02);
  solid.box([0.51, 0.2, 0.05], "#6fb7ff", { at: [-1.08, -0.09, 0.75] }, 0.02);
  // 작은 집: 벽·지붕·문·불 켜진 창
  solid.box([2, 1.9, 1.5], "#ffd0b0", { at: [-0.75, 0.62, -1.9] }, 0.06);
  solid.box([2.3, 0.16, 1.8], "#ff7f6e", { at: [-0.75, 1.62, -1.9] }, 0.05);
  solid.box([0.6, 1.3, 0.08], "#7a4a3a", { at: [-1.2, 0.34, -1.13] }, 0.03);
  solid.box([0.72, 0.62, 0.08], "#ffffff", { at: [-0.25, 0.82, -1.13] }, 0.03);
  solid.box([0.6, 0.5, 0.09], "#ffe08a", { at: [-0.25, 0.82, -1.12] }, 0.02);
  // 화분과 장대
  solid.tube(0.17, 0.13, 0.3, "#d9774f", { at: [1.55, -0.17, -1.1] });
  solid.ball(0.28, "#6cc46a", { at: [1.55, 0.2, -1.1] });
  for (const x of [-1.85, 1.85]) solid.tube(0.03, 0.03, 2.6, "#7a5a48", { at: [x, 0.95, -0.3] });
}
