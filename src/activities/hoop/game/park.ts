import * as THREE from "three";

import { toyCat } from "@/lib/game-kit/critters";
import { drawTexture, Solid } from "@/lib/game-kit/solid";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

// 해 질 녘 강가의 잔디밭: 매트 한 장, 나무, 강 건너 불 켜지는 건물, 구경하는 고양이. 그리고 훌라후프

const ROUND = Math.PI * 2;
/** 눕힌 원기둥 */
const LYING = [Math.PI / 2, 0, 0] as const;
const COLORS = ["#ff6f91", "#ffc93c", "#4db8ff", "#b48cff"] as const;
/** 후프의 반지름 · 허리와 닿는 반지름(m) */
const RADIUS = 0.5,
  WAIST = 0.31;
/** 허리보다 이만큼 아래 골반에 걸린다(m) — 양 갈래처럼 긴 머리끝이 후프를 뚫지 않는다 */
const DROP = 0.13;
/** 후프가 허리에서 벗어난 만큼을 따라가는 빠르기(1/초) */
const SWING = 12;
/** 허리에 걸린 후프 사이(m) */
const GAP = 0.075;

const SKIES = [
  ["#7aa7ff", "#ffc2b0", "#ffe2a8", "#ffe2a8"],
  ["#5f7be0", "#ff9fb0", "#ffc590", "#ffc590"],
  ["#3b4bb0", "#a673c9", "#ff9a9a", "#ff9a9a"],
  ["#1f2a6b", "#4b3f96", "#8a5ab0", "#8a5ab0"],
] as const;
/** 다 돌린 뒤 후프가 발밑까지 떨어지는 빠르기(m/초²) · 눕는 데 걸리는 시간(초) */
const PLUNGE = 11,
  SETTLE = 0.3;
/** 고양이가 쉬는 자리 · 후프를 치는 자리 · 방향이 바뀌기까지(초) */
const CAT = 1.35,
  BELLY = new THREE.Vector3(0, 0.36, -0.95);
const REST = { x: 1.12, z: -1.05 },
  PAW = { x: 1.1, z: -0.8 };

