import * as THREE from "three";

import { toyCat } from "@/lib/game-kit/critters";
import { drawTexture, Solid } from "@/lib/game-kit/solid";
import { LIME, REDUCED_MOTION } from "@/lib/game-kit/theme";

import type { Crane } from "./rules";
import { CHUTE, FINALE, HIGH } from "./rules";
import { SHELF, TRAY } from "./tray";

// 뽑기 기계: 유리 상자, 위의 레일과 수레, 줄, 인형 더미 옆의 배출구(문이 여닫힌다), 아래의 조종판과 뽑은 인형 칸,
// 양옆에 늘어선 다른 기계들, 뒤에서 제 줄을 타고 내려오는 고양이

const QUARTER = Math.PI / 2;
/** 기계 속의 반너비 · 뒷벽 · 앞유리 · 바닥의 z */
const WIDE = 1.46,
  BACK = -1.25,
  FRONT = 0.95;
/** 유리 상자의 아래·위(m) */
const LOW = 0.36,
  TOP = 3.98;
const FRAME = "#ff7d9c",
  CREAM = "#fff3e2",
  BULBS = 11;
/** 판마다의 조명: 뒷벽 · 전구 */
const MOODS = [
  { wall: "#bfe9ff", bulb: "#fff1a8" },
  { wall: "#ffd0e4", bulb: "#caf15e" },
  { wall: "#d5c8ff", bulb: "#ffd23f" },
  { wall: "#7f74d8", bulb: "#ff9ed0" },
  { wall: "#ffb52e", bulb: "#ff5d8f" },
  { wall: "#4d4794", bulb: "#ffe9a8" },
] as const;
/** 고양이의 줄이 있는 z · 다 내려온 높이 · 처음 나오는 높이와 그때의 작기 · 크기.
 *  작게 레일 아래에 통째로 나와 커지며 내려온다: 레일에 머리가 가리지 않는다 */
const CAT = { z: -0.82, low: 0.62, high: 2.95, tiny: 0.35, size: 2.9, deep: 1.7 } as const;

/** 끝 장면의 조명 */
export const NIGHT = FINALE + 1;

/** 기계 한 대와 오락실 */
export class Machine {
  readonly root = new THREE.Group();
  private readonly wall: THREE.MeshStandardMaterial;
  private readonly bulbPaint = new THREE.MeshBasicMaterial();
  private readonly bulbs: THREE.InstancedMesh;
  private readonly cart: THREE.Mesh;
  private readonly rope: THREE.Mesh;
  private readonly stick: THREE.Mesh;
  private readonly chute = new THREE.Group();
  private readonly rim: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly arrow: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly lid = new THREE.Group();
  private readonly ends: THREE.Mesh[] = [];
  private readonly ledge: THREE.Mesh;
  private readonly shelf: THREE.Mesh;
  private readonly cat = new THREE.Group();
  private readonly catRope: THREE.Mesh;
  private readonly marker: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly dots: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[] = [];
  private mood = 0;
  private catX = 0;
  private catDown = 0;
  private stickLean = 0;
  private readonly tint = new THREE.Color();
  private readonly good = new THREE.Color(LIME);
  private readonly plain = new THREE.Color("#ffffff");
  private readonly bad = new THREE.Color("#ff4d5e");
  private readonly up = new THREE.Vector3(0, 1, 0);
  private readonly way = new THREE.Vector3();
  private readonly hub = new THREE.Vector3();

