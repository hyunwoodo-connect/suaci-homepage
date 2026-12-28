import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import type { Board, Car } from "./board";
import { MINE } from "./board";
import { middleOf, ROOF } from "./grid";
import { BUS, CAR_COLORS, EYE, GLASS, MY_CAR, MY_STRIPE, PUPIL, WHEEL } from "./palette";
import { fit, tint } from "./props";
import type { Lump } from "./solid";
import { scrap, Solid, toyMaterial } from "./solid";

// 차들: 지붕 위로 개구리처럼 눈이 솟은 통통한 장난감 차(받은 모델 하나를 색만 바꿔 쓴다). 밀면 데굴데굴 굴러가 통 하고 서고,
// 막혔으면 부르르 떨고, 들이받힌 차는 폴짝 뛰며 번쩍인다. 새 판은 위에서 톡톡 떨어져 놓인다

/** 굴러가는 빠르기의 끝(칸/초)과 붙는 정도(칸/초²) */
const ROLL_SPEED = 15,
  ROLL_PICKUP = 90;
/** 새 판의 차가 떨어지기 시작하는 높이(m) · 떨어지는 빠르기(m/초²) · 한 대씩 늦는 시간(초) */
const DROP_FROM = 7,
  GRAVITY = 42,
  DROP_GAP = 0.07;
/** 폴짝 뛰는 세기(m/초) */
const HOP = 3.4;
/** 바퀴는 옆으로 눕힌 원기둥이다 */
const ON_ITS_SIDE = [0, 0, Math.PI / 2] as const;
/** 눈동자가 보는 쪽(카메라 쪽 위) */
const GAZE = new THREE.Vector3(0, 0.72, 0.69);

/** 장난감 차의 크기(m): 너비 · 높이 · 칸에서 남기는 틈. 버스는 조금 더 크다 */
const CAR_WIDE = 0.84,
  BUS_WIDE = 0.9,
  BUS_TALL = 0.92,
  GAP = 0.24;
/** 받은 모델의 앞을 -z 로 돌리는 각: 승용차 · 버스 */
const CAR_TURN = Math.PI / 2,
  BUS_TURN = Math.PI;

/** 받은 장난감 차 모델(못 받았으면 도형으로 조립한다) */
export interface CarModels {
  car: THREE.Object3D | null;
  bus: THREE.Object3D | null;
}

/** 차 한 대의 지금 */
interface Item {
  car: Car;
  group: THREE.Group;
  /** 눈(과 줄무늬) — 모델이 없으면 차 전부 */
  mesh: Lump;
  /** 색을 입힌 모델의 재질들 */
  paints: THREE.MeshStandardMaterial[];
  /** 지금 그려진 자리(칸, 소수)와 가려는 칸, 구르는 빠르기, 구르기 시작까지 남은 시간(초) */
  along: number;
  goal: number;
  speed: number;
  wait: number;
  /** 폴짝 뛴 높이와 그 빠르기 */
  hop: number;
  hopSpeed: number;
  /** 눌림 · 떨림 · 번쩍임(0..1) */
  squash: number;
  shake: number;
  flash: number;
  /** 떨어지는 중이면 그 높이·빠르기·시작까지 남은 시간 */
  drop: number;
  dropSpeed: number;
  dropWait: number;
  /** 크기(치울 때 0 으로) */
  size: number;
  wantSize: number;
}

/** 차가 멈춰 설 때 알릴 것 */
export interface CarEvents {
  /** 굴러가던 차가 섰다 */
  onStop(index: number): void;
  /** 떨어지던 차가 바닥에 닿았다 */
  onLand(index: number): void;
}

/** 차들 */
export class Cars {
  readonly root = new THREE.Group();
  private items: Item[] = [];
  private pressed: number | null = null;
  private nudged: number | null = null;
  private drive = 0;
  private time = 0;
  private models: CarModels = { car: null, bus: null };

  constructor(private readonly on: CarEvents) {}

