import type { Css } from "@/lib/game-kit/dom";
import { add, style } from "@/lib/game-kit/dom";
import { INK, LIME, REDUCED_MOTION } from "@/lib/game-kit/theme";
import { say } from "@/lib/game-words";

import { rgbToHex } from "./color";
import type { Makeup, Tool } from "./Makeup";
import { SIZES } from "./Makeup";
import type { Pigment, ProductId } from "./products";
import { GOAL } from "./products";
import type { Preset } from "./view";

/** 주문받은 색을 읽어 주는 말 */
const WANTED = say({ ko: "주문받은 색", en: "requested color", ja: "注文の色" });

// 화면에 나가는 말
const MIX_COLORS_TEXT = say({ ko: "색 섞기", en: "Mix colors", ja: "色を混ぜる" }),
  BLEND_TEXT = say({ ko: "펴기", en: "Blend", ja: "ぼかす" }),
  ERASE_TEXT = say({ ko: "지우기", en: "Erase", ja: "消す" }),
  LENSES_TEXT = say({ ko: "렌즈", en: "Lenses", ja: "カラコン" }),
  HAIRSTYLE_TEXT = say({ ko: "머리 모양", en: "Hairstyle", ja: "髪型" });

// 화장대: 글자 대신 화장품 그림으로 고른다.
// 맨 아래 선반에 제품이 늘어서 있고, 집으면 그 위 칸에 그 제품의 색(팔레트)이 펼쳐진다.
// 얼굴 양옆의 작은 단추는 도구(되돌리기·펴기·지우기·붓 크기)와 보는 자리(얼굴·눈·입술·민낯)다

/** 선반에서 고를 수 있는 것: 제품, 렌즈, 머리 */
export type ShelfId = ProductId | "lens" | "hair";

/** 화장대가 알리는 것 */
export interface VanityEvents {
  /** 제품을 집었다 */
  onPick(): void;
  /** 색·도구·크기를 바꿨다 */
  onChange(): void;
  onUndo(): void;
  onPreset(preset: Preset | "eyeNext"): void;
  onPeek(isOn: boolean): void;
  onHair(id: string | null): void;
  onLens(hex: string | null): void;
  onShutter(): void;
  /** 얼굴에 긋는 중인가 — 그동안은 제품·도구를 바꾸지 않는다 */
  isBusy(): boolean;
}

/** 머리 모양: 헤어밴드(그대로) · 긴 생머리 · 앞머리 단발 · 웨이브 · 포니테일 */
export const HAIRS: readonly { id: string | null; name: string }[] = [
  { id: null, name: say({ ko: "헤어밴드", en: "Headband", ja: "ヘアバンド" }) },
  { id: "long", name: say({ ko: "긴 생머리", en: "Long and straight", ja: "ストレートロング" }) },
  { id: "bob", name: say({ ko: "앞머리 단발", en: "Bob with bangs", ja: "前髪ありボブ" }) },
  { id: "wave", name: say({ ko: "웨이브", en: "Waves", ja: "ウェーブ" }) },
  { id: "pony", name: say({ ko: "포니테일", en: "Ponytail", ja: "ポニーテール" }) },
];
/** 렌즈 */
export const LENSES: readonly { hex: string | null; name: string }[] = [
  { hex: null, name: say({ ko: "렌즈 없음", en: "No lenses", ja: "カラコンなし" }) },
  {
    hex: "#8A5A33",
    name: say({ ko: "브라운 렌즈", en: "Brown lenses", ja: "ブラウンのカラコン" }),
  },
  {
    hex: "#2A1C18",
    name: say({ ko: "초코 렌즈", en: "Chocolate lenses", ja: "チョコのカラコン" }),
  },
  { hex: "#6F7479", name: say({ ko: "그레이 렌즈", en: "Gray lenses", ja: "グレーのカラコン" }) },
  {
    hex: "#6B6A3C",
    name: say({ ko: "올리브 렌즈", en: "Olive lenses", ja: "オリーブのカラコン" }),
  },
];

/** 그림이 있는 곳 */
const ART = "/events/full-face";
/** 색 칸과 선반 한 칸의 크기(px) */
const PAN = 44,
  SLOT = 62;
