import { DICE_ICON, NONE_ICON, SWIPE_ICON, TAB_ICONS, UNDO_ICON } from "./closet-icons";
import type { ClosetLabels } from "./closet-labels";
import type { AvatarLook, Locks, LookTab } from "./outfit";
import { isPartTab, isPrint, LOOK_TABS, optionsFor, printKey } from "./outfit";
import { thumbKey } from "./parts";
import { RARITY_BACKDROP, rarityOf, rarityRank } from "./rarity";

// 꾸미기 씬의 화면: 세상에서 여는 옷장 단추, 무대(밀어서 돌리기·되돌리기·아무거나), 아래 옷장(탭·칸·완성).
// 무엇을 할지는 꾸미기 씬(Studio)이 정한다 — 여기는 그리고, 눌린 것을 알리기만 한다. 누르는 칸은 44px 이상

/** 옷장 글자의 글꼴(놀이 화면 글자와 같은 시스템 글꼴) */
const FONT = '-apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo","Noto Sans KR",sans-serif';
// 사이트의 두 색(globals.css `:root` 의 `--ink`·`--paper`)과 그 둘을 섞은 단계. 이 판은 React 밖에서 그려 CSS 변수가 닿지 않는 놀이 화면에도 뜨므로 값으로 적는다
const INK = "#08341e",
  PAPER = "#caf15e",
  /** 옅은 채움(`--studio`) */
  CHIP = "#b7de58",
  /** 작은 보조 글자(`--grey`) */
  GREY = "#234e27";

/**
 * 옷장 판이 오르내리는 움직임. 닫힐 때는 다 내려간 뒤에 숨긴다 — 화면 밖에 내려가 있어도 판의 그림자가 화면 맨 아래에 비치기 때문이다
 * (열릴 때는 바로 보여야 올라오는 것이 보인다)
 */
/** 탭 줄 오른쪽 끝을 흐리는 가림 */
const TAB_FADE = "linear-gradient(90deg,#000 0,#000 calc(100% - 36px),transparent 100%)";
const SHEET_OPENING = "transform .25s",
  SHEET_CLOSING = "transform .25s, visibility 0s linear .25s";

/** 옷 단추 그림(티셔츠) */
const SHIRT_ICON = `<svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path d="M8.5 4 4 6.5 5.6 10.4 7.5 9.6V20h9V9.6l1.9.8L20 6.5 15.5 4a3.5 3.5 0 0 1-7 0z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>`;

/** 자물쇠 그림(아직 받지 못한 칸의 구석에 얹는다) */
const LOCK_ICON = `<svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 11V8a5 5 0 0 1 10 0v3" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><rect x="5" y="11" width="14" height="10" rx="2.5" fill="currentColor"/></svg>`;

/** 옷장을 만들 때 */
interface ClosetOptions {
  /** 닫혀 있을 때 화면 구석에 옷장 단추를 띄운다 */
  hasWearButton: boolean;
  /** 옷장에 쓸 글자(여는 화면의 언어) */
  labels: ClosetLabels;
  /** 아직 받지 못한 것(지금). 그 칸은 흐리게 자물쇠와 함께 보이고, 누르면 어디서 받는지 알려 준다 */
  locks: () => Locks;
}

/** 눌린 것을 알리는 곳 */
interface ClosetHandlers {
  /** 세상의 옷장 단추 */
  onOpen(): void;
  onPick(tab: LookTab, value: string): void;
  onUndo(): void;
  onShuffle(): void;
  /** 완성 — 세상으로 */
  onDone(): void;
  /** 무대를 가로로 민 만큼(px) */
  onTurn(dx: number): void;
}

/** 옷장 화면 */
export class Closet {
  /** 닫혀 있을 때 화면 구석에 떠 있는 옷장 단추(제 단추로 여는 곳에는 없다) */
  private readonly wearButton: HTMLButtonElement | null;
  private readonly stage: HTMLDivElement;
  private readonly tip: HTMLDivElement;
  private readonly sheet: HTMLDivElement;
  private readonly grid: HTMLDivElement;
  private readonly tabs = new Map<LookTab, HTMLButtonElement>();
  private tab: LookTab = "top";
  private look: Readonly<AvatarLook> | null = null;

