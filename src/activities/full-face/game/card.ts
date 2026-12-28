import { add } from "@/lib/game-kit/dom";
import { INK, LIME, REDUCED_MOTION } from "@/lib/game-kit/theme";

import { ART } from "./assets";

// 완성 카드: 즉석 사진 한 장. 민낯에서 화장한 얼굴로 한 번 스윽 넘어가고(누르고 있으면 다시 민낯),
// 사진 아래 흰 여백에 점수가 찍힌다. 그 옆(눕힌 폰)이나 아래(세운 폰)에 한 줄 평과 단추

/** 카드에 올릴 것 */
export interface CardSpec {
  before: HTMLCanvasElement;
  after: HTMLCanvasElement;
  /** 이번 판의 점수(0~100) */
  score: number;
  /** 주문받은 가지마다의 점수(바른 순서대로) */
  steps: readonly { product: string; score: number; why: string }[];
  /** 이 판 전까지 이 기기에서 낸 가장 높은 점수(처음이면 없다) */
  best?: number;
  /** 막판을 제시간에 끝내 얹은 점수(없으면 0) */
  bonus: number;
  /** 한 줄 평 */
  line: string;
  /** 단추의 글자 */
  action: string;
  /** 눕힌 폰인가(사진과 글을 옆으로 놓는다) */
  isWide: boolean;
  onAction(): void;
  /** ms 뒤에 한 번 부른다(판이 치워지면 같이 취소된다) */
  later(ms: number, run: () => void): void;
}

/** 점수가 찍히고도 이만큼(ms)은 단추를 잠가 둔다: 셔터를 연타하던 손이 점수 카드를 그냥 넘기지 않게 */
const LOCK_AFTER_SCORE_MS = 1500;
/** 점수 도장이 찍히는 데 드는 시간(ms) */
const STAMP_MS = 380;
/** 민낯을 보여 주다 화장한 얼굴로 넘어가기까지, 그리고 넘어가는 데 드는 시간(ms) */
const BARE_MS = 520,
  WIPE_MS = 900;

