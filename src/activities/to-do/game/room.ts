import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

import { cellX, cellY } from "./board";
import {
  DADO,
  DADO_GROOVE,
  FLOOR,
  RUG,
  RUG_LINE,
  TRIM,
  TRIM_SHADE,
  WALL,
  WALL_EDGE,
  WALL_GHOST,
  WALL_OUTSIDE,
} from "./palette";
import { CEILING, COLS, HALF_WIDTH, ROWS } from "./rules";

// 방: 포스트잇이 붙는 군청색 벽, 공이 튀는 흰 틀(양옆 기둥과 천장), 아래 판자와 바닥의 깔개

/** 틀의 굵기와 앞으로 나온 깊이(m) */
const TRIM_WIDTH = 0.2,
  TRIM_DEPTH = 0.62;
/** 아래 판자의 높이 */
const DADO_HEIGHT = 1.18;
const TURN = Math.PI * 2;
/** 방의 폭과 높이 — 넓은 화면의 양옆까지 */
const ROOM_WIDTH = 30,
  ROOM_HEIGHT = 12;

/** 방 */
export class Room {
  readonly root = new THREE.Group();
  private readonly owned: { dispose(): void }[] = [];
  private readonly beam: THREE.Mesh;
  private readonly posts: THREE.Mesh[] = [];
  /** 틀이 공에 맞아 떨리는 정도: 왼쪽·오른쪽·천장 */
  private readonly shake = [0, 0, 0];
  private time = 0;

  constructor() {
    const wallArt = paintWall(),
      dadoArt = paintDado(),
      wide = HALF_WIDTH * 2,
      wallMiddle = CEILING / 2,
      roomMiddle = ROOM_HEIGHT / 2,
      dadoMiddle = DADO_HEIGHT / 2,
      railAt = DADO_HEIGHT + 0.045,
      planks = ROOM_WIDTH / 0.46;
    this.owned.push(wallArt, dadoArt);
    const wall = this.box(wide, CEILING, 0.1, { map: wallArt });
    wall.position.set(0, wallMiddle, -0.05);
    const around = this.box(ROOM_WIDTH, ROOM_HEIGHT, 0.1, { color: WALL_OUTSIDE });
    around.position.set(0, roomMiddle, -0.07);
    dadoArt.wrapS = THREE.RepeatWrapping;
    dadoArt.repeat.set(planks, 1);
    const dado = this.box(ROOM_WIDTH, DADO_HEIGHT, 0.08, { map: dadoArt });
    dado.position.set(0, dadoMiddle, 0);
    const rail = this.box(ROOM_WIDTH, 0.09, 0.14, { color: TRIM });
    rail.position.set(0, railAt, 0.02);
    const skirting = this.box(ROOM_WIDTH, 0.16, 0.12, { color: TRIM_SHADE });
    skirting.position.set(0, 0.08, 0.03);
    const floor = this.box(ROOM_WIDTH, 0.2, 9, { color: FLOOR });
    floor.position.set(0, -0.1, 3.4);
    const rug = this.buildRug();
    this.root.add(wall, around, dado, rail, skirting, floor, rug);

    const tall = CEILING + TRIM_WIDTH,
      postX = HALF_WIDTH + TRIM_WIDTH / 2,
      postY = tall / 2,
      trimZ = TRIM_DEPTH / 2 - 0.05;
    for (const side of [-1, 1]) {
      const post = this.box(TRIM_WIDTH, tall, TRIM_DEPTH, { color: TRIM }, 0.05),
        at = postX * side;
      post.position.set(at, postY, trimZ);
      this.posts.push(post);
      this.root.add(post);
    }
    const span = HALF_WIDTH * 2 + TRIM_WIDTH * 2 + 0.16;
    const beamDeep = TRIM_DEPTH + 0.08,
      beamY = CEILING + TRIM_WIDTH / 2;
    this.beam = this.box(span, TRIM_WIDTH, beamDeep, { color: TRIM }, 0.05);
    this.beam.position.set(0, beamY, trimZ);
    this.root.add(this.beam);
  }

  /** 공이 틀에 맞았다: 그쪽이 떨린다(side: -1 왼쪽, 1 오른쪽, 0 천장) */
  knock(side: number) {
    const which = side === 0 ? 2 : side < 0 ? 0 : 1;
    this.shake[which] = 1;
  }

