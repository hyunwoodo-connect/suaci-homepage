import * as THREE from "three";

import type { Lump } from "@/lib/game-kit/solid";

import type { Ball } from "./ball";
import { ballSpot } from "./ball";
import { cellX, cellZ, sway, worldX, worldZ } from "./fit";
import * as C from "./palette";
import type { Dir } from "./room";
import { stride } from "./room";
import { Solid, toyMaterial, wordTexture } from "./solid";

// 바닥에 놓이는 작은 것들: 눈 달린 먼지 뭉치(먹히면 청소기로 빨려 든다), 곧 떨어질 자리의 그림자, 양말, 공,
// 민 쪽의 화살표, "쿵"·"켁" 같은 한 글자, 다 치운 바닥의 반짝임. 모두 미리 만들어 둔 것을 돌려쓴다

/** 한 번에 보이는 먼지·양말·빨려 드는 먼지·한 글자·반짝임의 한도 */
/** 먼지 뭉치가 바닥에서 뜬 높이 */
const DUST_LIFT = 0.28;
const DUST_MAX = 24,
  SOCK_MAX = 8,
  SUCK_MAX = 4,
  WORD_MAX = 3,
  SPARK_MAX = 14;
/** 먼지가 빨려 드는 시간·한 글자가 떠 있는 시간·반짝임 하나의 시간(초) */
const SUCK_SECONDS = 0.16,
  WORD_SECONDS = 0.75,
  SPARK_SECONDS = 0.7;
/** 먹힌 화살표·버려진 화살표가 사라지는 시간(초) */
const TAKEN_SECONDS = 0.3,
  DROPPED_SECONDS = 0.6;
/** 다 치운 바닥을 반짝임이 훑는 시간(초) */
const SHINE_SECONDS = 0.7;
/** 화살표는 청소기의 테두리 바로 밖 바닥에 붙는다: 가운데에서의 거리와 바닥에서 뜬 높이(칸) */
const ARROW_REACH = 1.15,
  ARROW_LIFT = 0.12;
/** 위쪽 화살표는 올라선 사람의 다리에 가리지 않게 둘로 갈라 양옆에 붙인다: 옆으로·뒤로(칸) */
const ARROW_SPLIT = 1.05,
  ARROW_SPLIT_BACK = 0.55;
/** 바닥에 눕히는 각 */
const FLAT = -Math.PI / 2;
/** 공은 칸보다 훨씬 크게 굴러 들어온다(판정은 칸 그대로) — 30개째의 큰 일이다 */
const BALL_BIG = 2.1;
/** 다 먹은 뒤 공이 줄어 사라지는 데 걸리는 초 */
const BALL_OUT = 0.3;
/** 박을 때·양말·공의 한 글자 */
export type WordKey = "bonk" | "sock" | "bump" | "nap";
const WORDS: Readonly<Record<WordKey, string>> = {
  bonk: "BONK",
  sock: "OOPS",
  bump: "BOING",
  nap: "z",
};

/** 이번 프레임에 바닥에 놓인 것 */
export interface BitsFrame {
  dt: number;
  time: number;
  dust: Iterable<number>;
  /** 곧 떨어질 먼지의 자리 */
  coming: readonly number[];
  socks: Iterable<number>;
  falling: Iterable<number>;
  ball: Ball | null;
  /** 묶음이 떨어진 지·공이 들어온 지(초) */
  waveAge: number;
  ballAge: number;
  /** 다 먹었다 — 공이 퐁 하고 줄어 사라진다(돌아가는 길을 막지 않게) */
  isBallOut: boolean;
  /** 청소기의 자리(세계) */
  botX: number;
  botZ: number;
  /** 화살표를 띄울 쪽(방의 쪽): 민 쪽이 없으면 귀띔 */
  hint: Dir | null;
  /** 시연하는 손이 민 정도(0..1) — 귀띔 화살표가 손과 같이 나아간다. 시연이 아니면 null */
  handSlide: number | null;
}

interface Aim {
  dir: Dir;
  state: "held" | "taken" | "dropped";
  age: number;
}

