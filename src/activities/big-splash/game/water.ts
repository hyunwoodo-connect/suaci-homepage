import * as THREE from "three";

import { clamp, smooth, unit } from "@/lib/game-kit/maths";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import { hump } from "./beat";
import { TOUCH } from "./rules";

// 물: 수면의 물결, 튀는 방울, 배치기의 물기둥, 고래의 물줄기. 잘 들어갔는지는 글이 아니라 물이 얼마나 튀는지로 보인다

/** 물방울의 빛깔 */
const MIST = ["#ffffff", "#d8f5ff", "#a9e6fb"] as const;
const DROPS = 260,
  RINGS = 7,
  /** 물기둥의 줄기 수와 줄기 하나의 방울 수 */
  STEMS = 13,
  BEADS = 7;

/** 솟는 물의 모양. core: 가운데 줄기의 높이(m), crown: 둘레 줄기의 높이, out·spread·lean: 둘레가 벌어진 정도 · 벌어져 가는 정도 · 끝이 휘는 정도, fat: 굵기, long: 둘레가 서 있는 시간(초), isAside: 둘레가 양옆에서만 솟나 */
interface Shape {
  core: number;
  crown: number;
  out: number;
  spread: number;
  lean: number;
  fat: number;
  long: number;
  isAside: boolean;
}
/** 가운데 줄기가 솟는 때와 서 있는 시간(초). 몸이 다 잠긴 뒤에 솟아, 몸이 다시 올라오기(UNDER) 전에 다 내려간다 */
const SUNK = 0.18,
  SPIKE = 0.2;
/** 배치기의 물벽 · 똑바로 꽂힌 가늘고 높은 한 줄기 · 판을 깨는 마지막의 가장 큰 물 · 덜 똑바른 낮고 퍼진 왕관. 둘레는 모두 몸이 다니는 자리(Lane) 밖에서 솟아 바깥으로 간다 */
const WALL: Shape = {
    core: 0,
    crown: 2.5,
    out: 1.2,
    spread: 0.45,
    lean: 0.8,
    fat: 1,
    long: 0.7,
    isAside: false,
  },
  NEEDLE: Shape = {
    core: 3.9,
    crown: 1.15,
    out: 1,
    spread: 0.7,
    lean: 1.2,
    fat: 0.5,
    long: 0.5,
    isAside: true,
  },
  CROWN: Shape = {
    core: 5.4,
    crown: 3.2,
    out: 1.4,
    spread: 0.5,
    lean: 0.8,
    fat: 0.85,
    long: 0.75,
    isAside: true,
  },
  BOWL: Shape = {
    core: 0,
    crown: 0.66,
    out: 0.85,
    spread: 1.1,
    lean: 1.2,
    fat: 0.62,
    long: 0.5,
    isAside: false,
  };

/** 몸이 차지한 자리: 두 점을 잇는 선에서 radius 안. 물은 그 안에 들어가지 못한다 */
export interface Lane {
  line: THREE.Line3;
  radius: number;
}

interface Drop {
  at: THREE.Vector3;
  by: THREE.Vector3;
  size: number;
  isLive: boolean;
}
interface Ring {
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  age: number;
  long: number;
  reach: number;
  delay: number;
}

/** 물 */
export class Water {
  readonly root = new THREE.Group();
  private readonly surface: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly drops: Drop[] = [];
  private readonly mist: THREE.InstancedMesh;
  private readonly rings: Ring[] = [];
  private readonly stems: THREE.InstancedMesh;
  private readonly foam = new THREE.MeshBasicMaterial({ color: "#f4fdff" });
  private readonly jet: THREE.Mesh;
  /** 떨어질 자리 */
  private readonly goal: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  /** 이대로 두면 물에 닿을 때의 몸: 기울면 흰빛, 똑바르면 라임 */
  private readonly ghost: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly spot = new THREE.Object3D();
  private next = 0;
  private nextRing = 0;
  private crash = { age: 9, power: 0, shape: WALL };
  /** 몸이 잠긴 뒤에 튈 방울 */
  private held: (() => void) | null = null;
  private readonly near = new THREE.Vector3();
  private readonly away = new THREE.Vector3();
  private jetAge = 9;
  private jetTop = 0;

