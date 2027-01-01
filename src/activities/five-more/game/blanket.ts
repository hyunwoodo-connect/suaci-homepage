import * as THREE from "three";

import { unit } from "@/lib/game-kit/maths";

import { hill, swing } from "./curve";
import { BEDDING } from "./palette";
import type { PlushUniforms } from "./plush";
import { plushMaterial } from "./plush";
import { BED } from "./spots";
import { paintTexture } from "./texture";

// 이불: 그물 하나를 프레임마다 다시 놓는다. 밑에 있는 것(사람의 뼈, 솟는 알람)만큼 부풀고, 누르면 물결이 퍼지고, 침대 밖은 늘어진다.
// 그물의 점은 이불의 자리(가로 u, 위에서부터의 길이 w)로 세고, 침대 위의 자리는 끌어당긴 만큼 옮겨진다

/** 이불을 밑에서 밀어 올리는 것: 자리와 반지름, 꼭대기의 높이(m) */
export interface Bump {
  x: number;
  z: number;
  radius: number;
  top: number;
}

/** 이번 프레임 */
export interface BlanketFrame {
  dt: number;
  time: number;
  bumps: readonly Bump[];
  /** 윗자락이 머리 쪽으로 올라간 길이(m). 음수면 걷어 내렸다 */
  pull: number;
}

const COLS = 61,
  ROWS = 69,
  POINTS = COLS * ROWS,
  AXES = POINTS * 3;
/** 이불의 반 너비와 길이, 늘어지는 자락의 길이(m) */
const HEM = 0.6,
  HALF = BED.half + HEM,
  TOP_Z = -0.4,
  LENGTH = BED.foot - TOP_Z + HEM;
/** 속이 든 두께와 누빈 칸의 크기(m) */
const PUFF = 0.11,
  CELL = 0.34;
/** 침대 모서리를 도는 둥글기(m) */
const BEND = 0.13,
  QUARTER = Math.PI / 2;
/** 물결: 이웃을 따라가는 세기·가라앉는 정도·제자리로 돌아오는 힘 */
const WAVE_PULL = 0.2,
  WAVE_KEEP = 0.93,
  WAVE_HOME = 0.035;
const WAVE_STEP = 1 / 60,
  MAX_OWED = WAVE_STEP * 3;

/** 이불 */
export class Blanket {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private readonly spots = new Float32Array(AXES);
  private readonly normals = new Float32Array(AXES);
  /** 누빔과 잔주름의 높이(움직이지 않는다) */
  private readonly relief = new Float32Array(POINTS);
  private readonly wave = new Float32Array(POINTS);
  private readonly speed = new Float32Array(POINTS);
  /** 줄마다 침대 위의 z */
  private readonly rowZ = new Float32Array(ROWS);
  private waveTime = 0;

  constructor(uniforms: PlushUniforms) {
    const geometry = new THREE.BufferGeometry();
    const position = new THREE.BufferAttribute(this.spots, 3),
      normal = new THREE.BufferAttribute(this.normals, 3);
    position.setUsage(THREE.DynamicDrawUsage);
    normal.setUsage(THREE.DynamicDrawUsage);
    const uv: number[] = [],
      index: number[] = [];
    for (let row = 0; row < ROWS; row += 1)
      for (let col = 0; col < COLS; col += 1) {
        const at = row * COLS + col,
          across = col / (COLS - 1),
          up = 1 - row / (ROWS - 1);
        uv.push(across, up);
        this.relief[at] = reliefAt(col, row);
        if (row === ROWS - 1 || col === COLS - 1) continue;
        const next = at + 1,
          below = at + COLS,
          belowNext = below + 1;
        index.push(at, below, next, next, below, belowNext);
      }
    const uvs = new THREE.Float32BufferAttribute(uv, 2);
    geometry.setAttribute("position", position);
    geometry.setAttribute("normal", normal);
    geometry.setAttribute("uv", uvs);
    geometry.setIndex(index);
    const map = quiltTexture();
    const material = plushMaterial(uniforms, { map, side: THREE.DoubleSide });
    // 그물이 접히는 자리에서 제 그림자가 줄무늬로 앉지 않게
    material.shadowSide = THREE.DoubleSide;
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
  }

  /** 그 자리를 누른다(power 가 음수면 밑에서 친다): 움푹 들어가고 물결이 퍼진다 */
  poke(x: number, z: number, power: number) {
    // 가장자리 점은 물결이 따라가지 않으므로 치지 않는다(치면 멈추지 않고 날아간다)
    for (let row = 1; row < ROWS - 1; row += 1) {
      const dz = this.rowZ[row] - z;
      if (Math.abs(dz) > 0.5) continue;
      for (let col = 1; col < COLS - 1; col += 1) {
        const dx = alongOf(col) - x;
        const near = -(dx * dx + dz * dz) / 0.035;
        this.speed[row * COLS + col] -= power * Math.exp(near);
      }
    }
  }

