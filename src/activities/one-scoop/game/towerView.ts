import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";
import { swing } from "@/lib/game-kit/maths";

import { creamMaterial } from "./cream";
import { flavorAt } from "./flavors";
import type { ScoopShape } from "./scoops";
import { cherryShape, createScoopShapes } from "./scoops";
import type { Tower } from "./tower";
import { SCOOP_RADIUS, SCOOP_STEP, layerX, nextSize, topX } from "./tower";

// 탑을 그린다: 판정의 가로 자리에 높이·기울기·찌부러짐을 얹는다. 떨어진 스쿱이 닿으면 눌림이 위에서 아래로 번진다

/** 콘 입구의 높이(m) — 아바타가 머리 위로 들고 있다 */
export const RIM = 2.42;
/** 콘에 박힌 첫 스쿱의 가운데가 입구보다 높은 만큼(m) */
const SEAT = 0.2;
/** 스쿠퍼에 들린 스쿱이 얹힐 자리보다 높은 만큼(m) */
export const HOVER = 1.4;
/** 꼭대기에서 이만큼까지만 고운 모양을 쓴다 — 그 아래는 가까이 볼 때 화면 밖이다 */
const NEAR_LAYERS = 7;
/** 이보다 멀리서 보면 가벼운 모양을 쓴다(보이는 높이, m) */
const FAR_VIEW = 8;

/** 스쿱 하나의 메시와 출렁임 */
export interface ScoopBody {
  mesh: THREE.Mesh;
  shape: ScoopShape;
  size: number;
  turn: number;
  /** 눌린 정도와 그 빠르기 */
  squash: number;
  squashSpeed: number;
}

/** 탑과 떨어지는 스쿱 */
export class TowerView {
  readonly root = new THREE.Group();
  readonly material = creamMaterial();
  private readonly shapes = createScoopShapes();
  private readonly bodies = new Map<number, ScoopBody>();
  private readonly cherry: THREE.Mesh;
  private cherryTime = -1;
  private isFar = false;

  constructor() {
    const cherry = cherryShape();
    this.cherry = new THREE.Mesh(cherry, this.material);
    this.cherry.castShadow = true;
    this.cherry.visible = false;
    this.root.add(this.cherry);
  }

  /** 다음에 떨어질 스쿱을 스쿠퍼의 손에 만든다. filled: 얼마나 떠 담았나(0..1) */
  prepare(tower: Tower, hand: THREE.Group, filled: number) {
    const id = tower.nextId;
    let body = this.bodies.get(id);
    if (!body) {
      const shape = this.shapes[flavorAt(id)];
      const mesh = new THREE.Mesh(shape.near, this.material);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      const size = nextSize(tower);
      // 치마의 앞모습과 쿠키가 스쿱마다 조금씩 다르게 보이도록
      const turn = swing(id, 12.9) * 0.5;
      body = { mesh, shape, size, turn, squash: 0, squashSpeed: 0 };
      this.bodies.set(id, body);
      hand.add(mesh);
    }
    body.mesh.position.set(0, 0, 0);
    body.mesh.rotation.set(0, body.turn, 0);
    // 크기는 스쿠퍼가 통째로 커져서 낸다 — 여기서는 떠 담은 만큼만
    const scale = 0.12 + filled * 0.88;
    body.mesh.scale.setScalar(scale);
  }

  /** 떨어뜨렸다: 손에서 탑의 세계로 */
  release(id: number) {
    const body = this.bodies.get(id);
    if (body) this.root.add(body.mesh);
  }

  /** 얹힌 순간의 눌림. 아래 스쿱들도 덩달아 눌린다 */
  press(tower: Tower, power: number) {
    const count = tower.layers.length;
    tower.layers.forEach((layer, i) => {
      const body = this.bodies.get(layer.id);
      const below = count - 1 - i;
      if (body) body.squashSpeed += power * 7.5 * Math.pow(0.62, below);
    });
  }

  /** 아직 스쿱이 없는데 눌렀다: 꼭대기 스쿱이 살짝 움찔한다 */
  nudge(tower: Tower) {
    const top = tower.layers.at(-1);
    const body = top ? this.bodies.get(top.id) : null;
    if (body) body.squashSpeed += 4.6;
  }

  /** 탑에서 떨어져 나간 스쿱을 넘긴다(쏟아지는 것은 spills 가 그린다) */
  take(id: number): ScoopBody | null {
    const body = this.bodies.get(id) ?? null;
    this.bodies.delete(id);
    return body;
  }

  /** 꼭대기 스쿱의 가운데 높이(m). 비었으면 콘에 앉을 자리에서 한 칸 아래 */
  topY(tower: Tower): number {
    let y = RIM + SEAT - SCOOP_STEP;
    for (const { size } of tower.layers) y += SCOOP_STEP * size;
    return y;
  }

