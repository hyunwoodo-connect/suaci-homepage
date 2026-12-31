import * as THREE from "three";

import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import type { Hero } from "./hero";
import { seatsOf } from "./hug";
import type { Machine } from "./machine";
import type { PlushShop } from "./plush";
import type { Crane, Toy } from "./rules";
import { CHUTE, FIELD, HALF, HIGH, reachOf } from "./rules";
import { SHELF, TRAY } from "./tray";

// 인형이 있는 곳을 규칙대로 그린다: 더미 위 · 품 안 · 떨어지는 중 · 고양이 품 · 뽑은 인형 칸.
// 규칙이 놓은 자리로 메시가 따라간다 — 어디로도 가지 않게 된 인형은 더미 속으로 굴러 사라진다

/** 더미 위 인형의 가운데 높이(m) */
const FLOOR = 0.6;
/** 앞줄과 뒷줄의 z · 뒷줄이 높은 정도 */
const FRONT_ROW = 0.27,
  BACK_ROW = -0.25,
  STEP = 0.14;
/** 아래 깔린 인형: 줄 수 · 한 줄의 수 */
const ROWS = 5,
  EACH = 8;
/** 아래 깔린 인형이 도는 한 바퀴(m) — 위의 인형과 같다 — 와 보이는 양 끝 */
const LAP = 1.95,
  GROUND = { left: -1.28, right: 0.32 } as const;
const FUR = ["#b9a3ea", "#c9b4f2", "#a893dd", "#d3bdf0", "#b3a0e6"];

/** 뽑은 인형이 놓이는 자리의 수 */
const TRAYFUL = TRAY.cells * TRAY.rows,
  SHELFFUL = SHELF.cells * SHELF.rows,
  MOST = Math.min(TRAYFUL, SHELFFUL);

type Place = "pile" | "held" | "falling" | "cat" | "tray" | "gone";

interface Doll {
  mesh: THREE.Mesh;
  /** 값 표 */
  tag: THREE.Sprite | null;
  toy: Toy;
  place: Place;
  /** 이 자리로 온 뒤의 시간(초)과 떠나온 자리 */
  since: number;
  from: THREE.Vector3;
  /** 놀라 튄 높이와 빠르기 */
  hop: number;
  hopSpeed: number;
  slot: number;
  /** 빠지는 몸에 밀려난 정도(0..1) */
  shove: number;
}

/** 끝에 쌓이는 인형 산: 가운데는 눕는 사람의 자리로 비운다 */
interface Rain {
  mesh: THREE.Mesh;
  to: THREE.Vector3;
  late: number;
}
const HILL = [{ z: 0.74, y: 0.55, count: 4 }] as const;
/** 끝: 큰 곰이 굴러와 기대는 때와 걸리는 시간(초) · 멎는 자리(누운 사람의 허리에서) */
const ROLL = { from: 1.6, drop: 0.45, long: 0.9 } as const,
  /** 큰 곰이 앉는 자리: 누운 사람의 머리맡 뒤(허리에서) — 다리는 곰을 가로지르지 않는다 */
  BESIDE = new THREE.Vector3(0.36, 0.12, -0.78);

/** 인형 모두 */
export class Pile {
  readonly root = new THREE.Group();
  /** 눕힌 폰: 뽑은 인형이 기계 옆 진열장으로 간다 */
  isWide = false;
  private readonly dolls = new Map<number, Doll>();
  private readonly under: THREE.InstancedMesh;
  private readonly stolen = new Set<number>();
  private rain: Rain[] = [];
  private roller: { mesh: THREE.Mesh; to: THREE.Vector3; way: number } | null = null;
  private won = 0;
  private readonly spot = new THREE.Object3D();
  private readonly at = new THREE.Vector3();

  constructor(
    private readonly shop: PlushShop,
    toy: THREE.Material,
  ) {
    const geometry = shop.plain;
    const count = ROWS * EACH;
    this.under = new THREE.InstancedMesh(geometry, toy, count);
    this.under.receiveShadow = true;
    this.under.frustumCulled = false;
    const color = new THREE.Color();
    for (let i = 0; i < ROWS * EACH; i += 1) {
      const tone = (i * 5) % FUR.length;
      color.set(FUR[tone]);
      this.under.setColorAt(i, color);
    }
    this.root.add(this.under);
  }

