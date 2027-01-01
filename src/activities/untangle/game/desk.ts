import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

import { swing } from "@/lib/game-kit/maths";

import { GLOW, LAMP, MAT, SKY, STITCH, WALL, WOOD } from "./palette";
import { HALF_H, HALF_W } from "./rules";

// 밤의 책상: 나무 상판, 구슬이 놓이는 남색 깔개, 스탠드, 머그잔, 뒤의 벽과 달이 뜬 창. 모두 코드로 짓는다

/** 상판의 크기(m)와 깔개가 판보다 넓은 만큼 */
const TOP_WIDE = 3.4,
  TOP_DEEP = 2.8,
  TOP_THICK = 0.09,
  MAT_PAD = 0.1;
/** 깔개의 크기 */
const MAT_WIDE = (HALF_W + MAT_PAD) * 2,
  MAT_DEEP = (HALF_H + MAT_PAD) * 2;
/** 상판이 뒤로 물러나 있는 만큼 — 앞쪽 끝이 화면 아래에 걸리지 않게 앞으로 넉넉하다 */
const TOP_Z = 0.5,
  TOP_Y = -TOP_THICK / 2;
/** 한 바퀴(라디안) */
const FULL_TURN = Math.PI * 2;
/** 스탠드가 선 자리 */
const LAMP_FOOT = new THREE.Vector3(-0.56, 0, -0.8);

/** 책상과 방 */
export class Desk {
  readonly root = new THREE.Group();
  private readonly gone: { dispose(): void }[] = [];

  constructor() {
    this.addTop();
    this.addMat();
    this.addLamp();
    this.addMug();
    this.addWall();
  }

