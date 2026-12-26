import { add } from "@/lib/game-kit/dom";
import { INK, LIME, REDUCED_MOTION } from "@/lib/game-kit/theme";

import { swing } from "./curve";

// 글 없이 알려 주는 그림 둘: 첫 알람 위에서 톡톡 두드리는 손가락, 처음 보는 고양이 위의 '누르지 마' 표시

/** 화면의 자리(px) */
interface Spot {
  x: number;
  y: number;
}

/** 두드리는 손가락: 둥근 손끝과 손등 */
const FINGER = `<svg viewBox="0 0 48 60" width="48" height="60" aria-hidden="true"><path d="M17 6a6 6 0 0112 0v19l11 3a7 7 0 015 8l-2 12a9 9 0 01-9 8H24a10 10 0 01-8-4L5 37a5 5 0 018-6l4 4z" fill="${LIME}" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/></svg>`;
/** 누르지 마: 짙은 동그라미에 라임 가위표 */
const CROSS = `<svg viewBox="0 0 36 36" width="36" height="36" aria-hidden="true"><circle cx="18" cy="18" r="17" fill="${INK}"/><path d="M11.5 11.5l13 13M24.5 11.5l-13 13" stroke="${LIME}" stroke-width="4.5" stroke-linecap="round"/></svg>`;

/** 글 없는 안내 */
export class Hints {
  private readonly finger: HTMLElement;
  private readonly ripple: HTMLElement;
  private readonly cross: HTMLElement;

  constructor(root: HTMLElement) {
    this.ripple = add(root, "div", {
      position: "absolute",
      left: "0",
      top: "0",
      width: "64px",
      height: "64px",
      margin: "-32px 0 0 -32px",
      borderRadius: "50%",
      border: `4px solid ${LIME}`,
      boxSizing: "border-box",
      display: "none",
    });
    this.finger = add(root, "div", {
      position: "absolute",
      left: "0",
      top: "0",
      margin: "0 0 0 -23px",
      display: "none",
      filter: "drop-shadow(0 3px 0 rgba(11,92,53,.35))",
    });
    this.finger.innerHTML = FINGER;
    this.cross = add(root, "div", {
      position: "absolute",
      left: "0",
      top: "0",
      margin: "-18px 0 0 -18px",
      display: "none",
    });
    this.cross.innerHTML = CROSS;
    for (const each of [this.ripple, this.finger, this.cross])
      each.setAttribute("aria-hidden", "true");
  }

  /** 손가락이 그 자리(px)를 톡톡 두드린다. null 이면 거둔다 */
  tapAt(at: Spot | null, time: number) {
    const shown = at ? "block" : "none";
    this.finger.style.display = shown;
    this.ripple.style.display = shown;
    if (!at) return;
    // 한 박자: 내려와 닿고(앞 1/3), 물결이 퍼지는 동안 손이 뜬다
    const beat = REDUCED_MOTION ? 0.2 : (time * 1.25) % 1,
      down = beat < 0.3 ? beat / 0.3 : 1 - (beat - 0.3) / 0.7,
      lift = (1 - down) * 26,
      spread = beat < 0.3 ? 0 : (beat - 0.3) / 0.7;
    const y = at.y + 14 + lift;
    this.finger.style.transform = `translate(${at.x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(-14deg)`;
    const size = 0.5 + spread * 0.9,
      fade = beat < 0.3 ? 0 : 1 - spread;
    this.ripple.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px) scale(${size.toFixed(2)})`;
    this.ripple.style.opacity = fade.toFixed(2);
  }

  /** 가위표를 그 자리(px)에 띄운다. null 이면 거둔다 */
  crossAt(at: Spot | null, time: number) {
    this.cross.style.display = at ? "block" : "none";
    if (!at) return;
    const bob = REDUCED_MOTION ? 0 : swing(time, 7, 3);
    const y = at.y + bob;
    this.cross.style.transform = `translate(${at.x.toFixed(1)}px, ${y.toFixed(1)}px)`;
  }
}
