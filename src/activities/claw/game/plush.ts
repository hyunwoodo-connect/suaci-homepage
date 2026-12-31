import * as THREE from "three";

import { drawTexture, Solid } from "@/lib/game-kit/solid";
import { INK, LIME } from "@/lib/game-kit/theme";

import type { Hug } from "./hug";
import { hugOf } from "./hug";
import type { Kind, Toy } from "./rules";
import { WORTH } from "./rules";

// 인형들: 곰·토끼·병아리·개구리·돼지·판다, 큰 곰, 반짝이는 별, 뾰족한 선인장. +z 를 보고 가운데가 원점이다

const DARK = "#3a2f3d",
  BLUSH = "#ff9db0";
/** 그려 둔 모양을 키우는 배수 — 반너비는 규칙의 HALF 를 넘지 않는다 */
const GROWN: Record<Kind, number> = { small: 1.4, big: 1.2, gold: 1.05, cactus: 1.08, king: 1.62 };

/** 인형의 모양 모두. 만든 모양은 메시들이 나눠 쓴다 */
export class PlushShop {
  /** 아래에 깔린 인형의 뒤통수: 흰 털이라 색을 입혀 쓴다 */
  readonly plain: THREE.BufferGeometry;
  private readonly small: THREE.BufferGeometry[];
  private readonly big: THREE.BufferGeometry;
  private readonly gold: THREE.BufferGeometry;
  private readonly cactus: THREE.BufferGeometry;
  private readonly king: THREE.BufferGeometry;
  private readonly shiny: THREE.MeshStandardMaterial;
  private readonly tags = new Map<number, THREE.SpriteMaterial>();
  private readonly hugs = new Map<string, Hug>();

  constructor(private readonly toy: THREE.Material) {
    const shape = (solid: Solid, kind: Kind) => {
      const { geometry } = solid.mesh(toy),
        grown = GROWN[kind];
      return geometry.scale(grown, grown, grown);
    };
    const small = [
      roundEars("#c98f5e", "#f7dfc2"),
      bunny(),
      chick(),
      frog(),
      roundEars("#ffb0c4", "#ffd9e2"),
      roundEars("#ffffff", "#ffffff", DARK),
    ];
    this.small = small.map((each) => shape(each, "small"));
    const backSolid = backs();
    this.plain = shape(backSolid, "small");
    const bearSolid = bigBear("#ff8f6b", "#ffe3cf");
    this.big = shape(bearSolid, "big");
    const kingSolid = crowned();
    this.king = shape(kingSolid, "king");
    const starSolid = star();
    this.gold = shape(starSolid, "gold");
    const cactusSolid = cactus();
    this.cactus = shape(cactusSolid, "cactus");
    this.shiny = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.25,
      emissive: "#ffb300",
      emissiveIntensity: 0.35,
    });
  }

  /** 인형 하나 */
  make({ kind, look }: Pick<Toy, "kind" | "look">): THREE.Mesh {
    const shapes = {
        small: this.small[look],
        big: this.big,
        gold: this.gold,
        cactus: this.cactus,
        king: this.king,
      },
      material = kind === "gold" ? this.shiny : this.toy,
      mesh = new THREE.Mesh(shapes[kind], material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  /** 값이 큰 인형의 머리 위에 뜨는 표(+3·+5). 하나짜리에는 없다 */
  tag(kind: Kind): THREE.Sprite | null {
    const worth = WORTH[kind];
    if (worth < 2) return null;
    const paint = this.tags.get(worth) ?? priceTag(worth),
      sprite = new THREE.Sprite(paint);
    this.tags.set(worth, paint);
    const high = kind === "king" ? 0.72 : kind === "big" ? 0.46 : 0.34;
    sprite.position.set(0, high, 0.08);
    sprite.scale.set(0.34, 0.2, 1);
    return sprite;
  }

  /** 이 인형이 튜브에 붙는 자리(한 번 재고 적어 둔다) */
  hug(
    { kind, look }: Pick<Toy, "kind" | "look">,
    geometry: THREE.BufferGeometry,
    side: -1 | 0 | 1,
  ) {
    const key = `${kind}${kind === "small" ? look : ""}${side}`,
      known = this.hugs.get(key) ?? hugOf(geometry, side);
    this.hugs.set(key, known);
    return known;
  }

  dispose() {
    for (const paint of this.tags.values()) {
      paint.map?.dispose();
      paint.dispose();
    }
    for (const each of [...this.small, this.plain, this.big, this.gold, this.cactus, this.king])
      each.dispose();
    this.shiny.dispose();
  }
}

/* ─── 내부 ─────────────────────────── */

function priceTag(worth: number): THREE.SpriteMaterial {
  const map = drawTexture(170, 100, (pen) => {
    pen.fillStyle = LIME;
    pen.beginPath();
    pen.roundRect(4, 4, 162, 92, 46);
    pen.fill();
    pen.fillStyle = INK;
    pen.font = "800 70px system-ui, sans-serif";
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    pen.fillText(`+${worth}`, 82, 54);
  });
  return new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false });
}

