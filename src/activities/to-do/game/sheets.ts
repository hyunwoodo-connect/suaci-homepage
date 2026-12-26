import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";

import { cellX, cellY } from "./board";
import type { Note } from "./board";
import { DOODLE_CELL, DOODLE_GRID, createDoodles } from "./doodles";
import { PAPER, PLAIN_PAPERS, URGENT_UNDER } from "./palette";
import { HALF_WIDTH } from "./rules";

// 포스트잇 종이들: 벽에 붙은 것, 팔랑이며 떨어지는 것, 바닥에 쌓인 것. 모두 한 번에 그린다(InstancedMesh)

/** 종이 한 장의 크기(m) */
const SIZE = 0.41;
/** 벽에서 살짝 뜬 깊이와, 바닥에 쌓이는 깊이의 범위 */
const WALL_Z = 0.012,
  HEAP_FROM = 0.75,
  HEAP_TO = 1.7;
/** 한꺼번에 그리는 종이의 수와, 바닥에 남겨 두는 수 */
const MOST = 260,
  HEAP_MOST = 96;
/** 떨어지는 빠르기 */
const GRAVITY = 7.5,
  DRAG = 1.6;
/** 붙을 때 손바닥으로 치는 시간(초) */
const SLAP_SECONDS = 0.26;

type State = "stuck" | "falling" | "heap";

interface Sheet {
  state: State;
  noteId: number;
  /** 급한 일의 아랫장인가 */
  isUnder: boolean;
  /** 눈길을 끌어야 하는 종류인가(들썩인다) */
  isSpecial: boolean;
  at: THREE.Vector3;
  speed: THREE.Vector3;
  /** 도는 각: 옆으로 돌기(yaw)·위 끝을 축으로 젖히기(flap)·기울기(roll)와 그 빠르기 */
  turn: THREE.Vector3;
  spin: THREE.Vector3;
  color: THREE.Color;
  cell: number;
  age: number;
  phase: number;
  /** 붙어 있을 때의 기울기와 맞은 뒤 들썩임 */
  lean: number;
  kick: number;
  /** 바닥에 누울 각 */
  rest: number;
  /** 붙기까지 기다리는 시간(처음 벽이 차례로 붙는다) */
  wait: number;
}

/** 포스트잇 종이들 */
export class Sheets {
  readonly root = new THREE.Group();
  private readonly mesh: THREE.InstancedMesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial>;
  private readonly cells: THREE.InstancedBufferAttribute;
  private readonly doodles = createDoodles();
  private readonly sheets: Sheet[] = [];
  private readonly dummy = new THREE.Object3D();
  private heaped = 0;
  private time = 0;

