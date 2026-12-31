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
  /** 열린 문만 보이는 초록 문틀 */
  frame: THREE.Mesh;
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
  private readonly under: THREE.Mesh;
  private readonly halo: THREE.Mesh;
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
      base.box([x * 2, 0.02, 0.06], "#e6d8bf", { at: [0, 0.008, (i - 4) * 0.84] }, 0.005);
    for (const side of [-1, 1]) {
      const wall = side * (x + 0.3);
      // 옆 벽과 긴 의자
      base
        .box([0.12, 0.62, z * 2], "#6fb7e8", { at: [side * (x + 0.56), 0.3, 0] }, 0.05)
        .box([0.44, 0.26, z * 2 - 0.5], "#ff9d7a", { at: [wall, 0.13, 0] }, 0.08);
      for (let i = 0; i < 6; i += 1)
        base.box([0.4, 0.06, 0.96], "#ffb08f", { at: [wall, 0.28, (i - 2.5) * 1.08] }, 0.03);
    }
    for (const side of [-1, 1] as const) this.wall(base, side);
    this.train.add(base.mesh(toy));
    this.root.add(this.train);
    for (const side of [-1, 1] as const) for (const at of SPOTS) this.gate(toy, side, at);
    this.ground = new THREE.MeshStandardMaterial({ color: STATIONS[0], roughness: 0.9 });
    this.train.add(this.platform(toy));
    // 승강장은 화면 끝까지 이어진다
    const floor = new THREE.Mesh(new THREE.BoxGeometry(60, 0.1, 60), this.ground);
    floor.position.set(0, -0.36, 0);
    floor.receiveShadow = true;
    this.train.add(floor);
    for (const side of [-1, 1]) {
      const deck = new THREE.Mesh(new THREE.BoxGeometry(16, 0.3, 7), this.ground);
      deck.position.set(0, -0.17, side * (z + 3.68));
      deck.receiveShadow = true;
      this.train.add(deck);
    }
    const flat = new THREE.PlaneGeometry(DOOR_HALF * 2, 1.2);
    flat.rotateX(-Math.PI / 2);
    this.mat = new THREE.Mesh(
      flat,
      new THREE.MeshBasicMaterial({ color: LIME, transparent: true, opacity: 0.85 }),
    );
    this.under = new THREE.Mesh(
      flat.clone(),
      new THREE.MeshBasicMaterial({ color: "#2f9e5b", transparent: true, opacity: 0.35 }),
    );
    this.root.add(this.under, this.mat);
    const loop = new THREE.RingGeometry(0.3, 0.37, 36);
    loop.rotateX(-Math.PI / 2);
    // 붐벼도 내가 어디 있는지 보인다
    this.halo = new THREE.Mesh(
      loop,
      new THREE.MeshBasicMaterial({
        color: LIME,
        transparent: true,
        opacity: 0.95,
        depthTest: false,
      }),
    );
    this.halo.renderOrder = 2;
    this.root.add(this.halo);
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
      gate.frame.visible = isThis;
      gate.lamp.visible = isThis;
      const isRed = isThis && ride.door !== "open";
      gate.lamp.material.color.set(!isThis ? GRAY : isRed || (isLate && isLit) ? RED : "#3ddc84");
    }
    const isOpen = ride.door !== "shut" && isRiding;
    this.mat.visible = isOpen;
    this.mat.position.set(
      ride.doorX,
      0.02,
      ride.side *
        (ROOM.z -
          0.6 * Math.max(0.06, Math.min(1, ride.door === "open" ? ride.left / ride.wait : 0))),
    );
    const glowPhase = time * 5,
      glow = REDUCED_MOTION ? 0 : Math.sin(glowPhase) * 0.2;
    this.mat.material.opacity = 0.75 + glow;
    // 남은 시간만큼 라임이 줄어든다
    const whole = ride.wait,
      ratio = ride.door === "open" ? ride.left / whole : 0;
    this.mat.scale.set(1, 1, Math.max(0.06, Math.min(1, ratio)));
    this.under.visible = isOpen;
    this.under.position.set(ride.doorX, 0.015, ride.side * (ROOM.z - 0.6));
    this.mat.material.color.set(isLate && isLit ? RED : LIME);
    // 발밑의 화살표가 늘 열린 문을 가리킨다
    const dx = ride.doorX - me.x,
      dz = ride.side * ROOM.z - me.z,
      gap = Math.hypot(dx, dz);
    this.halo.visible = isRiding;
    this.halo.position.set(me.x, 0.04, me.z);
    const wide = 1 + ride.slip * 0.3;
    this.halo.scale.setScalar(wide);
    this.arrow.visible = isRiding && gap > 1.3;
    this.arrow.position.set(me.x + (dx / gap) * 0.95, 0.05, me.z + (dz / gap) * 0.95);
    this.arrow.rotation.y = Math.atan2(-dx, -dz);
  }

  /* ─── 내부 ─────────────────────────── */

  // 승강장: 노란 점자 줄, 타일 금, 기둥과 의자
  private platform(toy: THREE.Material): THREE.Mesh {
    const set = new Solid();
    for (const side of [-1, 1]) {
      const at = (far: number) => side * (ROOM.z + far);
      set.box([9, 0.03, 0.22], "#ffd23f", { at: [0, -0.01, at(0.52)] }, 0.01);
      for (let i = 0; i < 4; i += 1)
        set.box([16, 0.012, 0.035], "#ffffff", { at: [0, -0.015, at(1.3 + i * 0.75)] }, 0.004);
      for (let i = 0; i < 9; i += 1)
        set.box([0.035, 0.012, 3], "#ffffff", { at: [(i - 4) * 1.1, -0.015, at(2.2)] }, 0.004);
      if (side > 0) continue;
      for (const x of [-2.1, 2.1])
        set
          .tube(0.11, 0.13, 1.5, "#ffffff", { at: [x, 0.73, at(1.9)] })
          .tube(0.14, 0.14, 0.14, "#6fb7e8", { at: [x, 0.6, at(1.9)] });
      set
        .box([1.5, 0.1, 0.4], "#ff9d7a", { at: [0, 0.3, at(3)] }, 0.04)
        .box([1.5, 0.34, 0.08], "#ffb08f", { at: [0, 0.56, at(3.2)] }, 0.03)
        .box([0.09, 0.3, 0.34], "#8a93b8", { at: [-0.55, 0.14, at(3)] }, 0.02)
        .box([0.09, 0.3, 0.34], "#8a93b8", { at: [0.55, 0.14, at(3)] }, 0.02);
    }
    return set.mesh(toy);
  }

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
    if (!isFar) return;
    for (let i = 0; i < edges.length; i += 2) {
      const wide = edges[i + 1] - edges[i];
      if (wide > 0.02)
        base.box(
          [wide, 0.07, 0.18],
          LIME,
          { at: [(edges[i] + edges[i + 1]) / 2, tall + 0.02, z] },
          0.02,
        );
    }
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
    lamp.position.set(x + DOOR_HALF + 0.03, (isFar ? FAR_TALL : NEAR_TALL) + 0.14, z);
    this.train.add(lamp);
    const high = isFar ? FAR_TALL + 0.06 : NEAR_TALL + 0.06,
      frame = new Solid();
    for (const dir of [-1, 1])
      frame.box([0.1, high, 0.2], "#2fcf74", { at: [dir * (DOOR_HALF + 0.03), high / 2, 0] }, 0.03);
    const mesh = frame.mesh(toy);
    mesh.position.set(x, 0, z);
    this.train.add(mesh);
    this.gates.push({ side, x, leaves: [make(), make()], lamp, frame: mesh });
  }

  // 마지막 역 앞: 집으로 가는 저녁 길
  private street(toy: THREE.Material): THREE.Mesh {
    const z = HOME_Z + 0.4;
    const set = new Solid();
    for (const [x, back, tall, paint, wide] of [
      [-1.12, -2.6, 1.5, "#ffcf9e", 1.5],
      [1.18, -2.9, 1.8, "#f7b2c4", 1.5],
      [-3.1, -3.1, 1.7, "#bfe3c0", 1.7],
      [3.2, -3.1, 1.6, "#bcd4ff", 1.7],
    ] as const) {
      const front = z + back + 0.5;
      set
        .box([wide, tall, 1], paint, { at: [x, tall / 2, z + back] }, 0.06)
        .add(new THREE.ConeGeometry(wide * 0.78, 0.7, 4, 1, false, Math.PI / 4), "#c9603f", {
          at: [x, tall + 0.33, z + back],
        })
        .box([0.36, 0.7, 0.08], "#8a5a3c", { at: [x, 0.35, front] }, 0.03)
        .ball(0.025, "#ffd23f", { at: [x + 0.11, 0.36, front + 0.05] })
        .box([0.28, 0.3, 0.08], "#fff0a8", { at: [x - wide * 0.32, tall * 0.68, front] }, 0.03)
        .box([0.28, 0.3, 0.08], "#fff0a8", { at: [x + wide * 0.32, tall * 0.68, front] }, 0.03);
    }
    // 앞마당: 디딤돌과 꽃
    for (const [x, near] of [
      [-0.5, 0.75],
      [0.12, 0.95],
      [-0.2, 1.4],
      [0.42, 1.55],
    ] as const)
      set.ball(0.2, "#ffe3c2", { at: [x, 0, z + near], size: [1.2, 0.12, 0.8] });
    for (const [x, near, paint] of [
      [-0.95, 0.7, "#ffffff"],
      [-0.72, 1.35, "#ff8fb0"],
      [0.98, 0.85, "#ffd23f"],
      [0.8, 1.5, "#ffffff"],
      [1.2, 0.35, "#ff8fb0"],
    ] as const) {
      set
        .ball(0.1, "#6cc070", { at: [x, 0.04, z + near], size: [1.2, 0.7, 1] })
        .ball(0.04, paint, { at: [x - 0.05, 0.13, z + near + 0.03] })
        .ball(0.04, paint, { at: [x + 0.06, 0.12, z + near] });
    }
    set.ball(0.75, "#ffb35c", { at: [0.05, 1.5, z - 7], size: [1, 1, 0.1] });
    for (const x of [-1.55, 1.55])
      set
        .tube(0.03, 0.045, 1.5, "#4c5a7a", { at: [x, 0.75, z - 0.9] })
        .ball(0.14, "#fff3b0", { at: [x, 1.58, z - 0.9] })
        .ball(0.28, "#6cc070", { at: [x * 1.25, 0.2, z - 1.3] });
    return set.mesh(toy);
  }
}
