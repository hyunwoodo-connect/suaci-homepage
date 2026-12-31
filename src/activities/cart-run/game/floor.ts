import * as THREE from "three";

import { drawTexture } from "@/lib/game-kit/solid";
import { INK, LIME, REDUCED_MOTION } from "@/lib/game-kit/theme";

import type { Lane } from "./course";
import { gateOf, slideOf, spotOn } from "./course";
import { bestOf } from "./rules";
import { DARK, GAP } from "./racks";
import { FACING } from "./world";

// 바닥: 타일, 통로의 길, 모서리마다 누를 때를 알리는 초록 띠와 화살표, 젖은 자리, 1+1 표시

/** 바닥에 눕힌 돌림 */
const LYING = -Math.PI / 2;
const LANES = 14,
  BANDS = 6;
const PATHS = ["#ffe6c4", "#ffd9e0", "#d3ecfa", "#c3bfee"] as const;
/** 눌렀어야 할 띠가 번쩍이는 시간(초) */
const HINT = 0.95;
const TWIN = "#ffc2dc";

/** 모서리 하나의 표시 */
interface Band {
  root: THREE.Group;
  good: Sheet;
  best: Sheet;
  arrow: Sheet;
}
type Sheet = THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;

/** 바닥 */
export class Floor {
  readonly root = new THREE.Group();
  private readonly tiles: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial>;
  private readonly paths: THREE.InstancedMesh;
  private readonly bands: Band[] = [];
  private readonly puddles: THREE.Mesh[] = [];
  private readonly twins: THREE.Mesh[] = [];
  private readonly spot = new THREE.Object3D();
  private readonly tint = new THREE.Color();
  private readonly pale = new THREE.Color("#d3ee8e");
  private readonly strong = new THREE.Color(LIME);
  private readonly straight = straightShape();
  private readonly bent = arrowShape();
  private readonly hint = makeHint();
  private hinted = HINT;
  private readonly white = new THREE.Color("#ffffff");
  private readonly warm = new THREE.Color("#ff8a5c");

  constructor() {
    const map = drawTexture(128, 128, (pen) => {
      pen.fillStyle = "#ffffff";
      pen.fillRect(0, 0, 128, 128);
      pen.fillStyle = "#f0ebf2";
      pen.fillRect(0, 0, 64, 64);
      pen.fillRect(64, 64, 64, 64);
    });
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(30, 30);
    const paint = new THREE.MeshStandardMaterial({ map, color: "#cbb3cf", roughness: 0.6 });
    const ground = new THREE.PlaneGeometry(60, 60);
    this.tiles = new THREE.Mesh(ground, paint);
    this.tiles.rotation.x = LYING;
    this.tiles.receiveShadow = true;
    const unit = new THREE.PlaneGeometry(1, 1);
    unit.rotateX(LYING);
    const smooth = new THREE.MeshStandardMaterial({ roughness: 0.4 });
    this.paths = new THREE.InstancedMesh(unit, smooth, LANES);
    this.paths.receiveShadow = true;
    this.paths.frustumCulled = false;
    this.root.add(this.tiles, this.paths);
    for (let i = 0; i < BANDS; i += 1) {
      const band = makeBand();
      this.bands.push(band);
      this.root.add(band.root);
    }
    this.hint.renderOrder = 4;
    this.hint.visible = false;
    this.root.add(this.hint);
    for (let i = 0; i < 4; i += 1) {
      const puddle = makePuddle(),
        twin = makeTwin();
      this.puddles.push(puddle);
      this.twins.push(twin);
      this.root.add(puddle, twin);
    }
  }

  /** 통로들에 맞춰 길을 깐다 */
  build(lanes: readonly Lane[], darkTo: number) {
    let puddle = 0,
      twin = 0;
    const shown = lanes.slice(-LANES);
    this.paths.count = shown.length;
    for (const [i, lane] of shown.entries()) {
      const next = lane.turn,
        ahead = next ? next.half + GAP : 0,
        from = -lane.back - GAP,
        to = lane.length + ahead,
        middle = (from + to) / 2,
        [u, v] = spotOn(lane, middle, 0),
        long = to - from,
        wide = (lane.half + GAP) * 2,
        isAcross = lane.dir === 0,
        { spot } = this;
      const y = 0.004 + (lane.id % 9) * 0.0012,
        sizeX = isAcross ? long : wide,
        sizeZ = isAcross ? wide : long,
        lit = lane.isTwin ? TWIN : PATHS[lane.zone],
        color = lane.id < darkTo ? DARK : lit;
      spot.position.set(u, y, -v);
      spot.scale.set(sizeX, 1, sizeZ);
      spot.updateMatrix();
      this.paths.setMatrixAt(i, spot.matrix);
      this.tint.set(color);
      this.paths.setColorAt(i, this.tint);
      if (lane.isWet && puddle < this.puddles.length) {
        this.wet(this.puddles[puddle], lane);
        puddle += 1;
      }
      if (lane.straight && lane.turn && twin < this.twins.length) {
        this.mark(this.twins[twin], lane.straight);
        twin += 1;
      }
    }
    for (const [i, sheet] of this.puddles.entries()) sheet.visible = i < puddle;
    for (const [i, sheet] of this.twins.entries()) sheet.visible = i < twin;
    this.paths.instanceMatrix.needsUpdate = true;
    if (this.paths.instanceColor) this.paths.instanceColor.needsUpdate = true;
  }

