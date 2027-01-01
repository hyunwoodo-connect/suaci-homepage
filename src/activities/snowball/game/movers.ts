import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";
import { clamp } from "@/lib/game-kit/maths";
import { Solid } from "@/lib/game-kit/solid";

import type { Dog } from "./dog";
import { LIVELY } from "./math";
import type { Sweeper } from "./sweeper";

// 돌아다니는 것 둘의 그림: 새 눈으로 달려가 파헤치는 강아지, 넉가래를 밀며 오가는 눈 치우는 사람

const FUR = "#e8a765",
  CREAM = "#fff3df",
  DARK = "#3b2f2f";
const COAT = "#ff8a3d",
  SKIN = "#ffd7b8";

/** 강아지 */
export class DogView {
  readonly root = new THREE.Group();
  private readonly body: THREE.Mesh;
  private readonly tail: THREE.Mesh;
  private readonly legs: THREE.Mesh[] = [];
  private yaw = 0;

  constructor(toy: THREE.Material) {
    const ear = new THREE.ConeGeometry(0.075, 0.16, 10),
      otherEar = ear.clone();
    this.body = new Solid()
      .ball(0.2, FUR, { at: [0, 0.36, -0.02], size: [0.95, 0.92, 1.4] })
      .ball(0.15, CREAM, { at: [0, 0.33, 0.13], size: [0.95, 1, 0.9] })
      .ball(0.2, FUR, { at: [0, 0.6, 0.24] })
      .ball(0.105, CREAM, { at: [0, 0.54, 0.38], size: [1.1, 0.8, 1] })
      .ball(0.036, DARK, { at: [0, 0.58, 0.475] })
      .ball(0.028, DARK, { at: [0.08, 0.65, 0.405] })
      .ball(0.028, DARK, { at: [-0.08, 0.65, 0.405] })
      .add(ear, FUR, { at: [0.12, 0.8, 0.2], turn: [0, 0, -0.25] })
      .add(otherEar, FUR, { at: [-0.12, 0.8, 0.2], turn: [0, 0, 0.25] })
      .ring(0.145, 0.034, "#caf15e", { at: [0, 0.47, 0.17], turn: [1.1, 0, 0] })
      .mesh(toy);
    this.tail = new Solid()
      .ball(0.075, FUR, { at: [0, 0.07, 0] })
      .ball(0.08, FUR, { at: [0, 0.15, -0.02] })
      .ball(0.065, CREAM, { at: [0, 0.23, 0.01] })
      .mesh(toy);
    this.tail.position.set(0, 0.44, -0.26);
    this.root.add(this.body, this.tail);
    for (const x of [0.1, -0.1])
      for (const z of [0.14, -0.17]) {
        const leg = new Solid()
          .ball(0.062, FUR, { at: [0, -0.09, 0], size: [1, 1.9, 1] })
          .ball(0.06, CREAM, { at: [0, -0.2, 0.015], size: [1, 0.7, 1.2] })
          .mesh(toy);
        leg.position.set(x, 0.24, z);
        this.legs.push(leg);
        this.root.add(leg);
      }
  }

  update(dt: number, time: number, dog: Dog) {
    const { root, body, tail, legs } = this,
      wanted = Math.atan2(dog.wayX, dog.wayZ),
      gap = wanted - this.yaw,
      gapSin = Math.sin(gap),
      gapCos = Math.cos(gap),
      off = Math.atan2(gapSin, gapCos);
    this.yaw += off * ease(14, dt);
    const isDigging = dog.mood === "dig",
      quick = Math.min(4, dog.speed),
      run = time * (6 + quick * 5),
      stride = Math.sin(run),
      hop = Math.abs(stride) * 0.05 * LIVELY * Math.min(2, quick),
      y = (dog.speed > 0.1 ? hop : 0) - 0.02,
      scrabble = time * 38,
      shiver = isDigging ? Math.sin(scrabble) * LIVELY : 0;
    root.position.set(dog.x, y, dog.z);
    root.rotation.y = this.yaw;
    // 파헤칠 때는 머리를 눈에 박고 엉덩이를 든다
    const bow = isDigging ? 0.55 : 0,
      tremble = shiver * 0.08;
    body.rotation.set(bow, 0, tremble);
    body.position.y = isDigging ? -0.06 : 0;
    const wagPhase = time * (isDigging ? 24 : 12),
      wag = Math.sin(wagPhase) * 0.5 * LIVELY;
    tail.rotation.set(-0.5, 0, wag);
    const reach = isDigging ? 0.7 : quick * 0.24,
      swing = clamp(reach, 0, 0.8),
      beat = isDigging ? scrabble : run;
    for (const [i, leg] of legs.entries()) {
      const phase = beat + (i % 3 === 0 ? 0 : Math.PI),
        // 파헤칠 때는 앞발만 바쁘다
        isBusy = !isDigging || i % 2 === 0;
      leg.rotation.x = isBusy ? Math.sin(phase) * swing : 0;
    }
  }
}

