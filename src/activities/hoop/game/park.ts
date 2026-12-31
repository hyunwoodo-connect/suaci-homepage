import * as THREE from "three";

import { toyCat } from "@/lib/game-kit/critters";
import { drawTexture, Solid } from "@/lib/game-kit/solid";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

// 해 질 녘 강가의 잔디밭: 매트 한 장, 나무, 강 건너 불 켜지는 건물, 구경하는 고양이. 그리고 훌라후프

const COLORS = ["#ff6f91", "#ffc93c", "#4db8ff"] as const;
/** 후프의 반지름 · 허리와 닿는 반지름(m) */
const RADIUS = 0.5,
  WAIST = 0.29;
/** 허리에 걸린 후프 사이(m) */
const GAP = 0.075;

/** 공원과 후프 */
export class Park {
  readonly root = new THREE.Group();
  readonly sky: THREE.Texture;
  readonly cat: THREE.Mesh;
  private readonly hoops: THREE.Group[] = [];
  /** 후프마다 하나. 늘 앞을 본다 */
  private readonly stars: THREE.Mesh[] = [];
  private poke = 9;
  private readonly at = new THREE.Vector3();

  constructor(toy: THREE.Material) {
    this.sky = drawTexture(8, 256, (pen) => {
      const blend = pen.createLinearGradient(0, 0, 0, 256);
      blend.addColorStop(0, "#7aa7ff");
      blend.addColorStop(0.45, "#ffc2b0");
      blend.addColorStop(0.62, "#ffe2a8");
      blend.addColorStop(1, "#ffe2a8");
      pen.fillStyle = blend;
      pen.fillRect(0, 0, 8, 256);
    });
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
    this.root.add(grass, river, this.things(toy), this.city(toy));
    this.cat = toyCat(toy, "#f0a35e");
    this.cat.scale.setScalar(1.35);
    this.root.add(this.cat);
    for (const color of COLORS) {
      const hoop = new THREE.Group();
      const star = new Solid().add(starShape(), "#fff3a0").mesh(toy);
      const body = new Solid().add(new THREE.TorusGeometry(RADIUS, 0.03, 10, 56), color);
      for (let i = 1; i < 8; i += 2) {
        const angle = (i / 8) * Math.PI * 2,
          x = Math.cos(angle) * RADIUS,
          y = Math.sin(angle) * RADIUS;
        body.ball(0.037, "#ffffff", { at: [x, y, 0] });
      }
      hoop.add(body.mesh(toy));
      star.castShadow = false;
      this.stars.push(star);
      this.hoops.push(hoop);
      this.root.add(hoop, star);
    }
  }

  reset() {
    this.poke = 9;
  }

  /** 고양이가 후프를 툭 친다 */
  tap() {
    this.poke = 0;
  }

  /** 후프를 허리(waist)에 건다 */
  update(
    dt: number,
    time: number,
    waist: THREE.Vector3,
    spin: { angle: number; height: number; speed: number; count: number; isSlipping: boolean },
    rested: number,
  ) {
    this.poke += dt;
    const reach = this.poke < 0.4 ? Math.sin((this.poke / 0.4) * Math.PI) : 0,
      tailPhase = time * 3,
      idle = REDUCED_MOTION ? 0 : Math.sin(tailPhase) * 0.05,
      near = Math.max(0, Math.min(1, (rested - 1.6) / 0.7)),
      catX = THREE.MathUtils.lerp(1.04 - reach * 0.3, 0.98, near),
      catZ = THREE.MathUtils.lerp(0.3, -0.35, near),
      hopPhase = near * Math.PI * 2;
    this.cat.position.set(catX, reach * 0.35 + Math.abs(Math.sin(hopPhase)) * 0.16, catZ);
    this.cat.rotation.set(0, -0.9 + near * 0.6, idle);
    for (const [i, hoop] of this.hoops.entries()) {
      const star = this.stars[i];
      hoop.visible = i < spin.count;
      star.visible = hoop.visible && rested < 0;
      if (!hoop.visible) continue;
      if (rested >= 0) {
        // 다 돌렸다: 굴러서 물러난다
        const side = i % 2 === 0 ? -1 : 1,
          gone = rested * 1.1,
          fall = Math.max(0.53, waist.y - rested * 2);
        hoop.position.set(side * (0.75 + gone), fall, 0.5 + i * 0.16);
        hoop.rotation.set(0, 0, 0);
        hoop.children[0].rotation.z = (-side * gone) / RADIUS;
        continue;
      }
      const lag = i * 0.5,
        angle = spin.angle - lag,
        off = (RADIUS - WAIST) * Math.min(1, spin.speed * 1.4) * (spin.height > 0.02 ? 1 : 0),
        level = waist.y - 0.05 + (i - (spin.count - 1) / 2) * GAP,
        low = 0.05 + i * 0.07,
        eased = spin.height ** 0.8,
        y = low + (level - low) * eased,
        wobble = (1 - Math.min(1, spin.speed / 1.6)) * 0.14 * eased + (spin.isSlipping ? 0.12 : 0);
      this.at.set(waist.x + Math.cos(angle) * off, y, waist.z + Math.sin(angle) * off);
      hoop.position.copy(this.at);
      // 눕힌 고리: 닿는 쪽이 살짝 들린다
      hoop.rotation.set(Math.PI / 2 + Math.sin(angle) * wobble, Math.cos(angle) * wobble, 0);
      hoop.children[0].rotation.z = angle;
      const starX = this.at.x + Math.cos(angle) * RADIUS,
        starZ = this.at.z + Math.sin(angle) * RADIUS;
      star.position.set(starX, y - Math.sin(angle) * wobble * 0.2, starZ);
    }
  }

  /* ─── 내부 ─────────────────────────── */

  private things(toy: THREE.Material) {
    const set = new Solid()
      .box([2.1, 0.05, 1], "#b98cf0", { at: [0, 0.02, -0.95] }, 0.02)
      .box([2.1, 0.055, 0.12], "#caf15e", { at: [0, 0.02, -0.6] }, 0.02)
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
      const y = size * 1.25;
      set
        .tube(0.09 * size, 0.13 * size, size, "#a9744f", { at: [x, size / 2, z] })
        .ball(0.62 * size, "#5fbf6a", { at: [x, y, z] })
        .ball(0.45 * size, "#74cf72", { at: [x + 0.4 * size, y - 0.15, z + 0.15] })
        .ball(0.42 * size, "#74cf72", { at: [x - 0.42 * size, y - 0.1, z + 0.1] });
    }
    return set.mesh(toy);
  }

  private city(toy: THREE.Material) {
    const set = new Solid();
    for (let i = 0; i < 17; i += 1) {
      const x = (i - 8) * 1.7,
        tall = 1.6 + ((i * 7) % 5) * 0.75,
        paint = ["#a48bd8", "#8f7fd0", "#b79be0"][i % 3];
      set.box([1.35, tall, 1], paint, { at: [x, tall / 2 - 0.2, -17.5] }, 0.05);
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