  private readonly labels: ClosetLabels;
  private readonly locks: () => Locks;

  /** urlOf: 에셋 키 → 받을 주소(없는 키면 null) */
  constructor(
    parent: HTMLElement,
    private readonly urlOf: (key: string) => string | null,
    private readonly on: ClosetHandlers,
    options: ClosetOptions,
  ) {
    const labels = options.labels;
    this.labels = labels;
    this.locks = options.locks;
    this.wearButton = options.hasWearButton ? wearButton(labels.wear, on) : null;

    // 무대: 화면을 덮어 게임 입력을 막고, 가로로 밀면 아바타 둘레를 돈다
    this.stage = document.createElement("div");
    Object.assign(this.stage.style, {
      position: "fixed",
      inset: "0",
      zIndex: "3",
      display: "none",
      touchAction: "none",
    });
    const undo = roundButton(labels.undo, UNDO_ICON);
    // 왼쪽 위는 여는 쪽의 나가기 자리다 — 되돌리기(↶)가 거기 있으면 뒤로 가기로 읽힌다
    Object.assign(undo.style, {
      position: "absolute",
      top: "calc(14px + env(safe-area-inset-top))",
      right: "calc(68px + env(safe-area-inset-right))",
    });
    undo.addEventListener("click", () => on.onUndo());
    const shuffle = roundButton(labels.shuffle, DICE_ICON);
    Object.assign(shuffle.style, {
      position: "absolute",
      top: "calc(14px + env(safe-area-inset-top))",
      right: "calc(14px + env(safe-area-inset-right))",
    });
    shuffle.addEventListener("click", () => on.onShuffle());
    this.tip = document.createElement("div");
    // 잠긴 칸을 누르면 어디서 받는지를 이 자리에 적는다 — 화면 읽기 프로그램에도 알린다
    this.tip.setAttribute("aria-live", "polite");
    Object.assign(this.tip.style, {
      position: "absolute",
      // 나가기(왼쪽 위)와 오른쪽 단추들 사이 — 가운데에 두면 아바타 머리나 소리 단추와 겹친다
      left: "calc(60px + env(safe-area-inset-left))",
      // 긴 안내(잠긴 옷을 어디서 받는지)가 오른쪽 단추들 밑으로 들어가지 않게 줄을 바꾼다
      right: "calc(174px + env(safe-area-inset-right))",
      top: "calc(22px + env(safe-area-inset-top))",
      lineHeight: "1.35",
      fontSize: "13px",
      fontFamily: FONT,
      color: INK,
      pointerEvents: "none",
      transition: "opacity .4s",
    });
    this.stage.append(undo, this.tip, shuffle);
    this.listenTurn();

    // 옷장: 아래에서 올라오는 판. 탭 줄(옆으로 밀린다) + 완성, 그 아래 칸들
    this.sheet = document.createElement("div");
    Object.assign(this.sheet.style, {
      position: "fixed",
      left: "0",
      right: "0",
      bottom: "0",
      background: "#fff",
      border: `3px solid ${INK}`,
      borderBottom: "0",
      borderRadius: "28px 28px 0 0",
      padding: "14px 14px calc(16px + env(safe-area-inset-bottom))",
      transform: "translateY(105%)",
      transition: SHEET_CLOSING,
      visibility: "hidden",
      zIndex: "4",
      fontFamily: FONT,
    });
    // 닫혀 있는 판은 화면 밖에 있을 뿐 문서에는 남는다 — 키보드 초점과 화면 읽기가 닿지 않게 한다
    this.sheet.inert = true;
    const row = document.createElement("div");
    Object.assign(row.style, { marginBottom: "8px" });
    const tabRow = document.createElement("div");
    Object.assign(tabRow.style, {
      display: "flex",
      gap: "6px",
      overflowX: "auto",
      scrollbarWidth: "none",
      // 탭이 화면보다 길면 오른쪽 끝이 흐려져 더 있다는 것이 보인다
      margin: "0 -14px",
      padding: "0 14px",
      maskImage: TAB_FADE,
      webkitMaskImage: TAB_FADE,
    });
    for (const t of LOOK_TABS) {
      const b = pill(labels.tabs[t], TAB_ICONS[t]);
      b.addEventListener("click", () => {
        this.tab = t;
        this.redraw();
        // 이 함수가 없는 환경(옛 브라우저·테스트)에서는 그냥 둔다
        b.scrollIntoView?.({ behavior: "smooth", inline: "center", block: "nearest" });
      });
      this.tabs.set(t, b);
      tabRow.append(b);
    }
    // 완성은 탭 줄에 끼우지 않는다(탭을 덮었다) — 맨 아래 엄지 자리에 넓게. 모양은 refresh 의 누르는 단추(globals.css)
    const done = document.createElement("button");
    done.type = "button";
    done.className = "play-btn";
    done.textContent = labels.done;
    Object.assign(done.style, { width: "100%", marginTop: "12px", fontFamily: FONT });
    done.addEventListener("click", () => on.onDone());
    row.append(tabRow);
    this.grid = document.createElement("div");
    Object.assign(this.grid.style, {
      display: "grid",
      gridTemplateColumns: "repeat(auto-fill,minmax(62px,1fr))",
      gap: "10px",
      // 두 줄 반 — 셋째 줄이 반쯤 보여 더 있다는 것이 읽힌다
      maxHeight: "min(190px, 30vh)",
      overflowY: "auto",
      padding: "4px 3px 6px",
    });
    this.sheet.append(row, this.grid, done);
    if (this.wearButton) parent.append(this.wearButton);
    parent.append(this.stage, this.sheet);
  }