/** 완성 카드를 parent 에 올린다 */
export function openCard(parent: HTMLElement, spec: CardSpec): HTMLDivElement {
  const { before, after, isWide } = spec;
  const card = add(parent, "div", {
    position: "absolute",
    inset: "0",
    zIndex: "2",
    display: "flex",
    flexDirection: isWide ? "row" : "column",
    alignItems: "center",
    justifyContent: "center",
    gap: isWide ? "28px" : "18px",
    padding: isWide
      ? "16px calc(72px + env(safe-area-inset-right)) 16px calc(72px + env(safe-area-inset-left))"
      : "calc(64px + env(safe-area-inset-top)) 24px calc(24px + env(safe-area-inset-bottom))",
    background: LIME,
    color: INK,
    pointerEvents: "auto",
  });
  // 즉석 사진: 흰 테두리, 아래가 넓다. 두 장을 겹쳐 두고 위의 것(화장한 얼굴)을 걷었다 덮었다 한다
  const print = add(card, "div", {
    position: "relative",
    flex: "none",
    width: isWide ? "min(30vw, 54vh, 300px)" : "min(68vw, 40vh, 320px)",
    padding: "10px 10px 46px",
    background: "#fff",
    boxShadow: "0 14px 36px rgba(11,92,53,.28)",
    transform: "rotate(-2deg)",
    touchAction: "none",
    cursor: "pointer",
  });
  Object.assign(before.style, { display: "block", width: "100%", height: "auto" });
  Object.assign(after.style, {
    position: "absolute",
    top: "10px",
    left: "10px",
    width: "calc(100% - 20px)",
    height: "auto",
  });
  print.append(before, after);
  const stamp = add(print, "p", {
    position: "absolute",
    left: "0",
    right: "0",
    bottom: "6px",
    margin: "0",
    fontSize: "26px",
    fontWeight: "800",
    lineHeight: "1.2",
    textAlign: "center",
    fontVariantNumeric: "tabular-nums",
    color: INK,
  });
  stamp.textContent = `${spec.score}점`;
  const side = add(card, "div", {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "18px",
    minWidth: "0",
  });
  const line = add(side, "p", {
    margin: "0",
    maxWidth: isWide ? "16em" : "20em",
    fontSize: isWide ? "17px" : "19px",
    fontWeight: "700",
    lineHeight: "1.45",
    textAlign: "center",
    wordBreak: "keep-all",
    textWrap: "balance",
  });
  line.textContent = spec.line;
  // 가지마다의 점수: 어디서 깎였는지 보인다. 가장 낮은 칸은 뒤집어 짚는다
  const lowest = Math.min(...spec.steps.map((step) => step.score));
  const marks = add(side, "div", {
    display: "flex",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: "4px",
    maxWidth: "320px",
  });
  for (const step of spec.steps) {
    const isLowest = step.score === lowest;
    const mark = add(marks, "span", {
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      width: "38px",
      padding: "4px 0 3px",
      borderRadius: "10px",
      background: isLowest ? INK : "rgba(255,255,255,.7)",
      color: isLowest ? LIME : INK,
      fontSize: "12px",
      fontWeight: "700",
      fontVariantNumeric: "tabular-nums",
      lineHeight: "1.2",
    });
    mark.innerHTML = `<img src="${ART}/item/${step.product}.webp" width="26" height="26" alt="" draggable="false">${step.score}`;
    mark.setAttribute("aria-label", `${step.product} ${step.score}점`);
  }
  // 가장 낮은 칸이 왜 낮은지 한마디(다 잘했으면 칭찬), 제시간에 끝낸 몫, 지난 최고와 견준 말
  const weak = spec.steps.find((step) => step.score === lowest),
    reason = weak ? weak.why : "",
    onTime = spec.bonus > 0 ? ` · +${spec.bonus} 제시간` : "",
    record = recordNote(spec.score, spec.best);
  const note = add(side, "p", {
    margin: "0",
    fontSize: "13px",
    fontWeight: "600",
    textAlign: "center",
    wordBreak: "keep-all",
  });
  note.textContent = `${reason}${onTime}${record}`;
  const next = add(side, "button", {
    minWidth: "180px",
    minHeight: "48px",
    padding: "14px 26px",
    border: "0",
    borderRadius: "999px",
    background: INK,
    color: LIME,
    fontSize: "17px",
    fontWeight: "700",
    cursor: "pointer",
  });
  next.type = "button";
  next.textContent = spec.action;
  next.disabled = true;
  next.style.opacity = "0.45";
  const shown = REDUCED_MOTION ? 0 : BARE_MS + WIPE_MS + STAMP_MS;
  spec.later(shown + LOCK_AFTER_SCORE_MS, () => {
    next.disabled = false;
    next.style.opacity = "1";
  });
  next.addEventListener("click", () => spec.onAction());

  const cover = (isCovered: boolean, ms: number) => {
    const clip = isCovered ? "inset(0 0 0 0)" : "inset(0 100% 0 0)";
    after.style.transition = REDUCED_MOTION ? "none" : `clip-path ${ms}ms ease-in-out`;
    after.style.clipPath = clip;
  };
  print.addEventListener("pointerdown", () => cover(false, 120));
  for (const type of ["pointerup", "pointercancel", "pointerleave"] as const) {
    print.addEventListener(type, () => cover(true, 120));
  }
  if (REDUCED_MOTION) return card;
  // 민낯부터 보여 주고 화장한 얼굴로 한 번 넘어간다
  after.style.clipPath = "inset(0 100% 0 0)";
  spec.later(BARE_MS, () => cover(true, WIPE_MS));
  const frames = [
    { transform: "translateY(40px) rotate(4deg) scale(.9)", opacity: 0 },
    { transform: "rotate(-2deg)", opacity: 1 },
  ];
  print.animate(frames, { duration: 460, easing: "cubic-bezier(.2,1.3,.4,1)" });
  const pop = [{ scale: "0" }, { scale: "1.25" }, { scale: "1" }];
  const delay = BARE_MS + WIPE_MS;
  stamp.animate(pop, { duration: STAMP_MS, delay, fill: "backwards", easing: "ease-out" });
  return card;
}

/* ─── 내부 ─────────────────────────── */

// 지난 최고와 견준 말: 넘었으면 몇 점 올렸는지, 못 넘었으면 몇 점 남았는지
function recordNote(score: number, best: number | undefined): string {
  if (best === undefined) return "";
  const gap = score - best;
  if (gap > 0) return ` · 지난 최고보다 +${gap}`;
  if (gap === 0) return " · 지난 최고와 같아요";
  return ` · 지난 최고 ${best}점까지 ${-gap}점`;
}
