import * as THREE from "three";

import { swing } from "@/lib/game-kit/maths";
import { seeded } from "@/lib/game-kit/random";
import { drawTexture, Solid } from "@/lib/game-kit/solid";

// 퇴근길의 도심 옥상: 수영장 둘레의 마루와 선베드, 뒤로 겹겹의 빌딩, 높이 오르면 구름.
// 수를 모을수록 해가 져서 하늘이 붉어지고 창에 불이 켜진다

/** 때마다의 빛: 한낮의 끝 · 노을 · 어스름 */
const MOODS = [
  {
    top: "#4fb3f0",
    low: "#ffe9b8",
    water: "#1fb6d3",
    glow: "#c9fdff",
    lit: 0.05,
    sun: "#fff0cf",
    air: 1.65,
  },
  {
    top: "#7b7fe0",
    low: "#ffb37a",
    water: "#2aa5cf",
    glow: "#ffe3c4",
    lit: 0.55,
    sun: "#ffd3a0",
    air: 1.55,
  },
  {
    top: "#3d3f8f",
    low: "#ff8f8a",
    water: "#2b86bd",
    glow: "#ffc9d8",
    lit: 1.25,
    sun: "#ffbfa0",
    air: 1.5,
  },
] as const;
const CREAM = "#fbf1dd",
  TILE = "#ffffff";

/** 도시와 옥상 */
export class City {
  readonly root = new THREE.Group();
  readonly sky: THREE.CanvasTexture;
  /** 물빛: 물이 읽어 간다 */
  readonly water = new THREE.Color();
  readonly glow = new THREE.Color();
  private readonly walls: THREE.MeshStandardMaterial;
  private readonly clouds: THREE.Mesh[] = [];
  private readonly top = new THREE.Color();
  private readonly low = new THREE.Color();
  private readonly other = new THREE.Color();
  private shown = -1;

  constructor(
    toy: THREE.Material,
    private readonly sun: THREE.DirectionalLight,
    private readonly air: THREE.HemisphereLight,
  ) {
    this.sky = drawTexture(4, 256, () => {});
    const pool = deck(toy);
    this.root.add(pool);
    const windows = drawTexture(64, 64, (pen) => {
      pen.fillStyle = "#ffffff";
      pen.fillRect(0, 0, 64, 64);
      pen.fillStyle = "#b9c9e6";
      for (const [x, y] of CELLS) pen.fillRect(x, y, 18, 20);
    });
    const lights = drawTexture(64, 64, (pen) => {
      pen.fillStyle = "#000000";
      pen.fillRect(0, 0, 64, 64);
      pen.fillStyle = "#ffdf8e";
      for (const [i, [x, y]] of CELLS.entries()) if (i !== 2) pen.fillRect(x, y, 18, 20);
    });
    for (const map of [windows, lights]) {
      map.wrapS = THREE.RepeatWrapping;
      map.wrapT = THREE.RepeatWrapping;
    }
    this.walls = new THREE.MeshStandardMaterial({
      map: windows,
      emissiveMap: lights,
      emissive: "#ffffff",
      vertexColors: true,
      roughness: 0.9,
    });
    const blocks = towers(),
      skyline = new THREE.Mesh(blocks, this.walls);
    this.root.add(skyline);
    const rng = seeded(7),
      puff = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 1,
        emissive: "#ffb9a8",
        emissiveIntensity: 0.32,
      });
    for (let i = 0; i < 12; i += 1) {
      const cloud = new Solid({ corner: 1, radius: 0.1, sides: 12, ball: [18, 12] });
      for (let j = 0; j < 5; j += 1) {
        const radius = 0.55 + rng() * 0.45,
          across = (j - 2) * 0.72,
          up = rng() * 0.35,
          near = rng() * 0.4;
        cloud.ball(radius, "#ffffff", { at: [across, up, near], size: [1.2, 0.8, 0.9] });
      }
      const mesh = cloud.mesh(puff, false),
        size = 0.62 + rng() * 0.5;
      mesh.receiveShadow = false;
      mesh.scale.setScalar(size);
      // 몸이 지나는 가운데는 비운다
      const side = i % 2 ? 1 : -1,
        x = side * (1.9 + rng() * 2.4),
        y = 9.8 + i * 0.72,
        z = -2.4 - rng() * 5;
      mesh.position.set(x, y, z);
      this.clouds.push(mesh);
      this.root.add(mesh);
    }
    const night = heaven();
    this.root.add(night);
    this.mood(0);
  }

  /** 해가 진 정도(0..1) */
  mood(share: number) {
    const moved = share - this.shown;
    if (Math.abs(moved) < 0.004) return;
    this.shown = share;
    const along = share * (MOODS.length - 1),
      whole = Math.floor(along),
      last = MOODS.length - 2,
      at = Math.min(last, whole),
      part = along - at,
      a = MOODS[at],
      b = MOODS[at + 1],
      mix = (out: THREE.Color, from: string, to: string) => {
        this.other.set(to);
        out.set(from).lerp(this.other, part);
      };
    mix(this.top, a.top, b.top);
    mix(this.low, a.low, b.low);
    mix(this.water, a.water, b.water);
    mix(this.glow, a.glow, b.glow);
    mix(this.sun.color, a.sun, b.sun);
    this.air.intensity = THREE.MathUtils.lerp(a.air, b.air, part);
    this.walls.emissiveIntensity = THREE.MathUtils.lerp(a.lit, b.lit, part);
    const pad = this.sky.image as HTMLCanvasElement,
      pen = pad.getContext("2d");
    if (!pen) return;
    const fade = pen.createLinearGradient(0, 0, 0, 256);
    fade.addColorStop(0, `#${this.top.getHexString()}`);
    fade.addColorStop(0.72, `#${this.low.getHexString()}`);
    fade.addColorStop(1, `#${this.low.getHexString()}`);
    pen.fillStyle = fade;
    pen.fillRect(0, 0, 4, 256);
    this.sky.needsUpdate = true;
  }

  update(time: number) {
    for (const [i, cloud] of this.clouds.entries())
      cloud.position.x += swing(time, 0.3, i) * 0.0015;
  }
}

