import { add, isPcScreen } from "@/lib/game-kit/dom";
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
  /** 시간을 남겨 얹은 점수(없으면 0) */
  bonus: number;
  /** 한 줄 평 */
  line: string;
  /** 단추의 글자 */
  action: string;
  /** 누운 화면인가(사진과 글을 옆으로 놓는다) */
  isWide: boolean;
  onAction(): void;
  /** 다시 화장하기 단추를 보일까 */
  canRetry: boolean;
  /** 다시 화장하기를 눌렀다(새 손님) */
  onRetry(): void;
  /** ms 뒤에 한 번 부른다(판이 치워지면 같이 취소된다) */
  later(ms: number, run: () => void): void;
}

/** 카드가 뜨고 적어도 이만큼(ms)은 단추를 잠가 둔다: 셔터를 연타하던 손이 점수 카드를 그냥 넘기지 않게 */
const LOCK_MS = 2500;
/** 연출을 다 보여 주고 단추를 열기까지(ms) */
const AFTER_SHOW_MS = 250;
/** 사진 귀퉁이의 딱지 */
const BARE_TAG = "BEFORE",
  MADE_TAG = "AFTER";
/** 점수 도장이 찍히는 데 드는 시간(ms) */
const STAMP_MS = 380;
/** 민낯을 보여 주다 화장한 얼굴로 넘어가기까지, 그리고 넘어가는 데 드는 시간(ms) */
const BARE_MS = 520,
  WIPE_MS = 900;

