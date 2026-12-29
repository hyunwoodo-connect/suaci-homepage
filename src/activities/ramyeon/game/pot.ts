import * as THREE from "three";

import { drawTexture, Solid, toyMaterial } from "@/lib/game-kit/solid";

import { POT } from "./stage";

// 냄비: 끓는 정도를 냄비만 보고 읽는다.
// 안쪽 벽의 굵은 초록 띠가 알맞은 높이다 — 물이 띠 안에 있으면 띠가 라임빛으로 켜지고 김이 오른다.
// 띠 아래로 꺼지면 식는 것이다: 김이 끊기고 물이 파래지고 살얼음 같은 테가 낀다.
// 띠 위(테두리)에 닿으면 흰 거품 뚜껑이 부풀다가 벽을 타고 흘러내린다

/** 냄비의 반지름과 높이(m) */
export const RIM = 0.19;
/** 냄비의 깊이(m) */
export const DEEP = 0.2;
/** 바닥의 반지름, 불꽃이 도는 반지름, 손잡이의 자리 */
const FLOOR = RIM * 0.92,
  FLAME_AT = RIM + 0.025,
  EAR = RIM + 0.04,
  EAR_Y = DEEP - 0.035;
/** 알맞은 띠의 아래 끝 높이, 물이 가장 낮을 때 띠 아래로 꺼지는 깊이, 띠의 위 끝이 테두리에서 내려온 거리 */
const MARK = 0.105,
  SINK = 0.055,
  BAND_GAP = 0.014;
/** 잔거품의 수, 김 덩이의 수, 벽을 타고 흐르는 거품 줄기의 수 */
const BUBBLES = 46,
  PUFFS = 7,
  DRIPS = 6;
/** 거품 뚜껑이 가장 부풀었을 때의 높이(m) */
const DOME = 0.1;

/** 이번 프레임의 냄비 */
export interface PotFrame {
  dt: number;
  time: number;
  /** 열, 넘침 거품, 식음(0..1) */
  heat: number;
  foam: number;
  chill: number;
  /** 끓는 높이: 0 이면 알맞은 띠의 아래 끝(눈금), 1 이면 냄비 테두리(넘치기 직전) */
  level: number;
  /** 지금 알맞은 띠 안인가 */
  isRight: boolean;
  /** 이 그릇에 넣은 재료 */
  hasNoodle: boolean;
  hasSoup: boolean;
  hasEgg: boolean;
  /** 불 손잡이를 민 정도(0..1) */
  fire: number;
  /** 방금 넘쳤는가(수습 중) */
  isSpilt: boolean;
  /** 그릇에 담는 중인가 */
  isServing: boolean;
}

type Paint = THREE.MeshStandardMaterial;
type Glow = THREE.MeshBasicMaterial;

/** 0..1 의 고른 값: 같은 씨앗이면 늘 같다 */
function scatter(seed: number, salt = 0): number {
  const turn = (seed + salt) * 127.1,
    wave = Math.sin(turn) * 43758.5453;
  return wave - Math.floor(wave);
}

/** 그 높이에서 냄비 안쪽의 반지름 */
function wallAt(y: number): number {
  const ratio = y / DEEP,
    share = THREE.MathUtils.clamp(ratio, 0, 1);
  return FLOOR + (RIM - FLOOR) * share - 0.006;
}