/** 바닥의 작은 것들 */
export class Bits {
  readonly root = new THREE.Group();
  private readonly toy = toyMaterial(0.7);
  private readonly dust: Lump[] = [];
  private readonly sucked: { mesh: Lump; age: number; x: number; z: number }[] = [];
  private readonly spots: THREE.Mesh[] = [];
  private readonly socks: Lump[] = [];
  private readonly ball: Lump;
  private readonly arrow: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  /** 위쪽을 가리킬 때만 쓰는 짝 화살표(같은 재질) */
  private readonly arrowTwin: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly words: { sprite: THREE.Sprite; age: number }[] = [];
  private readonly wordMaps: Record<WordKey, THREE.CanvasTexture>;
  private readonly sparks: { sprite: THREE.Sprite; age: number }[] = [];
  private readonly sparkMap = wordTexture("✦", C.SPARK, "#ffd75e");
  private readonly spotMaterial = new THREE.MeshBasicMaterial({
    color: C.DUST_DARK,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
  });
  private aim: Aim | null = null;
  private shineAge: number | null = null;
  private roll = 0;
  private ballOut = 0;

  constructor() {
    const dustShape = buildDust(this.toy),
      sockShape = buildSock(this.toy),
      spotShape = new THREE.CircleGeometry(0.2, 16);
    for (let k = 0; k < DUST_MAX + SUCK_MAX; k += 1) {
      const mesh = k === 0 ? dustShape : (dustShape.clone() as Lump);
      mesh.visible = false;
      this.root.add(mesh);
      if (k < DUST_MAX) this.dust.push(mesh);
      else this.sucked.push({ mesh, age: 9, x: 0, z: 0 });
    }
    for (let k = 0; k < SOCK_MAX; k += 1) {
      const mesh = k === 0 ? sockShape : (sockShape.clone() as Lump);
      mesh.visible = false;
      this.root.add(mesh);
      this.socks.push(mesh);
    }
    for (let k = 0; k < 10 + SOCK_MAX; k += 1) {
      const spot = new THREE.Mesh(spotShape, this.spotMaterial);
      spot.rotation.x = -Math.PI / 2;
      spot.visible = false;
      this.root.add(spot);
      this.spots.push(spot);
    }
    const ball = new Solid();
    ball.ball(0.38, C.BALL);
    ball.tube(0.385, 0.385, 0.14, C.BALL_BAND);
    ball.ball(0.12, C.BALL_BAND, { at: [0, 0.31, 0] });
    this.ball = ball.mesh(this.toy);
    this.ball.visible = false;
    this.arrow = buildArrow();
    this.arrowTwin = this.arrow.clone();
    this.wordMaps = {
      bonk: wordTexture(WORDS.bonk, "#ffffff", C.EYE),
      sock: wordTexture(WORDS.sock, "#ffffff", C.EYE),
      bump: wordTexture(WORDS.bump, "#ffffff", C.EYE),
      nap: wordTexture(WORDS.nap, "#ffffff", C.DOCK),
    };
    for (let k = 0; k < WORD_MAX; k += 1) {
      const sprite = this.sprite(null);
      this.words.push({ sprite, age: 9 });
    }
    for (let k = 0; k < SPARK_MAX; k += 1) {
      const sprite = this.sprite(this.sparkMap);
      this.sparks.push({ sprite, age: 9 });
    }
    this.root.add(this.ball, this.arrow, this.arrowTwin);
  }

  /** cell 의 먼지가 먹혔다: 청소기로 빨려 든다 */
  suck(cell: number) {
    const item = this.sucked.reduce((oldest, each) => (each.age > oldest.age ? each : oldest));
    item.age = 0;
    item.x = cellX(cell);
    item.z = cellZ(cell);
  }

  /** (x, z) 위 height 에서 한 글자가 떠오른다 */
  say(key: WordKey, x: number, z: number, height = 1.1) {
    const word = this.words.reduce((oldest, each) => (each.age > oldest.age ? each : oldest));
    word.age = 0;
    word.sprite.material.map = this.wordMaps[key];
    word.sprite.position.set(x, height, z);
  }

  /** dir 쪽으로 밀었다: isHeld 면 꺾일 때까지 떠 있고, 아니면 바로 먹힌 것이다 */
  aimAt(dir: Dir, isHeld: boolean) {
    this.aim = { dir, state: isHeld ? "held" : "taken", age: 0 };
  }

