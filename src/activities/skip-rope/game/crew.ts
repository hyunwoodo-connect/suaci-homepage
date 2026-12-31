import * as THREE from "three";

import { toyCat } from "@/lib/game-kit/critters";
import { Solid } from "@/lib/game-kit/solid";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

// 같이 노는 동료들: 줄을 돌리는 곰과 토끼, 끼어드는 고양이와 부장 곰. 모두 도형을 붙여 만든 장난감이다

/** 팔의 길이(m) */
const ARM = 0.44;
/** 줄잡이의 팔은 더 길다 — 손과 줄이 얼굴에서 떨어지게 앞으로 쭉 뻗는다 */
const REACH = 0.58;
/** 줄잡이가 비스듬히 돌아선 각(rad) */
const TURNED = 0.22;
/** 손이 도는 원: 가운데의 높이, 반지름, 두 손의 옆자리(m) */
const GRIP = { y: 0.56, r: 0.11, main: 0.24, other: 0.02 } as const;
/** 줄잡이가 서는 자리(가운데에서, m) */
export const POST = 1.5;
/** 돗자리 앞에서 줄까지 뛰어드는 시간(초) */
const LEAP = 0.4;
/** 드나드는 뜀의 높이(m) — 머리가 줄에 닿지 않게 낮다 */
const LEAP_HIGH = 0.22;
/** 몸이 찌그러지고 늘어나는 끝 — 다리가 사라지게 눌리지 않는다 */
export const TALL = { least: 0.86, most: 1.2 } as const;
/** 부장 곰이 숙이는 허리의 각과 고개를 드는 각(rad), 엉덩이를 드는 높이(m) — 배 밑으로 두 발이 보인다 */
const BOW = { waist: 1.5, head: 0.75, hip: 0.11 } as const;
/** 숙일 때 돌아서는 각(rad) — 옆모습이 보여 다리와 등이 함께 읽힌다 */
const BOW_TURN = 0.75,
  /** 숙이며 물러나는 거리(m) — 내 쪽으로 숙인 머리가 나에게 닿지 않게 */
  BOW_BACK = 0.15;
/** 기다리는 자리와 처음 나타나는 자리(z) */
const WAIT_Z = { cat: -1.9, boss: -2.4 } as const,
  FAR_Z = -4;
/** 끼어든 동료가 따라 쉬기까지(초) — 고양이는 내가 뛰기 전에 먼저 가고, 부장 곰은 토끼가 지나간 다음에 눕는다 */
const LATE = { cat: 0.1, boss: 1.75 } as const;
/** 눕는 자리로 갈 때 먼저 누운 이를 앞으로 돌아가는 폭(m) */
const DETOUR = 0.42;
const DOWN = new THREE.Vector3(0, -1, 0);

/** 줄 돌리는 사람의 지금 */
export interface TurnerFrame {
  time: number;
  /** 바깥으로 물러선 거리(m) */
  room: number;
  /** 줄 두 가닥의 바퀴, 머리 높이로 든 정도, 둘째 줄을 쥔 정도 */
  turns: readonly [number, number];
  raise: number;
  second: number;
  /** 팔을 크게 젓는 정도(느린 줄일수록 크다, 0~1) */
  big: number;
  /** 멈칫하는 중(0~1) · 줄이 떨어진 정도 */
  held: number;
  slack: number;
  rested: number;
}

/** 줄을 돌리는 동료. 가운데를 보고 선다 */
export class Turner {
  readonly root = new THREE.Group();
  /** 줄 두 가닥의 끝을 쥔 자리(세계) */
  readonly paws = [new THREE.Vector3(), new THREE.Vector3()] as const;
  private readonly trunk = new THREE.Group();
  readonly head: THREE.Object3D;
  private readonly arms: THREE.Object3D[] = [];
  private readonly way = new THREE.Vector3();
  private readonly idle = new THREE.Vector3();
  private readonly shoulder: number;
  private readonly home: THREE.Vector3;
  private readonly from = new THREE.Vector3();
  private readonly rest: THREE.Vector3;
  private readonly look: number;
  private readonly thick: number;
  private readonly wide: number;