  constructor() {
    const sheet = new THREE.PlaneGeometry(15, 11, 1, 1),
      paint = surfacePaint(),
      bead = new THREE.IcosahedronGeometry(1, 1);
    this.surface = new THREE.Mesh(sheet, paint);
    this.surface.rotation.x = -Math.PI / 2;
    this.surface.position.z = 0.6;
    this.surface.renderOrder = 2;
    this.mist = new THREE.InstancedMesh(bead, this.foam, DROPS);
    this.mist.frustumCulled = false;
    const light = new THREE.Color();
    for (let i = 0; i < DROPS; i += 1) {
      const at = new THREE.Vector3(),
        by = new THREE.Vector3(),
        tone = MIST[i % MIST.length];
      this.drops.push({ at, by, size: 0, isLive: false });
      light.set(tone);
      this.mist.setColorAt(i, light);
    }
    this.stems = new THREE.InstancedMesh(
      new THREE.SphereGeometry(1, 12, 9),
      this.foam,
      STEMS * BEADS,
    );
    this.stems.frustumCulled = false;
    for (let i = 0; i < STEMS * BEADS; i += 1) {
      const isOdd = stemOf(i) % 2 === 1,
        tone = isOdd ? "#ffffff" : "#cdf3ff";
      light.set(tone);
      this.stems.setColorAt(i, light);
    }
    for (let i = 0; i < RINGS; i += 1) {
      const mesh = new THREE.Mesh(
        new THREE.RingGeometry(0.88, 1, 48),
        new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, depthWrite: false }),
      );
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.y = 0.015;
      mesh.renderOrder = 3;
      mesh.visible = false;
      this.rings.push({ mesh, age: 9, long: 1, reach: 1, delay: 0 });
      this.root.add(mesh);
    }
    const stream = new THREE.CylinderGeometry(0.2, 0.13, 1, 14, 1);
    stream.translate(0, 0.5, 0);
    this.jet = new THREE.Mesh(stream, this.foam);
    this.goal = new THREE.Mesh(
      new THREE.RingGeometry(0.8, 1, 48),
      new THREE.MeshBasicMaterial({ color: "#caf15e", transparent: true, depthWrite: false }),
    );
    this.goal.rotation.x = -Math.PI / 2;
    this.goal.position.y = 0.02;
    this.goal.renderOrder = 3;
    this.ghost = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.13, 1.5, 6, 16),
      new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false }),
    );
    this.ghost.position.set(0, TOUCH, 0);
    this.ghost.renderOrder = 4;
    this.root.add(this.surface, this.mist, this.stems, this.jet, this.goal, this.ghost);
    this.reset();
  }

  reset() {
    for (const drop of this.drops) drop.isLive = false;
    for (const ring of this.rings) ring.mesh.visible = false;
    for (const ring of this.rings) ring.age = 9;
    this.crash.age = 9;
    this.held = null;
    this.jetAge = 9;
    this.jet.visible = false;
    this.update(0, 0, 0, null);
  }

  /** 해가 지는 만큼 물빛이 바뀐다 */
  paint(shallow: THREE.Color, glow: THREE.Color) {
    const { uniforms } = this.surface.material;
    uniforms.base.value.copy(shallow);
    uniforms.glow.value.copy(glow);
  }

  /** 잘 들어갔다. 똑바로 꽂히면 고운 물결과, 몸이 잠긴 뒤(onSunk) 가늘고 높은 한 줄기. 덜 똑바르면 낮고 퍼진 물 */
  plip(isPerfect: boolean, onSunk: () => void) {
    this.crash = { age: 0, power: 1, shape: isPerfect ? NEEDLE : BOWL };
    if (isPerfect) {
      this.ring(1.1, 0.8);
      this.ring(1.7, 1, 0.12);
      this.ring(2.3, 1.1, 0.24);
      this.held = () => {
        this.spray(12, { wide: 1.3, high: 6.4, size: 0.05, gap: 0.8 });
        onSunk();
      };
      return;
    }
    this.ring(2.4, 0.7);
    this.spray(34, { wide: 2.6, high: 2.9, size: 0.06, gap: 0.7 });
  }

  /** 판을 깨는 마지막 입수: 얼마나 똑바르든 가장 크게 터진다 */
  burst() {
    this.crash = { age: 0, power: 1, shape: CROWN };
    for (const i of [0, 1, 2, 3]) {
      const reach = 2.4 + i * 1.3,
        long = 1 + i * 0.2,
        delay = i * 0.1;
      this.ring(reach, long, delay);
    }
    this.spray(60, { wide: 1.5, high: 9, size: 0.07, gap: 1.35 });
  }

  /** 한 바퀴도 돌지 않고 떨어졌다 */
  drip() {
    this.ring(1.2, 0.8);
    this.spray(8, { wide: 0.6, high: 2, size: 0.045 });
  }

  /** 배치기(power 1)나 만 채로 풍덩: 큰 물기둥 */
  splat(power: number) {
    this.crash = { age: 0, power, shape: WALL };
    this.surge(power);
  }

  /** 물기둥 없이 물결과 방울만: 아직 솟아 있는 물기둥을 지우지 않는다 */
  surge(power: number) {
    this.ring(2.6, 0.9);
    this.ring(3.6, 1.2, 0.12);
    this.ring(4.6, 1.4, 0.24);
    const many = 95 * power;
    this.spray(many, { wide: 2.2, high: 7.6, size: 0.085, gap: 1.2 });
  }

  /** 고래가 뿜는다 */
  blow(power: number) {
    this.jetAge = 0;
    this.ring(1.7, 0.7);
    const many = 18 + power * 16,
      high = 5 + power * 2;
    this.spray(many, { wide: 1.1, high, size: 0.06, from: 1.1 });
  }

  /**
   * 떨어질 자리: 고리는 물에 가까울수록 오므라들고, 그 위의 막대는 이대로 닿을 때의 몸의 기울기다.
   * left: 닿기까지(초), 떨어지는 중이 아니면 null
   */
  aim(left: number | null, landing: number, isLined: boolean) {
    const { goal, ghost } = this;
    goal.visible = left !== null && left < 1;
    ghost.visible = goal.visible;
    if (left === null) return;
    const color = isLined ? "#caf15e" : "#ffffff";
    goal.material.color.set(color);
    ghost.material.color.set(color);
    const soon = 1 - left,
      ghostIn = soon * 4,
      goalIn = soon * 2.2,
      solid = isLined ? 0.8 : 0.9;
    ghost.material.opacity = Math.min(1, ghostIn) * solid;
    const fat = isLined ? 1.35 : 1;
    ghost.scale.set(fat, 1, fat);
    ghost.rotation.z = -landing;
    const reach = 0.42 + Math.max(0, left) * 1.3;
    goal.scale.setScalar(reach);
    goal.material.opacity = Math.min(1, goalIn);
  }

  /** 방울을 뿌린다. gap: 가운데를 이만큼(m) 비우고 양옆과 뒤에서만 튄다 */
  spray(
    count: number,
    {
      wide,
      high,
      size,
      from = 0.05,
      gap = 0,
    }: { wide: number; high: number; size: number; from?: number; gap?: number },
  ) {
    const many = REDUCED_MOTION ? count / 3 : count;
    for (let i = 0; i < many; i += 1) {
      const drop = this.drops[this.next];
      this.next = (this.next + 1) % DROPS;
      const turn = Math.random() * Math.PI * 2,
        out = wide * (0.35 + Math.random() * 0.75),
        across = Math.cos(turn),
        round = Math.sin(turn),
        near = gap > 0 ? -Math.abs(round) * 0.6 : round,
        startX = across * 0.25 + Math.sign(across) * gap,
        startZ = near * 0.2,
        aside = across * out,
        up = high * (0.35 + Math.random() * 0.65),
        toward = near * out * 0.7;
      drop.at.set(startX, from, startZ);
      drop.by.set(aside, up, toward);
      drop.size = size * (0.5 + Math.random());
      drop.isLive = true;
    }
  }

  /** 끝에 뿌리는 비: 그 자리에서 방울 하나가 포물선을 그린다 */
  rain(from: THREE.Vector3, aside: number, up: number) {
    const drop = this.drops[this.next];
    this.next = (this.next + 1) % DROPS;
    drop.at.copy(from);
    const toward = 0.5 + Math.random() * 0.9;
    drop.by.set(aside, up, toward);
    drop.size = 0.035 + Math.random() * 0.035;
    drop.isLive = true;
  }

  /** under: 물줄기 위에 있는 몸의 높이, lane: 몸이 차지한 자리(물속이면 null) */
  update(dt: number, time: number, under: number, lane: Lane | null) {
    this.surface.material.uniforms.time.value = REDUCED_MOTION ? time * 0.3 : time;
    const { spot } = this;
    for (const [i, drop] of this.drops.entries()) {
      if (drop.isLive) {
        drop.by.y -= 11 * dt;
        drop.at.addScaledVector(drop.by, dt);
        if (lane) this.part(drop, lane);
        if (drop.at.y < -0.05 && drop.by.y < 0) drop.isLive = false;
      }
      const size = drop.isLive ? drop.size : 0.0001,
        stretched = Math.abs(drop.by.y) * 0.12,
        long = size * (1 + Math.min(0.9, stretched));
      spot.position.copy(drop.at);
      spot.rotation.set(0, 0, 0);
      spot.scale.set(size, long, size);
      spot.updateMatrix();
      this.mist.setMatrixAt(i, spot.matrix);
    }
    this.mist.instanceMatrix.needsUpdate = true;
    this.updateRings(dt);
    this.updateCrash(dt, lane);
    this.updateJet(dt, under);
  }

  /* ─── 내부 ─────────────────────────── */

  private ring(reach: number, long: number, delay = 0) {
    const ring = this.rings[this.nextRing];
    this.nextRing = (this.nextRing + 1) % RINGS;
    Object.assign(ring, { reach, long, delay, age: 0 });
  }

  // 몸을 지나려는 방울은 몸을 타고 비켜 흐른다
  private part(drop: Drop, lane: Lane) {
    const { near, away } = this;
    lane.line.closestPointToPoint(drop.at, true, near);
    away.subVectors(drop.at, near);
    const far = away.length(),
      room = lane.radius + drop.size * 2;
    if (far >= room) return;
    if (far < 0.01) away.set(1, 0, 0);
    away.normalize();
    drop.at.copy(near).addScaledVector(away, room);
    const inward = 1 - drop.by.dot(away);
    if (inward > 0) drop.by.addScaledVector(away, inward);
  }

  private isInside(at: THREE.Vector3, size: number, lane: Lane): boolean {
    lane.line.closestPointToPoint(at, true, this.near);
    return this.near.distanceTo(at) < lane.radius + size;
  }

  private updateRings(dt: number) {
    for (const ring of this.rings) {
      ring.age += dt;
      const t = (ring.age - ring.delay) / ring.long;
      ring.mesh.visible = t > 0 && t < 1;
      if (!ring.mesh.visible) continue;
      const size = 0.15 + ring.reach * (1 - (1 - t) ** 2.2);
      ring.mesh.scale.setScalar(size);
      ring.mesh.material.opacity = (1 - t) * 0.9;
    }
  }

  // 물기둥: 몸이 잠긴 사이에만 솟는 가운데 줄기 하나와, 바깥으로 휘어 떨어지는 둘레의 줄기들. 줄기는 이어진 방울이다
  private updateCrash(dt: number, lane: Lane | null) {
    const { crash, spot } = this;
    crash.age += dt;
    if (crash.age >= SUNK && this.held) {
      this.held();
      this.held = null;
    }
    const { shape, power } = crash,
      around = crash.age / shape.long,
      middle = (crash.age - SUNK) / SPIKE,
      isOn = around < 1 || (shape.core > 0 && middle < 1);
    this.stems.visible = isOn;
    if (!isOn) return;
    for (let i = 0; i < STEMS * BEADS; i += 1) {
      const stem = stemOf(i),
        share = (i % BEADS) / (BEADS - 1),
        isCore = stem === 0,
        turn = (stem / (STEMS - 1)) * Math.PI * 2,
        depth = Math.sin(turn),
        t = isCore ? middle : around,
        isSkipped = !isCore && shape.isAside && Math.abs(depth) > 0.6,
        isUp = t >= 0 && t < 1 && !isSkipped,
        swell = isCore ? t : t * 0.95 + 0.14,
        // 앞의 줄기는 낮게: 물 위에 뜬 몸을 가리지 않는다
        low = isCore || depth < 0.4 ? 1 : 0.4,
        tall = isUp ? hump(swell) * power * low : 0,
        thin = 1 - t * 0.5,
        uneven = 0.72 + ((stem * 37) % 10) / 18,
        high = (isCore ? shape.core : shape.crown * uneven) * tall,
        out = isCore
          ? 0
          : shape.out + t * shape.spread + share * share * (0.55 + t * 0.9) * shape.lean,
        // 끝이 늘어지며 먼저 떨어진다
        droop = isCore ? 0 : share * share * t * 0.9 * Math.min(1, shape.crown),
        isNone = !isUp || (isCore ? shape.core : shape.crown) === 0,
        plump = isCore ? 0.44 - share * 0.16 : 0.27 - share * 0.13,
        fat = isNone ? 0.0001 : plump * thin * power * shape.fat,
        thick = Math.max(0.05, fat),
        fitting = (high / BEADS / thick) * 0.85,
        long = Math.max(1, fitting),
        longest = isCore ? 6 : 2.4,
        length = fat * Math.min(longest, long);
      const x = Math.cos(turn) * out,
        y = high * share - droop,
        z = depth * out * 0.85;
      spot.position.set(x, y, z);
      spot.rotation.set(0, 0, 0);
      if (!isNone && lane && this.isInside(spot.position, fat, lane)) spot.scale.setScalar(0.0001);
      else spot.scale.set(fat, length, fat);
      spot.updateMatrix();
      this.stems.setMatrixAt(i, spot.matrix);
    }
    this.stems.instanceMatrix.needsUpdate = true;
  }

  private updateJet(dt: number, under: number) {
    this.jetAge += dt;
    const t = this.jetAge / 0.55;
    this.jet.visible = t < 1;
    if (t >= 1) return;
    if (t < 0.55) {
      const reach = under - 0.95;
      this.jetTop = clamp(reach, 0.95, 4.6);
    }
    const falling = (t - 0.45) / 0.55,
      fall = unit(falling),
      foot = 0.95 + smooth(fall) * (this.jetTop - 0.95) * 0.75,
      rest = this.jetTop - foot,
      long = Math.max(0.05, rest),
      fat = 1.25 - smooth(fall) * 1.1;
    this.jet.position.set(0, foot, -0.1);
    this.jet.scale.set(fat, long, fat);
    if (t < 0.5) this.spray(2, { wide: 1.3, high: 2, size: 0.055, from: this.jetTop });
  }
}

