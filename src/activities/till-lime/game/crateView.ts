import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";
import { say } from "@/lib/game-words";

import { AWNING_CREAM, WARNING, WOOD, WOOD_GRAIN, WOOD_INSIDE, WOOD_SHADOW } from "./palette";
import { CRATE_HEIGHT, CRATE_WIDTH } from "./physics";
import type { PriceTag } from "./priceTag";
import { createPriceTag, disposeTag, rewriteTag } from "./priceTag";
import type { Plank } from "./timber";
import { disposeTimber, joinPlanks, timberMaterial } from "./timber";

// 과일을 받는 나무 상자: 앞이 트여 속이 다 보인다. 뒤쪽 바닥이 문처럼 아래로 열려 작은 과일을 쏟는다

/** 상자의 앞뒤 반 깊이·널의 두께(m) */
const DEPTH = 0.92,
  THICK = 0.13;
/** 땅의 높이(m) — 상자는 받침 위에 올라 있다 */
export const GROUND_Y = -0.98;
/** 상자에 달린 표의 글: 라임이 없을 때와 들어왔을 때 */
const SOLD_OUT = say({ ko: "라임 품절", en: "SOLD OUT", ja: "ライム品切れ" }),
  RESTOCKED = say({ ko: "라임 입고", en: "LIME!", ja: "ライム入荷" });

/** 상자 */
export class CrateView {
  readonly root = new THREE.Group();
  /** 흔들리는 몸(받침은 가만히 있다) */
  private readonly body = new THREE.Group();
  private readonly timber = timberMaterial();
  private readonly solids: THREE.Mesh<THREE.BufferGeometry, THREE.Material>[] = [];
  private readonly flap: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private readonly line: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly glass: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private readonly tag: PriceTag;
  private readonly tagHook = new THREE.Group();
  private readonly calm = new THREE.Color(AWNING_CREAM);
  private readonly alarm = new THREE.Color(WARNING);
  private time = 0;
  private openFor = 0;
  private opened = 0;
  private rattle = 0;
  private tagSwing = 0;
  private tagSpeed = 0;
  private tagText = SOLD_OUT;

  constructor() {
    const build = (planks: Plank[]) => joinPlanks(planks, this.timber);
    const walls = boxPlanks(),
      legs = standPlanks(),
      doors = flapPlanks(),
      cords = cordPlanks();
    const box = build(walls),
      stand = build(legs),
      cord = build(cords);
    this.flap = build(doors);
    const hinge = -THICK * 0.4;
    this.flap.position.set(0, hinge, -DEPTH);
    this.line = createLine();
    this.glass = createGlass();
    this.tag = createPriceTag(this.tagText, 0.92, 0.34);
    this.tag.position.y = -0.4;
    const front = DEPTH + 0.1;
    this.tagHook.position.set(0.36, -0.13, front);
    this.solids.push(cord);
    this.tagHook.add(this.tag, cord);
    this.solids.push(box, stand, this.flap, this.line, this.glass);
    this.body.add(box, this.flap, this.line, this.glass, this.tagHook);
    this.root.add(stand, this.body);
  }

  /** 상자를 흔든다(0..1) */
  shake(power: number) {
    this.rattle = Math.max(this.rattle, power);
    this.tagSpeed += 5 * power;
  }

  /** 밑판을 덜컹 연다 */
  open() {
    this.openFor = 1.05;
    this.shake(0.7);
  }

  /** 표의 글: 라임이 들어왔나 */
  setStocked(isStocked: boolean) {
    const text = isStocked ? RESTOCKED : SOLD_OUT;
    if (text === this.tagText) return;
    this.tagText = text;
    rewriteTag(this.tag, text);
    this.tagSpeed += 9;
  }

  /** brim: 넘칠 듯한 정도(0..1) */
  update(dt: number, brim: number) {
    this.time += dt;
    const left = this.openFor - dt;
    this.openFor = Math.max(0, left);
    const isOpen = this.openFor > 0;
    const rate = isOpen ? 22 : 9;
    this.opened += (Number(isOpen) - this.opened) * ease(rate, dt);
    this.flap.rotation.x = this.opened * 1.35;
    this.rattle *= 1 - ease(6, dt);
    const phase = this.time * 46,
      slowPhase = phase * 0.8,
      tremble = this.rattle + brim * 0.22;
    this.body.position.x = Math.sin(phase) * 0.055 * tremble;
    this.body.rotation.z = Math.sin(slowPhase) * 0.014 * tremble;
    // 표는 끈에 매달려 흔들린다
    this.tagSpeed += (-60 * this.tagSwing - 2.6 * this.tagSpeed) * dt;
    this.tagSwing += this.tagSpeed * dt;
    this.tagHook.rotation.z = this.tagSwing * 0.35;
    const blinkPhase = this.time * 14,
      blink = brim > 0.05 ? 0.55 + 0.45 * Math.sin(blinkPhase) : 0;
    this.line.material.color.lerpColors(this.calm, this.alarm, blink);
    this.line.material.opacity = 0.62 + 0.38 * blink;
  }

  dispose() {
    for (const solid of this.solids) {
      solid.geometry.dispose();
      if (solid.material !== this.timber) solid.material.dispose();
    }
    this.glass.material.map?.dispose();
    disposeTimber(this.timber);
    disposeTag(this.tag);
  }
}

/* ─── 내부 ─────────────────────────── */

const HALF = CRATE_WIDTH / 2,
  TOP = CRATE_HEIGHT + 0.14;