  constructor(toy: THREE.Material) {
    const { root } = this;
    this.wall = new THREE.MeshStandardMaterial({ roughness: 0.9 });
    const hall = arcade(toy),
      body = cabinet(toy);
    this.shelf = showcase(toy);
    root.add(hall, body, this.shelf);
    const tall = TOP - LOW,
      sheetWide = WIDE * 2 + 0.2,
      sheetTall = tall + 0.7,
      sheet = new THREE.PlaneGeometry(sheetWide, sheetTall),
      back = new THREE.Mesh(sheet, this.wall);
    const backHigh = (LOW + TOP) / 2 - 0.2;
    back.position.set(0, backHigh, BACK);
    back.receiveShadow = true;
    const clouds = stickers(toy);
    root.add(back, clouds);

    const bead = new THREE.SphereGeometry(0.052, 10, 8);
    const count = BULBS * 2;
    this.bulbs = new THREE.InstancedMesh(bead, this.bulbPaint, count);
    const place = new THREE.Object3D();
    for (let i = 0; i < BULBS * 2; i += 1) {
      const isUpper = i < BULBS,
        k = i % BULBS,
        x = (k / (BULBS - 1) - 0.5) * 2 * (WIDE + 0.02),
        y = isUpper ? 4.6 : 4.08;
      const face = FRONT + 0.13;
      place.position.set(x, y, face);
      place.updateMatrix();
      this.bulbs.setMatrixAt(i, place.matrix);
      this.bulbs.setColorAt(i, this.plain);
    }
    root.add(this.bulbs);

    const wheel = [QUARTER, 0, 0] as const;
    this.cart = new Solid()
      .box([0.5, 0.17, 0.42], "#ffd23f", { at: [0, 0.1, 0] }, 0.07)
      .box([0.3, 0.08, 0.3], CREAM, { at: [0, 0.2, 0] }, 0.03)
      .tube(0.06, 0.06, 0.47, "#5b5560", { at: [-0.15, 0.06, 0], turn: wheel })
      .tube(0.06, 0.06, 0.47, "#5b5560", { at: [0.15, 0.06, 0], turn: wheel })
      .tube(0.05, 0.075, 0.1, "#ff7d9c", { at: [0, 0, 0] })
      .mesh(toy);
    const line = new THREE.CylinderGeometry(0.016, 0.016, 1, 8);
    line.translate(0, 0.5, 0);
    const cord = new THREE.MeshStandardMaterial({ color: "#fff7ea", roughness: 0.7 });
    this.rope = new THREE.Mesh(line, cord);
    this.rope.castShadow = true;
    // 고양이의 줄은 굵어서 멀리서도 보인다
    const thicker = line.clone().scale(2.2, 1, 2.2);
    this.catRope = new THREE.Mesh(thicker, cord);
    root.add(this.cart, this.rope, this.catRope);

    this.stick = new Solid()
      .tube(0.028, 0.028, 0.3, "#5b5560", { at: [0, 0.15, 0] })
      .ball(0.085, "#ff4d6d", { at: [0, 0.33, 0] })
      .mesh(toy);
    this.stick.position.set(-0.62, 0.21, 1.16);
    root.add(this.stick);

    const { rim, arrow } = this.buildChute(toy);
    this.rim = rim;
    this.arrow = arrow;
    this.ledge = new Solid()
      .box([0.4, 0.5, 1.9], "#ffb3c7", { at: [0, 0.3, -0.16] }, 0.05)
      .mesh(toy);
    root.add(this.chute, this.ledge);
    for (let i = 0; i < 2; i += 1) {
      // 더미의 양 끝: 왼쪽은 굵은 굴림대, 통 쪽은 얇은 칸막이
      const thick = i === 0 ? 0.11 : 0.035,
        end = new Solid()
          .tube(thick, thick, 2, "#ffe08a", { at: [0, 0, 0], turn: [QUARTER, 0, 0] })
          .mesh(toy);
      end.position.set(0, 0.5, -0.2);
      this.ends.push(end);
      root.add(end);
    }

    const kitty = toyCat(toy, "#f0a35e");
    kitty.scale.set(CAT.size, CAT.size, CAT.deep);
    const belt = new Solid()
      .tube(0.36, 0.36, 0.1, LIME, { at: [0, 0.52, -0.02], turn: [QUARTER, 0, 0] })
      .ring(0.05, 0.018, "#5b5560", { at: [0, 0.92, -0.02] })
      .mesh(toy);
    this.cat.add(kitty, belt);
    // 벽에 진 그림자가 비치는 고양이처럼 보인다
    this.cat.traverse((part) => {
      part.castShadow = false;
    });
    root.add(this.cat);

    const ring = new THREE.RingGeometry(0.24, 0.31, 40);
    ring.rotateX(-QUARTER);
    const ringGlow = glowing(0.95);
    this.marker = new THREE.Mesh(ring, ringGlow);
    this.marker.renderOrder = 5;
    root.add(this.marker);
    const dot = new THREE.SphereGeometry(0.022, 8, 6);
    for (let i = 0; i < 7; i += 1) {
      const shape = dot.clone(),
        dotGlow = glowing(0.8),
        each = new THREE.Mesh(shape, dotGlow);
      this.dots.push(each);
      root.add(each);
    }
    dot.dispose();

    const span = WIDE * 2,
      pane = new THREE.PlaneGeometry(span, tall),
      glass = new THREE.MeshBasicMaterial({
        map: drawTexture(256, 256, drawShine),
        transparent: true,
        depthWrite: false,
      }),
      window = new THREE.Mesh(pane, glass);
    const paneHigh = (LOW + TOP) / 2;
    window.position.set(0, paneHigh, FRONT);
    window.renderOrder = 8;
    root.add(window);
    this.reset(1);
  }