  /** 기다리던 dir 쪽 화살표가 먹혔거나(taken) 버려졌다(dropped) */
  settle(dir: Dir, state: "taken" | "dropped") {
    if (this.aim?.state !== "held" || this.aim.dir !== dir) return;
    this.aim = { dir, state, age: 0 };
  }

  /** 화살표를 내린다 */
  dropAim() {
    this.aim = null;
  }

  /** 다 치웠다: 반짝임이 바닥을 훑고 지나간다 */
  shine() {
    this.shineAge = 0;
  }

  /** 모두 지운다(새 판) */
  clear() {
    this.aim = null;
    this.shineAge = null;
    for (const item of [...this.sucked, ...this.words, ...this.sparks]) item.age = 9;
  }

  /** 한 프레임 */
  update(frame: BitsFrame) {
    this.placeDust(frame);
    this.placeSocks(frame);
    this.placeBall(frame);
    this.placeArrow(frame);
    this.floatWords(frame.dt);
    this.sweep(frame.dt);
  }

  /** 치운다 */
  dispose() {
    for (const mesh of [this.dust[0], this.socks[0], this.spots[0], this.ball, this.arrow])
      mesh.geometry.dispose();
    this.arrow.material.dispose();
    for (const { sprite } of [...this.words, ...this.sparks]) sprite.material.dispose();
    for (const map of Object.values(this.wordMaps)) map.dispose();
    this.sparkMap.dispose();
    this.spotMaterial.dispose();
    this.toy.dispose();
    this.root.removeFromParent();
  }

  /* ─── 내부 ─────────────────────────── */

  private sprite(map: THREE.CanvasTexture | null): THREE.Sprite {
    const look = new THREE.SpriteMaterial({ map, transparent: true, depthTest: false }),
      sprite = new THREE.Sprite(look);
    sprite.visible = false;
    sprite.renderOrder = 5;
    this.root.add(sprite);
    return sprite;
  }

  private placeDust({ dust, coming, waveAge, time, dt, botX, botZ }: BitsFrame) {
    let used = 0;
    for (const cell of dust) {
      const mesh = this.dust[used];
      if (!mesh) continue;
      used += 1;
      // 묶음이 떨어질 때 하나씩 통 튀며 놓인다
      const since = (waveAge - used * 0.03) / 0.2,
        grown = THREE.MathUtils.clamp(since, 0, 1),
        swing = grown * Math.PI,
        size = grown * (1 + Math.sin(swing) * 0.4),
        beat = time * 3 + cell,
        hop = Math.sin(beat),
        height = DUST_LIFT + Math.abs(hop) * 0.08,
        x = cellX(cell),
        z = cellZ(cell);
      mesh.visible = grown > 0;
      mesh.position.set(x, height, z);
      mesh.rotation.y = sway(beat, 0.5) * 0.4;
      mesh.scale.setScalar(size);
    }
    for (let k = used; k < this.dust.length; k += 1) this.dust[k].visible = false;
    for (const item of this.sucked) {
      item.age += dt;
      const share = item.age / SUCK_SECONDS,
        done = Math.min(1, share);
      item.mesh.visible = share < 1;
      const x = item.x + (botX - item.x) * done,
        z = item.z + (botZ - item.z) * done,
        size = 1 - done * 0.8;
      item.mesh.position.set(x, DUST_LIFT, z);
      item.mesh.scale.setScalar(size);
    }
    this.placeSpots(coming, 0, 0.9);
  }

  // 그림자 점들: from 번째부터 cells 의 자리에 놓는다
  private placeSpots(cells: readonly number[], from: number, size: number) {
    cells.forEach((cell, k) => {
      const spot = this.spots[from + k];
      if (!spot) return;
      spot.visible = true;
      const x = cellX(cell),
        z = cellZ(cell);
      spot.position.set(x, 0.05, z);
      spot.scale.setScalar(size);
    });
    const end = from === 0 ? 10 : this.spots.length;
    for (let k = from + cells.length; k < end; k += 1) this.spots[k].visible = false;
  }