  /** side: +1 = 화면 앞쪽. rest: 끝에 눕는 자리, wait: 깬 뒤 눕기까지(초) — 서로 길이 엇갈리지 않게 */
  constructor(
    material: THREE.Material,
    who: "bear" | "rabbit",
    readonly side: 1 | -1,
    rest: THREE.Vector3,
    private readonly wait: number,
  ) {
    const kind = who === "bear" ? bearBody(material) : rabbitBody(material);
    this.shoulder = kind.shoulder;
    this.thick = kind.thick;
    this.wide = kind.wide;
    this.head = kind.head;
    this.trunk.add(kind.body, kind.head);
    for (const z of [1, -1]) {
      const arm = armOf(material, kind.fur, kind.sleeve, REACH);
      // 늘 도는 줄은 얼굴을 가리지 않는 쪽 팔로 쥔다(곰은 먼 쪽, 토끼는 가까운 쪽)
      const across = z * kind.wide;
      arm.position.set(across, kind.shoulder, 0.02);
      this.arms.push(arm);
      this.trunk.add(arm);
    }
    this.root.add(this.trunk);
    const post = side * POST;
    this.home = new THREE.Vector3(post, 0, 0);
    this.rest = rest;
    this.look = (-side * Math.PI) / 2 + TURNED;
    this.reset();
  }

  reset() {
    this.root.position.copy(this.home);
    this.root.rotation.set(0, this.look, 0);
    this.root.scale.setScalar(1);
    this.trunk.rotation.set(0, 0, 0);
  }

  update(frame: TurnerFrame) {
    const { time, rested, big, raise, held, slack } = frame;
    if (rested > this.wait) {
      const since = rested - this.wait;
      this.lie(since, time);
      return;
    }
    const angle = frame.turns[0] * Math.PI * 2,
      // 줄이 내려올 때 몸을 숙이고 올라갈 때 편다. 크게 저을수록 온몸이 간다
      beat = Math.cos(angle),
      effort = (1 - slack) * (0.35 + big * 0.65),
      shiverPhase = time * 34,
      shiver = REDUCED_MOTION ? 0 : Math.sin(shiverPhase) * held * 0.02,
      dip = REDUCED_MOTION ? 0 : Math.max(0, beat) * 0.1 * effort,
      tall = 1 - dip + raise * 0.07 + held * 0.05,
      wide = 1 / Math.sqrt(tall);
    this.trunk.scale.set(wide, tall, wide);
    this.trunk.rotation.x = beat * 0.07 * effort - raise * 0.06 - held * 0.08;
    this.trunk.rotation.z = Math.sin(angle) * 0.1 * effort * -this.side + shiver;
    this.head.rotation.x = -raise * 0.18 + dip * 0.6 + slack * 0.25;
    this.head.rotation.z = Math.sin(angle) * 0.08 * effort;
    const out = this.home.x + this.side * frame.room;
    this.root.position.set(out, 0, 0);
    this.from.copy(this.root.position);
    this.trunk.updateWorldMatrix(true, true);
    for (const i of [0, 1] as const) {
      const turn = frame.turns[i] * Math.PI * 2,
        size = GRIP.r * (0.75 + big * 0.5) * (1 - slack),
        hold = i === 0 ? 1 : frame.second,
        lane = i === 0 ? GRIP.main : GRIP.other,
        y = GRIP.y + raise * 0.06 - slack * 0.2 - Math.cos(turn) * size,
        z = this.side * lane - Math.sin(turn) * size,
        shoulderZ = this.side * this.wide * (i === 0 ? 1 : -1),
        down = y - this.shoulder,
        across = z - shoulderZ,
        left = REACH * REACH - down * down - across * across,
        reach = Math.max(0.04, left),
        ahead = -this.side * Math.sqrt(reach);
      this.way.set(ahead, down, across);
      // 줄이 없는 팔은 몸 옆에 늘어뜨린다 — 배 앞에 두면 몸에 묻힌다
      const outward = shoulderZ > 0 ? 0.12 : -0.12;
      this.idle.set(0, -REACH, outward);
      const loose = 1 - hold;
      this.way.lerp(this.idle, loose);
      // 늘어뜨린 팔은 접힌 만큼 짧다 — 손이 바닥에 끌리지 않게
      this.arms[i].scale.y = 1 - loose * 0.26;
      this.aim(i);
    }
  }

