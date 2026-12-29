import * as THREE from "three";

import { Solid, toyMaterial } from "@/lib/game-kit/solid";

import type { Step } from "./rules";
import { DIAL, PACK, PHONE, POT, SUPPER } from "./stage";

// 소품: 가스레인지 앞면의 불 다이얼, 냄비로 날아드는 재료, 전화, 다 끓인 그릇과 후루룩 올라오는 면.
// 아바타의 손에 쥐여 주는 것은 없다 — 손은 손가락이 보이는 그대로 편 채로 둔다

const DOWN = new THREE.Vector3(0, -1, 0);
/** 그릇의 크기(1 = 반지름 13cm) — 세 그릇이 좁은 화면에 나란히 들어온다 */
const BOWL = 0.85;
/** 저녁상: 먹을 때 상을 앞으로 당기는 거리, 상 가운데에서 앉는 자리까지(m) */
export const SUPPER_PULL = 0.45;
/** 상 가운데에서 앉는 자리까지(m) */
export const SEAT_BACK = 0.53;
/** 저녁상에서 먹는 그릇을 사람 쪽으로 당기는 거리, 옆의 두 그릇을 비켜 놓는 거리(m) — 그 사이에 편 두 손을 얹는다 */
export const BOWL_NEAR = 0.11;
const BOWL_GAP = 0.27,
  BOWL_ASIDE = 0.34,
  BOWL_FAR = 0.11;
/** 후루룩 올라오는 면 가닥의 수, 그릇에서 오르는 김 덩이의 수 */
const STRANDS = 5,
  WISPS = 5;
/** 다이얼이 도는 폭(rad): 약한 불 · 센 불 */
const DIAL_WEAK = 0.95,
  DIAL_STRONG = -0.95;

/** 불 다이얼: 가스레인지 앞면에 붙어 혼자 돈다(누르면 센 불 쪽으로) */
export class Dial {
  readonly root: THREE.Mesh;
  private readonly material = toyMaterial();

  constructor() {
    this.root = new Solid()
      .tube(0.062, 0.07, 0.04, "#fff4e0", { turn: [1.5708, 0, 0] })
      .box([0.022, 0.07, 0.018], "#ff5a3c", { at: [0, 0.028, 0.022] }, 0.006)
      .mesh(this.material);
    this.root.position.set(DIAL.x, DIAL.y, DIAL.z);
  }

