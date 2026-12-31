import * as THREE from "three";

import { drawTexture, Solid } from "@/lib/game-kit/solid";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

// 회사 옥상: 타일 바닥, 난간, 물탱크와 화분, 그 너머 파스텔 도시와 구름. 뒤쪽에 돗자리가 깔려 있다.
// 판이 오르면 하늘빛이 바뀌고 난간에 구경하는 새가 는다

/** 돗자리의 가운데 */
export const MAT = new THREE.Vector3(-0.1, 0, -2.55);
/** 돗자리의 너비와 뒤·앞 끝(가운데에서, m) — 다섯이 다 누울 만큼 */
export const MAT_SIZE = { x: 3.1, back: -1.25, front: 2.08 } as const;
const SKIES = [
  { sky: "#a9e2ff", floor: "#ffffff" },
  { sky: "#9defd8", floor: "#f4fff6" },
  { sky: "#ffe08f", floor: "#fff6df" },
  { sky: "#ffb6a6", floor: "#ffeae2" },
] as const;
const BIRDS = 8,
  CLOUDS = 5;

/** 옥상 무대 */
export class Roof {
  readonly root = new THREE.Group();
  readonly sky = new THREE.Color(SKIES[0].sky);
  private readonly wantedSky = new THREE.Color(SKIES[0].sky);
  private readonly wantedFloor = new THREE.Color(SKIES[0].floor);
  private readonly floor: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private readonly birds: THREE.Mesh[] = [];
  private readonly clouds: THREE.Mesh[] = [];
  private readonly flags: THREE.Mesh[] = [];
  private watching = 0;
  private startle = 0;

  constructor(toy: THREE.Material) {
    const map = tiles(),
      paint = new THREE.MeshStandardMaterial({ map, roughness: 0.9 }),
      sheet = new THREE.PlaneGeometry(13, 13);
    this.floor = new THREE.Mesh(sheet, paint);
    this.floor.rotation.x = -Math.PI / 2;
    this.floor.position.set(1.6, 0, 1.6);
    this.floor.receiveShadow = true;
    const fence = rails(toy),
      things = props(toy),
      city = towers(toy),
      mat = picnic(toy);
    mat.position.copy(MAT);
    this.root.add(this.floor, fence, things, city, mat);
    for (let i = 0; i < CLOUDS; i += 1) {
      const cloud = cloudOf(toy);
      cloud.castShadow = false;
      this.clouds.push(cloud);
      this.root.add(cloud);
    }
    for (let i = 0; i < BIRDS; i += 1) {
      const bird = birdOf(toy, i);
      this.birds.push(bird);
      this.root.add(bird);
    }
    for (let i = 0; i < 9; i += 1) {
      const colors = ["#ff8a7a", "#ffd23f", "#7fd6ff", "#caf15e", "#ff9fc4"],
        tone = colors[i % 5],
        cone = new THREE.ConeGeometry(0.13, 0.26, 3),
        flag = new Solid()
          .add(cone, tone, {
            at: [0, -0.13, 0],
            turn: [Math.PI, 0, 0],
            size: [1, 1, 0.2],
          })
          .mesh(toy);
      const along = i / 8,
        bend = along * Math.PI,
        x = -3.7 + along * 5.2,
        y = 2.5 - Math.sin(bend) * 0.3;
      flag.position.set(x, y, -3.72);
      this.flags.push(flag);
      this.root.add(flag);
    }
    this.reset();
  }

  reset() {
    this.watching = 0;
    this.startle = 0;
    this.mood(0);
    this.sky.copy(this.wantedSky);
    this.floor.material.color.copy(this.wantedFloor);
  }

  /** 판이 바뀌면 하늘빛과 구경꾼이 바뀐다 */
  mood(stage: number) {
    const { sky, floor } = SKIES[stage];
    this.wantedSky.set(sky);
    this.wantedFloor.set(floor);
    this.watching = [0, 3, 5, BIRDS][stage];
  }

