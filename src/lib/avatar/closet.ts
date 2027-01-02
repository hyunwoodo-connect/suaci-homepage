import { isPcScreen } from "@/lib/game-kit/dom";

import {
  BACK_ICON,
  BODY_ICON,
  DICE_ICON,
  HOUSE_ICON,
  LOCK_ICON,
  NONE_ICON,
  SHORTS_ICON,
  TAB_ICONS,
  UNDO_ICON,
} from "./closet-icons";
import { assetKeyOf, dollKey } from "./asset-keys";
import type { ClosetLabels } from "./closet-labels";
import type { AvatarLook, BodyId, Locks, LookTab } from "./outfit";
import { bodyOf, isPartTab, isPrint, LOOK_TABS, optionsFor } from "./outfit";
import type { Rarity } from "./rarity";
import { RARITY_BACKDROP, rarityOf, rarityRank } from "./rarity";
import type { IsleId } from "./sets";
import { canMoveIn, ISLE_IDS, MOVE_IN, ownedOf, piecesOf, wearsOwned } from "./sets";
import { SET_TRIAL } from "./wardrobe";

// 꾸미기 씬의 화면. 아바타 양옆에 장비 칸(지금 걸친 것), 아래에 섬마다의 한 벌(도감)이나 고른 칸의 옷 서랍, 위에 뒤로·되돌리기·아무거나.
// PC 화면에서는 아바타가 왼쪽에 크게 서고, 옷 판은 오른쪽에 화면 높이만큼 선다.
// 무엇을 할지는 꾸미기 씬(Studio)이 정한다 — 여기는 그리고, 눌린 것을 알리기만 한다. 누르는 칸은 44px 이상.
// 단추 모양은 refresh 의 것(globals.css 의 play-*)을 쓴다

const FONT = '-apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo","Noto Sans KR",sans-serif';
// 사이트의 두 색(globals.css `:root` 의 `--ink`·`--paper`)
const INK = "#08341e",
  PAPER = "#caf15e";
/** 옷장 판이 들어오고 나가는 움직임. 닫힐 때는 다 나간 뒤에 숨긴다 */
const SHEET_OPENING = "transform .28s cubic-bezier(.2,1.1,.4,1)",
  SHEET_CLOSING = "transform .2s, visibility 0s linear .2s";
/** 섬의 카드 바탕(하늘색을 옅게) */
const ISLE_COLORS: Readonly<Record<IsleId | "", string>> = {
  "": "linear-gradient(100deg,#dcf5ff,#dff5a0)",
  holiday: "linear-gradient(100deg,#b9ecff,#ffe9b0)",
  spa: "linear-gradient(100deg,#c4f5e6,#eafff6)",
  camp: "linear-gradient(100deg,#ffd3a8,#e3eec0)",
  candy: "linear-gradient(100deg,#ffd0e8,#ffe9c9)",
  moonlight: "linear-gradient(100deg,#c5b6ff,#e3dcff)",
  orbit: "linear-gradient(100deg,#c3cdf5,#e8e4f2)",
  cloudtop: "linear-gradient(100deg,#ffd9e8,#d9d4ff)",
};
/** 왼쪽에 세우는 장비 칸. 나머지는 오른쪽 */
const LEFT_TABS: readonly LookTab[] = ["hat", "hair", "face", "suit", "top", "bot"];
/** 의상이 덮는 칸 — 의상을 입은 동안 흐리게 둔다 */
const UNDER_SUIT: readonly LookTab[] = ["top", "bot", "shoe"];
/** 장비 칸이 시작하는 높이(px)와, 이보다 낮으면 눕힌 폰으로 치는 화면 높이(px) */
const SLOTS_TOP = 78,
  SLOT_GAP = 7,
  SHORT_PX = 480;
/** PC 화면의 옷 판: 화면 폭에서 차지하는 몫과 가장 좁은·넓은 폭(px) */
const SIDE_SHARE = 0.44,
  SIDE_MIN = 440,
  SIDE_MAX = 760;
/** PC 화면의 장비 칸 크기(px)와 무대 가운데에서 떨어진 거리(무대 폭의 몫), 발밑에 섬이 보이게 비우는 몫(화면 높이) */
const PC_SLOT = 60,
  PC_SLOT_REACH = 0.38,
  PC_FOOT = 0.14;
/** PC 화면의 서랍 한 줄에 서는 옷의 수 */
const PC_CELLS = 5;
/** 섬 카드의 가장 좁은 폭(px)과, 카드의 칸에 등급 이름을 적지 않는 화면 폭(px) */
const CARD_PX = 270,
  NARROW_PX = 360;
/** 톡 누른 것으로 치는 움직임(px) */
const TAP_SLOP = 8;
/** 고를 때 터지는 조각의 수와 색(등급마다) */
const BURST: Readonly<Record<Rarity, { count: number; colors: readonly string[] }>> = {
  basic: { count: 8, colors: ["#ffffff", PAPER] },
  rare: { count: 16, colors: ["#7cc8ff", "#ffffff", PAPER] },
  epic: { count: 28, colors: ["#b678ff", "#e6bdff", "#ffffff"] },
  legend: { count: 48, colors: ["#ffe36b", "#ff9fd3", "#a996ff", "#76ecd0", "#ffffff"] },
};

