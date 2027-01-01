import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";
import { swing } from "@/lib/game-kit/maths";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import type { Point } from "./geometry";
import { crossingPoint, isCrossing } from "./geometry";
import { MOST_BEADS, MOST_CORDS } from "./knots";
import { HINT, LOOKS, PIN, SNAG, SPARK } from "./palette";
import type { Round } from "./round";
import { BEAD_RADIUS, DEAL_SECONDS, SNAP_SECONDS } from "./rules";

// 탁자 위의 줄과 구슬. 판정(round)의 자리를 따라가되 보기 좋게 움직인다: 쏟아질 때 튀고, 집으면 뜨고, 겹친 줄은 붉게 떨고,
// 다 풀리면 팽팽한 줄을 퉁긴 것처럼 운다

/** 줄 하나를 몇 토막으로 그리나(떨림과 울림이 휘어 보이게) */
const PIECES = 8,
  MOST_PIECES = MOST_CORDS * PIECES;
/** 집은 구슬이 뜨는 높이 · 줄이 묶인 높이(구슬 가운데보다 조금 아래) */
const LIFT = 0.095,
  TIE = BEAD_RADIUS * 0.8;
/** 구슬이 쏟아져 나오는 자리(탁자 뒤 사람의 두 손)와, 하나씩 떨어지는 틈(초) */
const SPILL = new THREE.Vector3(0, 0.62, -0.74),
  SPILL_GAP = 0.018,
  SPILL_FROM = 0;
/** 풀린 줄이 모여 떠오르기 시작하는 때와 사라지는 때(펴진 뒤, 초) */
const GATHER_FROM = 0.4,
  GATHER_TO = SNAP_SECONDS - 0.12;
/** 겹친 자리의 불꽃은 많아야 이만큼 그린다 · 불꽃이 뜨는 높이 */
const MOST_SPARKS = 24,
  SPARK_HIGH = TIE + 0.03;
/** 옮길 자리를 알리는 고리의 안팎 반지름 · 세워진 원판을 탁자에 눕히는 각 */
const RING_IN = BEAD_RADIUS * 1.25,
  RING_OUT = BEAD_RADIUS * 1.6,
  FLAT = -Math.PI / 2;

interface BeadView {
  spot: THREE.Vector3;
  /** 높이의 빠르기(튀는 용수철) */
  rise: number;
  /** 쏟아지기까지 남은 시간 */
  wait: number;
  /** 커졌다 돌아오는 정도 · 줄이 다 풀려 켜진 정도 */
  pop: number;
  lit: number;
  color: THREE.Color;
}

/** 줄과 구슬 */
export class Strings {
  readonly root = new THREE.Group();
  private readonly beads: THREE.InstancedMesh<THREE.SphereGeometry, THREE.MeshStandardMaterial>;
  private readonly cords: THREE.InstancedMesh<THREE.CylinderGeometry, THREE.MeshStandardMaterial>;
  private readonly halos: THREE.InstancedMesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>;
  private readonly sparks: THREE.InstancedMesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>;
  private readonly pins: THREE.InstancedMesh<THREE.CylinderGeometry, THREE.MeshStandardMaterial>;
  private readonly ring: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  private readonly views: BeadView[] = [];
  /** 줄마다 붉은 정도(0..1) */
  private readonly heat = new Float32Array(MOST_CORDS);
  private time = 0;
  /** 퉁긴 뒤 흐른 시간(울림이 잦아든다). 음수면 울리지 않는다 */
  private rung = -1;
  private readonly matrix = new THREE.Matrix4();
  private readonly turn = new THREE.Quaternion();
  private readonly size = new THREE.Vector3();
  private readonly from = new THREE.Vector3();
  private readonly to = new THREE.Vector3();
  private readonly along = new THREE.Vector3();
  private readonly across = new THREE.Vector3();
  private readonly here = new THREE.Vector3();
  private readonly next = new THREE.Vector3();
  private readonly tint = new THREE.Color();
  private readonly clean = new THREE.Color();
  private readonly snag = new THREE.Color(SNAG);
  private readonly white = new THREE.Color("#ffffff");
  private readonly lime = new THREE.Color(HINT);
  private readonly meet: Point = { x: 0, y: 0 };

