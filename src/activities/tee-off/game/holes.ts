import * as THREE from "three";

import { TARGET } from "../goal";
import type { Ground } from "./ground";
import { BALL } from "./ground";
import { PANCAKE } from "./hero";
import { Island } from "./island";
import type { Links } from "./rules";

// 연못에 줄지어 뜬 아홉 홀. 보이는 둘만 바로 세우고 나머지는 노는 동안 하나씩 세운다: 새 판의 첫 장이 멎지 않는다

/** 섬과 섬 사이(m) */
const GAP = 3.8;
/** 나머지 홀을 하나씩 세우는 사이(장) */
const EASE = 6;

/** 아홉 섬 */
export class Holes {
  private islands: Island[] = [];
  /** 섬마다 뒤로 밀린 z */
  private offsets: number[] = [];
  private links: Links | null = null;
  private isWide = false;
  /** 다음 홀을 세울 때까지 남은 장 */
  private waiting = EASE;

  constructor(
    private readonly scene: THREE.Scene,
    private readonly toy: THREE.Material,
  ) {}

  /** 새 판의 무대 */
  stage(links: Links) {
    for (const island of this.islands) this.discard(island.root);
    this.islands = [];
    this.offsets = [];
    this.links = links;
    let offset = 0;
    for (let i = 0; i < TARGET; i += 1) {
      const ground = links.groundOf(i);
      this.offsets.push(offset);
      offset -= endOf(ground) + GAP;
    }
    this.raise(1);
  }

  /** 같은 판을 처음으로 되돌린다(시연이 끝난 뒤) */
  calm(links: Links) {
    this.links = links;
    for (const island of this.islands) island.flag.calm();
    this.islands[0].ground = links.ground;
  }

  face(isWide: boolean) {
    this.isWide = isWide;
    for (const { flag } of this.islands) flag.face(isWide);
  }

  offsetOf(hole: number): number {
    return this.offsets[hole] ?? 0;
  }

  /** hole 번째 홀의 구멍(세계) */
  cupOf(hole: number): [number, number, number] {
    const [x, y] = this.links!.courses[hole].cup;
    return [x, 0, this.offsetOf(hole) - y];
  }

  at(hole: number): Island {
    return this.islands[hole];
  }

  /** hole 번째 홀에 왔다. 규칙이 쓰는 바로 그 바닥을 그린다: 지친 도장은 그림에서도 쉰다 */
  arrive(hole: number) {
    const next = hole + 1;
    this.raise(next);
    this.islands[hole].ground = this.links!.ground;
  }

  hide() {
    for (const island of this.islands) island.root.visible = false;
  }

  /** 지금 홀과 그 앞뒤만 움직이고 보인다. at, small: 공의 자리와 크기 */
  update(links: Links, at: THREE.Vector3, small: number, dt: number, time: number) {
    this.waiting -= 1;
    if (this.waiting <= 0) this.raise(this.islands.length);
    const { ball, phase, hole } = links,
      passer = { x: at.x, y: at.y, z: at.z, r: BALL * small };
    for (const [i, island] of this.islands.entries()) {
      const apart = i - hole;
      island.root.visible = Math.abs(apart) < 2;
      if (!island.root.visible) continue;
      if (i !== hole) {
        island.update(time, 9, passer, dt, time, { isOver: i < hole });
        continue;
      }
      const isOnTurf = phase === "roll" || phase === "rest",
        near = phase === "fly" ? 9 : links.toCup();
      island.update(links.clock, near, passer, dt, time, {
        thick: phase === "flat" ? PANCAKE * BALL * 2 : 0,
        isOver: phase === "sink",
        spot: isOnTurf ? [ball.x, ball.y] : undefined,
      });
    }
  }

  /* ─── 내부 ─────────────────────────── */

  // last 번째 홀까지 세운다
  private raise(last: number) {
    this.waiting = EASE;
    const final = TARGET - 1,
      end = Math.min(last, final);
    for (let i = this.islands.length; i <= end; i += 1) {
      const ground = this.links!.groundOf(i),
        number = i + 1,
        island = new Island(ground, this.toy, number);
      island.root.position.z = this.offsets[i];
      island.root.visible = false;
      island.flag.face(this.isWide);
      this.scene.add(island.root);
      this.islands.push(island);
    }
  }

  private discard(root: THREE.Object3D) {
    root.removeFromParent();
    root.traverse((each) => {
      if (!(each instanceof THREE.Mesh)) return;
      each.geometry.dispose();
      const { material } = each;
      if (material === this.toy || Array.isArray(material)) return;
      if (material.map instanceof THREE.Texture) material.map.dispose();
      material.dispose();
    });
  }
}

/* ─── 내부 ─────────────────────────── */

// 코스의 끝(가장 먼 y)
function endOf({ course }: Ground): number {
  return Math.max(...course.floor.map(([, y]) => y));
}
