import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";

import * as C from "./palette";
import { Solid, toyMaterial } from "./solid";

// 택배 상자에서 자는 고양이. 쓰다듬을수록 고개를 들다가 기지개를 켜고 나가고, 상자째 버리려 하면 털을 세우고 뛰쳐나간다

/** 고양이가 하는 것: 잔다 · 쓰다듬을 받는다 · 제 발로 나간다 · 놀라 뛰쳐나간다 */
type Mood = "asleep" | "petted" | "leaving" | "fleeing";

/** 상자 안에서 머리가 있는 자리(상자 가운데 기준) */
const NEST = new THREE.Vector3(0.05, 0.2, 0.04);

/** 고양이의 모양들(고양이 여럿이 같이 쓴다) */
export class CatKit {
  readonly fur = toyMaterial(0.55);
  readonly ink = new THREE.MeshBasicMaterial({ color: C.CAT_INK });
  readonly body = buildBody();
  readonly asleep = buildEyes(false);
  readonly awake = buildEyes(true);

  /** 치운다 */
  dispose() {
    this.fur.dispose();
    this.ink.dispose();
    this.body.dispose();
    this.asleep.dispose();
    this.awake.dispose();
  }
}

/** 고양이 한 마리 */
export class Cat {
  readonly root = new THREE.Group();
  private readonly closed: THREE.Mesh;
  private readonly open: THREE.Mesh;
  private mood: Mood = "asleep";
  private time = 0;
  /** 든 고개(0..1) */
  private lift = 0;
  private wantedLift = 0;
  private puff = 0;
  /** 나가는 길: 떠난 자리와 그 뒤로 흐른 시간 */
  private readonly from = new THREE.Vector3();
  private away = 0;
  private side = 1;

  constructor(kit: CatKit) {
    const body = new THREE.Mesh(kit.body, kit.fur);
    body.castShadow = true;
    this.closed = new THREE.Mesh(kit.asleep, kit.ink);
    this.open = new THREE.Mesh(kit.awake, kit.ink);
    this.root.add(body, this.closed, this.open);
    this.root.position.copy(NEST);
    this.show();
  }

  /** 다 나갔나(치워도 되나) */
  get isGone(): boolean {
    return this.away > 1.6;
  }

  /** 한 번 쓰다듬었다(left: 더 쓰다듬을 수) */
  stroke(left: number) {
    this.mood = "petted";
    this.wantedLift = left > 0 ? 1 - left * 0.3 : 1;
    this.puff = 0.5;
  }

  /** 상자를 떠난다: 제 발로(isScared 아니면) 또는 놀라서. parent 는 고양이가 옮겨 갈 곳(장면) */
  leave(parent: THREE.Object3D, isScared: boolean) {
    this.root.getWorldPosition(this.from);
    parent.add(this.root);
    this.root.position.copy(this.from);
    this.mood = isScared ? "fleeing" : "leaving";
    this.side = isScared ? -1 : 1;
    this.puff = isScared ? 1 : 0.3;
    this.away = 0;
    this.show();
  }

  /** 한 프레임 */
  update(dt: number) {
    this.time += dt;
    this.lift += (this.wantedLift - this.lift) * ease(14, dt);
    this.puff *= 1 - ease(5, dt);
    const { root } = this;
    if (this.mood === "asleep" || this.mood === "petted") {
      const breathPhase = this.time * 2.4,
        breath = Math.sin(breathPhase) * 0.012;
      const nestY = NEST.y + breath + this.lift * 0.09,
        curl = 0.5 - this.lift * 0.5;
      root.position.set(NEST.x, nestY, NEST.z);
      root.rotation.set(0, 0, curl);
      const fat = 1 + this.puff * 0.25;
      root.scale.set(fat, fat, fat);
      return;
    }
    this.run(dt);
  }

  /* ─── 내부 ─────────────────────────── */

  private show() {
    const isAwake = this.mood === "fleeing" || this.mood === "leaving";
    this.open.visible = isAwake;
    this.closed.visible = !isAwake;
  }