/** 눈 치우는 사람 */
export class SweeperView {
  readonly root = new THREE.Group();
  private readonly legs: THREE.Mesh[] = [];
  private readonly top: THREE.Mesh;

  constructor(toy: THREE.Material) {
    const quarter = Math.PI / 2;
    // 오른쪽(+x)을 보고 넉가래를 민다
    this.top = new Solid()
      .ball(0.3, COAT, { at: [0, 0.84, 0], size: [1, 1.2, 1.05] })
      .ball(0.2, SKIN, { at: [0.04, 1.32, 0] })
      .ball(0.215, "#3a4152", { at: [0, 1.38, 0], size: [1, 0.72, 1] })
      .ball(0.08, "#3a4152", { at: [0, 1.28, 0.2], size: [0.8, 1.3, 0.6] })
      .ball(0.08, "#3a4152", { at: [0, 1.28, -0.2], size: [0.8, 1.3, 0.6] })
      .ball(0.025, DARK, { at: [0.215, 1.34, 0.07] })
      .ball(0.025, DARK, { at: [0.215, 1.34, -0.07] })
      .ring(0.19, 0.06, "#caf15e", { at: [0, 1.13, 0], turn: [quarter, 0, 0] })
      .ball(0.09, COAT, { at: [0.22, 0.88, 0.27], size: [1.9, 0.9, 0.9] })
      .ball(0.09, COAT, { at: [0.22, 0.88, -0.27], size: [1.9, 0.9, 0.9] })
      .ball(0.075, "#3a4152", { at: [0.4, 0.86, 0.22] })
      .ball(0.075, "#3a4152", { at: [0.4, 0.86, -0.22] })
      .tube(0.03, 0.03, 0.5, "#d9a066", { at: [0.4, 0.86, 0], turn: [quarter, 0, 0] })
      .tube(0.03, 0.03, 1.0, "#d9a066", { at: [0.62, 0.5, 0], turn: [0, 0, 0.95] })
      .box([0.12, 0.34, 1.7], "#ff5c5c", { at: [0.98, 0.16, 0], turn: [0, 0, -0.25] }, 0.05)
      .box([0.3, 0.26, 1.6], "#ffffff", { at: [1.16, 0.12, 0] }, 0.1)
      .mesh(toy);
    this.root.add(this.top);
    for (const z of [0.13, -0.13]) {
      const leg = new Solid()
        .ball(0.1, "#3a4152", { at: [0, -0.22, 0], size: [1, 2.3, 1] })
        .ball(0.11, "#7d4a28", { at: [0.04, -0.46, 0], size: [1.4, 0.7, 1] })
        .mesh(toy);
      leg.position.set(0, 0.56, z);
      this.legs.push(leg);
      this.root.add(leg);
    }
  }

  update(time: number, sweeper: Sweeper) {
    const { root, top, legs } = this,
      isWalking = sweeper.state === "work" && sweeper.stun === 0,
      pace = time * 9,
      step = isWalking ? Math.sin(pace) * LIVELY : 0,
      jolt = time * 50,
      // 부딪히면 부르르 놀란다
      shock = sweeper.stun > 0 ? Math.sin(jolt) * 0.05 * LIVELY : 0;
    root.visible = sweeper.state !== "away";
    const x = sweeper.x + shock;
    root.position.set(x, 0, sweeper.z);
    root.rotation.y = sweeper.way > 0 ? 0 : Math.PI;
    top.position.y = Math.abs(step) * 0.04;
    top.rotation.z = isWalking ? -0.1 : 0.06;
    for (const [i, leg] of legs.entries()) leg.rotation.z = (i === 0 ? step : -step) * 0.5;
  }
}