  /** 새 판. flip: 통이 있는 쪽 */
  reset(flip: 1 | -1) {
    this.mood = 0;
    this.wall.color.set(MOODS[0].wall);
    this.bulbPaint.color.set(MOODS[0].bulb);
    this.catDown = 0;
    this.catX = 0;
    this.chute.position.x = flip * CHUTE.x;
    this.ledge.position.x = flip * 1.25;
    this.ends[0].position.x = flip * -1.31;
    this.ends[1].position.x = flip * 0.35;
    this.marker.visible = true;
  }

  /** 조명을 바꾼다 */
  light(mood: number) {
    this.mood = mood;
  }

  /** 눕힌 폰: 뽑은 인형을 두는 진열장이 옆에 선다 */
  widen(isWide: boolean) {
    this.shelf.visible = isWide;
  }

  /** 끝: 줄은 감겨 올라가고 고양이는 제 기계로 돌아갔다 */
  close(hook: THREE.Vector3, rested: number) {
    const wound = THREE.MathUtils.smoothstep(rested, 1, 1.9);
    this.hub.copy(this.cart.position);
    this.way.copy(hook).lerp(this.hub, wound);
    const end = this.way.clone();
    this.stretch(this.rope, end, this.hub);
  }

  /** 고양이가 품은 인형의 자리 */
  catSpot(out: THREE.Vector3): THREE.Vector3 {
    out.copy(this.cat.position);
    out.y += 0.3;
    out.z += 0.62;
    return out;
  }

  /** 한 장. hook: 몸의 고리(세계), isPlaying: 노는 중 */
  update(crane: Crane, hook: THREE.Vector3, dt: number, time: number, isPlaying: boolean) {
    const fade = -4 * dt,
      soft = 1 - Math.exp(fade),
      { wall, bulb } = MOODS[this.mood];
    this.tint.set(wall);
    this.wall.color.lerp(this.tint, soft);
    this.tint.set(bulb);
    this.bulbPaint.color.lerp(this.tint, soft);
    this.blink(time);
    const x = crane.flip * crane.cart;
    this.cart.position.set(x, HIGH.rail, 0);
    this.hub.set(x, HIGH.rail, 0);
    this.stretch(this.rope, hook, this.hub);
    const lean = crane.flip * crane.cartSpeed * -0.22;
    this.stickLean += (lean - this.stickLean) * soft * 3;
    this.stick.rotation.z = THREE.MathUtils.clamp(this.stickLean, -0.5, 0.5);
    this.swingLid(crane);
    this.aim(crane, time, isPlaying);
    this.moveCat(crane, dt, time);
  }

  /* ─── 내부 ─────────────────────────── */