function face(solid: Solid, y: number, z: number, wide = 0.05): Solid {
  const cheek = wide * 1.55,
    low = y - 0.028,
    inner = z - 0.012;
  for (const side of [-1, 1]) {
    const x = wide * side,
      far = cheek * side;
    solid
      .ball(0.017, DARK, { at: [x, y, z], size: [1, 1.2, 0.6] })
      .ball(0.018, BLUSH, { at: [far, low, inner], size: [1, 0.65, 0.5] });
  }
  return solid;
}

function belly(color: string, light: string): Solid {
  return new Solid()
    .ball(0.115, color, { at: [0, -0.075, 0], size: [1, 0.9, 0.9] })
    .ball(0.08, light, { at: [0, -0.075, 0.045], size: [1, 0.95, 0.85] })
    .ball(0.045, color, { at: [-0.07, -0.13, 0.075] })
    .ball(0.045, color, { at: [0.07, -0.13, 0.075] });
}

function roundEars(color: string, light: string, ear = color): Solid {
  const solid = belly(color, light)
    .ball(0.125, color, { at: [0, 0.055, 0.01], size: [1.08, 0.95, 0.95] })
    .ball(0.048, light, { at: [0, 0.025, 0.115], size: [1.15, 0.85, 0.7] })
    .ball(0.016, DARK, { at: [0, 0.042, 0.148], size: [1.2, 0.8, 0.7] });
  for (const x of [-0.092, 0.092])
    solid
      .ball(0.047, ear, { at: [x, 0.145, 0] })
      .ball(0.027, BLUSH, { at: [x, 0.145, 0.032], size: [1, 1, 0.6] });
  return face(solid, 0.07, 0.122);
}

function backs(): Solid {
  return new Solid()
    .ball(0.15, "#ffffff", { size: [1.05, 0.95, 0.95] })
    .ball(0.05, "#ffffff", { at: [-0.1, 0.11, 0] })
    .ball(0.05, "#ffffff", { at: [0.1, 0.11, 0] });
}

function bunny(): Solid {
  const color = "#d9c6ff",
    solid = belly(color, "#ffffff").ball(0.12, color, { at: [0, 0.045, 0.01] });
  for (const side of [-1, 1]) {
    const x = side * 0.055,
      lean = -side * 0.22;
    solid
      .ball(0.038, color, { at: [x, 0.2, -0.01], turn: [0, 0, lean], size: [1, 2.3, 0.8] })
      .ball(0.022, BLUSH, { at: [x, 0.2, 0.014], turn: [0, 0, lean], size: [1, 2.5, 0.6] });
  }
  solid.ball(0.014, BLUSH, { at: [0, 0.035, 0.128] });
  return face(solid, 0.06, 0.115);
}

function chick(): Solid {
  const solid = new Solid()
    .ball(0.15, "#ffd84d", { at: [0, -0.01, 0], size: [1, 0.98, 0.92] })
    .ball(0.03, "#ff9a3d", { at: [0, 0.01, 0.142], size: [1.2, 0.7, 1] })
    .ball(0.05, "#ffc21f", { at: [-0.145, -0.03, 0], size: [0.5, 1, 1] })
    .ball(0.05, "#ffc21f", { at: [0.145, -0.03, 0], size: [0.5, 1, 1] })
    .ball(0.028, "#ffc21f", { at: [0, 0.15, 0], size: [0.7, 1.2, 0.7] });
  return face(solid, 0.04, 0.127);
}

function frog(): Solid {
  const color = "#7ed069",
    solid = belly(color, "#eaffd0").ball(0.125, color, {
      at: [0, 0.035, 0.01],
      size: [1.15, 0.85, 0.95],
    });
  for (const x of [-0.07, 0.07]) {
    const cheek = x * 1.35;
    solid
      .ball(0.045, color, { at: [x, 0.125, 0.03] })
      .ball(0.031, "#ffffff", { at: [x, 0.13, 0.055] })
      .ball(0.017, DARK, { at: [x, 0.132, 0.08] })
      .ball(0.02, BLUSH, { at: [cheek, 0.02, 0.105], size: [1, 0.65, 0.5] });
  }
  return solid.ball(0.04, "#4fa344", { at: [0, 0.02, 0.118], size: [1.1, 0.18, 0.4] });
}

// 마지막 큰 곰: 금빛 털에 왕관
function crowned(): Solid {
  const solid = bigBear("#ffc83d", "#fff3cf").tube(0.085, 0.075, 0.05, "#ff5d8f", {
    at: [0, 0.29, 0],
  });
  for (const x of [-0.06, 0, 0.06]) {
    const tip = new THREE.ConeGeometry(0.028, 0.06, 8);
    solid.add(tip, "#ff5d8f", { at: [x, 0.34, 0.03] });
  }
  return solid;
}

