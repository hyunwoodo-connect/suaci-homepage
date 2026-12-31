import * as THREE from "three";

import { toyCat } from "@/lib/game-kit/critters";
import { Solid } from "@/lib/game-kit/solid";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import type { Commute } from "./rules";
import { CLOSING, DOOR_HALF, ROOM } from "./rules";

// 열차 한 칸: 위가 열린 장난감 상자. 양 끝 벽에 문이 셋씩 있고, 열린 문 앞 바닥이 라임으로 빛난다.
// 문 밖은 승강장이고, 마지막 역의 승강장에는 고양이가 마중 나와 있다

const SPOTS = [-1.05, 0, 1.05] as const;
const FAR_TALL = 0.82,
  NEAR_TALL = 0.42;
/** 우리 동네 골목의 자리 */
export const HOME_Z = -14;
/** 역마다 다른 승강장의 빛 */
const STATIONS = [
  "#ffd6a5",
  "#a8e6cf",
  "#ffc6d9",
  "#bcd4ff",
  "#ffe08a",
  "#d5c2ff",
  "#ffb48f",
] as const;
const LIME = "#caf15e",
  RED = "#ff5d5d",
  GRAY = "#b9bfd6";

interface Gate {
  side: -1 | 1;
  x: number;
  leaves: readonly [THREE.Mesh, THREE.Mesh];
  lamp: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
}

/** 열차와 승강장 */
export class Car {
  readonly root = new THREE.Group();
  readonly cat: THREE.Mesh;
  private readonly gates: Gate[] = [];
  private readonly mat: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly arrow: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly ground: THREE.MeshStandardMaterial;
  private readonly home: THREE.Mesh;
  private readonly lawn: THREE.Mesh;
  /** 열차에 딸린 것 모두 — 우리 동네에서는 감춘다 */
  private readonly train = new THREE.Group();

  constructor(toy: THREE.Material) {
    const { x, z } = ROOM;
    const base = new Solid()
      .box([x * 2 + 1.2, 0.3, z * 2 + 0.2], "#8a93b8", { at: [0, -0.18, 0] }, 0.06)
      .box([x * 2, 0.06, z * 2], "#f4ead7", { at: [0, -0.02, 0] }, 0.02);
    for (let i = 0; i < 9; i += 1)
      base.box([x * 2, 0.02, 0.06], "#e6d8bf", { at: [0, 0.008, (i - 4) * 0.94] }, 0.005);
    for (const side of [-1, 1]) {
      const wall = side * (x + 0.3);
      // 옆 벽과 긴 의자
      base
        .box([0.12, 0.62, z * 2], "#6fb7e8", { at: [side * (x + 0.56), 0.3, 0] }, 0.05)
        .box([0.44, 0.26, z * 2 - 0.5], "#ff9d7a", { at: [wall, 0.13, 0] }, 0.08);
      for (let i = 0; i < 6; i += 1)
        base.box([0.4, 0.06, 1.05], "#ffb08f", { at: [wall, 0.28, (i - 2.5) * 1.22] }, 0.03);
    }
    for (const side of [-1, 1] as const) this.wall(base, side);
    this.train.add(base.mesh(toy));
    this.root.add(this.train);
    for (const side of [-1, 1] as const) for (const at of SPOTS) this.gate(toy, side, at);
    this.ground = new THREE.MeshStandardMaterial({ color: STATIONS[0], roughness: 0.9 });
    for (const side of [-1, 1]) {
      const deck = new THREE.Mesh(new THREE.BoxGeometry(16, 0.3, 7), this.ground);
      deck.position.set(0, -0.19, side * (z + 3.68));
      deck.receiveShadow = true;
      this.train.add(deck);
    }
    const flat = new THREE.PlaneGeometry(DOOR_HALF * 2, 0.95);
    flat.rotateX(-Math.PI / 2);
    this.mat = new THREE.Mesh(
      flat,
      new THREE.MeshBasicMaterial({ color: LIME, transparent: true, opacity: 0.85 }),
    );
    this.root.add(this.mat);
    const tip = new THREE.Shape();
    tip.moveTo(0, 0.2);
    tip.lineTo(0.17, -0.08);
    tip.lineTo(0, -0.01);
    tip.lineTo(-0.17, -0.08);
    tip.closePath();
    const shape = new THREE.ShapeGeometry(tip);
    shape.rotateX(-Math.PI / 2);
    this.arrow = new THREE.Mesh(
      shape,
      new THREE.MeshBasicMaterial({ color: "#1f9d55", side: THREE.DoubleSide, depthTest: false }),
    );
    // 붐벼도 보이게 승객 위에 그린다
    this.arrow.renderOrder = 3;
    this.root.add(this.arrow);
    this.home = this.street(toy);
    this.cat = toyCat(toy, "#f0a35e");
    this.cat.scale.setScalar(1.15);
    const grass = new THREE.CircleGeometry(12, 40);
    grass.rotateX(-Math.PI / 2);
    this.lawn = new THREE.Mesh(
      grass,
      new THREE.MeshStandardMaterial({ color: "#ffc79a", roughness: 0.9 }),
    );
    this.lawn.position.set(0, -0.02, HOME_Z);
    this.lawn.receiveShadow = true;
    this.root.add(this.home, this.lawn, this.cat);
  }