  constructor() {
    const paper = curledPaper();
    const material = new THREE.MeshStandardMaterial({
      map: this.doodles,
      roughness: 0.82,
      side: THREE.DoubleSide,
    });
    material.onBeforeCompile = (shader) => {
      const grid = DOODLE_GRID.toFixed(1);
      // 빛을 등진 종이도 제 색이 보이게 — 날리는 종이가 거뭇해지지 않는다
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <emissivemap_fragment>",
        "#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * 0.42;",
      );
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nattribute float aCell;")
        .replace(
          "#include <uv_vertex>",
          `#include <uv_vertex>\nvMapUv = (uv + vec2(mod(aCell, ${grid}), floor(aCell / ${grid}))) / ${grid};`,
        );
    };
    this.mesh = new THREE.InstancedMesh(paper, material, MOST);
    const cellOf = new Float32Array(MOST),
      blank = new THREE.Color();
    this.cells = new THREE.InstancedBufferAttribute(cellOf, 1);
    this.cells.setUsage(THREE.DynamicDrawUsage);
    paper.setAttribute("aCell", this.cells);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.setColorAt(0, blank);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.count = 0;
    this.root.add(this.mesh);
  }

  /** 벽과 바닥을 비우고 처음 벽을 붙인다 — 아래 줄부터 차례로 착착 */
  reset(cells: readonly (Note | null)[]) {
    this.sheets.length = 0;
    this.heaped = 0;
    for (const note of cells) {
      if (!note) continue;
      const wait = 0.1 + note.row * 0.07 + Math.random() * 0.12;
      this.stick(note, false, wait);
    }
  }

  /** 한 장을 붙인다. isRedo: 놓쳐서 다시 붙은 것 */
  stick(note: Note, isRedo: boolean, wait = 0) {
    const x = cellX(note.col),
      y = cellY(note.row) + SIZE / 2;
    const isUrgent = note.kind === "urgent";
    if (isUrgent) {
      const under = this.add(note, x, y, wait);
      under.isUnder = true;
      under.color.set(URGENT_UNDER);
      under.cell = DOODLE_CELL.urgentUnder;
      under.lean = (Math.random() - 0.5) * 0.1 + 0.09;
    }
    const top = this.add(note, x, y, wait);
    top.isSpecial = note.kind !== "plain";
    if (note.kind === "plain") {
      const roll = Math.random() * PLAIN_PAPERS.length,
        pick = Math.floor(roll),
        drawn = DOODLE_CELL.plain[note.id % DOODLE_CELL.plain.length];
      top.color.set(PLAIN_PAPERS[pick]);
      top.cell = isRedo ? DOODLE_CELL.redo : drawn;
    } else {
      top.color.set(PAPER[note.kind]);
      top.cell = DOODLE_CELL[note.kind];
    }
    if (isUrgent) top.at.z += 0.012;
  }

  /** 급한 일의 윗장만 떨어진다 */
  dent(note: Note, vx: number, vy: number) {
    for (const sheet of this.sheets) {
      if (sheet.noteId !== note.id || sheet.state !== "stuck") continue;
      if (sheet.isUnder) sheet.kick = 1;
      else this.drop(sheet, vx, vy);
    }
  }

  /** 그 포스트잇의 종이가 모두 떨어진다(공이 민 쪽으로) */
  tear(note: Note, vx: number, vy: number) {
    for (const sheet of this.sheets)
      if (sheet.noteId === note.id && sheet.state === "stuck") this.drop(sheet, vx, vy);
    // 옆에 붙은 것들도 바람에 들썩인다
    const x = cellX(note.col),
      y = cellY(note.row);
    for (const sheet of this.sheets) {
      if (sheet.state !== "stuck") continue;
      const dx = sheet.at.x - x,
        dy = sheet.at.y - SIZE / 2 - y,
        far = Math.hypot(dx, dy),
        gust = 0.8 - far;
      if (far < 0.75) sheet.kick = Math.max(sheet.kick, gust);
    }
  }

  /** 바닥에 쌓인 종이를 공중으로 날린다(다 뗀 순간) */
  toss() {
    for (const sheet of this.sheets) {
      if (sheet.state !== "heap") continue;
      sheet.state = "falling";
      sheet.age = 0;
      const vx = rand(1.7),
        vy = 4.5 + Math.random() * 5.5,
        spinX = rand(5),
        spinY = rand(9),
        spinZ = rand(5);
      sheet.speed.set(vx, vy, 0);
      sheet.spin.set(spinX, spinY, spinZ);
    }
    this.heaped = 0;
  }

  /** 한 프레임 */
  update(dt: number) {
    this.time += dt;
    const { sheets, mesh, dummy } = this;
    for (const sheet of sheets) {
      if (sheet.wait > 0) sheet.wait -= dt;
      else if (sheet.state === "stuck") this.flutter(sheet, dt);
      else if (sheet.state === "falling") this.fall(sheet, dt);
      else this.settle(sheet, dt);
    }
    let count = 0;
    for (const sheet of sheets) {
      if (sheet.wait > 0 || count >= MOST) continue;
      const slap = sheet.state === "stuck" ? this.slapOf(sheet) : 0,
        size = SIZE * (1 + slap * 0.55) * this.pulseOf(sheet);
      dummy.position.copy(sheet.at);
      dummy.position.z += slap * 0.7;
      dummy.rotation.set(sheet.turn.x, sheet.turn.y, sheet.turn.z, "YXZ");
      dummy.scale.set(size, size, size);
      dummy.updateMatrix();
      mesh.setMatrixAt(count, dummy.matrix);
      mesh.setColorAt(count, sheet.color);
      this.cells.setX(count, sheet.cell);
      count += 1;
    }
    mesh.count = count;
    mesh.instanceMatrix.needsUpdate = true;
    this.cells.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  /** 치운다 */
  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.doodles.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  private add(note: Note, x: number, y: number, wait: number): Sheet {
    const sheet: Sheet = {
      state: "stuck",
      noteId: note.id,
      isUnder: false,
      isSpecial: false,
      at: new THREE.Vector3(x, y, WALL_Z),
      speed: new THREE.Vector3(),
      turn: new THREE.Vector3(),
      spin: new THREE.Vector3(),
      color: new THREE.Color(),
      cell: 0,
      age: 0,
      phase: Math.random() * 6.28,
      lean: (Math.random() - 0.5) * 0.14,
      kick: 0,
      rest: 0,
      wait,
    };
    sheet.turn.z = sheet.lean;
    this.sheets.push(sheet);
    return sheet;
  }

  // 붙은 지 얼마 안 됐으면 손바닥에 눌려 커졌다 돌아온다(1 → 0, 살짝 되튄다)
  private slapOf(sheet: Sheet): number {
    if (sheet.age >= SLAP_SECONDS) return 0;
    const t = sheet.age / SLAP_SECONDS,
      back = 1 - t,
      arc = t * Math.PI * 1.5,
      swing = Math.cos(arc);
    return back * back * swing;
  }

  private pulseOf(sheet: Sheet): number {
    if (sheet.state !== "stuck" || !sheet.isSpecial) return 1;
    const at = this.time * 5 + sheet.phase,
      beat = Math.sin(at);
    return 1 + beat * 0.035;
  }

  // 붙어 있는 동안: 아래 끝이 바람에 살랑이고, 맞으면 크게 들썩였다 가라앉는다
  private flutter(sheet: Sheet, dt: number) {
    sheet.age += dt;
    sheet.kick *= 1 - ease(5, dt);
    const air = this.time * 1.7 + sheet.phase,
      rattle = sheet.age * 34,
      breeze = Math.sin(air) * 0.035,
      slapping = Math.sin(rattle) * sheet.kick * 0.5;
    sheet.turn.x = -0.03 + breeze - sheet.kick * 0.25 + slapping;
    sheet.turn.z = sheet.lean + slapping * 0.2;
  }

  private drop(sheet: Sheet, vx: number, vy: number) {
    sheet.state = "falling";
    sheet.age = 0;
    sheet.rest = 0.25 + Math.random() * 0.9;
    const up = Math.max(0, vy) * 0.28 + 1.2 + Math.random() * 1.4,
      out = 0.9 + Math.random() * 2.1;
    const side = vx * 0.24 + rand(1.3),
      spinX = rand(9) - 3,
      spinY = rand(7),
      spinZ = rand(8);
    sheet.speed.set(side, up, out);
    sheet.spin.set(spinX, spinY, spinZ);
  }

  // 팔랑팔랑: 좌우로 미끄러지며 돌다가 바닥에 닿으면 쌓인다
  private fall(sheet: Sheet, dt: number) {
    sheet.age += dt;
    const { at, speed, turn, spin } = sheet;
    const drift = sheet.age * 5.2 + sheet.phase,
      sway = Math.sin(drift) * 2.6;
    speed.x += (sway - speed.x * DRAG) * dt;
    speed.y -= GRAVITY * dt;
    // 종이는 공기에 걸려 일정한 빠르기로 내려온다
    if (speed.y < -2.6) speed.y += (-2.6 - speed.y) * ease(6, dt);
    speed.z *= 1 - ease(DRAG, dt);
    at.addScaledVector(speed, dt);
    const depth = Math.min(HEAP_TO, at.z);
    at.z = Math.max(WALL_Z, depth);
    const reach = HALF_WIDTH + 1.4;
    at.x = THREE.MathUtils.clamp(at.x, -reach, reach);
    turn.addScaledVector(spin, dt);
    const floor = 0.03 + this.heaped * 0.0035;
    if (at.y > floor || speed.y > 0) return;
    at.y = floor;
    if (at.z < HEAP_FROM) at.z = HEAP_FROM + Math.random() * 0.5;
    sheet.state = "heap";
    sheet.age = 0;
    this.heaped += 1;
    if (this.heaped > HEAP_MOST) this.sweep();
  }

  // 바닥에서: 비스듬히 누워 가라앉는다(납작하게 누우면 앞에서 안 보인다)
  private settle(sheet: Sheet, dt: number) {
    sheet.age += dt;
    const k = ease(9, dt),
      lying = -Math.PI / 2 + sheet.rest;
    sheet.turn.x += (lying - sheet.turn.x) * k;
    sheet.turn.z += (0 - sheet.turn.z) * k;
  }

  // 너무 쌓이면 가장 오래된 것을 치운다
  private sweep() {
    const oldest = this.sheets.findIndex((sheet) => sheet.state === "heap");
    if (oldest < 0) return;
    this.sheets.splice(oldest, 1);
    this.heaped -= 1;
  }
}

/* ─── 내부 ─────────────────────────── */

function rand(range: number): number {
  return (Math.random() - 0.5) * 2 * range;
}

// 위 끝이 붙고 아래 끝이 살짝 들뜬 종이. 위 끝 가운데가 원점이라 거기를 축으로 젖혀진다
function curledPaper(): THREE.PlaneGeometry {
  const paper = new THREE.PlaneGeometry(1, 1, 3, 6);
  paper.translate(0, -0.5, 0);
  const position = paper.attributes.position;
  for (let i = 0; i < position.count; i += 1) {
    const down = -position.getY(i),
      side = position.getX(i),
      corner = Math.max(0, side) * down * down * 0.1,
      lift = down * down * 0.07 + corner;
    position.setZ(i, lift);
  }
  paper.computeVertexNormals();
  return paper;
}