/** 냄비와 그 안 */
export class Pot {
  readonly root = new THREE.Group();
  /** 지금 물 높이(냄비 바닥에서, m) — 국자와 재료가 읽는다 */
  surface = MARK - SINK;
  private readonly material = toyMaterial();
  private readonly soup: THREE.Mesh<THREE.BufferGeometry, Paint>;
  private readonly cap: THREE.Mesh<THREE.BufferGeometry, Paint>;
  private readonly puddle: THREE.Mesh<THREE.BufferGeometry, Paint>;
  private readonly noodle: THREE.Mesh;
  private readonly egg: THREE.Mesh;
  private readonly bubbles: THREE.InstancedMesh;
  private readonly drips: THREE.Mesh[] = [];
  private readonly steam: THREE.Mesh<THREE.BufferGeometry, Glow>[] = [];
  private readonly flames: THREE.Mesh<THREE.BufferGeometry, Glow>[] = [];
  private readonly clear = new THREE.Color("#a9dcf5");
  private readonly red = new THREE.Color("#ff7a3c");
  private readonly cold = new THREE.Color("#4f86e0");
  private readonly band: THREE.Mesh<THREE.BufferGeometry, Glow>;
  private readonly rime: THREE.Mesh<THREE.BufferGeometry, Glow>;
  private readonly dim = new THREE.Color("#2f8f5b");
  private readonly lit = new THREE.Color("#b6f23c");
  private readonly wanted = new THREE.Color();
  private readonly spot = new THREE.Matrix4();
  private readonly at = new THREE.Vector3();
  private readonly size = new THREE.Vector3();
  private readonly still = new THREE.Quaternion();
  private frothMap: THREE.Texture | null = null;
  private spilt = 0;

  constructor() {
    this.root.position.set(POT.x, POT.y, POT.z);
    const wall = new THREE.CylinderGeometry(RIM, FLOOR, DEEP, 32, 1, true),
      base = new THREE.CylinderGeometry(FLOOR, FLOOR, 0.02, 32),
      half = DEEP / 2,
      bandTall = DEEP - BAND_GAP - MARK,
      bandTop = wallAt(DEEP) - 0.001,
      bandFoot = wallAt(MARK) - 0.001,
      bandY = MARK + bandTall / 2,
      strip = new THREE.CylinderGeometry(bandTop, bandFoot, bandTall, 32, 1, true),
      stripPaint = new THREE.MeshBasicMaterial({ color: this.dim, side: THREE.BackSide }),
      frost = new THREE.TorusGeometry(1, 0.05, 6, 32),
      frostPaint = new THREE.MeshBasicMaterial({
        color: "#eaf6ff",
        transparent: true,
        opacity: 0,
      }),
      body = new Solid()
        .add(wall, "#ffd23f", { at: [0, half, 0] })
        .add(base, "#e9b92c", { at: [0, 0.01, 0] })
        .ring(RIM, 0.012, "#fff0a8", { at: [0, DEEP, 0], turn: [1.5708, 0, 0] })
        .box([0.1, 0.024, 0.05], "#3a3a44", { at: [EAR, EAR_Y, 0] }, 0.01)
        .box([0.1, 0.024, 0.05], "#3a3a44", { at: [-EAR, EAR_Y, 0] }, 0.01)
        .mesh(this.material);
    this.band = new THREE.Mesh(strip, stripPaint);
    this.band.position.y = bandY;
    this.rime = new THREE.Mesh(frost, frostPaint);
    this.rime.rotation.x = Math.PI / 2;
    this.root.add(this.band, this.rime);
    const inner = body.material;
    if (inner instanceof THREE.Material) inner.side = THREE.DoubleSide;
    const water = new THREE.CylinderGeometry(1, 1, 0.012, 32),
      paint = new THREE.MeshStandardMaterial({ color: this.clear, roughness: 0.25 });
    this.soup = new THREE.Mesh(water, paint);
    const froth = this.buildFroth(),
      around = Math.PI * 2,
      quarter = Math.PI / 2,
      dome = new THREE.SphereGeometry(1, 28, 12, 0, around, 0, quarter);
    this.cap = new THREE.Mesh(dome, froth);
    const pool = new THREE.CylinderGeometry(1, 1, 0.008, 28);
    this.puddle = new THREE.Mesh(pool, froth);
    this.puddle.position.y = -0.03;
    this.noodle = this.buildNoodle();
    this.egg = new Solid()
      .ball(0.06, "#ffffff", { at: [0, 0, 0], size: [1.2, 0.3, 1] })
      .ball(0.028, "#ffb52e", { at: [0, 0.012, 0], size: [1, 0.7, 1] })
      .mesh(this.material);
    const bead = new THREE.SphereGeometry(1, 8, 6),
      sheen = new THREE.MeshStandardMaterial({
        color: "#ffffff",
        roughness: 0.15,
        transparent: true,
        opacity: 0.82,
      });
    this.bubbles = new THREE.InstancedMesh(bead, sheen, BUBBLES);
    this.bubbles.frustumCulled = false;
    this.root.add(body, this.soup, this.cap, this.puddle, this.noodle, this.egg, this.bubbles);
    this.buildDrips(froth);
    this.buildSteam();
    this.buildFlames();
  }