/** 옷장을 만들 때 */
interface ClosetOptions {
  labels: ClosetLabels;
  /** 아직 받지 못한 것(지금). 그 칸은 자물쇠와 함께 보이고, 누르면 입어만 본다 */
  locks: () => Locks;
}

/** 눌린 것을 알리는 곳 */
interface ClosetHandlers {
  onPick(tab: LookTab, value: string): void;
  /** 잠긴 칸을 눌렀다 */
  onTry(tab: LookTab, value: string): void;
  /** 섬의 한 벌을 눌렀다(다 모았으면 이사, 아니면 입어 보기). 빈 값은 처음 섬으로 */
  onSet(isle: IsleId | ""): void;
  onUndo(): void;
  /** 다른 몸으로 바꾼다 */
  onBody(): void;
  onShuffle(): void;
  /** 뒤로 또는 완성 */
  onDone(): void;
  /** 무대를 가로로 민 만큼(px) */
  onTurn(dx: number): void;
  /** 무대를 톡 눌렀다 */
  onTap(): void;
}

/** 차림 말고 옷장이 보여 줄 것 */
interface ClosetState {
  /** 입어 보는 잠긴 옷(없으면 null) */
  trying: string | null;
  canUndo: boolean;
  /** 사는 섬(입어 보는 중에도 진짜 사는 곳) */
  home: string;
  /** 다른 몸에 아직 못 본 새 옷이 있다 */
  hasNewsOnOther: boolean;
}

/** 옷장 화면 */
export class Closet {
  private readonly stage: HTMLDivElement;
  private readonly tip: HTMLParagraphElement;
  private readonly undo: HTMLButtonElement;
  private readonly body: HTMLButtonElement;
  private readonly sheet: HTMLDivElement;
  private readonly heading: HTMLDivElement;
  private readonly grid: HTMLDivElement;
  private readonly done: HTMLButtonElement;
  private readonly columns: HTMLDivElement[];
  private readonly slots = new Map<LookTab, HTMLButtonElement>();
  /** 장비 칸의 높이(px). 0 이면 화면 높이를 따른다 */
  private slotSize = 0;
  /** PC 화면인가 — 판이 아래가 아니라 오른쪽에 선다 */
  private isWide = false;
  private readonly labels: ClosetLabels;
  private tab: LookTab = "top";
  /** 아래 판에 섬의 한 벌을 보이나(아니면 고른 칸의 서랍) */
  private isSets = true;
  private look: Readonly<AvatarLook> | null = null;
  private state: ClosetState = { trying: null, canUndo: false, home: "", hasNewsOnOther: false };

  /** urlOf: 에셋 키 → 받을 주소(없는 키면 null) */
  constructor(
    parent: HTMLElement,
    private readonly urlOf: (key: string) => string | null,
    private readonly on: ClosetHandlers,
    private readonly options: ClosetOptions,
  ) {
    const labels = options.labels;
    this.labels = labels;

    // 무대: 화면을 덮어 뒤의 손짓을 막는다
    this.stage = document.createElement("div");
    Object.assign(this.stage.style, {
      position: "fixed",
      inset: "0",
      zIndex: "3",
      display: "none",
      touchAction: "none",
      cursor: "grab",
      fontFamily: FONT,
    });
    const back = roundButton(labels.back, BACK_ICON, "left:calc(14px + env(safe-area-inset-left))");
    back.addEventListener("click", () => on.onDone());
    const dice = roundButton(
      labels.shuffle,
      DICE_ICON,
      "right:calc(14px + env(safe-area-inset-right))",
    );
    dice.addEventListener("click", () => on.onShuffle());
    this.undo = roundButton(
      labels.undo,
      UNDO_ICON,
      "right:calc(76px + env(safe-area-inset-right))",
    );
    this.undo.addEventListener("click", () => on.onUndo());
    this.body = roundButton(labels.body, BODY_ICON, "left:calc(76px + env(safe-area-inset-left))");
    this.body.addEventListener("click", () => on.onBody());
    const leftSlots = this.slotColumn("left"),
      rightSlots = this.slotColumn("right");
    this.columns = [leftSlots, rightSlots];
    this.stage.append(back, this.body, this.undo, dice, leftSlots, rightSlots);
    this.listenHands();

    // 옷장: 아래에서 올라오는 판
    this.sheet = document.createElement("div");
    Object.assign(this.sheet.style, {
      position: "fixed",
      right: "0",
      bottom: "0",
      background: "#fff",
      border: `3px solid ${INK}`,
      transform: "translateY(110%)",
      transition: SHEET_CLOSING,
      visibility: "hidden",
      zIndex: "4",
      color: INK,
      fontFamily: FONT,
    });
    // 닫혀 있는 판은 화면 밖에 있을 뿐 문서에는 남는다 — 키보드 초점과 화면 읽기가 닿지 않게 한다
    this.sheet.inert = true;
    // 잠긴 옷을 어디서 받는지: 판 바로 위에 뜨는 이름표
    this.tip = document.createElement("p");
    this.tip.setAttribute("aria-live", "polite");
    this.tip.className = "play-tag";
    Object.assign(this.tip.style, {
      position: "absolute",
      transform: "translateX(-50%)",
      margin: "0",
      whiteSpace: "nowrap",
      pointerEvents: "none",
      visibility: "hidden",
    });
    this.heading = document.createElement("div");
    Object.assign(this.heading.style, {
      display: "flex",
      alignItems: "center",
      gap: "8px",
      margin: "0 2px 8px",
    });
    this.grid = document.createElement("div");
    Object.assign(this.grid.style, {
      display: "grid",
      gridAutoRows: "max-content",
      gap: "10px",
      // 두 줄이 조금 넘게 — 다음 줄이 비쳐 더 있다는 것이 읽힌다
      height: "min(196px, 26vh)",
      overflowY: "auto",
      padding: "4px 3px 6px",
    });
    const done = document.createElement("button");
    done.type = "button";
    done.className = "play-btn";
    done.textContent = labels.done;
    Object.assign(done.style, { width: "100%", marginTop: "10px", fontFamily: FONT });
    done.addEventListener("click", () => on.onDone());
    this.done = done;
    this.sheet.append(this.tip, this.heading, this.grid, done);
    parent.append(this.stage, this.sheet);
  }