  /** 누가 걸렸다: 새들이 폴짝 놀란다 */
  gasp() {
    this.startle = 1;
  }

  /** beat: 줄의 바퀴 */
  update(dt: number, time: number, beat: number, rested: number) {
    const blend = dt * 2.2,
      rate = Math.min(1, blend);
    this.sky.lerp(this.wantedSky, rate);
    this.floor.material.color.lerp(this.wantedFloor, rate);
    const calmed = this.startle - dt * 1.6;
    this.startle = Math.max(0, calmed);
    const lively = REDUCED_MOTION ? 0 : 1;
    for (const [i, cloud] of this.clouds.entries()) {
      const x = -12 + ((time * 0.12 + i * 3.1) % 15),
        y = 3.6 + (i % 3) * 0.9,
        z = -9 - (i % 2) * 1.5;
      cloud.position.set(x, y, z);
    }
    for (const [i, bird] of this.birds.entries()) {
      const isHere = i < this.watching,
        away = isHere ? 0 : 1,
        gone = bird.userData.away as number,
        speed = dt * 3,
        next = gone + (away - gone) * Math.min(1, speed),
        phase = (beat + i * 0.06) * Math.PI,
        wave = Math.sin(phase),
        hop = rested >= 0 ? 0 : Math.abs(wave) * 0.08 * lively,
        fright = this.startle * Math.PI,
        jump = Math.sin(fright) * 0.28 * lively;
      bird.userData.away = next;
      bird.visible = next < 0.97;
      const [x, y, z] = bird.userData.home as [number, number, number];
      const flownX = x - next * 2,
        flownY = y + hop + jump + next * 3.4,
        flownZ = z - next * 3;
      bird.position.set(flownX, flownY, flownZ);
      bird.rotation.z = Math.sin(phase) * 0.12 * lively;
    }
    for (const [i, flag] of this.flags.entries()) {
      const phase = time * 2.4 + i * 0.8;
      flag.rotation.x = Math.sin(phase) * 0.22 * lively;
    }
  }
}

/* ─── 내부 ─────────────────────────── */

// 바닥: 옅은 타일에 하얀 줄, 가운데에 뛰는 자리 줄
function tiles(): THREE.CanvasTexture {
  return drawTexture(1024, 1024, (pen) => {
    pen.fillStyle = "#f3d9b8";
    pen.fillRect(0, 0, 1024, 1024);
    const size = 1024 / 13;
    for (let i = 0; i < 13; i += 1)
      for (let j = 0; j < 13; j += 1) {
        const isDark = (i + j) % 2 === 0;
        pen.fillStyle = isDark ? "#f7e2c6" : "#efd0aa";
        pen.beginPath();
        const x = i * size + 2,
          y = j * size + 2,
          side = size - 4;
        pen.roundRect(x, y, side, side, 9);
        pen.fill();
      }
    // 옥상 바닥에 그려 둔 동그라미 놀이터 — 가운데가 줄 넘는 자리다
    const middle = ((6.5 - 1.6) / 13) * 1024,
      whole = Math.PI * 2;
    pen.strokeStyle = "rgba(255,255,255,.85)";
    pen.lineWidth = 9;
    pen.beginPath();
    pen.arc(middle, middle, 190, 0, whole);
    pen.stroke();
    pen.setLineDash([22, 18]);
    pen.beginPath();
    pen.arc(middle, middle, 232, 0, whole);
    pen.stroke();
  });
}