  /** 받은 모델을 쓴다(다음에 세우는 판부터) */
  setModels(models: CarModels) {
    this.models = models;
  }

  /** 판의 차들을 새로 세운다. isDropping 이면 위에서 하나씩 떨어져 놓인다 */
  lay(board: Board, isDropping: boolean) {
    this.clear();
    this.drive = 0;
    this.pressed = null;
    this.nudged = null;
    const falls = isDropping && !REDUCED_MOTION;
    this.items = board.cars.map((car, index) => {
      // 가로 차는 번갈아 왼쪽·오른쪽을 본다
      const isFlipped = index % 2 === 0,
        side = isFlipped ? Math.PI / 2 : -Math.PI / 2,
        turn = car.axis === "x" ? side : 0,
        source = car.length > 2 ? this.models.bus : this.models.car,
        shell = source ? buildShell(source, car, index) : null,
        mesh = shell ? buildFace(car, index, turn) : buildCar(car, index, turn),
        color = colorOf(car, index),
        paints = shell ? tint(shell, color) : [],
        group = new THREE.Group();
      group.rotation.y = turn;
      group.add(mesh);
      if (shell) group.add(shell);
      this.root.add(group);
      // 내 차가 맨 나중에 떨어진다
      const order = index === MINE ? board.cars.length : index;
      return {
        car,
        group,
        mesh,
        paints,
        along: car.at,
        goal: car.at,
        speed: 0,
        wait: 0,
        hop: 0,
        hopSpeed: 0,
        squash: 0,
        shake: 0,
        flash: 0,
        drop: falls ? DROP_FROM : 0,
        dropSpeed: 0,
        dropWait: falls ? 0.12 + order * DROP_GAP : 0,
        size: 1,
        wantSize: 1,
      };
    });
    this.update(0);
  }

  /** 아직 떨어지는 차가 있나 */
  get isDropping(): boolean {
    return this.items.some((item) => item.drop > 0);
  }

  /** 차를 그 칸까지 굴린다(wait 초 뒤에 구르기 시작한다) */
  roll(index: number, to: number, wait = 0) {
    const item = this.items[index];
    if (!item) return;
    item.goal = to;
    item.wait = REDUCED_MOTION ? 0 : wait;
    if (REDUCED_MOTION) item.along = to;
  }

  /** 차를 그 자리(칸, 소수)에 바로 둔다 — 굴러오는 차는 판정의 시계를 따라 온다 */
  place(index: number, along: number) {
    const item = this.items[index];
    if (!item) return;
    item.along = along;
    item.goal = along;
    item.speed = 0;
  }

  /** 손가락이 얹힌 차(없으면 null) — 살짝 눌린다 */
  press(index: number | null) {
    this.pressed = index;
  }

  /** 먼저 밀 차(없으면 null) — 들썩인다 */
  nudge(index: number | null) {
    this.nudged = index;
  }

  /** 막혀서 못 간 차가 부르르 떤다 */
  shake(index: number) {
    const item = this.items[index];
    if (item) item.shake = 1;
  }

  /** 차가 폴짝 뛴다. isBright 면 번쩍이기도 한다(들이받힌 차) */
  hop(index: number, isBright: boolean, power = 1) {
    const item = this.items[index];
    if (!item || REDUCED_MOTION) return;
    item.hopSpeed = HOP * power;
    if (isBright) item.flash = 1;
  }

  /** 내 차가 출구 밖으로 달려 나간 거리(칸) */
  setDrive(cells: number) {
    this.drive = cells;
  }

  /** 막은 차들을 치운다(작아지며 사라진다) */
  clearOthers() {
    for (const [index, item] of this.items.entries()) if (index !== MINE) item.wantSize = 0;
  }

  /** 차 지붕 한가운데(세계의 자리) */
  roofOf(index: number, out: THREE.Vector3): THREE.Vector3 {
    const item = this.items[index];
    if (!item) return out.set(0, ROOF, 0);
    out.copy(item.group.position);
    out.y += ROOF * item.size;
    return out;
  }