  private placeSocks({ socks, falling, time }: BitsFrame) {
    const dropping = [...falling];
    let used = 0;
    const put = (cell: number, lift: number) => {
      const mesh = this.socks[used];
      if (!mesh) return;
      used += 1;
      mesh.visible = true;
      const x = cellX(cell),
        z = cellZ(cell);
      mesh.position.set(x, lift, z);
      mesh.rotation.y = cell * 1.7;
    };
    for (const cell of socks) put(cell, 0);
    // 떨어지려는 양말은 그 자리 위에 떠서 까딱거린다 — 청소기가 멀어지면 놓인다
    const hover = 1 + sway(time, 7) * 0.12;
    for (const cell of dropping) put(cell, hover);
    for (let k = used; k < this.socks.length; k += 1) this.socks[k].visible = false;
    this.placeSpots(dropping, 10, 1.6);
  }

  private placeBall({ ball, ballAge, isBallOut, dt }: BitsFrame) {
    const fade = dt / BALL_OUT;
    const next = this.ballOut + fade,
      faded = Math.min(1, next);
    this.ballOut = isBallOut ? faded : 0;
    this.ball.visible = ball !== null && this.ballOut < 1;
    if (!ball) return;
    const { x, y } = ballSpot(ball),
      [dx, dz] = stride(ball.dir),
      since = ballAge / 0.25,
      grown = Math.min(1, since),
      swing = grown * Math.PI,
      size = grown * (1 + Math.sin(swing) * 0.4);
    this.roll += (ball.speed * dt) / 0.38;
    const bx = worldX(x),
      bz = worldZ(y),
      pitch = dz * this.roll,
      bank = -dx * this.roll;
    const left = 1 - this.ballOut,
      big = size * BALL_BIG * left,
      lift = 0.38 * BALL_BIG;
    this.ball.position.set(bx, lift, bz);
    this.ball.rotation.set(pitch, 0, bank);
    this.ball.scale.setScalar(big);
  }

  private placeArrow({ dt, time, hint, handSlide, botX, botZ }: BitsFrame) {
    const { aim, arrow, arrowTwin } = this;
    if (aim) aim.age += dt;
    const lasts = aim?.state === "taken" ? TAKEN_SECONDS : DROPPED_SECONDS;
    if (aim && aim.state !== "held" && aim.age >= lasts) this.aim = null;
    const shown = this.aim,
      dir = shown?.dir ?? hint;
    arrow.visible = dir !== null;
    arrowTwin.visible = false;
    if (dir === null) return;
    const [dx, dz] = stride(dir),
      gone = shown && shown.state !== "held" ? shown.age / lasts : 0,
      pulse = sway(time, 9) * 0.07,
      // 먹힌 화살표는 그쪽으로 날아가며, 버려진 화살표는 제자리에서 흐려진다. 귀띔은 깜빡인다
      resting = handSlide === null ? pulse : handSlide * 0.5 - 0.1,
      slide = shown?.state === "taken" ? gone * 0.7 : resting,
      isSplit = dz < 0,
      reach = (isSplit ? ARROW_SPLIT_BACK : ARROW_REACH) + slide,
      hinting = handSlide === null ? 0.8 + sway(time, 6) * 0.2 : 1,
      blink = shown ? 1 : hinting,
      x = botX + dx * reach,
      z = botZ + dz * reach,
      heading = Math.atan2(-dx, -dz),
      color = shown?.state === "dropped" ? C.ARROW_DROPPED : C.ARROW;
    arrow.position.set(x, ARROW_LIFT, z);
    arrow.rotation.set(FLAT, 0, heading);
    arrow.material.color.set(color);
    arrow.material.opacity = blink * (1 - gone);
    if (!isSplit) return;
    arrow.position.x = x - ARROW_SPLIT;
    arrowTwin.visible = true;
    arrowTwin.position.set(x, ARROW_LIFT, z);
    arrowTwin.position.x = x + ARROW_SPLIT;
    arrowTwin.rotation.copy(arrow.rotation);
  }

  private floatWords(dt: number) {
    for (const word of this.words) {
      word.age += dt;
      const share = word.age / WORD_SECONDS,
        rising = share * 5,
        pop = Math.min(1, rising),
        fading = (1 - share) * 3,
        size = 1.05 * pop,
        wide = size * 2;
      word.sprite.visible = share < 1;
      word.sprite.position.y += dt * 1.2;
      word.sprite.scale.set(wide, size, 1);
      word.sprite.material.opacity = Math.min(1, fading);
    }
  }

