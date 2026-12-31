import * as THREE from "three";

import { REDUCED_MOTION } from "@/lib/game-kit/theme";

// 긴 줄 하나: 두 손에서 나와 가운데가 크게 도는 띠무늬 줄, 땅에 깔린 옅은 그늘, 지나간 자리의 바람 자국

const RINGS = 46,
  SIDES = 7,
  THICK = 0.03;
/** 줄이 땅에 닿았을 때의 높이(m) */
const GROUND = 0.03;
/** 도는 가운데의 높이와 반지름: 발밑으로 돌 때 · 머리 높이로 돌 때 */
const LOW = { y: 1.02, r: 1.13 },
  HIGH = { y: 1.6, r: 0.64 };

/** 그림자가 깔리는 높이(m) — 돗자리보다 조금 위 */
const SHADE_Y = 0.046;

/** 마지막 셋의 줄 색 */
const GOLD = ["#ffc400", "#ff3d8b"] as const;

/** 줄의 지금 */
export interface CableFrame {
  left: THREE.Vector3;
  right: THREE.Vector3;
  turn: number;
  raise: number;
  /** 보이는 정도 · 두 손에서 자란 정도(1 = 가운데서 만났다) · 늘어진 정도(1 = 땅에 떨어짐) */
  show: number;
  grow: number;
  slack: number;
  /** 1초에 도는 바퀴 */
  speed: number;
  /** 마지막 셋: 금빛으로 물든 정도 */
  glow: number;
}

/** 줄 한 가닥 */
export class Cable {
  readonly root = new THREE.Group();
  private readonly rope: THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
  private readonly shade: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly wind: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly plain: THREE.BufferAttribute | THREE.InterleavedBufferAttribute;
  private readonly gold: THREE.BufferAttribute | THREE.InterleavedBufferAttribute;
  /** 줄이 지나는 점들(세계) */
  readonly line: THREE.Vector3[] = [];
  private readonly trail: THREE.Vector3[] = [];
  private readonly middle = new THREE.Vector3();
  private readonly along = new THREE.Vector3();
  private readonly side = new THREE.Vector3();
  private readonly lift = new THREE.Vector3();