// 그 방울이 몇 번째 줄기의 것인가
function stemOf(bead: number): number {
  const stem = bead / BEADS;
  return Math.floor(stem);
}

// 장난감 같은 물: 밝은 그물 무늬가 천천히 흐른다
function surfacePaint(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    uniforms: {
      time: { value: 0 },
      base: { value: new THREE.Color("#22b9d6") },
      glow: { value: new THREE.Color("#b8fbff") },
    },
    vertexShader: `varying vec2 at;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  at = world.xz;
  gl_Position = projectionMatrix * viewMatrix * world;
}`,
    fragmentShader: `uniform float time;
uniform vec3 base;
uniform vec3 glow;
varying vec2 at;
float cell(vec2 p) {
  vec2 whole = floor(p), part = fract(p);
  float near = 1.0, second = 1.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 step = vec2(float(x), float(y));
    vec2 seed = fract(sin(vec2(dot(whole + step, vec2(127.1, 311.7)), dot(whole + step, vec2(269.5, 183.3)))) * 43758.5453);
    float far = length(step + 0.5 + 0.4 * sin(time * 0.9 + 6.2831 * seed) - part);
    if (far < near) { second = near; near = far; } else if (far < second) second = far;
  }
  return second - near;
}
void main() {
  float net = 1.0 - smoothstep(0.02, 0.09, cell(at * vec2(1.1, 1.5)));
  float deep = smoothstep(4.0, -4.5, at.y);
  vec3 tint = mix(base, base * 0.82 + glow * 0.14, deep);
  gl_FragColor = vec4(mix(tint, glow, net * 0.5), 0.86);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
  });
}
