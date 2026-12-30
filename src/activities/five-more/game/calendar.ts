import * as THREE from "three";

import { REDUCED_MOTION } from "@/lib/game-kit/theme";
import { say } from "@/lib/game-words";

import { swing } from "./curve";
import { paintTexture } from "./texture";
import { WALL_Z } from "./spots";

// 화면에 나가는 말
const SAT_TEXT = say({ ko: "토", en: "SAT", ja: "土" }),
  SUN_TEXT = say({ ko: "일", en: "SUN", ja: "日" });

// 벽의 일력. 놀이 내내 어제 장(토)이 그대로 걸려 있다 — 아무도 안 뜯었다. 다 끄고 나면 그 장이 떨어지고 오늘이 나온다: 일

const WIDTH = 0.62,
  HEIGHT = 0.8;
const HANG_Z = WALL_Z + 0.05;
/** 일력의 가운데 */
export const CALENDAR_AT = new THREE.Vector3(0.98, 2.62, HANG_Z);
/** 장이 뜯겨 바닥으로 가는 시간(초) */
const FALL_SECONDS = 1.5;

/** 일력 */
export class Calendar {
  readonly root = new THREE.Group();
  private readonly sheet: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial>;
  private readonly rest: Float32Array;
  /** 뜯긴 뒤 지난 시간(초). 붙어 있으면 null */
  private torn: number | null = null;

  constructor() {
    this.root.position.copy(CALENDAR_AT);
    this.root.rotation.z = 0.02;
    const today = createPage(SUN_TEXT, "27", "#e8432f");
    today.receiveShadow = true;
    this.sheet = createPage(SAT_TEXT, "26", "#3a3357");
    this.sheet.position.z = 0.02;
    this.rest = Float32Array.from(this.sheet.geometry.attributes.position.array);
    const boardWidth = WIDTH + 0.05,
      boardY = HEIGHT / 2 + 0.02;
    const wood = new THREE.BoxGeometry(boardWidth, 0.1, 0.06),
      red = new THREE.MeshStandardMaterial({ color: "#e8432f", roughness: 0.5 });
    const board = new THREE.Mesh(wood, red);
    board.position.set(0, boardY, 0.02);
    board.castShadow = true;
    this.root.add(today, this.sheet, board);
    this.reset();
  }

  /** 어제 장을 다시 건다 */
  reset() {
    this.torn = null;
    this.sheet.visible = true;
    this.sheet.position.set(0, 0, 0.02);
    this.sheet.rotation.set(0, 0, 0);
  }

  /** 어제 장이 떨어진다 */
  tear() {
    if (this.torn === null) this.torn = 0;
    if (REDUCED_MOTION) this.sheet.visible = false;
  }

  update(dt: number, time: number) {
    const { sheet } = this;
    if (!sheet.visible) return;
    if (this.torn !== null) this.torn += dt;
    const fallen = this.torn ?? 0;
    // 붙어 있을 때도 아래 귀퉁이가 말려 팔랑인다 — 밑에 한 장 더 있다는 것이 보인다
    const curl = 0.13 + swing(time, 1.3, 0.03) + fallen * 0.3;
    const { position } = sheet.geometry.attributes;
    for (let i = 0; i < position.count; i += 1) {
      const x = this.rest[i * 3],
        y = this.rest[i * 3 + 1];
      const low = x * 0.5 - y,
        corner = Math.max(0, low),
        z = corner * corner * curl * 4;
      position.setZ(i, z);
    }
    position.needsUpdate = true;
    sheet.geometry.computeVertexNormals();
    if (this.torn === null) return;
    const share = this.torn / FALL_SECONDS;
    const x = swing(this.torn, 5, 0.22) * share,
      y = -share * share * 1.9 - share * 0.15,
      z = 0.04 + share * 0.75;
    sheet.position.set(x, y, z);
    const pitch = -share * 1.1,
      yaw = swing(this.torn, 4, 0.5),
      roll = swing(this.torn, 5, 0.45);
    sheet.rotation.set(pitch, yaw, roll);
    if (share >= 1) sheet.visible = false;
  }
}

/* ─── 내부 ─────────────────────────── */

function createPage(day: string, date: string, ink: string) {
  const map = paintTexture(384, 496, (pen) => {
    pen.fillStyle = "#fffaf0";
    pen.fillRect(0, 0, 384, 496);
    pen.fillStyle = ink;
    pen.textAlign = "center";
    pen.textBaseline = "alphabetic";
    pen.font = "800 270px sans-serif";
    // 글자가 길면(SAT) 종이 폭에 맞춰 줄인다
    const full = pen.measureText(day).width,
      fitting = (270 * 330) / full,
      size = Math.min(270, fitting);
    pen.font = `800 ${size}px sans-serif`;
    pen.fillText(day, 192, 340);
    pen.font = "700 62px sans-serif";
    pen.fillText(date, 192, 444);
  });
  const geometry = new THREE.PlaneGeometry(WIDTH, HEIGHT, 8, 10);
  const material = new THREE.MeshStandardMaterial({
    map,
    roughness: 0.9,
    side: THREE.DoubleSide,
  });
  const page = new THREE.Mesh(geometry, material);
  page.castShadow = true;
  return page;
}