  /* ─── 내부 ─────────────────────────── */

  // 팔을 세계의 way 쪽으로 돌린다 — 길이는 그대로라 늘어나지 않는다
  private aim(i: 0 | 1) {
    const arm = this.arms[i];
    this.way.normalize();
    const back = this.look;
    this.way.applyAxisAngle(UP, -back);
    arm.quaternion.setFromUnitVectors(DOWN, this.way);
    arm.updateWorldMatrix(true, false);
    this.paws[i].set(0, -REACH, 0);
    arm.localToWorld(this.paws[i]);
  }

  // 돗자리로 폴짝 뛰어 벌렁 눕는다
  private lie(since: number, time: number) {
    const { root, trunk, head } = this,
      fell = layDown(root, { from: this.from, to: this.rest, look: this.look }, since, this.thick),
      // 토끼는 앞으로, 곰은 옆으로 돌아간다
      bow = this.side > 0 ? DETOUR : 0,
      swing = this.side > 0 ? 0 : -DETOUR * 1.4,
      breathPhase = time * 2.3 + this.side,
      breath = Math.sin(breathPhase) * 0.03 * fell;
    const share = since / LIE.hop,
      hopped = Math.min(1, share) * Math.PI;
    root.position.z += Math.sin(hopped) * bow;
    root.position.x += Math.sin(hopped) * swing;
    trunk.rotation.set(0, 0, 0);
    const broad = 1 + breath,
      deep = 1 + breath * 1.6;
    trunk.scale.set(broad, 1, deep);
    const loll = breath * 2;
    head.rotation.set(0, 0, loll);
    for (const [i, arm] of this.arms.entries()) {
      const out = i === 0 ? 1 : -1,
        wide = out * 0.12,
        low = -1;
      arm.scale.y = 0.8;
      this.way.set(wide, low, 0.1).normalize();
      arm.quaternion.setFromUnitVectors(DOWN, this.way);
    }
  }
}

/** 끼어드는 동료의 지금 */
export interface GuestFrame {
  dt: number;
  time: number;
  /** 줄 안에서 뛴 높이(m) · 엎드린 정도 */
  y: number;
  flat: number;
  /** 줄 안에 설 자리(x) · 기다릴 자리(x) */
  x: number;
  waitX: number;
  /** 줄이 앞쪽에 있어 뒤에서 들어갈 수 있다 · 나갈 수 있다 */
  canEnter: boolean;
  canLeave: boolean;
  rested: number;
}

/** 줄 안으로 뛰어드는 동료: 난간 쪽에서 와서 기다리다가, 줄이 앞으로 넘어간 틈에 뛰어든다 */
export class Friend {
  readonly root = new THREE.Group();
  /** 있는 곳: 없음 → 오는 중 → 기다림 ↔ 줄 안 */
  private place: "none" | "coming" | "waiting" | "in" = "none";
  private isCalled = false;
  /** 줄 안에서 나가는 길이다 */
  private isLeaving = false;
  /** 자리를 옮기는 중이면 0~1 */
  private leap = 1;
  private squash = 0;
  private speed = 0;
  private wasUp = false;
  private high = 0;
  private pressed = 0;
  /** 머리(부장 곰) 또는 온몸(고양이) */
  readonly head: THREE.Object3D;
  /** 허리 위(부장 곰) — 숙일 때 앞으로 접힌다 */
  private readonly trunk: THREE.Object3D | null = null;
  private readonly waist: number = 0;
  private readonly arms: THREE.Object3D[] = [];
  private readonly look: number;
  private readonly from = new THREE.Vector3();