function rails(toy: THREE.Material): THREE.Mesh {
  const rail = new Solid();
  const back = -4.1,
    left = -4.4;
  rail
    .box([13, 0.34, 0.26], "#fff7ea", { at: [2, 0.17, back] }, 0.06)
    .box([0.26, 0.34, 13], "#fff7ea", { at: [left, 0.17, 2.2] }, 0.06)
    .box([13, 0.08, 0.08], "#6fc3b2", { at: [2, 1.12, back] }, 0.03)
    .box([0.08, 0.08, 13], "#6fc3b2", { at: [left, 1.12, 2.2] }, 0.03)
    .box([13, 0.05, 0.05], "#6fc3b2", { at: [2, 0.74, back] }, 0.02)
    .box([0.05, 0.05, 13], "#6fc3b2", { at: [left, 0.74, 2.2] }, 0.02);
  for (let i = 0; i < 12; i += 1) {
    const x = left + i * 1.1,
      z = back + i * 1.1;
    rail.tube(0.032, 0.032, 0.86, "#6fc3b2", { at: [x, 0.72, back] });
    rail.tube(0.032, 0.032, 0.86, "#6fc3b2", { at: [left, 0.72, z] });
  }
  // 만국기 줄
  rail
    .tube(0.03, 0.04, 2.7, "#ffffff", { at: [-3.85, 1.35, -3.72] })
    .tube(0.03, 0.04, 2.7, "#ffffff", { at: [1.75, 1.35, -3.72] });
  return rail.mesh(toy);
}

function props(toy: THREE.Material): THREE.Mesh {
  const quarter = Math.PI / 2;
  const all = new Solid()
    // 물탱크
    .tube(0.62, 0.62, 1.15, "#7fc8f0", { at: [-3.35, 1.05, -1.2] })
    .ball(0.62, "#a5dcf7", { at: [-3.35, 1.62, -1.2], size: [1, 0.36, 1] })
    .ring(0.625, 0.03, "#ffffff", { at: [-3.35, 1.35, -1.2], turn: [quarter, 0, 0] })
    .ring(0.625, 0.03, "#ffffff", { at: [-3.35, 0.8, -1.2], turn: [quarter, 0, 0] });
  for (const [x, z] of [
    [0.38, 0.38],
    [-0.38, 0.38],
    [0.38, -0.38],
    [-0.38, -0.38],
  ]) {
    const legX = -3.35 + x,
      legZ = -1.2 + z;
    all.tube(0.06, 0.06, 0.5, "#8b93b5", { at: [legX, 0.25, legZ] });
  }
  // 화분
  for (const [x, z, tone] of [
    [2.6, -3.4, "#5cc98a"],
    [3.5, -3.3, "#8fdc6e"],
    [-3.7, 1.1, "#5cc98a"],
    [-3.7, 2, "#8fdc6e"],
  ] as const) {
    const right = x + 0.18,
      bud = x + 0.1,
      left = x - 0.14,
      front = z + 0.28;
    all
      .tube(0.25, 0.19, 0.36, "#ff9d7a", { at: [x, 0.18, z] })
      .ball(0.32, tone, { at: [x, 0.6, z] })
      .ball(0.2, tone, { at: [right, 0.82, z] })
      .ball(0.05, "#ff8fb0", { at: [bud, 0.78, front] })
      .ball(0.05, "#ffffff", { at: [left, 0.66, front] });
  }
  // 벤치와 커피
  all
    .box([0.5, 0.08, 1.5], "#ffb765", { at: [-3.55, 0.42, 3.7] }, 0.03)
    .box([0.4, 0.4, 0.1], "#fff7ea", { at: [-3.55, 0.2, 3.2] }, 0.03)
    .box([0.4, 0.4, 0.1], "#fff7ea", { at: [-3.55, 0.2, 4.2] }, 0.03);
  return all.mesh(toy);
}

function towers(toy: THREE.Material): THREE.Mesh {
  const city = new Solid(),
    tones = ["#ffc9b0", "#bfe3f7", "#ffe3a3", "#d6cdf7", "#c5ecd0"];
  for (let i = 0; i < 15; i += 1) {
    const isBack = i < 8,
      tall = 3.2 + ((i * 7) % 5) * 0.8,
      x = isBack ? -9 + i * 2.1 : -9.6,
      z = isBack ? -8 - (i % 2) * 1.4 : -6.5 + (i - 8) * 2.2,
      y = tall / 2 - 2.9,
      tone = tones[i % 5];
    city.box([1.7, tall, 1.7], tone, { at: [x, y, z] }, 0.1);
    for (let row = 0; row < 3; row += 1)
      for (const side of [-0.45, 0, 0.45]) {
        const high = tall - 3.3 - row * 0.55,
          front = z + 0.85,
          right = x + 0.85,
          acrossX = x + side,
          acrossZ = z + side;
        if (isBack) city.box([0.26, 0.28, 0.06], "#ffffff", { at: [acrossX, high, front] }, 0.02);
        else city.box([0.06, 0.28, 0.26], "#ffffff", { at: [right, high, acrossZ] }, 0.02);
      }
  }
  const mesh = city.mesh(toy);
  mesh.castShadow = false;
  return mesh;
}

