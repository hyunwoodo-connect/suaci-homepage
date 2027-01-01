import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";
import type { Lump } from "@/lib/game-kit/solid";
import { drawTexture, toyMaterial } from "@/lib/game-kit/solid";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import type { Shift } from "./deal";
import { spareSlots } from "./deal";
import * as C from "./palette";
import { fit } from "./props";
import { MAKES, STOP_AT } from "./rules";
import { scrap, Solid } from "./solid";
import type { CarModels } from "./wagons";
import { colorOf, Wagon } from "./wagons";

// 퇴근길 주차장의 통로: 길 위에 이중주차한 차들이 한 줄로 서 있고, 길 건너편(-x)에 주차 칸과 담·동네가 있다.
// 카메라가 서는 이쪽(+x)은 비워 둔다. 끝에는 차단기와 그 너머의 찻길. 통로는 -z 로 뻗는다(자리 s m → z = -s)

/** 통로의 너비 · 옆 주차 칸의 깊이와 간격 · 통로의 길이(앞·뒤, m) */
const AISLE = 3.8,
  SLOT_DEEP = 4.6,
  SLOT_PITCH = 2.7,
  LANE_LONG = 52,
  LANE_BEHIND = 9,
  /** 건너편 칸이 시작하는 자리(m) */
  SLOTS_FROM = -7;
/** 옆 칸의 가운데(x) — 주차한 차가 비켜 들어가는 곳 */
export const SLOT_X = AISLE / 2 + SLOT_DEEP / 2;
/** 오르막 날 주차 길의 기울기(라디안) — 길만 기운다(담과 건물은 그대로 선다) */
const TILT = 0.07;
/** 카메라가 서는 쪽 빈 마당의 너비(m) */
const YARD = 34;
/** 차단기 막대의 길이 · 높이 · 열리는 각 */
const ARM_X = -AISLE / 2 - 0.3,
  MATE_X = -AISLE / 2 - 0.7,
  ARM_LENGTH = 4.2,
  ARM_HEIGHT = 1.05,
  ARM_OPEN = 1.35;
/** 양(짝)의 키와, 통로 쪽(카메라 쪽)을 보게 돌리는 각 */
const SHEEP_TALL = 0.95,
  /** 양은 빈 칸의 들머리 쪽으로 이만큼 비켜 선다(주차한 차가 굴러 들어가는 길을 막지 않는다) */
  MATE_ASIDE = 1.5,
  SHEEP_TURN = 1.2;
/** "여기까지" 표시가 놓이는 줄(차 옆, 카메라 쪽 x) · 괸 고깔의 크기 */
const FLAG_X = 1.3,
  CONE_SIZE = 1.7;
/** 빗줄기의 수와, 비가 내리는 네모의 반 크기·높이(m) */
const DROPS = 150,
  RAIN_REACH = 9,
  RAIN_TOP = 9;

const QUARTER = Math.PI / 2;

type Flat = THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;

/** 주차장의 통로 */
export class Lane {
  readonly root = new THREE.Group();
  /** 주차 길(오르막 날에는 이것만 기운다) — 차와 아바타도 여기에 넣는다 */
  readonly deck = new THREE.Group();
  private readonly flagLine: Flat;
  private readonly flagPole: Lump;
  private readonly flagPaint: THREE.MeshStandardMaterial;
  private readonly bank: Flat;
  private readonly ground: Flat;
  private readonly shell: Lump;
  private readonly far = new THREE.Group();
  private readonly farMesh: Lump;
  private readonly arm = new THREE.Group();
  private readonly armMesh: Lump;
  private readonly sign: Flat;
  private readonly cone: Lump;
  private readonly mate = new THREE.Group();
  private readonly puff: Lump;
  private readonly rain: THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial>;
  private readonly day = new THREE.Group();
  private bays: Flat[] = [];
  private extras: Flat[] = [];
  private stops: Lump | null = null;
  private parked: Wagon[] = [];
  private open = 0;
  private wantOpen = 0;
  private mateHop = 0;
  private mateSpeed = 0;
  private activeBay = 0;
  private time = 0;

