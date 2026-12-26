import * as THREE from "three";

import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import { MOUTHS } from "./bins";
import type { CatKit } from "./cat";
import { Cat } from "./cat";
import type { ItemKit } from "./itemKit";
import { HEIGHT_OF, SHAPE_OF } from "./itemKit";
import type { Dir, Kind } from "./items";

// 눈에 보이는 물건들과 그 움직임: 더미에서 튀어나와 머리 위에 앉고, 손으로 굴러 내려오고, 통으로 날아가 쏙 들어가거나
// 뱉어져 돌아온다. 판정(round)이 정한 것을 그대로 보여 줄 뿐이다

/** 통까지 날아가는 시간(초) */
export const FLY_SECONDS = 0.24;
/** 머리 위에 앉은 물건의 크기 */
const PERCH_SCALE = 0.78;
/** 더미에서 머리 위로 올라오는 시간(초) */
const RISE_SECONDS = 0.32;
/** 통에 들어가며 사라지는 시간(초) */
const SINK_SECONDS = 0.1;

/** 물건이 하는 것: 머리 위로 오르기 · 앉아 있기 · 손으로 내려오기 · 손에 있기 · 통으로 날기 · 뱉어져 돌아오기 · 통에 잠기기 · 나풀거리며 사라지기 */
type Mode = "rise" | "perch" | "drop" | "hand" | "fly" | "back" | "sink" | "flutter";

/** 물건이 통에 닿았다 */
export interface Landing {
  dir: Dir;
  kind: Kind;
  /** 들어갔나(아니면 통이 뱉는다) */
  isIn: boolean;
  /** 이 판의 마지막 물건인가 */
  isLast: boolean;
  combo: number;
}

/** 눈에 보이는 물건 하나 */
interface Thing {
  root: THREE.Group;
  kind: Kind;
  label: THREE.Mesh | null;
  cat: Cat | null;
  mode: Mode;
  time: number;
  duration: number;
  from: THREE.Vector3;
  /** 날아갈 통과 닿았을 때 알릴 것 */
  landing: Landing | null;
  /** 뱉어져 돌아오는 데 걸리는 시간(초) */
  backSeconds: number;
  /** 눌림(용수철) */
  squash: number;
  squashSpeed: number;
  /** 들썩임: 남은 정도와 쏠리는 쪽 */
  nudge: number;
  nudgeX: number;
  nudgeY: number;
  spin: number;
}

/** 손에 든 모습의 기울기(x, y, z) — 무엇인지 가장 잘 보이는 쪽으로 */
const HELD_TURN: Readonly<Record<string, readonly [number, number, number]>> = {
  pet: [0, 0, 0.16],
  can: [0.1, 0, -0.12],
  box: [0.2, 0.5, 0],
  openBox: [0.24, 0.3, 0],
  pizza: [-0.12, 0, 0.06],
  cup: [0.18, 0, 0.1],
  bigBox: [0.2, 0.45, 0],
};

/** 통으로 날아갈 때 솟는 높이(m) */
const ARC: Readonly<Record<Dir, number>> = { left: 0.55, right: 0.55, up: 0.5, down: 0.3 };

/** 눈에 보이는 물건들 */
export class Things {
  readonly root = new THREE.Group();
  /** 손의 것(내려오는 중일 수도 있다)과 머리 위의 것 */
  private hand: Thing | null = null;
  private perch: Thing | null = null;
  private readonly loose: Thing[] = [];
  private readonly strays: Cat[] = [];
  private readonly spot = new THREE.Vector3();
  private time = 0;

  constructor(
    private readonly kit: ItemKit,
    private readonly cats: CatKit,
    /** 물건이 통에 닿을 때마다 */
    private readonly onLand: (landing: Landing, at: THREE.Vector3) => void,
  ) {}

  /** 손에 든 물건의 자리(세계) — 없으면 null */
  get held(): THREE.Vector3 | null {
    return this.hand ? this.hand.root.position : null;
  }

