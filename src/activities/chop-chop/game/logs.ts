import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";

import { RACK, STUMP_TOP } from "./camp";
import { BARK, GOLD, HEARTWOOD } from "./palette";
import type { Round } from "./round";
import type { Kind, Log, Side } from "./rules";
import { worthOf } from "./rules";
import type { Wood } from "./wood";
import { LOG_HEIGHT, LOG_RADIUS, THICK_SCALE } from "./wood";

// 통나무들: 그루터기 위의 하나, 왼쪽에서 차례를 기다리는 둘, 쪼개져 날아가는 반쪽들, 오른쪽 틀에 쌓이는 장작.
// 통나무는 처음부터 두 반쪽으로 지어 둔다 — 쪼개지면 그 반쪽이 그대로 날아간다

/** 기다리는 자리(m): 그루터기 왼쪽에 둘, 그 밖(새로 들어오는 곳) */
const WAITING: readonly (readonly [number, number])[] = [
  [-0.7, 0.85],
  [-1.08, -0.05],
];
const ENTRY_X = -2.4;
/** 눕힌 각(라디안) */
const LYING = Math.PI / 2,
  FULL_TURN = Math.PI * 2;
/** 젖은 통나무가 기다리며 도는 빠르기(라디안/초) */
const WET_SPIN = 2.8;
/** 그루터기에 선 통나무의 꼭대기 높이(m) */
const TOP_Y = STUMP_TOP + LOG_HEIGHT;
/** 그루터기로 뛰어오르는 높이(m) */
const HOP = 0.5;
/** 반쪽이 틀까지 날아가는 시간(초) */
const FLIGHT = 0.46;
/** 쌓인 장작 하나의 반지름·길이(m)와 틀에 들어가는 수 */
const PIECE_RADIUS = 0.064,
  PIECE_LONG = RACK.long - 0.02,
  STACK_ROOM = 90,
  LAST_SLOT = STACK_ROOM - 1;

/** 통나무 하나의 그림 */
interface Actor {
  root: THREE.Group;
  /** 왼쪽 반·오른쪽 반 */
  halves: readonly [THREE.Group, THREE.Group];
  stub: THREE.Group | null;
  log: Log;
  size: number;
  /** 내려앉은 뒤(초) — 눌렸다 펴진다 */
  landed: number;
  /** 다람쥐가 올라앉아 있다 */
  hasRider: boolean;
  /** 젖은 통나무가 기다리며 돈 각과, 그루터기로 오며 맞출 각(라디안) */
  spin: number;
  spinTo: number;
}

/** 날아가는 반쪽 */
interface Flyer {
  part: THREE.Object3D;
  from: THREE.Vector3;
  over: THREE.Vector3;
  to: THREE.Vector3;
  age: number;
  spin: number;
  size: number;
  /** 닿으면 쌓일 장작의 수와 금빛인가 */
  worth: number;
  isGold: boolean;
}

/** 통나무들 */
export class Logs {
  readonly root = new THREE.Group();
  /** 그루터기 위 통나무의 꼭대기(세계의 자리) — 다람쥐가 앉고 도끼가 닿는 곳 */
  readonly top = new THREE.Vector3();
  private onStump: Actor | null = null;
  private waiting: Actor[] = [];
  private readonly flyers: Flyer[] = [];
  private readonly stack: THREE.InstancedMesh;
  private readonly pieceMaterials: THREE.MeshStandardMaterial[];
  private stacked = 0;
  private readonly golden: boolean[] = [];
  /** 가장 늦게 쌓인 장작이 튀어 오른 뒤(초) */
  private popped = 1;
  private stuckSide = 0;
  private wobble = 0;
  private time = 0;
  private readonly dummy = new THREE.Object3D();
  private readonly white = new THREE.Color("#ffffff");
  private readonly gold = new THREE.Color(GOLD);

