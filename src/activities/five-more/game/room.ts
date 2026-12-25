import * as THREE from "three";

import { LAMP_AT, WALL_WIDTH, furniture, softThings } from "./furniture";
import { BEDDING, ROOM } from "./palette";
import { pillowGeometry } from "./pillow";
import type { PlushUniforms } from "./plush";
import { plushMaterial } from "./plush";
import type { Solid } from "./solid";
import { lathe } from "./solid";
import { BED, WALL_Z, WINDOW } from "./spots";
import { glowTexture, paintTexture } from "./texture";

// 침실: 벽·바닥·깔개와 가구. 가구는 색을 구워 한 덩이로 그린다. 늘 켜 둔 스탠드와, 끈 알람만큼 가는 디지털시계가 여기 있다

/** 벽의 높이(m) — 해가 벽을 넘어 들지 못하게 넉넉히 */
const WALL_HEIGHT = 9;
/** 베개가 놓인 높이(m) */
const PILLOW_Y = BED.top + 0.1;
/** 바닥 널 무늬가 되풀이되는 수: 무늬 한 장이 1.5m */
const PLANKS = [WALL_WIDTH / 1.5, 8] as const;

/** 침실 */
export class Room {
  readonly root = new THREE.Group();
  private readonly shade: THREE.MeshStandardMaterial;
  private readonly halo: THREE.Sprite;
  private readonly pillow: THREE.Mesh;
  private readonly led: THREE.CanvasTexture;
  private face = "";

