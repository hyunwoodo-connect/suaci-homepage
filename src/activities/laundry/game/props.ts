import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

import { toyCat } from "@/lib/game-kit/critters";
import { Solid, toyMaterial } from "@/lib/game-kit/solid";

import { CLOSET } from "./closet";
import type { Bump } from "./rules";
import { PILE } from "./rules";

// 소품: 바구니와 갠 빨래 더미, 길에 놓인 장난감과 고양이

/** 빨래 바구니(m): 너비·깊이, 손잡이 줄(두 주먹을 잇는 선)에서 바닥까지·테두리까지 */
const BASKET = { wide: 0.4, deep: 0.34, floor: 0.085, rim: 0.03 } as const;
/** 바구니 가운데에서 손잡이(주먹)까지(m) */
export const GRIP = 0.265;
/** 손잡이 줄에서 더미의 밑(깔개 위)까지(m) */
export const PILE_LIFT = 0.034;
/** 갠 빨래 한 장(m) */
const SHEET = { wide: 0.3, thick: 0.045, deep: 0.25 } as const;
/** 내려놓은 바구니의 손잡이 줄 높이(m) */
const ON_FLOOR = 0.115;
const COLORS = [
  "#ffffff",
  "#ffd6e0",
  "#bfe3ff",
  "#fff2a8",
  "#c9f0c0",
  "#ffc9a8",
  "#e0d0ff",
  "#ffb3c7",
] as const;
/** 줄무늬·띠의 색 */
const TRIMS = ["#ff8fa3", "#7fb8f0", "#f5b93a", "#7ccf8a", "#b79cf2"] as const;
/** 탑이 휘는 정도: 위로 갈수록 더 기운다 */
const BEND = { base: 0.4, shear: 0.035 } as const;
/** 길에서 비켜난 것이 가 있는 자리(x, m)와, 어둠 속 반짝임(작고 둥근 불빛)이 얹히는 높이(장난감의 머리 위·고양이의 머리 위 — 허공에 뜨지 않고 물건에 붙는다)·반지름(m) */
const ASIDE = 1.08,
  GLINT_Y = { toy: 0.22, cat: 0.4 } as const,
  GLINT_SIZE = 0.05;
/** 받은 고양이 모델의 키(m) */
const CAT_TALL = 0.4;
/** 엎은 빨래가 흩어지는 네 갈래의 빠르기(m/s): 옆으로(out, 위 장일수록 far 만큼 더) · 카메라 쪽으로(back).
 * 뒤로는 가지 않는다(바구니가 몸 앞에 있어서, 뒤로 날면 몸을 지나간다) */
const SPILL = [
  { out: 0.22, far: 0.08, back: 1.2 },
  { out: 0.6, far: 0.12, back: 0.35 },
  { out: -0.25, far: -0.08, back: 1.7 },
  { out: -0.6, far: -0.12, back: 0.6 },
] as const;
/** 선반의 두 줄: 안쪽 줄에 처음 세 더미, 앞줄에 나머지 */
const BACK_ROW = 3;

/** 빨래 한 장 */
interface Sheet {
  mesh: THREE.Mesh;
  /** 삐뚤게 놓인 정도(rad) */
  askew: number;
  /** 흩어졌을 때의 빠르기와 도는 빠르기 */
  speed: THREE.Vector3;
  roll: number;
}

/** 바구니와 갠 빨래: 바구니는 두 주먹에 걸리고, 더미는 그 안에 서 있다가 선반으로 밀려 들어가 쌓인다 */
export class Tower {
  readonly root = new THREE.Group();
  private readonly carrier = new THREE.Group();
  private readonly handles: THREE.Mesh[] = [];
  private readonly piles: Sheet[][] = [];
  private readonly wicker = toyMaterial();
  private readonly cloth = toyMaterial(0.85);
  private readonly shelved: number[] = [];
  private readonly spot = new THREE.Vector3();
  private readonly from = new THREE.Vector3();
  private readonly axis = new THREE.Vector3();
  private readonly up = new THREE.Vector3();
  private readonly front = new THREE.Vector3();
  private readonly frame = new THREE.Matrix4();
  private readonly turn = new THREE.Quaternion();
  private readonly square = new THREE.Quaternion();
  private readonly angles = new THREE.Euler();
  private trip = 0;