// 돗자리와 다 먹은 도시락
function picnic(toy: THREE.Material): THREE.Mesh {
  const long = MAT_SIZE.front - MAT_SIZE.back,
    middle = (MAT_SIZE.front + MAT_SIZE.back) / 2;
  const mat = new Solid().box(
    [MAT_SIZE.x, 0.035, long],
    "#ff9d8a",
    { at: [0, 0.018, middle] },
    0.015,
  );
  for (let i = 0; i < 6; i += 1) {
    const z = -0.95 + i * 0.52;
    mat.box([3.02, 0.006, 0.2], "#fff3df", { at: [0, 0.037, z] }, 0.003);
  }
  return mat
    .box([0.34, 0.1, 0.24], "#5b6bb0", { at: [-1.3, 0.09, -0.95], turn: [0, 0.3, 0] }, 0.03)
    .box([0.29, 0.03, 0.19], "#ffe9b8", { at: [-1.3, 0.14, -0.95], turn: [0, 0.3, 0] }, 0.012)
    .tube(0.055, 0.045, 0.16, "#ffffff", { at: [-1.35, 0.12, -0.55] })
    .tube(0.058, 0.058, 0.02, "#6d4a38", { at: [-1.35, 0.205, -0.55] })
    .mesh(toy);
}

function cloudOf(toy: THREE.Material): THREE.Mesh {
  return new Solid()
    .ball(0.7, "#ffffff", { size: [1.3, 0.7, 0.7] })
    .ball(0.5, "#ffffff", { at: [0.8, -0.08, 0], size: [1.2, 0.7, 0.7] })
    .ball(0.46, "#ffffff", { at: [-0.8, -0.1, 0], size: [1.2, 0.7, 0.7] })
    .mesh(toy);
}

function birdOf(toy: THREE.Material, i: number): THREE.Mesh {
  const tone = ["#ffd23f", "#7fc8f0", "#ff9fc4", "#ffffff"][i % 4];
  const beak = new THREE.ConeGeometry(0.026, 0.06, 6);
  const bird = new Solid()
    .ball(0.13, tone, { at: [0, 0.13, 0], size: [1, 1.05, 1] })
    .ball(0.075, "#ffffff", { at: [0, 0.095, 0.075], size: [1, 1, 0.7] })
    .ball(0.018, "#2f2a35", { at: [0.05, 0.18, 0.108] })
    .ball(0.018, "#2f2a35", { at: [-0.05, 0.18, 0.108] })
    .add(beak, "#ff9a3d", {
      at: [0, 0.15, 0.145],
      turn: [Math.PI / 2, 0, 0],
    })
    .ball(0.06, tone, { at: [0.12, 0.12, -0.01], size: [0.5, 1.1, 1.2] })
    .ball(0.06, tone, { at: [-0.12, 0.12, -0.01], size: [0.5, 1.1, 1.2] })
    .mesh(toy);
  // 왼쪽 난간과 뒤 난간에 번갈아 앉는다
  const isBack = i % 2 === 0,
    pair = i / 2,
    along = Math.floor(pair) * 0.72;
  bird.userData.home = isBack ? [-2.9 + along, 1.16, -4.1] : [-4.4, 1.16, -2.6 + along];
  bird.userData.away = 1;
  bird.rotation.y = isBack ? 0.4 : 1.2;
  bird.scale.setScalar(1.25);
  return bird;
}