  private buildChute(toy: THREE.Material) {
    const { half } = CHUTE,
      wide = half * 2 + 0.06,
      deep = 0.7,
      high = HIGH.mouth,
      side = half + 0.03,
      middle = high / 2,
      far = deep / 2;
    const tube = new Solid()
      .box([0.05, high, deep], "#ffd23f", { at: [-side, middle, 0] }, 0.02)
      .box([0.05, high, deep], "#ffd23f", { at: [side, middle, 0] }, 0.02)
      .box([wide, high, 0.05], "#ffc21f", { at: [0, middle, far] }, 0.02)
      .box([wide, high, 0.05], "#ffc21f", { at: [0, middle, -far] }, 0.02)
      .box([wide, 0.04, deep], "#4b2b63", { at: [0, 0.3, 0] }, 0.01)
      .mesh(toy);
    const edge = new THREE.Shape();
    const lipX = side + 0.05,
      lipZ = far + 0.05,
      holeZ = far - 0.02;
    edge.moveTo(-lipX, -lipZ);
    edge.lineTo(lipX, -lipZ);
    edge.lineTo(lipX, lipZ);
    edge.lineTo(-lipX, lipZ);
    edge.closePath();
    const hole = new THREE.Path();
    hole.moveTo(-half, -holeZ);
    hole.lineTo(half, -holeZ);
    hole.lineTo(half, holeZ);
    hole.lineTo(-half, holeZ);
    hole.closePath();
    edge.holes.push(hole);
    const lip = new THREE.ExtrudeGeometry(edge, { depth: 0.05, bevelEnabled: false });
    lip.rotateX(-QUARTER);
    const rimPaint = new THREE.MeshBasicMaterial({ color: "#ffffff" }),
      rim = new THREE.Mesh(lip, rimPaint);
    rim.position.y = high;
    this.chute.add(tube, rim);
    // 통 전체를 덮는 뚜껑: 뒤쪽 경첩으로 여닫힌다
    const cover = wide + 0.1,
      reach = deep + 0.08,
      halfway = reach / 2,
      lid = new Solid().box([cover, 0.07, reach], "#ff4d6d", { at: [0, 0, halfway] }, 0.03);
    for (const x of [-0.18, 0, 0.18])
      lid.box([0.07, 0.075, reach], "#fff3e2", { at: [x, 0.002, halfway] }, 0.02);
    lid.ball(0.06, "#ffd23f", { at: [0, 0.05, deep] });
    const cap = lid.mesh(toy),
      lidHigh = high + 0.09;
    this.lid.add(cap);
    this.lid.position.set(0, lidHigh, -halfway);
    this.chute.add(this.lid);
    const tip = new THREE.ConeGeometry(0.16, 0.22, 4);
    tip.rotateX(Math.PI);
    const eighth = Math.PI / 4;
    tip.rotateY(eighth);
    const arrowPaint = new THREE.MeshBasicMaterial({ color: LIME }),
      arrow = new THREE.Mesh(tip, arrowPaint);
    this.chute.add(arrow);
    this.chute.position.z = 0;
    return { rim, arrow };
  }

  // 전구가 차례로 켜진다. 판이 나아갈수록 빨라진다
  private blink(time: number) {
    const pace = REDUCED_MOTION ? 0 : 3 + this.mood * 1.6;
    for (let i = 0; i < BULBS * 2; i += 1) {
      const phase = time * pace - i * 1.05,
        wave = Math.sin(phase),
        lit = 0.62 + Math.max(0, wave) * 0.5;
      this.tint.setScalar(lit);
      this.bulbs.setColorAt(i, this.tint);
    }
    if (this.bulbs.instanceColor) this.bulbs.instanceColor.needsUpdate = true;
  }

  private stretch(line: THREE.Mesh, from: THREE.Vector3, to: THREE.Vector3) {
    this.way.copy(to).sub(from);
    const length = this.way.length(),
      long = Math.max(0.01, length);
    line.position.copy(from);
    this.way.divideScalar(long);
    line.quaternion.setFromUnitVectors(this.up, this.way);
    line.scale.set(1, long, 1);
  }

  private swingLid(crane: Crane) {
    this.lid.visible = crane.stage >= 2;
    this.lid.rotation.x = -crane.doorAt() * 1.75;
  }

  // 지금 놓으면 닿는 자리: 더미 위의 고리. 통 위에서는 통의 테두리가 켜진다
  private aim(crane: Crane, time: number, isPlaying: boolean) {
    const isHanging = isPlaying && (crane.phase === "hang" || crane.phase === "rise"),
      isLoaded = crane.held.length > 0,
      isDiving = isHanging && !crane.isOverChute,
      { x, after } = crane.aimed(),
      vx = (x - crane.x) / after,
      sting = crane.stingAt(x, after),
      paint = sting ? this.bad : this.good;
    this.marker.visible = isDiving;
    const across = crane.flip * x;
    this.marker.position.set(across, 0.8, 0.02);
    this.marker.material.color.copy(paint);
    this.marker.material.opacity = crane.phase === "hang" ? 0.95 : 0.35;
    const lineUp = crane.isLinedUp ? this.good : this.plain,
      tone = crane.isOverChute ? lineUp : paint;
    this.dots.forEach((dot, i) => {
      const share = (i + 1) / (this.dots.length + 1),
        far = crane.x + vx * after * share;
      dot.visible = isPlaying && crane.phase === "hang" && (isDiving || isLoaded);
      const dotX = crane.flip * far,
        fallen = share * share,
        dotY = THREE.MathUtils.lerp(1.36, 0.82, fallen);
      dot.position.set(dotX, dotY, 0.02);
      dot.material.color.copy(tone);
    });
    const beat = time * 9,
      glow = isPlaying && crane.isLinedUp;
    const lamp = glow ? this.good : this.plain;
    this.rim.material.color.copy(lamp);
    const beatWave = Math.sin(beat),
      swell = glow && !REDUCED_MOTION ? 1 + Math.abs(beatWave) * 0.05 : 1;
    this.rim.scale.set(swell, 1, swell);
    this.arrow.visible = isPlaying;
    const bobPhase = time * 4,
      bobWave = Math.sin(bobPhase),
      bob = REDUCED_MOTION ? 0 : Math.abs(bobWave) * 0.1;
    this.arrow.position.y = HIGH.mouth + 0.36 + bob;
    this.arrow.material.color.copy(lamp);
  }

