import type * as THREE from "three";

import { add, isPcScreen, style } from "./dom";
import { INK, LIME, REDUCED_MOTION } from "./theme";

// 화면에 잠깐 튀어 오르는 게임 말(PERFECT, MISS …). 몇 개를 돌려 쓴다

const COUNT = 4;

/** 판정 글자들 */
export class Pops {
  private readonly pops: HTMLElement[] = [];
  private next = 0;

  constructor(private readonly root: HTMLElement) {
    for (let i = 0; i < COUNT; i += 1) {
      const pop = add(root, "div", {
        position: "absolute",
        left: "0",
        top: "0",
        padding: "4px 12px",
        borderRadius: "999px",
        fontWeight: "800",
        whiteSpace: "nowrap",
        opacity: "0",
      });
      this.pops.push(pop);
    }
  }

  /** (x, y)px 를 가운데로 튀어 오른다. isLoud: 크게 */
  show(text: string, x: number, y: number, isLoud = false) {
    const pop = this.pops[this.next];
    this.next = (this.next + 1) % COUNT;
    pop.textContent = text;
    // PC 는 멀리서 본다 — 글자를 키우고, 커진 위 표시를 비킨다
    const isPc = isPcScreen(this.root),
      size = isLoud ? 26 : 18,
      grown = isPc ? size * 1.45 : size,
      roof = isPc ? 92 : 70,
      lowest = roof + 4;
    style(pop, {
      fontSize: `${grown}px`,
      background: isLoud ? LIME : INK,
      color: isLoud ? INK : LIME,
    });
    const half = pop.offsetWidth / 2,
      room = this.root.clientWidth - half - 10,
      capped = Math.min(room, x),
      least = half + 10,
      left = Math.max(least, capped) - half,
      top = Math.max(lowest, y),
      above = top - grown * 1.9,
      higher = Math.max(roof, above),
      from = `translate(${left}px, ${top}px)`,
      to = `translate(${left}px, ${higher}px)`,
      still = [
        { transform: from, opacity: 1 },
        { transform: from, opacity: 0 },
      ],
      lively = [
        { transform: `${from} scale(.5)`, opacity: 0 },
        { transform: `${from} scale(1.2)`, opacity: 1, offset: 0.14 },
        { transform: `${to} scale(1)`, opacity: 1, offset: 0.7 },
        { transform: `${to} scale(.9)`, opacity: 0 },
      ];
    const duration = isLoud ? 1000 : 620,
      frames = REDUCED_MOTION ? still : lively;
    pop.animate(frames, { duration, easing: "ease-out" });
  }

  /** 떠 있는 글자를 모두 거둔다 */
  clear() {
    for (const pop of this.pops) for (const each of pop.getAnimations()) each.cancel();
  }
}

/** 세계의 자리를 화면의 px 로 */
export function onScreen(spot: THREE.Vector3, camera: THREE.Camera, canvas: HTMLCanvasElement) {
  const at = spot.clone().project(camera);
  return {
    x: (at.x * 0.5 + 0.5) * canvas.clientWidth,
    y: (0.5 - at.y * 0.5) * canvas.clientHeight,
  };
}