/* ─── 내부 ─────────────────────────── */

const CELLS = [
  [7, 6],
  [39, 6],
  [7, 38],
  [39, 38],
] as const;

// 창 하나가 1m 쯤 되게 상자마다 그림을 되풀이해 한 덩이로 붙인다
function towers(): THREE.BufferGeometry {
  const rng = seeded(21),
    spots: number[] = [],
    faces: number[] = [],
    marks: number[] = [],
    tints: number[] = [],
    tint = new THREE.Color();
  const wall = (
    corners: readonly (readonly number[])[],
    face: readonly number[],
    wide: number,
    tall: number,
  ) => {
    const at = [0, 1, 2, 0, 2, 3],
      uv = [
        [0, 0],
        [wide, 0],
        [wide, tall],
        [0, tall],
      ];
    for (const i of at) {
      spots.push(...corners[i]);
      faces.push(...face);
      marks.push(...uv[i]);
      tints.push(tint.r, tint.g, tint.b);
    }
  };
  const layers = [
    { z: -13, colors: ["#ffd9b8", "#ffc9bd", "#ffe6bd"], low: -7, high: -2.4 },
    { z: -21, colors: ["#f3c6da", "#f7cdc6", "#e2c6ec"], low: -6, high: 0.6 },
    { z: -32, colors: ["#cdbff0", "#c3c6f5"], low: -4, high: 3.6 },
  ];
  for (const { z, colors, low, high } of layers) {
    const half = -z * 0.95;
    for (let x = -half; x < half;) {
      const wide = 2.2 + rng() * 2.6,
        top = low + rng() * (high - low),
        foot = -34,
        a = x,
        b = x + wide,
        near = z + rng(),
        far = near - 3;
      const pick = rng() * colors.length,
        paint = Math.floor(pick),
        fitting = wide / 1.5,
        cells = Math.round(fitting);
      tint.set(colors[paint]);
      const cols = Math.max(1, cells),
        rows = (top - foot) / 1.7;
      wall(
        [
          [a, foot, near],
          [b, foot, near],
          [b, top, near],
          [a, top, near],
        ],
        [0, 0, 1],
        cols,
        rows,
      );
      wall(
        [
          [b, foot, near],
          [b, foot, far],
          [b, top, far],
          [b, top, near],
        ],
        [1, 0, 0],
        1,
        rows,
      );
      wall(
        [
          [a, foot, far],
          [a, foot, near],
          [a, top, near],
          [a, top, far],
        ],
        [-1, 0, 0],
        1,
        rows,
      );
      wall(
        [
          [a, top, near],
          [b, top, near],
          [b, top, far],
          [a, top, far],
        ],
        [0, 1, 0],
        0,
        0,
      );
      x = b + 0.25 + rng() * 0.9;
    }
  }
  const out = new THREE.BufferGeometry();
  const layout = [
    { name: "position", values: spots, size: 3 },
    { name: "normal", values: faces, size: 3 },
    { name: "uv", values: marks, size: 2 },
    { name: "color", values: tints, size: 3 },
  ];
  for (const { name, values, size } of layout) {
    const attribute = new THREE.Float32BufferAttribute(values, size);
    out.setAttribute(name, attribute);
  }
  return out;
}