  /** lane 부터 이어지는 모서리에 띠를 깐다. aim: 지금 누르면 벗어나는 거리, isLive: 지금 누를 수 있다 */
  guide(lane: Lane, aim: number, isLive: boolean, time: number) {
    const corners = cornersFrom(lane);
    for (const [i, band] of this.bands.entries()) {
      const corner = corners[i],
        gate = corner ? gateOf(corner) : null,
        best = corner ? bestOf(corner) : null;
      band.root.visible = gate !== null;
      if (!corner || !gate || !best) continue;
      const middle = corner.length - slideOf(corner),
        wide = (corner.half + GAP) * 2 - 0.1,
        isNow = i === 0 && isLive,
        isOn = isNow && aim >= gate.from && aim <= gate.to,
        isBest = isOn && aim >= best.from && aim <= best.to,
        // 밝은 띠가 앞에 있으면 나머지는 뒤에, 뒤에 있으면 앞에
        isAhead = best.from === gate.from,
        restFrom = isAhead ? best.to : gate.from,
        restTo = isAhead ? gate.to : best.from;
      const from = middle + best.from,
        to = middle + best.to,
        pale = middle + restFrom,
        end = middle + restTo;
      lay(band.best, corner, from, to, wide);
      lay(band.good, corner, pale, end, wide);
      const tip = spotOn(corner, corner.length, 0),
        turn = corner.dir === 0 ? 0 : Math.PI / 2,
        phase = time * 9,
        pulse = Math.sin(phase) * 0.07;
      // 화살표는 모서리 가운데에서 갈 쪽을 가리킨다
      band.arrow.position.set(tip[0], 0.03, -tip[1]);
      band.arrow.rotation.y = turn;
      const size = isOn ? 1.18 : 0.95 + (i === 0 ? pulse : 0);
      const flipped = corner.dir === 0 ? size : -size;
      band.arrow.scale.set(size, 1, flipped);
      const fade = i === 0 ? 1 : 0.7 - i * 0.08;
      band.good.material.opacity = isOn ? 1 : fade * 0.85;
      band.best.material.opacity = fade;
      band.arrow.material.opacity = i === 0 ? 0.95 : 0.35;
      const goodColor = isOn && !isBest ? this.strong : this.pale,
        bestColor = isBest ? this.white : this.strong;
      band.good.material.color.copy(goodColor);
      band.best.material.color.copy(bestColor);
    }
  }

  /** 첫 화면의 시연: 누르기 전에는 곧은 화살표, 누르면 꺾인다 */
  bend(isBent: boolean) {
    const { arrow } = this.bands[0];
    arrow.geometry = isBent ? this.bent : this.straight;
  }

  /** 눌렀어야 할 띠를 번쩍인다 */
  flash(lane: Lane) {
    const gate = gateOf(lane);
    if (!gate) return;
    const middle = lane.length - slideOf(lane),
      from = middle + gate.from,
      to = middle + gate.to,
      wide = (lane.half + GAP) * 2 - 0.1;
    lay(this.hint, lane, from, to, wide);
    this.hint.position.y = 0.036;
    this.hinted = 0;
  }

  update(dt: number) {
    this.hinted += dt;
    const { hint, hinted } = this,
      isBright = REDUCED_MOTION || hinted % 0.3 < 0.18;
    hint.visible = hinted < HINT;
    const color = isBright ? this.warm : this.strong;
    hint.material.color.copy(color);
  }

  /** 바닥이 카트를 따라온다 */
  follow(x: number, z: number) {
    const halfX = x / 2,
      halfZ = z / 2,
      stepX = Math.round(halfX) * 2,
      stepZ = Math.round(halfZ) * 2;
    this.tiles.position.set(stepX, 0, stepZ);
  }