/** PC 화면에서 펼친 화장대: 가장 큰 화장품 그림의 크기, 그림 둘레의 틈, 색 두 줄이 들어가는 칸의 높이(px) */
const SLOT_MOST = 104,
  SLOT_GAP = 14,
  PANS_TALL = 138;
/** 펼친 선반의 안쪽 여백과, 셔터 칸의 너비(px) */
const SHELF_PAD = 10,
  SIDE = 84;
/** 화장대의 판 색(상아)과 그늘 */
const BOARD = "#FFF8EE",
  SHELF = "#F3E6D4";
const ICONS = {
  undo: '<path d="M9 7L4 12l5 5M4 12h10a6 6 0 010 12h-2" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" transform="translate(1 -4)"/>',
  face: '<circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="2.2"/><circle cx="9" cy="10.5" r="1.2" fill="currentColor"/><circle cx="15" cy="10.5" r="1.2" fill="currentColor"/><path d="M9 14.5c1.8 1.6 4.2 1.6 6 0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  eye: '<path d="M2.5 12s3.5-6 9.5-6 9.500 6 9.500 6-3.500 6-9.500 6-9.500-6-9.500-6z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><circle cx="12" cy="12" r="2.8" fill="currentColor"/>',
  lips: '<path d="M2.5 12c3-3.500 5.500-4.500 7-4.500 1 0 1.700.5 2.500 1 .8-.5 1.500-1 2.500-1 1.500 0 4 1 7 4.500-3 4-6 5.500-9.500 5.500S5.500 16 2.500 12z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><path d="M3.500 12h17" stroke="currentColor" stroke-width="1.800" stroke-linecap="round"/>',
  bare: '<circle cx="12" cy="12" r="8.500" fill="none" stroke="currentColor" stroke-width="2.200"/><path d="M12 3.500a8.500 8.500 0 000 17z" fill="currentColor"/>',
  camera:
    '<path d="M4 8.500h3l1.500-2.500h7L17 8.500h3a1.500 1.500 0 011.500 1.500v8a1.500 1.500 0 01-1.500 1.500H4A1.500 1.500 0 012.500 18v-8A1.500 1.500 0 014 8.500z" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linejoin="round"/><circle cx="12" cy="13.500" r="3.400" fill="none" stroke="currentColor" stroke-width="2.200"/>',
  check:
    '<path d="M5 12.500l4.500 4.500L19 7.500" fill="none" stroke="currentColor" stroke-width="3.400" stroke-linecap="round" stroke-linejoin="round"/>',
  none: '<circle cx="12" cy="12" r="8.500" fill="none" stroke="currentColor" stroke-width="2.200"/><path d="M6 18L18 6" stroke="currentColor" stroke-width="2.200" stroke-linecap="round"/>',
} as const;
const ROUND_BUTTON: Css = {
  width: "44px",
  height: "44px",
  padding: "0",
  display: "grid",
  placeItems: "center",
  border: "0",
  borderRadius: "50%",
  background: "rgba(255,255,255,.92)",
  color: INK,
  boxShadow: "0 2px 8px rgba(0,0,0,.16)",
  pointerEvents: "auto",
  touchAction: "manipulation",
  cursor: "pointer",
};

/** 화장대 */
export class Vanity {
  /** 선반에서 지금 집은 것 */
  picked: ShelfId;

  private readonly root: HTMLDivElement;
  private readonly pans: HTMLDivElement;
  private readonly shelf: HTMLDivElement;
  private readonly row: HTMLDivElement;
  private readonly slots = new Map<ShelfId, HTMLButtonElement>();
  private readonly badges = new Map<ShelfId, HTMLSpanElement>();
  private readonly rails: HTMLDivElement[] = [];
  private readonly toolButtons = new Map<Tool, HTMLButtonElement>();
  private readonly presetButtons = new Map<string, HTMLButtonElement>();
  private readonly undoButton: HTMLButtonElement;
  private readonly sizeDot: HTMLSpanElement;
  private readonly shutter: HTMLButtonElement;
  private readonly tally: HTMLSpanElement;
  private isMixing = false;
  private hair: string | null = null;
  private lens: string | null = null;
  private done = 0;
  private applied: readonly ProductId[] = [];
  private wanted: Readonly<Partial<Record<ProductId, string>>> = {};
  private wideLeft: number | null = null;
  /** 화장품을 밀지 않고 모두 펼쳐 놓았나(PC) */
  private isSpread = false;
  /** 그리는 배율 — PC 화면에서는 멀리서 보므로 크게 그린다 */
  private scale = 1;

