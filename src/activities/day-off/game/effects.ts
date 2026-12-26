import type { Burst } from "./bits";
import * as C from "./palette";

// 흩뿌리는 것들의 모양

/** 도장을 낚았다: 잉크 빛 종잇조각이 톡 */
export const POP: Burst = { kind: "flake", count: 6, colors: [C.WHITE, C.INK_BLUE, "#8fb4ff"], size: 0.16, spread: 3.2, rise: 1.4, seconds: 0.45, weight: 0.5 }; // prettier-ignore
/** 금빛 도장: 반짝이가 크게 */
export const GLITTER: Burst = { kind: "flake", count: 22, colors: [C.GOLD, "#fff3b0", C.WHITE, C.GOLD_DEEP], size: 0.22, spread: 6, rise: 2.4, seconds: 0.8, weight: 0.6 }; // prettier-ignore
/** 부딪혔다: 서류가 흩날린다 */
export const PAPERS: Burst = { kind: "flake", count: 16, colors: [C.WHITE, C.PAPER, "#dfe6ff"], size: 0.34, spread: 5.5, rise: 2.6, seconds: 1.1, weight: 0.45 }; // prettier-ignore
/** 흘린 도장(수는 흘린 만큼) */
export const DROPPED: Burst = { kind: "flake", count: 3, colors: [C.INK_BLUE, C.WHITE], size: 0.4, spread: 3, rise: 3.4, seconds: 1.2, weight: 1 }; // prettier-ignore
/** 튕겨 냈다 */
export const BOUNCE: Burst = { kind: "flake", count: 9, colors: ["#d2f074", C.WHITE], size: 0.2, spread: 5, rise: 1, seconds: 0.5, weight: 0.3 }; // prettier-ignore
/** 꼬리에 남는 김 */
export const VAPOR: Burst = { kind: "puff", count: 1, colors: [C.WHITE], size: 0.13, spread: 0.25, rise: 0, seconds: 0.7, weight: 0 }; // prettier-ignore
/** 바람이 가득할 때 꼬리의 반짝이 */
export const SPARK: Burst = { kind: "flake", count: 1, colors: [C.GOLD, C.WHITE, "#ffd9ef"], size: 0.13, spread: 0.8, rise: 0.3, seconds: 0.55, weight: 0.1 }; // prettier-ignore
/** 누르는 순간 꼬리에서 톡 */
export const FLICK: Burst = { kind: "puff", count: 3, colors: [C.WHITE], size: 0.16, spread: 1.2, rise: -0.6, seconds: 0.4, weight: 0 }; // prettier-ignore
/** 바닥·천장을 스친다: 빌딩 숲에서는 먼지, 구름에서는 김, 바다에서는 물보라 */
export const SCRAPE: Burst = { kind: "puff", count: 4, colors: [C.WHITE, "#eef4ff"], size: 0.22, spread: 2, rise: 1.6, seconds: 0.55, weight: 0.5 }; // prettier-ignore
/** 바람이 가득 찼다 */
export const GUST: Burst = { kind: "puff", count: 12, colors: [C.WHITE], size: 0.2, spread: 4.5, rise: 0, seconds: 0.6, weight: 0 }; // prettier-ignore
/** 다 모았다: 비행기표 꽃가루 */
export const CONFETTI: Burst = { kind: "flake", count: 80, colors: [C.GOLD, C.WHITE, "#ff8fa3", "#7fd8ff", "#d2f074", C.INK_BLUE], size: 0.26, spread: 9, rise: 5, seconds: 2.2, weight: 0.5 }; // prettier-ignore
/** 모래에 내려앉았다 */
export const SANDY: Burst = { kind: "puff", count: 10, colors: [C.SAND, "#fff1cf"], size: 0.24, spread: 2.6, rise: 1.8, seconds: 0.7, weight: 0.6 }; // prettier-ignore
/** 바다에 퐁당 */
export const SPLASH: Burst = { kind: "puff", count: 12, colors: [C.WHITE, "#bfeaff"], size: 0.18, spread: 2.4, rise: 4, seconds: 0.7, weight: 1 }; // prettier-ignore