/** 공원과 후프 */
export class Park {
  readonly root = new THREE.Group();
  /** 저녁에서 밤까지 */
  readonly skies: readonly THREE.Texture[];
  readonly cat: THREE.Mesh;
  private readonly hoops: THREE.Group[] = [];
  /** 후프마다 하나. 늘 앞을 본다 */
  private readonly stars: THREE.Mesh[] = [];
  private poke = 9;
  private crept = 0;
  private readonly at = new THREE.Vector3();
  /** 다 돌린 순간 후프들의 자리와 기울기 */
  /** 그리는 빠르기와 헛도는 만큼. 놓치는 순간에도 한 장 만에 모이거나 기울지 않게 천천히 따라간다 */
  private pace = 0;
  private slip = 0;
  private readonly last: { at: THREE.Vector3; turn: THREE.Euler }[] = [];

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
    for (const color of COLORS) {
      const hoop = new THREE.Group();
      const shape = starShape(),
        shiny = new Solid().add(shape, "#fff3a0"),
        star = shiny.mesh(toy);
      const ring = new THREE.TorusGeometry(RADIUS, 0.03, 10, 56),
        body = new Solid().add(ring, color);
      for (let i = 1; i < 8; i += 2) {
        const angle = (i / 8) * Math.PI * 2,
          x = Math.cos(angle) * RADIUS,
          y = Math.sin(angle) * RADIUS;
        body.ball(0.037, "#ffffff", { at: [x, y, 0] });
      }
      const ringMesh = body.mesh(toy);
      hoop.add(ringMesh);
      star.castShadow = false;
      this.stars.push(star);
      this.hoops.push(hoop);
      this.root.add(hoop, star);
    }
  }

  reset() {
    this.poke = 9;
    this.crept = 0;
    this.pace = 0;
    this.slip = 0;
    this.last.length = 0;
  }

  /** 고양이가 후프를 툭 친다 */
  tap() {
    this.poke = 0;
  }

  /** 후프를 허리(waist)에 건다. 떨어질 때는 두 발(feet)을 두르며 내려앉는다 */
  update(
    dt: number,
    time: number,
    { waist, feet }: { waist: THREE.Vector3; feet: THREE.Vector3 },
    spin: {
      angle: number;
      height: number;
      speed: number;
      count: number;
      isSlipping: boolean;
      isWarned: boolean;
    },
    rested: number,
  ) {
    this.poke += dt;
    this.prowl(dt, time, spin.isWarned, rested);
    const caught = dt * SWING,
      share = Math.min(1, caught),
      slipping = spin.isSlipping ? 1 : 0,
      wide = this.pace * 1.4,
      reach = Math.min(1, wide),
      // 1이면 허리를 따르고, 0이면 발을 가운데 둔다
      hung = THREE.MathUtils.smoothstep(spin.height, 0.15, 0.7),
      midX = THREE.MathUtils.lerp(feet.x, waist.x, hung),
      midZ = THREE.MathUtils.lerp(feet.z, waist.z, hung);
    this.pace += (spin.speed - this.pace) * share;
    this.slip += (slipping - this.slip) * share;
    for (const [i, hoop] of this.hoops.entries()) {
      const star = this.stars[i];
      hoop.visible = i < spin.count;
      star.visible = i === 0 && rested < 0;
      if (!hoop.visible) continue;
      if (rested >= 0) {
        this.fall(hoop, i, rested);
        continue;
      }
      const lag = i * 0.5,
        angle = spin.angle - lag,
        off = (RADIUS - WAIST) * reach * hung,
        level = waist.y - DROP + (i - (spin.count - 1) / 2) * GAP,
        low = 0.05 + i * 0.07,
        eased = Math.min(1, spin.height) ** 0.8,
        // 너무 빠르면 허리에서 가슴으로 타고 오른다
        above = spin.height - 1,
        climb = Math.max(0, above) * 0.15,
        y = low + (level - low) * eased + climb,
        steady = this.pace / 1.6,
        wobble = (1 - Math.min(1, steady)) * 0.14 * eased + this.slip * 0.12;
      const atX = midX + Math.cos(angle) * off,
        atZ = midZ + Math.sin(angle) * off;
      this.at.set(atX, y, atZ);
      hoop.position.copy(this.at);
      // 눕힌 고리: 닿는 쪽이 살짝 들린다
      const tiltX = Math.PI / 2 + Math.sin(angle) * wobble,
        tiltY = Math.cos(angle) * wobble;
      hoop.rotation.set(tiltX, tiltY, 0);
      hoop.children[0].rotation.z = angle;
      const starX = this.at.x + Math.cos(angle) * RADIUS,
        starZ = this.at.z + Math.sin(angle) * RADIUS;
      const starY = y - Math.sin(angle) * wobble * 0.2;
      star.position.set(starX, starY, starZ);
    }
  }

  /* ─── 내부 ─────────────────────────── */

  // 다 돌렸다: 돌던 자리에서 힘이 풀려 발밑으로 떨어져 포개진다
  private fall(hoop: THREE.Group, i: number, rested: number) {
    this.last[i] ??= { at: hoop.position.clone(), turn: hoop.rotation.clone() };
    const { at, turn } = this.last[i],
      // 아래 후프부터 떨어진다
      waited = rested - i * 0.03,
      since = Math.max(0, waited),
      floor = 0.04 + i * 0.06,
      sunk = at.y - (PLUNGE / 2) * since * since,
      flat = THREE.MathUtils.smoothstep(since, 0, SETTLE),
      y = Math.max(floor, sunk);
    // 발이 고리를 밟지 않게 몸 가운데로 모인다
    const left = 1 - flat;
    const x = at.x * left,
      z = at.z * left;
    hoop.position.set(x, y, z);
    const tiltX = turn.x + (Math.PI / 2 - turn.x) * flat,
      tiltY = turn.y * left;
    hoop.rotation.set(tiltX, tiltY, 0);
  }

  // 고양이: 알릴 때 살금살금 다가와 웅크렸다가, 바뀌는 순간 뛰어올라 앞발로 친다. 다 끝나면 배 위에 올라온다
  private prowl(dt: number, time: number, isWarned: boolean, rested: number) {
    const { cat } = this,
      isNear = isWarned || this.poke < 0.45,
      fade = -(isNear ? 5 : 3) * dt,
      rate = 1 - Math.exp(fade);
    this.crept += ((isNear ? 1 : 0) - this.crept) * rate;
    const pokePhase = (this.poke / 0.45) * Math.PI,
      swipe = this.poke < 0.45 ? Math.sin(pokePhase) : 0,
      crouch = isWarned ? this.crept * 0.22 : 0,
      wigglePhase = time * 22,
      wiggle = isWarned && !REDUCED_MOTION ? Math.sin(wigglePhase) * 0.09 * this.crept : 0,
      tailPhase = time * 3,
      idle = REDUCED_MOTION ? 0 : Math.sin(tailPhase) * 0.04;
    if (rested < 0) {
      const { lerp } = THREE.MathUtils;
      cat.position.set(
        lerp(REST.x, PAW.x, this.crept) - swipe * 0.12,
        swipe * 0.4,
        lerp(REST.z, PAW.z, this.crept),
      );
      const rear = -swipe * 0.75,
        // 다가올수록 비스듬히 선다 — 폰에서 몸이 화면 밖으로 잘리지 않는다
        face = -1.25 + this.crept * 0.5 + wiggle;
      cat.rotation.set(rear, face, idle, "YXZ");
      const tall = CAT * (1 - crouch);
      cat.scale.set(CAT, tall, CAT);
      return;
    }
    // 배 위로 폴짝
    const leapAt = (rested - 2.35) / 0.55,
      jumped = Math.max(0, leapAt),
      along = Math.min(1, jumped),
      arcPhase = along * Math.PI,
      arc = Math.sin(arcPhase) * 0.55,
      landed = (rested - 2.9) / 0.25,
      sat = along === 1 ? Math.min(1, landed) : 0,
      squashPhase = sat * Math.PI,
      squash = Math.sin(squashPhase) * 0.18,
      breathPhase = time * 2.2,
      breath = along === 1 ? Math.sin(breathPhase) * 0.012 : 0;
    cat.position.set(
      THREE.MathUtils.lerp(REST.x, BELLY.x, along),
      BELLY.y * along + arc + breath,
      THREE.MathUtils.lerp(REST.z, BELLY.z, along),
    );
    const face = -1.25 + along * 1.05;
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

// 후프에 붙은 별: 손가락이 따라갈 것
function starShape(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i += 1) {
    const far = i % 2 === 0 ? 0.115 : 0.055,
      angle = (i / 10) * Math.PI * 2 + Math.PI / 2,
      x = Math.cos(angle) * far,
      y = Math.sin(angle) * far;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  const star = new THREE.ExtrudeGeometry(shape, {
    depth: 0.04,
    bevelSize: 0.012,
    bevelThickness: 0.012,
    bevelSegments: 2,
  });
  star.translate(0, 0, -0.02);
  return star;
}
