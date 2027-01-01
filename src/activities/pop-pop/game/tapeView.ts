import * as THREE from "three";

import { swing, unit } from "@/lib/game-kit/maths";

import { CELL, DOME_HEIGHT, FILM_Y, xOf, zOf } from "./layout";
import { drain } from "./maths";
import { LABEL, TAPE } from "./palette";
import type { Tape } from "./sheets";

// 테이프 한 줄의 그림: 방울 위에 붙은 띠와, 접혀 올라온 잡는 끝. 뜯으면 뜯긴 만큼이 돌돌 말려 손가락을 따라가고,
// 끝까지 뜯기면 말린 뭉치가 튕겨 나간다

/** 띠의 폭과 두께(m) */
const WIDTH = CELL * 0.6,
  THICK = 0.004;
/** 띠가 놓이는 높이(방울 머리 위) */
const REST_Y = FILM_Y + DOME_HEIGHT * 0.92;
/** 뜯겨 나간 뭉치가 날아가는 시간(초) */
const FLY = 0.5;

/** 말린 테이프의 폭과 눕히는 각 */
const ROLL_WIDE = WIDTH * 1.04,
  QUARTER = Math.PI / 2;
/** 잡는 끝(접혀 올라온 종이): 길이·두께·폭·붙은 자리·가운데 */
const TAB = {
  long: CELL * 0.5,
  thick: THICK * 1.5,
  wide: WIDTH * 1.08,
  at: CELL * 0.12,
  middle: CELL * 0.25,
};

/** 테이프 한 줄 */
export class TapeView {
  readonly root = new THREE.Group();
  private readonly strip: THREE.Mesh;
  private readonly roll: THREE.Mesh;
  private readonly tab: THREE.Mesh;
  private length = 1;
  private time = 0;
  private wobble = 0;
  /** 뜯겨 나간 뒤 지난 시간(붙어 있으면 -1) */
  private flown = -1;

  constructor() {
    const sticky = new THREE.MeshStandardMaterial({ color: TAPE, roughness: 0.3 }),
      paper = new THREE.MeshStandardMaterial({ color: LABEL, roughness: 0.5 });
    // 띠는 왼쪽 끝이 원점이라 길이만 줄이면 뜯긴 자리부터 남는다
    const band = new THREE.BoxGeometry(1, THICK, WIDTH);
    band.translate(0.5, 0, 0);
    this.strip = new THREE.Mesh(band, sticky);
    const tube = new THREE.CylinderGeometry(1, 1, ROLL_WIDE, 16);
    tube.rotateX(QUARTER);
    this.roll = new THREE.Mesh(tube, sticky);
    const flap = new THREE.BoxGeometry(TAB.long, TAB.thick, TAB.wide);
    flap.translate(TAB.middle, 0, 0);
    this.tab = new THREE.Mesh(flap, paper);
    for (const mesh of [this.strip, this.roll, this.tab]) mesh.castShadow = true;
    this.root.add(this.strip, this.roll, this.tab);
    this.root.visible = false;
  }

  /** 새 판의 테이프를 붙인다(없으면 감춘다) */
  stick(tape: Tape | null) {
    this.root.visible = tape !== null;
    this.flown = -1;
    this.wobble = 0;
    if (!tape) return;
    const du = tape.to.u - tape.from.u,
      dv = tape.to.v - tape.from.v,
      span = Math.hypot(du, dv);
    this.length = (span + 1) * CELL;
    // 첫 칸의 바깥 끝에서 시작한다
    const startU = tape.from.u - (du / span) * 0.5,
      startV = tape.from.v - (dv / span) * 0.5;
    const x = xOf(startU),
      z = zOf(startV);
    this.root.position.set(x, REST_Y, z);
    this.root.rotation.y = Math.atan2(-dv, du);
    this.strip.visible = true;
    this.tab.visible = true;
  }

  /** 안 떨어진다 — 부르르 */
  shake() {
    this.wobble = 1;
  }

  /** 끝까지 뜯겼다 */
  rip() {
    this.flown = 0;
  }

  update(tape: Tape | null, isHeld: boolean, dt: number) {
    if (!tape || !this.root.visible) return;
    this.time += dt;
    this.wobble = drain(this.wobble, 4, dt);
    if (this.flown >= 0) {
      this.fly(dt);
      return;
    }
    const peeled = tape.peel * this.length,
      left = this.length - peeled,
      rest = left > 0.0001 ? left : 0.0001;
    const shiver = swing(this.time, 70) * 0.004 * this.wobble;
    this.strip.position.set(peeled, 0, shiver);
    this.strip.scale.x = rest;
    const radius = 0.01 + Math.sqrt(tape.peel) * 0.026;
    this.roll.visible = tape.peel > 0.01;
    this.roll.scale.set(radius, radius, 1);
    this.roll.position.set(peeled, radius, shiver);
    this.roll.rotation.z = -peeled / 0.02;
    // 잡는 끝은 까딱까딱 — 여기를 잡으라고
    const beckon = swing(this.time, 5) * 0.16 + this.wobble * 0.5,
      held = isHeld ? 0.5 : 0;
    this.tab.visible = tape.peel <= 0.01;
    this.tab.rotation.z = 2.5 - beckon - held;
    this.tab.position.set(TAB.at, THICK, 0);
  }

  dispose() {
    this.strip.geometry.dispose();
    this.roll.geometry.dispose();
    this.tab.geometry.dispose();
    for (const mesh of [this.strip, this.tab]) (mesh.material as THREE.Material).dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  private fly(dt: number) {
    this.flown += dt;
    const t = this.flown / FLY;
    this.strip.visible = false;
    this.tab.visible = false;
    this.roll.visible = t < 1;
    const left = 1 - t,
      shrink = unit(left) * 0.036;
    this.roll.scale.set(shrink, shrink, 1);
    this.roll.position.x += dt * 0.5;
    this.roll.position.y = 0.036 + swing(t, Math.PI) * 0.22;
    this.roll.rotation.z -= dt * 22;
  }
}