  /** 새 칸: 승강장의 빛이 바뀐다 */
  board(train: number) {
    this.arriveHome(false);
    this.ground.color.set(STATIONS[train % STATIONS.length]);
  }

  /** 우리 동네: 열차는 떠나고 저녁 골목만 남는다 */
  arriveHome(isHome: boolean) {
    this.train.visible = !isHome;
    this.home.visible = isHome;
    this.lawn.visible = isHome;
    this.cat.visible = isHome;
  }

  update(ride: Commute, me: { x: number; z: number }, time: number, isRiding: boolean) {
    const blinkPhase = time * 16,
      isLit = Math.sin(blinkPhase) > 0,
      isLate = ride.door === "closing" || (ride.door === "open" && ride.left < 2.2);
    for (const gate of this.gates) {
      const isThis = gate.side === ride.side && gate.x === ride.doorX,
        shut =
          !isThis || ride.door === "shut"
            ? 1
            : ride.door === "closing"
              ? 1 - ride.left / CLOSING
              : 0,
        eased = shut ** 1.6,
        apart = DOOR_HALF * (0.5 + (1 - eased) * 0.92);
      for (const [i, each] of gate.leaves.entries()) {
        const dir = i === 0 ? -1 : 1,
          wanted = gate.x + dir * apart;
        each.position.x += (wanted - each.position.x) * 0.35;
      }
      const isRed = isThis && ride.door !== "open";
      gate.lamp.material.color.set(!isThis ? GRAY : isRed || (isLate && isLit) ? RED : "#3ddc84");
    }
    const isOpen = ride.door !== "shut" && isRiding;
    this.mat.visible = isOpen;
    this.mat.position.set(ride.doorX, 0.02, ride.side * (ROOM.z - 0.42));
    const glowPhase = time * 5,
      glow = REDUCED_MOTION ? 0 : Math.sin(glowPhase) * 0.2;
    this.mat.material.opacity = 0.7 + glow;
    this.mat.material.color.set(isLate && isLit ? RED : LIME);
    // 발밑의 화살표가 늘 열린 문을 가리킨다
    const dx = ride.doorX - me.x,
      dz = ride.side * ROOM.z - me.z,
      gap = Math.hypot(dx, dz);
    this.arrow.visible = isRiding && gap > 1.3;
    this.arrow.position.set(me.x + (dx / gap) * 0.95, 0.05, me.z + (dz / gap) * 0.95);
    this.arrow.rotation.y = Math.atan2(-dx, -dz);
  }

  /* ─── 내부 ─────────────────────────── */

