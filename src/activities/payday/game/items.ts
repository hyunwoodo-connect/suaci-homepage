import * as THREE from "three";

import { GOLD, GOLD_EDGE, MAGNET, SHADOW, SHADOW_BAD } from "./palette";
import type { Item, Round } from "./round";
import type { Kind } from "./rules";
import { CATCH_Y, HAZARD_LANE, KINDS, SPAWN_Y } from "./rules";
import { COIN_RADIUS, billShape, cardShape, coinShape, magnetShape, sheetShape } from "./shapes";
import { billFace, blobSkin, coinFace, crossSkin, giftFace, noteFace, subFace } from "./skins";

// 떨어지는 것을 그린다. 종류마다 한 번에(인스턴스) 그리고, 바닥에는 떨어질 자리를 알리는 그림자를 깐다.
// 판정에서 사라진 뒤의 뒷이야기(바닥에서 튀어 굴러가는 동전, 저금통에 철썩 붙은 고지서)도 여기서 굴린다

/** 종류마다 한 번에 그릴 수 있는 수 */
const ROOM: Readonly<Record<Kind, number>> = {
  coin: 180,
  gold: 16,
  note: 16,
  magnet: 6,
  bill: 40,
  sub: 40,
  gift: 24,
};
/** 그리는 크기의 배수(금화는 동전을 키운 것) */
const GOLD_SCALE = 1.75;
/** 종이의 크기(m): 지폐·고지서·구독 카드·봉투 */
const NOTE_SIZE = [0.54, 0.27] as const,
  BILL_SIZE = [0.36, 0.5] as const,
  SUB_SIZE = [0.46, 0.31] as const,
  GIFT_SIZE = [0.5, 0.33] as const;
/** 그림자의 반지름(m) — 종류마다 */
const SHADE: Readonly<Record<Kind, number>> = {
  coin: 0.25,
  gold: 0.45,
  note: 0.39,
  magnet: 0.36,
  bill: 0.4,
  sub: 0.41,
  gift: 0.43,
};
/** 그림자의 앞뒤 깊이(반지름의 몇 배) — 비스듬히 내려다보아 납작해지는 만큼 늘린다 */
const SHADE_DEEP = 2;
/** 가위표는 닿기 이만큼(초) 전부터 보인다 */
const MARK_SECONDS = 0.85;
const GRAVITY = 13;
/** 맞은 고지서가 저금통에 붙어 있는 시간(초) */
const STUCK_SECONDS = 0.42;
/** 바닥에 눕힌 각: 그림자·누운 종이(살짝 들려 바닥과 겹치지 않게) */
const FLAT = -Math.PI / 2,
  FLOPPED = FLAT + 0.06;

/** 떨어지며 하는 몸짓: 기운 각(tilt)·끄덕임(nod)·좌우로 돌기(yaw)·갸웃(roll)의 폭과 뒤집힌 각(turned) */
interface Move {
  tilt: number;
  nod: number;
  yaw: number;
  roll: number;
  turned: number;
}
const STIFF: Move = { tilt: 0, nod: 0, yaw: 0.55, roll: 0.2, turned: 0 },
  FLUTTER: Move = { tilt: 0, nod: 0.6, yaw: 0, roll: 0.42, turned: 0 },
  FLIP: Move = { tilt: 0.25, nod: 0, yaw: 1.05, roll: 0.2, turned: 0 };
const MOVES: Readonly<Record<Kind, Move>> = {
  coin: FLIP,
  gold: FLIP,
  note: FLUTTER,
  gift: FLUTTER,
  magnet: { tilt: 0, nod: 0, yaw: 0.5, roll: 0.25, turned: Math.PI },
  bill: STIFF,
  sub: STIFF,
};

/** 던져진 것의 겉모습: 떠 있는 시간(초)·크기의 배수·도는 빠르기 */
export interface Look {
  life: number;
  size: number;
  spin: number;
}

