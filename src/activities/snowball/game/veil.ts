import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";

// 눈덩이 앞을 가리는 것(눈사람·나무·차)은 비쳐 보이게 한다 — 주인공이 가려지지 않게

/** 비친 정도(0 = 안 보임) */
const FAINT = 0.06;

/** 가릴 수 있는 것 하나 */
export class Veil {
  /** 이 물건만의 재질 — 혼자 비치게 */
  readonly paints: THREE.Material[];
  private shown = 1;

  constructor(
    shared: readonly THREE.Material[],
    private readonly spot: THREE.Vector3,
    private readonly wide: number,
    private readonly tall: number,
  ) {
    this.paints = shared.map((paint) => paint.clone());
  }

  /** 카메라 쪽(+z)에서 (x, z)의 눈덩이를 가리면 흐려진다. r: 눈덩이의 반지름 */
  update(dt: number, x: number, z: number, r: number) {
    const ahead = this.spot.z - z,
      across = this.spot.x - x,
      aside = Math.abs(across),
      isOver = ahead > 0.2 && ahead < this.tall * 1.05 + r * 0.4 && aside < this.wide + r * 0.6,
      aim = isOver ? FAINT : 1,
      share = ease(9, dt);
    this.shown += (aim - this.shown) * share;
    const isFaint = this.shown < 0.99;
    for (const paint of this.paints) {
      if (paint.transparent !== isFaint) {
        paint.transparent = isFaint;
        paint.needsUpdate = true;
      }
      paint.opacity = isFaint ? this.shown : 1;
    }
  }

  /** 치운다 */
  dispose() {
    for (const paint of this.paints) paint.dispose();
  }
}