// 구름 위에만 있는 것: 커다란 달과 별
function heaven(): THREE.Mesh {
  const rng = seeded(5),
    solid = new Solid({ corner: 1, radius: 0.1, sides: 12, ball: [28, 18] });
  solid
    .ball(2.5, "#fff3c9", { at: [1.5, 24.5, -14], size: [1, 1, 0.2] })
    .ball(0.5, "#f5dfa0", { at: [0.6, 25.3, -13.55], size: [1, 1, 0.1] })
    .ball(0.34, "#f5dfa0", { at: [2.3, 23.7, -13.55], size: [1, 1, 0.1] })
    .ball(0.26, "#f5dfa0", { at: [1.1, 23.3, -13.6], size: [1, 1, 0.1] });
  for (let i = 0; i < 46; i += 1) {
    const x = (rng() - 0.5) * 26,
      y = 17.5 + rng() * 14,
      radius = 0.05 + rng() * 0.06;
    solid.ball(radius, "#fff9dd", { at: [x, y, -16] });
  }
  const glow = new THREE.MeshBasicMaterial({ vertexColors: true });
  return solid.mesh(glow, false);
}

// 수영장 둘레. 벗어 둔 구두와 서류 가방이 퇴근길임을 말한다
function deck(toy: THREE.Material): THREE.Mesh {
  const solid = new Solid({ corner: 2, radius: 0.06, sides: 20, ball: [18, 12] });
  solid
    .box([15.4, 0.3, 0.5], TILE, { at: [0, 0.06, -5.1] }, 0.1)
    .box([15.4, 0.3, 2.2], "#e9c79a", { at: [0, -0.04, -6.4] })
    .box([15.4, 2, 0.2], "#7fd3d8", { at: [0, -1.05, -4.95] })
    .box([0.5, 0.3, 11], TILE, { at: [-7.5, 0.06, 0.6] }, 0.1)
    .box([0.5, 0.3, 11], TILE, { at: [7.5, 0.06, 0.6] }, 0.1)
    .box([7, 0.3, 11], "#e9c79a", { at: [-11.2, -0.04, 0.6] })
    .box([7, 0.3, 11], "#e9c79a", { at: [11.2, -0.04, 0.6] })
    .box([30, 0.12, 0.16], CREAM, { at: [0, 1.15, -7.4] });
  for (let x = -14; x <= 14; x += 1.4) solid.box([0.1, 1.15, 0.1], CREAM, { at: [x, 0.55, -7.4] });
  // 선베드와 파라솔
  for (const x of [-5.2, 4.6]) {
    solid
      .box([0.8, 0.12, 1], "#ff8f7a", { at: [x, 0.42, -6] })
      .box([0.8, 0.12, 0.7], "#ff8f7a", { at: [x, 0.62, -6.7], turn: [0.7, 0, 0] })
      .box([0.7, 0.3, 0.1], CREAM, { at: [x, 0.26, -5.7] });
  }
  solid
    .tube(0.04, 0.04, 2.3, CREAM, { at: [-1.95, 1.2, -6.4] })
    .tube(0.05, 1.25, 0.55, "#ffd23f", { at: [-1.95, 2.35, -6.4] })
    .ball(0.08, "#ff8f7a", { at: [-1.95, 2.68, -6.4] });
  // 서류 가방 · 구두 · 접어 둔 재킷
  solid
    .box([0.62, 0.44, 0.2], "#8a5a3c", { at: [1.45, 0.42, -5.9], turn: [0, -0.2, 0] })
    .ring(0.11, 0.03, "#5d3a26", { at: [1.45, 0.68, -5.9], turn: [0, -0.2, 0] })
    .box([0.1, 0.12, 0.05], "#ffd23f", { at: [1.43, 0.46, -5.79] }, 0.02)
    .ball(0.13, "#3b3342", { at: [0.72, 0.27, -5.75], size: [0.8, 0.6, 1.5] })
    .ball(0.13, "#3b3342", { at: [1.0, 0.27, -5.72], size: [0.8, 0.6, 1.5] });
  const mesh = solid.mesh(toy);
  mesh.castShadow = false;
  return mesh;
}