  constructor() {
    PILE.forEach((count, trip) => {
      const pile: Sheet[] = [];
      for (let i = 0; i < count; i += 1) {
        const sheet = this.fold(trip, i);
        pile.push(sheet);
        this.root.add(sheet.mesh);
      }
      this.piles.push(pile);
    });
    const basket = this.buildBasket();
    this.carrier.add(basket);
    for (const side of [1, -1]) {
      const handle = this.buildHandle();
      handle.rotation.y = side > 0 ? 0 : Math.PI;
      this.handles.push(handle);
      this.carrier.add(handle);
    }
    this.root.add(this.carrier);
    const quarter = Math.PI / 2;
    this.angles.set(0, quarter, 0);
    this.square.setFromEuler(this.angles);
  }

  /** 이번 탑을 바구니에 담는다. isFresh: 선반을 비우고 시작한다(새 판, 목표 없이 놀 때) */
  take(trip: number, isFresh: boolean) {
    if (isFresh) this.shelved.length = 0;
    else if (!this.shelved.includes(this.trip)) this.shelved.push(this.trip);
    this.trip = trip;
    this.piles.forEach((pile, at) => {
      const isShown = at === trip || this.shelved.includes(at);
      for (const sheet of pile) sheet.mesh.visible = isShown;
    });
  }

  /** 바구니를 두 주먹에 건다: 손잡이 막대가 두 주먹의 가운데(세계 자리)를 지난다 */
  hang(left: THREE.Vector3, right: THREE.Vector3) {
    const { carrier, axis, up, front } = this;
    axis.copy(left).sub(right);
    const span = axis.length();
    if (span < 1e-4) return;
    axis.divideScalar(span);
    up.set(0, 1, 0);
    const rise = up.dot(axis);
    up.addScaledVector(axis, -rise).normalize();
    front.crossVectors(axis, up);
    this.frame.makeBasis(axis, up, front);
    carrier.quaternion.setFromRotationMatrix(this.frame);
    carrier.position.copy(left).add(right).multiplyScalar(0.5);
    const half = span / 2;
    this.handles[0].position.x = half;
    this.handles[1].position.x = -half;
    carrier.updateMatrixWorld(true);
  }

  /** 손을 놓았다: 바구니가 그 자리에서 바닥으로 내려앉는다 */
  settle(dt: number) {
    const { carrier } = this;
    const lower = carrier.position.y - dt * 1.8;
    carrier.position.y = Math.max(ON_FLOOR, lower);
    this.angles.setFromQuaternion(carrier.quaternion, "YXZ");
    this.angles.set(0, this.angles.y, 0, "YXZ");
    this.turn.setFromEuler(this.angles);
    const step = dt * 10,
      ease = Math.min(1, step);
    carrier.quaternion.slerp(this.turn, ease);
    carrier.updateMatrixWorld(true);
  }

  /** 바구니 안에 lean 만큼 기운 탑을 세운다. alarm: 넘어가기 직전의 떨림(0..1) */
  carry(lean: number, time: number, alarm: number) {
    const pile = this.piles[this.trip];
    const last = pile.length - 1,
      top = Math.max(1, last);
    // 한 장씩 아래 장의 윗면에 얹는다(위로 갈수록 더 기울고 기운 쪽으로 조금씩 미끄러진다) — 낱장 사이가 뜨지 않는다
    let x = 0,
      y = PILE_LIFT,
      below = lean * BEND.base;
    pile.forEach((sheet, i) => {
      const rise = i / top,
        angle = lean * (BEND.base + (1 - BEND.base) * rise),
        mid = (below + angle) / 2,
        gap = i === 0 ? SHEET.thick / 2 : SHEET.thick,
        shear = i === 0 ? 0 : lean * BEND.shear,
        phase = time * 38 + i * 1.7,
        shiver = Math.sin(phase) * 0.006 * alarm * rise;
      x += Math.sin(mid) * gap + Math.cos(mid) * shear;
      y += Math.cos(mid) * gap - Math.sin(mid) * shear;
      below = angle;
      const slide = x + shiver;
      this.spot.set(slide, y, 0);
      this.carrier.localToWorld(this.spot);
      sheet.mesh.position.copy(this.spot);
      this.angles.set(0, sheet.askew, -angle);
      this.turn.setFromEuler(this.angles);
      sheet.mesh.quaternion.copy(this.carrier.quaternion).multiply(this.turn);
    });
  }