  /** 스쿠퍼가 떠 있을 높이(m) */
  hoverY(tower: Tower): number {
    return this.topY(tower) + SCOOP_STEP + HOVER;
  }

  /** 체리를 꼭대기에 떨어뜨린다 */
  crown() {
    this.cherryTime = 0;
  }

  /** 체리를 거둔다(그 위에 계속 쌓는다) */
  uncrown() {
    this.cherryTime = -1;
    this.cherry.visible = false;
  }

  /** 멀리서 보는 중인가(보이는 높이, m) */
  setView(height: number) {
    const isFar = height > FAR_VIEW;
    if (isFar === this.isFar) return;
    this.isFar = isFar;
    for (const body of this.bodies.values()) this.mold(body, isFar);
  }

  /** 한 프레임 */
  update(tower: Tower, dt: number) {
    let y = RIM + SEAT - SCOOP_STEP,
      below = 0,
      sunk = 0;
    const deep = tower.layers.length - NEAR_LAYERS;
    tower.layers.forEach((layer, i) => {
      const body = this.bodies.get(layer.id);
      const x = layerX(tower, i);
      // 화면 아래로 내려간 스쿱은 가벼운 모양으로(그림자만 드리운다)
      if (body) this.mold(body, this.isFar || i < deep);
      y += SCOOP_STEP * layer.size;
      if (!body) return;
      wobble(body, dt);
      const { mesh, squash, size } = body;
      const lean = i === 0 ? tower.sway * 0.05 : -(x - below) * 0.85;
      const low = y - sunk - squash * 0.1;
      mesh.position.set(x, low, 0);
      mesh.rotation.set(0, body.turn, lean, "ZYX");
      const wide = size * (1 + squash * 0.42),
        tall = size * (1 - squash * 0.6);
      mesh.scale.set(wide, tall, wide);
      sunk += squash * 0.16;
      below = x;
    });
    this.placeDrop(tower);
    const seat = y - sunk;
    this.placeCherry(tower, seat, dt);
  }

  /** 처음으로: 스쿱을 모두 치운다 */
  reset() {
    for (const { mesh } of this.bodies.values()) mesh.removeFromParent();
    this.bodies.clear();
    this.uncrown();
  }

  dispose() {
    this.reset();
    for (const { near, far } of this.shapes) {
      near.dispose();
      far.dispose();
    }
    this.cherry.geometry.dispose();
    this.material.normalMap?.dispose();
    this.material.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  private mold(body: ScoopBody, isRough: boolean) {
    const shape = isRough ? body.shape.far : body.shape.near;
    if (body.mesh.geometry !== shape) body.mesh.geometry = shape;
  }

  private placeDrop(tower: Tower) {
    const { drop } = tower;
    const body = drop ? this.bodies.get(drop.id) : null;
    if (!drop || !body) return;
    const from = this.hoverY(tower),
      to = this.topY(tower) + SCOOP_STEP * drop.size;
    const share = drop.time / drop.fall,
      t = Math.min(1, share),
      y = from + (to - from) * t * t;
    // 떨어지는 동안 길쭉해진다
    const longer = t * 2;
    const stretch = Math.min(1, longer) * 0.14;
    // 빈 콘에 떨어질 때는 콘이 가운데로 받아 준다
    const pull = t * t * (3 - 2 * t),
      x = drop.from + (drop.x - drop.from) * pull;
    body.mesh.position.set(x, y, 0);
    body.mesh.rotation.set(0, body.turn, 0);
    const wide = drop.size * (1 - stretch * 0.5),
      tall = drop.size * (1 + stretch);
    body.mesh.scale.set(wide, tall, wide);
  }

  private placeCherry(tower: Tower, topCenter: number, dt: number) {
    if (this.cherryTime < 0) return;
    this.cherryTime += dt;
    const rest = topCenter + SCOOP_RADIUS * 1.12 * (tower.layers.at(-1)?.size ?? 1);
    const share = this.cherryTime / 0.45,
      landed = this.cherryTime - 0.45;
    const fall = Math.min(1, share),
      height = 2.6 * (1 - fall * fall);
    const after = Math.max(0, landed),
      bouncePhase = after * 13;
    const hop = Math.sin(bouncePhase),
      calm = after * -6;
    const bounce = Math.abs(hop) * 0.16 * Math.exp(calm);
    this.cherry.visible = true;
    const x = topX(tower),
      y = rest + height + bounce;
    this.cherry.position.set(x, y, 0.03);
    this.cherry.rotation.z = -0.15 + (1 - fall) * 2;
  }
}

/* ─── 내부 ─────────────────────────── */

// 말랑한 용수철: 눌렸다가 조금 넘치게 돌아온다
function wobble(body: ScoopBody, dt: number) {
  body.squashSpeed += (-body.squash * 260 - body.squashSpeed * 13) * dt;
  body.squash += body.squashSpeed * dt;
  body.squash += (0 - body.squash) * ease(1.5, dt);
}