/** 판정 밖에서 굴러다니는 뒷이야기 하나 */
interface Stray {
  kind: Kind;
  /** bounce: 바닥에서 튀어 옆으로 굴러 나간다 · flop: 바닥에 납작 눕는다 · stuck: 저금통에 붙었다가 떨어져 나간다 · fly: 던져진 대로 날아간다 */
  mode: "bounce" | "flop" | "stuck" | "fly";
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  spin: number;
  turn: number;
  age: number;
  life: number;
  size: number;
  /** 붙어 있는 시간(초)·붙는 자리(저금통 가운데에서 옆으로, m)·기운 각 — stuck 만 쓴다 */
  hold: number;
  aside: number;
  slant: number;
}

/** 붙는 모양: 크기의 배수·붙어 있는 시간(초)·저금통 가운데에서 옆으로 비킨 거리(m)·기운 각 */
export interface Stick {
  size: number;
  hold: number;
  aside: number;
  slant: number;
}
const STICK: Stick = { size: 1, hold: STUCK_SECONDS, aside: 0, slant: 0 };

/** 떨어지는 것들 */
export class ItemsView {
  readonly root = new THREE.Group();
  private readonly layers: Record<Kind, THREE.InstancedMesh>;
  private readonly used: Record<Kind, number> = {
    coin: 0,
    gold: 0,
    note: 0,
    magnet: 0,
    bill: 0,
    sub: 0,
    gift: 0,
  };
  private readonly shadows: THREE.InstancedMesh;
  private readonly glows: THREE.InstancedMesh;
  /** 피할 것이 떨어질 자리의 가위표 */
  private readonly marks: THREE.InstancedMesh;
  private markCount = 0;
  private shadowCount = 0;
  private glowCount = 0;
  private readonly strays: Stray[] = [];
  private readonly owned: { dispose(): void }[] = [];
  private readonly pen = new THREE.Object3D();
  private readonly good = new THREE.Color(SHADOW);
  private readonly bad = new THREE.Color(SHADOW_BAD);
  private readonly gold = new THREE.Color(GOLD);
  private readonly blue = new THREE.Color(MAGNET);
  private time = 0;

