import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";

import { toWorld, TOP_Y, UNIT } from "./field";
import {
  EYE,
  GLINT,
  HATCH_RED,
  HATCH_WHITE,
  RING,
  SLIT,
  STICKER as STICKER_RED,
  TAPE,
  TORN,
} from "./palette";
import type { Line } from "./path";
import { pointAt } from "./path";
import { Solid, toyMaterial } from "./solid";
import type { Span, Tape } from "./tapes";
import { LAND, STICKER_CLEAR } from "./tapes";

// 상자 윗면에 붙은 것들: 테이프(도톰한 띠), 칼이 지나가 갈라진 틈, "살살" 구간의 빗금 막대, 파손주의 딱지와 고리.
// 상자가 바뀔 때마다 새로 짓고, 뜯긴 길이만큼 틈이 자란다

/** 테이프의 두께(m) · 빗금 막대 사이(상자 칸) */
const THICK = 0.004,
  HATCH_EVERY = 16;
/** 한 줄에 놓을 수 있는 틈 토막의 가장 많은 수(가장 꺾인 테이프의 마디 수) */
const PIECES = 8;
/** 세워 만든 고리를 상자 윗면에 눕히는 돌림(rad) */
const QUARTER = Math.PI / 2;
/** 고리가 숨 쉬듯 커졌다 작아지는 빠르기(라디안/초) */
const PULSE = 6;

/** 무대에 놓인 선의 한 마디 */
interface Leg {
  from: number;
  length: number;
  x: number;
  z: number;
  turn: number;
}

/** 상자 윗면의 테이프 */
export class TapeArt {
  readonly root = new THREE.Group();
  private readonly material = toyMaterial(0.35);
  private readonly tornMaterial = new THREE.MeshStandardMaterial({ color: TORN, roughness: 0.9 });
  private readonly slitMaterial = new THREE.MeshStandardMaterial({ color: SLIT, roughness: 0.9 });
  private readonly ringMaterial = new THREE.MeshStandardMaterial({
    color: RING,
    roughness: 0.3,
    emissive: RING,
    emissiveIntensity: 0.25,
  });
  private readonly piece = new THREE.BoxGeometry(1, 1, 1).translate(0.5, 0, 0);
  private readonly hoop = new THREE.TorusGeometry(1, 0.16, 8, 28).rotateX(QUARTER);
  private readonly torn: THREE.Mesh[] = [];
  private readonly slits: THREE.Mesh[] = [];
  private readonly rings: THREE.Mesh[] = [];
  private fixed: THREE.Mesh | null = null;
  private legs: Leg[] = [];
  private tape: Tape | null = null;
  /** 화면에 보이는 뜯긴 길이 — 다시 붙을 때는 스르륵 줄어든다 */
  private shown = 0;
  private time = 0;

  constructor() {
    for (let i = 0; i < PIECES; i += 1) {
      const torn = new THREE.Mesh(this.piece, this.tornMaterial),
        slit = new THREE.Mesh(this.piece, this.slitMaterial);
      this.torn.push(torn);
      this.slits.push(slit);
      this.root.add(torn, slit);
    }
    for (let i = 0; i < 4; i += 1) {
      const ring = new THREE.Mesh(this.hoop, this.ringMaterial);
      this.rings.push(ring);
      this.root.add(ring);
    }
  }

  /** 새 상자의 테이프를 붙인다 */
  lay(tape: Tape) {
    this.tape = tape;
    this.shown = 0;
    this.legs = legsOf(tape.line);
    if (this.fixed) {
      this.fixed.removeFromParent();
      this.fixed.geometry.dispose();
    }
    this.fixed = buildFixed(tape, this.legs).mesh(this.material);
    this.fixed.castShadow = false;
    this.root.add(this.fixed);
    const wide = tape.reach * 2 * UNIT;
    this.legs.forEach((leg, index) => {
      for (const [mesh, share, lift] of [
        [this.torn[index], 0.62, 1.2],
        [this.slits[index], 0.22, 1.5],
      ] as const) {
        const y = TOP_Y + THICK * lift,
          across = wide * share;
        mesh.position.set(leg.x, y, leg.z);
        mesh.rotation.y = leg.turn;
        mesh.scale.set(0.001, THICK, across);
      }
    });
    this.torn.forEach((mesh, index) => (mesh.visible = index < this.legs.length));
    this.slits.forEach((mesh, index) => (mesh.visible = index < this.legs.length));
  }

  /** 한 프레임: 뜯긴 길이(cut)만큼 틈을 벌리고, 고리(다음에 갈 데)를 놓는다. haste: 살살 구간에서의 빠르기(0..1+) */
  update(dt: number, cut: number, haste: number) {
    const { tape } = this;
    if (!tape) return;
    this.time += dt;
    const closing = this.shown + (cut - this.shown) * ease(16, dt);
    this.shown = cut > this.shown ? cut : closing;
    this.legs.forEach((leg, index) => {
      const into = this.shown - leg.from,
        done = THREE.MathUtils.clamp(into, 0, leg.length),
        length = done * UNIT,
        long = Math.max(0.001, length);
      this.torn[index].scale.x = long;
      this.slits[index].scale.x = long;
    });
    this.placeRings(tape, cut);
    // 살살 구간을 빨리 그을수록 빗금이 달아오른다
    const heat = THREE.MathUtils.clamp(haste, 0, 1);
    const glow = heat * 0.5;
    this.material.emissive.setRGB(glow, 0, 0);
  }

