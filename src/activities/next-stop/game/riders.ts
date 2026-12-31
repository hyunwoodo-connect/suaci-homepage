import * as THREE from "three";

import { Solid } from "@/lib/game-kit/solid";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import { shortest } from "./angle";
import { ROOM } from "./rules";
import type { Rider } from "./rules";

// 승객: 말랑한 동물 직장인들. 밀면 납작해지며 기우뚱하고, 나를 돌아본다

const SUITS = ["#5c7cfa", "#ff8787", "#38c9a7", "#f7b955", "#b08cf0", "#5bb8e8"] as const;
const FURS = ["#fff1dc", "#f3c39a", "#d9d3e8", "#ffd9e2", "#c9a27e"] as const;
type Animal = "bear" | "rabbit" | "cat" | "pig";
const ANIMALS: readonly Animal[] = ["rabbit", "cat", "pig", "bear"];
const DARK = "#3a3244";

interface Body {
  mesh: THREE.Mesh;
  face: number;
  lean: THREE.Vector2;
}

/** 칸 안의 승객들 */
export class Riders {
  readonly root = new THREE.Group();
  private bodies: Body[] = [];

  constructor(private readonly toy: THREE.Material) {}

  /** 새 칸의 승객을 세운다 */
  seat(riders: readonly Rider[]) {
    this.clear();
    for (const [i, rider] of riders.entries()) {
      const mesh = this.make(rider, i);
      this.root.add(mesh);
      const face = (i * 2.399) % (Math.PI * 2),
        lean = new THREE.Vector2();
      this.bodies.push({ mesh, face, lean });
    }
  }

  clear() {
    for (const { mesh } of this.bodies) {
      mesh.geometry.dispose();
      mesh.removeFromParent();
    }
    this.bodies = [];
  }

  /** me: 내 자리, sway: 열차가 미는 힘 */
  update(
    riders: readonly Rider[],
    me: { x: number; z: number },
    sway: number,
    dt: number,
    time: number,
  ) {
    const fade = -9 * dt,
      rate = 1 - Math.exp(fade);
    for (const [i, body] of this.bodies.entries()) {
      const rider = riders[i];
      if (!rider) continue;
      const { mesh, lean } = body,
        dx = rider.x - me.x,
        dz = rider.z - me.z,
        far = Math.hypot(dx, dz),
        gap = Math.max(0.01, far),
        push = rider.shoved * 0.15;
      lean.x += ((dx / gap) * push + sway * 0.035 - lean.x) * rate;
      lean.y += ((dz / gap) * push - lean.y) * rate;
      const breathPhase = time * (rider.kind === "sleeper" ? 1.8 : 3) + i,
        breath = REDUCED_MOTION ? 0 : Math.sin(breathPhase) * 0.02,
        squash = 1 - rider.shoved * 0.16 + breath,
        wide = 1 / Math.sqrt(squash);
      // 내린 사람은 종종걸음으로 승강장을 걸어간다
      const isAwake = rider.kind === "sleeper" && rider.bonks >= 2,
        walkPhase = time * 13 + i,
        swing = Math.sin(walkPhase),
        step = rider.isOut ? Math.abs(swing) * 0.09 : 0;
      mesh.position.set(rider.x, step, rider.z);
      if (rider.isOut) {
        // 승강장에 나서면 흩어지는 쪽을 본다
        const isStrolling = Math.abs(rider.z) > ROOM.z + 0.9,
          way = isStrolling ? (rider.lane * Math.PI) / 2 : Math.PI,
          off = way - body.face,
          turn = shortest(off);
        body.face += turn * rate;
      }
      mesh.scale.set(wide, squash, wide);
      // 밀리면 나를 돌아본다. 자는 사람은 그대로 잔다
      if (rider.shoved > 0.25 && !rider.isOut && (rider.kind !== "sleeper" || isAwake)) {
        const toMe = Math.atan2(-dx, -dz),
          raw = toMe - body.face,
          turn = shortest(raw);
        body.face += turn * rate;
      }
      mesh.rotation.set(lean.y, 0, -lean.x);
      mesh.rotateY(body.face);
    }
  }

  /* ─── 내부 ─────────────────────────── */