  /** 꾸미기 씬을 열고 닫는다(열면 옷장 단추는 숨는다) */
  show(on: boolean, look: Readonly<AvatarLook>) {
    if (this.wearButton) this.wearButton.style.display = on ? "none" : "";
    this.stage.style.display = on ? "block" : "none";
    this.sheet.style.transition = on ? SHEET_OPENING : SHEET_CLOSING;
    this.sheet.style.transform = on ? "none" : "translateY(105%)";
    this.sheet.style.visibility = on ? "visible" : "hidden";
    this.sheet.inert = !on;
    if (!on) return;
    this.showTurnTip();
    this.draw(look);
  }

  /** 지금 차림으로 칸을 다시 그린다 */
  draw(look: Readonly<AvatarLook>) {
    this.look = look;
    this.redraw();
  }

  /** 밀면 돌아간다는 안내를 숨긴다(한 번 밀면) */
  hideTip() {
    this.tip.style.opacity = "0";
  }

  dispose() {
    this.wearButton?.remove();
    this.stage.remove();
    this.sheet.remove();
  }

  private redraw() {
    const look = this.look;
    if (!look) return;
    for (const [t, b] of this.tabs) {
      const isOn = t === this.tab;
      b.style.background = isOn ? INK : CHIP;
      b.style.color = isOn ? PAPER : INK;
      const pressed = String(isOn);
      b.setAttribute("aria-pressed", pressed);
    }
    const tab = this.tab,
      locks = this.locks();
    // 칸을 새로 그리면 누르던 단추가 사라진다 — 같은 값의 새 단추로 초점을 옮긴다(키보드·화면 읽기)
    const focused = document.activeElement,
      refocus =
        focused instanceof HTMLElement && this.grid.contains(focused)
          ? focused.dataset.value
          : undefined;
    this.grid.replaceChildren(
      ...byRarity(tab).map((value) => {
        const b = document.createElement("button");
        b.type = "button";
        const isOn = look[tab] === value;
        Object.assign(b.style, {
          aspectRatio: "1",
          width: "100%",
          borderRadius: "16px",
          border: `${isOn ? 4 : 2}px solid ${INK}`,
          boxShadow: isOn ? `0 0 0 3px ${PAPER}` : "none",
          overflow: "hidden",
          background: "#fff center/cover",
          padding: "0",
          fontSize: "11px",
          color: GREY,
          fontFamily: FONT,
          cursor: "pointer",
        });
        this.paint(b, tab, value);
        this.gradeCell(b, value);
        const label = this.optionLabel(tab, value),
          pressed = String(isOn);
        b.setAttribute("aria-label", label);
        b.setAttribute("aria-pressed", pressed);
        b.dataset.value = value;
        // 아직 받지 못한 것(이미 입고 있는 것은 빼고): 고를 수 없고, 누르면 어디서 받는지 알려 준다
        const from = isOn ? undefined : locks.get(value);
        if (from === undefined) b.addEventListener("click", () => this.on.onPick(tab, value));
        else this.lockCell(b, label, from, value);
        return b;
      }),
    );
    if (refocus === undefined) return;
    for (const b of this.grid.querySelectorAll("button"))
      if (b.dataset.value === refocus) b.focus();
  }