  constructor() {
    this.ground = buildGround();
    this.shell = buildShell();
    this.farMesh = buildFar();
    this.armMesh = buildArm();
    this.sign = buildSign();
    this.cone = buildCone();
    this.puff = buildPuff();
    this.rain = buildRain();
    this.flagLine = buildFlagLine();
    this.flagPaint = toyMaterial();
    this.flagPaint.transparent = true;
    this.flagPole = buildFlagPole(this.flagPaint);
    this.bank = buildBank();
    this.cone.visible = false;
    this.cone.scale.setScalar(CONE_SIZE);
    this.rain.visible = false;
    this.flagLine.visible = false;
    this.flagPole.visible = false;
    this.arm.position.set(ARM_X, ARM_HEIGHT, 0);
    this.arm.add(this.armMesh);
    this.mate.add(this.puff);
    this.far.add(this.farMesh, this.arm, this.sign, this.bank);
    this.deck.add(this.day, this.cone, this.mate, this.flagLine, this.flagPole);
    this.root.add(this.ground, this.shell, this.far, this.deck, this.rain);
  }

  /** 받은 양 모델로 짝을 갈아입힌다 */
  wearMate(model: THREE.Object3D) {
    const sheep = fit(model, { tall: SHEEP_TALL }, SHEEP_TURN);
    this.puff.visible = false;
    this.mate.add(sheep);
  }

  /** 그날의 통로를 깐다: 빈 칸들, 차단기, 옆 칸에 주차된 차들, 오르막·비 */
  layDay(shift: Shift, mark: string, models: CarModels, random: () => number) {
    this.clearDay();
    const { ground, jobs, gate } = shift;
    const isHill = ground.slope > 0,
      rise = isHill ? (gate + 0.2) * Math.tan(TILT) : 0;
    this.deck.rotation.x = isHill ? TILT : 0;
    const farZ = -gate - 0.2;
    this.far.position.set(0, rise, farZ);
    this.bank.scale.y = Math.max(0.001, rise);
    this.bank.position.y = -rise / 2;
    if (isHill) this.addRamp(gate, rise);
    this.wantOpen = 0;
    this.open = 0;
    this.cone.visible = false;
    this.rain.visible = ground.grip < 5;
    for (const job of jobs) {
      const long = MAKES[job.kind].long + job.half * 2,
        bay = buildBay(long);
      bay.position.set(0, 0.03, -job.bay);
      this.bays.push(bay);
      this.day.add(bay);
    }
    const hasStops = jobs.some((job) => job.stop !== "none");
    if (hasStops) this.stops = buildStops(shift);
    if (this.stops) this.day.add(this.stops);
    if (this.rain.visible) this.addPuddles(gate, random);
    const bays = jobs.map((job) => job.bay),
      spare = spareSlots(bays, SLOTS_FROM, gate, SLOT_PITCH);
    this.addSlotLines([...bays, ...spare]);
    this.parkOthers(spare, models, random);
    const { material } = this.sign;
    material.map?.dispose();
    material.map = drawTexture(512, 128, (pen) => drawSign(pen, mark));
    material.needsUpdate = true;
    this.setBay(0, shift);
  }

  /** 지금 채울 빈 칸: 그 칸이 깜빡이고 양이 그 옆에 선다 */
  setBay(jobAt: number, shift: Shift) {
    this.activeBay = jobAt;
    const job = shift.jobs[jobAt];
    if (!job) return;
    const z = MATE_ASIDE - job.bay;
    this.mate.position.set(MATE_X, 0, z);
    this.cone.visible = false;
  }

  /** 거듭 쿵 한 칸을 넓힌다: 처음 길이 long 에 more(m)를 더한 만큼 */
  widen(jobAt: number, long: number, more: number) {
    const bay = this.bays[jobAt];
    if (bay) bay.scale.x = (long + more) / long;
  }