  private make(rider: Rider, i: number): THREE.Mesh {
    const { kind, r } = rider,
      isBig = kind === "sleeper",
      animal = isBig ? "bear" : ANIMALS[i % 3],
      fur = isBig ? "#a97b5b" : FURS[(i * 3) % FURS.length],
      suit = isBig ? "#4a5a8f" : SUITS[(i * 5) % SUITS.length],
      tall = isBig ? 0.86 : 0.6 + ((i * 7) % 4) * 0.045,
      // 몸이 닿는 자리(r)와 그림이 같은 크기다
      wide = r * 0.96,
      head = isBig ? 0.31 : 0.215,
      top = tall + head * 0.62;
    const waist = tall * 0.5,
      height = tall * 0.54,
      collar = tall * 0.88,
      chest = wide * 0.72,
      snout = top - head * 0.1;
    const body = new Solid()
      .ball(1, suit, { at: [0, waist, 0], size: [wide, height, wide] })
      .ball(head, fur, { at: [0, top, 0], size: [1.08, 0.95, 1] })
      .box([0.07, 0.05, 0.05], "#ffffff", { at: [0, collar, chest] }, 0.02)
      .box(
        [0.055, 0.2, 0.035],
        "#ffd23f",
        { at: [0, tall * 0.68, wide * 0.93], turn: [-0.2, 0, 0] },
        0.015,
      );
    for (const side of [-1, 1]) {
      const footX = side * wide * 0.42,
        armX = side * wide * 0.93;
      body
        .ball(0.07, DARK, { at: [footX, 0.035, 0.04], size: [1, 0.6, 1.4] })
        .ball(0.075, suit, { at: [armX, waist, 0.05], size: [0.8, 1.7, 0.9] });
      this.ear(body, animal, fur, side, head, top);
      const eyeX = side * head * 0.42,
        eyeY = top + head * 0.08,
        eyeZ = head * 0.93,
        dotZ = eyeZ * 0.97;
      if (isBig) body.box([0.1, 0.022, 0.02], DARK, { at: [eyeX, eyeY, eyeZ] }, 0.009);
      else body.ball(0.026, DARK, { at: [eyeX, eyeY, dotZ] });
      body.ball(0.032, "#ff9aa8", {
        at: [side * head * 0.68, top - head * 0.2, head * 0.74],
        size: [1, 0.7, 0.5],
      });
    }
    if (animal === "pig")
      body.ball(0.06, "#ff9db0", {
        at: [0, top - head * 0.12, head * 0.98],
        size: [1.2, 0.85, 0.6],
      });
    else body.ball(0.028, DARK, { at: [0, snout, head] });
    if (isBig) {
      // 잠방울
      const bubbleZ = head * 1.2;
      body.ball(0.085, "#cfeeff", { at: [0.1, snout, bubbleZ] });
    }
    if (kind === "pack")
      body
        .box(
          [wide * 1.2, tall * 0.56, 0.15],
          "#ff7043",
          { at: [0, tall * 0.58, -wide * 0.7] },
          0.06,
        )
        .box(
          [wide * 0.8, tall * 0.24, 0.05],
          "#ffab66",
          { at: [0, tall * 0.5, -wide * 0.7 - 0.08] },
          0.03,
        );
    return body.mesh(this.toy);
  }

  private ear(body: Solid, animal: Animal, fur: string, side: number, head: number, top: number) {
    const x = side * head * 0.58,
      y = top + head * 0.78;
    if (animal === "rabbit")
      body.ball(0.055, fur, {
        at: [x * 0.8, y + 0.13, 0],
        size: [0.85, 3, 0.6],
        turn: [0, 0, -side * 0.14],
      });
    else if (animal === "bear") {
      const round = head * 0.34,
        out = x * 1.2;
      body.ball(round, fur, { at: [out, y, 0], size: [1, 1, 0.6] });
    } else {
      const cone = new THREE.ConeGeometry(0.07, 0.13, 10),
        tip = y + 0.03,
        tilt = -side * 0.25;
      body.add(cone, fur, { at: [x, tip, 0], turn: [0, 0, tilt] });
    }
  }
}