  /** 이불 윗면의 높이(이불이 없는 자리면 매트리스) */
  heightAt(x: number, z: number): number {
    if (z < this.rowZ[0]) return BED.top;
    let row = 0;
    while (row < ROWS - 1 && this.rowZ[row] < z) row += 1;
    const last = COLS - 1,
      along = ((x + HALF) / (2 * HALF)) * last,
      near = Math.round(along),
      col = THREE.MathUtils.clamp(near, 0, last);
    return this.spots[(row * COLS + col) * 3 + 1];
  }

  /** 한 프레임 */
  update({ dt, time, bumps, pull }: BlanketFrame) {
    const owed = this.waveTime + dt;
    this.waveTime = Math.min(owed, MAX_OWED);
    while (this.waveTime >= WAVE_STEP) {
      this.waveTime -= WAVE_STEP;
      this.ripple();
    }
    this.lay(bumps, pull, time);
    this.turn();
    const { position, normal } = this.mesh.geometry.attributes;
    position.needsUpdate = true;
    normal.needsUpdate = true;
  }

  /** 치운다 */
  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.map?.dispose();
    this.mesh.material.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  private ripple() {
    const { wave, speed } = this;
    for (let row = 1; row < ROWS - 1; row += 1)
      for (let col = 1; col < COLS - 1; col += 1) {
        const at = row * COLS + col;
        const around = wave[at - 1] + wave[at + 1] + wave[at - COLS] + wave[at + COLS];
        speed[at] += (around / 4 - wave[at]) * WAVE_PULL * 4 - wave[at] * WAVE_HOME;
        speed[at] *= WAVE_KEEP;
      }
    for (let at = 0; at < wave.length; at += 1) wave[at] += speed[at];
  }

  private lay(bumps: readonly Bump[], pull: number, time: number) {
    const { spots, relief, wave, rowZ } = this;
    const floor = BED.top + PUFF;
    for (let row = 0; row < ROWS; row += 1) {
      const length = (row / (ROWS - 1)) * LENGTH,
        rest = 1 - row / (ROWS - 1);
      const flat = TOP_Z + length - pull * rest * Math.sqrt(rest);
      rowZ[row] = flat;
      const pastFoot = flat - BED.foot,
        overZ = Math.max(0, pastFoot),
        z = flat - overZ;
      // 윗자락은 도톰하게 말려 들어간다
      const rolled = length / 0.12,
        lip = 1 - unit(rolled),
        round = 1 - lip * lip,
        roll = Math.sqrt(round);
      for (let col = 0; col < COLS; col += 1) {
        const at = row * COLS + col,
          u = alongOf(col);
        const pastSide = Math.abs(u) - BED.half,
          overX = Math.max(0, pastSide),
          side = Math.sign(u);
        const x = u - overX * side;
        const over = Math.hypot(overX, overZ);
        const hanging = over / 0.2,
          hold = 1 - unit(hanging);
        const lift = hold > 0 ? liftAt(bumps, x, z, floor) * hold : 0;
        const inner = relief[at] + wave[at] * (0.35 + 0.65 * hold);
        let y = floor + lift + inner - (1 - roll) * (PUFF + 0.05),
          px = x,
          pz = z;
        if (over > 0) {
          const outX = (overX * side) / over,
            outZ = overZ / over;
          const turned = over / BEND,
            bent = Math.min(turned, QUARTER);
          const straight = over - BEND * QUARTER,
            drop = BEND * (1 - Math.cos(bent)) + Math.max(0, straight);
          // 늘어진 자락의 주름: 아래로 갈수록 깊고, 천천히 흔들린다. 귀퉁이에서는 겹쳐 엉키지 않게 편다
          const along = overX > overZ ? z : x,
            apart = overX - overZ,
            edge = Math.abs(apart) / over;
          const uneven = swing(along, 4.3, 1.6) + time * 0.5,
            fold = swing(along, 15, 0.05, uneven) * edge,
            depth = drop / 0.35,
            deep = unit(depth);
          const out = BEND * Math.sin(bent) + fold * deep + inner * 0.6;
          px += outX * out;
          pz += outZ * out;
          y -= drop;
        }
        const slot = at * 3;
        spots[slot] = px;
        spots[slot + 1] = y;
        spots[slot + 2] = pz;
      }
    }
  }

