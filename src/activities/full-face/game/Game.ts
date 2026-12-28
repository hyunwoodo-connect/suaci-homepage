import type { GameHost } from "@/activities/game";
import { add } from "@/lib/game-kit/dom";
import { GameFrame, recordSeconds } from "@/lib/game-kit/frame";
import { Sounds } from "@/lib/game-kit/sound";
import { INK, LIME, REDUCED_MOTION } from "@/lib/game-kit/theme";

import { ART, SOUNDS } from "./assets";
import { FACE } from "./face";
import { Makeup } from "./Makeup";
import { Painter, lensSheet } from "./painter";
import { loadImage } from "./paper";
import type { ProductId, Sides, ZoneName } from "./products";
import { GOAL, appliedProducts, productsFor } from "./products";
import { Stage } from "./Stage";
import { Vanity } from "./Vanity";
import { verdictOf } from "./verdict";
import type { Preset } from "./view";
import { nextEyePreset } from "./view";
import { loadFaceArt } from "./zones";

// 풀메 하고 갈게요: 민낯으로 온 손님에게 화장품을 골라 발라 주고, 일곱 가지를 바르면 사진을 찍는다.
// 시간을 다투지 않는 게임이라 시계는 감춘다(걸린 시간은 틀에 알리기만 한다)

/** 제품을 집으면 가까이 가는 자리 */
const FOCUS: Readonly<Record<ZoneName, Preset>> = {
  skin: "full",
  glow: "full",
  any: "full",
  // 두 눈을 한 화면에 담으면 얼굴 전체와 다를 것이 없다 — 한쪽 눈에 바짝 가고, 눈 단추로 반대쪽에 간다
  brow: "eye0",
  eye: "eye0",
  lineZone: "eye0",
  lash: "eye0",
  lip: "lips",
};
/** 사진을 찍고 카드가 뜰 때까지(ms) */
const FLASH_MS = 420;
const TIP = "화장품을 집어 얼굴에 발라요";