function bigBear(color: string, light: string): Solid {
  const solid = new Solid()
    .ball(0.18, color, { at: [0, -0.1, 0], size: [1.05, 0.95, 0.9] })
    .ball(0.13, light, { at: [0, -0.1, 0.07], size: [1, 1, 0.8] })
    .ball(0.07, color, { at: [-0.12, -0.2, 0.11] })
    .ball(0.07, color, { at: [0.12, -0.2, 0.11] })
    .ball(0.185, color, { at: [0, 0.1, 0.01], size: [1.08, 0.95, 0.92] })
    .ball(0.075, light, { at: [0, 0.055, 0.158], size: [1.15, 0.85, 0.7] })
    .ball(0.025, DARK, { at: [0, 0.085, 0.21], size: [1.2, 0.8, 0.7] })
    .ball(0.05, "#caf15e", { at: [-0.055, -0.045, 0.165], size: [1.2, 0.8, 0.5] })
    .ball(0.05, "#caf15e", { at: [0.055, -0.045, 0.165], size: [1.2, 0.8, 0.5] })
    .ball(0.022, "#08341e", { at: [0, -0.045, 0.185] });
  for (const x of [-0.145, 0.145])
    solid
      .ball(0.07, color, { at: [x, 0.235, 0] })
      .ball(0.04, light, { at: [x, 0.235, 0.054], size: [1, 1, 0.6] });
  return face(solid, 0.125, 0.172, 0.075);
}

function star(): Solid {
  const outline = new THREE.Shape(),
    points = 10;
  for (let i = 0; i < points; i += 1) {
    const angle = (i / points) * Math.PI * 2 + Math.PI / 2,
      far = i % 2 === 0 ? 0.165 : 0.1,
      x = Math.cos(angle) * far,
      y = Math.sin(angle) * far;
    if (i === 0) outline.moveTo(x, y);
    else outline.lineTo(x, y);
  }
  outline.closePath();
  const thick = new THREE.ExtrudeGeometry(outline, {
    depth: 0.05,
    bevelEnabled: true,
    bevelSize: 0.035,
    bevelThickness: 0.045,
    bevelSegments: 4,
  });
  thick.translate(0, 0, -0.025);
  const solid = new Solid().add(thick, "#ffc928");
  return face(solid, 0.015, 0.078);
}

function cactus(): Solid {
  const color = "#3fae5a",
    solid = new Solid()
      .tube(0.1, 0.075, 0.1, "#ff7f8f", { at: [0, -0.13, 0] })
      .tube(0.112, 0.112, 0.03, "#ff9aa6", { at: [0, -0.08, 0] })
      .ball(0.105, color, { at: [0, 0.05, 0], size: [1, 1.45, 1] })
      .ball(0.045, color, { at: [-0.125, 0.04, 0], size: [1.2, 0.9, 0.9] })
      .ball(0.043, color, { at: [-0.158, 0.09, 0], size: [0.9, 1.5, 0.9] })
      .ball(0.045, color, { at: [0.125, 0.08, 0], size: [1.2, 0.9, 0.9] })
      .ball(0.043, color, { at: [0.158, 0.13, 0], size: [0.9, 1.5, 0.9] })
      .ball(0.035, "#ff5f9e", { at: [0, 0.21, 0], size: [1.3, 0.8, 1.3] });
  // 가시: 둘레를 돌며 바깥으로 뻗는다
  for (let i = 0; i < 26; i += 1) {
    const up = -0.55 + (i / 25) * 1.35,
      angle = i * 2.4,
      wide = Math.cos(up),
      nx = Math.cos(angle) * wide,
      ny = Math.sin(up),
      nz = Math.sin(angle) * wide;
    // 얼굴에는 가시가 없다
    if (nz > 0.55 && ny > -0.35 && ny < 0.5) continue;
    const way = new THREE.Vector3(nx, ny, nz),
      above = new THREE.Vector3(0, 1, 0),
      turn = new THREE.Quaternion().setFromUnitVectors(above, way),
      { x, y, z } = new THREE.Euler().setFromQuaternion(turn),
      spike = new THREE.ConeGeometry(0.009, 0.055, 5),
      high = 0.05 + ny * 0.17;
    const atX = nx * 0.12,
      atZ = nz * 0.12;
    solid.add(spike, "#fffbe0", { at: [atX, high, atZ], turn: [x, y, z] });
  }
  for (const side of [-1, 1]) {
    const x = side * 0.04,
      lean = side * 0.45;
    solid
      .ball(0.016, DARK, { at: [x, 0.06, 0.1], size: [1, 1.2, 0.6] })
      .box([0.045, 0.011, 0.012], DARK, { at: [x, 0.093, 0.097], turn: [0, 0, lean] }, 0.004);
  }
  return solid.ball(0.02, DARK, { at: [0, 0.018, 0.105], size: [1, 0.4, 0.4] });
}