  /** 한 프레임 */
  update(dt: number) {
    this.time += dt;
    for (const [index, item] of this.items.entries()) {
      this.fall(item, index, dt);
      this.advance(item, index, dt);
      this.settle(item, index, dt);
      this.show(item, index);
    }
  }

  /** 치운다 */
  dispose() {
    this.clear();
    this.root.removeFromParent();
  }

  /* ─── 내부 ─────────────────────────── */

  private clear() {
    for (const item of this.items) {
      scrap(item.mesh);
      for (const paint of item.paints) paint.dispose();
      item.group.removeFromParent();
    }
    this.items = [];
  }

  private fall(item: Item, index: number, dt: number) {
    if (item.drop <= 0) return;
    item.dropWait -= dt;
    if (item.dropWait > 0) return;
    item.dropSpeed += GRAVITY * dt;
    item.drop -= item.dropSpeed * dt;
    if (item.drop > 0) return;
    item.drop = 0;
    item.squash = 1;
    this.on.onLand(index);
  }

  private advance(item: Item, index: number, dt: number) {
    const gap = item.goal - item.along;
    if (gap === 0) return;
    item.wait -= dt;
    if (item.wait > 0) return;
    const faster = item.speed + ROLL_PICKUP * dt;
    item.speed = Math.min(ROLL_SPEED, faster);
    const step = item.speed * dt;
    if (Math.abs(gap) > step) {
      item.along += Math.sign(gap) * step;
      return;
    }
    item.along = item.goal;
    item.speed = 0;
    item.squash = 1;
    this.on.onStop(index);
  }

  private settle(item: Item, index: number, dt: number) {
    item.squash *= 1 - ease(9, dt);
    item.shake *= 1 - ease(6, dt);
    item.flash *= 1 - ease(5, dt);
    item.size += (item.wantSize - item.size) * ease(13, dt);
    // 먼저 밀 차는 바닥에 닿을 때마다 다시 뛴다
    if (index === this.nudged && item.hop === 0 && item.hopSpeed === 0) item.hopSpeed = HOP * 0.7;
    if (item.hop === 0 && item.hopSpeed === 0) return;
    item.hopSpeed -= 26 * dt;
    item.hop += item.hopSpeed * dt;
    if (item.hop > 0) return;
    item.hop = 0;
    item.hopSpeed = 0;
    item.squash = Math.max(item.squash, 0.5);
  }

  private show(item: Item, index: number) {
    const { group, car } = item,
      along = index === MINE ? item.along - this.drive : item.along,
      { x, z } = middleOf(car, along),
      isPressed = index === this.pressed,
      press = isPressed ? 0.07 : 0,
      tall = (1 - item.squash * 0.16 - press) * item.size,
      wide = (1 + item.squash * 0.1 + press * 0.5) * item.size,
      wobblePhase = this.time * 38,
      wobble = Math.sin(wobblePhase) * 0.13 * item.shake;
    const height = item.hop + item.drop;
    group.position.set(x, height, z);
    group.scale.set(wide, tall, wide);
    group.rotation.z = wobble;
    group.visible = item.size > 0.02;
    const glow = item.flash * 0.55;
    item.mesh.material.emissive.setScalar(glow);
    for (const paint of item.paints) paint.emissive.setScalar(glow);
  }
}

/* ─── 내부 ─────────────────────────── */

function colorOf(car: Car, index: number): string {
  if (index === MINE) return MY_CAR;
  return car.length > 2 ? BUS : CAR_COLORS[index % CAR_COLORS.length];
}

// 받은 모델을 칸에 맞춘 몸. 차의 앞이 -z 다
function buildShell(source: THREE.Object3D, car: Car, index: number): THREE.Group {
  const isBus = car.length > 2,
    long = car.length - GAP,
    // 내 차는 조금 더 통통하다 — 한눈에 찾는다
    plump = index === MINE ? 1.06 : 1,
    wide = isBus ? BUS_WIDE : CAR_WIDE * plump,
    tall = isBus ? BUS_TALL : ROOF * plump;
  const turn = isBus ? BUS_TURN : CAR_TURN;
  return fit(source, { wide, tall, long }, turn);
}

