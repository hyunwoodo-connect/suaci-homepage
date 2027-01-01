import * as THREE from "three";

import { swing } from "@/lib/game-kit/maths";

import type { WorldUniforms } from "./bend";
import { bend } from "./bend";
import type { Thing, ThingKind } from "./course";
import { toyMaterial } from "./materials";
import { buildProp } from "./props";
import { laneX } from "./rules";

// 길 위의 것을 그린다: 종류마다 한 묶음이고, 놓일 때 빈 칸을 하나 쓰고 치워질 때 돌려준다.
// 공은 통통 돌고, 부딪힌 것은 날아가고, 비둘기는 푸드덕 흩어진다

/** 종류마다 한꺼번에 놓일 수 있는 수(비둘기는 마리 수) */
const ROOM: Readonly<Record<ThingKind, number>> = {
  ball: 30,
  bone: 3,
  bench: 26,
  gate: 26,
  cart: 18,
  stroller: 18,
  puddle: 9,
  pigeons: 50,
};
const KINDS = Object.keys(ROOM) as ThingKind[];
/** 비둘기 한 떼의 마리 수와 앉은 자리(m) */
const FLOCK: readonly (readonly [number, number, number])[] = [
  [-0.35, 0.1, 0.4],
  [0.3, -0.25, 2.2],
  [0.05, 0.45, 4.0],
  [0.42, 0.4, 5.4],
  [-0.2, -0.45, 3.1],
];
const GRAVITY = 16;

/** 묶음 하나 */
interface Pool {
  mesh: THREE.InstancedMesh;
  free: number[];
}

/** 놓인 것 하나가 쓰는 칸들 */
interface Placed {
  thing: Thing;
  slots: number[];
}

/** 날아가는 것 하나 */
interface Flying {
  kind: ThingKind;
  slot: number;
  at: THREE.Vector3;
  v: THREE.Vector3;
  turn: THREE.Vector3;
  spin: THREE.Vector3;
  age: number;
  life: number;
  weight: number;
}

const spot = new THREE.Object3D();
const HIDDEN = new THREE.Matrix4().makeScale(0, 0, 0);

const PIGEON_HEAD = `attribute float aFly;
`;
// 앉으면 날개를 몸에 붙이고, 날면 펴서 마구 친다
const PIGEON_BEGIN = `
  { float wing = max(0.0, abs(transformed.x) - 0.12) * step(0.2, transformed.y);
  float open = min(1.0, aFly);
  transformed.x = mix(sign(transformed.x) * min(abs(transformed.x), 0.135), transformed.x, open);
  transformed.y += wing * sin(uTime * 38.0 + aFly * 9.0) * 1.5 * open;
  transformed.y += (1.0 - open) * step(transformed.z, -0.06) * max(0.0, sin(uTime * 5.0 + instanceMatrix[3].x * 9.0)) * -0.08; }`;

/** 길 위의 것 모두 */
export class RoadThings {
  readonly root = new THREE.Group();
  private readonly pools: Record<ThingKind, Pool>;
  private readonly placed = new Map<number, Placed>();
  private flying: Flying[] = [];
  /** 비둘기마다 나는 중인가(0 이면 앉아 있다) */
  private readonly wings = new Float32Array(ROOM.pigeons);
  private readonly fly = new THREE.InstancedBufferAttribute(this.wings, 1);
  private time = 0;

  constructor(world: WorldUniforms) {
    const toy = toyMaterial(world);
    const plain = toyMaterial(world);
    const feather = bend(plain, world, {
      key: "pigeon",
      vertexHead: PIGEON_HEAD,
      begin: PIGEON_BEGIN,
    });
    const pools = {} as Record<ThingKind, Pool>;
    for (const kind of KINDS) {
      const isPigeon = kind === "pigeons";
      const geometry = buildProp(kind);
      if (isPigeon) geometry.setAttribute("aFly", this.fly);
      const material = isPigeon ? feather : toy;
      const mesh = new THREE.InstancedMesh(geometry, material, ROOM[kind]);
      mesh.frustumCulled = false;
      mesh.castShadow = kind !== "puddle";
      mesh.receiveShadow = true;
      pools[kind] = { mesh, free: [] };
      this.root.add(mesh);
    }
    this.pools = pools;
    this.reset();
  }