/** 게임 한 판 */
export class Game {
  private readonly parent: HTMLElement;
  private readonly sounds = new Sounds(SOUNDS);
  private readonly frame: GameFrame;
  private makeup: Makeup | null = null;
  private stage: Stage | null = null;
  private vanity: Vanity | null = null;
  private card: HTMLDivElement | null = null;
  private readonly hairArt = new Map<string, HTMLImageElement>();
  private hair: string | null = null;
  private hasLens = false;
  private startedAt: number | null = null;
  private appliedCount = 0;
  private hasCleared = false;
  private hasFinished = false;
  private zoneCells: Record<ZoneName, Sides> | null = null;
  private stopped = false;
  private readonly onResize = () => this.layout();

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly host: GameHost,
  ) {
    this.parent = canvas.parentElement ?? document.body;
    this.frame = new GameFrame(this.parent, TIP, this.sounds.isMuted, {
      onLeave: () => host.onLeave(),
      onMute: (isMuted) => this.sounds.setMuted(isMuted),
    });
    this.frame.setClock(null);
    this.frame.pill.style.display = "none";
    this.frame.showTip(false);
  }

  /** 얼굴 그림을 받아 화장대를 차린다 */
  async open() {
    const art = await loadFaceArt(ART, FACE, (done, total) => {
      const ratio = (done / total) * 0.95;
      this.host.onProgress(ratio);
    });
    if (this.stopped) return;
    const products = productsFor(FACE.skin),
      makeup = new Makeup(FACE, art, products),
      painter = new Painter(art, makeup);
    this.makeup = makeup;
    this.stage = new Stage(this.canvas, this.parent, FACE, art, makeup, painter, {
      onStroke: () => this.afterStroke(),
      onFirstTouch: () => this.begin(),
    });
    this.vanity = new Vanity(this.parent, makeup, {
      onPick: () => this.pick(),
      onChange: () => this.showVanity(),
      onUndo: () => this.undo(),
      onPreset: (preset) => this.goTo(preset),
      onPeek: (isOn) => this.peek(isOn),
      onHair: (id) => void this.wear(id),
      onLens: (hex) => this.putLens(hex),
      onShutter: () => this.shutter(),
      isBusy: () => this.stage?.isPainting === true,
    });
    window.addEventListener("resize", this.onResize);
    this.layout();
    this.frame.showTip(true);
    this.host.onProgress(1);
  }

  /** 한 번 더: 민낯으로 돌아간다 */
  playAgain() {
    this.closeCard();
    this.makeup?.reset();
    this.vanity?.reset();
    this.hair = null;
    this.hasLens = false;
    this.startedAt = null;
    this.appliedCount = 0;
    this.hasCleared = false;
    this.hasFinished = false;
    this.frame.tip.textContent = TIP;
    const stage = this.stage;
    if (stage) {
      stage.rearm();
      stage.style = { hair: null, lens: null };
      stage.isLocked = false;
      stage.goTo("full");
    }
    this.vanity?.showPreset("full");
    this.frame.showTip(true);
  }

  /** 계속 놀기: 하던 화장을 그대로 이어 한다 */
  keepPlaying() {
    this.closeCard();
    if (this.stage) this.stage.isLocked = false;
  }

  /** 멈춘다 */
  stop() {
    this.stopped = true;
    window.removeEventListener("resize", this.onResize);
    this.closeCard();
    this.stage?.dispose();
    this.vanity?.dispose();
    this.frame.dispose();
    this.sounds.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  // 화장대의 높이만큼 얼굴 칸을 줄이고, 안내와 옆 단추를 그 위에 붙인다
  private layout() {
    const { stage, vanity } = this;
    if (!stage || !vanity) return;
    const height = vanity.height;
    stage.setTrayHeight(height);
    vanity.placeRails();
    this.frame.tip.style.bottom = `${height + 16}px`;
  }

  // 첫 손길: 틀에 판이 시작됐다고 알린다
  private begin() {
    this.frame.showTip(false);
    if (this.startedAt !== null) return;
    this.startedAt = performance.now();
    this.host.onRound();
  }

  private applied(): ProductId[] {
    const makeup = this.makeup;
    if (!makeup) return [];
    this.zoneCells ??= makeup.zoneCells();
    const covered = makeup.covered();
    return appliedProducts(makeup.products, covered, this.zoneCells);
  }

  private showVanity() {
    const applied = this.applied();
    this.vanity?.show(applied);
    this.stage?.refresh();
  }

  private afterStroke() {
    const applied = this.applied(),
      count = applied.length;
    this.vanity?.show(applied);
    if (count > this.appliedCount) {
      const isReady = count >= GOAL && this.appliedCount < GOAL;
      const sound = isReady ? "ready" : "done";
      this.sounds.play(sound);
      if (isReady) this.vanity?.celebrate();
    } else {
      // 같은 소리가 이어지면 지루하다 — 높이를 조금씩 바꾼다
      const pitch = 0.9 + Math.random() * 0.3;
      this.sounds.play("dab", pitch);
    }
    this.appliedCount = count;
  }

  private pick() {
    const { makeup, stage } = this;
    if (!makeup || !stage) return;
    this.sounds.play("pick");
    const zone = makeup.product.zone;
    // 손으로 옮겨 둔 화면은 건드리지 않는다
    if (stage.preset !== "free") this.goTo(FOCUS[zone]);
    stage.hint(zone);
  }

  private undo() {
    if (this.stage?.isPainting) return;
    this.makeup?.undo();
    this.showVanity();
  }

  private goTo(preset: Preset | "eyeNext") {
    const stage = this.stage;
    if (!stage) return;
    const next = preset === "eyeNext" ? nextEyePreset(stage.preset) : preset;
    stage.goTo(next);
    this.vanity?.showPreset(next);
  }

  private peek(isOn: boolean) {
    const stage = this.stage;
    if (!stage) return;
    stage.isBare = isOn;
    stage.refresh();
  }

  private async wear(id: string | null) {
    const stage = this.stage;
    if (!stage) return;
    this.hair = id;
    this.sounds.play("pick");
    let art: HTMLImageElement | null = null;
    if (id) {
      art = this.hairArt.get(id) ?? (await loadImage(`${ART}/hair-${id}.webp`).catch(() => null));
      if (art) this.hairArt.set(id, art);
      // 받는 사이에 다른 머리를 골랐으면 그쪽이 맞다
      if (this.hair !== id) return;
    }
    stage.style = { ...stage.style, hair: art };
    if (stage.preset !== "free") this.goTo("full");
    this.showVanity();
  }

  private putLens(hex: string | null) {
    const stage = this.stage;
    if (!stage) return;
    this.hasLens = hex !== null;
    this.sounds.play("pick");
    // 쓰던 렌즈 종이는 비워서 메모리를 바로 돌려준다
    if (stage.style.lens) stage.style.lens.canvas.width = 0;
    const lens = hex ? lensSheet(FACE, hex) : null;
    stage.style = { ...stage.style, lens };
    if (stage.preset !== "free") this.goTo("eyes");
    this.showVanity();
  }

  // 셔터: 일곱 가지를 발랐으면 사진을 찍고, 아니면 몇 가지 남았는지 알린다
  private shutter() {
    const { stage, makeup } = this;
    if (!stage || !makeup || stage.isLocked || stage.isPainting) return;
    const left = GOAL - this.applied().length;
    if (left > 0) {
      this.frame.tip.textContent = `화장품 ${left}가지 더 발라요`;
      this.frame.showTip(true);
      this.frame.after(1600, () => this.frame.showTip(false));
      return;
    }
    stage.isLocked = true;
    this.sounds.play("shutter");
    this.flash();
    if (!this.hasCleared) {
      this.hasCleared = true;
      const started = this.startedAt ?? performance.now(),
        elapsed = performance.now() - started,
        seconds = recordSeconds(elapsed);
      this.host.onClear({ seconds });
    }
    this.frame.after(FLASH_MS, () => this.openCard());
  }

  private flash() {
    if (REDUCED_MOTION) return;
    const white = add(this.parent, "div", {
      position: "absolute",
      inset: "0",
      zIndex: "4",
      background: "#fff",
      pointerEvents: "none",
    });
    const fade = white.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: FLASH_MS,
      easing: "ease-out",
    });
    fade.onfinish = () => white.remove();
  }

  // 완성 카드: 사진 한 장(누르고 있으면 민낯)과 한 줄 평. 다 봤으면 틀이 선물 상자를 연다
  private openCard() {
    const { stage, makeup } = this;
    if (!stage || !makeup || this.stopped) return;
    this.vanity?.setShown(false);
    const card = add(this.parent, "div", {
      position: "absolute",
      inset: "0",
      zIndex: "2",
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      justifyContent: "center",
      gap: "18px",
      padding:
        "calc(64px + env(safe-area-inset-top)) 24px calc(24px + env(safe-area-inset-bottom))",
      background: LIME,
      color: INK,
      pointerEvents: "auto",
    });
    this.card = card;
    const after = stage.photo(false),
      before = stage.photo(true);
    // 즉석 사진: 흰 테두리, 아래가 넓다. 두 장을 겹쳐 두고 누르는 동안 위의 것(화장한 얼굴)을 감춘다
    const print = add(card, "div", {
      position: "relative",
      flex: "none",
      width: "min(68vw, 42vh, 320px)",
      padding: "10px 10px 34px",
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
      transition: "opacity .12s",
    });
    print.append(before, after);
    const line = add(card, "p", {
      margin: "6px 0 0",
      maxWidth: "20em",
      fontSize: "19px",
      fontWeight: "700",
      lineHeight: "1.45",
      textAlign: "center",
      wordBreak: "keep-all",
      textWrap: "balance",
    });
    line.textContent = verdictOf({
      amounts: makeup.amounts,
      hair: this.hair,
      hasLens: this.hasLens,
    });
    const showBare = (isBare: boolean) => {
      after.style.opacity = isBare ? "0" : "1";
    };
    print.addEventListener("pointerdown", () => showBare(true));
    for (const type of ["pointerup", "pointercancel", "pointerleave"] as const) {
      print.addEventListener(type, () => showBare(false));
    }
    const next = add(card, "button", {
      minWidth: "180px",
      padding: "15px 26px",
      border: "0",
      borderRadius: "999px",
      background: INK,
      color: LIME,
      fontSize: "17px",
      fontWeight: "700",
      cursor: "pointer",
    });
    next.type = "button";
    // 선물은 판마다 한 번이다. 계속 놀다가 다시 찍은 사진에서는 화장대로 돌아간다
    const isFirst = !this.hasFinished;
    next.textContent = isFirst ? "선물 받으러 가기" : "계속 꾸미기";
    // 셔터를 연타하던 손이 사진을 그냥 넘기지 않게 잠깐 잠근다
    next.disabled = true;
    this.frame.after(1200, () => (next.disabled = false));
    next.addEventListener("click", () => {
      if (!isFirst) return this.keepPlaying();
      this.hasFinished = true;
      this.host.onFinished();
    });
    if (REDUCED_MOTION) return;
    const frames = [
      { transform: "translateY(40px) rotate(4deg) scale(.9)", opacity: 0 },
      { transform: "rotate(-2deg)", opacity: 1 },
    ];
    print.animate(frames, { duration: 460, easing: "cubic-bezier(.2,1.3,.4,1)" });
  }

  private closeCard() {
    this.frame.clear();
    this.card?.remove();
    this.card = null;
    this.vanity?.setShown(true);
    this.layout();
  }
}