  /** 아바타의 발밑 아래로 비워 둘 높이(px) — 카메라가 그 위에 아바타를 담는다 */
  get footRoom(): number {
    return this.isWide ? innerHeight * PC_FOOT : this.sheet.offsetHeight;
  }

  /** 오른쪽에 선 판이 덮는 폭(px). 아래에 깔린 판이면 0 */
  get sideWidth(): number {
    if (!this.isWide) return 0;
    const share = innerWidth * SIDE_SHARE,
      atLeast = Math.max(SIDE_MIN, share),
      width = Math.min(SIDE_MAX, atLeast);
    return Math.round(width);
  }

  /** 화면 가장자리에서 장비 칸의 안쪽 끝까지(px) — 펫이 그 뒤에 숨지 않게 카메라가 물러선다 */
  get slotsWidth(): number {
    // 줄이 둘로 나뉘어도 바깥 상자의 폭은 한 줄로 남는다 — 칸을 직접 잰다
    let edge = 0;
    for (const slot of this.columns[0].children) {
      const { right } = slot.getBoundingClientRect();
      edge = Math.max(edge, right);
    }
    return edge;
  }

  /** 화면 크기에 맞춘다: 판을 아래나 오른쪽에 놓고, 장비 칸은 판에 가리지 않게 줄을 나누고, 눕힌 폰에서는 판을 줄인다(뒤로 단추가 있어 OK 는 접는다) */
  fit() {
    this.place();
    const isShort = innerHeight < SHORT_PX;
    // 눕힌 폰은 낮아서 보기 단추 둘을 옷장 왼쪽에 세운다
    this.sheet.style.display = isShort || this.isWide ? "flex" : "block";
    this.sheet.style.flexDirection = this.isWide ? "column" : "row";
    this.sheet.style.gap = this.isWide ? "8px" : "12px";
    this.heading.style.flexDirection = isShort ? "column" : "row";
    this.heading.style.alignItems = isShort ? "stretch" : "center";
    this.grid.style.flex = "1";
    this.grid.style.minHeight = "0";
    this.done.style.display = isShort ? "none" : "";
    // 섬 카드는 옷 다섯 칸까지 한눈에 들어와야 한다
    const shortHeight = this.isSets ? "min(152px, 42vh)" : "104px",
      tallHeight = this.isWide ? "auto" : "min(196px, 26vh)";
    this.grid.style.height = isShort ? shortHeight : tallHeight;
    this.grid.style.gridTemplateColumns = this.gridColumns;
    // 낮은 화면에서는 장비 칸을 위 단추들의 안쪽에 세운다 — 단추 아래에는 한 줄 자리뿐이라 아바타의 얼굴을 덮는다
    const top = isShort ? 12 : SLOTS_TOP,
      inset = isShort ? 76 : 12,
      reach = this.isWide ? (innerWidth - this.sideWidth) * PC_SLOT_REACH : 330,
      covered = this.isWide ? 0 : this.sheet.offsetHeight,
      free = innerHeight - covered - top - 6;
    this.slotSize = this.fittingSlot(free, isShort);
    for (const [i, column] of this.columns.entries()) {
      const side = i === 0 ? "left" : "right";
      column.style.top = `calc(${top}px + env(safe-area-inset-top))`;
      column.style[side] = `max(${inset}px + env(safe-area-inset-${side}), 50% - ${reach}px)`;
      column.style.height = `${free}px`;
    }
    for (const slot of this.slots.values()) this.resize(slot);
  }

  // 판의 자리: PC 화면은 오른쪽에 높게, 나머지는 아래에 낮게. 무대는 판이 덮지 않는 곳만 차지한다
  private place() {
    const isWide = isPcScreen(document.documentElement);
    this.isWide = isWide;
    const side = this.sideWidth;
    this.stage.style.right = `${side}px`;
    Object.assign(this.sheet.style, {
      top: isWide ? "0" : "auto",
      left: isWide ? "auto" : "0",
      width: isWide ? `${side}px` : "auto",
      maxWidth: isWide ? "none" : "760px",
      margin: isWide ? "0" : "0 auto",
      borderWidth: isWide ? "0 0 0 3px" : "3px 3px 0",
      borderRadius: isWide ? "28px 0 0 28px" : "28px 28px 0 0",
      padding: isWide ? "20px 22px" : "12px 14px calc(14px + env(safe-area-inset-bottom))",
    });
    // 이름표는 판 바로 위, 판이 옆에 서면 아바타의 발밑
    this.tip.style.left = isWide ? `calc((${side}px - 100vw) / 2)` : "50%";
    this.tip.style.bottom = isWide ? "28px" : "calc(100% + 10px)";
  }

