import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import type { Shift } from "./deal";
import * as C from "./palette";
import { fit } from "./props";
import { BAY_HALF, MAKES, STOP_AT } from "./rules";
import type { Lump } from "./solid";
import { drawTexture, scrap, Solid, toyMaterial } from "./solid";
import type { CarModels } from "./wagons";
import { colorOf, Wagon } from "./wagons";

// 퇴근길 주차장의 통로: 가운데 길 양옆으로 주차 칸이 늘어서 있고, 길 위에는 이중주차한 차들이 한 줄로 서 있다.
// 끝에는 차단기와 그 너머의 찻길·동네. 통로는 -z 로 뻗는다(자리 s m → z = -s)

/** 통로의 너비 · 옆 주차 칸의 깊이와 간격 · 통로의 길이(앞·뒤, m) */
const AISLE = 3.8,
  SLOT_DEEP = 4.6,
  SLOT_PITCH = 2.7,
  LANE_LONG = 52,
  LANE_BEHIND = 9;
/** 옆 칸의 가운데(x) — 주차한 차가 비켜 들어가는 곳 */
export const SLOT_X = AISLE / 2 + SLOT_DEEP / 2;
/** 수요일 오르막의 기울기(라디안) */
const TILT = 0.11;
/** 차단기 막대의 길이 · 높이 · 열리는 각 */
const ARM_X = AISLE / 2 + 0.3,
  MATE_X = -AISLE / 2 - 0.7,
  ARM_LENGTH = 4.2,
  ARM_HEIGHT = 1.05,
  ARM_OPEN = 1.35;
/** 양(짝)의 키와, 통로 쪽(카메라 쪽)을 보게 돌리는 각 */
const SHEEP_TALL = 0.95,
  SHEEP_TURN = 0.5;
/** 빗줄기의 수와, 비가 내리는 네모의 반 크기·높이(m) */
const DROPS = 150,
  RAIN_REACH = 9,
  RAIN_TOP = 9;

type Flat = THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;