  constructor(
    private readonly parent: HTMLElement,
    private readonly makeup: Makeup,
    private readonly on: VanityEvents,
  ) {
    this.picked = makeup.product.id;
    this.root = add(parent, "div", {
      position: "absolute",
      left: "0",
      right: "0",
      bottom: "0",
      zIndex: "1",
      paddingBottom: "env(safe-area-inset-bottom)",
      background: BOARD,
      borderRadius: "22px 22px 0 0",
      boxShadow: "0 -6px 24px rgba(0,0,0,.16)",
      pointerEvents: "auto",
      userSelect: "none",
    });
    this.pans = add(this.root, "div", {
      display: "flex",
      alignItems: "center",
      gap: "10px",
      height: "66px",
      padding: "0 14px",
      overflowX: "auto",
      scrollbarWidth: "none",
    });
    this.shelf = add(this.root, "div", {
      display: "flex",
      alignItems: "stretch",
      background: SHELF,
      borderTop: "1px solid rgba(8,52,30,.12)",
    });
    this.row = add(this.shelf, "div", {
      flex: "1",
      display: "flex",
      alignItems: "flex-end",
      gap: "2px",
      height: "92px",
      padding: "0 8px 8px",
      overflowX: "auto",
      scrollbarWidth: "none",
    });
    const { row } = this;
    for (const product of makeup.products) this.addSlot(row, product.id, product.name);
    this.addSlot(row, "lens", LENSES_TEXT);
    this.addSlot(row, "hair", HAIRSTYLE_TEXT);

    const side = add(this.shelf, "div", {
      display: "grid",
      placeItems: "center",
      width: `${SIDE}px`,
      borderLeft: "1px solid rgba(8,52,30,.12)",
    });
    this.shutter = add(side, "button", {
      position: "relative",
      width: "62px",
      height: "62px",
      padding: "0",
      display: "grid",
      placeItems: "center",
      border: `3px solid ${INK}`,
      borderRadius: "50%",
      background: "transparent",
      color: INK,
      cursor: "pointer",
      touchAction: "manipulation",
      transition: "background .25s, color .25s, transform .25s",
    });
    this.shutter.type = "button";
    this.shutter.setAttribute(
      "aria-label",
      say({ ko: "사진 찍기", en: "Take a photo", ja: "写真を撮る" }),
    );
    this.shutter.innerHTML = icon("camera", 30);
    this.shutter.addEventListener("click", () => on.onShutter());
    this.tally = add(this.shutter, "span", {
      position: "absolute",
      top: "-8px",
      right: "-10px",
      minWidth: "34px",
      padding: "3px 6px",
      borderRadius: "999px",
      background: INK,
      color: LIME,
      fontSize: "12px",
      fontWeight: "700",
      fontVariantNumeric: "tabular-nums",
      lineHeight: "1.2",
      textAlign: "center",
    });

    const left = this.addRail({ left: "10px" }),
      right = this.addRail({ right: "10px" });
    const undoIcon = icon("undo", 24),
      smudgeArt = picture("smudge", 34),
      eraseArt = picture("erase", 34),
      faceIcon = icon("face", 26),
      eyeIcon = icon("eye", 26),
      lipsIcon = icon("lips", 26),
      bareIcon = icon("bare", 26);
    this.undoButton = this.addRound(
      left,
      say({ ko: "되돌리기", en: "Undo", ja: "元に戻す" }),
      undoIcon,
    );
    this.undoButton.addEventListener("click", () => on.onUndo());
    this.addTool(left, "smudge", BLEND_TEXT, smudgeArt);
    this.addTool(left, "erase", ERASE_TEXT, eraseArt);
    const size = this.addRound(
      left,
      say({ ko: "붓 크기", en: "Brush size", ja: "ブラシの大きさ" }),
      "",
    );
    this.sizeDot = add(size, "span", {
      borderRadius: "50%",
      background: INK,
      transition: "all .15s",
    });
    size.addEventListener("click", () => {
      makeup.sizeIndex = (makeup.sizeIndex + 1) % SIZES.length;
      this.show();
      on.onChange();
    });
    this.addPreset(
      right,
      "full",
      say({ ko: "얼굴 전체", en: "Whole face", ja: "顔全体" }),
      faceIcon,
    );
    this.addPreset(
      right,
      "eyeNext",
      say({ ko: "눈 확대", en: "Zoom to eyes", ja: "目元をアップ" }),
      eyeIcon,
    );
    this.addPreset(
      right,
      "lips",
      say({ ko: "입술 확대", en: "Zoom to lips", ja: "口元をアップ" }),
      lipsIcon,
    );
    const peek = this.addRound(
      right,
      say({
        ko: "누르는 동안 민낯 보기",
        en: "Hold to see bare face",
        ja: "押している間すっぴん",
      }),
      bareIcon,
    );
    const peekOn = (event: Event) => {
      event.preventDefault();
      on.onPeek(true);
    };
    peek.addEventListener("pointerdown", peekOn);
    for (const type of ["pointerup", "pointercancel", "pointerleave"] as const) {
      peek.addEventListener(type, () => on.onPeek(false));
    }
    this.fillPans();
    this.show();
  }

