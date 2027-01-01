import * as THREE from "three";

import { toyCat } from "@/lib/game-kit/critters";
import { swing } from "@/lib/game-kit/maths";
import { drawTexture, Solid } from "@/lib/game-kit/solid";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

// 해 질 녘 강가의 잔디밭: 매트 한 장, 나무, 강 건너 불 켜지는 건물, 후프를 나눠 주는 고양이

const ROUND = Math.PI * 2;
/** 눕힌 원기둥 */
const LYING = [Math.PI / 2, 0, 0] as const;
const SKIES = [
  ["#7aa7ff", "#ffc2b0", "#ffe2a8", "#ffe2a8"],
  ["#5f7be0", "#ff9fb0", "#ffc590", "#ffc590"],
  ["#3b4bb0", "#a673c9", "#ff9a9a", "#ff9a9a"],
  ["#1f2a6b", "#4b3f96", "#8a5ab0", "#8a5ab0"],
] as const;
/** 고양이의 크기 */
const CAT = 1.35;
/** 고양이가 후프를 들고 있는 자리 · 후프를 쫓아가는 화면 밖 · 끝에 올라앉는 배 위 */
const SEAT = new THREE.Vector3(0.53, 0, 0.66),
  AWAY = new THREE.Vector3(2.3, 0, 0.5),
  BELLY = new THREE.Vector3(0, 0.36, -0.95);
/** 앉아 있을 때 · 쫓아갈 때 바라보는 쪽(rad) */
const WATCH = -0.62,
  RUN = Math.PI / 2;

/** 공원과 고양이 */
export class Park {
  readonly root = new THREE.Group();
  /** 저녁에서 밤까지 */
  readonly skies: readonly THREE.Texture[];
  readonly cat: THREE.Mesh;
  /** 고양이가 안은 후프가 놓일 자리(세계) */
  readonly lap = new THREE.Vector3();
  /** 눌린 정도(0~1) — 누르면 쑥 눌렸다 튄다 */
  private pressed = 0;
  private gone = 1;

  constructor(toy: THREE.Material) {
    this.skies = SKIES.map((paints, i) =>
      drawTexture(256, 512, (pen) => {
        const blend = pen.createLinearGradient(0, 0, 0, 512);
        for (const [j, paint] of paints.entries()) {
          const stop = j * 0.33;
          blend.addColorStop(stop, paint);
        }
        pen.fillStyle = blend;
        pen.fillRect(0, 0, 256, 512);
        // 밤이 될수록 별이 뜬다
        pen.fillStyle = "#ffffff";
        for (let k = 0; k < i * 14; k += 1) {
          const seedX = k * 127.1 + i,
            spread = Math.sin(seedX) * 43758.5,
            x = (spread - Math.floor(spread)) * 256,
            seedY = k * 311.7 + i,
            fall = Math.sin(seedY) * 24634.6,
            y = (fall - Math.floor(fall)) * 220,
            size = 1 + (k % 3) * 0.6;
          pen.beginPath();
          pen.arc(x, y, size, 0, ROUND);
          pen.fill();
        }
      }),
    );
    const grass = new THREE.Mesh(
      new THREE.CircleGeometry(9, 40),
      new THREE.MeshStandardMaterial({ color: "#8fd46a", roughness: 0.95 }),
    );
    grass.rotation.x = -Math.PI / 2;
    grass.receiveShadow = true;
    const river = new THREE.Mesh(
      new THREE.PlaneGeometry(60, 9),
      new THREE.MeshStandardMaterial({ color: "#7fb8f2", roughness: 0.3 }),
    );
    river.rotation.x = -Math.PI / 2;
    river.position.set(0, -0.12, -12.5);
    const things = this.things(toy),
      city = this.city(toy);
    this.root.add(grass, river, things, city);
    this.cat = toyCat(toy, "#f0a35e");
    this.cat.scale.setScalar(CAT);
    this.root.add(this.cat);
  }

  reset() {
    this.pressed = 0;
    this.gone = 1;
  }

  /** 고양이를 눌렀다 */
  press() {
    this.pressed = 1;
  }

