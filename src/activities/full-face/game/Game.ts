import type { GameHost } from "@/activities/game";
import { add } from "@/lib/game-kit/dom";
import { GameFrame, recordSeconds } from "@/lib/game-kit/frame";
import { Sounds } from "@/lib/game-kit/sound";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import { ART, SOUNDS } from "./assets";
import { openCard } from "./card";
import { hexToRgb, rgba } from "./color";
import { showDemo } from "./demo";
import { FACE } from "./face";
import type { Reading } from "./grade";
import { isMessy, isSideFilled } from "./grade";
import { Makeup } from "./Makeup";
import { pickOrder } from "./orders";
import { Painter, lensSheet } from "./painter";
import { loadImage } from "./paper";
import type { ProductId, ZoneName } from "./products";
import { productsFor } from "./products";
import { Round } from "./round";
import { bandOf, spineOf } from "./targets";
import { Stage } from "./Stage";
import type { ChipState } from "./Ticket";
import { Ticket } from "./Ticket";
import { Vanity } from "./Vanity";
import { verdictOf } from "./verdict";
import type { Preset } from "./view";
import { whyOf } from "./why";
import { nextEyePreset } from "./view";
import { GRADE_CELL, GRADE_H, GRADE_W, SCALE, loadFaceArt } from "./zones";

// 풀메 하고 갈게요: 손님이 오늘 약속을 말하면, 주문받은 일곱 가지를 제자리에 고르게 발라 주고 사진을 찍는다.
// 네 가지를 바르면 사정이 한 번 바뀌고 그때부터 막판이다. 빨리가 아니라 잘 바른 만큼 점수가 난다

/** 제품을 집으면 가까이 가는 자리 */
const FOCUS: Readonly<Record<ZoneName, Preset>> = {
  skin: "full",
  glow: "full",
  any: "full",
  // 두 눈을 한 화면에 담으면 얼굴 전체와 다를 것이 없다 — 한쪽 눈에 바짝 가고, 다 바르면 반대쪽으로 넘어간다
  brow: "eye0",
  eye: "eye0",
  lineZone: "eye0",
  lash: "eye0",
  lip: "lips",
};
/** 사진을 찍고 카드가 뜰 때까지(ms) */
const FLASH_MS = 420;
/** 막판 시간 띠를 고치는 간격(ms) */
const RUSH_TICK_MS = 200;
/** 사정이 바뀔 때 손을 잡아 두는 시간(ms) */
const NEWS_MS = 900;
/** 제품을 집고 화면이 그 자리로 옮겨 간 뒤에 손짓을 보여 준다(ms) */
const DEMO_AFTER_MS = 650;
/** 화면이 이보다 넓적하면(너비 ÷ 높이) 눕힌 폰으로 본다: 얼굴은 왼쪽 칸, 화장대는 오른쪽 */
const WIDE_FROM = 0.9;
/** 눕힌 폰에서 얼굴 칸의 너비: 높이의 이 배, 화면 너비의 이 몫을 넘지 않는다 */
const WIDE_STAGE = 0.8,
  WIDE_SHARE = 0.5;

/** 밑그림 밖에 묻은 넓이가 한 획에 이만큼(밑그림의 몫) 늘면 틀렸다고 알린다 */
const SLIP = 0.03;
/** 틀렸을 때의 소리: 톡 소리를 이만큼 낮춘다 */
const WRONG_PITCH = 0.5;
/** 막판 시간이 다 됐을 때 손님이 하는 말 */
const LATE_SAYS = "늦었어요… 그래도 마저 해 주세요.";
/** 채점 표 */
const GRID = { w: GRADE_W, h: GRADE_H, cell: GRADE_CELL };
/** 자국이 옅어 발린 줄 모르는 것들: 바른 자리를 잠깐 반짝여 준다 */
const SUBTLE: readonly ProductId[] = ["base", "conceal", "high"];
/** 시연의 칠 자국: 색이 없는 제품의 색과, 자국의 진하기 */
const PLAIN: readonly [number, number, number] = [255, 255, 255],
  TRAIL_ALPHA = 0.55;