  reset() {
    for (const { mesh } of this.dolls.values()) mesh.removeFromParent();
    this.dolls.clear();
    for (const { mesh } of this.rain) mesh.removeFromParent();
    this.rain = [];
    this.roller?.mesh.removeFromParent();
    this.roller = null;
    this.stolen.clear();
    this.won = 0;
  }

  /** 통에 들어갔다: 뽑은 인형 칸으로 */
  win(toy: Toy) {
    const doll = this.dolls.get(toy.id);
    const slot = this.won % MOST;
    if (doll) {
      this.move(doll, "tray", slot);
      doll.mesh.castShadow = false;
    }
    this.won += 1;
  }

  /** 고양이가 채 갔다 */
  steal(toy: Toy) {
    this.stolen.add(toy.id);
  }

  /** 깼다: 떨어지던 것은 마저 통에 들고, 인형이 비처럼 쏟아져 산이 된다 */
  celebrate(crane: Crane, bed: THREE.Vector3) {
    for (const { toy } of crane.falling) this.win(toy);
    crane.falling = [];
    // 마지막 큰 곰은 굴러와 옆에 기댄다
    const bear = this.shop.make({ kind: "king", look: 0 }),
      to = bed.clone().add(BESIDE);
    to.x = bed.x + BESIDE.x * crane.flip;
    bear.visible = false;
    this.root.add(bear);
    this.roller = { mesh: bear, to, way: crane.flip };
    const span = GROUND.right - GROUND.left - 0.2;
    HILL.forEach(({ z, y, count }, row) => {
      for (let i = 0; i < count; i += 1) {
        const share = (i + 0.5) / count,
          x = GROUND.left + 0.1 + share * span,
          // 뻗은 손과 다리를 비켜 머리맡과 발치에만 솟는다
          isTaken = share > 0.2 && share < 0.7;
        if (isTaken) continue;
        const look = (i * 2 + row) % 6,
          isGold = (i + row) % 5 === 4,
          kind = isGold ? "gold" : "small",
          mesh = this.shop.make({ kind, look }),
          across = crane.flip * x,
          to = new THREE.Vector3(across, y, z),
          // 앞줄은 누운 뒤에 떨어진다: 내려오는 얼굴을 가리지 않는다
          late = (z > 0 ? 1.7 : 0.15) + ((i * 5 + row * 3) % 5) * 0.1;
        mesh.visible = false;
        this.rain.push({ mesh, to, late });
        this.root.add(mesh);
      }
    });
  }

  /** x(규칙의 자리) 둘레의 인형이 놀라 튄다 */
  startle(crane: Crane, x: number, power: number) {
    for (const doll of this.dolls.values()) {
      if (doll.place !== "pile") continue;
      const away = crane.xOf(doll.toy) - x,
        off = Math.abs(away),
        close = 1 - off / 0.8,
        near = Math.max(0, close);
      doll.hopSpeed = near * power * (0.8 + (doll.toy.id % 3) * 0.2);
    }
  }

  update(
    crane: Crane,
    hero: Hero,
    machine: Machine,
    { dt, time, rested }: { dt: number; time: number; rested: number },
  ) {
    this.layUnder(crane, rested);
    this.pour(rested);
    this.roll(rested);
    this.sort(crane);
    const near = crane.flip,
      away = crane.flip === 1 ? -1 : 1,
      isAiming = rested < 0 && crane.phase === "hang" && !crane.isOverChute,
      { x: aim, after } = crane.aimed();
    for (const [id, doll] of this.dolls) {
      doll.since += dt;
      const { mesh, toy, place, since } = doll;
      if (doll.tag) doll.tag.visible = place === "pile" && crane.canCatch(toy) && rested < 0;
      doll.hopSpeed -= 9 * dt;
      const hopped = doll.hop + doll.hopSpeed * dt;
      doll.hop = Math.max(0, hopped);
      if (doll.hop === 0) doll.hopSpeed = Math.max(0, doll.hopSpeed);
      if (place === "pile") {
        const missed = crane.xOf(toy, after) - aim,
          off = Math.abs(missed),
          isPicked = isAiming && off < reachOf(toy.kind) && crane.canCatch(toy);
        this.sit(crane, doll, isPicked, time, rested);
      } else if (place === "held") {
        const side = doll.slot === 0 ? 0 : doll.slot === 1 ? away : near,
          hug = this.shop.hug(toy, mesh.geometry, side);
        hero.slotAt(hug, this.at);
        this.fly(doll, 0.16, 0.1);
        const swayPhase = time * 5 + id,
          sway = REDUCED_MOTION ? 0 : Math.sin(swayPhase) * 0.035,
          loose = 1 - crane.grip,
          shiverPhase = time * 38 + id,
          shiver = REDUCED_MOTION ? 0 : Math.sin(shiverPhase) * loose * 0.22;
        const roll = sway + shiver;
        hero.facing(mesh.quaternion);
        mesh.rotateY(hug.turn);
        mesh.rotateZ(roll);
      } else if (place === "falling") this.drop(crane, doll, dt);
      else if (place === "cat") {
        machine.catSpot(this.at);
        this.fly(doll, 0.22, 0.12);
        if (since > 1.6) this.remove(id, doll);
      } else if (place === "tray") this.settle(doll);
      else {
        // 더미 속으로 굴러 사라진다
        const sunk = since / 0.4,
          gone = Math.min(1, sunk),
          left = 1 - gone;
        mesh.position.y = doll.from.y - gone * 0.3;
        const small = Math.max(0.01, left);
        mesh.scale.setScalar(small);
        if (gone >= 1) this.remove(id, doll);
      }
    }
  }