  /** rest: 끝에 쉬는 자리 */
  constructor(
    material: THREE.Material,
    readonly who: "cat" | "boss",
    private readonly rest: THREE.Vector3,
  ) {
    if (who === "cat") {
      const cat = toyCat(material, "#f0a35e");
      cat.scale.setScalar(1.45);
      cat.rotation.y = 0.45;
      this.root.add(cat);
      this.head = cat;
    } else {
      const { body, head, fur, sleeve, shoulder, wide, legs, waist } = bossBody(material);
      const trunk = new THREE.Group();
      // 허리를 축으로 접히게 윗몸을 허리만큼 내려 담는다
      for (const each of [body, head]) {
        each.position.y -= waist;
        trunk.add(each);
      }
      trunk.position.y = waist;
      this.waist = waist;
      this.trunk = trunk;
      this.head = head;
      this.root.add(legs, trunk);
      for (const side of [1, -1]) {
        const arm = armOf(material, fur, sleeve),
          armX = side * wide,
          armY = shoulder - waist;
        arm.position.set(armX, armY, 0);
        this.arms.push(arm);
        trunk.add(arm);
      }
    }
    this.look = who === "cat" ? 0 : 0.5;
    this.reset();
  }

  reset() {
    this.place = "none";
    this.isCalled = false;
    this.isLeaving = false;
    this.bend(0);
    this.leap = 1;
    this.squash = 0;
    this.speed = 0;
    this.wasUp = false;
    this.high = 0;
    this.pressed = 0;
    this.root.visible = false;
  }

  /** 줄 안에 내려섰다 */
  get isIn(): boolean {
    return this.place === "in" && this.leap >= 1;
  }

  /** 자리를 다 옮기고 기다린다 */
  get isWaiting(): boolean {
    return this.place === "waiting" && this.leap >= 1;
  }

  /** 줄 안에 있거나, 나가는 길이라 아직 자리를 잡지 못했다 */
  get isBusy(): boolean {
    return this.place === "in" || (this.isLeaving && this.leap < 1);
  }

  /** 줄 안에 있거나 드나드는 중이다 — 다 나갈 때까지 자리를 비워 둔다 */
  get isTaking(): boolean {
    if (this.place === "in") return this.leap > 0.3;
    return this.isLeaving && this.leap < 0.8;
  }

  /** 부른다 */
  call() {
    this.isCalled = true;
    if (this.place !== "none") return;
    this.place = "coming";
    this.leap = 0;
  }

  /** 다음 동료에게 자리를 내준다 */
  leave() {
    this.isCalled = false;
  }