  /** 이 탑이 선반에서 놓일 자리(더미의 밑, 세계 자리) — 같은 줄에 먼저 넣은 더미 위에 쌓인다 */
  slot(trip: number, out: THREE.Vector3): THREE.Vector3 {
    const isBack = trip < BACK_ROW;
    let below = 0;
    for (const other of this.shelved)
      if (other !== trip && other < BACK_ROW === isBack) below += PILE[other];
    const x = isBack ? CLOSET.back : CLOSET.front,
      y = CLOSET.board + below * SHEET.thick;
    return out.set(x, y, CLOSET.z);
  }

  /** 선반에 넣는다: share(0..1) 만큼 더미째 바구니에서 선반의 자리로 미끄러져 들어간다 */
  stow(share: number) {
    const pile = this.piles[this.trip];
    const eased = share * share * (3 - 2 * share);
    this.from.set(0, PILE_LIFT, 0);
    this.carrier.localToWorld(this.from);
    this.slot(this.trip, this.spot);
    this.from.lerp(this.spot, eased);
    this.turn.copy(this.carrier.quaternion).slerp(this.square, eased);
    pile.forEach((sheet, i) => {
      const y = this.from.y + i * SHEET.thick + SHEET.thick / 2;
      sheet.mesh.position.set(this.from.x, y, this.from.z);
      this.angles.set(0, sheet.askew, 0);
      sheet.mesh.quaternion.setFromEuler(this.angles).premultiply(this.turn);
    });
  }

  /** 엎었다: 기운 쪽으로 쏟아진다 — 모든 장이 화면 안(아바타 옆·앞 바닥)에 떨어져 탑의 장 수 그대로 보인다 */
  scatter(lean: number) {
    const way = Math.sign(lean) || 1,
      pile = this.piles[this.trip];
    pile.forEach((sheet, i) => {
      // 네 갈래로 흩어진다: 발 앞 두 곳과 양옆(좁은 화면에서도 다 보이는 자리)
      const rise = (i + 1) / pile.length,
        lane = SPILL[i % SPILL.length],
        out = way * (lane.out + rise * lane.far),
        up = 1 + rise * 1.2,
        back = lane.back;
      sheet.speed.set(out, up, back);
      sheet.roll = way * (2 + i);
    });
  }

  /** 흩어진 빨래가 날아가 바닥에 떨어진다 */
  fly(dt: number) {
    const low = SHEET.thick / 2;
    for (const sheet of this.piles[this.trip]) {
      const { mesh, speed } = sheet;
      if (mesh.position.y <= low && speed.y <= 0) continue;
      speed.y -= 9 * dt;
      mesh.position.addScaledVector(speed, dt);
      const rolled = -sheet.roll * dt;
      mesh.rotateZ(rolled);
      if (mesh.position.y > low) continue;
      mesh.position.y = low;
      const lying = sheet.askew * 9;
      mesh.rotation.set(0, lying, 0);
      speed.set(0, 0, 0);
    }
  }

  /** 다시 갠다: progress(0..1) 동안 한 장씩 바구니로 돌아온다 */
  gather(progress: number) {
    const pile = this.piles[this.trip];
    pile.forEach((sheet, i) => {
      const { mesh } = sheet;
      const from = i / pile.length,
        turn = (progress - from) * pile.length,
        share = THREE.MathUtils.clamp(turn, 0, 1);
      if (share <= 0) return;
      const arc = share * Math.PI,
        hop = Math.sin(arc) * 0.07,
        y = PILE_LIFT + i * SHEET.thick + SHEET.thick / 2;
      this.spot.set(0, y, 0);
      this.carrier.localToWorld(this.spot);
      mesh.position.lerp(this.spot, share);
      mesh.position.y += hop * (1 - share);
      this.angles.set(0, sheet.askew, 0);
      this.turn.setFromEuler(this.angles).premultiply(this.carrier.quaternion);
      mesh.quaternion.slerp(this.turn, share);
    });
  }

