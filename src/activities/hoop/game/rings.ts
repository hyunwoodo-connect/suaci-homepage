import * as THREE from "three";

import { smooth, swing, unit } from "@/lib/game-kit/maths";
import { Solid } from "@/lib/game-kit/solid";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import type { Hoop, Slot, Way } from "./rules";
import { BRINK, DROOP, FLIGHT } from "./rules";

// 후프 다섯 개의 모습: 고양이가 안고 있다가 날아와 몸에 걸리고, 돌고, 처지고, 떨어져 굴러간다.
// 고리를 따라 박힌 화살촉이 도는 쪽을 보인다

const ROUND = Math.PI * 2;
/** 고리의 굵기(m) · 화살촉의 수 */
const THICK = 0.034,
  ARROWS = 6;
/** 힘이 빠진 빛 */
const TIRED = new THREE.Color("#8b8795");
/** 떨어져 구르는 시간(초) · 구르는 빠르기(m/초) · 떨어지는 빠르기(m/초²) */
const ROLL = 1.9,
  ROLLING = 2.3,
  PLUNGE = 11;
/** 다 돌린 뒤 발밑에 내려앉기까지(초) */
const SETTLE = 0.3;

/** 자리마다 다른 것 */
interface Style {
  color: string;
  radius: number;
  /** 몸에 기댄 만큼 가운데에서 벗어난 거리(m) */
  off: number;
  /** 처졌을 때 내려가는 만큼(m) */
  sag: number;
  /** 팔에 건 것이면 화면에서 어느 쪽인가(-1 왼쪽, 1 오른쪽). 몸통이면 0 */
  side: -1 | 0 | 1;
}

const STYLES: Readonly<Record<Slot, Style>> = {
  waist: { color: "#ff5f8a", radius: 0.48, off: 0.17, sag: 0.2, side: 0 },
  knees: { color: "#ffc21f", radius: 0.37, off: 0.14, sag: 0.09, side: 0 },
  neck: { color: "#9b6bff", radius: 0.4, off: 0.13, sag: 0.1, side: 0 },
  left: { color: "#22a7ff", radius: 0.24, off: 0.13, sag: 0.1, side: -1 },
  right: { color: "#ff8a2b", radius: 0.24, off: 0.13, sag: 0.1, side: 1 },
};
/** 모든 자리 */
export const SLOTS = Object.keys(STYLES) as Slot[];

/** 몸의 자리(세계) */
export type Anchors = Readonly<Record<Slot, THREE.Vector3>>;

/** 고리 하나 */
interface Ring {
  style: Style;
  /** 자리와 기울기 */
  root: THREE.Group;
  /** 도는 쪽에 따라 뒤집는 틀 안에서 고리가 돈다 */
  flip: THREE.Group;
  paint: THREE.MeshStandardMaterial;
  color: THREE.Color;
  /** 쓸린 순간의 번쩍임(0~1) */
  flash: number;
  /** 놓친 뒤 지난 시간(초). 놓치지 않았으면 -1 */
  lost: number;
  from: THREE.Vector3;
  fromTurn: THREE.Quaternion;
}

// 매 프레임 새로 만들지 않게 돌려 쓴다
const spot = new THREE.Vector3(),
  offset = new THREE.Vector3(),
  high = new THREE.Vector3(),
  over = new THREE.Vector3(),
  turn = new THREE.Quaternion(),
  euler = new THREE.Euler();
/** 고양이가 안은 고리 · 구르는 고리의 기울기 */
const AX = new THREE.Vector3(1, 0, 0),
  AY = new THREE.Vector3(0, 1, 0),
  QUARTER = Math.PI / 2;
const HELD = new THREE.Quaternion().setFromAxisAngle(AY, -0.62),
  WHEEL = new THREE.Quaternion().setFromAxisAngle(AY, 0.35),
  FLAT = new THREE.Quaternion().setFromAxisAngle(AX, QUARTER);

/** 후프들 */
export class Rings {
  readonly root = new THREE.Group();
  private readonly rings: Record<Slot, Ring>;

  constructor() {
    const made = SLOTS.map((slot) => [slot, this.make(STYLES[slot])] as const);
    this.rings = Object.fromEntries(made) as Record<Slot, Ring>;
  }

  reset() {
    for (const slot of SLOTS) {
      const ring = this.rings[slot];
      ring.lost = -1;
      ring.flash = 0;
      ring.root.visible = false;
    }
  }

  /** 쓸렸다: 번쩍인다 */
  flash(slot: Slot) {
    this.rings[slot].flash = 1;
  }

  /** 놓쳤다: 지금 자리에서 떨어져 구른다 */
  lose(slot: Slot) {
    const ring = this.rings[slot];
    ring.lost = 0;
    this.keep(ring);
  }

  /** 고리의 가운데(세계) */
  at(slot: Slot): THREE.Vector3 {
    return this.rings[slot].root.position;
  }