  update(frame: GuestFrame) {
    const { dt, y, flat, x, rested, time } = frame,
      { root } = this;
    root.visible = this.place !== "none";
    if (!root.visible) return;
    const late = LATE[this.who];
    if (rested > late) {
      const since = rested - late;
      this.settle(since, time);
      return;
    }
    const aside = this.trunk ? this.pressed * BOW_TURN : 0,
      facing = this.look + aside;
    root.rotation.set(0, facing, 0);
    const moved = this.leap + dt / LEAP;
    this.leap = Math.min(1, moved);
    if (this.leap >= 1 && rested < 0) this.decide(frame);
    const waitZ = WAIT_Z[this.who],
      isInside = this.place === "in",
      fromZ = this.place === "coming" ? FAR_Z : isInside ? waitZ : 0,
      toZ = isInside ? 0 : waitZ,
      cheerPhase = time * 8,
      wave = Math.sin(cheerPhase),
      isStill = REDUCED_MOTION || this.leap < 1 || (isInside && rested < 0),
      cheer = isStill ? 0 : Math.abs(wave) * 0.1,
      eased = -34 * dt,
      quick = 1 - Math.exp(eased);
    this.high += ((this.isIn ? y : 0) - this.high) * quick;
    this.pressed += ((this.isIn ? flat : 0) - this.pressed) * quick;
    const hopping = this.high,
      isUp = hopping > 0.02 || this.leap < 1;
    if (this.wasUp && !isUp) this.speed = -5;
    this.wasUp = isUp;
    const pull = -this.squash * 230 - this.speed * 14;
    this.speed += pull * dt;
    this.squash += this.speed * dt;
    const arc = this.leap * Math.PI,
      lift = Math.sin(arc) * LEAP_HIGH,
      // 들어올 때는 옆부터, 나갈 때는 뒤부터 간다 — 줄 잡는 곰의 손과 줄을 가로지르지 않게
      deepest = isInside ? THREE.MathUtils.smoothstep(this.leap, 0.2, 1) : this.leap / 0.75,
      deep = this.isLeaving || isInside ? Math.min(1, deepest) : this.leap,
      spot = THREE.MathUtils.lerp(fromZ, toZ, deep),
      // 기다릴 때는 돗자리 밖에 선다 — 끝에 누우러 가는 길을 막지 않는다
      out = isInside ? x : frame.waitX;
    const turnFrom = isInside ? 0 : 0.5,
      turnTo = isInside ? 0.55 : 1,
      sideways = THREE.MathUtils.smoothstep(this.leap, turnFrom, turnTo),
      wasX = isInside ? frame.waitX : x,
      isMoving = isInside || this.isLeaving,
      nextX = isMoving ? THREE.MathUtils.lerp(wasX, out, sideways) : out,
      height = hopping + lift + cheer;
    const backed = this.trunk ? this.pressed * BOW_BACK : 0,
      stoodX = nextX - backed;
    root.position.set(stoodX, height, spot);
    // 엎드리기: 부장 곰은 다리를 둔 채 허리를 접고, 키가 작은 고양이는 살짝 움츠리기만 한다
    this.bend(this.pressed);
    const crouched = this.who === "cat" ? this.pressed * 0.14 : 0,
      tall = 1 + this.squash - crouched,
      safe = THREE.MathUtils.clamp(tall, TALL.least, TALL.most),
      across = 1 / Math.sqrt(safe);
    root.scale.set(across, safe, across);
    this.from.copy(root.position);
    this.from.y = 0;
  }

  /* ─── 내부 ─────────────────────────── */

  // 허리를 앞으로 접고 고개를 든다. 두 팔은 몸 옆에 붙여 다리를 가리지 않는다
  private bend(much: number, spread = 0.26) {
    if (!this.trunk) return;
    this.trunk.rotation.x = much * BOW.waist;
    this.trunk.position.y = this.waist + much * BOW.hip;
    this.head.rotation.x = -much * BOW.head;
    for (const [i, arm] of this.arms.entries()) {
      const out = i === 0 ? spread : -spread;
      const swung = much * 0.12;
      arm.rotation.set(swung, 0, out);
    }
  }

  // 자리를 옮길 때인가: 줄을 지나는 길은 줄이 앞쪽에 있을 때만 간다
  private decide(frame: GuestFrame) {
    if (this.place === "coming") {
      this.place = "waiting";
      return;
    }
    const isInside = this.place === "in";
    const isOpen = isInside ? frame.canLeave : frame.canEnter;
    if (isInside === this.isCalled || !isOpen) return;
    this.isLeaving = isInside;
    this.place = isInside ? "waiting" : "in";
    this.leap = 0;
  }