  private moveCat(crane: Crane, dt: number, time: number) {
    const { cat } = crane,
      lowered = cat ? cat.reach * 1.1 : 0,
      goal = Math.min(1, lowered),
      fade = -(cat ? 7 : 5) * dt,
      soft = 1 - Math.exp(fade);
    if (cat) {
      const over = crane.flip * crane.xOf(cat.toy);
      if (this.catDown < 0.04) this.catX = over;
      this.catX += (over - this.catX) * soft;
    }
    this.catDown += (goal - this.catDown) * soft;
    const swayPhase = time * 2.4,
      sway = REDUCED_MOTION ? 0 : Math.sin(swayPhase) * 0.06,
      y = THREE.MathUtils.lerp(CAT.high, CAT.low, this.catDown);
    this.cat.position.set(this.catX, y, CAT.z);
    this.cat.rotation.set(0.12, 0, sway);
    const grown = this.catDown / 0.3,
      size = THREE.MathUtils.clamp(grown, 0, 1);
    const scale = THREE.MathUtils.lerp(CAT.tiny, 1, size);
    this.cat.scale.setScalar(scale);
    this.cat.visible = this.catDown > 0.02;
    this.catRope.visible = this.cat.visible;
    this.way
      .set(0, 0.94, -0.02)
      .multiply(this.cat.scale)
      .applyEuler(this.cat.rotation)
      .add(this.cat.position);
    const hook = this.way.clone(),
      ceiling = 4.6,
      top = new THREE.Vector3(this.catX, ceiling, CAT.z);
    this.stretch(this.catRope, hook, top);
  }
}

/* ─── 내부 ─────────────────────────── */

function glowing(opacity: number): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    color: LIME,
    transparent: true,
    opacity,
    depthTest: false,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

function drawShine(pen: CanvasRenderingContext2D) {
  pen.clearRect(0, 0, 256, 256);
  pen.fillStyle = "rgba(255,255,255,.13)";
  for (const [x, wide] of [
    [18, 26],
    [54, 9],
    [206, 18],
  ]) {
    pen.beginPath();
    pen.moveTo(x, 256);
    const rightLow = x + wide;
    pen.lineTo(rightLow, 256);
    const rightHigh = x + wide + 34;
    pen.lineTo(rightHigh, 0);
    const leftHigh = x + 34;
    pen.lineTo(leftHigh, 0);
    pen.fill();
  }
}