  dispose() {
    this.reset();
    this.under.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  // 위에서 떨어져 한 번 통 튀고 앉는다
  private pour(rested: number) {
    this.rain.forEach(({ mesh, to, late }, i) => {
      const t = rested - late,
        dropped = t / 0.55,
        fallen = Math.min(1, dropped),
        sat = t - 0.55,
        after = Math.max(0, sat) / 0.3,
        reboundPhase = after * Math.PI,
        rebound = after < 1 ? Math.sin(reboundPhase) * 0.12 : 0,
        // 앞줄은 더미 속에서 솟는다: 누운 얼굴 앞을 지나가지 않는다
        high = to.z > 0 ? -0.6 : 3.1 - to.y,
        left = 1 - fallen * fallen;
      mesh.visible = t > 0;
      const up = to.y + high * left + rebound;
      mesh.position.set(to.x, up, to.z);
      const spin = left * 5,
        yaw = ((i * 3) % 5) * 0.16 - 0.32,
        roll = ((i * 7) % 5) * 0.1 - 0.2;
      const pitch = spin - 0.1;
      mesh.rotation.set(pitch, yaw, roll);
    });
  }

  // 끝: 큰 곰이 곁에 통 떨어져 발치로 떼굴 굴러 몸에 기댄다
  private roll(rested: number) {
    if (!this.roller) return;
    const { mesh, to, way } = this.roller,
      t = rested - ROLL.from,
      dropped = t / ROLL.drop,
      fallen = THREE.MathUtils.clamp(dropped, 0, 1),
      rolled = (t - ROLL.drop) / ROLL.long,
      share = THREE.MathUtils.clamp(rolled, 0, 1),
      left = (1 - share) ** 2,
      hopPhase = share * Math.PI,
      hop = Math.sin(hopPhase) * (1 - share) * 0.3,
      x = to.x - way * left * 0.35,
      y = to.y + (1 - fallen * fallen) * 2.6 + hop;
    mesh.visible = t > 0;
    mesh.position.set(x, y, to.z);
    const spin = way * left * 6.28 - way * 0.22;
    mesh.rotation.set(-0.35, 0, spin);
  }

  private remove(id: number, doll: Doll) {
    doll.mesh.removeFromParent();
    this.dolls.delete(id);
  }

  private move(doll: Doll, place: Place, slot = 0) {
    if (doll.place === place && doll.slot === slot) return;
    doll.place = place;
    doll.slot = slot;
    doll.since = 0;
    doll.from.copy(doll.mesh.position);
  }

  // 규칙의 목록과 견주어 저마다 있을 곳을 정한다
  private sort(crane: Crane) {
    const seen = new Map<number, { toy: Toy; place: Place; slot: number }>();
    for (const toy of crane.toys) seen.set(toy.id, { toy, place: "pile", slot: 0 });
    const seats = seatsOf(crane.held);
    crane.held.forEach((toy, i) => seen.set(toy.id, { toy, place: "held", slot: seats[i] }));
    for (const { toy } of crane.falling) seen.set(toy.id, { toy, place: "falling", slot: 0 });
    for (const [id, { toy, place, slot }] of seen) {
      const doll = this.dolls.get(id) ?? this.add(toy, place);
      this.move(doll, place, slot);
    }
    for (const [id, doll] of this.dolls) {
      if (seen.has(id) || doll.place === "tray" || doll.place === "cat") continue;
      const isStolen = this.stolen.delete(id),
        place = isStolen ? "cat" : "gone";
      if (doll.place !== "gone") this.move(doll, place);
    }
  }

  private add(toy: Toy, place: Place): Doll {
    const mesh = this.shop.make(toy),
      from = new THREE.Vector3(),
      tag = this.shop.tag(toy.kind),
      doll: Doll = {
        mesh,
        tag,
        toy,
        place,
        since: 9,
        from,
        hop: 0,
        hopSpeed: 0,
        slot: 0,
        shove: 0,
      };
    if (tag) mesh.add(tag);
    this.root.add(mesh);
    this.dolls.set(toy.id, doll);
    return doll;
  }

  // 양 끝에서는 기계 속으로 잠긴다
  private sinkAt(x: number, ground: { left: number; right: number }): number {
    const left = x - ground.left,
      right = ground.right - x,
      inside = Math.min(left, right) + 0.03;
    return THREE.MathUtils.smoothstep(-inside, 0, 0.12) * 0.7;
  }

  private layUnder(crane: Crane, rested: number) {
    const { spot } = this,
      first = (GROUND.left + GROUND.right - LAP) / 2,
      press = crane.phase === "dip" || rested > 1 ? 1 : 0;
    for (let i = 0; i < ROWS * EACH; i += 1) {
      const row = i % ROWS,
        turnOf = i / ROWS,
        k = Math.floor(turnOf),
        along = (k + (row % 2) * 0.5) * (LAP / EACH) + crane.turned,
        lap = ((along % LAP) + LAP) % LAP,
        x = first + lap,
        z = -0.92 + row * 0.36,
        hill = row === 0 ? 0.12 : 0,
        away = x - crane.x,
        off = Math.abs(away),
        close = 1 - off / 0.5,
        dent = press * Math.max(0, close) * 0.09,
        sunk = this.sinkAt(x, GROUND),
        // 기계 속으로 다 잠긴 것은 아래 칸으로 비어져 나오지 않게 감춘다
        size = sunk > 0.45 ? 0.01 : 0.95,
        y = 0.29 + ((i * 7) % 5) * 0.018 + hill - sunk - dent;
      const across = crane.flip * x;
      spot.position.set(across, y, z);
      spot.rotation.set(
        -0.3 + ((i * 3) % 4) * 0.2,
        ((i * 5) % 7) * 0.5 - 1.5,
        ((i * 2) % 5) * 0.2 - 0.4,
      );
      spot.scale.setScalar(size);
      spot.updateMatrix();
      this.under.setMatrixAt(i, spot.matrix);
    }
    this.under.instanceMatrix.needsUpdate = true;
  }

  // 더미 위에 앉아 있다. 지금 놓으면 잡힐 인형은 고개를 들고 들썩인다
  private sit(crane: Crane, doll: Doll, isPicked: boolean, time: number, rested: number) {
    const { mesh, toy } = doll,
      x = crane.xOf(toy),
      isFront = toy.seat % 2 === 0,
      isKing = toy.kind === "king",
      hidden = toy.wait / 0.35,
      grown = 1 - Math.min(1, hidden),
      isBig = toy.kind === "big",
      // 끝에는 눕는 자리를 비운다
      cleared = rested >= 0 ? THREE.MathUtils.smoothstep(rested, 0, 0.7) : 0,
      isSpiky = toy.kind === "cactus",
      away = x - crane.x,
      off = Math.abs(away),
      isPressed = crane.phase === "dip" || (crane.phase === "fall" && crane.y < 1.25),
      room = 0.3 + HALF[toy.kind],
      close = 1 - off / room,
      // 빠지는 몸이 앞뒤로 밀어낸다
      shoved = isPressed && toy.wait <= 0 ? Math.max(0, close) : 0,
      bouncePhase = time * 10 + toy.id,
      bounceWave = REDUCED_MOTION ? 0 : Math.sin(bouncePhase),
      bounce = isPicked && !isSpiky ? Math.abs(bounceWave) * 0.05 : 0,
      row = isKing ? 0 : isFront ? FRONT_ROW : BACK_ROW,
      lift = (isBig ? 0.06 : isKing ? 0.14 : 0) + (isFront ? 0 : STEP),
      y =
        FLOOR +
        lift +
        bounce +
        doll.hop -
        doll.shove * 0.12 -
        this.sinkAt(x, FIELD) -
        (1 - grown) * 0.6 -
        cleared * 0.7;
    doll.shove += (shoved - doll.shove) * 0.25;
    const across = crane.flip * x,
      z = row + (isFront ? 0.2 : -0.2) * doll.shove;
    mesh.position.set(across, y, z);
    const swayPhase = time * 1.8 + toy.id,
      sway = REDUCED_MOTION ? 0 : Math.sin(swayPhase) * 0.06,
      yaw = ((toy.id * 7) % 5) * 0.14 - 0.28;
    mesh.rotation.set(-0.12, yaw, sway);
    const grownSize = 0.6 + grown * 0.4,
      size = Math.max(0.01, grownSize) * (isPicked && !isSpiky ? 1.08 : 1);
    mesh.scale.setScalar(size);
  }

  // 떠나온 자리에서 this.at 으로 짧게 날아가 붙는다
  private fly(doll: Doll, seconds: number, arc: number) {
    const flown = doll.since / seconds,
      share = Math.min(1, flown),
      phase = share * Math.PI;
    doll.mesh.position.lerpVectors(doll.from, this.at, share);
    doll.mesh.position.y += Math.sin(phase) * arc;
    doll.mesh.scale.setScalar(1);
  }

  private drop(crane: Crane, doll: Doll, dt: number) {
    const each = crane.falling.find(({ toy }) => toy === doll.toy);
    if (!each) return;
    const { mesh } = doll,
      left = Math.max(0, each.left),
      whole = doll.since + left,
      share = whole > 0 ? doll.since / whole : 1,
      inside = CHUTE.half - HALF[doll.toy.kind],
      least = CHUTE.x - inside,
      most = CHUTE.x + inside,
      near = THREE.MathUtils.clamp(each.x, least, most),
      away = each.x - CHUTE.x,
      off = Math.abs(away),
      // 통에 드는 것은 통 가운데로 모인다
      landing = off < crane.mouthHalf ? near : each.x,
      goalX = crane.flip * landing,
      rushed = share * 1.6,
      early = Math.min(1, rushed),
      x = THREE.MathUtils.lerp(doll.from.x, goalX, early),
      z = THREE.MathUtils.lerp(doll.from.z, 0, early),
      fallen = share * share,
      y = THREE.MathUtils.lerp(doll.from.y, HIGH.mouth, fallen);
    mesh.position.set(x, y, z);
    mesh.rotation.x += dt * 5;
    mesh.rotation.z += dt * 3;
  }

  // 통 속으로 떨어졌다가 아래 칸에서 톡 나온다
  private settle(doll: Doll) {
    const { mesh, since, slot, from } = doll,
      sunk = since / 0.16,
      sinking = Math.min(1, sunk);
    if (since < 0.16) {
      mesh.position.y = from.y - sinking * 0.28;
      const shrunk = 1 - sinking * 0.6;
      mesh.scale.setScalar(shrunk);
      return;
    }
    const { cells } = this.isWide ? SHELF : TRAY,
      filled = slot / cells,
      row = Math.floor(filled),
      k = slot % cells,
      popped = (since - 0.16) / 0.35,
      out = Math.min(1, popped),
      hopPhase = out * Math.PI,
      hop = Math.sin(hopPhase) * 0.12,
      size = TRAY.half / HALF[doll.toy.kind],
      fromMiddle = k - (cells - 1) / 2;
    if (this.isWide) {
      const x = SHELF.x + fromMiddle * SHELF.wide,
        y = SHELF.low + row * SHELF.step + 0.2 + hop;
      mesh.position.set(x, y, SHELF.z);
    } else {
      const x = fromMiddle * TRAY.wide,
        y = -0.47 + row * 0.15 + hop,
        z = 1.5 - row * 0.33;
      mesh.position.set(x, y, z);
    }
    const yaw = fromMiddle * -0.06;
    mesh.rotation.set(-0.1, yaw, 0);
    const grown = size * (0.4 + out * 0.6);
    mesh.scale.setScalar(grown);
  }
}