function boxPlanks(): Plank[] {
  const planks: Plank[] = [];
  const outer = CRATE_WIDTH + THICK * 2;
  // 뒤와 옆은 널 다섯 장씩, 사이가 살짝 벌어진다
  // 널 사이로 뒤의 노을이 새지 않게 어두운 판을 한 장 댄다
  const middle = TOP / 2,
    behind = -DEPTH - 0.09,
    back = -DEPTH - 0.04;
  planks.push({ size: [outer, TOP, 0.04], at: [0, middle, behind], color: WOOD_SHADOW });
  for (const side of [-1, 1])
    planks.push({
      size: [0.03, TOP, DEPTH * 1.98],
      at: [side * (HALF + THICK * 0.75), TOP / 2, 0],
      color: WOOD_SHADOW,
    });
  planks.push({
    size: [outer, 0.03, DEPTH * 2],
    at: [0, -THICK - 0.02, -0.02],
    color: WOOD_SHADOW,
  });
  const rows = 5,
    tall = TOP / rows;
  for (let i = 0; i < rows; i += 1) {
    const y = tall * (i + 0.5),
      h = tall - 0.025;
    planks.push({ size: [outer, h, 0.08], at: [0, y, back], color: WOOD_INSIDE });
    for (const side of [-1, 1])
      planks.push({
        size: [THICK, h, DEPTH * 2],
        at: [side * (HALF + THICK / 2), y, 0],
        color: WOOD,
      });
  }
  // 앞의 네 테: 두 기둥과 아래 턱
  for (const side of [-1, 1])
    planks.push({
      size: [THICK + 0.05, TOP + 0.3, 0.11],
      at: [side * (HALF + THICK / 2 + 0.02), TOP / 2 - 0.1, DEPTH],
      color: WOOD,
    });
  const lip = outer + 0.16,
    front = DEPTH + 0.02;
  planks.push({ size: [lip, 0.2, 0.12], at: [0, -0.13, front], color: WOOD });
  // 앞쪽 바닥(뒤쪽은 열리는 판이다)
  planks.push({
    size: [outer, THICK, DEPTH * 1.1],
    at: [0, -THICK / 2, DEPTH * 0.45],
    color: WOOD,
  });
  return planks;
}

// 표를 매단 두 끈
function cordPlanks(): Plank[] {
  return [-1, 1].map((side) => ({
    size: [0.02, 0.26, 0.02] as const,
    at: [side * 0.32, -0.13, 0] as const,
    color: WOOD_SHADOW,
  }));
}

function flapPlanks(): Plank[] {
  const deep = DEPTH * 0.9;
  return [-1, 0, 1].map((i) => ({
    size: [CRATE_WIDTH / 3 - 0.02, THICK * 0.8, deep] as const,
    at: [(i * CRATE_WIDTH) / 3, 0, deep / 2] as const,
    color: WOOD,
  }));
}

function standPlanks(): Plank[] {
  const planks: Plank[] = [];
  const tall = -GROUND_Y - 0.2;
  for (const side of [-1, 1])
    for (const z of [-0.75, 0.72])
      planks.push({
        size: [0.15, tall, 0.15],
        at: [side * (HALF - 0.02), GROUND_Y + tall / 2, z],
        color: WOOD_GRAIN,
      });
  planks.push({ size: [CRATE_WIDTH, 0.13, 0.1], at: [0, -0.32, -0.75], color: WOOD_GRAIN });
  return planks;
}

// 넘침 선: 뒤판과 두 기둥에 붙인 점선 테이프
function createLine(): THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> {
  const dashes = 13,
    step = CRATE_WIDTH / dashes;
  const planks: number[] = [],
    index: number[] = [];
  for (let i = 0; i < dashes; i += 1) {
    const from = -HALF + step * (i + 0.2),
      to = from + step * 0.6,
      low = CRATE_HEIGHT - 0.018,
      high = CRATE_HEIGHT + 0.018,
      k = i * 4;
    planks.push(from, low, 0, to, low, 0, to, high, 0, from, high, 0);
    const [a, b, c, d] = [k, k + 1, k + 2, k + 3];
    index.push(a, b, c, a, c, d);
  }
  const geometry = new THREE.BufferGeometry();
  const spots = new THREE.Float32BufferAttribute(planks, 3);
  geometry.setAttribute("position", spots);
  geometry.setIndex(index);
  const material = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false });
  const line = new THREE.Mesh(geometry, material);
  line.position.z = -DEPTH + 0.02;
  return line;
}

// 앞 유리: 비스듬한 빛줄기만 옅게 보인다
function createGlass(): THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> {
  const pad = document.createElement("canvas");
  pad.width = 128;
  pad.height = 128;
  const pen = pad.getContext("2d");
  if (pen) {
    pen.fillStyle = "#ffffff";
    for (const [x, wide, alpha] of [
      [8, 22, 0.5],
      [38, 7, 0.32],
      [104, 12, 0.28],
    ]) {
      pen.globalAlpha = alpha;
      const right = x + wide,
        leanLeft = x + 44,
        leanRight = right + 44;
      pen.beginPath();
      pen.moveTo(x, 128);
      pen.lineTo(right, 128);
      pen.lineTo(leanRight, 0);
      pen.lineTo(leanLeft, 0);
      pen.fill();
    }
  }
  const map = new THREE.CanvasTexture(pad);
  const material = new THREE.MeshBasicMaterial({
    map,
    transparent: true,
    opacity: 0.13,
    depthWrite: false,
  });
  const geometry = new THREE.PlaneGeometry(CRATE_WIDTH, TOP);
  const glass = new THREE.Mesh(geometry, material);
  const middle = TOP / 2,
    front = DEPTH + 0.02;
  glass.position.set(0, middle, front);
  glass.renderOrder = 3;
  return glass;
}
