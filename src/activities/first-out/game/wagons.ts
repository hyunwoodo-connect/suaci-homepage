import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";
import type { Lump } from "@/lib/game-kit/solid";
import { toyMaterial } from "@/lib/game-kit/solid";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import { BUS, CAR_COLORS, EYE, GLASS, MY_CAR, MY_STRIPE, PUPIL, WHEEL } from "./palette";
import { fit, tint } from "./props";
import type { Kind } from "./rules";
import { MAKES } from "./rules";
import { scrap, Solid } from "./solid";

// 차 한 대: 지붕 위로 개구리처럼 눈이 솟은 통통한 장난감 차(받은 모델 하나를 색만 바꿔 쓴다).
// 앞이 -z(출구 쪽)다. 밀리면 눌렸다 펴지고, 쿵 하면 폴짝 뛰며 번쩍이고, 주차하면 머리를 돌려 옆 칸으로 굴러 들어간다

/** 차의 너비와 높이(m). 길이는 rules 의 MAKES */
const SHAPES: Readonly<Record<Kind, { wide: number; tall: number }>> = {
  mini: { wide: 1.3, tall: 1.12 },
  sedan: { wide: 1.46, tall: 1.2 },
  bus: { wide: 1.6, tall: 1.75 },
};
/** 받은 모델의 앞을 -z 로 돌리는 각: 승용차 · 버스 */
const CAR_TURN = Math.PI / 2,
  BUS_TURN = Math.PI;
/** 눈동자가 보는 쪽(옆에 선 카메라 쪽 위) */
const GAZE = new THREE.Vector3(0.75, 0.5, 0.42).normalize();
/** 바퀴는 옆으로 눕힌 원기둥이다 */
const ON_ITS_SIDE = [0, 0, Math.PI / 2] as const;
/** 폴짝 뛰는 세기(m/초) · 떨어지는 빠르기(m/초²) · 새 판의 차가 떨어지기 시작하는 높이(m) */
const HOP = 4.2,
  GRAVITY = 42,
  DROP_FROM = 8;
/** 옆 칸으로 굴러 들어가는 시간(초) · 그 가운데 머리를 돌리는 데 쓰는 몫 */
const SCOOT_SECONDS = 0.6,
  SCOOT_TURN = 0.45;

/** 꽁무니의 생김새를 재는 높이의 간격(m) · 재는 줄(차 너비의 이만큼 옆) · 겉이 없는 높이에서 치는 깊이(m) */
const SCAN_STEP = 0.1,
  SCAN_SIDE = 0.22,
  SCAN_MISS = 0.8;
const RAY = new THREE.Raycaster(),
  RAY_FROM = new THREE.Vector3(),
  RAY_TO = new THREE.Vector3(0, 0, -1);

/** 받은 장난감 차 모델(못 받았으면 도형으로 조립한다) */
export interface CarModels {
  car: THREE.Object3D | null;
  bus: THREE.Object3D | null;
}

/** 차 한 대 */
export class Wagon {
  readonly root = new THREE.Group();
  readonly tall: number;
  readonly wide: number;
  readonly long: number;
  private readonly body = new THREE.Group();
  private readonly face: Lump;
  /** 높이마다(SCAN_STEP 간격) 꽁무니의 겉이 끝보다 들어간 깊이(m) */
  private readonly insets: number[] = [];
  private readonly paints: THREE.MeshStandardMaterial[] = [];
  private hop = 0;
  private hopSpeed = 0;
  private squash = 0;
  private shake = 0;
  private flash = 0;
  private drop = 0;
  private dropSpeed = 0;
  private dropWait = 0;
  private time = 0;
  private isHidden = false;
  /** 옆 칸으로 비켜 들어가는 중이면 그 진행(0..1)과 떠난 자리·갈 자리(x) */
  private scoot: { t: number; from: number; to: number; fromZ: number; toZ: number } | null = null;

  constructor(
    readonly kind: Kind,
    models: CarModels,
    color: string,
    isMine = false,
    private readonly onLand: () => void = () => {},
  ) {
    const shape = SHAPES[kind],
      long = MAKES[kind].long,
      source = kind === "bus" ? models.bus : models.car,
      turn = kind === "bus" ? BUS_TURN : CAR_TURN;
    this.tall = shape.tall;
    this.wide = shape.wide;
    this.long = long;
    if (source) {
      const shell = fit(source, { ...shape, long }, turn);
      this.paints = tint(shell, color);
      this.body.add(shell);
      this.face = buildFace(kind);
    } else this.face = buildBlock(kind, color, isMine);
    this.body.add(this.face);
    this.root.add(this.body);
    if (source) this.scanRear();
  }