  // 면마다 돌린 방향 대신 이웃 점의 차로 바로 잰다(computeVertexNormals 보다 가볍다)
  private turn() {
    const { spots, normals } = this;
    for (let row = 0; row < ROWS; row += 1) {
      const up = (row === 0 ? row : row - 1) * COLS,
        down = (row === ROWS - 1 ? row : row + 1) * COLS;
      for (let col = 0; col < COLS; col += 1) {
        const left = (row * COLS + (col === 0 ? col : col - 1)) * 3,
          right = (row * COLS + (col === COLS - 1 ? col : col + 1)) * 3,
          top = (up + col) * 3,
          low = (down + col) * 3;
        const ax = spots[right] - spots[left],
          ay = spots[right + 1] - spots[left + 1],
          az = spots[right + 2] - spots[left + 2],
          bx = spots[low] - spots[top],
          by = spots[low + 1] - spots[top + 1],
          bz = spots[low + 2] - spots[top + 2];
        const nx = by * az - bz * ay,
          ny = bz * ax - bx * az,
          nz = bx * ay - by * ax;
        const size = Math.hypot(nx, ny, nz) || 1,
          slot = (row * COLS + col) * 3;
        normals[slot] = nx / size;
        normals[slot + 1] = ny / size;
        normals[slot + 2] = nz / size;
      }
    }
  }
}

/* ─── 내부 ─────────────────────────── */

function alongOf(col: number): number {
  return (col / (COLS - 1)) * 2 * HALF - HALF;
}

// 밑에 있는 것들이 밀어 올리는 높이: 가까운 것끼리는 하나의 부드러운 언덕이 된다
function liftAt(bumps: readonly Bump[], x: number, z: number, floor: number): number {
  let sum = 0;
  for (const bump of bumps) {
    const dx = x - bump.x,
      dz = z - bump.z,
      reach = bump.radius + 0.3;
    const away = dx * dx + dz * dz;
    if (away >= reach * reach) continue;
    const rise = bump.top + 0.05 - floor;
    if (rise <= 0) continue;
    const near = 1 - Math.sqrt(away) / reach,
      steep = near * 1.5,
      soft = unit(steep),
      hill = rise * soft * soft * (3 - 2 * soft);
    sum += hill * hill * hill * hill;
  }
  return Math.pow(sum, 0.25);
}

// 누빈 칸마다 볼록하고 칸 사이는 눌려 있다. 잔주름을 조금 더한다
function reliefAt(col: number, row: number): number {
  const u = alongOf(col),
    w = (row / (ROWS - 1)) * LENGTH;
  const across = u / CELL,
    down = w / CELL,
    bulge = hill(across) * hill(down),
    middle = Math.abs(bulge);
  const puff = Math.pow(middle, 0.42) * 0.062;
  const drift = w * 3.7,
    wander = swing(w, 5) - w * 8.1;
  const crease = swing(u, 5.1, 0.012, drift) + swing(u, 11.3, 0.007, wander);
  return puff + crease - 0.03;
}

// 크림색 바탕에 누빈 줄을 따라가는 격자. 윗자락은 안감을 접어 넘긴 띠
function quiltTexture(): THREE.CanvasTexture {
  const size = 1024;
  const perU = size / (2 * HALF),
    perW = size / LENGTH;
  return paintTexture(size, size, (pen) => {
    pen.fillStyle = BEDDING.cloth;
    pen.fillRect(0, 0, size, size);
    const middle = size / 2;
    pen.fillStyle = BEDDING.check;
    for (let i = -6; i <= 6; i += 1) {
      const wide = i % 2 === 0 ? 22 : 10,
        left = middle + i * CELL * perU - wide / 2;
      pen.globalAlpha = i % 2 === 0 ? 0.62 : 0.3;
      pen.fillRect(left, 0, wide, size);
    }
    for (let i = 0; i <= 9; i += 1) {
      const wide = i % 2 === 0 ? 26 : 12,
        top = i * CELL * perW - wide / 2;
      pen.globalAlpha = i % 2 === 0 ? 0.62 : 0.3;
      pen.fillRect(0, top, size, wide);
    }
    pen.globalAlpha = 1;
    // 접어 넘긴 안감과 그 끝의 흰 바늘땀
    const cuff = CELL * perW,
      stitch = cuff - 18;
    pen.fillStyle = BEDDING.lining;
    pen.fillRect(0, 0, size, cuff);
    pen.strokeStyle = BEDDING.cloth;
    pen.lineWidth = 4;
    pen.setLineDash([16, 12]);
    pen.beginPath();
    pen.moveTo(0, stitch);
    pen.lineTo(size, stitch);
    pen.stroke();
  });
}