  /** 고리의 반지름(m) */
  radius(slot: Slot): number {
    return STYLES[slot].radius;
  }

  /** offer: 고양이가 안고 있는 다음 후프, lap: 그 자리 */
  update(
    dt: number,
    time: number,
    hoops: readonly Hoop[],
    anchors: Anchors,
    offer: { slot: Slot | null; lap: THREE.Vector3 },
  ) {
    for (const slot of SLOTS) {
      const ring = this.rings[slot],
        hoop = hoops.find((each) => each.slot === slot),
        calming = -7 * dt;
      ring.flash *= Math.exp(calming);
      const swollen = 1 + ring.flash * 0.1;
      ring.root.scale.setScalar(swollen);
      if (hoop) {
        ring.lost = -1;
        ring.root.visible = true;
        this.face(ring, hoop.way, hoop.angle);
        if (hoop.flight > 0) this.fly(ring, hoop.flight, anchors[slot], offer.lap);
        else this.hang(ring, hoop, anchors[slot], time);
        this.tint(ring, hoop, time);
      } else if (ring.lost >= 0) this.roll(ring, dt);
      else if (offer.slot === slot) this.hold(ring, offer.lap);
      else ring.root.visible = false;
    }
  }

  /** 다 돌렸다: 돌던 자리에서 힘이 풀려 발밑으로 떨어져 포개진다 */
  settle(hoops: readonly Hoop[], rested: number) {
    for (const slot of SLOTS) {
      const at = hoops.findIndex((each) => each.slot === slot),
        ring = this.rings[slot];
      ring.root.visible = at >= 0;
      if (at < 0) continue;
      if (rested === 0 || ring.lost !== -2) {
        ring.lost = -2;
        this.keep(ring);
      }
      const waited = rested - at * 0.05,
        since = Math.max(0, waited),
        floor = 0.04 + at * 0.06,
        sunk = ring.from.y - (PLUNGE / 2) * since * since,
        settled = since / SETTLE,
        flat = smooth(settled),
        left = 1 - flat,
        x = ring.from.x * left,
        y = Math.max(floor, sunk),
        z = ring.from.z * left;
      ring.root.scale.setScalar(1);
      ring.root.position.set(x, y, z);
      ring.root.quaternion.copy(ring.fromTurn).slerp(FLAT, flat);
    }
  }

  /* ─── 내부 ─────────────────────────── */