  constructor(private readonly wood: Wood) {
    const piece = new THREE.CylinderGeometry(PIECE_RADIUS, PIECE_RADIUS, PIECE_LONG, 10);
    piece.rotateX(LYING);
    const bark = new THREE.MeshStandardMaterial({ color: BARK, roughness: 0.85 }),
      face = new THREE.MeshStandardMaterial({ color: HEARTWOOD, roughness: 0.7 });
    this.pieceMaterials = [bark, face];
    this.stack = new THREE.InstancedMesh(piece, [bark, face, face], STACK_ROOM);
    // 색 자리는 처음 그리기 전에 만들어 둔다(나중에 생기면 이미 엮인 셰이더가 색을 읽지 못한다)
    for (let i = 0; i < STACK_ROOM; i += 1) this.stack.setColorAt(i, this.white);
    this.stack.count = 0;
    this.stack.castShadow = true;
    this.stack.receiveShadow = true;
    this.stack.frustumCulled = false;
    this.root.add(this.stack);
  }

  /** 판의 처음 모습으로: 그루터기에 첫 통나무, 왼쪽에 다음 둘. keepStack 이면 쌓인 장작은 그대로 */
  reset(round: Round, keepStack = false) {
    this.clearActors();
    this.onStump = this.build(round.log);
    this.onStump.root.position.set(0, STUMP_TOP, 0);
    this.waiting = round.queue.map((log, i) => {
      const actor = this.build(log);
      actor.root.position.set(WAITING[i][0], 0, WAITING[i][1]);
      return actor;
    });
    this.stuckSide = 0;
    if (keepStack) return;
    this.stacked = 0;
    this.golden.length = 0;
    this.stack.count = 0;
  }

  /** 다음 통나무가 그루터기로 뛰어오르기 시작한다. queue: 그 뒤에 기다리는 둘 */
  arrive(queue: readonly Log[]) {
    this.stuckSide = 0;
    const [next] = this.waiting;
    this.onStump = next ?? null;
    if (next) next.spinTo = next.spin <= Math.PI ? Math.PI : Math.PI * 3;
    this.waiting = this.waiting.slice(1);
    const last = queue[queue.length - 1],
      entering = this.build(last);
    entering.root.position.set(ENTRY_X, 0, WAITING[1][1]);
    this.waiting.push(entering);
  }

  /** 기다리는 통나무(at 번째)가 바뀌었다(금빛이 됐거나 쉬운 것으로) — 그 자리에서 다시 짓는다 */
  swap(at: number, log: Log) {
    const old = this.waiting[at];
    if (!old) return;
    const fresh = this.build(log);
    fresh.root.position.copy(old.root.position);
    fresh.landed = 0;
    old.root.removeFromParent();
    this.waiting[at] = fresh;
  }

  /** 기다리는 통나무(at 번째)의 자리(세계) */
  waitingSpot(at: number, out: THREE.Vector3): THREE.Vector3 {
    const actor = this.waiting[at];
    if (actor) out.copy(actor.root.position);
    out.y += LOG_HEIGHT * 0.6;
    return out;
  }

  /** 다람쥐가 앉은 통나무의 꼭대기(세계의 자리)를 out 에. 그런 통나무가 없으면 false */
  rider(out: THREE.Vector3): boolean {
    const actor = this.onStump?.hasRider ? this.onStump : this.waiting.find(isRidden);
    if (!actor) return false;
    out.copy(actor.root.position);
    out.y += LOG_HEIGHT * actor.root.scale.y;
    return true;
  }

  /** 그루터기의 통나무에서 다람쥐가 내렸다 */
  dropRider() {
    if (this.onStump) this.onStump.hasRider = false;
  }

  /** 아직 돌고 있는 젖은 통나무의 꼭대기(세계의 자리)를 out 에. 없으면 false */
  dripping(out: THREE.Vector3, round: Round): boolean {
    const isComing = round.phase === "arrive" || round.phase === "slip",
      coming = isComing && this.onStump?.log.kind === "wet" ? this.onStump : undefined,
      actor = coming ?? this.waiting.find(isWet);
    if (!actor) return false;
    out.copy(actor.root.position);
    out.y += LOG_HEIGHT;
    return true;
  }

  /** 굵은 통나무에 금이 갔다 */
  crack() {
    const actor = this.onStump;
    if (!actor) return;
    actor.halves[0].position.x = -0.03;
    actor.halves[1].position.x = 0.03;
    actor.landed = 0.03;
  }

