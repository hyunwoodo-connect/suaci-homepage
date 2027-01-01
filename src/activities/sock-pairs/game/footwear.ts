import type * as THREE from "three";

import { Bootie } from "./bootie";
import type { Hero } from "./hero";
import type { SockKind } from "./kinds";
import type { Socks } from "./socks";
import { trimOf } from "./socks";

// 발에 신긴 양말. 판 내내 왼발에 한 짝이 신겨 있고(제목의 답이 눈앞에 숨어 있다), 다 맞추고 누우면 두 발에 마지막 켤레를 신는다.
// 신발은 몸의 색칠이라 벗길 수 없어 그 위에 덧신는다 — 발의 자리와 방향을 매 프레임 따라간다

/** 발에 신긴 양말 두 짝 */
export class Footwear {
  private readonly worn = new Bootie();
  private readonly wornMate = new Bootie();
  /** 장면에 올릴 것 */
  readonly roots: THREE.Object3D[] = [this.worn.root, this.wornMate.root];

  constructor(private readonly socks: Socks) {}

  /** 왼발에 그 무늬를 신긴다 */
  wear(kind: SockKind) {
    this.dress(this.worn, kind);
  }

  /** 두 발에 그 무늬를 신긴다(소파에 누울 때) */
  wearBoth(kind: SockKind) {
    this.dress(this.worn, kind);
    this.dress(this.wornMate, kind);
  }

  /** 한 프레임: 발을 따라간다. isOnFoot: 왼발의 한 짝이 아직 신겨 있나 · isResting: 누웠나 */
  update(hero: Hero, isOnFoot: boolean, isResting: boolean) {
    const { worn, wornMate } = this;
    if (worn.isLoose && hero.shoe) worn.fit(hero.shoe);
    if (wornMate.isLoose && hero.otherShoe) wornMate.fit(hero.otherShoe);
    worn.root.visible = isOnFoot || isResting;
    wornMate.root.visible = isResting;
    hero.tuckShoes(worn.root.visible, isResting);
    worn.root.position.copy(hero.foot);
    worn.root.quaternion.copy(hero.footTurn);
    wornMate.root.position.copy(hero.otherFoot);
    wornMate.root.quaternion.copy(hero.otherFootTurn);
  }

  dispose() {
    this.worn.dispose();
    this.wornMate.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  private dress(bootie: Bootie, kind: SockKind) {
    const pattern = this.socks.materialOf(kind),
      trim = trimOf(kind);
    bootie.wear(pattern, trim);
  }
}
