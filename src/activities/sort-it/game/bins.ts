import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import type { Dir } from "./items";
import { DIRS } from "./items";
import { BIN_COLORS, POLE } from "./palette";
import { Solid, toyMaterial } from "./solid";

// 네 통. 색·모양·그림이 다 달라 글 없이 가려진다: 왼쪽은 키 큰 파란 통(페트), 오른쪽은 낮고 넓은 노란 통(캔),
// 위는 건조대에 매단 골판지 바구니(종이), 아래는 분홍 봉투(일반쓰레기). 맞으면 꿀꺽 삼키고 틀리면 도리질하며 뱉는다

/** 통의 입구(물건이 들어가는 자리, m) */
export const MOUTHS: Readonly<Record<Dir, THREE.Vector3>> = {
  left: new THREE.Vector3(-0.92, 0.98, 0.25),
  right: new THREE.Vector3(0.92, 0.8, 0.25),
  up: new THREE.Vector3(0, 2.98, -0.4),
  down: new THREE.Vector3(0, 0.5, 1.7),
};

/** 통이 싫다고 하는 시간(초) */
const REFUSE_SECONDS = 0.62;

/** 한 바퀴와 반의반 바퀴 */
const ROUND = Math.PI * 2,
  QUARTER = Math.PI / 2;

/** 바구니를 매단 건조대 봉의 높이(m) */
const POLE_Y = 3.62;

/** 통 하나의 움직임 */
interface Bin {
  dir: Dir;
  /** 서 있는 자리(위의 바구니는 매달린 곳) */
  root: THREE.Group;
  /** 눌리고 늘어나는 몸 */
  body: THREE.Group;
  /** 나와 있는 정도(0..1) */
  shown: number;
  isOpen: boolean;
  /** 눌림(용수철)과 그 빠르기 */
  squash: number;
  squashSpeed: number;
  /** 기울기(용수철) — 매달린 바구니는 흔들리고 선 통은 도리질한다 */
  sway: number;
  swaySpeed: number;
  /** 도리질의 남은 시간(초) */
  refusing: number;
  /** 거절할 때 딱지 위에 뜨는 빨간 ✕ */
  cross: THREE.Mesh;
  crossSize: number;
  hop: number;
}

/** 네 통 */
export class Bins {
  readonly root = new THREE.Group();
  private readonly material = toyMaterial(0.42);
  private readonly bins: Bin[] = [];
  private readonly owned: (THREE.BufferGeometry | THREE.Material | THREE.Texture)[] = [];
  private readonly crossShape = new THREE.CircleGeometry(0.5, 36);
  private readonly crossMaterial = crossMaterial();
  private time = 0;

  constructor() {
    const { map } = this.crossMaterial;
    if (map) this.owned.push(map);
    this.owned.push(this.crossShape, this.crossMaterial);
    for (const dir of DIRS) {
      const bin = this.build(dir);
      this.bins.push(bin);
    }
    this.reset(2);
  }

  /** 처음 count 개만 나와 있게 한다(움직임 없이) */
  reset(count: number) {
    this.bins.forEach((bin, i) => {
      bin.isOpen = i < count;
      bin.shown = Number(bin.isOpen);
      bin.squash = 0;
      bin.squashSpeed = 0;
      bin.sway = 0;
      bin.swaySpeed = 0;
      bin.refusing = 0;
      bin.hop = 0;
    });
  }

  /** 새 통이 내려앉는다 */
  open(dir: Dir) {
    const bin = this.of(dir);
    bin.isOpen = true;
    bin.squashSpeed = -3;
    bin.swaySpeed = 2.4;
  }

  /** 치운다: 그 통이 들어간다(끝 장면에서 새 택배에 자리를 내준다) */
  stow(dir: Dir) {
    this.of(dir).isOpen = false;
  }

  /** 꿀꺽: 물건이 들어갔다(power 0..1) */
  gulp(dir: Dir, power: number) {
    const bin = this.of(dir);
    bin.squash = -0.2 - 0.14 * power;
    bin.squashSpeed = 0;
    bin.swaySpeed += (dir === "up" ? 2.2 : 0.5) * (0.5 + power);
  }

  /** 도리질: 이건 내 것이 아니다 */
  refuse(dir: Dir) {
    const bin = this.of(dir);
    bin.refusing = REFUSE_SECONDS;
    bin.squash = 0.24;
  }