  /** 도끼가 옹이에 박혔다(side 쪽) — 빠질 때까지 덜컹거린다. 0 이면 빠졌다 */
  stick(side: number) {
    this.stuckSide = side;
    this.wobble = 1;
  }

  /** 옹이가 떨어져 나갔다 */
  dropKnot() {
    const actor = this.onStump;
    actor?.stub?.removeFromParent();
    if (actor) actor.stub = null;
  }

  /** 쪼갠다: 두 반쪽이 갈라져 날아가 틀에 쌓인다 */
  split(side: Side, kind: Kind) {
    const actor = this.onStump;
    if (!actor) return;
    this.onStump = null;
    this.stuckSide = 0;
    const worth = worthOf(kind);
    actor.halves.forEach((half, i) => {
      const way = i === 0 ? -1 : 1;
      half.getWorldPosition(this.dummy.position);
      const from = this.dummy.position.clone();
      from.y += (LOG_HEIGHT * actor.size) / 2;
      this.root.attach(half);
      // 도끼가 들어온 반대쪽 반이 더 멀리 튄다
      const reach = way === side ? 0.7 : 1.15,
        aside = way * reach,
        up = 0.55 + i * 0.2,
        over = new THREE.Vector3(aside, up, 0.5);
      // 장작의 수는 두 반쪽이 나눠 갖는다(홀수면 뒤의 것이 하나 더)
      const odd = worth % 2,
        small = (worth - odd) / 2,
        share = i === 0 ? small : worth - small;
      this.flyers.push({
        part: half,
        from,
        over,
        to: new THREE.Vector3(),
        age: -i * 0.03,
        spin: way * (7 + i * 2),
        size: actor.size,
        worth: share,
        isGold: kind === "gold",
      });
    });
    actor.root.removeFromParent();
  }

  /** 다람쥐가 하나 가져갔다 — 맨 위의 장작이 없어진다. 그 자리(세계)를 out 에 */
  steal(out: THREE.Vector3): THREE.Vector3 {
    const top = this.stacked - 1,
      last = Math.max(0, top);
    this.pieceSpot(last, out);
    if (this.stacked > 0) {
      this.stacked -= 1;
      this.golden.pop();
      this.stack.count = Math.min(this.stacked, STACK_ROOM);
    }
    return out;
  }

  /** 다음 장작이 쌓일 자리(세계) */
  stackTop(out: THREE.Vector3): THREE.Vector3 {
    return this.pieceSpot(this.stacked, out);
  }

  /** 한 프레임 */
  update(dt: number, round: Round) {
    this.time += dt;
    this.popped += dt;
    this.wobble *= 1 - ease(5, dt);
    this.moveStump(dt, round);
    this.waiting.forEach((actor, i) => {
      const { position } = actor.root,
        rate = ease(11, dt);
      position.x += (WAITING[i][0] - position.x) * rate;
      position.z += (WAITING[i][1] - position.z) * rate;
      position.y = 0;
      this.settle(actor, dt);
      // 젖은 통나무는 기다리는 동안 내내 돈다 — 지금 보이는 옹이 쪽을 믿지 말라는 뜻
      if (actor.log.kind === "wet") actor.spin = (actor.spin + dt * WET_SPIN) % FULL_TURN;
      actor.root.rotation.y = actor.spin;
    });
    this.fly(dt);
    this.paintStack();
  }

  /** 치운다 */
  dispose() {
    this.clearActors();
    this.stack.geometry.dispose();
    for (const material of this.pieceMaterials) material.dispose();
    this.stack.dispose();
    this.root.removeFromParent();
  }

  /* ─── 내부 ─────────────────────────── */

  private clearActors() {
    this.onStump?.root.removeFromParent();
    for (const actor of this.waiting) actor.root.removeFromParent();
    for (const flyer of this.flyers) flyer.part.removeFromParent();
    this.onStump = null;
    this.waiting = [];
    this.flyers.length = 0;
  }