  // 장비 칸의 크기: 눕힌 폰은 세 줄이 서게 줄이고, PC 화면은 한 줄로 다 서는 만큼 키운다. 0 이면 화면 높이를 따른다
  private fittingSlot(free: number, isShort: boolean): number {
    if (isShort) {
      const threeRows = (free - 2 * SLOT_GAP) / 3,
        fitting = Math.min(48, threeRows);
      return Math.max(36, fitting);
    }
    if (!this.isWide) return 0;
    const rows = LOOK_TABS.length - LEFT_TABS.length,
      oneColumn = (free - (rows - 1) * SLOT_GAP) / rows,
      fitting = Math.min(PC_SLOT, oneColumn);
    return Math.max(44, fitting);
  }

  private get gridColumns(): string {
    if (this.isSets) return `repeat(auto-fill,minmax(min(${CARD_PX}px,100%),1fr))`;
    return this.isWide ? `repeat(${PC_CELLS},1fr)` : "repeat(auto-fill,minmax(70px,1fr))";
  }

  private resize(slot: HTMLButtonElement) {
    const isFree = this.slotSize === 0;
    slot.style.height = isFree ? "min(48px, 7.2vh)" : `${this.slotSize}px`;
    slot.style.minHeight = isFree ? "44px" : "0";
    slot.style.width = this.isWide ? `${this.slotSize}px` : "48px";
  }

  /** 열고 닫는다 */
  show(on: boolean) {
    this.stage.style.display = on ? "block" : "none";
    this.fit();
    const away = this.isWide ? "translateX(110%)" : "translateY(110%)";
    if (on) {
      // 들어올 쪽에 먼저 가져다 둔다 — 닫혀 있는 동안 창 크기가 바뀌었을 수 있다
      this.sheet.style.transition = "none";
      this.sheet.style.transform = away;
      void this.sheet.offsetWidth;
    }
    this.sheet.style.transition = on ? SHEET_OPENING : SHEET_CLOSING;
    this.sheet.style.transform = on ? "none" : away;
    this.sheet.style.visibility = on ? "visible" : "hidden";
    this.sheet.inert = !on;
    if (!on) this.tip.style.visibility = "hidden";
  }

  /** 지금 차림으로 장비 칸과 서랍을 다시 그린다 */
  draw(look: Readonly<AvatarLook>, state: ClosetState) {
    this.look = look;
    this.state = state;
    // 숨는 단추에 있던 초점은 장비 칸으로 옮긴다
    if (!state.canUndo && document.activeElement === this.undo) this.slots.get(this.tab)?.focus();
    this.undo.style.visibility = state.canUndo ? "visible" : "hidden";
    this.redraw();
  }

  /** 한 벌을 다 모아 이사한 순간의 축하 */
  cheerSet(name: string) {
    if (!("animate" in this.stage)) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const middle = (innerHeight - this.footRoom) / 2 + 30,
      { count, colors } = BURST.legend;
    for (let i = 0; i < count; i++) {
      const color = colors[i % colors.length];
      this.throwBit(color, middle);
    }
    this.shout(name, "legend");
  }

  /** 입은 순간의 축하: 조각이 터지고, 에픽부터는 등급 이름이 크게 뜬다 */
  cheer(value: string) {
    // 움직임을 그릴 수 없는 환경(테스트)과 움직임 줄이기에서는 하지 않는다
    if (!("animate" in this.stage)) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const rarity = rarityOf(value),
      { count, colors } = BURST[rarity];
    const middle = (innerHeight - this.footRoom) / 2 + 30;
    for (let i = 0; i < count; i++) {
      const color = colors[i % colors.length];
      this.throwBit(color, middle);
    }
    if (rarityRank(value) >= 2) this.shout(this.labels.rarity[rarity], rarity);
  }

  dispose() {
    this.stage.remove();
    this.sheet.remove();
  }

  private redraw() {
    const look = this.look;
    if (!look) return;
    for (const [tab, slot] of this.slots) this.drawSlot(slot, tab, look[tab]);
    this.drawBody(look);
    const values = byRarity(this.tab, this.wearer),
      locks = this.options.locks();
    // 다시 그리면 누르던 단추가 사라진다 — 같은 값의 새 단추로 초점을 옮긴다(키보드·화면 읽기)
    const focused = document.activeElement,
      refocus =
        focused instanceof HTMLElement && this.sheet.contains(focused)
          ? focused.dataset.value
          : undefined;
    this.drawHeading(values, locks);
    const isles = [...ISLE_IDS, ""] as const;
    const cells = this.isSets
      ? isles.map((isle) => this.setCard(isle, look, locks))
      : values.map((value) => this.cell(this.tab, value, look, locks));
    this.grid.style.gridTemplateColumns = this.gridColumns;
    const scrolled = this.grid.scrollTop;
    this.grid.replaceChildren(...cells);
    this.grid.scrollTop = scrolled;
    this.drawTip(locks);
    if (refocus === undefined) return;
    const again = this.sheet.querySelectorAll<HTMLElement>("[data-value]");
    [...again].find((node) => node.dataset.value === refocus)?.focus();
  }