/** 기계의 몸: 받침·기둥·간판·조종판 */
function cabinet(toy: THREE.Material): THREE.Mesh {
  const solid = new Solid(),
    deep = FRONT - BACK,
    middle = (FRONT + BACK) / 2,
    tall = TOP - LOW,
    high = (TOP + LOW) / 2,
    outer = WIDE + 0.08;
  const frontWide = outer * 2 + 0.16,
    panel = FRONT + 0.05,
    sill = FRONT + 0.06,
    whole = outer * 2,
    signWide = outer * 2 + 0.2,
    faceWide = outer * 2 - 0.3,
    face = FRONT + 0.13,
    roof = TOP + 0.05,
    trayWide = TRAY.cells * TRAY.wide,
    trayHalf = trayWide / 2,
    shelfWide = trayWide + 0.16,
    cheek = (frontWide - shelfWide) / 2,
    cheekAt = (shelfWide + cheek) / 2;
  solid
    .box([frontWide, 0.4, 0.14], FRAME, { at: [0, 0.17, panel] }, 0.05)
    .box([frontWide, 1.5, 0.14], FRAME, { at: [0, -1.41, panel] }, 0.05)
    .box([frontWide, 0.12, 0.26], CREAM, { at: [0, LOW, sill] }, 0.05)
    .box([whole, 0.08, deep], "#8a6bd1", { at: [0, 0.02, middle] }, 0.02)
    // 조종판
    .box([shelfWide, 0.09, 0.34], CREAM, { at: [0, 0.13, 1.16], turn: [0.16, 0, 0] }, 0.04)
    .tube(0.1, 0.12, 0.06, "#5b5560", { at: [-0.62, 0.2, 1.16] })
    .tube(0.1, 0.11, 0.08, "#caf15e", { at: [0.62, 0.2, 1.16], turn: [0.16, 0, 0] })
    // 뽑은 인형 칸: 뒤로 갈수록 높은 세 줄
    .box([shelfWide, 0.75, 0.05], "#5a3570", { at: [0, -0.3, 0.62] }, 0.02)
    .box([shelfWide, 0.06, 1.1], CREAM, { at: [0, -0.66, 1.16] }, 0.02)
    .box([shelfWide, 0.12, 0.06], "#ffd23f", { at: [0, -0.62, 1.71] }, 0.03);
  for (let row = 1; row < TRAY.rows; row += 1) {
    const step = row * 0.15,
      high = -0.64 + step / 2,
      z = 1.5 - row * 0.33;
    solid.box([trayWide, step, 0.32], "#7b4d99", { at: [0, high, z] }, 0.02);
  }
  for (let i = 0; i <= TRAY.cells; i += 1) {
    const x = i * TRAY.wide - trayHalf,
      isEdge = i === 0 || i === TRAY.cells,
      tallness = isEdge ? 0.62 : 0.2,
      up = -0.63 + tallness / 2,
      thick = isEdge ? 0.06 : 0.022;
    solid.box([thick, tallness, 1.06], CREAM, { at: [x, up, 1.16] }, 0.01);
  }
  for (const side of [-1, 1]) {
    const x = side * cheekAt;
    solid.box([cheek, 0.72, 0.14], FRAME, { at: [x, -0.33, panel] }, 0.03);
  }
  solid
    // 간판
    .box([signWide, 0.8, 0.3], FRAME, { at: [0, 4.34, FRONT] }, 0.12)
    .box([faceWide, 0.34, 0.1], CREAM, { at: [0, 4.34, face] }, 0.1)
    .box([whole, 0.1, deep], CREAM, { at: [0, roof, middle] }, 0.03);
  for (const side of [-1, 1]) {
    const x = side * outer;
    solid
      .box([0.14, tall, 0.14], FRAME, { at: [x, high, FRONT] }, 0.05)
      .box(
        [0.1, tall + 0.6, deep],
        "#ffb3c7",
        { at: [x + side * 0.03, high - 0.2, middle - 0.1] },
        0.03,
      );
    // 간판의 얼굴
    const eyeX = side * 0.3,
      eyeZ = FRONT + 0.19,
      cheekX = side * 0.52,
      cheekZ = FRONT + 0.18;
    solid
      .ball(0.055, "#3a2f3d", { at: [eyeX, 4.38, eyeZ], size: [1, 1.25, 0.5] })
      .ball(0.06, "#ff9db0", { at: [cheekX, 4.3, cheekZ], size: [1.2, 0.7, 0.4] });
  }
  // 레일
  const span = WIDE * 2,
    eyeZ = FRONT + 0.19;
  solid
    .tube(0.035, 0.035, span, "#cfd6e4", { at: [0, HIGH.rail, -0.14], turn: [0, 0, QUARTER] })
    .tube(0.035, 0.035, span, "#cfd6e4", { at: [0, HIGH.rail, 0.14], turn: [0, 0, QUARTER] })
    .ball(0.035, "#ff6f91", { at: [0, 4.33, eyeZ], size: [1.3, 0.9, 0.6] });
  const mesh = solid.mesh(toy);
  // 간판의 그림자가 뒷벽을 덮지 않게
  mesh.castShadow = false;
  return mesh;
}