  update(frame: PotFrame) {
    const { dt, time, heat, foam, chill, isServing } = frame;
    const quick = dt * 9,
      ease = Math.min(1, quick);
    this.burn(frame);
    // 물 높이: 눈금(0)과 테두리(1) 사이. 약하면 눈금 아래로 꺼진다
    const level = THREE.MathUtils.clamp(frame.level, -1, 1),
      room = level >= 0 ? DEEP - MARK - 0.012 : SINK,
      goal = MARK + level * room;
    this.surface += (goal - this.surface) * ease;
    const over = heat - 0.3,
      rolling = Math.max(0, over),
      wavePhase = time * 11,
      wave = Math.sin(wavePhase) * 0.004 * rolling,
      top = this.surface + wave,
      wide = wallAt(top);
    this.soup.position.y = top;
    this.soup.scale.set(wide, 1, wide);
    this.soup.visible = !isServing;
    // 국물 빛: 스프를 넣으면 붉고, 띠 아래로 꺼지면 바로 파래진다(식을수록 더)
    const tinted = frame.hasSoup ? this.red : this.clear,
      sunk = -level * 2.4,
      under = THREE.MathUtils.clamp(sunk, 0, 0.6),
      blue = under + chill * 0.5,
      dull = Math.min(0.92, blue);
    this.wanted.copy(tinted).lerp(this.cold, dull);
    this.soup.material.color.lerp(this.wanted, ease);
    // 알맞은 띠: 그 안에 있으면 라임빛으로 켜진다. 식으면 물 가장자리에 흰 살얼음 테가 낀다
    const glow = frame.isRight ? this.lit : this.dim;
    this.band.material.color.lerp(glow, ease);
    this.band.visible = !isServing;
    const icy = THREE.MathUtils.clamp(sunk, 0, 1) * 0.55 + chill * 0.45,
      rimeWide = wide - 0.012;
    this.rime.visible = !isServing && icy > 0.05;
    this.rime.position.y = top + 0.008;
    this.rime.scale.set(rimeWide, rimeWide, 0.3);
    this.rime.material.opacity = Math.min(1, icy);
    this.noodle.visible = frame.hasNoodle && !isServing;
    this.egg.visible = frame.hasEgg && !isServing;
    this.noodle.rotation.y = time * 0.9;
    this.noodle.position.y = top + 0.004;
    const eggY = top + 0.014;
    this.egg.position.set(-0.05, eggY, 0.05);
    this.froth(frame, top, wide);
    this.boil(frame, top, wide);
    this.puff(frame, top);
    // 넘치려 하면 냄비가 달그락거린다
    const rattlePhase = time * 43,
      rattle = Math.sin(rattlePhase) * 0.035 * foam;
    this.root.rotation.z = isServing ? 0 : rattle;
  }