  // 지금 차림의 몸 — 서랍과 한 벌에는 이 몸이 입을 수 있는 것만 둔다
  private get wearer(): BodyId {
    return this.look ? bodyOf(this.look) : "a";
  }

  // 몸 바꾸기 단추에는 바뀔 몸의 얼굴이 보인다. 그 몸에 새 옷이 있으면 점이 붙는다
  private drawBody(look: Readonly<AvatarLook>) {
    const next = look.body === "b" ? "a" : "b",
      doll = dollKey(next),
      url = this.urlOf(doll),
      hasNews = this.state.hasNewsOnOther;
    const { body, newClothes } = this.labels,
      label = hasNews ? `${body} — ${newClothes}` : body;
    this.body.setAttribute("aria-label", label);
    if (url) {
      this.body.replaceChildren();
      this.body.style.background = `#dcf5ff url("${url}") center/cover`;
    } else this.body.innerHTML = BODY_ICON;
    if (!hasNews) return;
    const dot = newsDot();
    this.body.append(dot);
  }

  // 판의 머리: 한 벌 보기와 고른 칸 보기를 오가는 두 단추. 칸 보기에는 모은 수가 붙는다
  private drawHeading(values: readonly string[], locks: Locks) {
    // 소품의 '없음' 칸은 모으는 것이 아니다
    const items = isPartTab(this.tab) ? values.filter((value) => value !== "") : values,
      owned = items.filter((value) => !locks.has(value)).length;
    const slotText = `${this.labels.tabs[this.tab]} ${owned}/${items.length}`;
    const sets = this.switcher(this.labels.sets, true),
      slot = this.switcher(slotText, false);
    this.heading.replaceChildren(sets, slot);
  }

  private switcher(text: string, isSets: boolean): HTMLButtonElement {
    const b = document.createElement("button"),
      isOn = this.isSets === isSets,
      pressed = String(isOn);
    b.type = "button";
    b.className = "play-cell";
    b.textContent = text;
    b.dataset.value = isSets ? "view:sets" : "view:slot";
    b.setAttribute("aria-pressed", pressed);
    Object.assign(b.style, {
      minHeight: "44px",
      padding: "0 18px",
      whiteSpace: "nowrap",
      border: `3px solid ${INK}`,
      borderRadius: "99px",
      background: isOn ? INK : "#fff",
      color: isOn ? PAPER : INK,
      fontFamily: FONT,
      fontSize: "15px",
      fontWeight: "800",
      cursor: "pointer",
      touchAction: "manipulation",
    });
    b.addEventListener("click", () => this.open(isSets));
    return b;
  }

  // 판에 보일 것을 바꾼다(맨 위부터)
  private open(isSets: boolean) {
    this.isSets = isSets;
    this.grid.scrollTop = 0;
    this.redraw();
  }

  // 섬 카드 하나: 이름과 모은 수, 옷 다섯 칸, 이사(다 모았을 때)나 입어 보기
  private setCard(isle: IsleId | "", look: Readonly<AvatarLook>, locks: Locks): HTMLElement {
    const labels = this.labels,
      body = this.wearer,
      isMine = isle === "" || canMoveIn(isle, locks),
      isTrying = this.state.trying !== null,
      isHome = this.state.home === isle,
      // 그 섬에 살아도 한 벌을 벗었으면 다시 입을 수 있다
      isWorn = isle === "" || wearsOwned(look, isle, locks),
      isSettled = isHome && isWorn && !isTrying;
    const card = document.createElement("div"),
      head = document.createElement("div"),
      name = document.createElement("span"),
      go = document.createElement("button");
    Object.assign(card.style, {
      display: "flex",
      flexDirection: "column",
      gap: "8px",
      padding: "8px 10px 10px",
      border: `3px solid ${INK}`,
      borderRadius: "20px",
      background: ISLE_COLORS[isle],
    });
    Object.assign(head.style, { display: "flex", alignItems: "center", gap: "8px" });
    const total =
      isle === "" ? "" : ` ${ownedOf(isle, locks, body)}/${piecesOf(isle, body).length}`;
    name.textContent = labels.isles[isle];
    if (isle !== "") {
      const { length } = piecesOf(isle, body),
        owned = ownedOf(isle, locks, body),
        dots = progress(owned, length);
      name.append(dots);
    }
    Object.assign(name.style, { flex: "1", fontSize: "17px", fontWeight: "800" });
    const action = isMine ? labels.moveIn : labels.tryOn,
      homeText = isWorn || isTrying ? labels.home : labels.wear,
      text = isHome ? homeText : action;
    go.type = "button";
    go.className = "play-btn";
    go.dataset.size = "sm";
    if (!isMine) go.dataset.tone = "white";
    go.dataset.value = `isle:${isle}`;
    go.textContent = text;
    if (isSettled) go.setAttribute("aria-disabled", "true");
    go.setAttribute("aria-label", `${labels.isles[isle]}${total} ${text}`);
    go.style.fontFamily = FONT;
    go.addEventListener("click", () => {
      if (!isSettled) this.on.onSet(isle);
    });
    head.append(name, go);
    card.append(head);
    if (isle === "") return card;
    const row = document.createElement("div");
    Object.assign(row.style, {
      display: "grid",
      // 낮은 화면에서는 칸을 키우지 않는다 — 다섯 칸이 판 안에 다 들어와야 한다
      gridTemplateColumns: innerHeight < SHORT_PX ? "repeat(5,minmax(0,52px))" : "repeat(5,1fr)",
      gap: "7px",
    });
    for (const [tab, item] of piecesOf(isle, body)) {
      const piece = this.cell(tab, item, look, locks);
      // 아주 좁은 화면의 작은 칸에서는 등급 이름이 자물쇠와 겹친다 — 바탕색이 등급을 말한다
      if (innerWidth < NARROW_PX || innerHeight < SHORT_PX)
        piece.querySelector("[data-rarity]")?.remove();
      row.append(piece);
    }
    card.append(row);
    return card;
  }