  /** 화장대의 높이(px) */
  get height(): number {
    return this.root.offsetHeight;
  }

  /** 주문받은 것 가운데 다 바른 수를 알린다(셔터의 숫자) */
  setTally(done: number) {
    this.done = done;
  }

  /** 주문받은 색(제품마다)을 알린다. 그 색 칸에 표시가 붙는다 */
  setWanted(wanted: Readonly<Partial<Record<ProductId, string>>>) {
    this.wanted = wanted;
    this.fillPans();
  }

  /** 선반 맨 앞에 이 제품들을 이 순서로 놓는다(주문받은 것이 먼저 보이게) */
  setFirst(ids: readonly ProductId[]) {
    const slots = ids.map((id) => this.slots.get(id)).filter((slot) => slot !== undefined);
    this.row.prepend(...slots);
    // 지난 판에서 밀어 둔 줄을 맨 앞으로 돌린다(고른 것이 화면 밖에 있지 않게)
    this.row.scrollTo({ left: 0 });
  }

  /** 밖에서 제품을 집는다(주문표의 칸을 눌렀다) */
  choose(id: ProductId) {
    this.pick(id);
  }

  /** 누운 화면이면 화장대를 얼굴 칸 오른쪽(left px 부터)에 scale 배로 세운다. 세운 폰이면 null.
   * top(px)을 주면 거기서 바닥까지 화장대를 펼쳐 화장품과 색을 밀지 않고 모두 보인다(PC). null 이면 한 줄로 민다 */
  setWide(left: number | null, scale: number, top: number | null) {
    this.scale = left === null ? 1 : scale;
    const edge = (left ?? 0) / this.scale;
    for (const part of [this.root, ...this.rails]) part.style.zoom = String(this.scale);
    this.root.style.left = `${edge}px`;
    this.root.style.borderRadius = left === null ? "22px 22px 0 0" : "22px 0 0 0";
    this.wideLeft = left;
    this.spread(top);
  }

  /** 보이는 것을 지금 상태에 맞춘다. applied 는 넉넉히 바른 제품들 */
  show(applied: readonly ProductId[] = this.applied) {
    this.applied = applied;
    const { makeup } = this;
    for (const [id, slot] of this.slots) {
      const isPicked = id === this.picked;
      slot.style.transform = isPicked ? "translateY(-10px) scale(1.16)" : "none";
      slot.style.filter = isPicked ? "drop-shadow(0 8px 8px rgba(0,0,0,.24))" : "none";
      flag(slot, "aria-pressed", isPicked);
    }
    for (const [id, badge] of this.badges) {
      const isDone =
        id === "hair"
          ? this.hair !== null
          : id === "lens"
            ? this.lens !== null
            : applied.includes(id);
      badge.style.transform = isDone ? "scale(1)" : "scale(0)";
    }
    for (const [tool, button] of this.toolButtons) {
      const isOn = makeup.tool === tool;
      button.style.background = isOn ? LIME : "rgba(255,255,255,.92)";
      button.style.outline = isOn ? `3px solid ${INK}` : "none";
      flag(button, "aria-pressed", isOn);
    }
    const dot = 8 + makeup.sizeIndex * 7;
    this.sizeDot.style.width = `${dot}px`;
    this.sizeDot.style.height = `${dot}px`;
    this.undoButton.style.opacity = makeup.canUndo ? "1" : "0.4";
    const done = Math.min(GOAL, this.done),
      isReady = done >= GOAL;
    this.tally.textContent = `${done}/${GOAL}`;
    this.shutter.style.background = isReady ? INK : "transparent";
    this.shutter.style.color = isReady ? LIME : INK;
    this.shutter.style.opacity = isReady ? "1" : "0.45";
    flag(this.shutter, "aria-disabled", !isReady);
  }