/** 눕힌 폰의 진열장: 뽑은 인형이 한 칸에 하나씩 앉는다 */
function showcase(toy: THREE.Material): THREE.Mesh {
  const { cells, rows, wide, step, x, low, z } = SHELF,
    whole = cells * wide,
    tall = rows * step,
    outer = whole + 0.16,
    middle = low + tall / 2,
    back = z - 0.24,
    solid = new Solid().box([outer, tall, 0.05], "#5a3570", { at: [x, middle, back] }, 0.02);
  for (let row = 0; row <= rows; row += 1) {
    const y = low + row * step,
      paint = row === 0 ? "#ffd23f" : CREAM;
    solid.box([outer, 0.05, 0.5], paint, { at: [x, y, z] }, 0.02);
  }
  for (let i = 0; i <= cells; i += 1) {
    const isEdge = i === 0 || i === cells,
      across = x + (i - cells / 2) * wide + (i === 0 ? -0.04 : i === cells ? 0.04 : 0),
      thick = isEdge ? 0.08 : 0.022,
      paint = isEdge ? FRAME : CREAM;
    solid.box([thick, tall, 0.48], paint, { at: [across, middle, z] }, 0.01);
  }
  const head = low + tall + 0.12,
    foot = low - 1.3,
    broad = outer + 0.1;
  solid
    .box([broad, 0.22, 0.56], FRAME, { at: [x, head, z] }, 0.08)
    .box([broad, 2.5, 0.56], FRAME, { at: [x, foot, z] }, 0.06);
  return solid.mesh(toy);
}

/** 뒷벽의 구름과 별 */
function stickers(toy: THREE.Material): THREE.Mesh {
  const solid = new Solid(),
    z = BACK + 0.02;
  for (const [x, y, size] of [
    [-1, 2.7, 1],
    [0.95, 2.2, 0.8],
    [-0.5, 1.6, 0.6],
    [0.35, 2.95, 0.7],
  ]) {
    const big = 0.17 * size,
      puff = 0.13 * size,
      left = x - big,
      right = x + big,
      low = y - 0.03;
    solid
      .ball(big, "#ffffff", { at: [x, y, z], size: [1, 1, 0.15] })
      .ball(puff, "#ffffff", { at: [left, low, z], size: [1, 1, 0.15] })
      .ball(puff, "#ffffff", { at: [right, low, z], size: [1, 1, 0.15] });
  }
  const mesh = solid.mesh(toy);
  mesh.castShadow = false;
  return mesh;
}

/** 오락실: 바닥·벽·양옆의 기계 */
function arcade(toy: THREE.Material): THREE.Mesh {
  const solid = new Solid()
    .box([16, 0.1, 10], "#7d62c9", { at: [0, -2.2, 0] }, 0.02)
    .box([16, 12, 0.1], "#57439e", { at: [0, 4, -2.6] }, 0.02);
  const paints = [
    ["#6fd3c0", "#fff3e2"],
    ["#ffc861", "#fff3e2"],
    ["#7fb6ff", "#fff3e2"],
    ["#ff9fc0", "#fff3e2"],
  ] as const;
  [-6.7, -3.6, 3.6, 6.7].forEach((x, i) => {
    const [color, light] = paints[i];
    solid
      .box([2.5, 2.6, 1.6], color, { at: [x, -0.9, -0.9] }, 0.12)
      .box([2.4, 2.7, 1.3], "#3f3180", { at: [x, 1.7, -1.1] }, 0.05)
      .box([2.1, 2.3, 0.1], light, { at: [x, 1.7, -0.45] }, 0.05)
      .box([2.6, 0.7, 1.6], color, { at: [x, 3.35, -0.9] }, 0.14);
    for (let k = 0; k < 9; k += 1) {
      const across = x - 0.85 + (k % 5) * 0.42,
        up = k < 5 ? 0.8 : 1.12,
        shade = ["#ff8fa8", "#ffd23f", "#8fd7ff", "#caf15e", "#d9c6ff"][k % 5];
      const ballX = across + (k < 5 ? 0 : 0.2);
      solid.ball(0.2, shade, { at: [ballX, up, -0.36] });
    }
  });
  // 벽의 큰 전구 줄
  for (let i = 0; i < 26; i += 1) {
    const x = -6.5 + i * 0.52,
      wavePhase = i * 0.9,
      y = 5.35 + Math.sin(wavePhase) * 0.12,
      color = i % 2 ? "#ffd23f" : "#ff9ed0";
    solid.ball(0.085, color, { at: [x, y, -2.4] });
  }
  return solid.mesh(toy);
}