  // 입어 보는 옷을 어디서 받는지 적는다(입어 보는 중이 아니면 숨긴다)
  private drawTip(locks: Locks) {
    const trying = this.state.trying;
    const from = trying === null ? undefined : locks.get(trying);
    let text = from === undefined ? "" : this.dropLine(from);
    // 한 벌을 입어 보는 중: 얼마나 모았는지를 보여 준다(아직 내 것이 아니다)
    const isle = ISLE_IDS.find((one) => one === this.look?.isle);
    if (trying === SET_TRIAL && isle) {
      const { tryOn, isles } = this.labels,
        owned = ownedOf(isle, locks, this.wearer),
        { length } = piecesOf(isle, this.wearer);
      text = `${tryOn} · ${isles[isle]} ${owned}/${length}`;
    }
    this.tip.style.visibility = text === "" ? "hidden" : "visible";
    this.tip.textContent = text;
  }

  private dropLine(from: string): string {
    return this.labels.lockedIn.replace("{from}", from);
  }

  // 옷 한 칸(서랍과 섬 카드가 같이 쓴다)
  private cell(
    tab: LookTab,
    value: string,
    look: Readonly<AvatarLook>,
    locks: Locks,
  ): HTMLButtonElement {
    const isOn = look[tab] === value,
      b = document.createElement("button");
    b.type = "button";
    b.className = "play-cell";
    b.dataset.value = value;
    Object.assign(b.style, {
      position: "relative",
      display: "grid",
      placeItems: "center",
      aspectRatio: "1",
      width: "100%",
      borderRadius: "18px",
      border: `${isOn ? 4 : 2.5}px solid ${INK}`,
      boxShadow: isOn ? `0 0 0 3px ${PAPER}` : "none",
      overflow: "hidden",
      background: "#fff center/cover",
      padding: "0",
      fontSize: "11px",
      color: INK,
      fontFamily: FONT,
      cursor: "pointer",
      touchAction: "manipulation",
    });
    this.paint(b, tab, value);
    this.grade(b, value);
    const label = this.optionLabel(tab, value),
      pressed = String(isOn);
    b.setAttribute("aria-label", label);
    b.setAttribute("aria-pressed", pressed);
    // 이미 제 옷으로 입고 있는 것은 잠겨 있어도 잠긴 칸이 아니다
    const { trying } = this.state,
      isMine = isOn && trying !== value && trying !== SET_TRIAL,
      from = isMine ? undefined : locks.get(value);
    if (from === undefined) {
      b.addEventListener("click", () => this.on.onPick(tab, value));
      return b;
    }
    b.setAttribute("aria-label", `${label} — ${this.dropLine(from)}`);
    const badge = lockBadge();
    b.append(badge);
    b.addEventListener("click", () => this.on.onTry(tab, value));
    return b;
  }

  // 등급이 있는 칸: 바탕을 등급의 색으로 깔고 왼쪽 위에 등급 이름을 붙인다(무늬 칸은 그림이 바탕이라 이름만)
  private grade(b: HTMLButtonElement, value: string) {
    const rarity = rarityOf(value),
      name = this.labels.rarity[rarity];
    if (!name) return;
    this.backdrop(b, value);
    const tag = document.createElement("span");
    tag.textContent = name;
    tag.dataset.rarity = rarity;
    Object.assign(tag.style, {
      position: "absolute",
      left: "3px",
      top: "3px",
      padding: "3px 6px",
      borderRadius: "99px",
      fontSize: "10px",
      lineHeight: "1",
      fontWeight: "800",
      background: rarity === "legend" ? INK : "#fff",
      color: rarity === "legend" ? PAPER : INK,
    });
    b.append(tag);
  }

  private backdrop(b: HTMLButtonElement, value: string) {
    const rarity = rarityOf(value);
    if (rarity === "basic" || isPrint(value)) return;
    const picture = b.style.backgroundImage;
    b.style.background = `${picture} center/82% no-repeat, ${RARITY_BACKDROP[rarity]}`;
    // 칸 그림의 흰 바탕이 등급 색에 묻힌다
    b.style.backgroundBlendMode = "multiply, normal, normal";
  }