  /** 지금 보는 자리의 단추를 켠다 */
  showPreset(preset: Preset | "free") {
    const key = preset.startsWith("eye") ? "eyeNext" : preset;
    for (const [id, button] of this.presetButtons) {
      const isOn = id === key;
      button.style.background = isOn ? LIME : "rgba(255,255,255,.92)";
    }
  }

  /** 도구를 대신 집어 준다(막힌 손을 꺼낼 때 면봉을, 다 지웠으면 다시 붓을) */
  useTool(tool: Tool) {
    this.makeup.tool = tool;
    this.show();
    this.on.onChange();
  }

  /** 그 도구 단추를 깜빡여 눈이 가게 한다 */
  nudge(tool: Tool) {
    const button = this.toolButtons.get(tool);
    if (!button) return;
    button.style.outline = `3px solid ${INK}`;
    if (REDUCED_MOTION) return;
    const frames = [
      { transform: "scale(1)", background: "rgba(255,255,255,.92)" },
      { transform: "scale(1.3)", background: LIME },
      { transform: "scale(1)", background: "rgba(255,255,255,.92)" },
    ];
    button.animate(frames, { duration: 520, iterations: 5, easing: "ease-in-out" });
  }

  /** 셔터가 준비됐다고 한 번 통통 튄다 */
  celebrate() {
    if (REDUCED_MOTION) return;
    const frames = [
      { transform: "scale(1)" },
      { transform: "scale(1.22)" },
      { transform: "scale(1)" },
    ];
    this.shutter.animate(frames, { duration: 520, iterations: 3, easing: "ease-in-out" });
  }

  /** 끝 화면 동안 감추고, 돌아오면 다시 보인다 */
  setShown(isShown: boolean) {
    this.root.style.visibility = isShown ? "visible" : "hidden";
    for (const rail of this.rails) rail.style.display = isShown ? "flex" : "none";
  }

  /** 처음으로: 머리·렌즈를 벗고 첫 제품을 집는다 */
  reset() {
    this.hair = null;
    this.lens = null;
    this.isMixing = false;
    this.picked = this.makeup.product.id;
    this.done = 0;
    this.applied = [];
    this.wanted = {};
    this.fillPans();
    this.show();
  }

  /** 치운다 */
  dispose() {
    this.root.remove();
    for (const rail of this.rails) rail.remove();
  }

  /* ─── 내부 ─────────────────────────── */