  /** 그 높이(m)에서 꽁무니의 겉이 끝보다 들어간 깊이(m) — 손바닥이 겉에 닿는 자리 */
  inset(height: number): number {
    const { insets } = this,
      last = insets.length - 1;
    if (last < 0) return 0;
    const steps = height / SCAN_STEP,
      at = THREE.MathUtils.clamp(steps, 0, last),
      below = Math.floor(at),
      next = below + 1,
      above = Math.min(last, next),
      between = at - below;
    return THREE.MathUtils.lerp(insets[below], insets[above], between);
  }

  // 꽁무니를 뒤에서 높이마다 쏘아 본다(처음 한 번): 두 손이 놓일 두 줄 가운데 덜 들어간 쪽
  private scanRear() {
    const { body, wide, long, tall, insets } = this;
    body.updateMatrixWorld(true);
    for (let height = 0; height <= tall; height += SCAN_STEP) {
      let least = SCAN_MISS;
      for (const side of [-1, 1]) {
        const x = side * wide * SCAN_SIDE;
        RAY_FROM.set(x, height, long);
        RAY.set(RAY_FROM, RAY_TO);
        const [hit] = RAY.intersectObject(body, true);
        const deep = hit ? long / 2 - hit.point.z : SCAN_MISS;
        least = Math.min(least, deep);
      }
      const inset = Math.max(0, least);
      insets.push(inset);
    }
  }

  /** 통로의 그 자리(m, 출구 쪽이 +)에 놓는다 */
  place(s: number) {
    this.root.position.z = -s;
  }

  /** 위에서 떨어져 놓인다(wait 초 뒤에) */
  fall(wait: number) {
    if (REDUCED_MOTION) return;
    this.drop = DROP_FROM;
    this.dropSpeed = 0;
    this.dropWait = wait;
  }

  /** 감춘다·보인다(내 차는 나갈 때만 온다) */
  hide(isHidden: boolean) {
    this.isHidden = isHidden;
  }

  /** 눌렸다 펴진다(밀렸다, 섰다) */
  press(power = 1) {
    this.squash = Math.max(this.squash, power);
  }

  /** 부르르 떤다(꿈쩍 안 한다, 곧 굴러온다) */
  shiver(power = 1) {
    this.shake = Math.max(this.shake, power);
  }

  /** 폴짝 뛴다. isBright 면 번쩍인다(들이받혔다) */
  jump(isBright: boolean, power = 1) {
    if (!REDUCED_MOTION) this.hopSpeed = HOP * power;
    if (isBright) this.flash = 1;
  }

  /** 옆 칸(x)으로 굴러 들어간다 */
  scootTo(x: number, s: number) {
    const { position } = this.root;
    this.scoot = { t: 0, from: position.x, to: x, fromZ: position.z, toZ: -s };
  }

  /** 한 프레임 */
  update(dt: number) {
    this.time += dt;
    this.settleDrop(dt);
    this.hopSpeed -= GRAVITY * dt;
    const risen = this.hop + this.hopSpeed * dt;
    this.hop = Math.max(0, risen);
    if (this.hop === 0) this.hopSpeed = Math.max(0, this.hopSpeed);
    this.squash *= 1 - ease(9, dt);
    this.shake *= 1 - ease(5, dt);
    this.flash *= 1 - ease(6, dt);
    if (this.scoot) {
      const { scoot } = this,
        step = REDUCED_MOTION ? 1 : dt / SCOOT_SECONDS,
        stepped = scoot.t + step;
      scoot.t = Math.min(1, stepped);
      // 바퀴로 굴러 들어간다: 먼저 머리를 옆 칸으로 돌리고, 그대로 굴러 들어가 선다
      const turning = scoot.t / SCOOT_TURN,
        turned = Math.min(1, turning),
        wait = SCOOT_TURN * 0.5,
        rolling = (scoot.t - wait) / (1 - wait),
        rolled = Math.max(0, rolling),
        eased = rolled * rolled * (3 - 2 * rolled);
      this.root.position.x = scoot.from + (scoot.to - scoot.from) * eased;
      this.root.position.z = scoot.fromZ + (scoot.toZ - scoot.fromZ) * eased;
      this.root.rotation.y = (-Math.sign(scoot.to) * turned * Math.PI) / 2;
      this.shake = Math.max(this.shake, 0.25);
      if (scoot.t === 1) {
        this.scoot = null;
        this.press(1);
        this.onLand();
      }
    }
    const wobblePhase = this.time * 55,
      wobble = Math.sin(wobblePhase) * 0.05 * this.shake,
      flat = 1 - this.squash * 0.16,
      wide = 1 + this.squash * 0.1;
    const height = this.hop + this.drop;
    this.body.position.set(wobble, height, 0);
    this.body.scale.set(wide, flat, wide);
    const hasLanded = this.dropWait <= 0 || this.drop === 0;
    this.root.visible = hasLanded && !this.isHidden;
    const glow = this.flash * 0.5;
    for (const paint of this.paints) paint.emissive.setScalar(glow);
  }