  /** 한 프레임 */
  update(dt: number) {
    this.time += dt;
    const decay = -9 * dt,
      buzz = this.time * 70,
      fade = Math.exp(decay),
      wave = Math.sin(buzz);
    for (let i = 0; i < 3; i += 1) this.shake[i] *= fade;
    this.posts.forEach((post, i) => {
      const home = (HALF_WIDTH + TRIM_WIDTH / 2) * (i === 0 ? -1 : 1);
      post.position.x = home + wave * this.shake[i] * 0.035;
    });
    this.beam.position.y = CEILING + TRIM_WIDTH / 2 + wave * this.shake[2] * 0.035;
  }

  /** 치운다 */
  dispose() {
    for (const thing of this.owned) thing.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  private box(
    width: number,
    height: number,
    depth: number,
    look: { color?: string; map?: THREE.Texture },
    round = 0,
  ): THREE.Mesh {
    const shape =
      round > 0
        ? new RoundedBoxGeometry(width, height, depth, 3, round)
        : new THREE.BoxGeometry(width, height, depth);
    const material = new THREE.MeshStandardMaterial({ ...look, roughness: 0.9 });
    this.owned.push(shape, material);
    const mesh = new THREE.Mesh(shape, material);
    mesh.receiveShadow = true;
    mesh.castShadow = round > 0;
    return mesh;
  }

  // 깔개: 서 있는 자리를 알려 주는 따뜻한 타원
  private buildRug(): THREE.Mesh {
    const art = paintRug(),
      shape = new THREE.CircleGeometry(1, 48),
      material = new THREE.MeshStandardMaterial({ map: art, roughness: 1 }),
      wide = HALF_WIDTH * 0.96;
    this.owned.push(art, shape, material);
    const rug = new THREE.Mesh(shape, material);
    rug.rotation.x = -Math.PI / 2;
    rug.scale.set(wide, 1.25, 1);
    rug.position.set(0, 0.012, 1.25);
    rug.receiveShadow = true;
    return rug;
  }
}

/* ─── 내부 ─────────────────────────── */

function canvasOf(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const pen = canvas.getContext("2d");
  if (!pen) throw new Error("2d 캔버스를 쓸 수 없다");
  return [canvas, pen];
}

function textureOf(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

// 벽: 포스트잇 쪽이 밝고 아래와 가장자리가 깊다. 칸마다 오래 붙어 있던 자리가 덜 바랜 네모로 남아 있다
function paintWall(): THREE.CanvasTexture {
  const width = 512,
    height = 1024,
    [canvas, pen] = canvasOf(width, height),
    perMeter = width / (HALF_WIDTH * 2);
  pen.fillStyle = WALL_EDGE;
  pen.fillRect(0, 0, width, height);
  const glow = pen.createRadialGradient(256, 300, 40, 256, 330, 620);
  glow.addColorStop(0, WALL);
  glow.addColorStop(0.55, WALL);
  glow.addColorStop(1, WALL_EDGE);
  pen.fillStyle = glow;
  pen.fillRect(0, 0, width, height);
  pen.fillStyle = WALL_GHOST;
  pen.globalAlpha = 0.32;
  for (let row = 0; row < ROWS; row += 1)
    for (let col = 0; col < COLS; col += 1) {
      const x = (cellX(col) + HALF_WIDTH) * perMeter,
        y = height - cellY(row) * (height / CEILING),
        half = 0.19 * perMeter;
      pen.beginPath();
      const left = x - half,
        top = y - half,
        size = half * 2;
      pen.roundRect(left, top, size, size, 5);
      pen.fill();
    }
  pen.globalAlpha = 1;
  return textureOf(canvas);
}

// 아래 판자: 세로 홈이 난 널
function paintDado(): THREE.CanvasTexture {
  const [canvas, pen] = canvasOf(64, 64);
  pen.fillStyle = DADO;
  pen.fillRect(0, 0, 64, 64);
  pen.fillStyle = DADO_GROOVE;
  pen.fillRect(0, 0, 5, 64);
  return textureOf(canvas);
}

function paintRug(): THREE.CanvasTexture {
  const [canvas, pen] = canvasOf(256, 256);
  pen.fillStyle = RUG;
  pen.fillRect(0, 0, 256, 256);
  pen.strokeStyle = RUG_LINE;
  pen.lineWidth = 7;
  for (const r of [112, 92]) {
    pen.beginPath();
    pen.arc(128, 128, r, 0, TURN);
    pen.stroke();
  }
  return textureOf(canvas);
}