  /** 판을 새로 차린다: 손에 kind, 머리 위에 next */
  reset(kind: Kind, next: Kind) {
    this.clear();
    this.hand = this.make(kind, "hand");
    this.perch = this.make(next, "perch");
  }

  /** 모두 치운다 */
  clear() {
    for (const thing of [this.hand, this.perch, ...this.loose]) if (thing) this.drop(thing);
    for (const cat of this.strays) cat.root.removeFromParent();
    this.hand = null;
    this.perch = null;
    this.loose.length = 0;
    this.strays.length = 0;
  }

  /** 날고 있는 것만 치운다(손과 머리 위의 것은 둔다) */
  clearLoose() {
    for (const thing of this.loose) this.drop(thing);
    this.loose.length = 0;
  }

  /** 머리 위의 것이 gap 초에 걸쳐 손으로 내려오고, 더미의 from 에서 next 가 머리 위로 오른다(next 가 null 이면 더 없다) */
  serve(next: Kind | null, gap: number, from: THREE.Vector3) {
    const coming = this.perch;
    if (coming) {
      coming.mode = "drop";
      coming.time = 0;
      coming.duration = gap * 0.86;
      coming.from.copy(coming.root.position);
    }
    this.hand = coming;
    this.perch = null;
    if (!next) return;
    const risen = this.make(next, "rise");
    risen.duration = RISE_SECONDS;
    risen.from.copy(from);
    risen.root.position.copy(from);
    this.perch = risen;
  }

  /** 손의 것을 dir 의 통으로 던진다 */
  toss(landing: Landing) {
    const thing = this.hand;
    if (!thing) return;
    this.hand = null;
    this.launch(thing, landing, 0);
    this.loose.push(thing);
  }

  /** 손의 것을 dir 의 통으로 던졌다가 seconds 초 뒤에 돌려받는다. isKnocked 면 그 바람에 라벨이 떨어진다 */
  bounce(landing: Landing, seconds: number, isKnocked: boolean) {
    const thing = this.hand;
    if (!thing) return;
    const back = seconds - FLY_SECONDS;
    this.launch(thing, landing, back);
    if (isKnocked) this.peel();
  }

  /** 라벨이 떨어져 나풀거린다 */
  peel() {
    const thing = this.hand;
    if (!thing?.label) return;
    const { label } = thing;
    thing.label = null;
    thing.kind = "pet";
    const flake = new THREE.Group();
    thing.root.getWorldPosition(flake.position);
    flake.add(label);
    label.position.set(0, 0, 0);
    this.root.add(flake);
    const flutter = bare(flake, "petLabel", "flutter");
    flutter.duration = 0.55;
    flutter.from.copy(flake.position);
    this.loose.push(flutter);
    thing.squash = -0.18;
  }

  /** 고양이를 쓰다듬었다(left: 더 쓰다듬을 수) — 다 쓰다듬으면 제 발로 나간다 */
  pet(left: number) {
    const thing = this.hand;
    if (!thing?.cat) return;
    thing.cat.stroke(left);
    thing.squash = -0.1;
    if (left === 0) this.release(thing, false);
  }

  /** 고양이째 밀었다: 고양이가 놀라 뛰쳐나간다 */
  scare(dir: Dir) {
    const thing = this.hand;
    if (!thing) return;
    this.release(thing, true);
    this.nudge(dir, 1);
  }

  /** 손의 것이 dir 쪽으로 들썩인다(null 이면 제자리에서) */
  nudge(dir: Dir | null, power = 0.6) {
    const thing = this.hand;
    if (!thing) return;
    const mouth = dir ? MOUTHS[dir] : null;
    thing.nudge = power;
    thing.nudgeX = mouth ? Math.sign(mouth.x) : 0;
    thing.nudgeY = dir === "up" ? 1 : dir === "down" ? -1 : 0;
    thing.squash = dir ? 0.12 : -0.16;
  }