  /** 양이 폴짝 뛴다(주차했다, 쿵 했다) */
  cheer(power = 1) {
    if (!REDUCED_MOTION) this.mateSpeed = 5 * power;
  }

  /** 차단기를 그만큼 연다(0 닫힘 .. 1 열림) */
  setOpen(amount: number) {
    this.wantOpen = amount;
  }

  /** "지금 놓으면 여기까지": 차 옆 바닥의 점선(from 에서 to 까지)과 끝의 작은 깃발. from 이 null 이거나 strength 가 0 이면 감춘다 */
  setFlag(from: number | null, to = 0, strength = 0) {
    const isShown = from !== null && strength > 0 && to - from > 0.25;
    this.flagLine.visible = isShown;
    this.flagPole.visible = isShown;
    if (from === null || !isShown) return;
    const long = to - from,
      middle = -(from + to) / 2;
    this.flagLine.scale.x = long;
    this.flagLine.position.set(FLAG_X, 0.05, middle);
    this.flagLine.material.opacity = strength;
    const dashes = long / 0.6;
    this.flagLine.material.map?.repeat.set(dashes, 1);
    this.flagPole.position.set(FLAG_X, 0, -to);
    this.flagPaint.opacity = strength;
  }

  /** 고깔을 그 자리의 바퀴 뒤에 괸다. null 이면 치운다 */
  chock(s: number | null) {
    this.cone.visible = s !== null;
    if (s !== null) this.cone.position.set(1.05, 0, -s);
  }

  /** 한 프레임. around: 비가 따라다닐 자리(아바타) */
  update(dt: number, around: THREE.Vector3) {
    this.time += dt;
    this.open += (this.wantOpen - this.open) * ease(7, dt);
    this.arm.rotation.z = this.open * ARM_OPEN;
    // 표지판은 나갈 때만 선다 — 미는 동안에는 화면 끝에 걸려 글자가 잘려 보인다
    this.sign.visible = this.open > 0.05;
    this.mateSpeed -= 30 * dt;
    const risen = this.mateHop + this.mateSpeed * dt;
    this.mateHop = Math.max(0, risen);
    const bobPhase = this.time * 3,
      bob = Math.sin(bobPhase) * 0.03;
    this.mate.position.y = this.mateHop + bob + 0.03;
    const blinkPhase = this.time * 5,
      blink = 0.86 + Math.sin(blinkPhase) * 0.14;
    for (const [at, bay] of this.bays.entries()) {
      const shown = at === this.activeBay ? blink : 0.3;
      bay.material.opacity = at < this.activeBay ? 0 : shown;
    }
    for (const wagon of this.parked) wagon.update(dt);
    if (this.rain.visible) this.fallRain(dt, around);
  }

  /** 치운다 */
  dispose() {
    this.clearDay();
    for (const mesh of [this.ground, this.shell, this.farMesh, this.armMesh, this.sign])
      scrap(mesh);
    for (const mesh of [this.flagLine, this.flagPole, this.bank]) scrap(mesh);
    for (const mesh of [this.cone, this.puff]) scrap(mesh);
    this.rain.geometry.dispose();
    this.rain.material.dispose();
    this.root.removeFromParent();
  }

  /* ─── 내부 ─────────────────────────── */

  private clearDay() {
    for (const mesh of [...this.bays, ...this.extras]) scrap(mesh);
    if (this.stops) scrap(this.stops);
    for (const wagon of this.parked) wagon.dispose();
    this.bays = [];
    this.extras = [];
    this.stops = null;
    this.parked = [];
  }