  /** 모두 치운다(새 판) */
  reset() {
    this.placed.clear();
    this.flying = [];
    this.fly.array.fill(0);
    this.fly.needsUpdate = true;
    for (const kind of KINDS) {
      const { mesh, free } = this.pools[kind];
      free.length = 0;
      for (let i = ROOM[kind] - 1; i >= 0; i -= 1) {
        free.push(i);
        mesh.setMatrixAt(i, HIDDEN);
      }
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  /** 길에 놓는다 */
  place(thing: Thing) {
    const { free } = this.pools[thing.kind];
    const count = thing.kind === "pigeons" ? FLOCK.length : 1;
    if (free.length < count) return;
    // 앞 칸부터 쓴다 — 쓰는 칸까지만 그려 빈 칸에 드는 셈을 아낀다
    free.sort((a, b) => b - a);
    const slots = free.splice(-count);
    this.placed.set(thing.id, { thing, slots });
    slots.forEach((slot, i) => this.settle(thing, slot, i));
  }

  /** 치운다(주웠거나 지나갔다) */
  remove(thing: Thing) {
    const placed = this.placed.get(thing.id);
    if (!placed) return;
    this.placed.delete(thing.id);
    for (const slot of placed.slots) this.release(thing.kind, slot);
  }

  /** 날려 버린다. power: 세기(1 넘어질 때 .. 2 폭주) */
  knock(thing: Thing, power: number) {
    const placed = this.placed.get(thing.id);
    if (!placed) return;
    this.placed.delete(thing.id);
    const side = Math.random() < 0.5 ? -1 : 1;
    const vx = side * (2 + Math.random() * 3) * power,
      vy = 4 + power * 2.4,
      vz = -6 * power;
    const [slot] = placed.slots;
    const x = laneX(thing.lane),
      twist = side * 3,
      tumble = side * -5,
      whirl = power * 0.7;
    this.flying.push({
      kind: thing.kind,
      slot,
      at: new THREE.Vector3(x, 0, -thing.s),
      v: new THREE.Vector3(vx, vy, vz),
      turn: new THREE.Vector3(),
      spin: new THREE.Vector3(-6, twist, tumble).multiplyScalar(whirl),
      age: 0,
      life: 1.6,
      weight: 1,
    });
  }

  /** 비둘기 떼가 흩어진다 */
  scatter(thing: Thing) {
    const placed = this.placed.get(thing.id);
    if (!placed) return;
    this.placed.delete(thing.id);
    placed.slots.forEach((slot, i) => {
      const [dx, dz] = FLOCK[i];
      const side = dx < 0 ? -1 : 1;
      const x = laneX(thing.lane) + dx,
        z = dz - thing.s;
      const at = new THREE.Vector3(x, 0, z);
      const vx = side * (1.6 + Math.random() * 3),
        vy = 3.2 + Math.random() * 2.4,
        vz = -7 - Math.random() * 6;
      const heading = -side * 0.5;
      this.flying.push({
        kind: "pigeons",
        slot,
        at,
        v: new THREE.Vector3(vx, vy, vz),
        turn: new THREE.Vector3(0.35, heading, 0),
        spin: new THREE.Vector3(),
        age: 0,
        life: 2.2,
        weight: 0,
      });
      // 1 보다 큰 만큼은 날갯짓의 어긋남이다
      this.wings[slot] = 1 + i * 0.13;
    });
    this.fly.needsUpdate = true;
  }

  /** 한 프레임. s: 사람의 자리, isPulling: 폭주해서 공이 끌려온다 */
  update(dt: number) {
    this.time += dt;
    for (const { thing, slots } of this.placed.values())
      if (thing.kind === "ball" || thing.kind === "bone") this.settle(thing, slots[0], 0);
    this.flying = this.flying.filter((it) => this.moveFlying(it, dt));
    for (const kind of KINDS) {
      const { mesh, free } = this.pools[kind];
      mesh.count = usedCount(free, ROOM[kind]);
      mesh.visible = mesh.count > 0;
    }
  }

  /** 치운다 */
  dispose() {
    for (const kind of KINDS) {
      const { mesh } = this.pools[kind];
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
      mesh.dispose();
    }
  }

  /* ─── 내부 ─────────────────────────── */

  // 제자리에 세운다. 공과 뼈다귀는 떠서 돈다
  private settle(thing: Thing, slot: number, i: number) {
    const x = laneX(thing.lane),
      phase = this.time * 3.4 - thing.s * 0.7;
    spot.scale.setScalar(1);
    spot.rotation.set(0, 0, 0);
    if (thing.kind === "ball") {
      const y = thing.y + Math.sin(phase) * 0.07;
      spot.position.set(x, y, -thing.s);
      spot.rotation.set(0.3, phase, 0);
    } else if (thing.kind === "bone") {
      const y = 0.95 + Math.sin(phase) * 0.12,
        size = 1.35 + swing(phase, 2) * 0.08;
      spot.position.set(x, y, -thing.s);
      spot.rotation.set(0, phase, 0.5);
      spot.scale.setScalar(size);
    } else if (thing.kind === "pigeons") {
      const [dx, dz, turn] = FLOCK[i];
      const birdX = x + dx,
        birdZ = dz - thing.s;
      spot.position.set(birdX, 0, birdZ);
      spot.rotation.y = turn;
      spot.scale.setScalar(1.15);
    } else {
      spot.position.set(x, 0, -thing.s);
      // 같은 유아차라도 조금씩 다르게 서 있다
      if (thing.kind === "stroller") spot.rotation.y = Math.sin(thing.s) * 0.4;
    }
    this.write(thing.kind, slot);
  }

  private moveFlying(it: Flying, dt: number): boolean {
    it.age += dt;
    if (it.age > it.life) {
      if (it.kind === "pigeons") {
        this.fly.setX(it.slot, 0);
        this.fly.needsUpdate = true;
      }
      this.release(it.kind, it.slot);
      return false;
    }
    it.v.y -= GRAVITY * it.weight * dt;
    it.at.addScaledVector(it.v, dt);
    it.turn.addScaledVector(it.spin, dt);
    if (it.at.y < 0 && it.weight > 0) {
      it.at.y = 0;
      it.v.y *= -0.45;
      it.v.x *= 0.7;
      it.v.z *= 0.7;
      it.spin.multiplyScalar(0.6);
    }
    const left = (it.life - it.age) / 0.35,
      size = Math.min(1.15, left);
    spot.position.copy(it.at);
    spot.rotation.set(it.turn.x, it.turn.y, it.turn.z);
    spot.scale.setScalar(size);
    this.write(it.kind, it.slot);
    return true;
  }

  private write(kind: ThingKind, slot: number) {
    const { mesh } = this.pools[kind];
    spot.updateMatrix();
    mesh.setMatrixAt(slot, spot.matrix);
    mesh.instanceMatrix.needsUpdate = true;
  }

  private release(kind: ThingKind, slot: number) {
    const { mesh, free } = this.pools[kind];
    mesh.setMatrixAt(slot, HIDDEN);
    mesh.instanceMatrix.needsUpdate = true;
    free.push(slot);
  }
}

/* ─── 내부 ─────────────────────────── */

// 쓰고 있는 마지막 칸까지의 수
function usedCount(free: readonly number[], room: number): number {
  let count = room;
  // free 는 큰 칸부터 줄 서 있지 않을 수 있어 끝에서부터 하나씩 본다
  for (let last = room - 1; last >= 0 && free.includes(last); last -= 1) count = last;
  return count;
}