/** 게임 한 판 */
export class Game {
  private readonly parent: HTMLElement;
  private readonly sounds = new Sounds(SOUNDS);
  private readonly frame: GameFrame;
  private makeup: Makeup | null = null;
  private stage: Stage | null = null;
  private vanity: Vanity | null = null;
  private ticket: Ticket | null = null;
  private round: Round | null = null;
  private lastOrder: string | null = null;
  private card: HTMLDivElement | null = null;
  private stopDemo: (() => void) | null = null;
  private readonly demoed = new Set<ProductId>();
  private strokes = 0;
  private readonly hairArt = new Map<string, HTMLImageElement>();
  private hair: string | null = null;
  private hasLens = false;
  private startedAt: number | null = null;
  private doneCount = 0;
  // 한 획 전에 밖에 묻어 있던 넓이(늘면 틀렸다고 알린다)
  private spillBefore = 0;
  private isLate = false;
  // 시연이 밑그림을 얼마나 채워 보이고 있나(0 이면 시연 중이 아니다)
  private demoShare = 0;
  private hasCleared = false;
  private hasFinished = false;
  // 이 판을 시작할 때의 내 최고 점수(끝 카드가 넘을 점수로 보여 준다)
  private bestBefore: number | undefined;
  private isWide = false;
  private stopped = false;
  private readonly onResize = () => this.layout();

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly host: GameHost,
  ) {
    this.parent = canvas.parentElement ?? document.body;
    this.frame = new GameFrame(this.parent, "", this.sounds.isMuted, {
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
    const products = productsOf(),
      makeup = new Makeup(FACE, art, products),
      painter = new Painter(art, makeup);
    this.makeup = makeup;
    if (process.env.NODE_ENV !== "production") openProbe(makeup);
    this.stage = new Stage(this.canvas, this.parent, FACE, art, makeup, painter, {
      onStroke: () => this.afterStroke(),
      onFirstTouch: () => this.begin(),
    });
    this.vanity = new Vanity(this.parent, makeup, {
      onPick: () => this.pick(),
      onChange: () => this.showAll(),
      onUndo: () => this.undo(),
      onPreset: (preset) => this.goTo(preset),
      onPeek: (isOn) => this.peek(isOn),
      onHair: (id) => void this.wear(id),
      onLens: (hex) => this.putLens(hex),
      onShutter: () => this.shutter(),
      isBusy: () => this.stage?.isPainting === true,
    });
    this.ticket = new Ticket(this.parent, (id) => this.vanity?.choose(id));
    window.addEventListener("resize", this.onResize);
    this.layout();
    this.startRound();
    this.host.onProgress(1);
  }

  /** 한 번 더: 민낯으로 돌아가고 새 손님이 온다 */
  playAgain() {
    this.closeCard();
    this.makeup?.reset();
    this.vanity?.reset();
    this.hair = null;
    this.hasLens = false;
    this.startedAt = null;
    this.hasCleared = false;
    this.hasFinished = false;
    const stage = this.stage;
    if (stage) {
      stage.rearm();
      stage.style = { hair: null, lens: null };
      stage.isLocked = false;
      stage.goTo("full");
    }
    this.vanity?.showPreset("full");
    this.startRound();
  }

  /** 계속 놀기: 하던 화장을 그대로 이어 한다 */
  keepPlaying() {
    // 잠금을 먼저 푼다 — 막판 띠는 잠긴 동안 돌지 않는다
    if (this.stage) this.stage.isLocked = false;
    this.closeCard();
  }

  /** 멈춘다 */
  stop() {
    this.stopped = true;
    window.removeEventListener("resize", this.onResize);
    this.stopDemo?.();
    this.closeCard();
    this.stage?.dispose();
    this.vanity?.dispose();
    this.ticket?.dispose();
    this.frame.dispose();
    this.sounds.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  // 세운 폰: 화장대가 아래, 얼굴은 그 위. 눕힌 폰: 얼굴은 왼쪽 칸, 화장대와 주문표는 오른쪽
  private layout() {
    const { stage, vanity, ticket, parent } = this;
    if (!stage || !vanity || !ticket) return;
    const width = parent.clientWidth,
      height = Math.max(1, parent.clientHeight);
    this.isWide = width / height > WIDE_FROM;
    const byHeight = height * WIDE_STAGE,
      byWidth = width * WIDE_SHARE,
      column = Math.min(byHeight, byWidth),
      left = this.isWide ? Math.round(column) : null;
    vanity.setWide(left);
    ticket.setWide(left);
    const trayHeight = left === null ? vanity.height : 0,
      trayWidth = left === null ? 0 : width - left;
    stage.setTray(trayHeight, trayWidth);
    const head = left === null ? ticket.bottom : 0;
    stage.setHead(head);
    vanity.placeRails();
  }

  // 새 손님: 주문을 고르고, 첫 번째 바를 것을 집어 두고, 손끝 시연을 보여 준다
  private startRound() {
    const { makeup, vanity, ticket } = this;
    if (!makeup || !vanity || !ticket) return;
    const roll = Math.random(),
      order = pickOrder(this.lastOrder, roll);
    this.lastOrder = order.id;
    this.round = new Round(order);
    this.doneCount = 0;
    this.spillBefore = 0;
    this.isLate = false;
    this.demoed.clear();
    this.strokes = 0;
    const greeting = `${order.says} ${order.skip}`.trim();
    ticket.say(greeting, false);
    ticket.setRush(null);
    ticket.setLate(false);
    makeup.pick(order.steps[0].product);
    vanity.reset();
    // 화장대를 처음대로 돌린 뒤에 알린다(먼저 알리면 주문받은 색 표시가 같이 지워진다)
    this.wantTones();
    vanity.setFirst(order.steps.map((step) => step.product));
    this.showAll();
    this.demo(order.steps[0].product);
  }

  // 주문받은 색을 화장(채점)과 화장대(색 칸 표시)에 알린다
  private wantTones() {
    const { makeup, vanity, round } = this;
    if (!makeup || !vanity || !round) return;
    const hexes: Partial<Record<ProductId, string>> = {};
    makeup.wanted = {};
    for (const step of round.steps) {
      if (!step.tone) continue;
      hexes[step.product] = step.tone;
      makeup.wanted[step.product] = hexToRgb(step.tone);
    }
    vanity.setWanted(hexes);
  }

  // 그 제품을 바르는 길을 손 그림이 보여 준다: 손 뒤로 색이 남고, 밑그림이 차고, 칸이 튄다. 제품마다 처음 집었을 때 한 번만.
  // 진짜 층에는 칠하지 않는다 — 시연용 자국은 시연이 끝나면 사라진다
  private demo(id: ProductId) {
    const { stage, makeup } = this;
    this.stopDemo?.();
    // 이미 칠하고 있으면 가르칠 것이 없다 — 손 그림이 손님의 붓질 위에 겹치지 않게 그 제품은 본 것으로 친다
    if (!stage || !makeup || stage.isLocked || this.demoed.has(id)) return;
    this.demoed.add(id);
    if (stage.isPainting) return;
    const product = makeup.products.find((each) => each.id === id) ?? makeup.product,
      radius = product.radius * SCALE,
      band = bandOf(radius),
      target = makeup.target(id),
      spine = spineOf(target, GRID, band).flat(),
      path = spine.map(([x, y]) => stage.toScreen(x, y)),
      reach = radius * 1.2,
      edge = stage.toScreen(reach, 0),
      origin = stage.toScreen(0, 0),
      wide = edge.x - origin.x,
      width = Math.max(4, wide),
      paint = makeup.paint ?? PLAIN,
      color = rgba(paint, TRAIL_ALPHA);
    if (path.length < 2) return;
    this.stopDemo = showDemo(this.parent, path, {
      color,
      width,
      onProgress: (share) => {
        this.demoShare = share;
        this.showGuide();
      },
      onDone: () => this.ticket?.pop(id),
    });
  }

  // 첫 손길: 시연을 치우고, 틀에 판이 시작됐다고 알린다
  private begin() {
    this.stopDemo?.();
    this.stopDemo = null;
    this.demoShare = 0;
    if (this.startedAt !== null) return;
    this.startedAt = performance.now();
    this.bestBefore = this.host.bestScore();
    this.host.onRound();
  }

  private applied(): ProductId[] {
    const makeup = this.makeup;
    if (!makeup) return [];
    const ids = makeup.products.map((product) => product.id);
    return ids.filter((id) => makeup.isApplied(id));
  }

  // 화장대와 주문표를 지금 상태에 맞춘다
  private showAll(given?: readonly ProductId[]) {
    const { makeup, round } = this;
    if (!makeup || !round) return;
    const applied = given ?? this.applied();
    const chips = round.steps.map((step): ChipState => {
      const reading = makeup.reading(step.product);
      return {
        step,
        sides: reading.sides,
        isDone: applied.includes(step.product),
        isPicked: makeup.product.id === step.product,
        isOff: reading.isTouched && isMessy(reading),
      };
    });
    this.ticket?.show(chips);
    const done = round.done(applied);
    this.vanity?.setTally(done.length);
    this.vanity?.show(applied);
    this.showGuide();
    this.stage?.refresh();
  }

  // 지금 든 제품의 밑그림을 얼굴 위에 건다. 쿠션은 얼굴 전체라 걸지 않는다. 시연 중에는 시연이 지나간 만큼 찬 것으로 보인다
  private showGuide() {
    const { makeup, stage } = this;
    if (!makeup || !stage) return;
    const id = makeup.product.id,
      reading = makeup.reading(id),
      target = id === "base" ? null : makeup.target(id);
    const spilt = makeup.spilt(id);
    if (this.demoShare <= 0) return stage.showGuide(target, reading, spilt);
    const upTo = this.demoShare * reading.fills.length,
      fills = reading.fills.map((fill, index) => (index + 0.6 < upTo ? 1 : fill));
    stage.showGuide(target, { ...reading, fills }, []);
  }

  private afterStroke() {
    const { makeup, round, ticket } = this;
    if (!makeup || !round || !ticket) return;
    this.stopDemo?.();
    this.strokes += 1;
    // 첫 획: 칸이 튀고 소리가 난다(잘 대고 있다는 답)
    if (this.strokes === 1) ticket.pop(makeup.product.id);
    const applied = this.applied(),
      now = performance.now(),
      before = round.done(applied).length,
      hasTwisted = round.update(applied, now),
      done = round.done(applied);
    if (hasTwisted) {
      // 사정이 바뀌었다: 손님이 말을 바꾸고, 남은 것 하나가 바뀌고, 막판 시간이 흐르기 시작한다
      const { twist, skip } = round.order;
      const news = `${twist.says} ${skip}`.trim();
      ticket.say(news, true);
      this.wantTones();
      this.vanity?.setFirst(round.steps.map((step) => step.product));
      this.sounds.play("ready", 0.7);
      this.holdForNews(twist.into.product);
      this.tickRush();
    }
    this.showAll(applied);
    const isNew = before > this.doneCount;
    if (isNew) {
      const isComplete = round.isComplete(applied);
      const sound = isComplete ? "ready" : "done";
      this.sounds.play(sound);
      if (makeup.isApplied(makeup.product.id)) ticket.pop(makeup.product.id);
      if (isComplete) this.vanity?.celebrate();
    } else {
      // 같은 소리가 이어지면 지루하다 — 높이를 조금씩 바꾼다
      const pitch = 0.9 + Math.random() * 0.3;
      this.sounds.play("dab", pitch);
    }
    this.doneCount = done.length;
    const reading = makeup.reading(makeup.product.id);
    this.react(reading, isNew);
    this.guide(reading);
  }

  // 방금 그은 획에 답한다: 밑그림 밖에 묻혔으면 낮은 소리와 깜빡임, 자국이 옅은 제품은 바른 자리를 반짝인다
  private react(reading: Reading, isNew: boolean) {
    const { makeup, stage } = this;
    if (!makeup || !stage) return;
    const slipped = reading.spill - this.spillBefore;
    this.spillBefore = reading.spill;
    if (makeup.tool !== "apply") return;
    if (slipped > SLIP) {
      this.sounds.play("dab", WRONG_PITCH);
      stage.blink();
      return;
    }
    const isSubtle = SUBTLE.includes(makeup.product.id);
    if (isSubtle || isNew) stage.shine(makeup.touched);
  }

  // 사정이 바뀌는 순간: 손을 잠깐 잡아 말풍선을 보게 하고, 새로 들어온 칸을 튀긴다
  private holdForNews(added: ProductId) {
    const stage = this.stage;
    if (!stage) return;
    stage.isLocked = true;
    this.frame.after(NEWS_MS, () => {
      stage.isLocked = false;
      this.ticket?.pop(added);
      this.ticket?.markNew(added);
      this.tickRush();
    });
  }

  // 바르다 막힌 손을 돕는다: 한쪽 눈을 다 했으면 반대쪽 눈으로 넘긴다
  private guide(reading: Reading) {
    const { makeup, stage } = this;
    if (!makeup || !stage) return;
    const isLeftDone = isSideFilled(reading, 0),
      isRightDone = isSideFilled(reading, 1);
    if (stage.preset === "eye0" && isLeftDone && !isRightDone) this.goTo("eye1");
    else if (stage.preset === "eye1" && isRightDone && !isLeftDone) this.goTo("eye0");
  }

  // 막판 시간 띠를 줄여 간다. 다 바르거나 사진을 찍으면 멈춘다
  private tickRush() {
    const { round, ticket, stage } = this;
    if (!round || !ticket || !stage || this.stopped || stage.isLocked) return;
    const now = performance.now(),
      left = round.rushLeft(now);
    ticket.setRush(left);
    if (left !== null && left <= 0 && !this.isLate && round.rushLeft(now) === 0) this.runLate();
    if (left === null || left <= 0) return;
    this.frame.after(RUSH_TICK_MS, () => this.tickRush());
  }

  // 막판 시간이 다 닳았다: 손님이 한마디 하고, 띠가 끝났다고 알린다(점수는 그대로 받되 제시간 몫은 없다)
  private runLate() {
    const { round, makeup, ticket } = this;
    if (!round || !makeup || !ticket) return;
    const applied = this.applied();
    if (round.isComplete(applied)) return;
    this.isLate = true;
    ticket.say(LATE_SAYS, true);
    ticket.setLate(true);
    this.sounds.play("ready", WRONG_PITCH);
  }

  private pick() {
    const { makeup, stage } = this;
    if (!makeup || !stage) return;
    this.sounds.play("pick");
    const zone = makeup.product.zone;
    // 손으로 옮겨 둔 화면은 건드리지 않는다
    if (stage.preset !== "free") this.goTo(FOCUS[zone]);
    const id = makeup.product.id;
    this.spillBefore = makeup.reading(id).spill;
    this.showGuide();
    this.frame.after(DEMO_AFTER_MS, () => this.demo(id));
  }

  private undo() {
    if (this.stage?.isPainting) return;
    this.makeup?.undo();
    this.showAll();
    const makeup = this.makeup;
    if (makeup) this.spillBefore = makeup.reading(makeup.product.id).spill;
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
    this.showAll();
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
    this.showAll();
  }

  // 셔터: 주문받은 것을 다 발랐으면 사진을 찍고, 아니면 아직 남은 칸을 튀겨 알린다
  private shutter() {
    const { stage, makeup, round, ticket } = this;
    if (!stage || !makeup || !round || !ticket) return;
    if (stage.isLocked || stage.isPainting) return;
    const applied = this.applied();
    if (!round.isComplete(applied)) {
      const open = round.steps.find((step) => !applied.includes(step.product));
      if (open) ticket.pop(open.product);
      return;
    }
    stage.isLocked = true;
    this.stopDemo?.();
    this.sounds.play("shutter");
    this.flash();
    const now = performance.now(),
      score = round.score(applied, (id) => makeup.score(id), now);
    if (!this.hasCleared) {
      this.hasCleared = true;
      const started = this.startedAt ?? now,
        elapsed = now - started,
        seconds = recordSeconds(elapsed);
      // 이 게임은 빨리가 아니라 잘 바른 만큼 겨룬다 — 틀과 랭킹이 초 대신 점수로 견준다
      this.host.onClear({ seconds, score });
    }
    const bonus = round.rushBonus(now);
    this.frame.after(FLASH_MS, () => this.showCard(applied, score, bonus));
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

  // 완성 카드를 올린다. 다 봤으면 틀이 선물 상자를 연다
  private showCard(applied: readonly ProductId[], score: number, bonus: number) {
    const { stage, makeup, round } = this;
    if (!stage || !makeup || !round || this.stopped) return;
    this.vanity?.setShown(false);
    this.ticket?.setShown(false);
    const readings: Partial<Record<ProductId, Reading>> = {};
    for (const product of makeup.products) readings[product.id] = makeup.reading(product.id);
    const marks = round.steps.map((step) => {
      const id = step.product,
        flaw = makeup.flaw(id);
      return { product: id, score: makeup.score(id), why: whyOf(id, flaw) };
    });
    const low = Math.min(...marks.map((mark) => mark.score)),
      lowest = marks.find((mark) => mark.score === low)?.product ?? null;
    const hasAvoided = round.avoided(applied).length > 0,
      isBrowAsked = round.steps.some((step) => step.product === "brow"),
      { hair, hasLens } = this,
      { ends } = round.order,
      line = verdictOf({ readings, lowest, hasAvoided, isBrowAsked, ends, score, hair, hasLens });
    // 선물은 판마다 한 번이다. 계속 놀다가 다시 찍은 사진에서는 화장대로 돌아간다
    const isFirst = !this.hasFinished;
    this.card = openCard(this.parent, {
      before: stage.photo(true),
      after: stage.photo(false),
      score,
      steps: marks,
      best: this.bestBefore,
      bonus,
      line,
      action: isFirst ? "선물 받으러 가기" : "계속 꾸미기",
      isWide: this.isWide,
      later: (ms, run) => this.frame.after(ms, run),
      onAction: () => {
        if (!isFirst) return this.keepPlaying();
        this.hasFinished = true;
        this.host.onFinished();
      },
    });
  }

  private closeCard() {
    this.frame.clear();
    this.card?.remove();
    this.card = null;
    this.vanity?.setShown(true);
    this.ticket?.setShown(true);
    this.layout();
    this.tickRush();
  }
}

/* ─── 내부 ─────────────────────────── */

// 시험 창구(개발 빌드에만): 대신 발라 보는 스크립트가 밑그림을 따라가는 길과 읽은 값을 꺼내 본다
function openProbe(makeup: Makeup) {
  const spine = (id: ProductId) => {
    const product = makeup.products.find((each) => each.id === id) ?? makeup.product,
      radius = product.radius * SCALE,
      band = bandOf(radius),
      target = makeup.target(id);
    return spineOf(target, GRID, band);
  };
  Object.assign(window, { __ffProbe: { makeup, spine } });
}

function productsOf() {
  return productsFor(FACE.skin);
}