  // 오르막 날: 주차 길만 기운 판(길과 건너편 칸)과, 이쪽 옆을 막는 줄무늬 벽(기울기가 옆에서 읽힌다)
  private addRamp(gate: number, rise: number) {
    const long = gate + 2,
      wide = AISLE + SLOT_DEEP,
      slabShape = new THREE.BoxGeometry(wide, 0.4, long),
      slabPaint = new THREE.MeshStandardMaterial({ color: C.FLOOR, roughness: 0.9 }),
      slab = new THREE.Mesh(slabShape, slabPaint),
      outline = new THREE.Shape();
    const slabX = -SLOT_DEEP / 2,
      slabZ = 1 - long / 2,
      top = gate + 0.2,
      skirtX = AISLE / 2 + 0.02;
    slab.position.set(slabX, -0.19, slabZ);
    slab.receiveShadow = true;
    outline.moveTo(0, 0);
    outline.lineTo(top, 0);
    outline.lineTo(top, rise);
    outline.closePath();
    const map = drawTexture(64, 64, drawStripes);
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(0.8, 0.8);
    const skirtShape = new THREE.ShapeGeometry(outline),
      skirtPaint = new THREE.MeshStandardMaterial({ map, roughness: 0.7, side: THREE.DoubleSide }),
      skirt = new THREE.Mesh(skirtShape, skirtPaint);
    skirt.rotation.y = Math.PI / 2;
    skirt.position.set(skirtX, 0, 0);
    this.extras.push(slab, skirt);
    this.day.add(slab);
    this.root.add(skirt);
  }

  // 건너편 칸을 가르는 흰 줄: 칸마다 양옆에 하나씩
  private addSlotLines(slots: readonly number[]) {
    const solid = new Solid();
    for (const slot of slots)
      for (const side of [-1, 1]) {
        const z = side * (SLOT_PITCH / 2) - slot;
        solid.box([SLOT_DEEP, 0.02, 0.1], C.LINE, { at: [-SLOT_X, 0.03, z] }, 0.008);
      }
    const material = toyMaterial(),
      lines = solid.mesh(material);
    this.extras.push(lines);
    this.day.add(lines);
  }

  // 건너편의 남는 칸에 주차된 차들 — 몇 칸은 비어 있다
  private parkOthers(spare: readonly number[], models: CarModels, random: () => number) {
    for (const [index, slot] of spare.entries()) {
      if (random() < 0.3) continue;
      const kind = random() < 0.5 ? "mini" : "sedan",
        color = colorOf(kind, index),
        wagon = new Wagon(kind, models, color),
        x = -SLOT_X - 0.15;
      wagon.root.position.set(x, 0, -slot);
      wagon.root.rotation.y = -QUARTER;
      this.parked.push(wagon);
      this.day.add(wagon.root);
    }
  }

  private addPuddles(gate: number, random: () => number) {
    for (let s = 3; s < gate; s += 4.5) {
      const radius = 0.7 + random() * 0.6,
        geometry = new THREE.CircleGeometry(radius, 20),
        material = new THREE.MeshStandardMaterial({ color: C.PUDDLE, roughness: 0.05, transparent: true, opacity: 0.6 }), // prettier-ignore
        puddle = new THREE.Mesh(geometry, material),
        x = (random() - 0.5) * 2.4;
      puddle.rotation.x = -Math.PI / 2;
      puddle.scale.y = 0.6;
      puddle.position.set(x, 0.035, -s);
      this.extras.push(puddle);
      this.day.add(puddle);
    }
  }

  private fallRain(dt: number, around: THREE.Vector3) {
    const spots = this.rain.geometry.getAttribute("position") as THREE.BufferAttribute,
      fallen = 16 * dt;
    for (let k = 0; k < DROPS; k += 1) {
      const top = k * 2,
        tail = top + 1;
      let y = spots.getY(top) - fallen;
      if (y < 0) y += RAIN_TOP;
      spots.setY(top, y);
      const end = y - 0.45;
      spots.setY(tail, end);
    }
    spots.needsUpdate = true;
    const ahead = around.z - 4;
    this.rain.position.set(around.x, 0, ahead);
  }
}

/* ─── 내부 ─────────────────────────── */