  /** 치운다 */
  dispose() {
    this.root.removeFromParent();
    this.fixed?.geometry.dispose();
    this.piece.dispose();
    this.hoop.dispose();
    for (const material of [this.material, this.tornMaterial, this.slitMaterial, this.ringMaterial])
      material.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  // 고리: 끝(여기 닿으면 뜯긴다)과, 아직 안 넘은 스티커마다 그 앞(여기서 손을 뗀다)
  private placeRings(tape: Tape, cut: number) {
    const { line, stickers, reach } = tape,
      beat = this.time * PULSE,
      pulse = Math.sin(beat) * 0.08,
      ahead = stickers.filter((sticker) => cut < sticker.to),
      lands = ahead.map((sticker) => sticker.from - LAND / 2),
      spots = [line.total, ...lands],
      size = reach * UNIT * (1.05 + pulse),
      y = TOP_Y + THICK * 2;
    this.rings.forEach((ring, index) => {
      ring.visible = index < spots.length;
      if (!ring.visible) return;
      const spot = pointAt(line, spots[index]),
        { x, z } = toWorld(spot);
      ring.position.set(x, y, z);
      ring.scale.setScalar(size);
    });
  }
}

/* ─── 내부 ─────────────────────────── */

function legsOf(line: Line): Leg[] {
  const { points, marks } = line,
    legs: Leg[] = [];
  for (let i = 0; i + 1 < points.length; i += 1) {
    const a = toWorld(points[i]),
      next = points[i + 1],
      b = toWorld(next),
      dz = b.z - a.z,
      dx = b.x - a.x,
      turn = -Math.atan2(dz, dx),
      length = marks[i + 1] - marks[i];
    legs.push({ from: marks[i], length, x: a.x, z: a.z, turn });
  }
  return legs;
}

// 뜯어도 그대로 있는 것들: 테이프 띠, 빗금 막대, 딱지
function buildFixed(tape: Tape, legs: readonly Leg[]): Solid {
  const solid = new Solid(),
    { line, reach, gentle, stickers } = tape,
    wide = reach * 2 * UNIT,
    round = reach * UNIT;
  for (const leg of legs) {
    const long = leg.length * UNIT,
      half = long / 2,
      x = leg.x + Math.cos(leg.turn) * half,
      z = leg.z - Math.sin(leg.turn) * half;
    solid.box([long, THICK, wide], TAPE, { at: [x, TOP_Y, z], turn: [0, leg.turn, 0] }, 0.001);
    solid.tube(round, round, THICK, TAPE, { at: [leg.x, TOP_Y, leg.z] });
  }
  const tip = line.points[line.points.length - 1],
    end = toWorld(tip);
  solid.tube(round, round, THICK, TAPE, { at: [end.x, TOP_Y, end.z] });
  if (gentle) addHatch(solid, tape, gentle);
  for (const sticker of stickers) addSticker(solid, tape, sticker);
  return solid;
}

// "살살" 구간: 테이프를 비스듬히 가로지르는 빨강·하양 막대
function addHatch(solid: Solid, tape: Tape, gentle: Span) {
  const { line, reach } = tape,
    long = reach * 2.5 * UNIT,
    y = TOP_Y + THICK * 0.8,
    bars = (gentle.to - gentle.from) / HATCH_EVERY,
    count = Math.floor(bars);
  for (let i = 0; i <= count; i += 1) {
    const along = gentle.from + i * HATCH_EVERY,
      spot = pointAt(line, along),
      { x, z } = toWorld(spot),
      turn = headingAt(line, along) + 0.9,
      color = i % 2 === 0 ? HATCH_RED : HATCH_WHITE;
    solid.box([long, THICK, 0.011], color, { at: [x, y, z], turn: [0, turn, 0] }, 0.001);
  }
}

// 파손주의 딱지: 테이프를 덮은 빨간 판에 눈 둘 — 긋지 말라고 쳐다본다
function addSticker(solid: Solid, tape: Tape, sticker: Span) {
  const { line, reach } = tape,
    middle = (sticker.from + sticker.to - STICKER_CLEAR) / 2,
    spot = pointAt(line, middle),
    { x, z } = toWorld(spot),
    turn = headingAt(line, middle),
    long = (sticker.to - sticker.from - STICKER_CLEAR) * UNIT,
    wide = reach * 3.4 * UNIT,
    y = TOP_Y + 0.006,
    eyeY = y + 0.008,
    pupilY = eyeY + 0.004;
  solid.box([long, 0.012, wide], STICKER_RED, { at: [x, y, z], turn: [0, turn, 0] }, 0.005);
  for (const side of [-1, 1]) {
    const across = side * wide * 0.2,
      ex = x + Math.sin(turn) * across,
      ez = z + Math.cos(turn) * across;
    solid.ball(0.011, GLINT, { at: [ex, eyeY, ez], size: [1, 0.5, 1] });
    solid.ball(0.006, EYE, { at: [ex, pupilY, ez], size: [1, 0.5, 1] });
  }
}

// 선의 along 자리에서 테이프가 뻗는 쪽(무대의 y 축 돌림)
function headingAt(line: Line, along: number): number {
  const before = along - 1,
    after = along + 1,
    here = pointAt(line, before),
    there = pointAt(line, after),
    dy = there.y - here.y,
    dx = there.x - here.x;
  return -Math.atan2(dy, dx);
}
