import * as THREE from "three";

import { toyCat } from "@/lib/game-kit/critters";
import { Solid } from "@/lib/game-kit/solid";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import { FINALE } from "./rules";
import type { Note, Way } from "./rules";

// 노래방: 소파와 미러볼, 막대가 춤추는 벽, 마이크를 잡은 고양이 둘. 머리 위 노래방 화면으로 화살표가 오고,
// 그 아래 가사 줄이 하트만큼 칠해진다

/** 띠: 고리의 자리와 높이, 1초에 가는 거리(m) */
export const LANE = { ring: 0, y: 2.34, z: 0.3, speed: 0.98 } as const;
const PAINT: Record<Way, string> = {
  left: "#4db8ff",
  right: "#ff6f91",
  up: "#ffc93c",
  down: "#4fd68b",
};
const FLIPPED = "#9b5cff";
const TURN: Record<Way, number> = { up: 0, left: Math.PI / 2, down: Math.PI, right: -Math.PI / 2 };
const MOODS = [
  { wall: "#5b3fa8", bars: "#ff8fb8" },
  { wall: "#3f57b8", bars: "#7fe0ff" },
  { wall: "#7a2f9e", bars: "#ffd25e" },
  { wall: "#c2386f", bars: "#fff08a" },
  { wall: "#1d1740", bars: "#ffd25e" },
] as const;
const BARS = 9,
  SPOTS = 16,
  ARROWS = 12,
  /** 가사 한 줄의 낱말 */
  WORDS = [0.26, 0.4, 0.2, 0.34, 0.3, 0.18] as const;

interface Arrow {
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  horns: THREE.Object3D;
}

/** 방과 띠 */
export class Room {
  readonly root = new THREE.Group();
  private readonly wall = new THREE.MeshStandardMaterial({ roughness: 0.9 });
  private readonly glow = new THREE.MeshStandardMaterial({ roughness: 0.5 });
  private readonly bars: THREE.Mesh[] = [];
  private readonly cats: THREE.Mesh[] = [];
  private readonly spots: THREE.Mesh[] = [];
  private readonly ball: THREE.Mesh;
  private readonly ring: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly arrows: Arrow[] = [];
  private readonly words: {
    mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
    upTo: number;
  }[] = [];
  private readonly beam: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private isFinale = false;
  /** 놓치고 지난 시간이 이만큼 남았다(초) */
  private gasp = 0;
  private readonly gone = new Map<number, number>();
  private readonly tint = new THREE.Color();
  private pulse = 0;
  private thump = 0;