  // 통나무 하나를 짓는다: 반쪽 둘(옆면·자른 면·윗면)과, 옹이가 있으면 그쪽 반에 잘린 가지
  private build(log: Log): Actor {
    const { wood } = this;
    const size = log.kind === "thick" ? THICK_SCALE : 1;
    const root = new THREE.Group();
    const bark = wood.barks[log.kind],
      heart = wood.heartOf(log.kind);
    const makeHalf = (way: number) => {
      const half = new THREE.Group();
      const side = new THREE.Mesh(wood.halfSide, bark),
        cut = new THREE.Mesh(wood.cut, wood.flesh),
        lid = new THREE.Mesh(wood.halfCap, heart);
      cut.rotation.y = Math.PI / 2;
      lid.rotation.x = -Math.PI / 2;
      lid.position.y = LOG_HEIGHT / 2;
      for (const mesh of [side, cut, lid]) mesh.castShadow = true;
      half.add(side, cut, lid);
      half.rotation.y = way < 0 ? Math.PI : 0;
      half.position.y = LOG_HEIGHT / 2;
      return half;
    };
    const halves = [makeHalf(-1), makeHalf(1)] as const;
    root.add(halves[0], halves[1]);
    root.scale.set(size, 1, size);
    let stub: THREE.Group | null = null;
    if (log.knot !== 0) {
      // 왼쪽 반은 반 바퀴 돌려 놓았다 — 가지도 거울로 뒤집어야 잘린 면이 화면을 본다
      const facing = log.knot < 0 ? -1 : 1;
      stub = this.buildStub(facing);
      // 반쪽은 +x 쪽을 보고 지어져 있다(왼쪽 반은 돌려 놓았다)
      const out = LOG_RADIUS + 0.03,
        slim = 1 / size;
      const front = 0.1 * facing;
      stub.position.set(out, 0.04, front);
      stub.scale.set(slim, 1, slim);
      const own = log.knot < 0 ? halves[0] : halves[1];
      own.add(stub);
    }
    this.root.add(root);
    return {
      root,
      halves,
      stub,
      log,
      size,
      landed: 1,
      hasRider: log.kind === "squirrel",
      spin: 0,
      spinTo: 0,
    };
  }

  private buildStub(facing: number): THREE.Group {
    const { wood } = this;
    const stub = new THREE.Group();
    const limb = new THREE.Mesh(wood.stub, wood.knot),
      end = new THREE.Mesh(wood.stubCap, wood.heart);
    limb.castShadow = true;
    end.rotation.x = -Math.PI / 2;
    end.position.y = 0.121;
    stub.add(limb, end);
    // 바깥으로 뻗되 화면 쪽으로 틀어, 잘린 면(밝은 동그라미)이 보이게
    const yaw = -0.75 * facing;
    stub.rotation.set(0, yaw, -1.2, "YXZ");
    return stub;
  }

  // 그루터기의 통나무: 뛰어오르고, 젖은 것은 돌고, 도끼가 박히면 덜컹거린다
  private moveStump(dt: number, round: Round) {
    const actor = this.onStump;
    this.top.set(0, TOP_Y, 0);
    if (!actor) return;
    const { root } = actor;
    const { phase } = round;
    const passed = round.phaseSpan > 0 ? 1 - round.phaseLeft / round.phaseSpan : 1,
      t = THREE.MathUtils.clamp(passed, 0, 1);
    const isWet = actor.log.kind === "wet";
    let turn = 0;
    if (phase === "arrive") {
      const [fromX, fromZ] = WAITING[0];
      const glide = t * t * (3 - 2 * t),
        half = t * Math.PI,
        arc = Math.sin(half);
      const x = fromX * (1 - glide),
        y = STUMP_TOP * glide + arc * HOP,
        z = fromZ * (1 - glide);
      root.position.set(x, y, z);
      root.rotation.z = -arc * 0.22;
      actor.landed = 0;
      // 돌던 그대로 이어 돌아, 내려앉을 때 딱 반대쪽을 보인다(거기서 마지막 반 바퀴를 미끄러진다)
      if (isWet) turn = actor.spin + (actor.spinTo - actor.spin) * t;
    } else {
      root.position.set(0, STUMP_TOP, 0);
      root.rotation.z = 0;
      this.settle(actor, dt);
      const slid = t * t * (3 - 2 * t);
      if (phase === "slip") turn = actor.spinTo + Math.PI * slid;
    }
    root.rotation.y = turn;
    if (phase === "stuck") {
      const shakePhase = this.time * 34,
        shake = Math.sin(shakePhase) * (0.05 + this.wobble * 0.12);
      root.rotation.z = -this.stuckSide * 0.1 + shake;
      root.position.y = STUMP_TOP + Math.abs(shake) * 0.5;
    }
  }