  constructor() {
    const ball = new THREE.SphereGeometry(BEAD_RADIUS, 24, 16),
      gloss = new THREE.MeshStandardMaterial({ roughness: 0.22, envMapIntensity: 0.55 });
    this.beads = new THREE.InstancedMesh(ball, gloss, MOST_BEADS);
    const tube = new THREE.CylinderGeometry(1, 1, 1, 7, 1, true),
      rubber = new THREE.MeshStandardMaterial({ roughness: 0.6, envMapIntensity: 0.3 });
    this.cords = new THREE.InstancedMesh(tube, rubber, MOST_PIECES);
    const disc = new THREE.CircleGeometry(1, 28);
    disc.rotateX(FLAT);
    const light = () =>
      new THREE.MeshBasicMaterial({
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
    const haze = light(),
      flare = light();
    this.halos = new THREE.InstancedMesh(disc, haze, MOST_BEADS);
    this.sparks = new THREE.InstancedMesh(disc, flare, MOST_SPARKS);
    const nail = new THREE.CylinderGeometry(0.03, 0.03, 0.014, 6),
      steel = new THREE.MeshStandardMaterial({ color: PIN, roughness: 0.3, metalness: 0.6 });
    this.pins = new THREE.InstancedMesh(nail, steel, MOST_BEADS);
    const hoop = new THREE.RingGeometry(RING_IN, RING_OUT, 36);
    hoop.rotateX(FLAT);
    const lime = new THREE.MeshBasicMaterial({ color: HINT, transparent: true, depthWrite: false });
    this.ring = new THREE.Mesh(hoop, lime);
    this.ring.visible = false;
    for (const mesh of [this.beads, this.cords, this.pins]) {
      mesh.castShadow = true;
      mesh.frustumCulled = false;
    }
    this.beads.receiveShadow = true;
    for (const mesh of [this.halos, this.sparks]) mesh.frustumCulled = false;
    // 색을 한 번 넣어 두어야 구슬마다 다른 색을 쓸 수 있다
    for (const mesh of [this.beads, this.cords, this.halos, this.sparks])
      mesh.setColorAt(0, this.white);
    for (let i = 0; i < MOST_BEADS; i += 1)
      this.views.push({
        spot: new THREE.Vector3(),
        rise: 0,
        wait: 0,
        pop: 0,
        lit: 0,
        color: new THREE.Color(),
      });
    this.root.add(this.halos, this.ring, this.cords, this.beads, this.pins, this.sparks);
  }

  /** 구슬 하나가 지금 그려진 자리(세계) */
  spotOf(bead: number): THREE.Vector3 {
    return this.views[bead].spot;
  }

  /** 새 줄이 쏟아진다: 구슬이 사람의 손에서 하나씩 떨어진다. isInstant 면 처음부터 놓여 있다 */
  deal(round: Round, isInstant: boolean) {
    const { beads } = LOOKS[round.knot.look];
    round.beads.forEach((bead, i) => {
      const view = this.views[i];
      // 못 박힌 구슬은 쇠 빛이다 — 안 움직이는 것이 색으로 보인다
      const color = bead.isPinned ? PIN : beads[i % beads.length];
      view.color.set(color);
      view.rise = 0;
      view.pop = 0;
      view.lit = 0;
      view.wait = isInstant ? 0 : SPILL_FROM + i * SPILL_GAP;
      if (isInstant) view.spot.set(bead.x, 0, bead.y);
      else view.spot.copy(SPILL);
    });
    this.heat.fill(1);
    this.rung = -1;
  }

  /** 구슬 하나가 톡 튄다(집었을 때, 못 박힌 것을 건드렸을 때, 고양이가 쳤을 때) */
  hop(bead: number, power: number) {
    const view = this.views[bead];
    view.pop = Math.max(view.pop, power);
    if (!REDUCED_MOTION) view.rise += power * 1.6;
  }

  /** 다 풀렸다: 팽팽한 줄을 퉁긴다 */
  pluck() {
    this.rung = 0;
    for (const view of this.views) view.pop = 1;
  }

  /** 한 프레임 */
  update(round: Round, dt: number) {
    this.time += dt;
    if (this.rung >= 0) this.rung += dt;
    const isShown = round.phase === "deal" || round.phase === "play" || round.phase === "snap";
    this.root.visible = isShown;
    if (!isShown) return;
    this.moveBeads(round, dt);
    this.drawBeads(round, dt);
    this.drawCords(round, dt);
    this.drawSparks(round);
    this.drawHint(round);
  }

  dispose() {
    for (const mesh of [this.beads, this.cords, this.halos, this.sparks, this.pins]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
      mesh.dispose();
    }
    this.ring.geometry.dispose();
    this.ring.material.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  // 풀린 줄은 한데 모여 사람의 손으로 떠오른다(0..1)
  private gathered(round: Round): number {
    if (round.phase !== "snap") return 0;
    const span = GATHER_TO - GATHER_FROM,
      raw = (round.phaseTime - GATHER_FROM) / span,
      t = THREE.MathUtils.clamp(raw, 0, 1);
    return t * t * (3 - 2 * t);
  }

  private moveBeads(round: Round, dt: number) {
    const gather = this.gathered(round);
    round.beads.forEach((bead, i) => {
      const view = this.views[i],
        { spot } = view;
      view.pop += (0 - view.pop) * ease(9, dt);
      const isHeld = i === round.held,
        isInAir = isHeld || bead.isGliding;
      // 쏟아지는 중에 집힌 구슬은 차례를 기다리지 않는다
      if (view.wait > 0 && !isHeld) {
        view.wait -= dt;
        return;
      }
      // 쏟아지는 동안은 포물선으로, 그 뒤에는 판정의 자리를 바짝 따라간다
      const isSpilling = round.phase === "deal" && round.phaseTime < DEAL_SECONDS - 0.15;
      const rate = isSpilling ? 14 : 40,
        goalX = bead.x + (SPILL.x - bead.x) * gather,
        goalZ = bead.y + (SPILL.z - bead.y) * gather,
        goalY = (isInAir ? LIFT : 0) + SPILL.y * gather;
      spot.x += (goalX - spot.x) * ease(rate, dt);
      spot.z += (goalZ - spot.z) * ease(rate, dt);
      // 높이는 용수철: 내려놓으면 톡 튄다
      const stiff = isSpilling ? 260 : 380,
        damp = isSpilling ? 17 : 24;
      view.rise += (stiff * (goalY - spot.y) - damp * view.rise) * dt;
      spot.y += view.rise * dt;
      if (spot.y < 0 && gather === 0) {
        spot.y = 0;
        view.rise = Math.abs(view.rise) * 0.35;
      }
    });
  }

  private drawBeads(round: Round, dt: number) {
    const { matrix, size, turn, tint, views } = this;
    const count = round.beads.length,
      gather = this.gathered(round),
      shrink = 1 - gather * 0.85;
    const isYarn = round.knot.look === "yarn",
      base = isYarn ? 1.18 : 1;
    turn.identity();
    let pins = 0;
    round.beads.forEach((bead, i) => {
      const view = views[i],
        { spot } = view;
      const isClean = round.knot.cords.every(
        ([a, b], cord) => (a !== i && b !== i) || !round.crossed[cord],
      );
      view.lit += (Number(isClean) - view.lit) * ease(10, dt);
      const isHinted = round.hint?.bead === i,
        twinkle = isHinted ? 0.12 * (1 + swing(this.time, 11)) : 0;
      const grown = base * shrink * (1 + view.pop * 0.3 + twinkle);
      size.setScalar(grown);
      const y = spot.y + BEAD_RADIUS * grown;
      this.here.set(spot.x, y, spot.z);
      matrix.compose(this.here, turn, size);
      this.beads.setMatrixAt(i, matrix);
      // 줄이 다 풀린 구슬은 밝게, 아직 걸린 구슬은 조금 어둡게
      const dim = 0.72 + 0.28 * view.lit;
      tint.copy(view.color).multiplyScalar(dim);
      const shine = twinkle * 2;
      if (isHinted) tint.lerp(this.white, shine);
      this.beads.setColorAt(i, tint);
      // 구슬 밑의 불빛
      const glow = (0.05 + 0.17 * view.lit) * shrink * (spot.y > 0.3 ? 0 : 1),
        wide = BEAD_RADIUS * (1.9 + 0.5 * view.lit + view.pop);
      // 옮기면 좋은 구슬은 밑의 불빛이 라임빛으로 크게 뛴다(멈춘 화면에서도 어느 구슬인지 보인다)
      const beat = 1.3 + 0.2 * swing(this.time, 11),
        spread = isHinted ? wide * beat : wide;
      size.set(spread, 1, spread);
      this.here.set(spot.x, 0.004, spot.z);
      matrix.compose(this.here, turn, size);
      this.halos.setMatrixAt(i, matrix);
      if (isHinted) tint.copy(this.lime).multiplyScalar(0.55);
      else tint.copy(view.color).multiplyScalar(glow);
      this.halos.setColorAt(i, tint);
      if (!bead.isPinned) return;
      // 못 박힌 구슬: 위에는 못대가리, 밑에는 탁자에 박힌 쇠 받침 — 색을 못 봐도 모양으로 안다
      const head = shrink * 1.25;
      size.setScalar(head);
      const crown = y + BEAD_RADIUS * grown;
      this.here.set(spot.x, crown, spot.z);
      matrix.compose(this.here, turn, size);
      this.pins.setMatrixAt(pins, matrix);
      const plate = shrink * 3.3;
      size.set(plate, shrink, plate);
      this.here.set(spot.x, 0.007, spot.z);
      matrix.compose(this.here, turn, size);
      pins += 1;
      this.pins.setMatrixAt(pins, matrix);
      pins += 1;
    });
    this.beads.count = count;
    this.halos.count = count;
    this.pins.count = pins;
    for (const mesh of [this.beads, this.halos, this.pins]) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }

  private drawCords(round: Round, dt: number) {
    const { knot } = round,
      look = LOOKS[knot.look],
      shrink = 1 - this.gathered(round) * 0.85;
    this.clean.set(look.cord);
    // 퉁긴 줄의 울림: 빠르게 떨다 잦아든다. 퉁긴 순간에는 줄이 하얗게 빛난다
    const isRinging = this.rung >= 0,
      slow = -this.rung * 5,
      quick = -this.rung * 7,
      ringing = isRinging ? Math.exp(slow) : 0,
      flash = isRinging ? Math.exp(quick) : 0,
      sway0 = REDUCED_MOTION ? 0 : ringing * 0.03 * swing(this.rung, 52),
      glare = flash * 0.7;
    let piece = 0;
    knot.cords.forEach(([a, b], cord) => {
      const isCrossed = round.crossed[cord];
      this.heat[cord] += (Number(isCrossed) - this.heat[cord]) * ease(16, dt);
      const heat = this.heat[cord];
      this.tint.copy(this.clean).lerp(this.snag, heat).lerp(this.white, glare);
      const thick = look.thick * shrink * (1 - 0.18 * heat + 0.5 * flash);
      this.from.copy(this.views[a].spot);
      this.to.copy(this.views[b].spot);
      this.from.y += TIE;
      this.to.y += TIE;
      this.along.subVectors(this.to, this.from);
      this.across.set(-this.along.z, 0, this.along.x).normalize();
      // 겹친 줄은 잘게 떤다
      const phase = cord * 1.7,
        shiver = REDUCED_MOTION ? 0 : heat * 0.0045 * swing(this.time, 58, phase),
        sway = shiver + sway0 * (cord % 2 === 0 ? 1 : -1);
      this.here.copy(this.from);
      for (let k = 1; k <= PIECES; k += 1) {
        const t = k / PIECES,
          arc = t * Math.PI,
          bow = Math.sin(arc) * sway;
        this.next.copy(this.from).addScaledVector(this.along, t).addScaledVector(this.across, bow);
        this.placePiece(piece, thick);
        this.cords.setColorAt(piece, this.tint);
        this.here.copy(this.next);
        piece += 1;
      }
    });
    this.cords.count = piece;
    this.cords.instanceMatrix.needsUpdate = true;
    if (this.cords.instanceColor) this.cords.instanceColor.needsUpdate = true;
  }

  // here 에서 next 까지 토막 하나를 놓는다
  private placePiece(piece: number, thick: number) {
    const { matrix, size, turn, here, next } = this;
    this.to.subVectors(next, here);
    const long = this.to.length();
    this.to.divideScalar(long || 1);
    turn.setFromUnitVectors(THREE.Object3D.DEFAULT_UP, this.to);
    const tall = long * 1.04;
    size.set(thick, tall, thick);
    this.to.addVectors(here, next).multiplyScalar(0.5);
    matrix.compose(this.to, turn, size);
    this.cords.setMatrixAt(piece, matrix);
  }

  // 겹친 자리마다 작은 불꽃 — 어디가 꼬였는지 색 없이도 보인다
  private drawSparks(round: Round) {
    const { beads, knot } = round,
      { matrix, size, turn } = this;
    let count = 0;
    turn.identity();
    const pulse = 1 + 0.18 * swing(this.time, 9),
      wide = 0.022 * pulse;
    this.tint.set(SPARK);
    for (let i = 0; i < knot.cords.length && round.phase !== "snap"; i += 1) {
      if (!round.crossed[i]) continue;
      const [a, b] = knot.cords[i];
      for (let j = i + 1; j < knot.cords.length && count < MOST_SPARKS; j += 1) {
        const [c, d] = knot.cords[j];
        if (a === c || a === d || b === c || b === d) continue;
        if (!isCrossing(beads[a], beads[b], beads[c], beads[d])) continue;
        const at = crossingPoint(beads[a], beads[b], beads[c], beads[d], this.meet);
        size.set(wide, 1, wide);
        this.here.set(at.x, SPARK_HIGH, at.y);
        matrix.compose(this.here, turn, size);
        this.sparks.setMatrixAt(count, matrix);
        this.sparks.setColorAt(count, this.tint);
        count += 1;
      }
    }
    this.sparks.count = count;
    this.sparks.instanceMatrix.needsUpdate = true;
    if (this.sparks.instanceColor) this.sparks.instanceColor.needsUpdate = true;
  }

  private drawHint(round: Round) {
    const { hint } = round;
    // 처음에는 구슬만 반짝이고, 놓을 자리(고리)는 더 막혔을 때 보인다
    this.ring.visible = hint !== null && hint.isPlaced && round.phase === "play";
    if (!hint) return;
    const pulse = 1 + 0.12 * swing(this.time, 6);
    this.ring.position.set(hint.x, 0.006, hint.y);
    this.ring.scale.setScalar(pulse);
    this.ring.material.opacity = 0.75 + 0.25 * swing(this.time, 6);
  }
}