function buildGround(): Flat {
  const geometry = new THREE.PlaneGeometry(260, 260),
    material = new THREE.MeshStandardMaterial({ color: C.GROUND, roughness: 0.9 }),
    ground = new THREE.Mesh(geometry, material);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.03;
  ground.receiveShadow = true;
  return ground;
}

// 통로와 옆 칸의 바닥, 건너편의 담·가로등·나무·건물(한 덩이). 카메라가 서는 이쪽은 바닥뿐이다
function buildShell(): Lump {
  const solid = new Solid(),
    whole = LANE_LONG + LANE_BEHIND,
    middle = (LANE_BEHIND - LANE_LONG) / 2,
    wide = AISLE + SLOT_DEEP * 2,
    wallX = wide / 2 + 0.2;
  solid.box([wide, 0.06, whole], C.FLOOR_EDGE, { at: [0, -0.02, middle] }, 0.02);
  solid.box([AISLE, 0.07, whole], C.FLOOR, { at: [0, -0.02, middle] }, 0.02);
  // 카메라가 서는 이쪽은 넓은 빈 마당이다(세운 폰의 아래쪽을 채운다)
  const yardX = wide / 2 + YARD / 2;
  solid.box([YARD, 0.05, whole], C.FLOOR, { at: [yardX, -0.025, middle] }, 0.02);
  for (const side of [-1]) {
    const x = side * wallX,
      blockX = side * (wallX + 6.5);
    solid.box([0.4, 0.9, whole], C.WALL, { at: [x, 0.45, middle] }, 0.12);
    solid.box([0.46, 0.14, whole], C.WALL_BAND, { at: [x, 0.92, middle] }, 0.06);
    for (let s = 2; s < LANE_LONG; s += 10.8) {
      const z = -s,
        inward = x - side * 0.55,
        lampX = x - side * 1.05;
      solid.tube(0.08, 0.1, 3.6, C.POLE, { at: [x, 1.8, z] });
      solid.box([1.1, 0.1, 0.1], C.POLE, { at: [inward, 3.6, z] }, 0.04);
      solid.ball(0.26, C.LAMP, { at: [lampX, 3.48, z], size: [1, 0.8, 1] });
    }
    for (let s = -4, k = 0; s < LANE_LONG; s += 7.4, k += 1) {
      const treeX = x + side * 1.6,
        z = -s - 3.2,
        height = 4.5 + ((k * 7 + (side + 1) * 2) % 5),
        blockZ = -s,
        color = C.BLOCKS[(k + (side + 1)) % C.BLOCKS.length];
      addTree(solid, treeX, z, 1.25);
      addBlock(solid, color, [blockX, 0, blockZ], [7, height, 6.4], side);
    }
  }
  const matte = toyMaterial(0.6);
  return solid.mesh(matte);
}

function addTree(solid: Solid, x: number, z: number, size: number) {
  const trunk = 0.5 * size,
    crown = 1.25 * size,
    top = 1.95 * size,
    squat = size * 0.92,
    tipX = x + 0.12;
  solid.tube(0.11, 0.15, 1, C.TRUNK, { at: [x, trunk, z], size: [size, size, size] });
  solid.ball(0.72, C.LEAF, { at: [x, crown, z], size: [size, squat, size] });
  solid.ball(0.46, C.LEAF_LIGHT, { at: [tipX, top, z], size: [size, size, size] });
}

