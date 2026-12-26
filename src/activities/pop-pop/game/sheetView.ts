import * as THREE from "three";

import { CELL, DOME_HEIGHT, DOME_RADIUS, layOn } from "./layout";
import { swing, unit } from "./maths";
import { SHEET_HUES } from "./palette";
import type { Round } from "./round";
import { TURN } from "./round";
import type { Bubble, Spot } from "./sheets";
import { COLS, ROWS } from "./sheets";
import { scrap } from "./solid";
import { TapeView } from "./tapeView";

// 뽁뽁이 판을 그린다: 비닐 조각·작은 방울·큰 방울을 인스턴스로 한 번씩만 그리고, 방울마다 '부푼 정도'를 용수철로 움직인다.
// 눌리면 바로 꺼지고, 터지면 납작해지며 색이 죽고, 도로 부풀 때는 출렁인다

/** 한 판에 그릴 수 있는 방울의 수 */
const CAPACITY = COLS * ROWS;
/** 용수철의 세기와 버팀(조금 출렁이게) */
const STIFFNESS = 560,
  DAMPING = 19;
/** 눌렸을 때·꾹 눌러 한계까지 찌그러졌을 때의 부푼 정도 */
const PRESSED = 0.5,
  SQUEEZED = 0.42;
/** 터진 방울의 두께(부푼 높이의 몫) */
const FLAT = 0.1;
/** 새 판의 방울이 줄줄이 부풀어 오르는 사이(초/칸) */
const WAVE = 0.03;
const FULL_TURN = Math.PI * 2,
  QUARTER = Math.PI / 2;
/** 키보드 손가락(고리)의 반지름과 비닐 위로 뜬 높이(m) */
const CURSOR_RADIUS = CELL * 0.5,
  CURSOR_LIFT = DOME_HEIGHT + 0.012;
/** 판을 넘길 때: 다 쓴 판이 날아가는 곳과 새 판이 나오는 곳(판 안, m) — 먼 쪽 왼편의 더미와 오른편의 상자 */
const TOSS_TO = new THREE.Vector3(-0.5, 0.1, -0.62),
  DEAL_FROM = new THREE.Vector3(0.5, 0.12, -0.6);
/** 새 판이 깔리기 시작하는 때(넘기는 시간의 몫) */
const SWAP_AT = 0.49;

/** 판 하나의 그림 */
export class SheetView {
  readonly root = new THREE.Group();
  /** 지금 판의 색: 방울·비닐·터진 자국 */
  readonly tint = new THREE.Color();
  private readonly filmTone = new THREE.Color();
  private readonly flatTone = new THREE.Color();
  private readonly film: THREE.InstancedMesh;
  private readonly domes: THREE.InstancedMesh;
  private readonly bigs: THREE.InstancedMesh;
  private readonly tapes: TapeView[] = [new TapeView(), new TapeView()];
  private readonly ring: THREE.Mesh;
  /** 방울마다: 인스턴스 칸·부푼 정도·빠르기·가려는 값·기다리는 시간·꾹 눌린 정도 */
  private readonly slot = new Int16Array(CAPACITY);
  private readonly puff = new Float32Array(CAPACITY);
  private readonly speed = new Float32Array(CAPACITY);
  private readonly goal = new Float32Array(CAPACITY);
  private readonly wait = new Float32Array(CAPACITY);
  private readonly strain = new Float32Array(CAPACITY);
  private bubbles: readonly Bubble[] = [];
  private time = 0;
  private readonly matrix = new THREE.Matrix4();
  private readonly at = new THREE.Vector3();
  private readonly size = new THREE.Vector3();
  private readonly upright = new THREE.Quaternion();
  private readonly tone = new THREE.Color();