  // 끝 벽: 문 사이의 기둥과 문 위의 띠
  private wall(base: Solid, side: -1 | 1) {
    const isFar = side === -1,
      tall = isFar ? FAR_TALL : NEAR_TALL,
      z = side * (ROOM.z + 0.06),
      paint = "#6fb7e8";
    const edges = [
      -(ROOM.x + 0.6),
      ...SPOTS.flatMap((x) => [x - DOOR_HALF, x + DOOR_HALF]),
      ROOM.x + 0.6,
    ];
    for (let i = 0; i < edges.length; i += 2) {
      const wide = edges[i + 1] - edges[i];
      if (wide < 0.02) continue;
      base.box(
        [wide, tall, 0.12],
        paint,
        { at: [(edges[i] + edges[i + 1]) / 2, tall / 2, z] },
        0.01,
      );
    }
    if (isFar) base.box([ROOM.x * 2 + 1.2, 0.07, 0.18], LIME, { at: [0, tall + 0.02, z] }, 0.02);
  }

  private gate(toy: THREE.Material, side: -1 | 1, x: number) {
    const isFar = side === -1,
      tall = isFar ? FAR_TALL - 0.04 : NEAR_TALL - 0.04,
      z = side * (ROOM.z + 0.06);
    const make = () => {
      const leaf = new Solid().box(
        [DOOR_HALF, tall, 0.07],
        "#dfe7f7",
        { at: [0, tall / 2, 0] },
        0.02,
      );
      if (isFar)
        leaf.box([DOOR_HALF * 0.6, 0.34, 0.09], "#9fd3f5", { at: [0, tall * 0.64, 0] }, 0.03);
      const mesh = leaf.mesh(toy);
      mesh.position.set(x, 0, z - side * 0.02);
      this.train.add(mesh);
      return mesh;
    };
    const lamp = new THREE.Mesh(
      new THREE.SphereGeometry(0.075, 14, 10),
      new THREE.MeshBasicMaterial({ color: GRAY }),
    );
    lamp.position.set(x, isFar ? FAR_TALL + 0.09 : NEAR_TALL + 0.04, z + 0.1);
    this.train.add(lamp);
    this.gates.push({ side, x, leaves: [make(), make()], lamp });
  }

  // 마지막 역 앞: 집으로 가는 저녁 길
  private street(toy: THREE.Material): THREE.Mesh {
    const z = HOME_Z + 0.4;
    const set = new Solid();
    for (const [x, back, tall, paint] of [
      [-2.6, -3.2, 1.7, "#ffcf9e"],
      [0.2, -3.7, 2.1, "#f7b2c4"],
      [2.7, -3.1, 1.6, "#bfe3c0"],
    ] as const) {
      set
        .box([1.9, tall, 1.2], paint, { at: [x, tall / 2, z + back] }, 0.06)
        .add(new THREE.ConeGeometry(1.5, 0.8, 4), "#c9603f", {
          at: [x, tall + 0.38, z + back],
          turn: [0, Math.PI / 4, 0],
        })
        .box([0.42, 0.78, 0.06], "#8a5a3c", { at: [x, 0.39, z + back + 0.62] }, 0.03)
        .box([0.34, 0.34, 0.06], "#fff0a8", { at: [x - 0.58, tall * 0.62, z + back + 0.62] }, 0.03)
        .box([0.34, 0.34, 0.06], "#fff0a8", { at: [x + 0.58, tall * 0.62, z + back + 0.62] }, 0.03);
    }
    for (const x of [-1.9, 1.9])
      set
        .tube(0.03, 0.045, 1.5, "#4c5a7a", { at: [x, 0.75, z - 0.9] })
        .ball(0.14, "#fff3b0", { at: [x, 1.58, z - 0.9] })
        .ball(0.34, "#6cc070", { at: [x * 1.45, 0.26, z - 1.1] });
    return set.mesh(toy);
  }
}
