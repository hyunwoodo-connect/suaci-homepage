import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";
import { Solid, drawTexture, toyMaterial } from "@/lib/game-kit/solid";
import { INK, LIME } from "@/lib/game-kit/theme";

import { toWorld, TOP_Y, UNIT } from "./field";
import {
  ARROW,
  CALM,
  EYE,
  FLAG,
  GLINT,
  HATCH_RED,
  HATCH_WHITE,
  HOT,
  PIN_OFF,
  PIN_ON,
  POLE,
  RING,
  SLIT,
  STICKER as STICKER_RED,
  TAPE,
  TORN,
  WARM,
} from "./palette";
import type { Line, Point } from "./path";
import { pointAt } from "./path";
import type { Span, Tape } from "./tapes";
import { LAND, STICKER_CLEAR } from "./tapes";

// 상자 윗면에 붙은 것들: 테이프(도톰한 띠), 칼이 지나가 갈라진 틈, "살살" 구간의 빗금 막대, 파손주의 딱지와 고리.
// 처음 자리에는 손 그림이 톡톡 짚고 화살표가 흐른다(여기서부터 이쪽으로), 끝에는 깃발이 서 있다.
// 꺾이는 모서리마다 단추가 있어 잡아 두면 초록으로 바뀐다(삐끗해도 거기까지만 돌아간다).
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
/** 흐르는 화살표: 수 · 처음 자리에서 흘러가는 길이(상자 칸) · 빠르기(상자 칸/초) */
const ARROWS = 3,
  FLOW = 66,
  FLOW_SPEED = 80;
/** 손 그림의 크기(m) · 톡톡 짚는 높이(m) */
const HAND = 0.15,
  TAP_HIGH = 0.035;
/** 손 그림 안에서 검지 끝의 자리(왼쪽에서 · 아래에서, 0..1) */
const TIP_U = 52 / 128,
  TIP_V = 1 - 12 / 128;
/** 짚은 자리에서 파문이 퍼지는 시간(초) */
const RIPPLE_SECONDS = 0.45;
/** 찢긴 자국이 남는 시간(초) */
const SCAR_SECONDS = 1;