  dispose() {
    for (const item of this.gone) item.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  // 모양 하나를 무리에 넣는다(치울 것으로 적어 둔다)
  private put<T extends THREE.Material>(
    group: THREE.Object3D,
    shape: THREE.BufferGeometry,
    material: T,
  ): THREE.Mesh<THREE.BufferGeometry, T> {
    const mesh = new THREE.Mesh(shape, material);
    this.gone.push(shape);
    group.add(mesh);
    return mesh;
  }

  private addTop() {
    const map = woodGrain();
    const shape = new RoundedBoxGeometry(TOP_WIDE, TOP_THICK, TOP_DEEP, 3, 0.03),
      wood = new THREE.MeshStandardMaterial({ map, roughness: 0.62, envMapIntensity: 0.25 });
    this.gone.push(map, wood);
    const top = this.put(this.root, shape, wood);
    top.position.set(0, TOP_Y, TOP_Z);
    top.receiveShadow = true;
  }

  // 깔개: 가장자리를 따라 박음질한 남색 천. 구슬이 갈 수 있는 곳이 곧 깔개다
  private addMat() {
    const ratio = MAT_WIDE / MAT_DEEP,
      map = stitched(ratio);
    const shape = new RoundedBoxGeometry(MAT_WIDE, 0.008, MAT_DEEP, 2, 0.004),
      felt = new THREE.MeshStandardMaterial({
        map,
        roughness: 0.95,
        envMapIntensity: 0.05,
        // 따뜻한 불빛을 받아도 남색이 바래지 않게 제 빛을 조금 낸다
        emissive: MAT,
        emissiveMap: map,
        emissiveIntensity: 0.45,
        color: "#8f9be0",
      });
    this.gone.push(map, felt);
    const mat = this.put(this.root, shape, felt);
    mat.position.y = -0.0035;
    mat.receiveShadow = true;
  }

  // 스탠드: 둥근 받침, 꺾인 팔, 깔개 쪽으로 숙인 갓. 갓 안은 불빛으로 환하다
  private addLamp() {
    const paint = new THREE.MeshStandardMaterial({ color: LAMP, roughness: 0.35 }),
      inside = new THREE.MeshStandardMaterial({ color: LAMP, side: THREE.DoubleSide }),
      bulb = new THREE.MeshBasicMaterial({ color: GLOW });
    this.gone.push(paint, inside, bulb);
    const lamp = new THREE.Group();
    lamp.position.copy(LAMP_FOOT);
    lamp.scale.setScalar(0.72);
    const disc = new THREE.CylinderGeometry(0.15, 0.17, 0.035, 28),
      longRod = new THREE.CylinderGeometry(0.016, 0.016, 0.62, 10),
      shortRod = new THREE.CylinderGeometry(0.016, 0.016, 0.5, 10),
      joint = new THREE.SphereGeometry(0.03, 14, 10),
      cone = new THREE.ConeGeometry(0.16, 0.2, 28, 1, true),
      globe = new THREE.SphereGeometry(0.07, 16, 12);
    const foot = this.put(lamp, disc, paint),
      lower = this.put(lamp, longRod, paint),
      upper = this.put(lamp, shortRod, paint),
      knee = this.put(lamp, joint, paint),
      shade = this.put(lamp, cone, inside),
      light = this.put(lamp, globe, bulb);
    foot.position.y = 0.018;
    lower.position.set(-0.07, 0.32, -0.02);
    lower.rotation.z = 0.24;
    upper.position.set(0.04, 0.74, 0);
    upper.rotation.z = -0.95;
    knee.position.set(-0.15, 0.62, -0.03);
    shade.position.set(0.28, 0.86, 0.03);
    shade.rotation.z = 0.5;
    light.position.set(0.3, 0.82, 0.03);
    for (const mesh of [foot, lower, upper, knee, shade]) mesh.castShadow = true;
    this.root.add(lamp);
  }

  private addMug() {
    const glaze = new THREE.MeshStandardMaterial({ color: "#f3ead8", roughness: 0.3 }),
      coffee = new THREE.MeshStandardMaterial({ color: "#3a2416", roughness: 0.2 });
    this.gone.push(glaze, coffee);
    const mug = new THREE.Group();
    mug.position.set(0.86, 0, -0.5);
    const body = new THREE.CylinderGeometry(0.075, 0.066, 0.15, 24),
      surface = new THREE.CylinderGeometry(0.066, 0.066, 0.01, 24),
      handle = new THREE.TorusGeometry(0.042, 0.012, 8, 18);
    const cup = this.put(mug, body, glaze),
      drink = this.put(mug, surface, coffee),
      ear = this.put(mug, handle, glaze);
    cup.position.y = 0.075;
    drink.position.y = 0.147;
    ear.position.set(0.08, 0.078, 0);
    for (const mesh of [cup, ear]) mesh.castShadow = true;
    this.root.add(mug);
  }

  // 벽과 창: 달과 건넛집 불빛. 빛을 받지 않는 그림이다. 창은 사람의 왼쪽 어깨 위로 보인다
  private addWall() {
    const map = nightWindow(),
      paint = new THREE.MeshBasicMaterial({ color: WALL }),
      picture = new THREE.MeshBasicMaterial({ map });
    this.gone.push(map, paint, picture);
    const sheet = new THREE.PlaneGeometry(12, 6),
      frame = new THREE.PlaneGeometry(0.52, 0.65);
    const wall = this.put(this.root, sheet, paint),
      pane = this.put(this.root, frame, picture);
    wall.position.set(0, 0.9, -2.6);
    pane.position.set(-0.8, 0.16, -2.58);
  }
}

/* ─── 내부 ─────────────────────────── */

function canvasOf(width: number, height: number) {
  const pad = document.createElement("canvas");
  pad.width = width;
  pad.height = height;
  return { pad, pen: pad.getContext("2d") };
}

function textureOf(pad: HTMLCanvasElement): THREE.CanvasTexture {
  const map = new THREE.CanvasTexture(pad);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

// 스탠드 불빛이 닿는 둥근 자리 밖을 어둡게 덮는다(가운데는 그림의 (atX, atY) 비율 자리)
function shade(
  pen: CanvasRenderingContext2D,
  width: number,
  height: number,
  atX: number,
  atY: number,
  dark: string,
) {
  const far = Math.max(width, height),
    x = width * atX,
    y = height * atY,
    lit = far * 0.18,
    unlit = far * 0.62,
    pool = pen.createRadialGradient(x, y, lit, x, y, unlit);
  pool.addColorStop(0, "rgba(0,0,0,0)");
  pool.addColorStop(1, dark);
  pen.fillStyle = pool;
  pen.fillRect(0, 0, width, height);
}

// 나뭇결: 결을 따라 길고 옅은 줄
function woodGrain(): THREE.CanvasTexture {
  const { pad, pen } = canvasOf(512, 512);
  if (pen) {
    pen.fillStyle = WOOD;
    pen.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 70; i += 1) {
      const wobble = swing(i, 12.9) * 9,
        y = (i * 7.3 + wobble) % 512,
        thick = 1 + (i % 4);
      pen.fillStyle = i % 3 === 0 ? "rgba(60,28,10,.16)" : "rgba(255,214,160,.10)";
      pen.fillRect(0, y, 512, thick);
    }
    shade(pen, 512, 512, 0.5, 0.32, "rgba(8,10,34,.78)");
  }
  return textureOf(pad);
}

// 깔개의 천과 박음질(가로세로 비율 ratio)
function stitched(ratio: number): THREE.CanvasTexture {
  const height = 768,
    scaled = height * ratio,
    width = Math.round(scaled);
  const { pad, pen } = canvasOf(width, height);
  if (pen) {
    pen.fillStyle = MAT;
    pen.fillRect(0, 0, width, height);
    shade(pen, width, height, 0.5, 0.5, "rgba(8,10,40,.55)");
    pen.strokeStyle = STITCH;
    pen.lineWidth = 3;
    pen.setLineDash([12, 9]);
    pen.beginPath();
    const wide = width - 32,
      tall = height - 32;
    pen.roundRect(16, 16, wide, tall, 22);
    pen.stroke();
  }
  return textureOf(pad);
}

// 밤의 창: 달과 건넛집 불빛
function nightWindow(): THREE.CanvasTexture {
  const { pad, pen } = canvasOf(256, 320);
  if (pen) {
    pen.fillStyle = SKY;
    pen.fillRect(0, 0, 256, 320);
    pen.fillStyle = "#fff4c9";
    pen.beginPath();
    pen.arc(186, 70, 30, 0, FULL_TURN);
    pen.fill();
    for (const [x, high] of [
      [0, 110],
      [66, 180],
      [132, 86],
      [198, 140],
    ]) {
      const roof = 320 - high;
      pen.fillStyle = "#161d4c";
      pen.fillRect(x, roof, 58, high);
      // 불 켜진 창: 층마다 좌우로 엇갈리고, 군데군데 꺼져 있다
      pen.fillStyle = "#ffd98a";
      for (let row = 16; row < high - 20; row += 34) {
        const level = row / 34,
          floor = Math.round(level),
          left = x + 12 + (floor % 2) * 22,
          top = roof + row;
        if ((x + row) % 3 !== 0) pen.fillRect(left, top, 12, 14);
      }
    }
    // 창살과 창틀
    pen.fillStyle = WALL;
    pen.fillRect(122, 0, 12, 320);
    pen.fillRect(0, 154, 256, 12);
    pen.lineWidth = 14;
    pen.strokeStyle = "#2c3a80";
    pen.strokeRect(0, 0, 256, 320);
  }
  return textureOf(pad);
}