  dispose() {
    this.root.traverse((node) => {
      if (node instanceof THREE.Mesh) node.geometry.dispose();
    });
    this.wicker.dispose();
    this.cloth.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  // 갠 빨래 한 장: 반으로 접은 두 겹(앞은 둥글게 말린 접힌 선), 몇 장은 줄무늬나 띠가 있다
  private fold(trip: number, i: number): Sheet {
    const seed = trip * 7 + i * 3,
      color = COLORS[seed % COLORS.length],
      trim = TRIMS[(seed + trip) % TRIMS.length],
      kind = (trip + i * 2) % 4;
    const { wide, thick, deep } = SHEET;
    const layer = thick * 0.54,
      round = thick * 0.25,
      lift = thick * 0.24,
      inner = deep - thick,
      back = -thick / 2,
      spine = deep / 2 - thick / 2,
      shade = new THREE.Color(color).multiplyScalar(0.93),
      under = `#${shade.getHexString()}`;
    const solid = new Solid();
    const upperWide = wide * 0.97,
      rollWide = wide * 0.985,
      rollThick = thick / 2,
      quarter = Math.PI / 2;
    const lowerSlab = new RoundedBoxGeometry(wide, layer, inner, 3, round),
      upperSlab = new RoundedBoxGeometry(upperWide, layer, inner, 3, round),
      roll = new THREE.CylinderGeometry(rollThick, rollThick, rollWide, 14);
    solid
      .add(lowerSlab, under, { at: [0, -lift, back] })
      .add(upperSlab, color, { at: [0, lift, back] })
      .add(roll, color, { at: [0, 0, spine], turn: [0, 0, quarter] });
    const band = thick * 1.03,
      long = deep * 0.995;
    if (kind === 1)
      for (const x of [-0.09, -0.05, 0.05, 0.09])
        solid.box([0.018, band, long], trim, { at: [x, 0, 0] }, round);
    if (kind === 3) solid.box([0.07, band, long], trim, { at: [0, 0, 0] }, round);
    const mesh = solid.mesh(this.cloth);
    mesh.visible = false;
    const wobble = ((seed * 5) % 7) - 3,
      askew = wobble * 0.022,
      narrow = 1 - ((seed * 3) % 4) * 0.02;
    mesh.scale.set(narrow, 1, 1);
    const speed = new THREE.Vector3();
    return { mesh, askew, speed, roll: 0 };
  }

  // 빨래 바구니: 원점은 손잡이 줄의 가운데. 깔개가 테두리까지 차 있어 더미가 테두리 위로 미끄러져 나간다
  private buildBasket(): THREE.Mesh {
    const { wide, deep, floor, rim } = BASKET;
    const side = wide / 2,
      front = deep / 2,
      tall = floor + rim,
      wallY = (rim - floor) / 2,
      inner = wide - 0.03,
      innerDeep = deep - 0.03,
      linerTall = tall + 0.003,
      linerY = wallY + 0.002,
      baseY = -floor - 0.012;
    return new Solid()
      .box([wide, 0.03, deep], "#e9c08a", { at: [0, baseY, 0] }, 0.012)
      .box([inner, linerTall, innerDeep], "#fff4e0", { at: [0, linerY, 0] }, 0.012)
      .box([wide, tall, 0.03], "#f3d3a4", { at: [0, wallY, front] }, 0.012)
      .box([wide, tall, 0.03], "#f3d3a4", { at: [0, wallY, -front] }, 0.012)
      .box([0.03, tall, deep], "#f3d3a4", { at: [side, wallY, 0] }, 0.012)
      .box([0.03, tall, deep], "#f3d3a4", { at: [-side, wallY, 0] }, 0.012)
      .mesh(this.wicker);
  }

  // 손잡이 하나(+x 쪽): 주먹을 지나는 앞뒤 막대와, 바구니 벽까지 이어지는 두 팔. 원점이 주먹의 가운데다
  private buildHandle(): THREE.Mesh {
    const arm = GRIP - BASKET.wide / 2 + 0.03,
      armX = -arm / 2 + 0.008;
    return new Solid()
      .box([0.024, 0.024, 0.19], "#d99a6c", { at: [0, 0, 0] }, 0.011)
      .box([arm, 0.022, 0.024], "#d99a6c", { at: [armX, 0, 0.083] }, 0.01)
      .box([arm, 0.022, 0.024], "#d99a6c", { at: [armX, 0, -0.083] }, 0.01)
      .mesh(this.wicker);
  }
}

/** 길에 놓인 것 하나(장난감이나 고양이) */
interface Thing {
  root: THREE.Object3D;
  bump: Bump | null;
  /** 걸린 뒤 지난 시간(초). 아직이면 -1 */
  hit: number;
  /** 살살 지나가 비킨 것인가(걸려서 튕긴 것이 아니라) */
  isSoft: boolean;
  /** 엎은 자리에서 벽 쪽으로 비켜난 정도(0..1)와, 비켜나는 중인가 */
  aside: number;
  isShooed: boolean;
  /** 어둠 속에서 이것의 자리를 알리는 반짝임 */
  glint: THREE.Mesh;
  /** 반짝임이 얹히는 높이(m) */
  glintY: number;
}

/** 길에 놓인 것들: 탑마다 다시 놓는다 */
export class Things {
  readonly root = new THREE.Group();
  private readonly material = toyMaterial();
  private readonly toys: Thing[] = [];
  private readonly cats: Thing[] = [];
  /** 복도를 가로질러 오가는 고양이(3번째 탑) */
  private readonly stroller: Thing;
  private readonly glow = new THREE.MeshBasicMaterial({ color: "#fff6b0" });
  private readonly twinkle = new THREE.SphereGeometry(GLINT_SIZE, 14, 10);
  private catModel: THREE.Group | null = null;
  private strollAt = 0;
  private strollWay = 1;