  /** away: 후프를 가지러 가 있는 정도(0~1), isEager: 후프를 들고 기다린다 */
  update(dt: number, time: number, away: number, isEager: boolean, rested: number) {
    const { cat } = this,
      tailPhase = time * 3,
      idle = REDUCED_MOTION ? 0 : Math.sin(tailPhase) * 0.04;
    if (rested >= 0) {
      this.climb(time, idle, rested);
      return;
    }
    const closing = -4.5 * dt,
      share = 1 - Math.exp(closing),
      was = this.gone;
    this.gone += (away - was) * share;
    const calming = -9 * dt;
    this.pressed *= Math.exp(calming);
    const gained = this.gone - was,
      shift = Math.abs(gained),
      spent = Math.max(dt, 0.001),
      moved = shift / spent,
      isRunning = moved > 0.25,
      isLeaving = this.gone > was,
      stride = swing(time, 20),
      bounce = swing(time, 5.2),
      // 달릴 때는 통통, 기다릴 때는 엉덩이를 들썩인다
      runHop = isRunning ? Math.abs(stride) * 0.07 : 0,
      begHop = isEager && !isRunning ? Math.max(0, bounce) * 0.05 : 0,
      hop = REDUCED_MOTION ? 0 : runHop + begHop;
    cat.position.lerpVectors(SEAT, AWAY, this.gone);
    cat.position.y = hop;
    const face = !isRunning ? WATCH : isLeaving ? RUN : -RUN;
    const turned = cat.rotation.y + (face - cat.rotation.y) * share * 2.4;
    cat.rotation.set(0, turned, idle, "YXZ");
    const tall = CAT * (1 - this.pressed * 0.3),
      wide = CAT * (1 + this.pressed * 0.14);
    cat.scale.set(wide, tall, wide);
    this.lap.copy(cat.position);
  }

  /* ─── 내부 ─────────────────────────── */

  // 다 끝나면 배 위로 폴짝 올라와 앉는다
  private climb(time: number, idle: number, rested: number) {
    const { cat } = this,
      leapAt = (rested - 2.35) / 0.55,
      jumped = Math.max(0, leapAt),
      along = Math.min(1, jumped),
      arcPhase = along * Math.PI,
      arc = Math.sin(arcPhase) * 0.75,
      landed = (rested - 2.9) / 0.25,
      sat = along === 1 ? Math.min(1, landed) : 0,
      squashPhase = sat * Math.PI,
      squash = Math.sin(squashPhase) * 0.18,
      breathPhase = time * 2.2,
      breath = along === 1 ? Math.sin(breathPhase) * 0.012 : 0;
    cat.position.lerpVectors(SEAT, BELLY, along);
    cat.position.y += arc + breath;
    const face = -1.1 + along * 0.9;
    cat.rotation.set(0, face, idle, "YXZ");
    const tall = CAT * (1 - squash);
    cat.scale.set(CAT, tall, CAT);
  }

  private things(toy: THREE.Material) {
    const set = new Solid()
      .box([2.1, 0.05, 1], "#b98cf0", { at: [0, 0.02, -0.95] }, 0.02)
      .box([2.1, 0.055, 0.12], "#caf15e", { at: [0, 0.02, -0.6] }, 0.02)
      // 머리를 받치는 수건
      .tube(0.085, 0.085, 0.42, "#ffffff", { at: [-1.38, 0.1, -0.42], turn: LYING })
      .tube(0.088, 0.088, 0.07, "#ffb3c7", { at: [-1.38, 0.1, -0.3], turn: LYING })
      // 물병과 수건
      .tube(0.07, 0.08, 0.26, "#8fe0ff", { at: [-1.25, 0.13, 0.1] })
      .tube(0.045, 0.045, 0.06, "#ffffff", { at: [-1.25, 0.29, 0.1] })
      .box([0.34, 0.08, 0.24], "#fff3d6", { at: [-1.3, 0.04, -0.4], turn: [0, 0.3, 0] }, 0.03);
    for (const [x, z, size] of [
      [-2.5, -3.6, 1.1],
      [2.7, -4.4, 1.3],
      [-3.9, -5.6, 1.4],
      [4.3, -6.2, 1.2],
      [1.35, -6.8, 0.9],
    ] as const) {
      const y = size * 1.25,
        half = size / 2,
        thin = 0.09 * size,
        thick = 0.13 * size,
        crown = 0.62 * size,
        right = 0.45 * size,
        left = 0.42 * size,
        rightAt = [x + 0.4 * size, y - 0.15, z + 0.15] as const,
        leftAt = [x - 0.42 * size, y - 0.1, z + 0.1] as const;
      set
        .tube(thin, thick, size, "#a9744f", { at: [x, half, z] })
        .ball(crown, "#5fbf6a", { at: [x, y, z] })
        .ball(right, "#74cf72", { at: rightAt })
        .ball(left, "#74cf72", { at: leftAt });
    }
    return set.mesh(toy);
  }

  private city(toy: THREE.Material) {
    const set = new Solid();
    for (let i = 0; i < 17; i += 1) {
      const x = (i - 8) * 1.7,
        tall = 1.6 + ((i * 7) % 5) * 0.75,
        paint = ["#a48bd8", "#8f7fd0", "#b79be0"][i % 3];
      const middle = tall / 2 - 0.2;
      set.box([1.35, tall, 1], paint, { at: [x, middle, -17.5] }, 0.05);
      for (let k = 0; k < 3; k += 1)
        set.box([0.2, 0.2, 0.05], "#ffe59a", {
          at: [x - 0.35 + ((i + k * 2) % 3) * 0.35, 0.5 + k * 0.5, -16.98],
        });
    }
    return set.mesh(toy);
  }
}