  /** fire: 불의 세기(0 = 약한 불, 1 = 센 불) */
  turn(fire: number) {
    this.root.rotation.z = DIAL_WEAK + (DIAL_STRONG - DIAL_WEAK) * fire;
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
  private readonly strands: THREE.Mesh;
  private readonly wisps: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[] = [];
  private isSupper = false;
  private readonly bowlAt = new THREE.Vector3();
  private readonly way = new THREE.Vector3();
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
      const x = (index - 1) * BOWL_GAP;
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
    this.strands = this.buildStrands();
    this.strands.visible = false;
    this.root.add(this.strands);
    this.buildWisps();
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

  /** 가운데 그릇을 먹는 사람 앞으로 당기고 옆의 두 그릇은 비켜 놓는다(저녁상) · 제자리로 */
  serve(isNear: boolean) {
    const aside = isNear ? BOWL_ASIDE : BOWL_GAP;
    const far = isNear ? BOWL_FAR : 0;
    this.bowls[0].position.set(-aside, SUPPER.y, far);
    this.bowls[1].position.z = isNear ? -BOWL_NEAR : 0;
    this.bowls[2].position.set(aside, SUPPER.y, far);
  }

  /** 면이 그릇에서 입(mouth, 세계)으로 올라온다. left: 아직 안 빨려 든 몫(1 = 그릇까지 닿는다, 0 = 다 먹었다) */
  slurp(mouth: THREE.Vector3, left: number) {
    this.strands.visible = left > 0.03;
    if (!this.strands.visible) return;
    this.bowls[1].getWorldPosition(this.bowlAt);
    this.bowlAt.y += 0.07;
    this.way.copy(this.bowlAt).sub(mouth);
    const long = this.way.length() * left;
    this.way.normalize();
    this.strands.position.copy(mouth);
    this.strands.quaternion.setFromUnitVectors(DOWN, this.way);
    // 가닥들이 후루룩 떨린다
    const quiverPhase = this.time * 26,
      quiver = 1 + Math.sin(quiverPhase) * 0.22;
    this.strands.scale.set(quiver, long, 1);
  }

  /** 저녁상을 차린다: 상을 앞으로 당기고 방석을 편다 · 제자리로 */
  setSupper(isOn: boolean) {
    this.supper.position.z = isOn ? SUPPER.z + SUPPER_PULL : SUPPER.z;
    this.cushion.visible = isOn;
    this.isSupper = isOn;
    this.screen.visible = !isOn;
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
    this.waft();
  }

  dispose() {
    this.root.traverse((node) => {
      if (node instanceof THREE.Mesh) node.geometry.dispose();
    });
    this.screen.material.dispose();
    for (const wisp of this.wisps) wisp.material.dispose();
    this.material.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  // 후루룩 올라오는 면: 원점이 입이고 -y 로 1m 늘어져 있다(길이는 그때그때 맞춘다). 가닥마다 다르게 휜다
  private buildStrands(): THREE.Mesh {
    const strands = new Solid();
    for (let index = 0; index < STRANDS; index += 1) {
      const points: THREE.Vector3[] = [],
        side = index - (STRANDS - 1) / 2,
        swing = 0.012 + (index % 3) * 0.006;
      for (let knot = 0; knot <= 8; knot += 1) {
        const along = knot / 8,
          curl = along * (5 + index * 1.3) + index * 1.7,
          // 입에서는 모이고 그릇 쪽으로 갈수록 벌어지며 구불거린다
          spread = side * (0.006 + along * 0.012),
          twist = curl * 0.8,
          x = spread + Math.sin(curl) * swing * along,
          z = Math.cos(twist) * swing * along * 0.8;
        const point = new THREE.Vector3(x, -along, z);
        points.push(point);
      }
      const curve = new THREE.CatmullRomCurve3(points),
        tube = new THREE.TubeGeometry(curve, 24, 0.0065, 6);
      strands.add(tube, "#ffe08a", {});
    }
    return strands.mesh(this.material);
  }

  // 그릇에서 오르는 김(저녁상에서만 보인다)
  private buildWisps() {
    const puff = new THREE.SphereGeometry(0.03, 10, 8);
    for (let index = 0; index < WISPS; index += 1) {
      const paint = new THREE.MeshBasicMaterial({
          color: "#ffffff",
          transparent: true,
          depthWrite: false,
        }),
        wisp = new THREE.Mesh(puff, paint);
      wisp.visible = false;
      this.wisps.push(wisp);
      this.root.add(wisp);
    }
  }

  // 김이 먹는 그릇 위로 흔들리며 오른다
  private waft() {
    this.bowls[1].getWorldPosition(this.bowlAt);
    this.wisps.forEach((wisp, index) => {
      const drift = (this.time * 0.45 + index / WISPS) % 1,
        swayPhase = this.time * 1.8 + index * 2.1,
        x = this.bowlAt.x + Math.sin(swayPhase) * 0.035 + (index - 2) * 0.018,
        y = this.bowlAt.y + 0.1 + drift * 0.24,
        z = this.bowlAt.z + (index % 2) * 0.03 - 0.03,
        size = 0.55 + drift * 0.9,
        arc = drift * Math.PI;
      wisp.visible = this.isSupper;
      wisp.position.set(x, y, z);
      wisp.scale.setScalar(size);
      wisp.material.opacity = Math.sin(arc) * 0.42;
    });
  }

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
