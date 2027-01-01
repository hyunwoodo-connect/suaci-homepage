import * as THREE from "three";

import { swing } from "@/lib/game-kit/maths";
import { pick } from "@/lib/game-kit/random";

import { Clay, clayMaterial, clayMesh } from "./clay";
import { CORAL, FLAVORS } from "./flavors";
import { randomFrom } from "./noise";
import { CEILING } from "./shop";

// 지붕 위: 빨랫줄·물탱크·콘 간판·안테나, 그리고 뒤로 멀어지는 파스텔 동네

/** 지붕 바닥의 높이(m) */
export const ROOF = CEILING + 0.4;

/** 지붕과 동네 */
export class Roof {
  readonly root = new THREE.Group();
  private readonly toy = clayMaterial(0.6);
  private readonly laundry: THREE.Mesh[] = [];
  private time = 0;

  constructor() {
    const town = clayMesh(townShape, this.toy);
    town.castShadow = false;
    const top = clayMesh(rooftop, this.toy);
    this.root.add(top, town);
    for (const [x, color, kind] of WASHING) {
      const cloth = washShape(color, kind),
        y = lineY(x);
      const mesh = clayMesh(cloth, this.toy);
      mesh.position.set(x, y, -1.35);
      this.laundry.push(mesh);
      this.root.add(mesh);
    }
  }

  /** 빨래가 바람(-1..1)에 나부낀다 */
  update(wind: number, dt: number) {
    this.time += dt;
    this.laundry.forEach((mesh, i) => {
      const shift = i * 1.3;
      const flap = swing(this.time, 2.6, shift);
      mesh.rotation.z = flap * 0.06 + wind * 0.25;
      mesh.rotation.x = swing(this.time, 1.9, i) * 0.1;
    });
  }

  dispose() {
    this.root.traverse((c) => {
      if (c instanceof THREE.Mesh) c.geometry.dispose();
    });
    this.toy.dispose();
    this.root.removeFromParent();
  }
}

/* ─── 내부 ─────────────────────────── */

type Wash = "shirt" | "sock" | "towel";

/** 빨래: 자리·색·종류 */
const WASHING: readonly (readonly [number, string, Wash])[] = [
  [-2.05, "#ffffff", "towel"],
  [-1.25, FLAVORS[4].base, "shirt"],
  [-0.62, CORAL, "sock"],
  [0.62, FLAVORS[3].base, "sock"],
  [1.2, FLAVORS[1].base, "shirt"],
  [2.05, FLAVORS[0].base, "towel"],
];
const LINE_HALF = 2.7,
  LINE_TOP = ROOF + 1.75;

// 빨랫줄은 가운데가 처진다
function lineY(x: number): number {
  const share = x / LINE_HALF;
  return LINE_TOP - 0.22 * (1 - share * share);
}

function rooftop(): Clay {
  const clay = new Clay();
  // 난간
  for (const side of [-1, 1]) {
    clay.box([2, 0.28, 0.16], {
      color: "#ffe3d2",
      at: [side * 2.75, ROOF + 0.12, -1.78],
    });
    clay.rod([0.035, 0.045, 2, 10], {
      color: "#fff3e0",
      at: [side * LINE_HALF, ROOF + 0.86, -1.35],
    });
  }
  const points = Array.from({ length: 13 }, (_, i) => {
    const x = ((i / 12) * 2 - 1) * LINE_HALF;
    const y = lineY(x);
    return new THREE.Vector3(x, y, -1.35);
  });
  const line = new THREE.CatmullRomCurve3(points);
  const rope = new THREE.TubeGeometry(line, 24, 0.012, 5);
  clay.add(rope, { color: "#a8673a" });
  // 물탱크
  clay.rod([0.5, 0.5, 0.8, 28], {
    color: FLAVORS[3].base,
    at: [3.05, ROOF + 0.95, -0.9],
  });
  clay.spike([0.58, 0.34, 28], {
    color: "#fff3e0",
    at: [3.05, ROOF + 1.52, -0.9],
  });
  for (const [x, z] of [
    [2.75, -0.6],
    [3.35, -0.6],
    [2.75, -1.2],
    [3.35, -1.2],
  ])
    clay.rod([0.035, 0.035, 0.6, 8], {
      color: CORAL,
      at: [x, ROOF + 0.28, z],
    });
  // 지붕 위의 콘 간판
  clay.spike([0.42, 1.1, 24], {
    color: "#e2a35f",
    at: [-3.05, ROOF + 0.72, -0.7],
    turn: [Math.PI, 0, 0],
  });
  clay.ball([0.47, 28, 18], {
    color: FLAVORS[0].base,
    at: [-3.05, ROOF + 1.5, -0.7],
  });
  clay.ball([0.4, 28, 18], {
    color: "#fff0cd",
    at: [-3.05, ROOF + 2.05, -0.7],
  });
  clay.ball([0.1, 16, 12], {
    color: "#d9173c",
    at: [-3.05, ROOF + 2.5, -0.7],
  });
  // 양옆의 줄무늬 차양
  for (const side of [-1, 1])
    for (let i = 0; i < 5; i += 1)
      clay.box([0.42, 0.05, 0.9], {
        color: i % 2 ? "#fff6e8" : CORAL,
        at: [side * (1.9 + i * 0.42), CEILING - 0.18, 1.55],
        turn: [0.42, 0, 0],
      });
  return clay;
}