  dispose() {
    this.bent.dispose();
    this.straight.dispose();
    this.paths.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  private wet(sheet: THREE.Mesh, lane: Lane) {
    const along = lane.length - 0.75,
      [u, v] = spotOn(lane, along, 0),
      isAcross = lane.dir === 0,
      long = 1.75,
      wide = lane.half * 0.98;
    sheet.position.set(u, 0.018, -v);
    const sizeX = isAcross ? long : wide,
      sizeZ = isAcross ? wide : long;
    sheet.scale.set(sizeX, 1, sizeZ);
  }

  private mark(sheet: THREE.Mesh, lane: Lane) {
    const along = lane.back + 0.3,
      [u, v] = spotOn(lane, along, 0);
    sheet.position.set(u, 0.022, -v);
  }
}

/* ─── 내부 ─────────────────────────── */

// 큰길을 따라 꺾는 모서리들
function cornersFrom(lane: Lane): Lane[] {
  const corners: Lane[] = [];
  let at: Lane | null = lane;
  while (at && corners.length < BANDS) {
    if (at.turn) corners.push(at);
    // 곧장 가면 1+1 통로다: 그 끝의 모서리도 미리 보인다
    if (at.turn && at.straight?.turn && corners.length < BANDS) corners.push(at.straight);
    at = at.turn ?? at.straight;
  }
  return corners;
}

function lay(sheet: Sheet, lane: Lane, from: number, to: number, wide: number) {
  const middle = (from + to) / 2,
    [u, v] = spotOn(lane, middle, 0),
    gap = to - from,
    long = Math.max(0.01, gap),
    isAcross = lane.dir === 0;
  sheet.position.set(u, 0.026, -v);
  const sizeX = isAcross ? long : wide,
    sizeZ = isAcross ? wide : long;
  sheet.scale.set(sizeX, 1, sizeZ);
}

function makeBand(): Band {
  const root = new THREE.Group(),
    wide = square(),
    thin = square(),
    bent = arrowShape(),
    good = flat(wide, LIME),
    best = flat(thin, LIME),
    arrow = flat(bent, INK);
  arrow.renderOrder = 3;
  best.renderOrder = 2;
  root.add(good, best, arrow);
  return { root, good, best, arrow };
}

function makeHint(): Sheet {
  const shape = square();
  return flat(shape, LIME);
}

function square(): THREE.BufferGeometry {
  const plane = new THREE.PlaneGeometry(1, 1);
  plane.rotateX(LYING);
  return plane;
}

function flat(shape: THREE.BufferGeometry, color: string): Sheet {
  const paint = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const sheet: Sheet = new THREE.Mesh(shape, paint);
  sheet.renderOrder = 1;
  return sheet;
}

// ↗ 로 오다가 ↖ 로 꺾는 화살표(위에서 본 모양: +x 로 와서 -z 로 간다)
function arrowShape(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.55, -0.11);
  shape.lineTo(0.11, -0.11);
  shape.lineTo(0.11, 0.32);
  shape.lineTo(0.32, 0.32);
  shape.lineTo(0, 0.68);
  shape.lineTo(-0.32, 0.32);
  shape.lineTo(-0.11, 0.32);
  shape.lineTo(-0.11, 0.11);
  shape.lineTo(-0.55, 0.11);
  const geometry = new THREE.ShapeGeometry(shape);
  geometry.rotateX(LYING);
  return geometry;
}

// 곧장 가는 화살표
function straightShape(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.55, -0.11);
  shape.lineTo(0.32, -0.11);
  shape.lineTo(0.32, -0.32);
  shape.lineTo(0.68, 0);
  shape.lineTo(0.32, 0.32);
  shape.lineTo(0.32, 0.11);
  shape.lineTo(-0.55, 0.11);
  const geometry = new THREE.ShapeGeometry(shape);
  geometry.rotateX(LYING);
  return geometry;
}

function makePuddle(): THREE.Mesh {
  const shape = new THREE.Shape(),
    steps = 40;
  for (let i = 0; i <= steps; i += 1) {
    const angle = (i / steps) * Math.PI * 2,
      slow = angle * 3 + 1,
      quick = angle * 5,
      wobble = 1 + Math.sin(slow) * 0.07 + Math.sin(quick) * 0.05,
      x = Math.cos(angle) * wobble,
      y = Math.sin(angle) * wobble;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  const geometry = new THREE.ShapeGeometry(shape);
  geometry.rotateX(LYING);
  const water = new THREE.MeshStandardMaterial({
    color: "#7fd0f5",
    transparent: true,
    opacity: 0.78,
    roughness: 0.08,
    depthWrite: false,
  });
  return new THREE.Mesh(geometry, water);
}

function makeTwin(): THREE.Mesh {
  const map = drawTexture(256, 128, (pen) => {
    pen.fillStyle = INK;
    pen.font = "900 112px system-ui, sans-serif";
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    pen.fillText("1+1", 128, 68);
  });
  const plane = new THREE.PlaneGeometry(1.5, 0.75);
  plane.rotateX(LYING);
  // 글자가 카메라에서 바로 읽힌다
  plane.rotateY(FACING);
  const paint = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false });
  const sheet = new THREE.Mesh(plane, paint);
  sheet.renderOrder = 2;
  return sheet;
}