  constructor(material: THREE.Material, colors: readonly [string, string]) {
    const tube = tubeOf(colors);
    this.rope = new THREE.Mesh(tube, material);
    // 해가 드리우는 그림자는 끈다 — 땅의 넓은 그늘 하나로만 읽는다
    this.rope.castShadow = false;
    const gold = tubeOf(GOLD);
    this.plain = tube.getAttribute("color");
    this.gold = gold.getAttribute("color");
    gold.dispose();
    const dark = new THREE.MeshBasicMaterial({
      color: "#3b3357",
      vertexColors: true,
      transparent: true,
      opacity: 0.1,
      depthWrite: false,
    });
    const flat = hazeOf();
    this.shade = new THREE.Mesh(flat, dark);
    const air = new THREE.MeshBasicMaterial({
      color: colors[0],
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const sheet = stripOf();
    this.wind = new THREE.Mesh(sheet, air);
    for (const each of [this.rope, this.shade, this.wind]) {
      each.frustumCulled = false;
      this.root.add(each);
    }
    for (let i = 0; i <= RINGS; i += 1) {
      const here = new THREE.Vector3(),
        there = new THREE.Vector3();
      this.line.push(here);
      this.trail.push(there);
    }
  }

  update(frame: CableFrame) {
    const isShown = frame.show > 0.02 && frame.grow > 0;
    this.root.visible = isShown;
    if (!isShown) return;
    this.curve(this.line, frame, frame.turn);
    const tint = frame.glow > 0 ? this.gold : this.plain;
    this.rope.geometry.setAttribute("color", tint);
    const thick = frame.show * (1 + frame.glow * 0.35);
    this.wrap(thick, frame.grow);
    const shaded = frame.show * frame.grow;
    this.cast(shaded);
    // 바람 자국: 조금 전에 있던 자리까지의 얇은 막
    const blown = frame.speed * 0.09,
      swept = Math.min(0.11, blown),
      isBlown = swept > 0.02 && frame.slack < 0.1 && frame.grow >= 1 && !REDUCED_MOTION;
    this.wind.visible = isBlown;
    if (!isBlown) return;
    const before = frame.turn - swept;
    this.curve(this.trail, frame, before);
    const { position } = this.wind.geometry.attributes;
    for (let i = 0; i <= RINGS; i += 1) {
      const here = this.line[i],
        there = this.trail[i],
        at = i * 2,
        after = at + 1;
      position.setXYZ(at, here.x, here.y, here.z);
      position.setXYZ(after, there.x, there.y, there.z);
    }
    position.needsUpdate = true;
    this.wind.material.opacity = 0.05 * frame.show;
  }

  /* ─── 내부 ─────────────────────────── */

  private curve(out: THREE.Vector3[], frame: CableFrame, turn: number) {
    const { left, right, raise, slack } = frame,
      angle = turn * Math.PI * 2,
      height = THREE.MathUtils.lerp(LOW.y, HIGH.y, raise),
      reach = THREE.MathUtils.lerp(LOW.r, HIGH.r, raise),
      y = height - Math.cos(angle) * reach,
      z = -Math.sin(angle) * reach,
      // 늘어진 줄은 몸 앞(뒤에 있었으면 뒤)의 땅에 눕는다
      isBehind = z < -0.12,
      near = z * 0.7,
      off = isBehind ? Math.min(-0.42, near) : Math.max(0.36, near),
      hung = THREE.MathUtils.lerp(y, -0.3, slack),
      laid = THREE.MathUtils.lerp(z, off, slack);
    this.middle.set(0, hung, laid);
    const midX = (left.x + right.x) / 2,
      midY = (left.y + right.y) / 2,
      midZ = (left.z + right.z) / 2;
    for (const [i, spot] of out.entries()) {
      const along = i / RINGS,
        s = along * 2 - 1,
        full = 1 - Math.abs(s) ** 2.15;
      spot.lerpVectors(left, right, along);
      spot.x += (this.middle.x - midX) * full;
      spot.y += (this.middle.y - midY) * full;
      spot.z += (this.middle.z - midZ) * full;
      spot.y = Math.max(GROUND, spot.y);
    }
  }

  // 휜 길을 따라 둥근 겉을 두른다
  private wrap(show: number, grow: number) {
    const { position, normal } = this.rope.geometry.attributes,
      { line, along, side, lift } = this,
      // 두 손에서 이만큼(0~0.5)까지 자랐다. 끝은 뾰족하게 여민다
      grown = grow * 0.56;
    let at = 0;
    for (let i = 0; i <= RINGS; i += 1) {
      const after = i + 1,
        before = i - 1,
        next = Math.min(RINGS, after),
        last = Math.max(0, before),
        spot = line[i],
        share = i / RINGS,
        behind = 1 - share,
        inward = Math.min(share, behind),
        tip = (grown - inward) / 0.06,
        thick = THICK * show * THREE.MathUtils.clamp(tip, 0, 1);
      along.subVectors(line[next], line[last]).normalize();
      side.set(0, 0, 1).cross(along).normalize();
      lift.crossVectors(along, side);
      for (let j = 0; j <= SIDES; j += 1) {
        const angle = (j / SIDES) * Math.PI * 2,
          c = Math.cos(angle),
          s = Math.sin(angle),
          nx = side.x * c + lift.x * s,
          ny = side.y * c + lift.y * s,
          nz = side.z * c + lift.z * s,
          x = spot.x + nx * thick,
          y = spot.y + ny * thick,
          z = spot.z + nz * thick;
        position.setXYZ(at, x, y, z);
        normal.setXYZ(at, nx, ny, nz);
        at += 1;
      }
    }
    position.needsUpdate = true;
    normal.needsUpdate = true;
  }

  // 땅의 그림자: 또 다른 줄로 읽히지 않게 넓고 가장자리가 풀린 옅은 얼룩이다. 줄이 낮을수록 조금 진해진다
  private cast(show: number) {
    const { position } = this.shade.geometry.attributes,
      middle = this.line[RINGS / 2],
      rise = middle.y / 2,
      high = Math.min(1, rise),
      half = 0.2 + high * 0.14;
    for (let i = 0; i <= RINGS; i += 1) {
      const spot = this.line[i],
        at = i * 3,
        core = at + 1,
        after = at + 2,
        back = spot.z - half,
        front = spot.z + half;
      position.setXYZ(at, spot.x, SHADE_Y, back);
      position.setXYZ(core, spot.x, SHADE_Y, spot.z);
      position.setXYZ(after, spot.x, SHADE_Y, front);
    }
    position.needsUpdate = true;
    this.shade.material.opacity = (0.17 - high * 0.11) * show;
  }
}

/* ─── 내부 ─────────────────────────── */

function tubeOf(colors: readonly [string, string]): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry(),
    count = (RINGS + 1) * (SIDES + 1),
    length = count * 3,
    paint = new Float32Array(length),
    order: number[] = [],
    tones = colors.map((color) => new THREE.Color(color));
  for (let i = 0; i <= RINGS; i += 1)
    for (let j = 0; j <= SIDES; j += 1) {
      const third = i / 3,
        band = Math.floor(third) % 2,
        at = (i * (SIDES + 1) + j) * 3;
      tones[band].toArray(paint, at);
    }
  for (let i = 0; i < RINGS; i += 1)
    for (let j = 0; j < SIDES; j += 1) {
      const a = i * (SIDES + 1) + j,
        b = a + SIDES + 1,
        nextA = a + 1,
        nextB = b + 1;
      order.push(a, nextA, b, b, nextA, nextB);
    }
  const spots = blank(count),
    normals = blank(count),
    tint = new THREE.BufferAttribute(paint, 3);
  geometry.setAttribute("position", spots);
  geometry.setAttribute("normal", normals);
  geometry.setAttribute("color", tint);
  geometry.setIndex(order);
  return geometry;
}

function stripOf(): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry(),
    count = (RINGS + 1) * 2,
    order: number[] = [];
  for (let i = 0; i < RINGS; i += 1) {
    const a = i * 2,
      b = a + 1,
      c = a + 2,
      d = a + 3;
    order.push(a, b, c, c, b, d);
  }
  const spots = blank(count);
  geometry.setAttribute("position", spots);
  geometry.setIndex(order);
  return geometry;
}

// 가운데가 진하고 두 가장자리로 풀리는 띠
function hazeOf(): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry(),
    count = (RINGS + 1) * 3,
    order: number[] = [],
    paint: number[] = [];
  for (let i = 0; i <= RINGS; i += 1) paint.push(1, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 0);
  for (let i = 0; i < RINGS; i += 1)
    for (const j of [0, 1]) {
      const a = i * 3 + j,
        b = a + 1,
        c = a + 3,
        d = a + 4;
      order.push(a, b, c, c, b, d);
    }
  const spots = blank(count),
    tint = new THREE.Float32BufferAttribute(paint, 4);
  geometry.setAttribute("position", spots);
  geometry.setAttribute("color", tint);
  geometry.setIndex(order);
  return geometry;
}

function blank(count: number): THREE.BufferAttribute {
  const length = count * 3,
    values = new Float32Array(length);
  return new THREE.BufferAttribute(values, 3);
}