  dispose() {
    this.root.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return;
      node.geometry.dispose();
      const paint: unknown = node.material;
      if (paint instanceof THREE.Material && paint !== this.material) paint.dispose();
    });
    this.frothMap?.dispose();
    this.material.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  // 불꽃: 손잡이를 밀수록 크고 붉다
  private burn({ time, fire }: PotFrame) {
    const glow = fire > 0.5 ? "#ff8a3c" : "#3aa8ff";
    this.flames.forEach((flame, index) => {
      const phase = time * 17 + index * 1.9,
        lick = 1 + Math.sin(phase) * 0.18,
        tall = (0.5 + fire * 1.6) * lick,
        wide = 1 + fire * 0.8;
      flame.scale.set(wide, tall, wide);
      flame.position.y = -0.045 + tall * 0.04;
      flame.material.color.set(glow);
    });
  }

  // 거품 뚜껑: 테두리에 닿으면 부풀고, 더 차면 벽을 타고 흘러내린다. 넘치면 바닥에 고인다
  private froth(frame: PotFrame, top: number, wide: number) {
    const { dt, time, foam, level, isSpilt, isServing } = frame;
    const near = (level - 0.8) / 0.2,
      brim = THREE.MathUtils.clamp(near, 0, 1),
      climb = level * 2,
      rising = THREE.MathUtils.clamp(climb, 0, 1),
      swell = isSpilt ? 0.8 : foam * rising,
      throbPhase = time * 13,
      throb = 1 + Math.sin(throbPhase) * 0.07,
      tall = (0.012 * brim + DOME * swell) * throb,
      over = 1 + swell * 0.07,
      girth = wide * over;
    this.cap.visible = !isServing && (brim > 0.02 || swell > 0.02);
    this.cap.position.y = top + 0.004;
    this.cap.scale.set(girth, tall, girth);
    const run = (foam - 0.3) / 0.7,
      flowing = isSpilt ? 1 : THREE.MathUtils.clamp(run, 0, 1);
    this.drips.forEach((drip, index) => {
      const lag = scatter(index, 3) * 0.4,
        share = 0.45 + scatter(index, 9) * 0.55,
        ahead = flowing - lag,
        run = Math.max(0.001, ahead) / (1 - lag),
        long = run * share * (DEEP + 0.03),
        fat = 0.7 + scatter(index, 5) * 0.8;
      drip.visible = flowing > lag && !isServing;
      drip.scale.set(fat, long, fat);
      drip.position.y = DEEP - long / 2;
    });
    const spiltGoal = isSpilt ? 1 : 0,
      slow = dt * 4,
      ease = Math.min(1, slow);
    this.spilt += (spiltGoal - this.spilt) * ease;
    const pool = RIM * (1 + this.spilt * 0.42);
    this.puddle.visible = this.spilt > 0.03;
    this.puddle.scale.set(pool, 1, pool);
  }

  // 잔거품: 작고 많고 터진다. 뜨거울수록 많이, 빨리 올라온다
  private boil({ time, heat, level, foam, chill, isServing }: PotFrame, top: number, wide: number) {
    const sunk = Math.min(0, level) * 3,
      warm = (heat - 0.3) * 1.6 + Math.max(0, level) * 0.5 + sunk - chill,
      lively = isServing ? 0 : THREE.MathUtils.clamp(warm, 0, 1),
      many = BUBBLES * lively,
      shown = Math.round(many),
      pace = 1.2 + lively * 2.6,
      swell = DOME * foam;
    for (let index = 0; index < BUBBLES; index += 1) {
      const beat = time * pace * (0.7 + scatter(index) * 0.6) + scatter(index, 50) * 9,
        round = Math.floor(beat),
        life = beat - round,
        seed = index * 7.3 + round * 3.1,
        spread = scatter(seed),
        reach = Math.sqrt(spread) * (wide - 0.02),
        turn = scatter(seed, 1) * Math.PI * 2,
        arc = life * Math.PI,
        grown = Math.sin(arc),
        frothy = 1 + foam * 1.2,
        big = (0.007 + scatter(seed, 2) * 0.011) * grown * frothy,
        radius = index < shown ? big : 0,
        inward = 1 - (reach / wide) * (reach / wide),
        lift = swell * Math.max(0, inward);
      const x = Math.cos(turn) * reach,
        y = top + 0.008 + lift,
        z = Math.sin(turn) * reach;
      this.at.set(x, y, z);
      this.size.setScalar(radius);
      this.spot.compose(this.at, this.still, this.size);
      this.bubbles.setMatrixAt(index, this.spot);
    }
    this.bubbles.instanceMatrix.needsUpdate = true;
  }

  // 김: 알맞은 띠에 들어서야 오르고 뜨거울수록 짙다. 띠 아래로 꺼지면 바로 끊긴다
  private puff({ time, chill, level, isServing }: PotFrame, top: number) {
    const thick = 0.45 + level * 0.8 - chill,
      risen = level >= 0 && !isServing ? thick : 0,
      warmth = THREE.MathUtils.clamp(risen, 0, 1),
      rush = 0.4 + Math.max(0, level) * 0.5;
    this.steam.forEach((cloud, index) => {
      const drift = (time * rush + index / PUFFS) % 1,
        swayPhase = time * 2 + index * 2,
        x = Math.sin(swayPhase) * 0.06,
        y = top + 0.06 + drift * 0.26,
        z = (index % 3) * 0.04 - 0.1,
        size = 0.5 + drift * 1.1;
      cloud.position.set(x, y, z);
      cloud.scale.setScalar(size);
      cloud.material.opacity = (1 - drift) * warmth * 0.38;
    });
  }

  // 면: 구불구불한 고리 여러 겹
  private buildNoodle(): THREE.Mesh {
    const solid = new Solid();
    for (let index = 0; index < 7; index += 1) {
      const radius = 0.04 + index * 0.018,
        x = (index % 2) * 0.02 - 0.01,
        tilt = 1.5708 + (index % 3) * 0.08;
      const y = index * 0.002;
      solid.ring(radius, 0.011, "#ffe08a", { at: [x, y, 0], turn: [tilt, 0, 0] });
    }
    return solid.mesh(this.material);
  }

  // 거품의 결: 크림빛 바탕에 크고 작은 방울을 빽빽이 그린다 — 한 덩어리 찐빵이 아니라 거품으로 읽힌다
  private buildFroth(): Paint {
    const map = drawTexture(256, 256, (pen) => {
      pen.fillStyle = "#fff4dc";
      pen.fillRect(0, 0, 256, 256);
      pen.lineWidth = 2;
      pen.strokeStyle = "#e3cfa6";
      pen.fillStyle = "#ffffff";
      for (let index = 0; index < 150; index += 1) {
        const x = scatter(index, 0.3) * 256,
          y = scatter(index, 70.7) * 256,
          radius = 5 + scatter(index, 140.1) * 13,
          around = Math.PI * 2;
        pen.beginPath();
        pen.arc(x, y, radius, 0, around);
        pen.fill();
        pen.stroke();
      }
    });
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(3, 1);
    this.frothMap = map;
    return new THREE.MeshStandardMaterial({ map, roughness: 0.6 });
  }

  // 벽을 타고 흐르는 거품 줄기: 카메라 쪽 반 바퀴에 둔다
  private buildDrips(froth: Paint) {
    const streak = new THREE.CapsuleGeometry(0.016, 1, 4, 8);
    for (let index = 0; index < DRIPS; index += 1) {
      const turn = 0.25 + (index / (DRIPS - 1)) * 2.64,
        drip = new THREE.Mesh(streak, froth),
        out = RIM + 0.004;
      const x = Math.cos(turn) * out,
        z = Math.sin(turn) * out;
      drip.position.set(x, DEEP, z);
      drip.visible = false;
      this.drips.push(drip);
      this.root.add(drip);
    }
  }

  private buildSteam() {
    const puff = new THREE.SphereGeometry(0.032, 10, 8);
    for (let index = 0; index < PUFFS; index += 1) {
      const paint = new THREE.MeshBasicMaterial({
          color: "#ffffff",
          transparent: true,
          depthWrite: false,
        }),
        cloud = new THREE.Mesh(puff, paint);
      this.steam.push(cloud);
      this.root.add(cloud);
    }
  }

  private buildFlames() {
    const tongue = new THREE.ConeGeometry(0.03, 0.09, 8);
    for (let index = 0; index < 8; index += 1) {
      const glow = new THREE.MeshBasicMaterial({ color: "#3aa8ff" }),
        flame = new THREE.Mesh(tongue, glow),
        turn = (index / 8) * Math.PI * 2;
      const x = Math.cos(turn) * FLAME_AT,
        z = Math.sin(turn) * FLAME_AT;
      flame.position.set(x, -0.02, z);
      this.flames.push(flame);
      this.root.add(flame);
    }
  }
}