  // 폴짝 뛰어내려 화면 밖으로 달린다. 놀란 고양이는 더 높이, 더 빨리
  private run(dt: number) {
    this.away += dt;
    const isScared = this.mood === "fleeing";
    const hopTime = isScared ? 0.42 : 0.5,
      passed = this.away / hopTime,
      hop = Math.min(1, passed),
      half = hop * Math.PI,
      arc = Math.sin(half) * (isScared ? 0.9 : 0.35);
    const ground = 0.16,
      speed = isScared ? 6.5 : 3.2,
      sinceHop = this.away - hopTime * 0.6,
      ran = Math.max(0, sinceHop) * speed;
    const x = this.from.x + this.side * (hop * 0.5 + ran),
      y = this.from.y + (ground - this.from.y) * hop + arc,
      z = this.from.z + hop * 0.5;
    const stridePhase = this.time * 26,
      strideWave = Math.sin(stridePhase),
      stride = hop >= 1 ? Math.abs(strideWave) * 0.06 : 0,
      strideY = y + stride;
    this.root.position.set(x, strideY, z);
    const spin = isScared ? hop * Math.PI * 2 : 0;
    const yaw = this.side * 0.9,
      tumble = -this.side * spin;
    this.root.rotation.set(0, yaw, tumble);
    const fat = 1.15 + this.puff * 0.4;
    this.root.scale.set(fat, fat, fat);
  }
}

/* ─── 내부 ─────────────────────────── */

// 둥근 머리에 세모 귀, 흰 주둥이, 상자 밖으로 넘어온 꼬리
function buildBody(): THREE.BufferGeometry {
  const solid = new Solid();
  solid.ball(0.15, C.CAT_FUR, { size: [1.12, 0.95, 1] });
  solid.ball(0.2, C.CAT_FUR, { at: [-0.12, -0.2, -0.04], size: [1.2, 0.8, 0.9] });
  const ear = new THREE.ConeGeometry(0.06, 0.1, 4);
  solid.add(ear, C.CAT_FUR, { at: [-0.1, 0.14, 0], turn: [0, 0.6, 0.35] });
  const otherEar = new THREE.ConeGeometry(0.06, 0.1, 4);
  solid.add(otherEar, C.CAT_FUR, { at: [0.1, 0.14, 0], turn: [0, 0.6, -0.35] });
  solid.ball(0.07, C.CAT_SNOUT, { at: [0, -0.045, 0.11], size: [1.25, 0.8, 0.8] });
  solid.ball(0.02, C.GREASE, { at: [0, -0.025, 0.165] });
  solid.box([0.2, 0.03, 0.02], C.CAT_STRIPE, { at: [0, 0.125, 0.07], turn: [-0.5, 0, 0] }, 0.008);
  solid.box([0.12, 0.03, 0.02], C.CAT_STRIPE, { at: [0, 0.1, 0.105], turn: [-0.8, 0, 0] }, 0.008);
  const tail = new THREE.TorusGeometry(0.13, 0.035, 8, 14, Math.PI);
  solid.add(tail, C.CAT_STRIPE, { at: [-0.3, -0.12, 0.02], turn: [0, 0, 0.7] });
  return solid.build();
}

// 눈: 잘 때는 웃는 실눈, 깨면 동그란 눈
function buildEyes(isOpen: boolean): THREE.BufferGeometry {
  const solid = new Solid();
  for (const x of [-0.065, 0.065]) {
    if (isOpen) {
      solid.ball(0.028, C.CAT_INK, { at: [x, 0.02, 0.132], size: [1, 1.2, 0.5] });
      continue;
    }
    const lid = new THREE.TorusGeometry(0.026, 0.008, 6, 12, Math.PI);
    solid.add(lid, C.CAT_INK, { at: [x, 0.012, 0.138], turn: [0, 0, Math.PI] });
  }
  return solid.build();
}