// 모델 위에 얹는 얼굴: 지붕 앞쪽에 솟은 두 눈(내 차는 지붕에 짙은 줄무늬도). 눈동자는 카메라 쪽을 본다
function buildFace(car: Car, index: number, turn: number): Lump {
  const solid = new Solid(),
    isBus = car.length > 2,
    roof = isBus ? BUS_TALL : ROOF,
    eyeY = roof + 0.04,
    eyeZ = isBus ? -car.length / 2 + 0.55 : -0.12,
    gaze = GAZE.clone().applyAxisAngle(THREE.Object3D.DEFAULT_UP, -turn);
  for (const x of [-0.19, 0.19]) {
    solid.ball(0.16, EYE, { at: [x, eyeY, eyeZ] });
    const pupilX = x + gaze.x * 0.105,
      pupilY = eyeY + gaze.y * 0.105,
      pupilZ = eyeZ + gaze.z * 0.105;
    solid.ball(0.08, PUPIL, { at: [pupilX, pupilY, pupilZ] });
  }
  if (index === MINE) {
    const stripeY = roof + 0.035;
    solid.box([0.16, 0.05, 0.5], MY_STRIPE, { at: [0, stripeY, 0.3] }, 0.02);
  }
  const material = toyMaterial(0.36);
  return solid.mesh(material);
}

// 모델을 못 받았을 때의 차 한 대(도형 조립). 차의 앞이 -z 다(세로 차는 출구를 본다). turn 은 무대에서 돌려 놓을 각 — 눈동자가 늘 카메라 쪽을 보게 거꾸로 돌려 둔다
function buildCar(car: Car, index: number, turn: number): Lump {
  const solid = new Solid(),
    isMine = index === MINE,
    isBus = car.length > 2,
    color = colorOf(car, index),
    long = car.length - 0.2,
    half = long / 2,
    cabinLong = isBus ? long - 0.5 : long * 0.52,
    cabinAt = isBus ? 0 : long * 0.07,
    roofLong = cabinLong - 0.06;
  solid.box([0.8, 0.36, long], color, { at: [0, 0.34, 0] }, 0.15);
  solid.box([0.66, 0.26, cabinLong], GLASS, { at: [0, 0.62, cabinAt] }, 0.1);
  solid.box([0.7, 0.09, roofLong], color, { at: [0, 0.76, cabinAt] }, 0.04);
  if (isMine) {
    const stripeLong = long + 0.01;
    solid.box([0.18, 0.37, stripeLong], MY_STRIPE, { at: [0, 0.345, 0] }, 0.08);
    solid.box([0.18, 0.1, roofLong], MY_STRIPE, { at: [0, 0.762, cabinAt] }, 0.04);
  }
  const axle = half - 0.3;
  for (const x of [-0.37, 0.37])
    for (const z of [-axle, axle])
      solid.tube(0.17, 0.17, 0.14, WHEEL, { at: [x, 0.17, z], turn: ON_ITS_SIDE });
  // 지붕 앞쪽에 솟은 두 눈. 눈동자는 카메라 쪽을 본다
  const gaze = GAZE.clone().applyAxisAngle(THREE.Object3D.DEFAULT_UP, -turn),
    eyeZ = cabinAt - cabinLong / 2 + 0.16;
  for (const x of [-0.2, 0.2]) {
    solid.ball(0.15, EYE, { at: [x, 0.86, eyeZ] });
    const pupilX = x + gaze.x * 0.1,
      pupilY = 0.86 + gaze.y * 0.1,
      pupilZ = eyeZ + gaze.z * 0.1;
    solid.ball(0.075, PUPIL, { at: [pupilX, pupilY, pupilZ] });
  }
  const material = toyMaterial(0.36);
  return solid.mesh(material);
}