  // 다 치운 바닥: 반짝임이 충전대 쪽에서 소파 쪽으로 훑고 지나간다
  private sweep(dt: number) {
    for (const spark of this.sparks) {
      spark.age += dt;
      const share = spark.age / SPARK_SECONDS,
        swing = Math.min(1, share) * Math.PI,
        size = Math.sin(swing) * 1.1,
        wide = size * 2;
      spark.sprite.visible = share < 1;
      spark.sprite.scale.set(wide, size, 1);
    }
    if (this.shineAge === null) return;
    const before = this.shineAge / SHINE_SECONDS;
    this.shineAge += dt;
    const share = this.shineAge / SHINE_SECONDS,
      z = 7.5 - share * 15;
    const made = share * SPARK_MAX,
      madeBefore = before * SPARK_MAX,
      due = Math.floor(made) - Math.floor(madeBefore);
    for (let k = 0; k < due; k += 1) {
      const spark = this.sparks.reduce((oldest, each) => (each.age > oldest.age ? each : oldest));
      spark.age = 0;
      const x = (Math.random() - 0.5) * 8,
        depth = z + Math.random();
      spark.sprite.position.set(x, 0.5, depth);
    }
    if (share >= 1) this.shineAge = null;
  }
}

/* ─── 내부 ─────────────────────────── */

// 먼지 뭉치: 올록볼록한 보랏빛 덩이에 큰 눈 둘(칸의 2/3 쯤 — 멀리서도 눈이 보이게)
function buildDust(material: THREE.MeshStandardMaterial): Lump {
  const solid = new Solid();
  solid.ball(0.29, C.DUST);
  solid.ball(0.17, C.DUST, { at: [-0.2, 0.08, -0.05] });
  solid.ball(0.17, C.DUST, { at: [0.2, 0.07, -0.04] });
  solid.ball(0.16, C.DUST_DARK, { at: [0, 0.2, -0.11] });
  solid.ball(0.14, C.DUST_DARK, { at: [0.07, -0.08, 0.14] });
  solid.ball(0.1, C.TRIM, { at: [-0.12, 0.11, 0.21] });
  solid.ball(0.1, C.TRIM, { at: [0.12, 0.11, 0.21] });
  solid.ball(0.052, C.EYE, { at: [-0.12, 0.12, 0.285] });
  solid.ball(0.052, C.EYE, { at: [0.12, 0.12, 0.285] });
  return solid.mesh(material);
}

// 벗어 던진 양말 한 짝: 목과 발이 ㄴ 자로 누워 있다
function buildSock(material: THREE.MeshStandardMaterial): Lump {
  const solid = new Solid();
  solid.box([0.3, 0.22, 0.62], C.SOCK, { at: [-0.12, 0.12, -0.05] }, 0.1);
  solid.box([0.5, 0.22, 0.3], C.SOCK, { at: [0.08, 0.12, 0.26] }, 0.1);
  solid.box([0.32, 0.24, 0.12], C.SOCK_BAND, { at: [-0.12, 0.12, -0.2] }, 0.05);
  solid.box([0.32, 0.24, 0.1], C.SOCK_BAND, { at: [-0.12, 0.12, -0.36] }, 0.05);
  solid.ball(0.13, C.SOCK_BAND, { at: [0.3, 0.12, 0.26], size: [1, 0.85, 1] });
  return solid.mesh(material);
}

// 바닥에 누운 화살표(−y 가 가리키는 쪽 — 눕히면 −z)
function buildArrow(): THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.34);
  shape.lineTo(0.36, -0.1);
  shape.lineTo(0.2, -0.24);
  shape.lineTo(0, 0);
  shape.lineTo(-0.2, -0.24);
  shape.lineTo(-0.36, -0.1);
  shape.closePath();
  const geometry = new THREE.ShapeGeometry(shape),
    look = new THREE.MeshBasicMaterial({
      color: C.ARROW,
      transparent: true,
      depthTest: false,
      side: THREE.DoubleSide,
    }),
    arrow = new THREE.Mesh(geometry, look);
  arrow.renderOrder = 4;
  arrow.visible = false;
  return arrow;
}