  constructor(plush: PlushUniforms) {
    this.addWalls();
    const toy = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 });
    const hard = furniture();
    this.addSolid(hard, toy);
    const soft = plushMaterial(plush, { vertexColors: true });
    const bedding = softThings();
    this.addSolid(bedding, soft);
    this.pillow = this.addPillow(plush);
    this.shade = new THREE.MeshStandardMaterial({
      color: "#ffd9a0",
      emissive: "#ff9a3c",
      roughness: 0.8,
      side: THREE.DoubleSide,
    });
    const shade = new THREE.Mesh(
      lathe([
        [0.23, -0.15],
        [0.21, -0.1],
        [0.14, 0.14],
        [0.13, 0.16],
      ]),
      this.shade,
    );
    shade.position.copy(LAMP_AT);
    this.root.add(shade);
    const glow = new THREE.SpriteMaterial({
      map: glowTexture(),
      color: "#ff9d4a",
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.halo = new THREE.Sprite(glow);
    this.halo.position.copy(LAMP_AT);
    this.halo.scale.setScalar(2.6);
    this.root.add(this.halo);
    this.led = paintTexture(320, 128, () => {});
    this.addClock();
  }

  /** 스탠드의 밝기(0..1) */
  setLamp(power: number) {
    this.shade.emissiveIntensity = 0.06 + 1.1 * power;
    this.halo.material.opacity = 0.55 * power;
  }

  /** 디지털시계의 시각 */
  setClock(face: string) {
    if (face === this.face) return;
    this.face = face;
    const pad = this.led.image as HTMLCanvasElement,
      pen = pad.getContext("2d");
    if (!pen) return;
    pen.fillStyle = "#1d1433";
    pen.fillRect(0, 0, 320, 128);
    drawDigits(pen, face);
    this.led.needsUpdate = true;
  }

  /** 베개가 머리 무게에 눌린다(0..1) */
  pressPillow(weight: number) {
    const wide = 1 + 0.04 * weight,
      tall = 1 - 0.24 * weight;
    this.pillow.scale.set(wide, tall, 1);
  }

  /* ─── 내부 ─────────────────────────── */

  private addSolid(solid: Solid, material: THREE.Material) {
    const geometry = solid.build(),
      mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.root.add(mesh);
  }

  private addWalls() {
    const half = WALL_WIDTH / 2;
    const outline = new THREE.Shape();
    outline.moveTo(-half, 0).lineTo(half, 0).lineTo(half, WALL_HEIGHT).lineTo(-half, WALL_HEIGHT);
    const left = WINDOW.x - WINDOW.width / 2,
      right = WINDOW.x + WINDOW.width / 2,
      low = WINDOW.y - WINDOW.height / 2,
      high = WINDOW.y + WINDOW.height / 2;
    const hole = new THREE.Path();
    hole.moveTo(left, low).lineTo(left, high).lineTo(right, high).lineTo(right, low);
    outline.holes.push(hole);
    const paper = paintTexture(128, 128, (pen) => {
      pen.fillStyle = ROOM.wall;
      pen.fillRect(0, 0, 128, 128);
      pen.fillStyle = ROOM.wallStripe;
      pen.fillRect(0, 0, 64, 128);
    });
    paper.wrapS = THREE.RepeatWrapping;
    paper.wrapT = THREE.RepeatWrapping;
    paper.repeat.set(2.2, 2.2);
    const wall = new THREE.Mesh(
      new THREE.ExtrudeGeometry(outline, { depth: 0.14, bevelEnabled: false }),
      new THREE.MeshStandardMaterial({ map: paper, roughness: 0.95 }),
    );
    wall.position.z = WALL_Z - 0.14;
    wall.castShadow = true;
    wall.receiveShadow = true;
    const planks = plankTexture();
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(WALL_WIDTH, 12),
      new THREE.MeshStandardMaterial({ map: planks, roughness: 0.6 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.z = WALL_Z + 6;
    floor.receiveShadow = true;
    this.root.add(wall, floor);
  }

  private addPillow(plush: PlushUniforms): THREE.Mesh {
    const geometry = pillowGeometry(1.5, 0.62, 0.3);
    const material = plushMaterial(plush, { color: BEDDING.pillow });
    const pillow = new THREE.Mesh(geometry, material);
    pillow.position.set(0, PILLOW_Y, -1.16);
    pillow.rotation.x = 0.16;
    pillow.castShadow = true;
    pillow.receiveShadow = true;
    this.root.add(pillow);
    return pillow;
  }

  private addClock() {
    const geometry = new THREE.PlaneGeometry(0.6, 0.24);
    const material = new THREE.MeshBasicMaterial({ map: this.led });
    const face = new THREE.Mesh(geometry, material);
    face.position.set(0, 1.545, -1.7);
    face.rotation.x = -0.2;
    this.root.add(face);
  }
}

/* ─── 내부 ─────────────────────────── */

function plankTexture(): THREE.CanvasTexture {
  const map = paintTexture(512, 512, (pen) => {
    pen.fillStyle = ROOM.floor;
    pen.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 4; i += 1) {
      const x = i * 128;
      pen.fillStyle = i % 2 === 0 ? "rgba(255,220,190,.10)" : "rgba(60,20,30,.08)";
      pen.fillRect(x, 0, 128, 512);
      pen.fillStyle = ROOM.floorSeam;
      pen.fillRect(x, 0, 5, 512);
      const seam = (i * 197) % 512;
      pen.fillRect(x, seam, 128, 5);
    }
  });
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(...PLANKS);
  return map;
}

/** 일곱 막대: 위·오른위·오른아래·아래·왼아래·왼위·가운데 */
const SEGMENTS = ["abcdef", "bc", "abged", "abgcd", "fgbc", "afgcd", "afgedc", "abc", "abcdefg"];
SEGMENTS.push("abcdfg");

function drawDigits(pen: CanvasRenderingContext2D, face: string) {
  const width = 50,
    height = 84,
    thick = 12,
    top = 22;
  const total = [...face].reduce((sum, mark) => sum + (mark === ":" ? 26 : width + 16), -16);
  let x = (320 - total) / 2;
  pen.lineCap = "round";
  pen.lineWidth = thick;
  pen.strokeStyle = "#ffd88a";
  pen.fillStyle = "#ffd88a";
  pen.shadowColor = "#ff9d4a";
  pen.shadowBlur = 14;
  for (const mark of face) {
    if (mark === ":") {
      for (const y of [44, 74]) pen.fillRect(x, y, thick, thick);
      x += 26;
      continue;
    }
    const right = x + width,
      middle = top + height / 2,
      bottom = top + height,
      gap = 8;
    const bars: Record<string, readonly [number, number, number, number]> = {
      a: [x + gap, top, right - gap, top],
      b: [right, top + gap, right, middle - gap],
      c: [right, middle + gap, right, bottom - gap],
      d: [x + gap, bottom, right - gap, bottom],
      e: [x, middle + gap, x, bottom - gap],
      f: [x, top + gap, x, middle - gap],
      g: [x + gap, middle, right - gap, middle],
    };
    pen.beginPath();
    for (const bar of SEGMENTS[Number(mark)]) {
      const [x1, y1, x2, y2] = bars[bar];
      pen.moveTo(x1, y1);
      pen.lineTo(x2, y2);
    }
    pen.stroke();
    x += width + 16;
  }
  pen.shadowBlur = 0;
}