/** 주차장의 통로 */
export class Lane {
  /** 기울어지는 마당 — 차와 아바타도 여기에 넣는다 */
  readonly root = new THREE.Group();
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
    this.cone.visible = false;
    this.rain.visible = false;
    this.arm.position.set(ARM_X, ARM_HEIGHT, 0);
    this.arm.add(this.armMesh);
    this.mate.add(this.puff);
    this.far.add(this.farMesh, this.arm, this.sign);
    this.root.add(this.ground, this.shell, this.far, this.day, this.cone, this.mate, this.rain);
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
    this.root.rotation.x = ground.slope > 0 ? TILT : 0;
    this.far.position.z = -gate - 0.2;
    this.wantOpen = 0;
    this.open = 0;
    this.cone.visible = false;
    this.rain.visible = ground.grip < 5;
    for (const job of jobs) {
      const long = MAKES[job.kind].long + BAY_HALF * 2,
        bay = buildBay(long);
      bay.position.set(0, 0.03, -job.bay);
      this.bays.push(bay);
      this.day.add(bay);
    }
    if (ground.hasStops) this.stops = buildStops(shift);
    if (this.stops) this.day.add(this.stops);
    if (this.rain.visible) this.addPuddles(gate, random);
    this.parkOthers(shift, models, random);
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
    const z = -job.bay;
    this.mate.position.set(MATE_X, 0, z);
    this.cone.visible = false;
  }

  /** 양이 폴짝 뛴다(주차했다, 쿵 했다) */
  cheer(power = 1) {
    if (!REDUCED_MOTION) this.mateSpeed = 5 * power;
  }

  /** 차단기를 연다·닫는다 */
  setOpen(isOpen: boolean) {
    this.wantOpen = Number(isOpen);
  }

  /** 고깔을 그 자리의 바퀴 뒤에 괸다. null 이면 치운다 */
  chock(s: number | null) {
    this.cone.visible = s !== null;
    if (s !== null) this.cone.position.set(0.85, 0, -s);
  }

  /** 한 프레임. around: 비가 따라다닐 자리(아바타) */
  update(dt: number, around: THREE.Vector3) {
    this.time += dt;
    this.open += (this.wantOpen - this.open) * ease(7, dt);
    this.arm.rotation.z = -this.open * ARM_OPEN;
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

  // 옆 칸에 주차된 차들: 빈 칸 옆의 왼쪽 칸은 비워 둔다(주차한 차가 비켜 들어갈 자리)
  private parkOthers(shift: Shift, models: CarModels, random: () => number) {
    let index = 0;
    for (let s = -4; s < shift.gate - 1.5; s += SLOT_PITCH)
      for (const side of [-1, 1]) {
        index += 1;
        const isKept = shift.jobs.some((job) => isBeside(job.bay, s)),
          isEmpty = (side < 0 && isKept) || random() < 0.22;
        if (isEmpty) continue;
        const kind = random() < 0.5 ? "mini" : "sedan",
          color = colorOf(kind, index),
          wagon = new Wagon(kind, models, color),
          x = side * (SLOT_X + 0.15);
        wagon.root.position.set(x, 0, -s);
        wagon.root.rotation.y = (side * Math.PI) / 2;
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

// 그 옆 칸(s)이 빈 칸(bay) 곁인가
function isBeside(bay: number, s: number): boolean {
  const off = bay - s;
  return Math.abs(off) < SLOT_PITCH + 0.2;
}

function buildGround(): Flat {
  const geometry = new THREE.PlaneGeometry(260, 260),
    material = new THREE.MeshStandardMaterial({ color: C.GROUND, roughness: 0.9 }),
    ground = new THREE.Mesh(geometry, material);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.03;
  ground.receiveShadow = true;
  return ground;
}

// 통로와 옆 칸, 칸을 가르는 흰 줄, 바깥 담, 가로등, 담 너머의 나무와 건물(한 덩이)
function buildShell(): Lump {
  const solid = new Solid(),
    whole = LANE_LONG + LANE_BEHIND,
    middle = (LANE_BEHIND - LANE_LONG) / 2,
    wide = AISLE + SLOT_DEEP * 2,
    wallX = wide / 2 + 0.2;
  solid.box([wide, 0.06, whole], C.FLOOR_EDGE, { at: [0, -0.02, middle] }, 0.02);
  solid.box([AISLE, 0.07, whole], C.FLOOR, { at: [0, -0.02, middle] }, 0.02);
  for (let s = -LANE_BEHIND + 1; s < LANE_LONG; s += SLOT_PITCH) {
    const z = -s - SLOT_PITCH / 2;
    for (const side of [-1, 1]) {
      const x = side * SLOT_X;
      solid.box([SLOT_DEEP, 0.02, 0.1], C.LINE, { at: [x, 0.022, z] }, 0.008);
    }
  }
  for (const side of [-1, 1]) {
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
    boothX = AISLE / 2 + 1.5,
    postX = AISLE / 2 + 0.3,
    wallWide = SLOT_DEEP + 0.4,
    wallX = AISLE / 2 + wallWide / 2 + 0.6;
  solid.box([1.7, 1.9, 1.7], C.BOOTH, { at: [boothX, 0.95, -0.2] }, 0.3);
  solid.box([2, 0.3, 2], C.BOOTH_ROOF, { at: [boothX, 2, -0.2] }, 0.14);
  solid.box([0.9, 0.7, 0.1], C.GLASS, { at: [boothX, 1.25, 0.68] }, 0.04);
  solid.tube(0.16, 0.2, 1.2, C.ARM_BAND, { at: [postX, 0.6, 0] });
  for (const side of [-1, 1]) {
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

// 차단기의 막대: 축에서 -x 쪽으로 뻗고, 빨간 띠를 두른다
function buildArm(): Lump {
  const solid = new Solid(),
    half = -ARM_LENGTH / 2;
  solid.box([ARM_LENGTH, 0.16, 0.13], C.ARM, { at: [half, 0, 0] }, 0.06);
  for (let k = 0; k < 6; k += 1) {
    const x = -0.4 - k * 0.66;
    solid.box([0.28, 0.17, 0.14], C.ARM_BAND, { at: [x, 0, 0] }, 0.05);
  }
  solid.ball(0.16, C.ARM_BAND, { at: [0, 0, 0] });
  const material = toyMaterial();
  return solid.mesh(material);
}

// 차단기 위에 걸린 요일 표지(그림은 layDay 가 그린다)
function buildSign(): Flat {
  const geometry = new THREE.PlaneGeometry(4.4, 1.1),
    material = new THREE.MeshStandardMaterial({ roughness: 0.6, transparent: true }),
    sign = new THREE.Mesh(geometry, material);
  sign.position.set(0, 3.3, 0);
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
  pen.fillText(`${mark}요일 퇴근 →`, 256, 68, 470);
}

// 빈 칸: 바닥에 칠한 라임색 네모와 흰 점선 테두리, 가운데 P
function buildBay(long: number): Flat {
  const wide = AISLE - 0.5,
    geometry = new THREE.PlaneGeometry(wide, long),
    map = drawTexture(256, 320, drawBay),
    material = new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.8, depthWrite: false }), // prettier-ignore
    bay = new THREE.Mesh(geometry, material);
  bay.rotation.x = -Math.PI / 2;
  bay.receiveShadow = true;
  return bay;
}

function drawBay(pen: CanvasRenderingContext2D) {
  pen.fillStyle = C.ARROW;
  pen.beginPath();
  pen.roundRect(6, 6, 244, 308, 26);
  pen.fill();
  pen.strokeStyle = C.LINE;
  pen.lineWidth = 12;
  pen.setLineDash([26, 16]);
  pen.stroke();
  pen.fillStyle = C.MY_STRIPE;
  pen.font = "900 150px system-ui, sans-serif";
  pen.textAlign = "center";
  pen.textBaseline = "middle";
  pen.fillText("P", 128, 170);
}

// 월요일의 바퀴 턱: 빈 칸마다 차 앞머리가 걸리는 낮은 막대
function buildStops(shift: Shift): Lump {
  const solid = new Solid();
  for (const job of shift.jobs) {
    const z = -(job.bay + STOP_AT + MAKES[job.kind].long / 2 + 0.16);
    solid.box([2.6, 0.26, 0.3], C.PILLAR_BAND, { at: [0, 0.13, z] }, 0.1);
  }
  const material = toyMaterial();
  return solid.mesh(material);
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