/** 이번 프레임에 보여 줄 것 */
export interface TapeView {
  /** 뜯긴 길이 */
  cut: number;
  /** 손 그림이 있을 자리(길이): 다시 긋기 시작하는 데, 시작 전에는 시연하는 자리 */
  start: number;
  /** 칼을 쥐고 있나(손 그림을 감춘다) · 시연의 손이 누르고 있나 */
  isHeld: boolean;
  isDemoDown: boolean;
  /** 삐끗하면 돌아갈 데(길이) — 거기까지의 단추가 초록이다 */
  kept: number;
  /** 살살 구간에서의 빠르기(한계의 몇 배, 구간 밖은 -1) */
  heat: number;
}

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
  private readonly endMaterial = new THREE.MeshStandardMaterial({
    color: RING,
    roughness: 0.6,
    transparent: true,
    opacity: 0.4,
  });
  private readonly arrowMaterial = new THREE.MeshBasicMaterial({ color: ARROW });
  private readonly pinOff = new THREE.MeshStandardMaterial({ color: PIN_OFF, roughness: 0.5 });
  private readonly pinOn = new THREE.MeshStandardMaterial({
    color: PIN_ON,
    roughness: 0.3,
    emissive: PIN_ON,
    emissiveIntensity: 0.4,
  });
  private readonly haloMaterial = new THREE.MeshBasicMaterial({ color: CALM });
  private readonly scarMaterial = new THREE.MeshBasicMaterial({ color: SLIT, transparent: true });
  private readonly rippleMaterial = new THREE.MeshBasicMaterial({
    color: LIME,
    transparent: true,
    depthTest: false,
  });
  private readonly handMap = drawTexture(128, 128, drawHand);
  private readonly handMaterial = new THREE.SpriteMaterial({ map: this.handMap, depthTest: false });
  private readonly hand = new THREE.Sprite(this.handMaterial);
  private readonly chevron = buildChevron();
  private readonly stud = new THREE.CylinderGeometry(1, 1, 1, 16);
  private readonly arrows: THREE.Mesh[] = [];
  private readonly pins: THREE.Mesh[] = [];
  private readonly halo: THREE.Mesh;
  private readonly ripple: THREE.Mesh;
  /** 파문이 퍼진 시간(초) · 지난 프레임에 손 그림이 떠 있던 높이 */
  private rippleFor = RIPPLE_SECONDS;
  private lastTap = 0;
  private readonly scarMesh: THREE.Mesh;
  private readonly calm = new THREE.Color(CALM);
  private readonly warm = new THREE.Color(WARM);
  private readonly hot = new THREE.Color(HOT);
  /** 찢긴 자국이 남은 시간(초) · 손 그림이 튀는 만큼(0..1) */
  private scarFor = 0;
  private nudged = 0;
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
      // 첫 고리는 끝의 것: 흐리게 둔다(눈에 띄는 것은 처음 자리여야 한다)
      const material = i === 0 ? this.endMaterial : this.ringMaterial,
        ring = new THREE.Mesh(this.hoop, material);
      this.rings.push(ring);
      this.root.add(ring);
    }
    for (let i = 0; i < ARROWS; i += 1) {
      const arrow = new THREE.Mesh(this.chevron, this.arrowMaterial);
      this.arrows.push(arrow);
      this.root.add(arrow);
    }
    for (let i = 0; i < PIECES; i += 1) {
      const pin = new THREE.Mesh(this.stud, this.pinOff);
      this.pins.push(pin);
      this.root.add(pin);
    }
    this.halo = new THREE.Mesh(this.hoop, this.haloMaterial);
    this.scarMesh = buildScar().mesh(this.scarMaterial);
    this.scarMesh.castShadow = false;
    this.scarMesh.visible = false;
    this.ripple = new THREE.Mesh(this.hoop, this.rippleMaterial);
    this.ripple.renderOrder = 9;
    this.hand.renderOrder = 10;
    this.hand.center.set(TIP_U, TIP_V);
    this.root.add(this.halo, this.scarMesh, this.ripple, this.hand);
  }

  /** 삐끗한 자리(상자 칸)에 찢긴 자국을 잠깐 남긴다 */
  scar(spot: Point) {
    const { x, z } = toWorld(spot),
      y = TOP_Y + THICK * 3;
    this.scarMesh.position.set(x, y, z);
    this.scarMesh.rotation.y = x * 40;
    this.scarFor = SCAR_SECONDS;
  }

  /** 칼을 쥐었다: 칼끝에서 파문이 퍼진다 */
  ping() {
    this.rippleFor = 0;
  }

  /** 처음 자리의 손 그림이 "여기서부터" 하고 튄다 */
  nudge() {
    this.nudged = 1;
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
    const stud = tape.reach * UNIT * 0.42,
      pinY = TOP_Y + THICK * 1.6,
      pinTall = THICK * 2;
    this.pins.forEach((pin, index) => {
      // 첫 마디의 처음은 모서리가 아니다
      const leg = this.legs[index + 1];
      pin.visible = leg !== undefined;
      if (!leg) return;
      pin.position.set(leg.x, pinY, leg.z);
      pin.scale.set(stud, pinTall, stud);
    });
    this.scarFor = 0;
  }

  /** 한 프레임: 뜯긴 길이만큼 틈을 벌리고, 처음 자리의 손 그림과 화살표·고리·단추를 놓는다 */
  update(dt: number, view: TapeView) {
    const { tape } = this,
      { cut, heat } = view;
    if (!tape) return;
    this.time += dt;
    this.nudged *= 1 - ease(5, dt);
    this.rippleFor += dt;
    this.scarFor -= dt;
    this.guide(tape, view);
    this.mark(tape, view);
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
    const rush = THREE.MathUtils.clamp(heat, 0, 1);
    const glow = rush * 0.5;
    this.material.emissive.setRGB(glow, 0, 0);
  }

  /** 치운다 */
  dispose() {
    this.root.removeFromParent();
    this.fixed?.geometry.dispose();
    this.scarMesh.geometry.dispose();
    this.handMap.dispose();
    for (const shape of [this.piece, this.hoop, this.chevron, this.stud]) shape.dispose();
    for (const material of [
      this.material,
      this.tornMaterial,
      this.slitMaterial,
      this.ringMaterial,
      this.endMaterial,
      this.arrowMaterial,
      this.pinOff,
      this.pinOn,
      this.haloMaterial,
      this.scarMaterial,
      this.rippleMaterial,
      this.handMaterial,
    ])
      material.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  // 처음 자리: 손 그림이 톡톡 짚고(시연 때는 누른 채 끌고 간다), 화살표가 그을 쪽으로 흐른다
  private guide(tape: Tape, view: TapeView) {
    const { line, reach } = tape,
      { start, isHeld, isDemoDown } = view,
      spot = pointAt(line, start),
      { x, z } = toWorld(spot),
      beat = this.time * 5,
      wave = Math.sin(beat),
      tap = isDemoDown ? 0 : Math.abs(wave) * TAP_HIGH,
      jump = this.nudged * 0.08,
      y = TOP_Y + 0.01 + tap + jump,
      size = HAND * (1 + this.nudged * 0.5),
      wide = reach * UNIT * 0.8,
      arrowY = TOP_Y + THICK * 2.2;
    this.hand.visible = !isHeld;
    this.hand.position.set(x, y, z);
    this.hand.scale.setScalar(size);
    // 손끝이 닿는 순간(그리고 칼을 쥔 순간)마다 파문이 퍼진다
    if (!isHeld && !isDemoDown && tap < this.lastTap && tap < 0.004) this.rippleFor = 0;
    this.lastTap = tap;
    this.spread(x, z, reach);
    this.arrows.forEach((arrow, index) => {
      const drift = this.time * FLOW_SPEED + (index * FLOW) / ARROWS,
        gone = drift % FLOW,
        along = start + 16 + gone,
        swell = (gone / FLOW) * Math.PI,
        fade = Math.sin(swell),
        grown = wide * (0.45 + fade * 0.55),
        at = pointAt(line, along),
        place = toWorld(at);
      arrow.visible = along < line.total - 6;
      arrow.position.set(place.x, arrowY, place.z);
      arrow.rotation.y = headingAt(line, along);
      arrow.scale.setScalar(grown);
    });
  }

  // 파문: 짚은 자리에서 고리가 커지며 옅어진다
  private spread(x: number, z: number, reach: number) {
    const gone = this.rippleFor / RIPPLE_SECONDS,
      wide = reach * UNIT * (0.5 + gone * 1.7),
      y = TOP_Y + THICK * 2.6;
    this.ripple.visible = gone < 1;
    this.ripple.position.set(x, y, z);
    this.ripple.scale.setScalar(wide);
    this.rippleMaterial.opacity = 1 - gone;
  }

  // 단추(잡아 둔 모서리는 초록) · 빠르기 고리(살살 구간에서 칼 둘레, 초록 → 노랑 → 빨강) · 찢긴 자국
  private mark(tape: Tape, view: TapeView) {
    const { line, reach } = tape,
      { cut, kept, heat } = view,
      corners = line.marks.slice(1, -1);
    this.pins.forEach((pin, index) => {
      const isKept = index < corners.length && corners[index] <= kept;
      pin.material = isKept ? this.pinOn : this.pinOff;
    });
    const level = THREE.MathUtils.clamp(heat, 0, 1),
      early = level / 0.7,
      late = (level - 0.7) / 0.3,
      { color } = this.haloMaterial,
      tip = pointAt(line, cut),
      { x, z } = toWorld(tip),
      haloY = TOP_Y + THICK * 2.4,
      haloSize = reach * UNIT * (1.25 + level * 0.9);
    if (level < 0.7) color.lerpColors(this.calm, this.warm, early);
    else color.lerpColors(this.warm, this.hot, late);
    this.halo.visible = heat >= 0;
    this.halo.position.set(x, haloY, z);
    this.halo.scale.setScalar(haloSize);
    const left = this.scarFor / SCAR_SECONDS,
      shown = THREE.MathUtils.clamp(left, 0, 1),
      pop = 1.3 - shown * 0.3;
    this.scarMesh.visible = this.scarFor > 0;
    this.scarMesh.scale.setScalar(pop);
    const solid = shown * 2.5;
    this.scarMaterial.opacity = Math.min(1, solid);
  }

  // 고리: 끝(여기 닿으면 뜯긴다)과, 아직 안 넘은 스티커마다 그 앞(여기서 손을 뗀다)
  private placeRings(tape: Tape, cut: number) {
    const { line, stickers, reach } = tape,
      beat = this.time * PULSE,
      pulse = Math.sin(beat) * 0.08,
      ahead = stickers.filter((sticker) => cut < sticker.to),
      lands = ahead.map((sticker) => sticker.from - LAND / 2),
      spots = [line.total, ...lands],
      size = reach * UNIT * (1.05 + pulse),
      endSize = reach * UNIT * 0.9,
      y = TOP_Y + THICK * 2;
    this.rings.forEach((ring, index) => {
      ring.visible = index < spots.length;
      if (!ring.visible) return;
      const spot = pointAt(line, spots[index]),
        { x, z } = toWorld(spot);
      ring.position.set(x, y, z);
      const wide = index === 0 ? endSize : size;
      ring.scale.setScalar(wide);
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
    { line, reach, gentles, stickers } = tape,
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
  // 끝의 깃발: 깃대와 삼각 깃
  const poleY = TOP_Y + 0.05,
    flagY = TOP_Y + 0.085,
    flagX = end.x + 0.026;
  solid.tube(0.004, 0.004, 0.1, POLE, { at: [end.x, poleY, end.z] });
  solid.tube(0, 0.02, 0.05, FLAG, {
    at: [flagX, flagY, end.z],
    turn: [0, 0, -QUARTER],
    size: [1, 1, 0.25],
  });
  for (const gentle of gentles) addHatch(solid, tape, gentle);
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

// 그을 쪽을 가리키는 화살표 하나(납작한 ">" 꼴, +x 를 가리킨다)
function buildChevron(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0.6, 0);
  shape.lineTo(-0.4, 0.6);
  shape.lineTo(-0.1, 0);
  shape.lineTo(-0.4, -0.6);
  shape.closePath();
  return new THREE.ShapeGeometry(shape).rotateX(-QUARTER);
}

// 찢긴 자국: 지그재그로 긁힌 세 줄
function buildScar(): Solid {
  const solid = new Solid();
  solid.box([0.05, 0.003, 0.008], SLIT, { at: [-0.018, 0, -0.012], turn: [0, 0.7, 0] }, 0.001);
  solid.box([0.05, 0.003, 0.008], SLIT, { at: [0.008, 0, 0.004], turn: [0, -0.7, 0] }, 0.001);
  solid.box([0.04, 0.003, 0.008], SLIT, { at: [0.03, 0, 0.02], turn: [0, 0.7, 0] }, 0.001);
  return solid;
}

// 손 그림: 검지를 편 손(다른 게임의 시연과 같은 그림) — 검지 끝이 짚는 자리다
function drawHand(pen: CanvasRenderingContext2D) {
  const hand = new Path2D(
    "M18 4c3 0 5 2 5 5v17l2-.5c2-2 6-1.5 7 1 2.5-1.5 6-.5 7 2 3-.5 5.5 1.5 5.5 5v10c0 9-6 15-15 15h-3c-6 0-9-3-12-8L7 37c-2-3.5 2.5-7 5.5-4l.5.5V9c0-3 2-5 5-5z",
  );
  pen.translate(16, 4);
  pen.scale(2, 2);
  pen.lineJoin = "round";
  pen.lineWidth = 3;
  pen.strokeStyle = INK;
  pen.fillStyle = LIME;
  pen.fill(hand);
  pen.stroke(hand);
}