  // 부장 곰은 돗자리 옆에 따라 눕고, 고양이는 돗자리 끝에 웅크린다
  private settle(since: number, time: number) {
    const { root, rest, from } = this,
      breathPhase = time * 2.1,
      breath = Math.sin(breathPhase) * 0.02;
    this.bend(0, 0.12);
    if (this.who === "boss") {
      layDown(root, { from, to: rest, look: this.look }, since, 0.28);
      const deep = 1 + breath;
      root.scale.set(1, 1, deep);
      return;
    }
    const hopped = since / 0.6,
      along = THREE.MathUtils.clamp(hopped, 0, 1),
      arc = along * Math.PI,
      curled = THREE.MathUtils.smoothstep(since, 0.6, 1);
    root.position.lerpVectors(from, rest, along);
    root.position.y += Math.sin(arc) * 0.5;
    const tall = 1 - curled * 0.34 + breath;
    const round = 1 + curled * 0.08;
    root.scale.set(round, tall, round);
  }
}

/* ─── 내부 ─────────────────────────── */

/** 눕는 차례: 폴짝(초) · 뒤로 넘어가기(초) · 통 튀기(초) */
const LIE = { hop: 0.6, fall: 0.5, settle: 0.4 } as const;

// 자리로 폴짝 뛰어 옆으로 돌고 뒤로 넘어가 통 튄다. 누운 정도를 돌려준다
function layDown(
  root: THREE.Object3D,
  way: { from: THREE.Vector3; to: THREE.Vector3; look: number },
  since: number,
  thick: number,
): number {
  const hopped = since / LIE.hop,
    along = THREE.MathUtils.clamp(hopped, 0, 1),
    falling = (since - LIE.hop) / LIE.fall,
    fell = THREE.MathUtils.clamp(falling, 0, 1) ** 2,
    settling = (since - LIE.hop - LIE.fall) / LIE.settle,
    after = THREE.MathUtils.clamp(settling, 0, 1),
    swing = after * Math.PI,
    rebound = REDUCED_MOTION ? 0 : Math.sin(swing) * (1 - after) * 0.14,
    laid = fell - rebound,
    arc = along * Math.PI;
  root.position.lerpVectors(way.from, way.to, along);
  root.position.y += Math.sin(arc) * 0.45 + laid * thick;
  root.rotation.set(0, 0, 0);
  const aside = -Math.PI / 2,
    turned = THREE.MathUtils.lerp(way.look, aside, along);
  root.rotateY(turned);
  const back = (-laid * Math.PI) / 2;
  root.rotateX(back);
  return fell;
}

const UP = new THREE.Vector3(0, 1, 0);
const EYE = "#2f2a35";

interface Body {
  body: THREE.Object3D;
  head: THREE.Object3D;
  fur: string;
  sleeve: string;
  shoulder: number;
  wide: number;
  /** 누웠을 때 등이 땅에 닿는 높이 */
  thick: number;
}

/** 허리에서 접히는 몸: 다리와 허리의 높이가 따로 있다 */
interface Jointed extends Body {
  legs: THREE.Object3D;
  waist: number;
}

// 팔: 어깨에서 -y 로 뻗은 통통한 팔과 손
function armOf(material: THREE.Material, fur: string, sleeve: string, long = ARM): THREE.Object3D {
  const upperLong = long * 0.42,
    lowerLong = long * 0.5,
    upper = new THREE.CapsuleGeometry(0.085, upperLong, 5, 12),
    lower = new THREE.CapsuleGeometry(0.07, lowerLong, 5, 12),
    high = -long * 0.24,
    low = -long * 0.66;
  return new Solid()
    .add(upper, sleeve, { at: [0, high, 0] })
    .add(lower, fur, { at: [0, low, 0] })
    .ball(0.095, fur, { at: [0, -long, 0] })
    .mesh(material);
}