  // 칸의 그림: 소품은 옷장 칸 그림, 무늬는 무늬 그림, 색은 그 색, 기본 윗옷은 원래 스웨터의 분홍·라임
  private paint(b: HTMLButtonElement, tab: LookTab, value: string) {
    if (isPartTab(tab)) {
      const thumb = value ? assetKeyOf(value, "picture") : null,
        url = thumb ? this.urlOf(thumb) : null;
      if (url) b.style.backgroundImage = `url("${url}")`;
      else if (value) b.textContent = this.optionLabel(tab, value);
      else b.innerHTML = NONE_ICON;
      return;
    }
    if (isPrint(value)) {
      const key = assetKeyOf(value, "picture"),
        url = this.urlOf(key);
      if (url) b.style.backgroundImage = `url("${url}")`;
      return;
    }
    // 색뿐인 칸은 무엇의 색인지 알 수 없다 — 옷의 그림을 같이 얹는다
    if (tab === "top" || value) b.innerHTML = this.iconOf(tab);
    else b.innerHTML = NONE_ICON;
    if (value) b.style.background = value;
    else if (tab === "top") b.style.background = "linear-gradient(135deg,#ff2f8e 50%,#caf15e 50%)";
  }

  // 칸의 그림 글자. 아래옷은 몸에 따라 치마이거나 바지다
  private iconOf(tab: LookTab): string {
    return tab === "bot" && this.wearer === "b" ? SHORTS_ICON : TAB_ICONS[tab];
  }

  // 칸의 읽는 이름: 고른 것의 이름, 비운 칸은 '없음'(소품)·'원래 옷'(옷)
  private optionLabel(tab: LookTab, value: string): string {
    const labels = this.labels;
    if (value) return labels.options[value] ?? value;
    return isPartTab(tab) ? labels.none : labels.original;
  }

  // 아바타 옆의 장비 칸 한 줄
  private slotColumn(side: "left" | "right"): HTMLDivElement {
    const column = document.createElement("div");
    Object.assign(column.style, {
      position: "absolute",
      display: "flex",
      flexDirection: "column",
      // 세로로 다 못 서면 아바타 쪽으로 한 줄 더 선다
      flexWrap: side === "left" ? "wrap" : "wrap-reverse",
      alignContent: "flex-start",
      // 줄 사이의 빈 곳은 무대다 — 밀어서 돌리는 손을 막지 않는다
      pointerEvents: "none",
      gap: `${SLOT_GAP}px`,
    });
    const isLeft = side === "left";
    for (const tab of LOOK_TABS) {
      if (LEFT_TABS.includes(tab) !== isLeft) continue;
      const slot = document.createElement("button");
      slot.type = "button";
      slot.className = "play-cell";
      slot.addEventListener("click", () => {
        this.tab = tab;
        this.open(false);
      });
      this.slots.set(tab, slot);
      column.append(slot);
    }
    // 차례는 LEFT_TABS 대로(머리에서 발끝으로)
    if (isLeft) {
      const ordered = LEFT_TABS.map((tab) => this.slots.get(tab)!);
      column.append(...ordered);
    }
    return column;
  }

  // 장비 칸: 걸친 것의 그림. 비었으면 그 칸의 그림 글자를 흐리게
  private drawSlot(slot: HTMLButtonElement, tab: LookTab, value: string) {
    const isOn = tab === this.tab && !this.isSets,
      pressed = String(isOn);
    slot.setAttribute("aria-pressed", pressed);
    const name = this.labels.tabs[tab],
      worn = this.optionLabel(tab, value),
      isUnder = UNDER_SUIT.includes(tab) && this.look?.suit !== "";
    slot.setAttribute("aria-label", `${name}: ${worn}`);
    slot.replaceChildren();
    slot.style.cssText = "";
    Object.assign(slot.style, {
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      padding: "0",
      borderRadius: "14px",
      border: `3px solid ${INK}`,
      background: "#fff center/cover",
      boxShadow: isOn ? `0 0 0 4px ${PAPER}, 0 0 0 6.5px ${INK}` : `0 3px 0 ${INK}`,
      color: INK,
      cursor: "pointer",
      pointerEvents: "auto",
      opacity: isUnder ? "0.45" : "1",
      touchAction: "manipulation",
    });
    this.resize(slot);
    if (value) {
      this.paint(slot, tab, value);
      this.backdrop(slot, value);
      return;
    }
    slot.innerHTML = this.iconOf(tab);
    slot.style.background = "rgba(255,255,255,.72)";
  }

  // 조각 하나가 아바타 가운데에서 튀어 나가 떨어진다
  private throwBit(color: string, middle: number) {
    const bit = document.createElement("span"),
      size = 8 + Math.random() * 8,
      angle = Math.random() * Math.PI * 2,
      reach = 70 + Math.random() * 110,
      x = Math.cos(angle) * reach,
      y = Math.sin(angle) * reach - 50;
    Object.assign(bit.style, {
      position: "absolute",
      left: "50%",
      top: `${middle}px`,
      width: `${size}px`,
      height: `${size}px`,
      borderRadius: Math.random() < 0.5 ? "50%" : "3px",
      background: color,
      border: `1.5px solid ${INK}`,
      pointerEvents: "none",
    });
    this.stage.append(bit);
    const fly = [
      { transform: "translate(-50%,-50%) scale(.3)", opacity: 1 },
      { transform: `translate(${x}px,${y}px) rotate(200deg)`, opacity: 1, offset: 0.55 },
      { transform: `translate(${x * 1.15}px,${y + 90}px) rotate(420deg)`, opacity: 0 },
    ];
    const duration = 700 + Math.random() * 400;
    const run = bit.animate(fly, { duration, easing: "cubic-bezier(.15,.8,.4,1)" });
    run.onfinish = () => bit.remove();
  }