  /** 치운다 */
  dispose() {
    for (const paint of this.paints) paint.dispose();
    scrap(this.face);
    this.root.removeFromParent();
  }

  /* ─── 내부 ─────────────────────────── */

  private settleDrop(dt: number) {
    if (this.drop <= 0) return;
    this.dropWait -= dt;
    if (this.dropWait > 0) return;
    this.dropSpeed += GRAVITY * dt;
    this.drop -= this.dropSpeed * dt;
    if (this.drop > 0) return;
    this.drop = 0;
    this.press(1);
    this.onLand();
  }
}

/** 차례에 따라 돌려 쓰는 차의 색(버스는 늘 노랑, 내 차는 라임) */
export function colorOf(kind: Kind, index: number): string {
  return kind === "bus" ? BUS : CAR_COLORS[index % CAR_COLORS.length];
}

/** 내 차: 라임색에 짙은 줄무늬 */
export function buildMine(models: CarModels): Wagon {
  return new Wagon("sedan", models, MY_CAR, true);
}

/* ─── 내부 ─────────────────────────── */

// 모델 위에 얹는 얼굴: 지붕에 솟은 두 눈. 눈동자는 옆의 카메라 쪽을 본다
function buildFace(kind: Kind): Lump {
  const solid = new Solid(),
    { wide, tall } = SHAPES[kind],
    long = MAKES[kind].long,
    size = wide * 0.135,
    eyeY = tall + size * 0.35,
    eyeZ = kind === "bus" ? 0.6 - long / 2 : long * 0.08;
  const apart = wide * 0.23;
  addEyes(solid, apart, eyeY, eyeZ, size);
  const material = toyMaterial(0.36);
  return solid.mesh(material);
}

function addEyes(solid: Solid, apart: number, y: number, z: number, size: number) {
  for (const x of [-apart, apart]) {
    solid.ball(size, EYE, { at: [x, y, z] });
    const reach = size * 0.62,
      pupilX = x + GAZE.x * reach,
      pupilY = y + GAZE.y * reach,
      pupilZ = z + GAZE.z * reach;
    const pupil = size * 0.5;
    solid.ball(pupil, PUPIL, { at: [pupilX, pupilY, pupilZ] });
  }
}

// 모델을 못 받았을 때의 차 한 대(도형 조립)
function buildBlock(kind: Kind, color: string, isMine: boolean): Lump {
  const solid = new Solid(),
    { wide, tall } = SHAPES[kind],
    long = MAKES[kind].long,
    bodyTall = tall * 0.5,
    cabinTall = tall * 0.42,
    cabinLong = kind === "bus" ? long - 0.6 : long * 0.55,
    bodyY = bodyTall / 2 + 0.2,
    cabinY = bodyTall + 0.2 + cabinTall / 2,
    axle = long / 2 - 0.45,
    wheelX = wide / 2 - 0.08;
  solid.box([wide, bodyTall, long], color, { at: [0, bodyY, 0] }, 0.2);
  const cabinWide = wide * 0.84,
    stripeWide = wide * 0.2,
    stripeTall = bodyTall + 0.02,
    stripeLong = long + 0.02;
  solid.box([cabinWide, cabinTall, cabinLong], GLASS, { at: [0, cabinY, 0.1] }, 0.16);
  if (isMine) solid.box([stripeWide, stripeTall, stripeLong], MY_STRIPE, { at: [0, bodyY, 0] }, 0.1); // prettier-ignore
  for (const x of [-wheelX, wheelX])
    for (const z of [-axle, axle])
      solid.tube(0.26, 0.26, 0.2, WHEEL, { at: [x, 0.26, z], turn: ON_ITS_SIDE });
  const size = wide * 0.135,
    eyeY = tall + size * 0.5,
    apart = wide * 0.23;
  addEyes(solid, apart, eyeY, 0.1, size);
  const material = toyMaterial(0.36);
  return solid.mesh(material);
}