  private make(style: Style): Ring {
    const paint = new THREE.MeshStandardMaterial({ roughness: 0.38 }),
      color = new THREE.Color(style.color),
      torus = new THREE.TorusGeometry(style.radius, THICK, 10, 56),
      pipe = new THREE.Mesh(torus, paint),
      heads = new Solid();
    for (let i = 0; i < ARROWS; i += 1) {
      const angle = (i / ARROWS) * ROUND,
        x = Math.cos(angle) * style.radius,
        y = Math.sin(angle) * style.radius,
        size = style.side === 0 ? 1 : 0.8,
        wide = 0.076 * size,
        long = 0.18 * size,
        cone = new THREE.ConeGeometry(wide, long, 20);
      // 원뿔의 끝(+y)이 각이 느는 쪽을 본다
      heads.add(cone, "#ffffff", { at: [x, y, 0], turn: [0, 0, angle] });
    }
    const white = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.5,
        emissive: "#ffffff",
        emissiveIntensity: 0.25,
      }),
      flip = new THREE.Group(),
      root = new THREE.Group();
    pipe.castShadow = true;
    const tips = heads.mesh(white);
    flip.add(pipe, tips);
    root.add(flip);
    root.visible = false;
    this.root.add(root);
    return {
      style,
      root,
      flip,
      paint,
      color,
      flash: 0,
      lost: -1,
      from: new THREE.Vector3(),
      fromTurn: new THREE.Quaternion(),
    };
  }

  private keep(ring: Ring) {
    ring.from.copy(ring.root.position);
    ring.fromTurn.copy(ring.root.quaternion);
  }

  // 도는 쪽: 눕힌 고리는 각이 늘면 앞이 왼쪽으로, 팔의 고리는 아래로 간다
  private face(ring: Ring, way: Way, angle: number) {
    const isForward = ring.style.side === 0 ? way === -1 : way === 1,
      over = isForward ? 0 : Math.PI,
      spin = angle * ROUND;
    ring.flip.rotation.set(over, 0, spin);
  }

  // 걸린 자리의 기울기: 몸통은 눕고, 팔은 팔을 축으로 선다(고리로 보이게 앞으로 조금 튼다)
  private lie(ring: Ring, leanX: number, leanY: number): THREE.Quaternion {
    const { side } = ring.style,
      x = leanX + (side === 0 ? QUARTER : 0),
      y = leanY + side * (QUARTER - 0.62);
    euler.set(x, y, 0);
    return turn.setFromEuler(euler);
  }

  private hang(ring: Ring, hoop: Hoop, anchor: THREE.Vector3, time: number) {
    const { style } = ring,
      sunk = 1 - hoop.vigor / DROOP,
      spent = (1 - hoop.vigor) / (1 - DROOP),
      droop = unit(sunk),
      tired = unit(spent),
      forward = style.side === 0 ? -hoop.way : hoop.way,
      phase = hoop.angle * ROUND * forward,
      shiver = hoop.jam > 0 && !REDUCED_MOTION ? swing(time, 70) * 0.12 : 0,
      // 힘이 빠질수록 크게 덜컹거린다
      wobble = 0.05 + tired * 0.05 + droop * 0.3,
      leanX = Math.sin(phase) * wobble + shiver,
      leanY = Math.cos(phase) * wobble,
      lain = this.lie(ring, leanX, leanY),
      x = Math.cos(phase) * style.off,
      y = Math.sin(phase) * style.off;
    ring.root.quaternion.copy(lain);
    offset.set(x, y, 0);
    offset.applyQuaternion(ring.root.quaternion);
    spot.copy(anchor).add(offset);
    spot.y -= tired * 0.03 + smooth(droop) * style.sag;
    // 팔의 고리는 손끝으로 미끄러진다
    spot.x += style.side * smooth(droop) * 0.12;
    ring.root.position.copy(spot);
  }

  // 고양이 품 → 머리 위(팔이면 손끝 바깥) → 걸릴 자리
  private fly(ring: Ring, flight: number, anchor: THREE.Vector3, lap: THREE.Vector3) {
    const { side, radius } = ring.style,
      flown = 1 - flight / FLIGHT,
      t = smooth(flown),
      rest = 1 - t,
      low = lap.y + radius,
      overX = anchor.x + side * 0.9,
      overY = side === 0 ? 2.5 : anchor.y + 0.5,
      share1 = 3 * rest * rest * t,
      share2 = 3 * rest * t * t,
      laid = t * 1.6;
    spot.set(lap.x, low, lap.z);
    high.set(lap.x, 2.3, lap.z);
    over.set(overX, overY, anchor.z);
    ring.root.position
      .copy(spot)
      .multiplyScalar(rest ** 3)
      .addScaledVector(high, share1)
      .addScaledVector(over, share2)
      .addScaledVector(anchor, t ** 3);
    const lain = this.lie(ring, 0, 0),
      turned = smooth(laid);
    ring.root.quaternion.copy(HELD).slerp(lain, turned);
  }

  // 놓친 후프는 바닥에 통 튀고 옆으로 굴러 나간다
  private roll(ring: Ring, dt: number) {
    ring.lost += dt;
    const { lost, style } = ring;
    ring.root.visible = lost < ROLL;
    const sunk = ring.from.y - (PLUNGE / 2) * lost * lost,
      floor = style.radius + THICK,
      above = ring.from.y - floor,
      drop = Math.max(0.01, above),
      fallTime = (2 * drop) / PLUNGE,
      fallFor = Math.sqrt(fallTime),
      rolled = lost - fallFor,
      since = Math.max(0, rolled),
      dying = -2.4 * since,
      beat = swing(since, 7),
      bounce = Math.abs(beat) * 0.16 * Math.exp(dying),
      y = lost < fallFor ? Math.max(floor, sunk) : floor + bounce,
      speedUp = since * 2,
      gone = ROLLING * since * unit(speedUp),
      stepped = lost / 0.5,
      tipped = lost / 0.35,
      upright = smooth(tipped),
      x = ring.from.x + gone,
      z = ring.from.z + smooth(stepped) * (0.72 - ring.from.z),
      spin = -gone / style.radius;
    ring.root.position.set(x, y, z);
    ring.root.quaternion.copy(ring.fromTurn).slerp(WHEEL, upright);
    ring.flip.rotation.set(0, 0, spin);
    ring.paint.color.copy(ring.color).lerp(TIRED, 0.55);
  }

  private hold(ring: Ring, lap: THREE.Vector3) {
    ring.root.visible = true;
    const y = lap.y + ring.style.radius + THICK;
    ring.root.position.set(lap.x, y, lap.z);
    ring.root.quaternion.copy(HELD);
    ring.flip.rotation.set(0, 0, 0);
    ring.paint.color.copy(ring.color);
    ring.paint.emissive.copy(ring.color);
    ring.paint.emissiveIntensity = 0.12;
  }

  private tint(ring: Ring, hoop: Hoop, time: number) {
    const isOn = hoop.flight <= 0,
      fading = (DROOP + 0.1 - hoop.vigor) / 0.16,
      faded = isOn ? smooth(fading) : 0,
      isBlinking = isOn && hoop.vigor < BRINK && swing(time, 22) > 0;
    ring.paint.color.copy(ring.color).lerp(TIRED, faded);
    ring.paint.emissive.copy(ring.color);
    ring.paint.emissiveIntensity = isBlinking ? 0.7 : 0.12 * (1 - faded) + ring.flash * 0.8;
  }
}