  constructor() {
    for (let i = 0; i < 2; i += 1) {
      const duck = this.duck(),
        sitter = new THREE.Group(),
        plain = toyCat(this.material);
      sitter.add(plain);
      const toy = this.thing(duck, GLINT_Y.toy),
        cat = this.thing(sitter, GLINT_Y.cat);
      this.toys.push(toy);
      this.cats.push(cat);
    }
    const walker = new THREE.Group(),
      ginger = toyCat(this.material, "#e8a15a");
    walker.add(ginger);
    this.stroller = this.thing(walker, GLINT_Y.cat);
  }

  /** 빚은 고양이 모델을 받았다: 도형으로 세운 고양이 셋을 그 모델로 바꾼다(발이 바닥에, 몸 가운데가 제자리에 오게 맞춘다) */
  wearCats(model: THREE.Group) {
    const box = new THREE.Box3().setFromObject(model),
      size = new THREE.Vector3(),
      middle = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(middle);
    const scale = CAT_TALL / size.y;
    model.position.set(-middle.x, -box.min.y, -middle.z).multiplyScalar(scale);
    model.scale.setScalar(scale);
    model.traverse((part) => {
      part.castShadow = true;
    });
    this.catModel = model;
    for (const thing of [...this.cats, this.stroller]) {
      const old = thing.root.children[0];
      if (old instanceof THREE.Mesh) old.geometry.dispose();
      const cat = model.clone();
      thing.root.clear();
      thing.root.add(cat);
    }
  }

