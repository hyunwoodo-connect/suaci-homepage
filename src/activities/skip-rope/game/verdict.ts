import { add, isPcScreen, style } from "@/lib/game-kit/dom";
import { INK, LIME, REDUCED_MOTION } from "@/lib/game-kit/theme";

// 판정 글자. 한 자리에 하나만 뜬다 — 새것이 뜨면 앞의 것은 바로 사라진다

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
    const isPc = isPcScreen(this.root),
      quiet = isPc ? "25px" : "18px",
      loud = isPc ? "36px" : "26px";
    style(this.box, {
      padding: "4px 12px",
      borderRadius: "999px",
      fontSize: isLoud ? loud : quiet,
      background: isLoud ? LIME : INK,
      color: isLoud ? INK : LIME,
    });
    const duration = isLoud ? 1000 : 620;
    this.rise(at, duration);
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
      highest = isPcScreen(root) ? 84 : 68,
      top = Math.max(highest, middle),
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
