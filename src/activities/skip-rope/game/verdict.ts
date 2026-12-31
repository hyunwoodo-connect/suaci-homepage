import { add, style } from "@/lib/game-kit/dom";
import { INK, LIME, REDUCED_MOTION } from "@/lib/game-kit/theme";

import type { Need } from "./rules";

// 판정 글자와 맞는 손짓 그림. 한 자리에 하나만 뜬다 — 새것이 뜨면 앞의 것은 바로 사라진다

const HAND = `<path d="M25 38V14a5.5 5.5 0 0111 0v15l12 2.6a7 7 0 015.5 8L51 56a9 9 0 01-9 7H32a10 10 0 01-7.6-3.6L13 45a4.4 4.4 0 016.6-5.8z" fill="${LIME}" stroke="${INK}" stroke-width="3.4" stroke-linejoin="round"/>`,
  LINE = `fill="none" stroke="${LIME}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"`;
/** 톡 = 손과 짧은 선 셋 · 꾹 = 손을 두른 고리 둘 · 아래로 밀기 = 손과 아래 화살표 */
const PICTURES: Record<Need, string> = {
  tap: `<svg viewBox="-6 -8 76 84" width="60" height="66" aria-hidden="true"><path d="M30-3v-2M14 3l-3-3M47 3l3-3" ${LINE}/>${HAND}</svg>`,
  hold: `<svg viewBox="-14 -22 92 100" width="66" height="72" aria-hidden="true"><circle cx="30.5" cy="13" r="17" ${LINE}/><circle cx="30.5" cy="13" r="29" ${LINE} opacity=".6"/>${HAND}</svg>`,
  duck: `<svg viewBox="0 0 108 76" width="94" height="66" aria-hidden="true">${HAND}<path d="M84 12v48M68 45l16 16 16-16" ${LINE}/></svg>`,
};
/** 손짓 그림이 떠 있는 시간(ms) */
const SIGN = 800;

/** 판정이 뜰 자리(px). floor: 아래쪽 끝이 이보다 내려가지 않는다(말풍선의 위) */
export interface Place {
  x: number;
  y: number;
  floor: number;
}

/** 판정 한 자리 */
export class Verdict {
  private readonly box: HTMLElement;
  private motion: Animation | null = null;

  constructor(private readonly root: HTMLElement) {
    this.box = add(root, "div", {
      position: "absolute",
      left: "0",
      top: "0",
      fontWeight: "800",
      whiteSpace: "nowrap",
      opacity: "0",
    });
  }

  /** 자리를 가운데로 판정을 띄운다. isLoud: 크게 */
  say(text: string, at: Place, isLoud = false) {
    this.box.textContent = text;
    style(this.box, {
      padding: "4px 12px",
      borderRadius: "999px",
      fontSize: isLoud ? "26px" : "18px",
      background: isLoud ? LIME : INK,
      color: isLoud ? INK : LIME,
    });
    const duration = isLoud ? 1000 : 620;
    this.rise(at, duration);
  }

  /** 맞는 손짓을 그림으로 보여 준다 */
  sign(need: Need, at: Place) {
    this.box.innerHTML = PICTURES[need];
    style(this.box, { padding: "9px 14px", borderRadius: "24px", background: INK });
    this.rise(at, SIGN);
  }

  get isShowing(): boolean {
    return this.motion?.playState === "running";
  }

  clear() {
    this.motion?.cancel();
    this.motion = null;
  }

  /* ─── 내부 ─────────────────────────── */

  private rise({ x, y, floor }: Place, duration: number) {
    const { box, root } = this,
      half = box.offsetWidth / 2,
      room = root.clientWidth - half - 10,
      capped = Math.min(room, x),
      least = half + 10,
      left = Math.max(least, capped) - half,
      lowest = floor - box.offsetHeight,
      centered = y - box.offsetHeight / 2,
      middle = Math.min(centered, lowest),
      // 위 표시줄을 덮지 않는다
      top = Math.max(68, middle),
      place = `translate(${left}px, ${top}px)`;
    this.motion?.cancel();
    const lively = [
        { transform: `${place} scale(.6)`, opacity: 0 },
        { transform: `${place} scale(1.16)`, opacity: 1, offset: 0.14 },
        { transform: `${place} scale(1)`, opacity: 1, offset: 0.26 },
        { transform: `${place} scale(1)`, opacity: 1, offset: 0.85 },
        { transform: `${place} scale(.94)`, opacity: 0 },
      ],
      still = [
        { transform: place, opacity: 1 },
        { transform: place, opacity: 1, offset: 0.9 },
        { transform: place, opacity: 0 },
      ],
      frames = REDUCED_MOTION ? still : lively;
    this.motion = box.animate(frames, { duration, easing: "ease-out" });
  }
}