  /** 이번 탑의 길에 놓는다. from: 다시 든 자리(m) — 그보다 뒤에 있는 것은 이미 비켜나 있다 */
  lay(bumps: readonly Bump[], from = 0) {
    for (const thing of this.all()) {
      thing.bump = null;
      thing.hit = -1;
      thing.aside = 0;
      thing.isShooed = false;
      thing.root.visible = false;
    }
    let toy = 0,
      cat = 0;
    for (const bump of bumps) {
      const pool = bump.kind === "toy" ? this.toys : this.cats,
        index = bump.kind === "toy" ? toy : cat,
        thing = bump.kind === "stroll" ? this.stroller : pool[index];
      if (bump.kind === "toy") toy += 1;
      else if (bump.kind === "cat") cat += 1;
      if (!thing) continue;
      thing.bump = bump;
      thing.root.visible = true;
      if (bump.at >= from) continue;
      thing.hit = 9;
      thing.isSoft = true;
      thing.aside = 1;
      thing.isShooed = true;
    }
  }

  /** 걸렸다 */
  hit(bump: Pick<Bump, "kind" | "side">, dist: number, isSoft = false) {
    const pool =
      bump.kind === "toy" ? this.toys : bump.kind === "cat" ? this.cats : [this.stroller];
    const thing = pool.find((one) => one.bump && one.hit < 0 && one.bump.at <= dist + 0.01);
    if (!thing) return;
    thing.hit = 0;
    thing.isSoft = isSoft;
  }

  /** 엎었다: 그 자리(dist m) 둘레에 있던 것들이 벽 쪽으로 비켜난다(주저앉은 다리 사이에 남지 않게) */
  shoo(dist: number) {
    for (const thing of this.all()) {
      if (!thing.bump) continue;
      const ahead = thing.bump.at + 0.35 - dist;
      if (Math.abs(ahead) < 1.5) thing.isShooed = true;
    }
  }

  /** 어둠 속(dark 0..1)에서는 길에 놓인 것들이 반짝임으로 보인다 */
  glint(dark: number, time: number) {
    this.all().forEach((thing, i) => {
      const { glint, root, glintY } = thing;
      glint.visible = root.visible && dark > 0.05;
      if (!glint.visible) return;
      const phase = time * 5 + i * 1.9,
        pulse = 0.75 + Math.sin(phase) * 0.25,
        size = dark * pulse,
        y = root.position.y + glintY;
      glint.position.set(root.position.x, y, root.position.z);
      glint.scale.setScalar(size);
    });
  }

  /** 길 위의 것들은 발보다 조금 앞에 있다가, 발이 닿기 전에 옆으로 비킨다 — 다리를 지나가지 않는다.
   * strollX: 오가는 고양이가 지금 있는 자리(x, m) */
  update(dt: number, time: number, strollX = 0) {
    for (const thing of this.all()) {
      const step = thing.isShooed ? dt * 3.5 : 0,
        aside = thing.aside + step;
      thing.aside = Math.min(1, aside);
    }
    this.stroll(dt, time, strollX);
    for (const thing of this.toys) {
      const { bump, root } = thing;
      if (!bump) continue;
      if (thing.hit >= 0) thing.hit += dt;
      // 장난감: 걸리면 옆으로 굴러가고, 살살 지나가면 발끝에 밀려 조금 비킨다
      const kicked = Math.max(0, thing.hit),
        rolled = kicked * 2.2,
        roll = Math.min(1, rolled),
        arc = roll * Math.PI,
        far = thing.isSoft ? 0.3 : 0.9,
        hop = thing.isSoft ? 0 : Math.sin(arc) * 0.3,
        onPath = bump.side * (0.2 + roll * far),
        gone = bump.side * ASIDE,
        x = THREE.MathUtils.lerp(onPath, gone, thing.aside),
        z = bump.at + 0.32 + roll * 0.3,
        spin = thing.isSoft ? 0.6 : 5,
        yaw = bump.side * 0.6 + roll * spin,
        tumble = thing.isSoft ? 0 : roll * 4 * bump.side;
      root.position.set(x, hop, z);
      root.rotation.set(0, yaw, tumble);
    }
    for (const thing of this.cats) {
      const { bump, root } = thing;
      if (!bump) continue;
      if (thing.hit >= 0) thing.hit += dt;
      // 고양이: 길 가운데 앉아 있다가, 걸리면 펄쩍 뛰어 비키고 살살 오면 어슬렁 비킨다
      const moved = Math.max(0, thing.hit),
        pace = thing.isSoft ? 1.6 : 3.2,
        gone = moved * pace,
        away = Math.min(1, gone),
        arc = away * Math.PI,
        leap = thing.isSoft ? 0 : Math.sin(arc) * 0.28,
        trotPhase = time * 14,
        isWalking = away > 0 && away < 1,
        paw = Math.sin(trotPhase),
        trot = isWalking ? Math.abs(paw) * 0.03 : 0,
        onPath = bump.side * (0.12 + away * 0.9),
        wall = bump.side * ASIDE,
        x = THREE.MathUtils.lerp(onPath, wall, thing.aside),
        y = leap + trot,
        z = bump.at + 0.4,
        quarter = Math.PI / 2;
      root.position.set(x, y, z);
      root.rotation.y = bump.side * quarter * away;
    }
  }