  // 화장대를 top(px)에서 바닥까지 펼친다. null 이면 한 줄짜리로 되돌린다
  private spread(top: number | null) {
    const { root, pans, shelf, row } = this,
      isSpread = top !== null;
    this.isSpread = isSpread;
    style(root, {
      top: isSpread ? `${top / this.scale}px` : "auto",
      display: isSpread ? "flex" : "block",
      flexDirection: "column",
    });
    style(pans, {
      flexWrap: isSpread ? "wrap" : "nowrap",
      alignContent: isSpread ? "center" : "normal",
      gap: isSpread ? "14px 8px" : "10px",
      height: `${isSpread ? PANS_TALL : 66}px`,
      padding: isSpread ? "0 12px" : "0 14px",
      flex: isSpread ? "none" : "",
    });
    shelf.style.flex = isSpread ? "1" : "";
    shelf.style.minHeight = isSpread ? "0" : "";
    style(row, {
      display: isSpread ? "grid" : "flex",
      placeItems: isSpread ? "center" : "",
      alignItems: isSpread ? "center" : "flex-end",
      height: isSpread ? "auto" : "92px",
      padding: isSpread ? `${SHELF_PAD}px` : "0 8px 8px",
      overflowX: isSpread ? "visible" : "auto",
    });
    let size = SLOT;
    if (isSpread) {
      // 그림이 칸을 밀어 늘리지 않게, 비운 채로 남은 자리를 잰다
      for (const slot of this.slots.values()) style(slot, { width: "0", height: "0" });
      const wide = row.clientWidth - SHELF_PAD * 2,
        tall = row.clientHeight - SHELF_PAD * 2,
        best = bestGrid(this.slots.size, wide, tall),
        fitting = best.cell - SLOT_GAP;
      size = Math.min(SLOT_MOST, fitting);
      row.style.gridTemplateColumns = `repeat(${best.columns}, 1fr)`;
    }
    for (const slot of this.slots.values()) {
      slot.style.width = `${size}px`;
      slot.style.height = `${size}px`;
      const art = slot.querySelector("img");
      if (art) style(art, { width: "100%", height: "100%" });
    }
  }

  private addSlot(row: HTMLElement, id: ShelfId, name: string) {
    const slot = add(row, "button", {
      position: "relative",
      flex: "none",
      width: `${SLOT}px`,
      height: `${SLOT}px`,
      padding: "0",
      border: "0",
      background: "transparent",
      transformOrigin: "50% 100%",
      transition: REDUCED_MOTION ? "none" : "transform .18s cubic-bezier(.3,1.5,.5,1)",
      cursor: "pointer",
      touchAction: "manipulation",
    });
    slot.type = "button";
    slot.setAttribute("aria-label", name);
    slot.innerHTML = picture(id, SLOT);
    const badge = add(slot, "span", {
      position: "absolute",
      top: "0",
      right: "2px",
      width: "20px",
      height: "20px",
      display: "grid",
      placeItems: "center",
      borderRadius: "50%",
      background: INK,
      color: LIME,
      transform: "scale(0)",
      transition: REDUCED_MOTION ? "none" : "transform .25s cubic-bezier(.3,1.8,.5,1)",
    });
    badge.innerHTML = icon("check", 13);
    slot.addEventListener("click", () => this.pick(id));
    this.slots.set(id, slot);
    this.badges.set(id, badge);
  }

  private pick(id: ShelfId) {
    if (this.on.isBusy()) return;
    this.picked = id;
    this.isMixing = false;
    if (id !== "hair" && id !== "lens") {
      this.makeup.pick(id);
      this.on.onPick();
    }
    this.fillPans();
    if (!this.isSpread) {
      const behavior = REDUCED_MOTION ? "auto" : "smooth";
      this.slots.get(id)?.scrollIntoView({ behavior, inline: "center", block: "nearest" });
    }
    this.on.onChange();
  }

  private addRail(side: Css): HTMLDivElement {
    const rail = add(this.parent, "div", {
      ...side,
      position: "absolute",
      zIndex: "1",
      display: "flex",
      flexDirection: "column",
      gap: "8px",
      pointerEvents: "none",
    });
    this.rails.push(rail);
    return rail;
  }

  /** 옆 단추들을 화장대 바로 위에 붙인다 */
  placeRails() {
    const wide = this.wideLeft,
      isWide = wide !== null,
      tall = this.root.getBoundingClientRect().height / this.scale,
      bottom = `${tall + 12}px`,
      [first, second] = this.rails;
    // 눕힌 폰: 단추 줄이 얼굴(볼)을 가리지 않게 화장대 칸 위에 가로로 눕힌다
    for (const rail of this.rails) {
      rail.style.bottom = bottom;
      rail.style.flexDirection = isWide ? "row" : "column";
    }
    first.style.left = isWide ? `${wide / this.scale + 12}px` : "10px";
    second.style.right = "10px";
    // 세운 폰: 네 개를 한 줄로 세우면 맨 위 단추가 쉐딩 자리를 가린다 — 하나씩은 맨 아래 단추 옆으로 눕힌다
    const face = this.presetButtons.get("full"),
      aside = { position: isWide ? "static" : "absolute", bottom: "0" };
    Object.assign(this.undoButton.style, aside, { left: "52px" });
    if (face) Object.assign(face.style, aside, { right: "52px" });
  }