  constructor(toy: THREE.Material) {
    const { root } = this;
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 12),
      new THREE.MeshStandardMaterial({ color: "#6d4bb5", roughness: 0.55 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.07;
    floor.receiveShadow = true;
    const sheet = new THREE.PlaneGeometry(14, 9),
      back = new THREE.Mesh(sheet, this.wall);
    back.position.set(0, 3, -2.1);
    back.receiveShadow = true;
    const quarter = Math.PI / 2;
    const stand = new Solid()
      .tube(1.5, 1.56, 0.08, "#ffd9ec", { at: [0, -0.045, 0.05] })
      .ring(1.5, 0.045, "#ff8fb8", { at: [0, 0, 0.05], turn: [quarter, 0, 0] })
      // 소파
      .box([2.5, 0.34, 0.95], "#ff9fbd", { at: [0, 0.2, -1.3] }, 0.12)
      .box([2.6, 0.62, 0.28], "#ff86ac", { at: [0, 0.62, -1.82] }, 0.13)
      .box([0.28, 0.5, 0.95], "#ff86ac", { at: [-1.32, 0.3, -1.3] }, 0.12)
      .box([0.28, 0.5, 0.95], "#ff86ac", { at: [1.32, 0.3, -1.3] }, 0.12)
      .box([0.4, 0.3, 0.16], "#caf15e", { at: [0.98, 0.52, -1.5], turn: [-0.3, -0.2, 0.1] }, 0.07)
      // 스피커
      .box([0.55, 1.1, 0.5], "#3a2a66", { at: [-2.1, 0.55, -1.3] }, 0.08)
      .box([0.55, 1.1, 0.5], "#3a2a66", { at: [2.1, 0.55, -1.3] }, 0.08)
      .tube(0.18, 0.18, 0.05, "#caf15e", { at: [-2.1, 0.75, -1.04], turn: [quarter, 0, 0] })
      .tube(0.18, 0.18, 0.05, "#caf15e", { at: [2.1, 0.75, -1.04], turn: [quarter, 0, 0] })
      .mesh(toy);
    root.add(floor, back, stand);
    for (let i = 0; i < BARS; i += 1) {
      const shape = new THREE.BoxGeometry(0.24, 1, 0.1);
      shape.translate(0, 0.5, 0);
      const bar = new THREE.Mesh(shape, this.glow),
        x = (i - (BARS - 1) / 2) * 0.36;
      bar.position.set(x, 1.02, -2);
      this.bars.push(bar);
    }
    const mirror = new THREE.IcosahedronGeometry(0.3, 2),
      shiny = new THREE.MeshStandardMaterial({
        color: "#e8ecff",
        roughness: 0.15,
        metalness: 0.35,
        flatShading: true,
        emissive: "#8f8fd8",
        emissiveIntensity: 0.35,
      });
    this.ball = new THREE.Mesh(mirror, shiny);
    this.ball.position.set(0, 3.45, -0.7);
    const string = new Solid().tube(0.012, 0.012, 2, "#ffffff", { at: [0, 4.7, -0.7] }).mesh(toy);
    string.castShadow = false;
    root.add(...this.bars, this.ball, string);
    const dot = new THREE.CircleGeometry(0.11, 14);
    for (let i = 0; i < SPOTS; i += 1) {
      const light = new THREE.MeshBasicMaterial({
        color: ["#ffffff", "#ffd0ea", "#caf15e", "#a8e6ff"][i % 4],
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
      });
      const shape = dot.clone(),
        spot = new THREE.Mesh(shape, light);
      this.spots.push(spot);
      root.add(spot);
    }
    dot.dispose();
    for (const side of [-1, 1]) {
      const fur = side < 0 ? "#5b5560" : "#f0a35e",
        cat = toyCat(toy, fur),
        catX = side * 0.98,
        micX = side * 0.82;
      cat.scale.setScalar(1.25);
      cat.position.set(catX, 0, 0.45);
      cat.rotation.y = -side * 0.35;
      const mic = new Solid()
        .tube(0.1, 0.11, 0.03, "#3a2a66", { at: [0, 0.015, 0] })
        .tube(0.012, 0.012, 0.36, "#d9dcf0", { at: [0, 0.19, 0] })
        .tube(0.022, 0.016, 0.1, "#3a2a66", { at: [0, 0.39, 0.02], turn: [-0.7, 0, 0] })
        .ball(0.035, "#ffd23f", { at: [0, 0.43, -0.015] })
        .mesh(toy);
      mic.position.set(micX, 0, 0.86);
      mic.rotation.y = -side * 0.35;
      root.add(mic);
      this.cats.push(cat);
      root.add(cat);
    }
    const cone = new THREE.ConeGeometry(1.15, 4, 28, 1, true);
    this.beam = new THREE.Mesh(
      cone,
      new THREE.MeshBasicMaterial({
        color: "#fff0b8",
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    this.beam.position.set(0, 2, -0.1);
    root.add(this.beam);
    this.ring = this.lane(toy);
    this.mood(0);
  }

  /** 판이 바뀌면 방의 빛도 바뀐다 */
  mood(stage: number) {
    this.isFinale = stage === FINALE;
    const { wall, bars } = MOODS[stage];
    this.wall.color.set(wall);
    this.glow.color.set(bars);
    this.glow.emissive.set(bars);
    this.glow.emissiveIntensity = 0.4;
  }

  /** 맞힘: 고리가 번쩍한다 */
  flash(isRight: boolean) {
    this.pulse = isRight ? 1 : 1.4;
    if (!isRight) this.gasp = 0.6;
    const color = isRight ? "#ffffff" : "#ff5d5d";
    this.ring.material.color.set(color);
  }

  /** 새 곡 */
  reset() {
    this.gone.clear();
    this.mood(0);
  }

  /** time: 곡의 시각, beats: 박자, rested: 깬 뒤의 초 */
  update(
    dt: number,
    clock: number,
    song: { notes: readonly Note[]; time: number; sung: number },
    beats: number,
    rested: number,
  ) {
    const { notes, time } = song;
    const lit = this.isFinale && rested < 0 ? 0.09 : 0,
      dim = this.beam.material.opacity;
    this.beam.material.opacity += (lit - dim) * step(dt, 4);
    for (const { mesh, upTo } of this.words) {
      const color = song.sung >= upTo ? "#caf15e" : "#7a68b8";
      mesh.material.color.set(color);
    }
    const beatPhase = beats * Math.PI * 2,
      halfPhase = beatPhase / 2,
      rise = Math.sin(halfPhase),
      hop = Math.max(0, rise),
      lively = REDUCED_MOTION ? 0.3 : 1;
    const loud = rested >= 0 ? 0.25 : 1;
    this.thump += (loud - this.thump) * step(dt, 3);
    for (const [i, bar] of this.bars.entries()) {
      const phase = beatPhase * 0.5 + i * 1.7,
        swing = Math.sin(phase),
        wave = Math.abs(swing) * 0.7 + 0.15;
      bar.scale.y = 0.2 + wave * 0.85 * this.thump * lively;
    }
    for (const [i, cat] of this.cats.entries()) {
      const side = i === 0 ? -1 : 1,
        swayPhase = halfPhase + i,
        sway = Math.sin(swayPhase) * 0.13 * this.thump;
      // 놓치면 나를 돌아보고, 끝나면 신나게 뛰다가 따라 엎드린다
      const isDone = rested >= 0,
        cheerPhase = rested * 11 + i,
        bounce = Math.sin(cheerPhase),
        cheer = isDone && rested < 1.9 ? Math.abs(bounce) * 0.3 : 0,
        rests = isDone ? THREE.MathUtils.smoothstep(rested, 2, 2.5) : 0,
        look = this.gasp > 0 || isDone ? 1 : 0,
        wanted = -side * (0.35 + look * 0.6),
        turned = (wanted - cat.rotation.y) * step(dt, 12);
      cat.position.y = (hop * 0.13 * lively * this.thump + cheer) * (1 - rests) - rests * 0.05;
      cat.rotation.z = sway * (1 - rests);
      cat.rotation.y += turned;
      cat.scale.y = 1 - rests * 0.3;
    }
    this.ball.rotation.y = clock * 0.8;
    for (const [i, spot] of this.spots.entries()) {
      const turn = clock * 0.35 * lively + (i / SPOTS) * Math.PI * 2,
        row = i % 3,
        bobPhase = turn * 1.7,
        x = Math.sin(turn) * 3.4,
        y = 2.3 + row * 0.75 + Math.cos(bobPhase) * 0.3;
      spot.position.set(x, y, -2.04);
    }
    const calmed = this.gasp - dt;
    this.gasp = Math.max(0, calmed);
    const faded = this.pulse - dt * 4;
    this.pulse = Math.max(0, faded);
    const beatIn = 1 - (beats % 1),
      big = 1 + this.pulse * 0.28 + beatIn * 0.05;
    this.ring.scale.setScalar(big);
    // 틀리면 고리가 붉게 도리질한다
    const shakePhase = this.gasp * 40;
    this.ring.position.x = LANE.ring + Math.sin(shakePhase) * this.gasp * 0.12;
    if (this.pulse === 0) this.ring.material.color.set("#caf15e");
    // 끝나면 화면이 천장으로 올라간다
    const climbed = rested * 4,
      raised = THREE.MathUtils.clamp(climbed, 0, 3);
    this.ring.parent?.position.setY(raised);
    this.place(dt, clock, notes, time, rested);
  }

  /* ─── 내부 ─────────────────────────── */

  // 화살표의 자리: 오른쪽에서 와서 고리를 지난다. 맞힌 것은 커지며 사라지고 놓친 것은 떨어진다
  private place(dt: number, clock: number, notes: readonly Note[], time: number, rested: number) {
    for (const { mesh } of this.arrows) mesh.visible = false;
    if (rested >= 0) return;
    for (const note of notes) {
      const { mesh, horns } = this.arrows[note.id % ARROWS],
        ahead = (note.at - time) * LANE.speed;
      if (ahead > 1.14) continue;
      let x = LANE.ring + ahead,
        y = LANE.y,
        size = this.isFinale ? 1.3 : 1;
      const base = size;
      if (note.verdict) {
        const since = (this.gone.get(note.id) ?? 0) + dt;
        this.gone.set(note.id, since);
        const isMissed = note.verdict === "miss",
          left = 1 - since / (isMissed ? 0.4 : 0.24);
        if (left <= 0) continue;
        x = isMissed ? x : LANE.ring;
        y -= isMissed ? since * 1.6 : 0;
        size = base * (isMissed ? left : left * (1 + since * 5));
      }
      const paint = note.isFlipped ? FLIPPED : PAINT[note.shown];
      this.tint.set(paint);
      mesh.material.color.copy(this.tint);
      mesh.visible = true;
      const front = LANE.z + 0.06;
      mesh.position.set(x, y, front);
      // 거꾸로 음표는 고개를 까딱인다
      const phase = clock * 11,
        tilt = note.isFlipped ? Math.sin(phase) * 0.14 : 0;
      mesh.rotation.z = TURN[note.shown] + tilt;
      horns.visible = note.isFlipped;
      horns.rotation.z = -TURN[note.shown];
      // 화면 끝에서 커지며 들어온다
      const inside = (1.14 - ahead) / 0.16,
        grown = size * THREE.MathUtils.clamp(inside, 0.01, 1);
      mesh.scale.setScalar(grown);
    }
  }

  private lane(toy: THREE.Material) {
    const group = new THREE.Group();
    // 천장에 매단 노래방 화면
    const { y, z } = LANE,
      middle = y - 0.09,
      rope = y + 1.5,
      behind = z - 0.17,
      glass = z - 0.12,
      wordY = y - 0.37,
      wordZ = z - 0.08;
    const strip = new Solid()
      .box([2.5, 0.92, 0.1], "#ffb3d1", { at: [0, middle, behind] }, 0.05)
      .box([2.34, 0.78, 0.06], "#2c1d57", { at: [0, middle, glass] }, 0.03)
      .tube(0.02, 0.02, 2.4, "#e8ecff", { at: [-0.85, rope, behind] })
      .tube(0.02, 0.02, 2.4, "#e8ecff", { at: [0.85, rope, behind] })
      .mesh(toy);
    strip.castShadow = false;
    const whole = WORDS.reduce((sum, wide) => sum + wide, 0),
      gap = 0.06;
    let at = -(whole + gap * (WORDS.length - 1)) / 2,
      sung = 0;
    for (const wide of WORDS) {
      const pieces = 3,
        each = wide / pieces,
        // 조각 사이에 금이 비치지 않게 조금 겹친다
        lapped = each + 0.002;
      for (let i = 0; i < pieces; i += 1) {
        const piece = new THREE.Mesh(
          new THREE.PlaneGeometry(lapped, 0.07),
          new THREE.MeshBasicMaterial(),
        );
        const x = at + each * (i + 0.5);
        piece.position.set(x, wordY, wordZ);
        sung += each;
        const upTo = sung / whole;
        this.words.push({ mesh: piece, upTo });
        group.add(piece);
      }
      at += wide + gap;
    }
    const hoop = new THREE.TorusGeometry(0.235, 0.03, 10, 36),
      lime = new THREE.MeshBasicMaterial({ color: "#caf15e" }),
      ring = new THREE.Mesh(hoop, lime);
    ring.position.set(LANE.ring, LANE.y, LANE.z);
    group.add(strip, ring);
    const shape = new THREE.Shape();
    shape.moveTo(0, 0.17);
    shape.lineTo(0.16, 0.0);
    shape.lineTo(0.065, 0.0);
    shape.lineTo(0.065, -0.15);
    shape.lineTo(-0.065, -0.15);
    shape.lineTo(-0.065, 0.0);
    shape.lineTo(-0.16, 0.0);
    shape.closePath();
    for (let i = 0; i < ARROWS; i += 1) {
      const body = new THREE.ExtrudeGeometry(shape, {
        depth: 0.05,
        bevelSize: 0.02,
        bevelThickness: 0.02,
        bevelSegments: 3,
      });
      const paint = new THREE.MeshStandardMaterial({ roughness: 0.35 }),
        mesh = new THREE.Mesh(body, paint);
      const spike = new THREE.ConeGeometry(0.035, 0.09, 8),
        otherSpike = spike.clone();
      const horns = new Solid()
        .add(spike, "#ffd23f", { at: [-0.09, 0.205, 0.03], turn: [0, 0, 0.3] })
        .add(otherSpike, "#ffd23f", { at: [0.09, 0.205, 0.03], turn: [0, 0, -0.3] })
        .mesh(toy);
      mesh.add(horns);
      mesh.visible = false;
      this.arrows.push({ mesh, horns });
      group.add(mesh);
    }
    this.root.add(group);
    return ring;
  }
}

/* ─── 내부 ─────────────────────────── */

/** 한 프레임에 다가가는 몫. 프레임이 길어도 지나치지 않는다 */
function step(dt: number, speed: number): number {
  const share = dt * speed;
  return Math.min(1, share);
}