// 건물 하나: 둥근 상자에 흰 지붕, 통로 쪽 벽에 창. facing: 창이 난 쪽(-1·1 은 x, 0 은 +z)
function addBlock(
  solid: Solid,
  color: string,
  at: readonly [number, number, number],
  span: readonly [number, number, number],
  facing: number,
) {
  const [x, , z] = at,
    [wide, tall, deep] = span,
    middle = tall / 2,
    lipWide = wide + 0.3,
    lipDeep = deep + 0.3;
  solid.box([wide, tall, deep], color, { at: [x, middle, z] }, 0.3);
  solid.box([lipWide, 0.35, lipDeep], C.BLOCK_ROOF, { at: [x, tall, z] }, 0.14);
  const along = facing === 0 ? wide : deep,
    across = along / 1.5,
    up = (tall - 1) / 1.5,
    columns = Math.floor(across),
    rows = Math.floor(up),
    first = -((columns - 1) * 1.5) / 2;
  for (let column = 0; column < columns; column += 1)
    for (let row = 0; row < rows; row += 1) {
      const offset = first + column * 1.5,
        paneY = 1.3 + row * 1.5,
        paneX = facing === 0 ? x + offset : x - (facing * wide) / 2,
        paneZ = facing === 0 ? z + deep / 2 : z + offset,
        thin = facing === 0 ? ([0.8, 0.9, 0.1] as const) : ([0.1, 0.9, 0.8] as const),
        pane = new THREE.BoxGeometry(...thin);
      solid.add(pane, C.PANE, { at: [paneX, paneY, paneZ] });
    }
}

// 차단기 너머: 요금소, 차단기 기둥, 찻길과 점선, 길 건너의 나무와 건물(차단기의 자리가 원점)
function buildFar(): Lump {
  const solid = new Solid(),
    boothX = -AISLE / 2 - 1.5,
    postX = ARM_X,
    wallWide = SLOT_DEEP + 0.4,
    wallX = AISLE / 2 + wallWide / 2 + 0.6;
  solid.box([1.7, 1.9, 1.7], C.BOOTH, { at: [boothX, 0.95, -0.2] }, 0.3);
  solid.box([2, 0.3, 2], C.BOOTH_ROOF, { at: [boothX, 2, -0.2] }, 0.14);
  solid.box([0.9, 0.7, 0.1], C.GLASS, { at: [boothX, 1.25, 0.68] }, 0.04);
  solid.tube(0.16, 0.2, 1.2, C.ARM_BAND, { at: [postX, 0.6, 0] });
  for (const side of [-1]) {
    const x = side * wallX + side * 0.9;
    solid.box([wallWide, 0.9, 0.4], C.WALL, { at: [x, 0.45, 0] }, 0.12);
    solid.box([wallWide, 0.14, 0.46], C.WALL_BAND, { at: [x, 0.92, 0] }, 0.06);
  }
  solid.box([90, 0.08, 7], C.ROAD, { at: [0, -0.02, -7.5] }, 0.03);
  solid.box([90, 0.1, 2.4], C.SIDEWALK, { at: [0, -0.02, -2.6] }, 0.04);
  solid.box([90, 0.1, 3], C.SIDEWALK, { at: [0, -0.02, -12.5] }, 0.04);
  for (let x = -30; x <= 30; x += 3.2)
    solid.box([1.5, 0.02, 0.2], C.ROAD_DASH, { at: [x, 0.03, -7.5] }, 0.008);
  for (const [k, x] of [-21, -12.5, -4, 5, 13.5, 22].entries()) {
    const tall = 6 + ((k * 5) % 6),
      color = C.BLOCKS[k % C.BLOCKS.length],
      treeX = x + 4.2;
    addBlock(solid, color, [x, 0, -18], [7.4, tall, 6], 0);
    // 한가운데는 비워 둔다 — 다 깬 뒤 카메라가 거기서 돌아본다
    if (Math.abs(treeX) > 7) addTree(solid, treeX, -12.6, 1.5);
  }
  const matte = toyMaterial(0.6);
  return solid.mesh(matte);
}