  // 내려앉으며 눌렸다가 펴진다
  private settle(actor: Actor, dt: number) {
    actor.landed += dt;
    const passed = actor.landed / 0.22,
      t = Math.min(1, passed),
      swing = t * Math.PI * 2.2,
      squash = Math.sin(swing) * (1 - t) * 0.2;
    const wide = actor.size * (1 + squash),
      tall = 1 - squash;
    actor.root.scale.set(wide, tall, wide);
  }

  private fly(dt: number) {
    for (let i = this.flyers.length - 1; i >= 0; i -= 1) {
      const flyer = this.flyers[i];
      flyer.age += dt;
      const passed = flyer.age / FLIGHT,
        t = THREE.MathUtils.clamp(passed, 0, 1),
        rest = 1 - t;
      this.pieceSpot(this.stacked, flyer.to);
      const { from, over, to, part } = flyer;
      // 위로 튀었다가 틀 쪽으로 휘어 들어간다
      const a = rest * rest,
        b = 2 * rest * t,
        c = t * t;
      const x = from.x * a + (from.x + over.x) * b + to.x * c,
        y = from.y * a + (from.y + over.y) * b + to.y * c,
        z = from.z * a + (from.z + over.z) * b + to.z * c;
      part.position.set(x, y, z);
      part.rotation.x = flyer.age * flyer.spin;
      part.rotation.z = flyer.age * flyer.spin * 0.6;
      const size = 1 - 0.62 * t * t;
      const wide = size * flyer.size;
      part.scale.set(wide, size, wide);
      if (t < 1) continue;
      part.removeFromParent();
      this.flyers.splice(i, 1);
      for (let n = 0; n < flyer.worth; n += 1) this.golden.push(flyer.isGold);
      this.stacked += flyer.worth;
      this.stack.count = Math.min(this.stacked, STACK_ROOM);
      if (flyer.worth > 0) this.popped = 0;
    }
  }

  private pieceSpot(at: number, out: THREE.Vector3): THREE.Vector3 {
    const perLayer = RACK.perRow * RACK.deep;
    const inside = Math.min(at, LAST_SLOT),
      within = inside % perLayer,
      layer = (inside - within) / perLayer,
      column = within % RACK.perRow,
      row = (within - column) / RACK.perRow;
    // 층마다 반 칸씩 어긋나게 쌓는다. 뒷줄부터 채운다
    const nudge = layer % 2 === 0 ? -RACK.gap * 0.25 : RACK.gap * 0.25,
      x = RACK.x + (column - (RACK.perRow - 1) / 2) * RACK.gap + nudge,
      y = 0.04 + PIECE_RADIUS + layer * PIECE_RADIUS * 1.78,
      z = RACK.z + (row - (RACK.deep - 1) / 2) * RACK.long;
    return out.set(x, y, z);
  }

  private paintStack() {
    const { dummy, stack } = this;
    const shown = stack.count;
    const sincePop = this.popped / 0.25,
      t = Math.min(1, sincePop),
      swing = t * Math.PI,
      pop = Math.sin(swing) * 0.5;
    for (let i = 0; i < shown; i += 1) {
      this.pieceSpot(i, dummy.position);
      // 방금 쌓인 것들이 톡 튄다
      const isFresh = i >= shown - 3,
        size = isFresh ? 1 + pop : 1;
      dummy.scale.setScalar(size);
      const roll = i * 1.3;
      dummy.rotation.set(0, 0, roll);
      dummy.updateMatrix();
      stack.setMatrixAt(i, dummy.matrix);
      const tint = this.golden[i] ? this.gold : this.white;
      stack.setColorAt(i, tint);
    }
    stack.instanceMatrix.needsUpdate = true;
    if (stack.instanceColor) stack.instanceColor.needsUpdate = true;
  }
}

/* ─── 내부 ─────────────────────────── */

function isWet(actor: Actor): boolean {
  return actor.log.kind === "wet";
}

function isRidden(actor: Actor): boolean {
  return actor.hasRider;
}
