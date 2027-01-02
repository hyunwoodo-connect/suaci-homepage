import * as THREE from "three";

import { toyCat } from "@/lib/game-kit/critters";
import { Solid } from "@/lib/game-kit/solid";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import type { Commute } from "./rules";
import { CLOSING, DOOR_HALF, ROOM } from "./rules";

// 열차 한 칸: 위가 열린 장난감 상자. 양 끝 벽에 문이 셋씩 있고, 열린 문 앞 바닥이 라임으로 빛난다.
// 문 밖은 승강장이고, 마지막 역의 승강장에는 고양이가 마중 나와 있다

/** 바닥에 눕힌다 */
const LAID = -Math.PI / 2;
/** 네모 지붕을 반듯하게 돌린다 */
const SQUARE = Math.PI / 4;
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
  /** PC 화면에서만 보이는 양옆: 이어지는 승강장과 선로 */
  private readonly sides: THREE.Mesh;
  /** 열차에 딸린 것 모두 — 우리 동네에서는 감춘다 */
  private readonly train = new THREE.Group();

  constructor(toy: THREE.Material) {
    const { x, z } = ROOM;
    const hull = x * 2 + 1.2,
      hullLong = z * 2 + 0.2;
    const span = x * 2,
      long = z * 2;
    const base = new Solid()
      .box([hull, 0.3, hullLong], "#8a93b8", { at: [0, -0.18, 0] }, 0.06)
      .box([span, 0.06, long], "#f4ead7", { at: [0, -0.02, 0] }, 0.02);
    for (let i = 0; i < 9; i += 1) {
      const seam = (i - 4) * 0.84;
      base.box([span, 0.02, 0.06], "#e6d8bf", { at: [0, 0.008, seam] }, 0.005);
    }
    for (const side of [-1, 1]) {
      const wall = side * (x + 0.3);
      // 옆 벽과 긴 의자
      const outer = side * (x + 0.56);
      const bench = z * 2 - 0.5;
      base
        .box([0.12, 0.62, long], "#6fb7e8", { at: [outer, 0.3, 0] }, 0.05)
        .box([0.44, 0.26, bench], "#ff9d7a", { at: [wall, 0.13, 0] }, 0.08);
      for (let i = 0; i < 6; i += 1) {
        const seatZ = (i - 2.5) * 1.08;
        base.box([0.4, 0.06, 0.96], "#ffb08f", { at: [wall, 0.28, seatZ] }, 0.03);
      }
    }
    for (const side of [-1, 1] as const) this.wall(base, side);
    const cabin = base.mesh(toy);
    this.train.add(cabin);
    this.root.add(this.train);
    for (const side of [-1, 1] as const) for (const at of SPOTS) this.gate(toy, side, at);
    this.ground = new THREE.MeshStandardMaterial({ color: STATIONS[0], roughness: 0.9 });
    const platform = this.platform(toy);
    this.sides = this.beyond(toy);
    this.sides.visible = false;
    this.train.add(platform, this.sides);
    // 승강장은 화면 끝까지 이어진다
    const ground = new THREE.BoxGeometry(60, 0.1, 60),
      floor = new THREE.Mesh(ground, this.ground);
    floor.position.set(0, -0.36, 0);
    floor.receiveShadow = true;
    this.train.add(floor);
    for (const side of [-1, 1]) {
      const slab = new THREE.BoxGeometry(16, 0.3, 7),
        deck = new THREE.Mesh(slab, this.ground);
      const deckZ = side * (z + 3.68);
      deck.position.set(0, -0.17, deckZ);
      deck.receiveShadow = true;
      this.train.add(deck);
    }
    const doorWide = DOOR_HALF * 2,
      flat = new THREE.PlaneGeometry(doorWide, 1.2);
    flat.rotateX(LAID);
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
    loop.rotateX(LAID);
    // 내 발밑의 고리. 바닥에 깔려 승객을 덮지 않는다
    this.halo = new THREE.Mesh(
      loop,
      new THREE.MeshBasicMaterial({
        color: LIME,
        transparent: true,
        opacity: 0.95,
      }),
    );
    this.root.add(this.halo);
    const tip = new THREE.Shape();
    tip.moveTo(0, 0.2);
    tip.lineTo(0.17, -0.08);
    tip.lineTo(0, -0.01);
    tip.lineTo(-0.17, -0.08);
    tip.closePath();
    const shape = new THREE.ShapeGeometry(tip);
    shape.rotateX(LAID);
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
    grass.rotateX(LAID);
    this.lawn = new THREE.Mesh(
      grass,
      new THREE.MeshStandardMaterial({ color: "#ffc79a", roughness: 0.9 }),
    );
    this.lawn.position.set(0, -0.02, HOME_Z);
    this.lawn.receiveShadow = true;
    this.root.add(this.home, this.lawn, this.cat);
  }

  /** 옆이 넓은 PC 화면이면 승강장과 선로를 화면 끝까지 잇는다 */
  widen(isWide: boolean) {
    this.sides.visible = isWide;
  }

  /** 새 칸: 승강장의 빛이 바뀐다 */
  board(train: number) {
    this.arriveHome(false);
    const light = STATIONS[train % STATIONS.length];
    this.ground.color.set(light);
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
      const live = isRed || (isLate && isLit) ? RED : "#3ddc84",
        shine = isThis ? live : GRAY;
      gate.lamp.material.color.set(shine);
    }
    const isOpen = ride.door !== "shut" && isRiding;
    this.mat.visible = isOpen;
    // 남은 시간만큼 라임이 줄어든다
    const whole = ride.wait,
      ratio = ride.door === "open" ? ride.left / whole : 0,
      shown = THREE.MathUtils.clamp(ratio, 0.06, 1),
      matZ = ride.side * (ROOM.z - 0.6 * shown);
    this.mat.position.set(ride.doorX, 0.02, matZ);
    const glowPhase = time * 5,
      glow = REDUCED_MOTION ? 0 : Math.sin(glowPhase) * 0.2;
    this.mat.material.opacity = 0.75 + glow;
    this.mat.scale.set(1, 1, shown);
    this.under.visible = isOpen;
    const underZ = ride.side * (ROOM.z - 0.6);
    this.under.position.set(ride.doorX, 0.015, underZ);
    const tint = isLate && isLit ? RED : LIME;
    this.mat.material.color.set(tint);
    // 발밑의 화살표가 늘 열린 문을 가리킨다
    const dx = ride.doorX - me.x,
      dz = ride.side * ROOM.z - me.z,
      gap = Math.hypot(dx, dz);
    this.halo.visible = isRiding;
    this.halo.position.set(me.x, 0.04, me.z);
    const wide = 1 + ride.slip * 0.3;
    this.halo.scale.setScalar(wide);
    this.arrow.visible = isRiding && gap > 1.3;
    const arrowX = me.x + (dx / gap) * 0.95,
      arrowZ = me.z + (dz / gap) * 0.95;
    this.arrow.position.set(arrowX, 0.05, arrowZ);
    this.arrow.rotation.y = Math.atan2(-dx, -dz);
  }

  /* ─── 내부 ─────────────────────────── */

  // 승강장: 노란 점자 줄, 타일 금, 기둥과 의자
  private platform(toy: THREE.Material): THREE.Mesh {
    const set = new Solid();
    for (const side of [-1, 1]) {
      const at = (far: number) => side * (ROOM.z + far);
      const dots = at(0.52);
      set.box([9, 0.03, 0.22], "#ffd23f", { at: [0, -0.01, dots] }, 0.01);
      for (let i = 0; i < 4; i += 1) {
        const far = 1.3 + i * 0.75,
          rowZ = at(far);
        set.box([16, 0.012, 0.035], "#ffffff", { at: [0, -0.015, rowZ] }, 0.004);
      }
      for (let i = 0; i < 9; i += 1) {
        const colX = (i - 4) * 1.1,
          colZ = at(2.2);
        set.box([0.035, 0.012, 3], "#ffffff", { at: [colX, -0.015, colZ] }, 0.004);
      }
      if (side > 0) continue;
      const poleZ = at(1.9),
        seatZ = at(3),
        restZ = at(3.2);
      for (const x of [-2.1, 2.1])
        set
          .tube(0.11, 0.13, 1.5, "#ffffff", { at: [x, 0.73, poleZ] })
          .tube(0.14, 0.14, 0.14, "#6fb7e8", { at: [x, 0.6, poleZ] });
      set
        .box([1.5, 0.1, 0.4], "#ff9d7a", { at: [0, 0.3, seatZ] }, 0.04)
        .box([1.5, 0.34, 0.08], "#ffb08f", { at: [0, 0.56, restZ] }, 0.03)
        .box([0.09, 0.3, 0.34], "#8a93b8", { at: [-0.55, 0.14, seatZ] }, 0.02)
        .box([0.09, 0.3, 0.34], "#8a93b8", { at: [0.55, 0.14, seatZ] }, 0.02);
    }
    return set.mesh(toy);
  }

  // 넓은 화면의 양옆: 점자 줄과 타일 금과 기둥이 이어지고, 열차 아래로 선로가 지나간다
  private beyond(toy: THREE.Material): THREE.Mesh {
    const set = new Solid();
    for (const dir of [-1, 1]) {
      for (const side of [-1, 1]) {
        const at = (far: number) => side * (ROOM.z + far),
          dots = at(0.52),
          colZ = at(2.2),
          dotsX = dir * 9.5;
        set.box([10, 0.03, 0.22], "#ffd23f", { at: [dotsX, -0.01, dots] }, 0.01);
        for (let i = 0; i < 9; i += 1) {
          const colX = dir * (5.5 + i * 1.1);
          set.box([0.035, 0.012, 3], "#ffffff", { at: [colX, -0.015, colZ] }, 0.004);
        }
      }
      const poleZ = -(ROOM.z + 1.9);
      for (const far of [6.3, 10.5]) {
        const x = dir * far;
        set
          .tube(0.11, 0.13, 1.5, "#ffffff", { at: [x, 0.73, poleZ] })
          .tube(0.14, 0.14, 0.14, "#6fb7e8", { at: [x, 0.6, poleZ] });
      }
      const from = ROOM.x + 0.9;
      for (let i = 0; i < 16; i += 1) {
        const x = dir * (from + i * 0.72);
        set.box([0.26, 0.05, 4.4], "#b98d6e", { at: [x, -0.3, 0] }, 0.02);
      }
      const railX = dir * (from + 5.5);
      for (const z of [-1.5, 1.5])
        set.box([12, 0.08, 0.12], "#8a93b8", { at: [railX, -0.24, z] }, 0.02);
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
      if (isFar) {
        const paneWide = DOOR_HALF * 0.6,
          paneAt = tall * 0.64;
        leaf.box([paneWide, 0.34, 0.09], "#9fd3f5", { at: [0, paneAt, 0] }, 0.03);
      }
      const mesh = leaf.mesh(toy);
      const leafZ = z - side * 0.02;
      mesh.position.set(x, 0, leafZ);
      this.train.add(mesh);
      return mesh;
    };
    const lamp = new THREE.Mesh(
      new THREE.SphereGeometry(0.075, 14, 10),
      new THREE.MeshBasicMaterial({ color: GRAY }),
    );
    const lampX = x + DOOR_HALF + 0.03,
      lampY = (isFar ? FAR_TALL : NEAR_TALL) + 0.14;
    lamp.position.set(lampX, lampY, z);
    this.train.add(lamp);
    const high = isFar ? FAR_TALL + 0.06 : NEAR_TALL + 0.06,
      frame = new Solid();
    for (const dir of [-1, 1]) {
      const postX = dir * (DOOR_HALF + 0.03),
        postY = high / 2;
      frame.box([0.1, high, 0.2], "#2fcf74", { at: [postX, postY, 0] }, 0.03);
    }
    const mesh = frame.mesh(toy);
    mesh.position.set(x, 0, z);
    this.train.add(mesh);
    const left = make(),
      right = make();
    this.gates.push({ side, x, leaves: [left, right], lamp, frame: mesh });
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
      const deep = z + back,
        front = deep + 0.5,
        knobX = x + 0.11,
        knob = front + 0.05,
        middle = tall / 2,
        eaves = tall + 0.33,
        paneY = tall * 0.68,
        aside = wide * 0.32,
        leftX = x - aside,
        rightX = x + aside,
        brim = wide * 0.78,
        roof = new THREE.ConeGeometry(brim, 0.7, 4, 1, false, SQUARE);
      set
        .box([wide, tall, 1], paint, { at: [x, middle, deep] }, 0.06)
        .add(roof, "#c9603f", {
          at: [x, eaves, deep],
        })
        .box([0.36, 0.7, 0.08], "#8a5a3c", { at: [x, 0.35, front] }, 0.03)
        .ball(0.025, "#ffd23f", { at: [knobX, 0.36, knob] })
        .box([0.28, 0.3, 0.08], "#fff0a8", { at: [leftX, paneY, front] }, 0.03)
        .box([0.28, 0.3, 0.08], "#fff0a8", { at: [rightX, paneY, front] }, 0.03);
    }
    // 앞마당: 디딤돌과 꽃
    for (const [x, near] of [
      [-0.5, 0.75],
      [0.12, 0.95],
      [-0.2, 1.4],
      [0.42, 1.55],
    ] as const) {
      const stoneZ = z + near;
      set.ball(0.2, "#ffe3c2", { at: [x, 0, stoneZ], size: [1.2, 0.12, 0.8] });
    }
    for (const [x, near, paint] of [
      [-0.95, 0.7, "#ffffff"],
      [-0.72, 1.35, "#ff8fb0"],
      [0.98, 0.85, "#ffd23f"],
      [0.8, 1.5, "#ffffff"],
      [1.2, 0.35, "#ff8fb0"],
    ] as const) {
      const bushZ = z + near,
        petalZ = bushZ + 0.03,
        leftX = x - 0.05,
        rightX = x + 0.06;
      set
        .ball(0.1, "#6cc070", { at: [x, 0.04, bushZ], size: [1.2, 0.7, 1] })
        .ball(0.04, paint, { at: [leftX, 0.13, petalZ] })
        .ball(0.04, paint, { at: [rightX, 0.12, bushZ] });
    }
    const sunsetZ = z - 7;
    set.ball(0.75, "#ffb35c", { at: [0.05, 1.5, sunsetZ], size: [1, 1, 0.1] });
    for (const x of [-1.55, 1.55]) {
      const poleZ = z - 0.9,
        bushX = x * 1.25,
        bushZ = z - 1.3;
      set
        .tube(0.03, 0.045, 1.5, "#4c5a7a", { at: [x, 0.75, poleZ] })
        .ball(0.14, "#fff3b0", { at: [x, 1.58, poleZ] })
        .ball(0.28, "#6cc070", { at: [bushX, 0.2, bushZ] });
    }
    return set.mesh(toy);
  }
}