  private addRound(rail: HTMLElement, label: string, html: string): HTMLButtonElement {
    const button = add(rail, "button", ROUND_BUTTON);
    button.type = "button";
    button.setAttribute("aria-label", label);
    button.innerHTML = html;
    return button;
  }

  private addTool(rail: HTMLElement, tool: Tool, label: string, html: string) {
    const button = this.addRound(rail, label, html);
    button.addEventListener("click", () => {
      if (this.on.isBusy()) return;
      // 한 번 더 누르면 다시 바르기로
      this.makeup.tool = this.makeup.tool === tool ? "apply" : tool;
      this.show();
      this.on.onChange();
    });
    this.toolButtons.set(tool, button);
  }

  private addPreset(rail: HTMLElement, preset: Preset | "eyeNext", label: string, html: string) {
    const button = this.addRound(rail, label, html);
    button.addEventListener("click", () => this.on.onPreset(preset));
    this.presetButtons.set(preset, button);
  }

  // 색 칸을 지금 집은 것에 맞게 다시 깐다
  private fillPans() {
    this.pans.replaceChildren();
    if (this.picked === "hair") return this.fillHair();
    if (this.picked === "lens") return this.fillLens();
    const { product } = this.makeup;
    if (product.pigments.length === 0) {
      // 색이 없는 제품(마스카라·글리터·글로스): 그 제품 그림만 크게
      const only = add(this.pans, "span", { display: "grid", placeItems: "center", width: "100%" });
      only.innerHTML = picture(product.id, 54);
      return;
    }
    this.addDish();
    // 주문받은 색을 맨 앞에 둔다(열몇 개 사이에서 찾느라 헤매지 않게)
    const wanted = this.wanted[product.id]?.toLowerCase(),
      isWanted = (pigment: Pigment) => pigment.hex.toLowerCase() === wanted,
      first = product.pigments.filter(isWanted),
      rest = product.pigments.filter((pigment) => !isWanted(pigment));
    for (const pigment of first) this.addPan(pigment, true);
    for (const pigment of rest) this.addPan(pigment, false);
  }

  // 접시: 지금 붓에 묻은 색. 누르면 섞기(다음에 고르는 색이 접시에 더해진다)
  private addDish() {
    const paint = this.makeup.paint,
      color = paint ? rgbToHex(paint) : "transparent";
    const dish = add(this.pans, "button", {
      position: "relative",
      flex: "none",
      width: "52px",
      height: "52px",
      padding: "0",
      borderRadius: "50%",
      border: `3px ${this.isMixing ? "dashed" : "solid"} ${INK}`,
      background: color,
      boxShadow: "inset 0 -6px 10px rgba(0,0,0,.14), inset 0 5px 8px rgba(255,255,255,.4)",
      cursor: "pointer",
      touchAction: "manipulation",
    });
    dish.type = "button";
    dish.setAttribute("aria-label", MIX_COLORS_TEXT);
    flag(dish, "aria-pressed", this.isMixing);
    const plus = add(dish, "span", {
      position: "absolute",
      right: "-6px",
      bottom: "-4px",
      width: "20px",
      height: "20px",
      display: "grid",
      placeItems: "center",
      borderRadius: "50%",
      background: this.isMixing ? INK : BOARD,
      color: this.isMixing ? LIME : INK,
      border: `2px solid ${INK}`,
      fontSize: "15px",
      fontWeight: "800",
      lineHeight: "1",
    });
    plus.textContent = "+";
    dish.addEventListener("click", () => {
      this.isMixing = !this.isMixing;
      this.fillPans();
    });
  }

