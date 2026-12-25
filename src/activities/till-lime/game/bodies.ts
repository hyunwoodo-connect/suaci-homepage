import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";

import { radiusOf } from "./fruits";
import type { FruitView } from "./fruitView";
import { GROUND_Y } from "./crateView";
import type { Body } from "./physics";

// 상자 속 과일의 겉모습: 판정의 원에 쫀득한 눌림(용수철)·합쳐질 때 빨려 드는 두 알·쏟아져 구르는 과일을 더해 그린다

const SPRING = 420,
  DAMPING = 13;
/** 합쳐지는 두 알이 빨려 드는 시간(초) */
const SUCK_SECONDS = 0.1;
/** 손에서 떨어질 자리로 옮겨 가는 시간(초) */
const RELEASE_SECONDS = 0.14;
/** 쏟아진 과일이 굴러 나가는 시간(초) */
const SPILL_SECONDS = 1.9;

interface Feel {
  squash: number;
  speed: number;
  glow: number;
  /** 손에서 놓인 자리와의 어긋남(m) */
  offX: number;
  offY: number;
  held: number;
}

interface Ghost {
  tier: number;
  x: number;
  y: number;
  angle: number;
  id: number;
  into: Body;
  age: number;
}

interface Loose {
  tier: number;
  at: THREE.Vector3;
  speed: THREE.Vector3;
  angle: number;
  id: number;
  age: number;
  wait: number;
}

/** 상자 속 과일의 겉모습 */
export class Bodies {
  private readonly feels = new Map<number, Feel>();
  private ghosts: Ghost[] = [];
  private loose: Loose[] = [];

  constructor(private readonly fruits: FruitView) {}

  /** 손에서 놓였다 */
  release(body: Body, from: THREE.Vector3) {
    const feel = this.feelOf(body);
    feel.offX = from.x - body.x;
    feel.offY = from.y - body.y;
    feel.held = 1;
    feel.squash = -0.16;
  }

  /** 부딪쳐 눌린다(power 0..1) */
  squish(body: Body, power: number) {
    const feel = this.feelOf(body);
    feel.speed += 7.5 * power;
  }

  /** 둘이 하나로 */
  merge(body: Body, from: readonly [Body, Body]) {
    for (const { tier, x, y, angle, id } of from) {
      this.ghosts.push({ tier, x, y, angle, id, into: body, age: 0 });
      this.feels.delete(id);
    }
    const feel = this.feelOf(body);
    feel.speed = -6.5;
    feel.squash = 0.1;
    feel.glow = 0.85;
  }

  /** 쏟아진다: 상자 뒤쪽으로 빠져 밑으로 떨어진 뒤 앞으로 굴러 나온다 */
  spill(bodies: readonly Body[]) {
    bodies.forEach((body, i) => {
      const mark = body.id * 5.3,
        side = Math.sin(mark) * 0.5,
        later = (body.y / 2.6) * 0.3 + (i % 3) * 0.03;
      this.loose.push({
        tier: body.tier,
        at: new THREE.Vector3(body.x, body.y, 0),
        speed: new THREE.Vector3(side, 0.8, -3.4),
        angle: body.angle,
        id: body.id,
        age: 0,
        wait: Math.min(0.35, later),
      });
      this.feels.delete(body.id);
    });
  }

  /** 모두 잊는다(새 판) */
  clear() {
    this.feels.clear();
    this.ghosts = [];
    this.loose = [];
  }

  /** 한 프레임(FruitView 의 begin 과 end 사이에 부른다) */
  update(bodies: readonly Body[], dt: number) {
    for (const body of bodies) this.show(body, dt);
    this.showGhosts(dt);
    this.showLoose(dt);
  }

  /* ─── 내부 ─────────────────────────── */

  private feelOf(body: Body): Feel {
    const known = this.feels.get(body.id);
    if (known) return known;
    const feel = { squash: 0, speed: 0, glow: 0, offX: 0, offY: 0, held: 0 };
    this.feels.set(body.id, feel);
    return feel;
  }

  private show(body: Body, dt: number) {
    const feel = this.feelOf(body);
    feel.speed += (-SPRING * feel.squash - DAMPING * feel.speed) * dt;
    feel.squash += feel.speed * dt;
    feel.squash = THREE.MathUtils.clamp(feel.squash, -0.28, 0.32);
    feel.glow *= 1 - ease(7, dt);
    const left = feel.held - dt / RELEASE_SECONDS;
    feel.held = Math.max(0, left);
    // 눌린 만큼만 덜 크게 — 큰 과일이 출렁이면 이웃을 뚫고 보인다
    const softness = 0.45 / body.r,
      soft = Math.min(1, softness);
    const x = body.x + feel.offX * feel.held,
      y = body.y + feel.offY * feel.held;
    const squash = feel.squash * soft;
    const { tier, r, angle, id } = body;
    this.fruits.put({ tier, x, y, z: 0, r, angle, id, squash, glow: feel.glow });
  }

  private showGhosts(dt: number) {
    for (const ghost of this.ghosts) {
      ghost.age += dt;
      const passed = ghost.age / SUCK_SECONDS,
        t = Math.min(1, passed),
        r = radiusOf(ghost.tier) * (1 - t * 0.75);
      const x = ghost.x + (ghost.into.x - ghost.x) * t,
        y = ghost.y + (ghost.into.y - ghost.y) * t;
      const { tier, angle, id } = ghost;
      if (t < 1) this.fruits.put({ tier, x, y, z: -0.05, r, angle, id, glow: t });
    }
    this.ghosts = this.ghosts.filter((ghost) => ghost.age < SUCK_SECONDS);
  }

  private showLoose(dt: number) {
    for (const piece of this.loose) {
      piece.age += dt;
      if (piece.age > piece.wait) this.tumble(piece, dt);
      const { tier, angle, id, at } = piece;
      const left = (SPILL_SECONDS - piece.age) / 0.25,
        fading = THREE.MathUtils.clamp(left, 0.01, 1),
        r = radiusOf(tier) * fading;
      this.fruits.put({ tier, x: at.x, y: at.y, z: at.z, r, angle, id });
    }
    this.loose = this.loose.filter((piece) => piece.age < SPILL_SECONDS);
  }

  private tumble(piece: Loose, dt: number) {
    const { at, speed } = piece;
    const r = radiusOf(piece.tier);
    const isInside = at.y > -0.1;
    speed.y -= 17 * dt;
    // 상자 안에서는 뒤로 물러나 열린 판으로 빠지고, 나오면 앞으로 구른다
    const pull = isInside ? -9 : 11;
    speed.z += pull * dt;
    at.addScaledVector(speed, dt);
    const back = -0.92 + Math.min(r, 0.4);
    if (isInside && at.z < back) {
      at.z = back;
      speed.z = 0;
    }
    const floor = GROUND_Y + r;
    if (at.y < floor) {
      at.y = floor;
      speed.y = Math.abs(speed.y) * 0.45;
      const mark = piece.id * 9.1;
      speed.x += Math.sin(mark) * 0.7;
    }
    piece.angle -= (speed.x / r) * dt;
  }
}