function bearBody(material: THREE.Material): Body {
  const fur = "#c98a55",
    shirt = "#ffffff",
    tone = { fur, shirt, vest: null, tie: "#ff6f61", light: "#f6dcb8" },
    shape = bearShape(material, tone, 1),
    body = new THREE.Group();
  body.add(shape.legs, shape.body);
  return {
    ...shape,
    body,
    fur,
    sleeve: shirt,
  };
}

function bossBody(material: THREE.Material): Jointed {
  const fur = "#7d5a4a",
    shirt = "#dfe9ff";
  return {
    ...bearShape(material, { fur, shirt, vest: "#3f5ea8", tie: "#ffd23f", light: "#e9c9a6" }, 0.86),
    fur,
    sleeve: shirt,
  };
}

function bearShape(
  material: THREE.Material,
  tone: { fur: string; shirt: string; vest: string | null; tie: string; light: string },
  size: number,
): Omit<Jointed, "fur" | "sleeve"> {
  const { fur, shirt, vest, tie, light } = tone,
    quarter = Math.PI / 2;
  const legs = new Solid()
    .ball(0.32, "#4a5a86", { at: [0, 0.36, 0], size: [1.02, 0.72, 0.9] })
    .ball(0.13, "#4a5a86", { at: [0.15, 0.17, 0], size: [1, 1.25, 1] })
    .ball(0.13, "#4a5a86", { at: [-0.15, 0.17, 0], size: [1, 1.25, 1] })
    .ball(0.12, fur, { at: [0.15, 0.07, 0.05], size: [1, 0.6, 1.35] })
    .ball(0.12, fur, { at: [-0.15, 0.07, 0.05], size: [1, 0.6, 1.35] })
    .ball(0.08, fur, { at: [0, 0.42, -0.3] });
  const torso = new Solid()
    .ball(0.33, shirt, { at: [0, 0.56, 0], size: [1, 1.1, 0.88] })
    .box([0.1, 0.09, 0.05], tie, { at: [0, 0.79, 0.235], turn: [-0.5, 0, 0] }, 0.02)
    .box([0.11, 0.3, 0.04], tie, { at: [0, 0.61, 0.292], turn: [-0.02, 0, 0] }, 0.02);
  if (vest)
    for (const x of [0.075, -0.075])
      torso.ball(0.3, vest, {
        at: [x, 0.57, -0.012],
        size: [0.98, 1.08, 0.95],
      });
  const head = new Solid()
    .ball(0.32, fur, { at: [0, 0.2, 0], size: [1.08, 0.94, 0.95] })
    .ball(0.105, fur, { at: [0.25, 0.44, 0], size: [1, 1, 0.7] })
    .ball(0.105, fur, { at: [-0.25, 0.44, 0], size: [1, 1, 0.7] })
    .ball(0.066, light, { at: [0.25, 0.44, 0.045], size: [1, 1, 0.6] })
    .ball(0.066, light, { at: [-0.25, 0.44, 0.045], size: [1, 1, 0.6] })
    .ball(0.14, light, { at: [0, 0.12, 0.245], size: [1.15, 0.85, 0.75] })
    .ball(0.045, EYE, { at: [0, 0.17, 0.345], size: [1.25, 0.85, 0.8] })
    .ball(0.034, EYE, { at: [0.135, 0.25, 0.268] })
    .ball(0.034, EYE, { at: [-0.135, 0.25, 0.268] })
    .ball(0.045, "#ff9f8f", { at: [0.23, 0.14, 0.21], size: [1, 0.7, 0.5] })
    .ball(0.045, "#ff9f8f", { at: [-0.23, 0.14, 0.21], size: [1, 0.7, 0.5] });
  if (vest) {
    // 부장님의 동그란 안경
    const z = 0.315;
    head
      .ring(0.075, 0.011, "#ffd23f", { at: [0.135, 0.25, z] })
      .ring(0.075, 0.011, "#ffd23f", { at: [-0.135, 0.25, z] })
      .tube(0.01, 0.01, 0.12, "#ffd23f", { at: [0, 0.26, z], turn: [0, 0, quarter] });
  }
  const top = head.mesh(material),
    body = torso.mesh(material),
    lower = legs.mesh(material);
  body.scale.setScalar(size);
  lower.scale.setScalar(size);
  top.scale.setScalar(size);
  top.position.y = 0.86 * size;
  return {
    body,
    legs: lower,
    waist: 0.38 * size,
    head: top,
    shoulder: 0.74 * size,
    wide: 0.3 * size,
    thick: 0.3 * size,
  };
}