  // 아직 받지 못한 칸: 흐리게, 구석에 자물쇠. 누르면 무대 위 안내 자리에 받는 곳을 적는다
  private lockCell(b: HTMLButtonElement, label: string, from: string, value: string) {
    const hint = this.labels.lockedIn.replace("{from}", from);
    b.setAttribute("aria-label", `${label} — ${hint}`);
    b.setAttribute("aria-disabled", "true");
    // 귀한 것은 덜 흐리게 — 갖고 싶어 보여야 한다
    const isFancy = rarityRank(value) >= 2;
    const opacity = isFancy ? "0.85" : "0.5";
    Object.assign(b.style, { position: "relative", opacity });
    const lock = document.createElement("span");
    lock.innerHTML = LOCK_ICON;
    Object.assign(lock.style, {
      position: "absolute",
      right: "4px",
      bottom: "4px",
      width: "22px",
      height: "22px",
      borderRadius: "50%",
      background: "#fff",
      color: INK,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
    });
    b.append(lock);
    b.addEventListener("click", () => this.say(hint));
  }

  // 등급이 있는 칸: 바탕을 등급의 색으로 깔고 왼쪽 위에 등급 이름을 붙인다(무늬 칸은 그림이 바탕이라 이름만)
  private gradeCell(b: HTMLButtonElement, value: string) {
    const rarity = rarityOf(value),
      name = this.labels.rarity[rarity];
    if (!name) return;
    b.style.position = "relative";
    if (!isPrint(value)) {
      const picture = b.style.backgroundImage;
      b.style.background = `${picture} center/82% no-repeat, ${RARITY_BACKDROP[rarity]}`;
      // 칸 그림의 흰 바탕이 등급 색에 묻힌다
      b.style.backgroundBlendMode = "multiply, normal, normal";
    }
    const tag = document.createElement("span");
    tag.textContent = name;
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

  // 밀면 돌아간다는 그림(읽는 이름을 붙인다)
  private showTurnTip() {
    this.tip.innerHTML = `<span role="img" aria-label="${this.labels.turnTip}">${SWIPE_ICON}</span>`;
    this.tip.style.opacity = "1";
  }

  // 무대 위 안내 자리에 한 줄 적는다(밀면 돌아간다는 안내와 같은 자리)
  private say(text: string) {
    this.tip.textContent = text;
    this.tip.style.opacity = "1";
  }

  // 칸의 그림: 소품은 옷장 칸 그림, 무늬는 무늬 그림, 색은 그 색, 기본 윗옷은 원래 스웨터의 분홍·라임
  private paint(b: HTMLButtonElement, tab: LookTab, value: string) {
    if (isPartTab(tab)) {
      const thumb = value ? thumbKey(value) : null,
        url = thumb ? this.urlOf(thumb) : null;
      if (url) b.style.backgroundImage = `url("${url}")`;
      else {
        b.style.background = CHIP;
        b.style.color = INK;
        if (value) b.textContent = this.optionLabel(tab, value);
        else b.innerHTML = NONE_ICON;
      }
      return;
    }
    if (isPrint(value)) {
      const key = printKey(value),
        url = this.urlOf(key);
      if (url) b.style.backgroundImage = `url("${url}")`;
      return;
    }
    if (value) b.style.background = value;
    else if (tab === "top") b.style.background = "linear-gradient(135deg,#ff2f8e 50%,#caf15e 50%)";
  }

  // 칸의 읽는 이름: 고른 것의 이름, 비운 칸은 '없음'(소품)·'원래 옷'(옷)
  private optionLabel(tab: LookTab, value: string): string {
    const labels = this.labels;
    if (value) return labels.options[value] ?? value;
    return isPartTab(tab) ? labels.none : labels.original;
  }

  // 무대를 가로로 밀면 돈다(단추를 누른 것은 빼고)
  private listenTurn() {
    let lastX: number | null = null;
    this.stage.addEventListener("pointerdown", (e) => {
      if (e.target !== this.stage) return;
      lastX = e.clientX;
      try {
        this.stage.setPointerCapture(e.pointerId);
      } catch {}
    });
    this.stage.addEventListener("pointermove", (e) => {
      if (lastX === null) return;
      const dx = e.clientX - lastX;
      this.on.onTurn(dx);
      lastX = e.clientX;
    });
    const stop = () => {
      lastX = null;
    };
    this.stage.addEventListener("pointerup", stop);
    this.stage.addEventListener("pointercancel", stop);
  }
}

/* ─── 내부 ─────────────────────────── */

// 탭의 칸을 흔한 것부터 귀한 것 차례로(같은 등급은 표의 차례 그대로)
function byRarity(tab: LookTab): string[] {
  return optionsFor(tab).sort((a, b) => rarityRank(a) - rarityRank(b));
}

// 닫혀 있을 때 화면 왼쪽 아래 구석에 떠 있는 옷장 단추
function wearButton(label: string, on: ClosetHandlers): HTMLButtonElement {
  const button = roundButton(label, SHIRT_ICON);
  Object.assign(button.style, {
    position: "fixed",
    left: "calc(14px + env(safe-area-inset-left))",
    bottom: "calc(14px + env(safe-area-inset-bottom))",
    zIndex: "3",
  });
  button.addEventListener("click", () => on.onOpen());
  return button;
}

// 흰 동그라미 단추(46px)
function roundButton(label: string, inner: string): HTMLButtonElement {
  const b = document.createElement("button");
  b.type = "button";
  b.setAttribute("aria-label", label);
  b.innerHTML = inner;
  Object.assign(b.style, {
    width: "46px",
    height: "46px",
    borderRadius: "50%",
    border: `2.5px solid ${INK}`,
    background: PAPER,
    boxShadow: `0 4px 0 ${INK}`,
    padding: "0",
    color: INK,
    fontSize: "20px",
    lineHeight: "1",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    cursor: "pointer",
    touchAction: "manipulation",
  });
  return b;
}

// 탭 단추(높이 44px): 그림만 보이고 이름은 읽어 주는 프로그램에
function pill(label: string, inner: string): HTMLButtonElement {
  const b = document.createElement("button");
  b.type = "button";
  b.setAttribute("aria-label", label);
  b.innerHTML = inner;
  Object.assign(b.style, {
    flex: "0 0 auto",
    minHeight: "44px",
    minWidth: "44px",
    fontSize: "14px",
    fontWeight: "700",
    border: `2.5px solid ${INK}`,
    borderRadius: "14px",
    padding: "0 10px",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    background: CHIP,
    color: INK,
    fontFamily: FONT,
    cursor: "pointer",
    touchAction: "manipulation",
  });
  return b;
}