  /** 손이 닿았다: 손의 것이 살짝 눌린다 */
  press() {
    if (this.hand && this.hand.mode === "hand") this.hand.squashSpeed -= 2.6;
  }

  /** 한 프레임: grip 은 손의 자리, crown 은 머리 꼭대기 */
  update(dt: number, grip: THREE.Vector3, crown: THREE.Vector3) {
    this.time += dt;
    if (this.hand) this.move(this.hand, dt, grip, crown);
    if (this.perch) this.move(this.perch, dt, grip, crown);
    for (let i = this.loose.length - 1; i >= 0; i -= 1) {
      const thing = this.loose[i];
      if (!this.move(thing, dt, grip, crown)) continue;
      this.loose.splice(i, 1);
      this.drop(thing);
    }
    for (let i = this.strays.length - 1; i >= 0; i -= 1) {
      const cat = this.strays[i];
      cat.update(dt);
      if (!cat.isGone) continue;
      cat.root.removeFromParent();
      this.strays.splice(i, 1);
    }
  }

  /* ─── 내부 ─────────────────────────── */

  private make(kind: Kind, mode: Mode): Thing {
    const shape = SHAPE_OF[kind],
      root = new THREE.Group(),
      geometry = this.kit.shape(shape),
      body = new THREE.Mesh(geometry, this.kit.material);
    body.castShadow = true;
    root.add(body);
    const thing = bare(root, kind, mode);
    if (kind === "petLabel") {
      thing.label = new THREE.Mesh(this.kit.label, this.kit.labelMaterial);
      thing.label.position.y = -0.04;
      root.add(thing.label);
    }
    if (kind === "catBox") {
      thing.cat = new Cat(this.cats);
      root.add(thing.cat.root);
    }
    const [x, y, z] = HELD_TURN[shape];
    root.rotation.set(x, y, z);
    this.root.add(root);
    return thing;
  }

  private drop(thing: Thing) {
    thing.root.removeFromParent();
  }

  private launch(thing: Thing, landing: Landing, backSeconds: number) {
    thing.mode = "fly";
    thing.time = 0;
    thing.duration = FLY_SECONDS;
    thing.from.copy(thing.root.position);
    thing.landing = landing;
    thing.backSeconds = backSeconds;
    thing.squash = 0.22;
    thing.spin = (Math.random() < 0.5 ? -1 : 1) * (5 + Math.random() * 4);
  }

  // 고양이가 상자를 떠난다 — 그 뒤로는 물건과 따로 움직인다
  private release(thing: Thing, isScared: boolean) {
    const { cat } = thing;
    if (!cat) return;
    thing.cat = null;
    thing.kind = "box";
    cat.leave(this.root, isScared);
    this.strays.push(cat);
  }