  dispose() {
    this.root.traverse((node) => {
      if (node instanceof THREE.Mesh) node.geometry.dispose();
    });
    this.material.dispose();
    this.glow.dispose();
    this.catModel?.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return;
      const material = node.material as THREE.MeshStandardMaterial;
      material.map?.dispose();
      material.dispose();
    });
  }

  /* ─── 내부 ─────────────────────────── */

  private all(): Thing[] {
    return [...this.toys, ...this.cats, this.stroller];
  }

  private thing(root: THREE.Object3D, glintY: number): Thing {
    const glint = new THREE.Mesh(this.twinkle, this.glow);
    glint.visible = false;
    root.visible = false;
    this.root.add(root, glint);
    return { root, bump: null, hit: -1, isSoft: false, aside: 0, isShooed: false, glint, glintY };
  }

  // 오가는 고양이: 판정이 말하는 자리(x)를 총총 걸어 오간다. 내가 지나가면(걸렸든 비켰든) 가던 쪽 벽으로 가서 다리에 닿지 않는다
  private stroll(dt: number, time: number, strollX: number) {
    const thing = this.stroller,
      { bump, root } = thing;
    if (!bump) return;
    if (thing.hit >= 0) thing.hit += dt;
    const isGone = thing.hit >= 0 || thing.isShooed,
      before = this.strollAt;
    if (!isGone) this.strollAt = strollX;
    else {
      const side = Math.abs(before) < 0.05 ? this.strollWay : Math.sign(before),
        wall = side * ASIDE,
        left = wall - before,
        stride = dt * 2.6,
        move = THREE.MathUtils.clamp(left, -stride, stride);
      this.strollAt = before + move;
    }
    const moved = this.strollAt - before;
    if (Math.abs(moved) > 1e-4) this.strollWay = Math.sign(moved);
    const isWalking = Math.abs(moved) > 1e-4,
      trotPhase = time * 14,
      paw = Math.sin(trotPhase),
      trot = isWalking ? Math.abs(paw) * 0.03 : 0,
      jump = Math.max(0, thing.hit) * 3.2,
      air = Math.min(1, jump),
      arc = air * Math.PI,
      leap = thing.isSoft ? 0 : Math.sin(arc) * 0.28,
      y = trot + leap,
      z = bump.at + 0.4,
      quarter = Math.PI / 2;
    root.position.set(this.strollAt, y, z);
    root.rotation.y = isWalking ? this.strollWay * quarter : 0;
  }

  private duck(): THREE.Object3D {
    return new Solid()
      .ball(0.09, "#ffd23f", { at: [0, 0.09, 0], size: [1.1, 0.9, 1.3] })
      .ball(0.06, "#ffd23f", { at: [0, 0.2, 0.07] })
      .box([0.05, 0.02, 0.06], "#ff7a3d", { at: [0, 0.19, 0.14] }, 0.008)
      .ball(0.012, "#3a2a20", { at: [0.03, 0.22, 0.11] })
      .ball(0.012, "#3a2a20", { at: [-0.03, 0.22, 0.11] })
      .mesh(this.material);
  }
}