  private addPan(pigment: Pigment, isWanted: boolean) {
    const drops = this.makeup.dish.get(this.makeup.product.id) ?? [],
      isIn = drops.some((drop) => drop.hex === pigment.hex);
    const pan = add(this.pans, "button", {
      position: "relative",
      flex: "none",
      width: `${PAN}px`,
      height: `${PAN}px`,
      padding: "0",
      borderRadius: "50%",
      border: "0",
      background: pigment.hex,
      boxShadow:
        "inset 0 -5px 8px rgba(0,0,0,.18), inset 0 4px 6px rgba(255,255,255,.35), 0 1px 2px rgba(0,0,0,.2)",
      outline: isIn ? `3px solid ${INK}` : "none",
      outlineOffset: "2px",
      cursor: "pointer",
      touchAction: "manipulation",
    });
    pan.type = "button";
    const label = isWanted ? `${pigment.name}, ${WANTED}` : pigment.name;
    pan.setAttribute("aria-label", label);
    flag(pan, "aria-pressed", isIn);
    if (isWanted) {
      const mark = add(pan, "span", {
        position: "absolute",
        left: "50%",
        top: "-11px",
        width: "9px",
        height: "9px",
        marginLeft: "-4.5px",
        borderRadius: "50%",
        background: INK,
        pointerEvents: "none",
      });
      const frames = [{ translate: "0 0" }, { translate: "0 -4px" }, { translate: "0 0" }];
      if (!REDUCED_MOTION) mark.animate(frames, { duration: 900, iterations: Infinity });
    }
    pan.addEventListener("click", () => {
      if (this.isMixing) this.makeup.drop(pigment);
      else this.makeup.only(pigment);
      this.fillPans();
      this.show();
      this.on.onChange();
    });
  }

  private fillHair() {
    for (const option of HAIRS) {
      // 머리 그림은 얼굴 자리가 비어 있다 — 얼굴 위에 겹쳐야 어떤 머리인지 보인다
      const face = `url(${ART}/face.jpg)`,
        art = option.id ? `url(${ART}/hair-${option.id}.webp), ${face}` : face;
      const button = this.addChoice(option.name, this.hair === option.id, {
        backgroundImage: art,
        backgroundSize: "125%",
        backgroundPosition: "50% 18%",
      });
      button.addEventListener("click", () => {
        this.hair = option.id;
        this.on.onHair(option.id);
        this.fillPans();
      });
    }
  }

  private fillLens() {
    for (const option of LENSES) {
      const iris = `radial-gradient(circle, #1a1210 0 22%, ${option.hex} 24% 62%, #1a1210 66% 72%, #fff 74%)`;
      const button = this.addChoice(option.name, this.lens === option.hex, {
        background: option.hex ? iris : "#fff",
        color: INK,
      });
      if (!option.hex) button.innerHTML = icon("none", 30);
      button.addEventListener("click", () => {
        this.lens = option.hex;
        this.on.onLens(option.hex);
        this.fillPans();
      });
    }
  }

  private addChoice(label: string, isOn: boolean, look: Css): HTMLButtonElement {
    const button = add(this.pans, "button", {
      flex: "none",
      width: "54px",
      height: "54px",
      padding: "0",
      display: "grid",
      placeItems: "center",
      borderRadius: "50%",
      border: "0",
      outline: isOn ? `3px solid ${INK}` : "none",
      outlineOffset: "2px",
      boxShadow: "0 1px 3px rgba(0,0,0,.25)",
      cursor: "pointer",
      touchAction: "manipulation",
    });
    style(button, look);
    button.type = "button";
    button.setAttribute("aria-label", label);
    flag(button, "aria-pressed", isOn);
    return button;
  }
}

/* ─── 내부 ─────────────────────────── */

// count 개를 wide×tall(px)에 깔 때 칸이 가장 커지는 줄 수와 그 칸의 한 변
function bestGrid(count: number, wide: number, tall: number): { columns: number; cell: number } {
  let best = { columns: 1, cell: 0 };
  for (let columns = 1; columns <= count; columns += 1) {
    const full = count / columns,
      rows = Math.ceil(full),
      across = wide / columns,
      down = tall / rows,
      cell = Math.min(across, down);
    if (cell > best.cell) best = { columns, cell };
  }
  return best;
}

// 켜짐·꺼짐을 읽어 주는 속성
function flag(el: HTMLElement, name: string, isOn: boolean) {
  const value = isOn ? "true" : "false";
  el.setAttribute(name, value);
}

function icon(name: keyof typeof ICONS, size: number): string {
  return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true">${ICONS[name]}</svg>`;
}

function picture(id: string, size: number): string {
  return `<img src="${ART}/item/${id}.webp" width="${size}" height="${size}" alt="" draggable="false" style="pointer-events:none;display:block">`;
}