// 차단기의 막대: 건너편의 축에서 이쪽(+x)으로 뻗고, 빨간 띠를 두른다
function buildArm(): Lump {
  const solid = new Solid(),
    half = ARM_LENGTH / 2;
  solid.box([ARM_LENGTH, 0.16, 0.13], C.ARM, { at: [half, 0, 0] }, 0.06);
  for (let k = 0; k < 6; k += 1) {
    const x = 0.4 + k * 0.66;
    solid.box([0.28, 0.17, 0.14], C.ARM_BAND, { at: [x, 0, 0] }, 0.05);
  }
  solid.ball(0.16, C.ARM_BAND, { at: [0, 0, 0] });
  // 막대 끝의 둥근 멈춤 표지: 옆의 카메라를 보고 있어, 막대가 내려오는 것이 옆에서도 보인다
  solid.tube(0.62, 0.62, 0.1, C.ARM_BAND, { at: [ARM_LENGTH, 0, 0], turn: [0, 0, QUARTER] });
  solid.tube(0.44, 0.44, 0.12, C.ARM, { at: [ARM_LENGTH, 0, 0], turn: [0, 0, QUARTER] });
  solid.box([0.14, 0.16, 0.56], C.ARM_BAND, { at: [ARM_LENGTH, 0, 0] }, 0.04);
  const material = toyMaterial();
  return solid.mesh(material);
}

// 요금소 위에 걸린 요일 표지: 옆의 카메라를 보고 선다(그림은 layDay 가 그린다)
function buildSign(): Flat {
  const geometry = new THREE.PlaneGeometry(4.4, 1.1),
    material = new THREE.MeshStandardMaterial({ roughness: 0.6, transparent: true }),
    sign = new THREE.Mesh(geometry, material);
  sign.position.set(-3.6, 2.7, 2.2);
  sign.rotation.y = 0.8;
  return sign;
}

function drawSign(pen: CanvasRenderingContext2D, mark: string) {
  pen.fillStyle = C.SIGN;
  pen.beginPath();
  pen.roundRect(4, 4, 504, 120, 36);
  pen.fill();
  pen.fillStyle = C.SIGN_TEXT;
  pen.font = "800 70px system-ui, sans-serif";
  pen.textAlign = "center";
  pen.textBaseline = "middle";
  pen.fillText(`${mark} EXIT →`, 256, 68, 470);
}

// 빈 칸: 바닥에 칠한 라임색 네모와 흰 점선 테두리, 가운데 P
function buildBay(long: number): Flat {
  const wide = AISLE - 0.5,
    geometry = new THREE.PlaneGeometry(long, wide),
    map = drawTexture(320, 256, drawBay),
    material = new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.8, depthWrite: false }), // prettier-ignore
    bay = new THREE.Mesh(geometry, material);
  // 옆에서 보는 카메라에 P 가 바로 서게 눕힌다(그림의 오른쪽이 출구 쪽)
  bay.rotation.order = "YXZ";
  bay.rotation.set(-QUARTER, QUARTER, 0);
  bay.receiveShadow = true;
  return bay;
}

function drawBay(pen: CanvasRenderingContext2D) {
  pen.fillStyle = C.ARROW;
  pen.beginPath();
  pen.roundRect(6, 6, 308, 244, 26);
  pen.fill();
  pen.strokeStyle = C.LINE;
  pen.lineWidth = 12;
  pen.setLineDash([26, 16]);
  pen.stroke();
  pen.fillStyle = C.MY_STRIPE;
  pen.font = "900 150px system-ui, sans-serif";
  pen.textAlign = "center";
  pen.textBaseline = "middle";
  pen.fillText("P", 160, 138);
}

// 바퀴 턱: 월요일 첫 칸은 높은 턱(세게 밀어도 걸린다), 낮은 턱의 날 첫 칸은 낮아진 턱(살살 닿아야 걸린다)
function buildStops(shift: Shift): Lump {
  const solid = new Solid();
  for (const job of shift.jobs) {
    if (job.stop === "none") continue;
    const z = -(job.bay + STOP_AT + MAKES[job.kind].long / 2 + 0.16),
      tall = job.stop === "tall" ? 0.3 : 0.11,
      color = job.stop === "tall" ? C.PILLAR_BAND : C.CONE,
      y = tall / 2;
    solid.box([2.6, tall, 0.3], color, { at: [0, y, z] }, 0.05);
  }
  const material = toyMaterial();
  return solid.mesh(material);
}