  constructor() {
    const tile = new THREE.BoxGeometry(CELL, 0.006, CELL);
    const filmMaterial = new THREE.MeshStandardMaterial({ roughness: 0.32 });
    this.film = new THREE.InstancedMesh(tile, filmMaterial, CAPACITY);
    this.film.receiveShadow = true;
    const dome = new THREE.SphereGeometry(1, 22, 9, 0, FULL_TURN, 0, QUARTER);
    const gloss = new THREE.MeshPhysicalMaterial({
      roughness: 0.14,
      clearcoat: 1,
      clearcoatRoughness: 0.06,
      envMapIntensity: 0.7,
    });
    this.domes = new THREE.InstancedMesh(dome, gloss, CAPACITY);
    this.bigs = new THREE.InstancedMesh(dome, gloss, 6);
    for (const mesh of [this.domes, this.bigs]) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
    }
    this.film.frustumCulled = false;
    const hoop = new THREE.TorusGeometry(CURSOR_RADIUS, 0.006, 8, 28);
    const white = new THREE.MeshBasicMaterial({ color: "#ffffff" });
    this.ring = new THREE.Mesh(hoop, white);
    this.ring.rotation.x = Math.PI / 2;
    this.ring.visible = false;
    this.root.add(this.film, this.domes, this.bigs, this.ring);
    for (const tape of this.tapes) this.root.add(tape.root);
  }

  /** 새 판을 깐다. isInstant: 줄줄이 부풀리지 않고 바로 */
  lay(round: Round, isInstant: boolean) {
    const hue = SHEET_HUES[round.sheet % SHEET_HUES.length];
    this.tint.setHSL(hue, 0.95, 0.8);
    this.filmTone.setHSL(hue, 0.7, 0.45);
    this.flatTone.setHSL(hue, 0.62, 0.3);
    this.bubbles = round.bubbles;
    let tiles = 0;
    round.cells.forEach((id, cell) => {
      if (id < 0) return;
      const column = cell % COLS,
        row = (cell - column) / COLS,
        tile = { u: column + 0.5, v: row + 0.5 };
      layOn(this.at, tile, -0.003);
      this.size.set(1, 1, 1);
      this.matrix.compose(this.at, this.upright, this.size);
      this.film.setMatrixAt(tiles, this.matrix);
      this.film.setColorAt(tiles, this.filmTone);
      tiles += 1;
    });
    this.film.count = tiles;
    let small = 0,
      big = 0;
    for (const bubble of round.bubbles) {
      const { id } = bubble;
      this.slot[id] = bubble.isBig ? big : small;
      if (bubble.isBig) big += 1;
      else small += 1;
      const isUp = bubble.state !== "flat";
      this.puff[id] = isInstant && isUp ? 1 : 0;
      this.speed[id] = 0;
      this.goal[id] = isUp ? 1 : 0;
      this.wait[id] = isInstant ? 0 : (bubble.u + bubble.v) * WAVE;
      this.strain[id] = 0;
      const tone = isUp ? this.tint : this.flatTone;
      this.paint(bubble, tone);
    }
    this.domes.count = small;
    this.bigs.count = big;
    this.tapes.forEach((tape, i) => tape.stick(round.tapes[i] ?? null));
    this.flush();
    this.write();
  }

  /** 방울의 자리(판 그룹 안, m) */
  placeOf(id: number, out: THREE.Vector3): THREE.Vector3 {
    const bubble = this.bubbles[id];
    return layOn(out, bubble, DOME_HEIGHT);
  }

  /** 눌렸다(터질 차례를 기다린다) */
  press(id: number) {
    this.goal[id] = PRESSED;
    this.speed[id] -= 9;
    this.strain[id] = 0;
  }

  /** 꾹 누르기 시작했다 · 얼마나 눌렀나(0..1) */
  squeeze(id: number, progress: number) {
    this.goal[id] = 1 - (1 - SQUEEZED) * progress;
    this.strain[id] = progress;
  }

  /** 누르던 것을 놓았다·눌렸던 것이 튀어 오른다·터졌던 것이 도로 부푼다 */
  spring(id: number) {
    this.goal[id] = 1;
    this.speed[id] += 7;
    this.strain[id] = 0;
    this.paint(this.bubbles[id], this.tint);
    this.flush();
  }

  /** 터졌다 */
  pop(id: number) {
    this.goal[id] = 0;
    this.speed[id] = -16;
    this.strain[id] = 0;
    this.wait[id] = 0;
    this.paint(this.bubbles[id], this.flatTone);
    this.flush();
  }

  /** 건드려 본다(시연하는 손이 지나갈 때) — 살짝 눌렸다 돌아온다 */
  tease(id: number) {
    if (this.goal[id] === 1) this.speed[id] -= 7;
  }

  /** 테이프가 안 떨어진다고 흔든다 · 뜯겨 나갔다 */
  shakeTape(index: number) {
    this.tapes[index]?.shake();
  }
  ripTape(index: number) {
    this.tapes[index]?.rip();
  }

  /** 키보드의 손가락 자리(없으면 null) */
  setCursor(spot: Spot | null, isDown: boolean) {
    this.ring.visible = spot !== null;
    if (!spot) return;
    layOn(this.ring.position, spot, CURSOR_LIFT);
    const scale = isDown ? 0.7 : 1;
    this.ring.scale.setScalar(scale);
  }

  /** 한 프레임 */
  update(round: Round, dt: number) {
    this.time += dt;
    this.turn(round);
    const { puff, speed, goal, wait } = this;
    for (const bubble of this.bubbles) {
      const { id } = bubble;
      if (wait[id] > 0) {
        wait[id] -= dt;
        continue;
      }
      speed[id] += ((goal[id] - puff[id]) * STIFFNESS - speed[id] * DAMPING) * dt;
      puff[id] += speed[id] * dt;
    }
    if (round.hold) {
      const progress = round.hold.time / 0.5;
      this.squeeze(round.hold.id, progress);
    }
    this.tapes.forEach((tape, i) => tape.update(round.tapes[i] ?? null, round.grab === i, dt));
    this.write();
  }

  dispose() {
    for (const tape of this.tapes) tape.dispose();
    this.film.dispose();
    this.domes.dispose();
    this.bigs.dispose();
    scrap(this.root);
  }

  /* ─── 내부 ─────────────────────────── */

  private paint(bubble: Bubble, color: THREE.Color) {
    const mesh = bubble.isBig ? this.bigs : this.domes;
    // 같은 색이면 판이 밋밋하다 — 방울마다 밝기를 조금 달리한다
    const shade = 0.96 + ((bubble.id * 7) % 5) * 0.01;
    this.tone.copy(color).multiplyScalar(shade);
    mesh.setColorAt(this.slot[bubble.id], this.tone);
  }

  private flush() {
    for (const mesh of [this.film, this.domes, this.bigs])
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    this.film.instanceMatrix.needsUpdate = true;
  }

  private write() {
    for (const bubble of this.bubbles) {
      const { id } = bubble;
      const mesh = bubble.isBig ? this.bigs : this.domes,
        grow = bubble.isBig ? 2.05 : 1;
      const raw = this.puff[id],
        puffed = Math.abs(raw),
        height = puffed > FLAT ? puffed : FLAT,
        full = unit(height);
      // 눌릴수록 옆으로 퍼지고, 한계까지 눌리면 부들부들 떤다
      const own = this.time + id,
        tremble = swing(own, 58) * 0.035 * this.strain[id];
      const wide = DOME_RADIUS * grow * (1.12 - full * 0.12 + tremble);
      const tall = DOME_HEIGHT * grow * height;
      layOn(this.at, bubble, 0);
      this.size.set(wide, tall, wide);
      this.matrix.compose(this.at, this.upright, this.size);
      mesh.setMatrixAt(this.slot[id], this.matrix);
    }
    this.domes.instanceMatrix.needsUpdate = true;
    this.bigs.instanceMatrix.needsUpdate = true;
  }

  // 판 넘기기: 다 쓴 판은 뒤집히며 아바타 뒤로 날아가고, 새 판은 상자에서 나와 펴진다
  private turn(round: Round) {
    const { root } = this;
    if (round.mode !== "turn") {
      root.position.set(0, 0, 0);
      root.rotation.set(0, 0, 0);
      root.scale.setScalar(1);
      return;
    }
    const passed = 1 - round.turnFor / TURN;
    if (passed < SWAP_AT) {
      const out = passed / SWAP_AT,
        eased = out * out,
        arc = swing(out, Math.PI) * 0.55;
      root.position.copy(TOSS_TO).multiplyScalar(eased);
      root.position.y += arc;
      const flip = -eased * 2.7,
        roll = eased * 0.8,
        small = 1 - eased * 0.82;
      root.rotation.set(flip, 0, roll);
      root.scale.setScalar(small);
      return;
    }
    const back = 1 - (passed - SWAP_AT) / (1 - SWAP_AT),
      eased = back * back * back;
    root.position.copy(DEAL_FROM).multiplyScalar(eased);
    const fold = eased * 1.3,
      roll = -eased * 0.5,
      small = 1 - eased * 0.8;
    root.rotation.set(fold, 0, roll);
    root.scale.setScalar(small);
  }
}
