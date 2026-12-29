import * as THREE from "three";

import { Solid, toyMaterial } from "@/lib/game-kit/solid";

import type { Step } from "./rules";
import { LEVER, PACK, PHONE, POT, SUPPER } from "./stage";

// 소품: 주먹에 거는 국자·불 손잡이·젓가락, 냄비로 날아드는 재료, 전화, 다 끓인 그릇

/** 국자: 주먹 가운데에서 국자 머리까지의 길이(m) */
export const LADLE = 0.3;
/** 불 손잡이: 축에서 주먹이 쥐는 자리까지(m) */
export const GRIP = 0.21;
/** 젓가락: 주먹 가운데에서 끝까지(m) */
export const STICK = 0.17;
/** 주먹 뒤로 삐져나오는 자루의 길이(m) — 주먹(반지름 6cm 남짓) 밖으로 끝이 보여야 쥔 것으로 읽힌다 */
const TAIL = 0.085;
const UP = new THREE.Vector3(0, 1, 0);
/** 그릇의 크기(1 = 반지름 13cm) — 세 그릇이 좁은 화면에 나란히 들어온다 */
const BOWL = 0.85;
/** 저녁상: 먹을 때 상을 앞으로 당기는 거리, 상 가운데에서 앉는 자리까지(m) */
export const SUPPER_PULL = 0.45;
/** 상 가운데에서 앉는 자리까지(m) */
export const SEAT_BACK = 0.53;

/** 주먹에 거는 막대 모양의 것: 주먹 가운데가 원점이고 +y 가 끝 쪽이다 */
class Held {
  readonly root: THREE.Mesh;
  protected readonly material = toyMaterial();
  private readonly way = new THREE.Vector3();

  constructor(solid: Solid) {
    this.root = solid.mesh(this.material);
  }

  /** fist: 주먹 가운데(세계). toward: 끝이 향하는 곳(세계) — 자루가 주먹을 지나 그쪽으로 뻗는다 */
  hang(fist: THREE.Vector3, toward: THREE.Vector3) {
    this.way.copy(toward).sub(fist).normalize();
    this.root.position.copy(fist);
    this.root.quaternion.setFromUnitVectors(UP, this.way);
  }

  dispose() {
    this.root.geometry.dispose();
    this.material.dispose();
  }
}

/** 국자: 길이가 늘 같다 — 손이 냄비 위를 돌면 머리가 냄비 안에서 돈다 */
export class Ladle extends Held {
  constructor() {
    const whole = LADLE + TAIL,
      mid = (LADLE - TAIL) / 2,
      solid = new Solid()
        .tube(0.013, 0.013, whole, "#c48a5c", { at: [0, mid, 0] })
        .ball(0.02, "#c48a5c", { at: [0, -TAIL, 0] })
        .ball(0.05, "#d99a68", { at: [0, LADLE, 0], size: [1, 0.55, 1] });
    super(solid);
  }
}

/** 젓가락 한 벌과 거기 걸린 면 */
export class Sticks extends Held {
  /** 젓가락 끝에 늘어진 면 — 먹으면 짧아진다 */
  readonly noodles: THREE.Mesh;

  constructor() {
    const whole = STICK + TAIL,
      mid = (STICK - TAIL) / 2,
      solid = new Solid()
        .tube(0.006, 0.008, whole, "#8a5a3c", { at: [0.012, mid, 0] })
        .tube(0.006, 0.008, whole, "#8a5a3c", { at: [-0.012, mid, 0] });
    super(solid);
    const strands = new Solid();
    for (let index = 0; index < 4; index += 1) {
      const x = index * 0.012 - 0.018,
        long = 0.13 + (index % 2) * 0.03,
        half = -long / 2;
      strands.tube(0.007, 0.007, long, "#ffe08a", { at: [x, half, 0] });
    }
    this.noodles = strands.mesh(this.material);
  }