// "여기까지" 점선: 길이 1 m 짜리 띠(놓일 때 길이만큼 늘인다)
function buildFlagLine(): Flat {
  const geometry = new THREE.PlaneGeometry(1, 0.36),
    map = drawTexture(64, 16, drawDash);
  map.wrapS = THREE.RepeatWrapping;
  const material = new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.8, depthWrite: false }), // prettier-ignore
    line = new THREE.Mesh(geometry, material);
  line.rotation.order = "YXZ";
  line.rotation.set(-QUARTER, QUARTER, 0);
  return line;
}

function drawDash(pen: CanvasRenderingContext2D) {
  pen.fillStyle = C.MY_STRIPE;
  pen.beginPath();
  pen.roundRect(6, 2, 40, 12, 6);
  pen.fill();
}

// "여기까지" 끝의 작은 깃발: 막대와 라임색 깃
function buildFlagPole(material: THREE.MeshStandardMaterial): Lump {
  const solid = new Solid();
  solid.tube(0.035, 0.035, 1.1, C.MY_STRIPE, { at: [0, 0.55, 0] });
  solid.box([0.06, 0.34, 0.5], C.ARROW, { at: [0, 0.92, -0.27] }, 0.03);
  solid.ball(0.07, C.MY_STRIPE, { at: [0, 1.12, 0] });
  return solid.mesh(material);
}

// 오르막 날 찻길을 받치는 축대(높이 1 m 짜리 — layDay 가 오른 만큼 늘인다)
function buildBank(): Flat {
  const geometry = new THREE.BoxGeometry(90, 1, 0.4),
    material = new THREE.MeshStandardMaterial({ color: C.WALL, roughness: 0.8 }),
    bank = new THREE.Mesh(geometry, material);
  bank.position.z = -1.35;
  return bank;
}

function drawStripes(pen: CanvasRenderingContext2D) {
  pen.fillStyle = C.WALL;
  pen.fillRect(0, 0, 64, 64);
  pen.strokeStyle = C.PILLAR_BAND;
  pen.lineWidth = 14;
  for (const shift of [-64, 0, 64]) {
    pen.beginPath();
    pen.moveTo(shift, 64);
    const end = shift + 64;
    pen.lineTo(end, 0);
    pen.stroke();
  }
}

function buildCone(): Lump {
  const solid = new Solid();
  solid.box([0.5, 0.07, 0.5], C.CONE, { at: [0, 0.035, 0] }, 0.02);
  solid.tube(0.06, 0.2, 0.6, C.CONE, { at: [0, 0.36, 0] });
  solid.tube(0.11, 0.14, 0.13, C.CONE_BAND, { at: [0, 0.4, 0] });
  const material = toyMaterial();
  return solid.mesh(material);
}

// 모델을 못 받았을 때의 짝: 솜뭉치 몸에 분홍 얼굴
function buildPuff(): Lump {
  const solid = new Solid();
  solid.ball(0.42, C.FLUFF, { at: [0, 0.45, 0] });
  solid.ball(0.22, C.FLUFF_FACE, { at: [0, 0.6, 0.34] });
  const material = toyMaterial(0.7);
  return solid.mesh(material);
}

function buildRain(): THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial> {
  const count = DROPS * 6,
    spots = new Float32Array(count);
  for (let k = 0; k < DROPS; k += 1) {
    const x = (Math.random() - 0.5) * RAIN_REACH * 2,
      y = Math.random() * RAIN_TOP,
      z = (Math.random() - 0.5) * RAIN_REACH * 2;
    const end = y - 0.45,
      at = k * 6;
    spots.set([x, y, z, x, end, z], at);
  }
  const geometry = new THREE.BufferGeometry(),
    attribute = new THREE.BufferAttribute(spots, 3),
    material = new THREE.LineBasicMaterial({ color: C.RAIN, transparent: true, opacity: 0.55 });
  geometry.setAttribute("position", attribute);
  const rain = new THREE.LineSegments(geometry, material);
  rain.frustumCulled = false;
  return rain;
}