  // 등급 이름이 크게 떴다 사라진다
  private shout(text: string, rarity: Rarity) {
    const word = document.createElement("span");
    word.textContent = `${text}!`;
    word.setAttribute("aria-hidden", "true");
    Object.assign(word.style, {
      position: "absolute",
      // 되돌리기 단추를 비켜 가운데보다 조금 왼쪽
      left: "calc(50% - 31px)",
      // 머리 위 — 얼굴과 갈아입은 옷을 가리지 않게
      top: "calc(20px + env(safe-area-inset-top))",
      padding: "8px 20px",
      borderRadius: "99px",
      border: `3px solid ${INK}`,
      background: RARITY_BACKDROP[rarity].replace(/^radial-gradient\(.*?76%\),/, ""),
      fontSize: "28px",
      lineHeight: "1",
      fontWeight: "900",
      color: INK,
      pointerEvents: "none",
    });
    this.stage.append(word);
    const pop = [
      { transform: "translate(-50%,0) scale(.2) rotate(-14deg)", opacity: 0 },
      { transform: "translate(-50%,0) scale(1.15) rotate(-6deg)", opacity: 1, offset: 0.2 },
      { transform: "translate(-50%,0) scale(1) rotate(-6deg)", opacity: 1, offset: 0.75 },
      { transform: "translate(-50%,-40px) scale(1) rotate(-6deg)", opacity: 0 },
    ];
    const run = word.animate(pop, { duration: 1300, easing: "ease-out" });
    run.onfinish = () => word.remove();
  }

  // 무대를 가로로 밀면 돌고, 톡 누르면 춤춘다(단추를 누른 것은 빼고)
  private listenHands() {
    let press: { x: number; last: number; moved: number } | null = null;
    this.stage.addEventListener("pointerdown", (e) => {
      if (e.target !== this.stage) return;
      press = { x: e.clientX, last: e.clientX, moved: 0 };
      try {
        this.stage.setPointerCapture(e.pointerId);
      } catch {}
    });
    this.stage.addEventListener("pointermove", (e) => {
      if (!press) return;
      const dx = e.clientX - press.last;
      press.last = e.clientX;
      press.moved += Math.abs(dx);
      if (press.moved >= TAP_SLOP) this.on.onTurn(dx);
    });
    this.stage.addEventListener("pointerup", () => {
      if (press && press.moved < TAP_SLOP) this.on.onTap();
      press = null;
    });
    this.stage.addEventListener("pointercancel", () => {
      press = null;
    });
  }
}

/* ─── 내부 ─────────────────────────── */

// 섬 하나를 모아 가는 점들: 셋째 점은 집이다 — 거기까지 모으면 이사할 수 있다
function progress(got: number, total: number): HTMLElement {
  const row = document.createElement("span");
  row.setAttribute("aria-hidden", "true");
  Object.assign(row.style, { display: "flex", alignItems: "center", gap: "4px", marginTop: "4px" });
  for (let i = 1; i <= total; i++) {
    const dot = document.createElement("span"),
      isHouse = i === MOVE_IN,
      size = isHouse ? "20px" : "10px",
      isOn = i <= got;
    Object.assign(dot.style, {
      width: size,
      height: size,
      display: "grid",
      placeItems: "center",
      boxSizing: "border-box",
      border: `2px solid ${INK}`,
      borderRadius: "99px",
      background: isOn ? INK : "#fff",
      color: isOn ? PAPER : INK,
    });
    if (isHouse) dot.innerHTML = HOUSE_ICON;
    row.append(dot);
  }
  return row;
}

// 그 몸이 입을 수 있는 칸을 흔한 것부터 귀한 것 차례로(같은 등급은 표의 차례 그대로)
function byRarity(tab: LookTab, body: BodyId): string[] {
  return optionsFor(tab, body).sort((a, b) => rarityRank(a) - rarityRank(b));
}

// 새 옷이 있다는 점(몸 바꾸기 단추의 오른쪽 위)
function newsDot(): HTMLSpanElement {
  const dot = document.createElement("span");
  dot.dataset.news = "";
  Object.assign(dot.style, {
    position: "absolute",
    right: "-1px",
    top: "-1px",
    width: "16px",
    height: "16px",
    boxSizing: "border-box",
    borderRadius: "50%",
    border: `2.5px solid ${INK}`,
    background: "#ff5a1f",
  });
  return dot;
}

// 구석의 자물쇠
function lockBadge(): HTMLSpanElement {
  const lock = document.createElement("span");
  lock.innerHTML = LOCK_ICON;
  Object.assign(lock.style, {
    position: "absolute",
    right: "4px",
    bottom: "4px",
    width: "24px",
    height: "24px",
    borderRadius: "50%",
    border: `2px solid ${INK}`,
    background: "#fff",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
  });
  return lock;
}

// 위쪽 줄의 둥근 단추. place: 놓을 자리(CSS)
function roundButton(label: string, inner: string, place: string): HTMLButtonElement {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "play-btn";
  b.dataset.tone = "white";
  b.dataset.shape = "round";
  b.setAttribute("aria-label", label);
  b.innerHTML = inner;
  b.style.cssText = `position:absolute;top:calc(12px + env(safe-area-inset-top));${place}`;
  return b;
}