function rabbitBody(material: THREE.Material): Body {
  const fur = "#fff3ee",
    shirt = "#8fd6c4",
    pink = "#ffb3c4";
  const body = new Solid()
    .ball(0.27, shirt, { at: [0, 0.54, 0], size: [1, 1.16, 0.88] })
    .ball(0.27, "#ffd98a", { at: [0, 0.35, 0], size: [1.06, 0.74, 0.96] })
    .ball(0.09, fur, { at: [0.12, 0.15, 0], size: [1, 1.5, 1] })
    .ball(0.09, fur, { at: [-0.12, 0.15, 0], size: [1, 1.5, 1] })
    .ball(0.1, fur, { at: [0.12, 0.06, 0.06], size: [0.95, 0.6, 1.6] })
    .ball(0.1, fur, { at: [-0.12, 0.06, 0.06], size: [0.95, 0.6, 1.6] })
    .ball(0.09, "#ffffff", { at: [0, 0.38, -0.27] })
    // 사원증
    .box([0.02, 0.26, 0.02], "#ff6f91", { at: [0.055, 0.7, 0.225], turn: [-0.2, 0, -0.32] }, 0.008)
    .box([0.02, 0.26, 0.02], "#ff6f91", { at: [-0.055, 0.7, 0.225], turn: [-0.2, 0, 0.32] }, 0.008)
    .box([0.12, 0.15, 0.03], "#ffffff", { at: [0, 0.52, 0.25] }, 0.012)
    .box([0.06, 0.06, 0.032], "#ff6f91", { at: [0, 0.54, 0.253] }, 0.01)
    .mesh(material);
  const head = new Solid()
    .ball(0.27, fur, { at: [0, 0.18, 0], size: [1.06, 0.95, 0.95] })
    .ball(0.075, fur, { at: [0.11, 0.56, -0.02], size: [0.95, 3, 0.7], turn: [0, 0, -0.14] })
    .ball(0.075, fur, { at: [-0.11, 0.56, -0.02], size: [0.95, 3, 0.7], turn: [0, 0, 0.14] })
    .ball(0.048, pink, { at: [0.11, 0.56, 0.018], size: [0.9, 3.4, 0.6], turn: [0, 0, -0.14] })
    .ball(0.048, pink, { at: [-0.11, 0.56, 0.018], size: [0.9, 3.4, 0.6], turn: [0, 0, 0.14] })
    .ball(0.07, "#ffffff", { at: [0.045, 0.1, 0.22], size: [1, 0.85, 0.8] })
    .ball(0.07, "#ffffff", { at: [-0.045, 0.1, 0.22], size: [1, 0.85, 0.8] })
    .ball(0.028, "#ff7f98", { at: [0, 0.145, 0.27], size: [1.3, 0.9, 0.8] })
    .ball(0.032, EYE, { at: [0.12, 0.215, 0.222] })
    .ball(0.032, EYE, { at: [-0.12, 0.215, 0.222] })
    .ball(0.042, pink, { at: [0.19, 0.12, 0.175], size: [1, 0.7, 0.5] })
    .ball(0.042, pink, { at: [-0.19, 0.12, 0.175], size: [1, 0.7, 0.5] })
    .mesh(material);
  head.position.y = 0.8;
  return { body, head, fur, sleeve: shirt, shoulder: 0.7, wide: 0.24, thick: 0.25 };
}