  // 물건 하나를 움직인다 → 다 끝나 치워도 되면 true
  private move(thing: Thing, dt: number, grip: THREE.Vector3, crown: THREE.Vector3): boolean {
    thing.time += dt;
    thing.squashSpeed += (-210 * thing.squash - 15 * thing.squashSpeed) * dt;
    thing.squash += thing.squashSpeed * dt;
    const fade = -9 * dt;
    thing.nudge *= Math.exp(fade);
    thing.cat?.update(dt);
    const shape = SHAPE_OF[thing.kind],
      half = HEIGHT_OF[shape] / 2;
    const passed = thing.duration > 0 ? thing.time / thing.duration : 1,
      t = Math.min(1, passed),
      smooth = t * t * (3 - 2 * t),
      arc = t * Math.PI;
    const { root, mode } = thing;
    let size = 1;
    if (mode === "rise" || mode === "perch") {
      this.spot.copy(crown);
      this.spot.y += half * PERCH_SCALE;
      size = PERCH_SCALE;
      if (mode === "rise") {
        const hump = Math.sin(arc) * 0.5;
        root.position.lerpVectors(thing.from, this.spot, smooth);
        root.position.y += hump;
        size = PERCH_SCALE * (0.6 + 0.4 * smooth);
        if (t >= 1) this.settle(thing, "perch");
      } else root.position.copy(this.spot);
    }
    if (mode === "drop" || mode === "hand") {
      this.spot.copy(grip);
      const bobPhase = this.time * 3.1,
        bob = REDUCED_MOTION ? 0 : Math.sin(bobPhase) * 0.012;
      this.spot.x += thing.nudgeX * thing.nudge * 0.14;
      this.spot.y += bob + thing.nudgeY * thing.nudge * 0.12;
      if (mode === "drop") {
        const hump = Math.sin(arc);
        root.position.lerpVectors(thing.from, this.spot, smooth);
        root.position.z += hump * 0.34;
        root.position.y += hump * 0.08;
        size = PERCH_SCALE + (1 - PERCH_SCALE) * smooth;
        if (t >= 1) this.settle(thing, "hand");
      } else root.position.copy(this.spot);
    }
    if (mode === "fly") this.fly(thing, t, half);
    if (mode === "back") {
      const hump = Math.sin(arc) * 0.7;
      root.position.lerpVectors(thing.from, grip, smooth);
      root.position.y += hump;
      root.rotation.z += thing.spin * dt * (1 - t);
      if (t >= 1) {
        this.settle(thing, "hand");
        this.rest(thing);
        return true;
      }
    }
    if (mode === "sink") {
      size = 1 - t;
      root.position.y -= dt * 1.6;
      if (t >= 1) return true;
    }
    if (mode === "flutter") {
      root.position.set(
        thing.from.x + t * 0.55,
        thing.from.y + t * 0.5 - t * t * 0.9,
        thing.from.z + t * 0.4,
      );
      const pitch = t * 5,
        yaw = t * 3,
        roll = t * 7;
      root.rotation.set(pitch, yaw, roll);
      size = 1 - t * t;
      if (t >= 1) return true;
    }
    const stretched = size * (1 + thing.squash),
      squeezed = size * (1 - thing.squash * 0.5),
      tall = Math.max(0.01, stretched),
      wide = Math.max(0.01, squeezed);
    root.scale.set(wide, tall, wide);
    return false;
  }

  private fly(thing: Thing, t: number, half: number) {
    const { landing, root } = thing;
    if (!landing) return;
    const mouth = MOUTHS[landing.dir];
    // 통 입구 조금 위에서 떨어져 들어간다
    this.spot.copy(mouth);
    this.spot.y += half * 0.4;
    const arc = t * Math.PI,
      hump = Math.sin(arc) * ARC[landing.dir];
    root.position.lerpVectors(thing.from, this.spot, t);
    root.position.y += hump;
    root.rotation.z = thing.spin * t * FLY_SECONDS;
    if (t < 1) return;
    this.onLand(landing, mouth);
    thing.time = 0;
    thing.from.copy(root.position);
    if (landing.isIn) {
      thing.mode = "sink";
      thing.duration = SINK_SECONDS;
      return;
    }
    thing.mode = "back";
    thing.duration = thing.backSeconds;
    thing.squash = -0.25;
  }

  private settle(thing: Thing, mode: Mode) {
    thing.mode = mode;
    thing.time = 0;
    thing.duration = 0;
    thing.squash = -0.14;
  }

  // 손에 돌아온 것을 다시 든 모습으로 세운다
  private rest(thing: Thing) {
    const [x, y, z] = HELD_TURN[SHAPE_OF[thing.kind]];
    thing.root.rotation.set(x, y, z);
    thing.landing = null;
  }
}

/* ─── 내부 ─────────────────────────── */

function bare(root: THREE.Group, kind: Kind, mode: Mode): Thing {
  return {
    root,
    kind,
    label: null,
    cat: null,
    mode,
    time: 0,
    duration: 0,
    from: new THREE.Vector3(),
    landing: null,
    backSeconds: 0,
    squash: 0,
    squashSpeed: 0,
    nudge: 0,
    nudgeX: 0,
    nudgeY: 0,
    spin: 0,
  };
}