  /** 면을 젓가락 끝에 건다. left: 남은 면(1 = 다 있다, 0 = 다 먹었다) */
  dangle(left: number) {
    const reach = STICK - 0.015,
      tip = new THREE.Vector3(0, reach, 0);
    this.root.localToWorld(tip);
    this.noodles.position.copy(tip);
    const long = Math.max(0.02, left);
    this.noodles.scale.set(1, long, 1);
    this.noodles.visible = this.root.visible && left > 0.03;
  }

  override dispose() {
    super.dispose();
    this.noodles.geometry.dispose();
  }
}

/** 불 손잡이: 축은 받침에 꽂혀 있고, 막대는 쥔 주먹을 지나간다 */
export class Lever {
  readonly root: THREE.Mesh;
  private readonly material = toyMaterial();
  private readonly way = new THREE.Vector3();

  constructor() {
    const whole = GRIP + TAIL,
      mid = whole / 2;
    this.root = new Solid()
      .tube(0.016, 0.02, whole, "#3a3a44", { at: [0, mid, 0] })
      .ball(0.034, "#ff5a5a", { at: [0, whole, 0] })
      .ball(0.03, "#3a3a44", { at: [0, 0, 0] })
      .mesh(this.material);
    this.root.position.set(LEVER.x, LEVER.y, LEVER.z);
  }

  /** 막대가 주먹 가운데를 지나게 기울인다 */
  aim(fist: THREE.Vector3) {
    this.way.copy(fist).sub(this.root.position).normalize();
    this.root.quaternion.setFromUnitVectors(UP, this.way);
  }

  dispose() {
    this.root.geometry.dispose();
    this.material.dispose();
  }
}

type Drop = Exclude<Step, "boil"> | "dumpling";

/** 냄비로 날아드는 재료, 전화, 다 끓인 그릇들 */
export class Table {
  readonly root = new THREE.Group();
  private readonly material = toyMaterial();
  private readonly drops: Record<Drop, THREE.Mesh>;
  private readonly bowls: THREE.Mesh[] = [];
  private readonly supper = new THREE.Group();
  private readonly cushion: THREE.Mesh;
  private readonly screen: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private flying: THREE.Mesh | null = null;
  private flight = 1;
  private pace = 1;
  private shown = 0;
  private pop = 1;
  private ring = 0;
  private time = 0;

  constructor() {
    this.drops = {
      noodle: new Solid().box([0.16, 0.05, 0.16], "#ffe08a", {}, 0.02).mesh(this.material),
      soup: new Solid()
        .box([0.11, 0.012, 0.14], "#ff5a3c", {}, 0.005)
        .box([0.07, 0.014, 0.05], "#fff2a8", {}, 0.004)
        .mesh(this.material),
      egg: new Solid().ball(0.055, "#fff4e0", { size: [1, 1.25, 1] }).mesh(this.material),
      dumpling: new Solid()
        .ball(0.06, "#f4f8ff", { size: [1.25, 0.7, 0.8] })
        .tube(0.062, 0.062, 0.012, "#dfeaff", { at: [0, 0.03, 0], turn: [1.5708, 0, 0] })
        .mesh(this.material),
    };
    for (const drop of Object.values(this.drops)) {
      drop.visible = false;
      this.root.add(drop);
    }
    for (let index = 0; index < 3; index += 1) {
      const bowl = new Solid()
        .tube(0.13, 0.07, 0.09, "#ffffff", { at: [0, 0.045, 0] })
        .tube(0.118, 0.118, 0.012, "#ff7a3c", { at: [0, 0.086, 0] })
        .ring(0.06, 0.012, "#ffe08a", { at: [0, 0.094, 0], turn: [1.5708, 0, 0] })
        .ball(0.03, "#ffb52e", { at: [0.02, 0.1, 0.01], size: [1, 0.5, 1] })
        .mesh(this.material);
      const x = index * 0.27 - 0.27;
      bowl.position.set(x, SUPPER.y, 0);
      bowl.visible = false;
      this.bowls.push(bowl);
      this.supper.add(bowl);
    }
    const board = new Solid()
      .box([1.3, 0.05, 0.5], "#d9a273", { at: [0, 0.3, 0] }, 0.03)
      .box([1.1, 0.28, 0.36], "#c48a5c", { at: [0, 0.14, 0] }, 0.03)
      .mesh(this.material);
    this.cushion = new Solid()
      .ball(0.34, "#ff9aa2", { at: [0, 0.03, -SEAT_BACK], size: [1, 0.42, 1] })
      .mesh(this.material);
    this.cushion.visible = false;
    this.supper.add(board, this.cushion);
    this.supper.position.z = SUPPER.z;
    this.root.add(this.supper);
    const glass = new THREE.BoxGeometry(0.084, 0.004, 0.16),
      light = new THREE.MeshBasicMaterial({ color: "#46566a" });
    this.screen = new THREE.Mesh(glass, light);
    const glassY = PHONE.y + 0.012;
    this.screen.position.set(PHONE.x, glassY, PHONE.z);
    this.root.add(this.screen);
  }