  constructor() {
    const coin = coinShape();
    const side = new THREE.MeshStandardMaterial({
      color: GOLD_EDGE,
      roughness: 0.4,
      metalness: 0.05,
      emissive: GOLD_EDGE,
      emissiveIntensity: 0.35,
    });
    this.owned.push(coin, side);
    const face = this.metal(false),
      bigFace = this.metal(true);
    const magnet = magnetShape(),
      magnetPaint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3 });
    this.owned.push(magnet, magnetPaint);
    const note = sheetShape(...NOTE_SIZE),
      bill = billShape(...BILL_SIZE),
      card = cardShape(...SUB_SIZE),
      envelope = sheetShape(...GIFT_SIZE);
    const noteSkin = noteFace(),
      billSkin = billFace(),
      cardSkin = subFace(),
      giftSkin = giftFace();
    this.layers = {
      coin: this.layer(coin, [side, face, face], ROOM.coin),
      gold: this.layer(coin, [side, bigFace, bigFace], ROOM.gold),
      note: this.paper(note, noteSkin, ROOM.note),
      magnet: this.layer(magnet, magnetPaint, ROOM.magnet),
      bill: this.paper(bill, billSkin, ROOM.bill),
      sub: this.paper(card, cardSkin, ROOM.sub),
      gift: this.paper(envelope, giftSkin, ROOM.gift),
    };
    const blob = blobSkin(),
      disc = new THREE.PlaneGeometry(2, 2);
    this.owned.push(blob, disc);
    this.shadows = new THREE.InstancedMesh(
      disc,
      this.own(
        new THREE.MeshBasicMaterial({
          map: blob,
          transparent: true,
          opacity: 0.55,
          depthWrite: false,
        }),
      ),
      120,
    );
    this.shadows.renderOrder = 1;
    this.glows = new THREE.InstancedMesh(
      disc,
      this.own(
        new THREE.MeshBasicMaterial({
          map: blob,
          transparent: true,
          opacity: 0.5,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        }),
      ),
      40,
    );
    const cross = crossSkin();
    this.owned.push(cross);
    this.marks = new THREE.InstancedMesh(
      disc,
      this.own(
        new THREE.MeshBasicMaterial({
          map: cross,
          color: SHADOW_BAD,
          transparent: true,
          depthWrite: false,
        }),
      ),
      60,
    );
    this.marks.renderOrder = 2;
    this.marks.frustumCulled = false;
    this.root.add(this.marks);
    for (const mesh of [this.shadows, this.glows]) {
      mesh.frustumCulled = false;
      // 색 칸을 먼저 만들어 둬야 그릴 때마다 색을 바꿀 수 있다
      mesh.setColorAt(0, this.good);
      this.root.add(mesh);
    }
  }

  /** 뒷이야기를 모두 거둔다(판을 새로 시작할 때) */
  reset() {
    this.strays.length = 0;
  }

  /** 바닥에 닿았다: 동전은 튀어 옆으로 굴러 나가고(스쳐 간다), 종이는 납작 눕는다 */
  land(kind: Kind, x: number) {
    if (KINDS[kind].isBad || kind === "note") {
      this.add({ kind, mode: "flop", x, y: 0.02, life: 0.9 });
      return;
    }
    const side = x >= 0 ? 1 : -1;
    this.add({
      kind,
      mode: "bounce",
      x,
      y: 0.16,
      vx: side * (2 + Math.random() * 1.6),
      vy: 2.6,
      life: 1.7,
    });
  }

  /** 맞았다: 저금통에 철썩 붙었다가 떨어져 나간다 */
  slap(kind: Kind, x: number, stick: Stick = STICK) {
    const { size, hold, aside, slant } = stick;
    const side = aside > 0 || (aside === 0 && Math.random() < 0.5) ? 1 : -1;
    this.add({
      kind,
      mode: "stuck",
      x,
      y: CATCH_Y - 0.22,
      z: 0.7,
      vx: side * 2.4,
      vy: 3.2,
      life: hold + 0.9,
      size,
      hold,
      aside,
      slant,
    });
  }

  /** 그 자리에서 떨어뜨린다: 바닥에 톡 튀고 또르르 굴러 나간다(끝 장면의 마지막 동전, 깬 뒤에 남은 것) */
  roll(kind: Kind, from: { x: number; y: number }, speed: { x: number; y: number }) {
    this.add({ kind, mode: "bounce", ...from, z: 0.3, vx: speed.x, vy: speed.y, life: 2.2 });
  }

  /** 그 자리에서 던진다(끝 장면: 커다란 고지서가 내리꽂히고 저금통의 동전이 빠져나간다) */
  toss(kind: Kind, from: { x: number; y: number }, speed: { x: number; y: number }, look: Look) {
    const { life, size, spin } = look;
    this.add({ kind, mode: "fly", ...from, z: 0.2, vx: speed.x, vy: speed.y, life, spin, size });
  }

  /** 판의 것과 뒷이야기를 그린다. heroX: 붙은 고지서가 따라갈 자리 */
  update(round: Round, heroX: number, dt: number) {
    this.time += dt;
    for (const kind of Object.keys(this.used) as Kind[]) this.used[kind] = 0;
    this.shadowCount = 0;
    this.markCount = 0;
    this.glowCount = 0;
    const isWaiting = round.mode === "wait";
    for (const item of round.items) this.drawItem(item, isWaiting);
    for (let i = this.strays.length - 1; i >= 0; i -= 1) {
      const stray = this.strays[i];
      this.moveStray(stray, heroX, dt);
      if (stray.age >= stray.life) this.strays.splice(i, 1);
      else this.drawStray(stray);
    }
    for (const kind of Object.keys(this.used) as Kind[]) {
      const layer = this.layers[kind];
      layer.count = this.used[kind];
      layer.instanceMatrix.needsUpdate = true;
    }
    this.flush(this.shadows, this.shadowCount);
    this.flush(this.marks, this.markCount);
    this.flush(this.glows, this.glowCount);
  }

  /** 치운다 */
  dispose() {
    for (const thing of this.owned) thing.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  private own<T extends { dispose(): void }>(thing: T): T {
    this.owned.push(thing);
    return thing;
  }

  private metal(isBig: boolean): THREE.MeshStandardMaterial {
    const map = coinFace(isBig);
    this.owned.push(map);
    // 금속으로 두면 푸른 방이 비쳐 갈색으로 죽는다 — 제 빛을 조금 내서 어디서든 노랗게
    return this.own(
      new THREE.MeshStandardMaterial({
        map,
        roughness: 0.35,
        metalness: 0.05,
        emissive: "#ffffff",
        emissiveMap: map,
        emissiveIntensity: 0.4,
      }),
    );
  }

  private layer(
    shape: THREE.BufferGeometry,
    paint: THREE.Material | THREE.Material[],
    room: number,
  ): THREE.InstancedMesh {
    const mesh = new THREE.InstancedMesh(shape, paint, room);
    mesh.count = 0;
    mesh.frustumCulled = false;
    this.root.add(mesh);
    return mesh;
  }

  // 종이는 빛을 받지 않고 제 색 그대로 보인다 — 어느 쪽으로 돌아도 빨강이 죽지 않게
  private paper(
    shape: THREE.BufferGeometry,
    map: THREE.Texture,
    room: number,
  ): THREE.InstancedMesh {
    this.owned.push(shape, map);
    const paint = new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide });
    this.owned.push(paint);
    return this.layer(shape, paint, room);
  }

  private add(seed: Partial<Stray> & Pick<Stray, "kind" | "mode" | "x" | "y" | "life">) {
    if (this.strays.length > 90) this.strays.shift();
    this.strays.push({
      z: 0,
      vx: 0,
      vy: 0,
      spin: 0,
      turn: Math.random() * 6,
      age: 0,
      size: 1,
      hold: STUCK_SECONDS,
      aside: 0,
      slant: 0,
      ...seed,
    });
  }

  private drawItem(item: Item, isWaiting: boolean) {
    const { pen, time } = this;
    const { kind, id } = item;
    const phase = id * 1.713;
    // 시작 전에 떠 있는 동전은 둥실거리며 눈길을 끈다
    const float = time * 3.2,
      bob = isWaiting ? Math.sin(float) * 0.07 : 0,
      y = item.y + bob,
      scale = kind === "gold" ? GOLD_SCALE : 1;
    pen.position.set(item.x, y, 0);
    pen.scale.setScalar(scale);
    this.turn(kind, time, phase);
    this.put(kind);
    if (item.y > 0.05) this.shade(item);
    if (kind === "gold" || kind === "magnet" || isWaiting) this.halo(item, phase);
  }

  // 종류마다의 몸짓(MOVES): 동전은 까딱까딱, 종이는 팔랑팔랑, 고지서는 빳빳하게 흔들흔들
  private turn(kind: Kind, time: number, phase: number) {
    const move = MOVES[kind];
    const fast = time * 3.2 + phase,
      slow = time * 2.1 + phase,
      quick = Math.sin(fast),
      lazy = Math.sin(slow);
    const x = move.tilt + quick * move.nod,
      y = quick * move.yaw,
      z = move.turned + lazy * move.roll;
    this.pen.rotation.set(x, y, z);
  }

  private put(kind: Kind) {
    const index = this.used[kind];
    if (index >= ROOM[kind]) return;
    this.pen.updateMatrix();
    this.layers[kind].setMatrixAt(index, this.pen.matrix);
    this.used[kind] = index + 1;
  }

  // 떨어질 자리의 그림자: 가까워질수록 커지고, 피할 것은 붉다
  private shade(item: Item) {
    const index = this.shadowCount;
    if (index >= this.shadows.instanceMatrix.count) return;
    const { pen } = this;
    const height = item.y / SPAWN_Y,
      near = 1 - Math.min(1, height),
      size = SHADE[item.kind] * (0.5 + near * 0.75),
      deep = size * SHADE_DEEP;
    const rightMost = Math.min(HAZARD_LANE, item.x),
      inView = Math.max(-HAZARD_LANE, rightMost);
    pen.position.set(inView, 0.012, 0);
    pen.rotation.set(FLAT, 0, 0);
    pen.scale.set(size, deep, 1);
    pen.updateMatrix();
    this.shadows.setMatrixAt(index, pen.matrix);
    const isBad = KINDS[item.kind].isBad,
      color = isBad ? this.bad : this.good;
    this.shadows.setColorAt(index, color);
    this.shadowCount = index + 1;
    // 가위표는 곧 닿을 것에만 — 높이 있는 것까지 그리면 막판에 겹쳐 붉은 얼룩이 된다
    const left = (item.y - CATCH_Y) / item.speed;
    if (!isBad || left > MARK_SECONDS || this.markCount >= this.marks.instanceMatrix.count) return;
    pen.position.y = 0.016;
    pen.updateMatrix();
    this.marks.setMatrixAt(this.markCount, pen.matrix);
    this.markCount += 1;
  }

  private halo(item: Item, phase: number) {
    const index = this.glowCount;
    if (index >= this.glows.instanceMatrix.count) return;
    const { pen, time } = this;
    const beat = time * 6 + phase,
      pulse = 0.42 + Math.sin(beat) * 0.06,
      size = item.kind === "coin" ? pulse * 0.7 : pulse;
    pen.position.set(item.x, item.y, -0.12);
    pen.rotation.set(0, 0, 0);
    pen.scale.set(size, size, 1);
    pen.updateMatrix();
    this.glows.setMatrixAt(index, pen.matrix);
    const color = item.kind === "magnet" ? this.blue : this.gold;
    this.glows.setColorAt(index, color);
    this.glowCount = index + 1;
  }

  private flush(mesh: THREE.InstancedMesh, count: number) {
    mesh.count = count;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  private moveStray(stray: Stray, heroX: number, dt: number) {
    stray.age += dt;
    if (stray.mode === "flop") return;
    if (stray.mode === "stuck" && stray.age < stray.hold) {
      stray.x = heroX + stray.aside;
      return;
    }
    stray.vy -= GRAVITY * dt;
    stray.x += stray.vx * dt;
    stray.y += stray.vy * dt;
    stray.turn += (stray.spin || stray.vx * 3) * dt;
    if (stray.mode !== "bounce" || stray.y > COIN_RADIUS) return;
    stray.y = COIN_RADIUS;
    stray.vy = Math.abs(stray.vy) * 0.42;
  }

  private drawStray(stray: Stray) {
    const { pen } = this;
    const left = stray.life - stray.age,
      ending = left / 0.25,
      fade = Math.min(1, ending),
      base = stray.kind === "gold" ? GOLD_SCALE : 1,
      scale = base * stray.size * fade;
    const isStuck = stray.mode === "stuck" && stray.age < stray.hold;
    pen.position.set(stray.x, stray.y, stray.z);
    pen.scale.setScalar(scale);
    // 누운 종이는 바닥에 붙고, 붙은 고지서는 까딱이고, 구르는 동전은 굴러가고, 나머지는 빙글 돈다
    const wag = Math.sin(stray.turn) * 0.3,
      stuckAt = stray.slant + wag,
      tumble = stray.turn * 0.4;
    if (stray.mode === "flop") pen.rotation.set(FLOPPED, 0, stray.turn);
    else if (isStuck) pen.rotation.set(0, 0, stuckAt);
    else if (stray.mode === "bounce") pen.rotation.set(0, 0, -stray.turn);
    else pen.rotation.set(0, tumble, stray.turn);
    this.put(stray.kind);
  }
}