/** PC 화면에서는 사진과 글을 크게 본다: 화면의 높이·너비가 이만큼(px)일 때를 1배로, 많아야 PC_MOST 배 */
const PC_TALL = 560,
  PC_WIDE = 900,
  PC_MOST = 1.6;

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
    gap: isWide ? "28px" : "14px",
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
    width: isWide ? "min(30vw, 54vh, 300px)" : "min(68vw, 27vh, 320px)",
    padding: "10px 10px 46px",
    background: "#fff",
    boxShadow: "0 14px 36px rgba(8,52,30,.28)",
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
  stamp.textContent = String(spec.score);
  const tag = add(print, "span", {
    position: "absolute",
    top: "18px",
    left: "18px",
    padding: "3px 10px",
    borderRadius: "999px",
    background: INK,
    color: LIME,
    fontSize: "13px",
    fontWeight: "800",
    pointerEvents: "none",
  });
  tag.textContent = REDUCED_MOTION ? MADE_TAG : BARE_TAG;
  const side = add(card, "div", {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: isWide ? "12px" : "clamp(8px, 1.8vh, 18px)",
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
  // 손님의 말이라 말풍선에 담는다(꼬리는 위의 사진을 가리킨다)
  Object.assign(line.style, {
    position: "relative",
    padding: "10px 18px",
    borderRadius: "20px",
    background: "#fff",
  });
  line.textContent = spec.line;
  add(line, "span", {
    position: "absolute",
    left: "50%",
    top: "-5px",
    width: "12px",
    height: "12px",
    marginLeft: "-6px",
    background: "#fff",
    transform: "rotate(45deg)",
  });
  if (isPcScreen(parent)) {
    const byHeight = parent.clientHeight / PC_TALL,
      byWidth = parent.clientWidth / PC_WIDE,
      zoom = Math.min(PC_MOST, byHeight, byWidth);
    for (const part of [print, side]) part.style.zoom = String(zoom);
  }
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
    mark.setAttribute("aria-label", `${step.product} ${step.score}`);
  }
  // 가장 낮은 칸이 왜 낮은지 한마디(다 잘했으면 칭찬), 제시간에 끝낸 몫, 지난 최고와 견준 말
  const weak = spec.steps.find((step) => step.score === lowest),
    reason = weak ? weak.why : "",
    onTime = spec.bonus > 0 ? ` · TIME BONUS +${spec.bonus}` : "",
    record = recordNote(spec.score, spec.best);
  // 지난 나와의 승부는 작은 글에 묻지 않고 따로 크게 보인다
  if (record) {
    const rival = add(side, "p", {
      margin: "0",
      padding: "4px 14px",
      borderRadius: "999px",
      background: INK,
      color: LIME,
      fontSize: "15px",
      fontWeight: "800",
      fontVariantNumeric: "tabular-nums",
    });
    rival.textContent = record;
  }
  const note = add(side, "p", {
    margin: "0",
    fontSize: "13px",
    fontWeight: "600",
    textAlign: "center",
    wordBreak: "keep-all",
  });
  note.textContent = `${reason}${onTime}`;
  // 엄지 자리에 단추 둘: 다시 하기와 선물(또는 계속 꾸미기)
  const buttons = add(side, "div", { display: "flex", justifyContent: "center", gap: "8px" });
  const pill = {
    minHeight: "48px",
    padding: "13px 18px",
    borderRadius: "999px",
    fontSize: "16px",
    fontWeight: "700",
    whiteSpace: "nowrap",
    cursor: "pointer",
  };
  const again = add(buttons, "button", {
      ...pill,
      border: `2px solid ${INK}`,
      background: "transparent",
      color: INK,
    }),
    next = add(buttons, "button", {
      ...pill,
      border: `2px solid ${INK}`,
      background: INK,
      color: LIME,
    });
  again.textContent = "RETRY";
  if (!spec.canRetry) again.style.display = "none";
  next.textContent = spec.action;
  // 누름이 켜진 단추 위에서 새로 시작돼야 먹는다 — 단추가 켜지기 전부터 누르고 있던 손은 그대로 넘어가지 않는다.
  // 글쇠로 누른 것(detail 0)은 그대로 받는다
  const armed = new Set<HTMLButtonElement>();
  const wire = (button: HTMLButtonElement, run: () => void) => {
    button.addEventListener("pointerdown", () => armed.add(button));
    button.addEventListener("click", (event) => {
      if (event.detail > 0 && !armed.has(button)) return;
      run();
    });
  };
  wire(again, () => spec.onRetry());
  wire(next, () => spec.onAction());
  const lock = (isLocked: boolean) => {
    for (const button of [again, next]) {
      button.type = "button";
      button.disabled = isLocked;
      button.style.opacity = isLocked ? "0.45" : "1";
    }
  };
  lock(true);

  const cover = (isCovered: boolean, ms: number) => {
    const clip = isCovered ? "inset(0 0 0 0)" : "inset(0 100% 0 0)";
    after.style.transition = REDUCED_MOTION ? "none" : `clip-path ${ms}ms ease-in-out`;
    after.style.clipPath = clip;
    tag.textContent = isCovered ? MADE_TAG : BARE_TAG;
  };
  const openedAt = performance.now(),
    moves: Animation[] = [];
  let isShown = false;
  // 연출이 끝났다(다 봤거나 톡 쳐서 넘겼다): 화장한 얼굴과 점수를 바로 보이고 단추를 연다
  const settle = () => {
    if (isShown) return;
    isShown = true;
    cover(true, 0);
    for (const move of moves) move.finish();
    const waited = performance.now() - openedAt,
      short = LOCK_MS - waited,
      left = Math.max(0, short);
    spec.later(left, () => lock(false));
  };
  // 다 본 뒤에는 사진을 누르고 있는 동안 민낯이 보인다
  print.addEventListener("pointerdown", () => {
    if (isShown) cover(false, 120);
  });
  for (const type of ["pointerup", "pointercancel", "pointerleave"] as const) {
    print.addEventListener(type, () => {
      if (isShown) cover(true, 120);
    });
  }
  card.addEventListener("pointerdown", settle);
  if (REDUCED_MOTION) {
    settle();
    return card;
  }
  // 민낯부터 보여 주고 화장한 얼굴로 한 번 넘어간다
  after.style.clipPath = "inset(0 100% 0 0)";
  spec.later(BARE_MS, () => {
    if (!isShown) cover(true, WIPE_MS);
  });
  const frames = [
    { transform: "translateY(40px) rotate(4deg) scale(.9)", opacity: 0 },
    { transform: "rotate(-2deg)", opacity: 1 },
  ];
  const drop = print.animate(frames, { duration: 460, easing: "cubic-bezier(.2,1.3,.4,1)" });
  const pop = [{ scale: "0" }, { scale: "1.25" }, { scale: "1" }];
  const delay = BARE_MS + WIPE_MS;
  const press = stamp.animate(pop, {
    duration: STAMP_MS,
    delay,
    fill: "backwards",
    easing: "ease-out",
  });
  moves.push(drop, press);
  const shown = delay + STAMP_MS + AFTER_SHOW_MS;
  spec.later(shown, settle);
  return card;
}

/* ─── 내부 ─────────────────────────── */

// 지난 최고와 견준 말: 넘었으면 몇 점 올렸는지, 못 넘었으면 몇 점 남았는지
function recordNote(score: number, best: number | undefined): string {
  if (best === undefined) return "";
  const gap = score - best;
  if (gap > 0) return `NEW RECORD! +${gap}`;
  if (gap === 0) return `BEST ${best}`;
  return `BEST ${best} (${gap})`;
}