  /** 재료가 봉지 쪽에서 냄비로 날아든다. seconds 뒤에 빠진다 */
  toss(drop: Drop, seconds: number) {
    if (this.flying) this.flying.visible = false;
    this.flying = this.drops[drop];
    this.flying.visible = true;
    this.flight = 0;
    this.pace = 1 / seconds;
  }

  /** 전화가 seconds 초 동안 울린다(화면이 켜지고 떤다) */
  buzz(seconds: number) {
    this.ring = seconds;
  }

  /** 다 끓인 그릇 수를 맞춘다. 새로 놓인 그릇은 통 튀며 나온다 */
  setBowls(count: number) {
    if (count > this.shown) this.pop = 0;
    this.shown = count;
    this.bowls.forEach((bowl, index) => (bowl.visible = index < count));
  }

  /** 가운데 그릇을 먹는 사람 앞으로 당긴다(저녁상) · 제자리로 */
  serve(isNear: boolean) {
    this.bowls[1].position.z = isNear ? -0.11 : 0;
  }

  /** 저녁상을 차린다: 상을 앞으로 당기고 방석을 편다 · 제자리로 */
  setSupper(isOn: boolean) {
    this.supper.position.z = isOn ? SUPPER.z + SUPPER_PULL : SUPPER.z;
    this.cushion.visible = isOn;
    if (!isOn) this.serve(false);
  }

  update(dt: number) {
    this.time += dt;
    this.fly(dt);
    const grown = this.pop + dt * 4;
    this.pop = Math.min(1, grown);
    const popArc = this.pop * Math.PI,
      swing = Math.sin(popArc) * 0.35,
      popped = (this.pop + swing) * BOWL,
      newest = this.bowls[this.shown - 1];
    this.bowls.forEach((bowl) => bowl.scale.setScalar(BOWL));
    if (newest) newest.scale.setScalar(popped);
    const left = this.ring - dt;
    this.ring = Math.max(0, left);
    const isRinging = this.ring > 0,
      shiverPhase = this.time * 70,
      shiver = isRinging ? Math.sin(shiverPhase) * 0.012 : 0,
      glow = isRinging ? "#d2f074" : "#46566a";
    this.screen.material.color.set(glow);
    this.screen.position.x = PHONE.x + shiver;
  }

  dispose() {
    this.root.traverse((node) => {
      if (node instanceof THREE.Mesh) node.geometry.dispose();
    });
    this.screen.material.dispose();
    this.material.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  private fly(dt: number) {
    const drop = this.flying;
    if (!drop) return;
    this.flight += dt * this.pace;
    const share = Math.min(1, this.flight),
      bend = share * Math.PI,
      arc = Math.sin(bend) * 0.3,
      land = POT.y + 0.16,
      x = PACK.x + (POT.x - PACK.x) * share,
      y = PACK.y + 0.1 + (land - PACK.y - 0.1) * share + arc,
      z = PACK.z + (POT.z - PACK.z) * share,
      spin = share * 5;
    drop.position.set(x, y, z);
    drop.rotation.set(spin, spin, 0);
    if (share < 1) return;
    drop.visible = false;
    this.flying = null;
  }
}