  /** 손짓: 여기로(손 그림이 떠 있는 동안 이 통이 들썩인다) */
  beckon(dir: Dir | null, dt: number) {
    for (const bin of this.bins) {
      const wanted = bin.dir === dir ? 1 : 0;
      bin.hop += (wanted - bin.hop) * ease(10, dt);
    }
  }

  /** 한 프레임 */
  update(dt: number) {
    this.time += dt;
    for (const bin of this.bins) this.move(bin, dt);
  }

  /** 치운다 */
  dispose() {
    for (const thing of this.owned) thing.dispose();
    this.material.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  private of(dir: Dir): Bin {
    return this.bins[DIRS.indexOf(dir)];
  }

  private move(bin: Bin, dt: number) {
    const { body, root, dir } = bin;
    bin.shown += (Number(bin.isOpen) - bin.shown) * ease(9, dt);
    bin.squashSpeed += (-190 * bin.squash - 13 * bin.squashSpeed) * dt;
    bin.squash += bin.squashSpeed * dt;
    bin.swaySpeed += (-60 * bin.sway - 5 * bin.swaySpeed) * dt;
    bin.sway += bin.swaySpeed * dt;
    const refusing = bin.refusing - dt;
    bin.refusing = Math.max(0, refusing);
    const tall = 1 + bin.squash,
      wide = 1 - bin.squash * 0.55;
    body.scale.set(wide, tall, wide);
    const noPhase = this.time * 38,
      left = bin.refusing / REFUSE_SECONDS,
      no = REDUCED_MOTION ? 0 : Math.sin(noPhase) * 0.34 * left;
    // ✕ 는 톡 튀어나와 머물다 사라진다 — 흔들림을 줄인 화면에서도 어느 통이 싫다 했는지 보인다
    const leaving = left * 4,
      coming = (1 - left) * 9 + 0.4,
      pop = Math.min(1, leaving) * Math.min(1, coming),
      crossSize = bin.crossSize * pop;
    bin.cross.visible = left > 0;
    bin.cross.scale.setScalar(crossSize);
    const hopPhase = this.time * 9,
      hopSwing = Math.sin(hopPhase),
      hopWave = Math.abs(hopSwing),
      hop = hopWave * 0.09 * bin.hop;
    const hidden = 1 - bin.shown;
    root.visible = bin.shown > 0.01;
    if (dir === "up") {
      // 건조대에서 줄을 타고 내려온다
      root.position.y = POLE_Y + hidden * 2.6;
      root.rotation.z = bin.sway * 0.22 + no * 0.5;
      body.position.y = -hop;
      return;
    }
    if (dir === "down") {
      const size = Math.max(0.001, bin.shown);
      root.scale.setScalar(size);
    }
    root.position.y = hop + (dir === "down" ? 0 : hidden * 3);
    root.rotation.y = no;
    root.rotation.z = bin.sway * 0.08;
  }

  private build(dir: Dir): Bin {
    const root = new THREE.Group(),
      body = new THREE.Group();
    const shape = SHAPES[dir](),
      mesh = new THREE.Mesh(shape.geometry, this.material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    const sign = this.sign(dir);
    sign.position.set(...shape.sign);
    sign.scale.setScalar(shape.signSize);
    const cross = new THREE.Mesh(this.crossShape, this.crossMaterial);
    const [signX, signY, signZ] = shape.sign,
      front = signZ + 0.02;
    cross.position.set(signX, signY, front);
    cross.visible = false;
    cross.renderOrder = 2;
    body.add(mesh, sign, cross);
    root.add(body);
    const mouth = MOUTHS[dir];
    // 서 있는 통은 발밑이, 매달린 바구니는 봉이 기준이다
    if (dir === "up") {
      root.position.set(mouth.x, POLE_Y, mouth.z);
    } else {
      root.position.set(mouth.x, 0, mouth.z);
    }
    this.owned.push(shape.geometry);
    this.root.add(root);
    return {
      dir,
      root,
      body,
      shown: 0,
      isOpen: false,
      squash: 0,
      squashSpeed: 0,
      sway: 0,
      swaySpeed: 0,
      refusing: 0,
      cross,
      crossSize: shape.signSize * 1.5,
      hop: 0,
    };
  }

  // 통 앞의 흰 딱지: 그 통에 넣을 것의 그림
  private sign(dir: Dir): THREE.Mesh {
    const pad = document.createElement("canvas");
    pad.width = 160;
    pad.height = 160;
    const pen = pad.getContext("2d");
    if (pen) {
      const ink = `#${new THREE.Color(SIGN_INK[dir]).getHexString()}`;
      pen.fillStyle = "#fffdf7";
      pen.beginPath();
      pen.arc(80, 80, 78, 0, ROUND);
      pen.fill();
      pen.fillStyle = ink;
      pen.strokeStyle = ink;
      pen.lineWidth = 9;
      pen.lineCap = "round";
      pen.lineJoin = "round";
      DRAWINGS[dir](pen);
    }
    const map = new THREE.CanvasTexture(pad);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    const geometry = new THREE.CircleGeometry(0.5, 36),
      material = new THREE.MeshBasicMaterial({ map });
    this.owned.push(map, geometry, material);
    return new THREE.Mesh(geometry, material);
  }
}

/* ─── 내부 ─────────────────────────── */

/** 통의 몸과, 딱지가 붙는 자리·크기 */
interface BinShape {
  geometry: THREE.BufferGeometry;
  sign: readonly [number, number, number];
  signSize: number;
}

/** 딱지 그림의 색(통의 색보다 짙게 — 흰 바탕에서 읽히게) */
const SIGN_INK: Readonly<Record<Dir, number>> = {
  left: 0x1f5fd6,
  right: 0xd98a00,
  up: 0x9a5f25,
  down: 0xe2457a,
};

const SHAPES: Readonly<Record<Dir, () => BinShape>> = {
  // 키 큰 파란 통
  left: () => {
    const solid = new Solid(),
      color = BIN_COLORS.left;
    solid.turned(
      [
        [0, 0],
        [0.27, 0],
        [0.3, 0.04],
        [0.34, 0.9],
        [0.37, 0.92],
        [0.37, 0.98],
        [0.31, 0.98],
        [0.3, 0.6],
        [0, 0.6],
      ],
      color,
    );
    solid.tube(0.3, 0.3, 0.02, 0x1b4fb8, { at: [0, 0.62, 0] });
    return { geometry: solid.build(), sign: [0, 0.5, 0.335], signSize: 0.4 };
  },
  // 낮고 넓은 노란 통, 양옆에 손잡이
  right: () => {
    const solid = new Solid(),
      color = BIN_COLORS.right;
    solid.turned(
      [
        [0, 0],
        [0.34, 0],
        [0.38, 0.05],
        [0.38, 0.72],
        [0.41, 0.74],
        [0.41, 0.8],
        [0.34, 0.8],
        [0.33, 0.45],
        [0, 0.45],
      ],
      color,
    );
    solid.tube(0.33, 0.33, 0.02, 0xc98f00, { at: [0, 0.47, 0] });
    for (const x of [-0.4, 0.4]) {
      const handle = new THREE.TorusGeometry(0.09, 0.028, 8, 14);
      solid.add(handle, 0xffffff, { at: [x, 0.5, 0], turn: [0, QUARTER, 0] });
    }
    return { geometry: solid.build(), sign: [0, 0.4, 0.385], signSize: 0.42 };
  },
  // 줄 둘에 매달린 골판지 바구니(봉에서 아래로)
  up: () => {
    const solid = new Solid(),
      color = BIN_COLORS.up,
      top = -0.64,
      middle = top - 0.26;
    solid.box([0.86, 0.5, 0.06], color, { at: [0, middle, 0.3] });
    solid.box([0.86, 0.5, 0.06], color, { at: [0, middle, -0.3] });
    solid.box([0.06, 0.5, 0.6], color, { at: [-0.4, middle, 0] });
    solid.box([0.06, 0.5, 0.6], color, { at: [0.4, middle, 0] });
    const floor = top - 0.5;
    solid.box([0.86, 0.06, 0.66], 0xb5732f, { at: [0, floor, 0] });
    for (const x of [-0.36, 0.36]) solid.tube(0.014, 0.014, 0.7, 0xffffff, { at: [x, -0.33, 0] });
    solid.tube(0.03, 0.03, 1.5, POLE, { turn: [0, 0, QUARTER] });
    return { geometry: solid.build(), sign: [0, middle, 0.335], signSize: 0.38 };
  },
  // 입을 벌린 분홍 봉투
  down: () => {
    const solid = new Solid(),
      color = BIN_COLORS.down;
    solid.turned(
      [
        [0, 0],
        [0.3, 0.01],
        [0.43, 0.14],
        [0.44, 0.3],
        [0.36, 0.44],
        [0.3, 0.5],
        [0.34, 0.56],
        [0.28, 0.54],
        [0.26, 0.42],
        [0, 0.4],
      ],
      color,
    );
    solid.tube(0.27, 0.27, 0.02, 0xd9457a, { at: [0, 0.43, 0] });
    for (const x of [-0.33, 0.33]) {
      const ear = new THREE.TorusGeometry(0.07, 0.03, 8, 14);
      const tilt = x > 0 ? -0.5 : 0.5;
      solid.add(ear, color, { at: [x, 0.58, 0], turn: [0, 0, tilt] });
    }
    return { geometry: solid.build(), sign: [0, 0.26, 0.445], signSize: 0.34 };
  },
};

type Pen = CanvasRenderingContext2D;

const DRAWINGS: Readonly<Record<Dir, (pen: Pen) => void>> = {
  // 페트병
  left: (pen) => {
    pen.beginPath();
    pen.roundRect(70, 24, 20, 16, 4);
    pen.fill();
    pen.beginPath();
    pen.moveTo(72, 44);
    pen.lineTo(88, 44);
    pen.quadraticCurveTo(108, 62, 108, 78);
    pen.lineTo(108, 126);
    pen.quadraticCurveTo(108, 138, 96, 138);
    pen.lineTo(64, 138);
    pen.quadraticCurveTo(52, 138, 52, 126);
    pen.lineTo(52, 78);
    pen.quadraticCurveTo(52, 62, 72, 44);
    pen.fill();
    pen.fillStyle = "#fffdf7";
    pen.fillRect(52, 84, 56, 10);
  },
  // 캔
  right: (pen) => {
    pen.beginPath();
    pen.roundRect(50, 30, 60, 104, 12);
    pen.fill();
    pen.fillStyle = "#fffdf7";
    pen.fillRect(50, 48, 60, 7);
    pen.fillRect(50, 112, 60, 7);
    pen.beginPath();
    pen.ellipse(80, 39, 13, 4.5, 0, 0, ROUND);
    pen.fill();
  },
  // 상자
  up: (pen) => {
    pen.beginPath();
    pen.roundRect(36, 52, 88, 72, 8);
    pen.fill();
    pen.beginPath();
    pen.moveTo(36, 56);
    pen.lineTo(54, 32);
    pen.lineTo(106, 32);
    pen.lineTo(124, 56);
    pen.closePath();
    pen.fill();
    pen.fillStyle = "#fffdf7";
    pen.fillRect(72, 28, 16, 44);
    pen.fillRect(36, 50, 88, 6);
  },
  // 생선 가시
  down: (pen) => {
    pen.beginPath();
    pen.moveTo(52, 80);
    pen.lineTo(112, 80);
    pen.stroke();
    for (const x of [66, 82, 98]) {
      pen.beginPath();
      const tip = x - 6;
      pen.moveTo(tip, 58);
      pen.lineTo(x, 80);
      pen.lineTo(tip, 102);
      pen.stroke();
    }
    pen.beginPath();
    pen.moveTo(112, 80);
    pen.lineTo(134, 62);
    pen.lineTo(134, 98);
    pen.closePath();
    pen.fill();
    pen.beginPath();
    pen.arc(42, 80, 17, 0, ROUND);
    pen.fill();
    pen.fillStyle = "#fffdf7";
    pen.beginPath();
    pen.arc(38, 76, 4.5, 0, ROUND);
    pen.fill();
  },
};

// 거절 표시: 빨간 동그라미에 흰 ✕
function crossMaterial(): THREE.MeshBasicMaterial {
  const pad = document.createElement("canvas");
  pad.width = 128;
  pad.height = 128;
  const pen = pad.getContext("2d");
  if (pen) {
    pen.fillStyle = "#ff3b3b";
    pen.beginPath();
    pen.arc(64, 64, 60, 0, ROUND);
    pen.fill();
    pen.strokeStyle = "#ffffff";
    pen.lineWidth = 16;
    pen.lineCap = "round";
    pen.beginPath();
    pen.moveTo(42, 42);
    pen.lineTo(86, 86);
    pen.moveTo(86, 42);
    pen.lineTo(42, 86);
    pen.stroke();
  }
  const map = new THREE.CanvasTexture(pad);
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshBasicMaterial({ map, transparent: true, depthTest: false });
}