// 뒤로 갈수록 하늘빛에 묻히는 집들
function townShape(): Clay {
  const clay = new Clay();
  const random = randomFrom(12);
  const rows: readonly { z: number; low: number; high: number; colors: readonly string[] }[] = [
    { z: -11, low: 5.2, high: 7.4, colors: ["#fbd3cf", "#f6cbd9", "#f3d6cc"] },
    { z: -7.5, low: 3.4, high: 6.2, colors: ["#fbb8a6", "#f7c6a3", "#f2b2c3", "#c8c0ec"] },
  ];
  for (const { z, low, high, colors } of rows) {
    let x = -26;
    while (x < 26) {
      const width = 1.3 + random() * 1.3,
        height = low + random() * (high - low),
        middle = x + width / 2;
      const color = pick(colors, random);
      const at = [middle, height / 2, z] as const;
      clay.box([width, height, 1], { color, at });
      const eaves = width * 0.62,
        glass = z + 0.51;
      const isPeaked = random() > 0.45;
      if (isPeaked)
        clay.rod([0.01, eaves, 0.7, 4, 1], {
          color: "#ee8f8a",
          at: [middle, height + 0.35, z],
          turn: [0, Math.PI / 4, 0],
          scale: [1.12, 1, 0.8],
        });
      addWindows(clay, middle, width, height, glass);
      x += width + 0.06;
    }
  }
  return clay;
}

function addWindows(clay: Clay, middle: number, width: number, height: number, z: number) {
  const room = width / 0.6;
  const columns = Math.floor(room);
  for (let c = 0; c < columns; c += 1)
    for (let y = height - 0.65; y > height - 2.9; y -= 0.85)
      clay.box([0.26, 0.4, 0.01], {
        color: "#fff6dc",
        at: [middle + (c - (columns - 1) / 2) * 0.55, y, z],
      });
}

function washShape(color: string, kind: Wash): Clay {
  const clay = new Clay();
  const thick = 0.045;
  if (kind === "towel") {
    clay.box([0.62, 0.82, thick], { color, at: [0, -0.41, 0] });
    clay.box([0.63, 0.08, 0.055], { color: CORAL, at: [0, -0.68, 0] });
  } else if (kind === "sock") {
    clay.pill([0.075, 0.26, 4, 12], {
      color,
      at: [0, -0.2, 0],
      scale: [1, 1, 0.5],
    });
    clay.pill([0.075, 0.12, 4, 12], {
      color,
      at: [0.07, -0.38, 0],
      turn: [0, 0, 1.35],
      scale: [1, 1, 0.5],
    });
    clay.box([0.16, 0.06, 0.09], { color: "#ffffff", at: [0, -0.05, 0] });
  } else {
    clay.box([0.44, 0.56, thick], { color, at: [0, -0.3, 0] });
    for (const side of [-1, 1])
      clay.box([0.2, 0.2, thick], {
        color,
        at: [side * 0.27, -0.13, 0],
        turn: [0, 0, side * -0.5],
      });
  }
  for (const x of [-0.12, 0.12]) clay.box([0.03, 0.09, 0.07], { color: "#e2a35f", at: [x, 0, 0] });
  return clay;
}
