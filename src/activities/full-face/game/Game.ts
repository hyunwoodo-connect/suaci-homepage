import type { GameHost } from "@/activities/game";
import { add, isLyingPhone, isPcScreen } from "@/lib/game-kit/dom";
import { GameFrame, recordSeconds } from "@/lib/game-kit/frame";
import { Sounds } from "@/lib/game-kit/sound";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";
import { say } from "@/lib/game-words";

import { ART, SOUNDS } from "./assets";
import { openCard } from "./card";
import { hexToRgb, rgba } from "./color";
import type { Spot } from "./demo";
import { showDemo } from "./demo";
import { FACE } from "./face";
import type { Reading, Target } from "./grade";
import { isMessy, isSideFilled, starsOf } from "./grade";
import { Makeup } from "./Makeup";
import { pickOrder } from "./orders";
import { Painter, lensSheet } from "./painter";
import { loadImage } from "./paper";
import type { ProductId, ZoneName } from "./products";
import { productsFor } from "./products";
import { DEADLINE_SECONDS, Round } from "./round";
import { bandOf, spineOf } from "./targets";
import { Stage } from "./Stage";
import type { ChipState } from "./Ticket";
import { Ticket } from "./Ticket";
import { Vanity } from "./Vanity";
import { verdictOf } from "./verdict";
import type { Preset } from "./view";
import { NO_FLAW, NOT_DONE, whyOf } from "./why";
import { nextEyePreset } from "./view";
import { GRADE_CELL, GRADE_H, GRADE_W, SCALE, loadFaceArt } from "./zones";

// 풀메 하고 갈게요: 손님이 오늘 약속을 말하면, 주문받은 일곱 가지를 제자리에 고르게 발라 주고 사진을 찍는다.
// 첫 손길부터 마감 시간이 흐르고, 네 가지를 바르면 사정이 한 번 바뀐다. 마감이 되면 손님은 지금 얼굴 그대로 찍고 나간다.
// 빨리가 아니라 잘 바른 만큼 점수가 난다(다 바르고 일찍 찍으면 남긴 시간이 덤이다)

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
/** 마감 시간 띠를 고치는 간격(ms) */
const TICK_MS = 200;
/** 사정이 바뀔 때 손을 잡아 두는 시간(ms) */
const NEWS_MS = 900;
/** 제품을 집고 화면이 그 자리로 옮겨 간 뒤에 손짓을 보여 준다(ms) */
const DEMO_AFTER_MS = 650;
/** 화면이 이보다 넓적하면(너비 ÷ 높이) 눕힌 폰으로 본다: 얼굴은 왼쪽 칸, 화장대는 오른쪽 */
const WIDE_FROM = 0.9;
/** 눕힌 폰에서 얼굴 칸의 너비: 높이의 이 배, 화면 너비의 이 몫을 넘지 않는다 */
const WIDE_STAGE = 0.8,
  WIDE_SHARE = 0.5;
/** PC 화면에서는 얼굴을 더 크게 본다: 화면 높이만큼, 오른쪽에는 화장대가 들어갈 폭만 남기고 그 칸은 크게 그린다(옆 단추 여덟 개가 겹치지 않는 폭이 PANEL px) */
const PC_STAGE = 1,
  PC_SHARE = 0.62,
  PC_SCALE = 1.4,
  PANEL = 450;
/** PC 화면에서 주문표가 쓰는 높이와, 그 아래 옆 단추 줄이 쓰는 높이(px, 확대하기 전). 손님의 말이 길어져도 화장대가 움직이지 않는다 */
const TICKET_TALL = 176,
  RAIL_TALL = 68;

/** 모양을 벗어난 넓이가 한 획에 이만큼(밑그림의 몫) 늘면 틀렸다고 알린다 — 곱게 그은 획에는 울리지 않을 만큼 */
const SLIP = 0.08;
/** 틀렸을 때의 소리: 톡 소리를 이만큼 낮춘다 */
const WRONG_PITCH = 0.5;
/** 마감 직전의 이만큼(초)은 띠가 붉어지고 초마다 소리가 높아지며 조여 온다 */
const TIGHT_SECONDS = 20;
/** 별이 붙고 이만큼(ms) 손이 쉬면 다음 칸이 튄다. 마지막 하나는 더 빨리 집어 준다 */
const NEXT_AFTER_MS = 2000,
  LAST_PICK_MS = 700;
/** 하나만 남았을 때 손님이 하는 재촉 */
const hurrySays = (name: string) =>
  say(
    {
      ko: "택시 왔어요! {name}만 해 주세요!",
      en: "My taxi's here! One left: {name}!",
      ja: "タクシーが来ました！あと{name}だけ！",
    },
    { name },
  );
/** 마감이 됐을 때 손님이 하는 말과, 그 말을 듣고 사진이 찍힐 때까지(ms) */
const LEAVING_SAYS = say({ ko: "저 이제 가야 해요!", en: "I have to go!", ja: "もう行かなきゃ！" }),
  LEAVE_MS = 900;
/** 찍을 만한 얼굴이 아닐 때: 마감에 손님이 하는 말(바른 것이 없을 때·죄다 삐뚤 때)과 새 판까지(ms), 일찍 찍으려는 손에게 하는 말 */
const BARE_SAYS = say({
    ko: "아직 민낯이에요! 다시 해 주세요.",
    en: "I'm still bare-faced! Start over, please.",
    ja: "まだすっぴんです！もう一度お願いします。",
  }),
  MESSY_SAYS = say({
    ko: "이대로는 못 나가요! 다시 해 주세요.",
    en: "I can't go out like this! Start over, please.",
    ja: "このままじゃ出かけられません！もう一度お願いします。",
  }),
  NOT_YET_SAYS = say({
    ko: "빨간 칸을 눌러 다시 발라 주세요.",
    en: "Tap the red ones and redo them.",
    ja: "赤いマスを押してぬり直してください。",
  }),
  BACK_MS = 2200;
/** 삐뚤게 발랐을 때 손님이 하는 말 */
const CROOKED_SAYS = say({
  ko: "삐뚤어요! 면봉으로 지워 주세요.",
  en: "It's crooked! Fix it with the swab.",
  ja: "ずれてます！綿棒で直してください。",
});
/** 한 가지를 바른 순간의 반짝 소리: 톡 소리를 높여 두 번 잇는다(높이, 앞 소리와의 간격 ms) */
const SPARKLE: readonly (readonly [number, number])[] = [
  [1.9, 110],
  [2.4, 220],
];
/** 밖에 많이 묻어 막혔을 때 손님이 하는 말(자리마다)과, 그 말을 띄워 두는 시간·다시 하기까지의 간격(ms) */
const SMUDGED = say({
  ko: "번졌어요! 면봉으로 지워 주세요.",
  en: "It smudged! Use the swab.",
  ja: "はみ出しました！綿棒で消してください。",
});
const HINT_MS = 3200,
  HINT_EVERY_MS = 5000;
/** 가는 자리는 점선 대신 이 굵기(층 px)의 띠로 보인다 */
const WASH: Partial<Record<ProductId, number>> = { brow: 20, liner: 14 };
/** 시연의 길이 밑그림 끝에서 떨어지는 칸 수(쿠션만) */
const INNER = 6;
/** 채점 표 */
const GRID = { w: GRADE_W, h: GRADE_H, cell: GRADE_CELL };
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
  // 끝 카드에서 예고한 다음 손님(새 판이 이 주문으로 시작한다)
  // 제품마다 마지막으로 본 별(바르기 전이면 없다) — 별이 붙거나 오른 순간을 알아챈다
  private readonly stars = new Map<ProductId, number>();
  // 마감이 돼 손님이 일어섰다(사진이 찍히거나 새 판이 올 때까지 손을 못 댄다)
  private isLeaving = false;
  private card: HTMLDivElement | null = null;
  private stopDemo: (() => void) | null = null;
  private readonly demoed = new Set<ProductId>();
  /** 사정이 바뀌는 동안 누른 칸 */
  private waitingChip: ProductId | null = null;
  /** 사정이 바뀌어 손을 잡아 둔 동안인가(마감·실패의 잠금과 가른다) */
  private isNews = false;
  private strokes = 0;
  private readonly hairArt = new Map<string, HTMLImageElement>();
  private hair: string | null = null;
  private hasLens = false;
  private startedAt: number | null = null;
  private doneCount = 0;
  // 한 획 전에 모양을 벗어나 있던 넓이(늘면 틀렸다고 알린다)
  private spillBefore = 0;
  // 지금 든 제품이 밖에 많이 묻어 막혀 있나, 그 안내를 마지막으로 띄운 때
  private isOff = false;
  private hintedAt = -HINT_EVERY_MS;
  // 마감 직전에 마지막으로 소리를 낸 초
  private tickedAt = 0;
  // 시연이 밑그림을 얼마나 채워 보이고 있나(0 이면 시연 중이 아니다)
  private demoShare = 0;
  // 이 화면에서 선물(랜덤박스)을 한 번이라도 열어 봤는가. 그 전에는 카드에서 바로 새 판으로 못 간다 — 하루 첫 판의 선물을 못 보고 지나치게 된다
  private hasSeenGift = false;
  private hasCleared = false;
  private hasFinished = false;
  // 이 판을 시작할 때의 내 최고 점수(끝 카드가 넘을 점수로 보여 준다)
  private bestBefore: number | undefined;
  private isWide = false;
  private stopped = false;
  private readonly onResize = () => {
    // 시연의 길은 화면 자리로 잡아 둔 것이라 화면이 바뀌면 어긋난다
    this.hush();
    this.layout();
  };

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

    this.stage = new Stage(this.canvas, this.parent, FACE, art, makeup, painter, {
      onStroke: () => this.afterStroke(),
      onFirstTouch: () => this.begin(),
      onTouch: () => this.hush(),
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
    this.ticket = new Ticket(this.parent, (id) => this.pickChip(id));
    if (process.env.NODE_ENV !== "production") openProbe(makeup, this.stage, this.vanity);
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
    this.isLeaving = false;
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
    const isLying = isLyingPhone(parent),
      byHeight = height * (isLying ? WIDE_STAGE : PC_STAGE),
      byWidth = width * (isLying ? WIDE_SHARE : PC_SHARE),
      column = Math.min(byHeight, byWidth),
      left = this.isWide ? Math.round(column) : null;
    const roomy = (width - column) / PANEL,
      scale = isLying ? 1 : Math.min(PC_SCALE, roomy);
    const deskTop = this.isWide && isPcScreen(parent) ? (TICKET_TALL + RAIL_TALL) * scale : null;
    vanity.setWide(left, scale, deskTop);
    ticket.setWide(left, scale);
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
    this.waitingChip = null;
    this.isNews = false;
    const roll = Math.random(),
      order = pickOrder(this.lastOrder, roll);
    this.lastOrder = order.id;
    this.round = new Round(order);
    this.doneCount = 0;
    this.spillBefore = 0;
    this.isLeaving = false;
    this.stars.clear();
    this.isOff = false;
    this.tickedAt = 0;
    this.demoed.clear();
    this.strokes = 0;
    const greeting = `${order.says} ${order.skip}`.trim();
    ticket.say(greeting, false);
    ticket.setRush(1);
    ticket.setSeconds(DEADLINE_SECONDS, false);
    makeup.pick(order.steps[0].product);
    this.frameFace();
    vanity.reset();
    // 화장대를 처음대로 돌린 뒤에 알린다(먼저 알리면 주문받은 색 표시가 같이 지워진다)
    this.wantTones();
    vanity.setFirst(order.steps.map((step) => step.product));
    this.showAll();
    // 지난 판에서 당겨 둔 화면이 얼굴 전체로 물러난 뒤에 보여 준다
    const first = order.steps[0].product;
    this.frame.after(DEMO_AFTER_MS, () => {
      // 그 사이 손을 댔거나 다른 것을 집었으면 가르칠 것이 없다
      if (this.strokes === 0 && makeup.product.id === first) this.demo(first);
    });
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

  // 그 제품을 바르는 길을 손 그림이 보여 준다: 손 뒤로 색이 남고, 밑그림이 차고, 칸이 튄다. 제품마다 처음 집었을 때, 손을 댈 때까지 되풀이한다.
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
      // 얼굴 전체처럼 넓은 자리는 점선에서 더 안쪽만 짚는다
      reachIn = id === "base" ? INNER : 0,
      // 화면에 보이는 쪽을 다 보여 준다(쪽마다 한 획) — 한쪽만 보이면 반대쪽을 안 바르게 된다
      strokes = spineOf(target, GRID, band).map((each) => {
        const inner = each.filter(([x, y]) => isWellInside(target, x, y, reachIn));
        return inner.map(([x, y], index) => ({ ...stage.toScreen(x, y), isStart: index === 0 }));
      }),
      path = strokes.filter((each) => each.length > 1 && this.isOnStage(each)).flat(),
      reach = radius * 1.8,
      edge = stage.toScreen(reach, 0),
      origin = stage.toScreen(0, 0),
      wide = edge.x - origin.x,
      width = Math.max(4, wide),
      paint = makeup.paint ?? PLAIN,
      color = rgba(paint, TRAIL_ALPHA);
    // 보여 줄 길이 화면에 없으면 본 것으로 치지 않는다(다음에 집을 때 보여 준다)
    if (path.length < 2) {
      this.demoed.delete(id);
      return;
    }
    this.stopDemo = showDemo(this.parent, path, {
      color,
      width,
      onProgress: (share) => {
        this.demoShare = share;
      },
      onDone: () => this.ticket?.pop(id),
    });
  }

  // 길이 화면 안에 다 보이나(한쪽 눈을 당겨 볼 때 반대쪽은 화면 밖이다)
  private isOnStage(path: readonly Spot[]): boolean {
    const { clientWidth, clientHeight } = this.parent;
    return path.every(({ x, y }) => x >= 0 && y >= 0 && x <= clientWidth && y <= clientHeight);
  }

  // 손을 댔다: 시연을 치운다
  private hush() {
    this.stopDemo?.();
    this.stopDemo = null;
    this.demoShare = 0;
  }

  // 첫 손길: 틀에 판이 시작됐다고 알리고, 마감 시간이 흐르기 시작한다
  private begin() {
    if (this.startedAt !== null) return;
    this.startedAt = performance.now();
    this.bestBefore = this.host.bestScore();
    this.host.onRound();
    this.round?.start(this.startedAt);
    this.tick();
  }

  // 그 제품에 붙은 별. 아직 안 발랐으면 null, 발랐는데 삐뚤면 0
  private starsFor(id: ProductId): number | null {
    const makeup = this.makeup;
    if (!makeup?.isApplied(id)) return null;
    const score = makeup.score(id);
    return starsOf(score);
  }

  // 삐뚤게 발랐거나 밖에 많이 묻었나(칸이 붉어지고, 누르면 그것만 다시 바른다)
  private isCrooked(id: ProductId): boolean {
    const reading = this.makeup?.reading(id);
    if (!reading?.isTouched) return false;
    return isMessy(reading) || this.starsFor(id) === 0;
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
        name: makeup.products.find((each) => each.id === step.product)?.name ?? "",
        sides: reading.sides,
        isDone: applied.includes(step.product),
        stars: this.starsFor(step.product) ?? 0,
        isPicked: makeup.product.id === step.product,
        isOff: this.isCrooked(step.product),
      };
    });
    this.ticket?.show(chips);
    const done = round.done(applied),
      // 화장대의 체크는 별이 붙은 것만(삐뚤게 바른 것에 체크가 뜨면 점수와 딴말을 한다)
      starred = applied.filter((id) => (this.starsFor(id) ?? 0) > 0);
    this.vanity?.setTally(done.length);
    this.vanity?.show(starred);
    this.showGuide();
    this.stage?.refresh();
  }

  // 지금 든 제품의 밑그림을 얼굴 위에 건다. 밖에 묻은 자리는 지워야 할 만큼 묻었을 때만 짚는다(늘 짚으면 눈이 점투성이가 된다).
  // 시연 중에는 시연이 지나간 만큼 찬 것으로 보인다
  private showGuide() {
    const { makeup, stage } = this;
    if (!makeup || !stage) return;
    const id = makeup.product.id,
      reading = makeup.reading(id),
      target = makeup.target(id),
      look = { wash: WASH[id], isOuterOnly: id === "base" };
    const spilt = isMessy(reading) ? makeup.spilt(id) : [];
    // 시연 중에도 밑그림을 미리 채워 보이지 않는다 — 채운 칸의 막이 얼굴을 덮어 화장이 이미 된 것처럼 보였다
    stage.showGuide(target, reading, spilt, look);
  }

  private afterStroke() {
    const { makeup, round, ticket } = this;
    if (!makeup || !round || !ticket) return;
    this.hush();
    this.strokes += 1;
    const id = makeup.product.id;
    // 첫 획: 칸이 튀고 소리가 난다(잘 대고 있다는 답)
    if (this.strokes === 1) ticket.pop(id);
    const applied = this.applied(),
      hasTwisted = round.update(applied),
      done = round.done(applied);
    if (hasTwisted) {
      // 사정이 바뀌었다: 손님이 말을 바꾸고, 남은 것 하나가 바뀐다
      const { twist, skip } = round.order;
      const news = `${twist.says} ${skip}`.trim();
      ticket.say(news, true);
      this.wantTones();
      this.vanity?.setFirst(round.steps.map((step) => step.product));
      this.sounds.play("ready", 0.7);
      this.holdForNews(twist.into.product);
    }
    const now = performance.now();
    // 마감에 끊긴 획은 재촉하지 않는다(일어선다는 말과 겹친다)
    if (!this.isLeaving && round.callLast(applied, now)) {
      const last = this.nextOpen(applied),
        name = makeup.products.find((each) => each.id === last)?.name ?? "…";
      const says = hurrySays(name);
      ticket.say(says, true);
      this.sounds.play("ready", 0.7);
    }
    this.showAll(applied);
    // 별이 붙었거나 올랐나(-1 은 아직 안 바른 것)
    const stars = this.starsFor(id),
      before = this.stars.get(id) ?? -1,
      isNew = stars !== null && stars > before;
    if (stars === null) this.stars.delete(id);
    else this.stars.set(id, stars);
    const reading = makeup.reading(id),
      hasSlipped = this.react(reading);
    const isComplete = done.length > this.doneCount && round.isComplete(applied);
    this.doneCount = done.length;
    if (isNew && stars > 0) {
      const sound = isComplete ? "ready" : "done";
      this.sounds.play(sound);
      this.bloom(id, stars);
    } else if (isNew) {
      // 바르긴 했는데 삐뚤다: 반짝이지 않고 낮은 소리로 한마디
      this.sounds.play("pick", WRONG_PITCH);
      ticket.hint(CROOKED_SAYS, HINT_MS);
      this.hintedAt = performance.now();
    } else if (!hasSlipped) {
      // 같은 소리가 이어지면 지루하다 — 높이를 조금씩 바꾼다
      const pitch = 0.9 + Math.random() * 0.3;
      this.sounds.play("dab", pitch);
    }
    if (isComplete) this.vanity?.celebrate();
    else if (stars && !this.hasCleared) this.pointNext();
    this.guide(reading);
    this.helpOut(reading);
  }

  // 주문한 것 가운데 아직 안 바른 첫 번째
  private nextOpen(applied: readonly ProductId[]): ProductId | null {
    const open = this.round?.steps.find((step) => !applied.includes(step.product));
    return open?.product ?? null;
  }

  // 다 바르고 손이 쉬면 다음에 할 칸을 튀긴다(손을 댈 때까지 되풀이). 하나만 남았으면 그 제품을 집어 준다
  private pointNext() {
    const { round, strokes } = this;
    if (!round) return;
    const applied = this.applied(),
      isLast = round.done(applied).length === round.steps.length - 1,
      wait = isLast ? LAST_PICK_MS : NEXT_AFTER_MS,
      held = this.makeup?.product.id;
    this.frame.after(wait, () => {
      const { stage, ticket, makeup } = this;
      // 그 사이 손을 댔거나, 다른 것을 집었거나, 되돌렸거나, 판이 끝났으면 끼어들지 않는다
      const nowApplied = this.applied(),
        isSame = this.round === round && this.strokes === strokes && makeup?.product.id === held,
        isIdle = isSame && makeup?.tool === "apply" && nowApplied.length === applied.length;
      if (!stage || !ticket || !isIdle || stage.isPainting || stage.isLocked) return;
      const next = this.nextOpen(nowApplied);
      if (!next) return;
      ticket.pop(next);
      if (isLast) this.vanity?.choose(next);
      else this.pointNext();
    });
  }

  // 한 가지에 별이 붙은 순간: 칸이 튀고, 그 자리에 별이 피고(고울수록 많이), 반짝 소리가 잇따른다
  private bloom(id: ProductId, stars: number) {
    const { makeup, stage, ticket } = this;
    if (!makeup || !stage || !ticket) return;
    const target = makeup.target(id);
    ticket.pop(id);
    const share = stars / 3;
    stage.bloom(target, share);
    for (const [pitch, wait] of SPARKLE)
      this.frame.after(wait, () => this.sounds.play("dab", pitch));
  }

  // 삐뚤거나 밖에 많이 묻은 손을 돕는다: 무엇을 하면 되는지 말해 주고 면봉 단추를 깜빡인다.
  // 면봉으로 다 지웠으면 붓을 다시 쥐여 준다
  private helpOut(reading: Reading) {
    const { makeup, ticket, vanity } = this;
    if (!makeup || !ticket || !vanity) return;
    const wasOff = this.isOff,
      now = performance.now(),
      id = makeup.product.id;
    this.isOff = this.isCrooked(id);
    if (wasOff && !this.isOff && makeup.tool === "erase") vanity.useTool("apply");
    if (!this.isOff || makeup.tool !== "apply" || now - this.hintedAt < HINT_EVERY_MS) return;
    this.hintedAt = now;
    const says = isMessy(reading) ? SMUDGED : CROOKED_SAYS;
    ticket.hint(says, HINT_MS);
    vanity.nudge("erase");
  }

  // 주문표의 칸을 눌렀다: 그 제품을 집는다. 붉은 칸이면 "이것만 다시 바르기" — 그 품목의 층만 비우고 붓을 쥐여 준다
  // (면봉을 쥐여 주면 덜 지운 채 다시 누른 손이 화장을 지우게 된다)
  private pickChip(id: ProductId) {
    const { makeup, vanity, stage, round, ticket } = this;
    if (!makeup || !vanity || !stage || !round || !ticket) return;
    // 사정이 바뀌는 동안 누른 칸은 버리지 않고 기억했다가 풀리면 집는다
    if (stage.isLocked && this.isNews) this.waitingChip = id;
    if (stage.isPainting || stage.isLocked) return;
    if (!this.isCrooked(id)) return vanity.choose(id);
    const name = makeup.products.find((each) => each.id === id)?.name ?? "";
    makeup.redo(id);
    this.stars.delete(id);
    // 길을 다시 보여 준다
    this.demoed.delete(id);
    vanity.choose(id);
    const applied = this.applied();
    this.doneCount = round.done(applied).length;
    this.hintedAt = performance.now();
    ticket.hint(`REDO · ${name}`, HINT_MS);
    this.showAll();
  }

  // 방금 그은 획에 답한다: 밑그림 밖에 묻혔으면 톡 대신 둔한 소리가 나고 밑그림이 깜빡인다. 빗나갔으면 true
  private react(reading: Reading): boolean {
    const { makeup, stage } = this;
    if (!makeup || !stage) return false;
    const slipped = reading.stray - this.spillBefore;
    this.spillBefore = reading.stray;
    if (makeup.tool !== "apply" || slipped <= SLIP) return false;
    this.sounds.play("pick", WRONG_PITCH);
    stage.blink();
    return true;
  }

  // 사정이 바뀌는 순간: 손을 잠깐 잡아 말풍선을 보게 하고, 새로 들어온 칸을 튀긴다
  private holdForNews(added: ProductId) {
    const stage = this.stage;
    if (!stage) return;
    stage.isLocked = true;
    this.isNews = true;
    this.frame.after(NEWS_MS, () => {
      this.isNews = false;
      // 그 사이 마감이 됐으면 잠근 채로 둔다
      if (!this.isLeaving) stage.isLocked = false;
      this.ticket?.pop(added);
      this.ticket?.markNew(added);
      const waiting = this.waitingChip;
      this.waitingChip = null;
      if (waiting && !this.isLeaving) this.pickChip(waiting);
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

  // 마감 시간 띠를 줄여 간다. 사진을 찍으면 멈춘다(그 뒤로 더 꾸밀 때는 시간이 없다)
  private tick() {
    const { round, ticket } = this;
    if (!round || !ticket || this.stopped || this.hasCleared || this.isLeaving) return;
    const now = performance.now(),
      left = round.timeLeft(now);
    if (left === null) return;
    ticket.setRush(left);
    this.tighten(left);
    if (left <= 0) return this.timeUp();
    this.frame.after(TICK_MS, () => this.tick());
  }

  // 마감 직전: 띠가 붉어지고 남은 초를 세며, 초마다 소리가 높아진다
  private tighten(left: number) {
    const remaining = left * DEADLINE_SECONDS,
      seconds = Math.ceil(remaining),
      isTight = seconds > 0 && seconds <= TIGHT_SECONDS;
    this.ticket?.setSeconds(seconds, isTight);
    if (!isTight || seconds === this.tickedAt) return;
    this.tickedAt = seconds;
    const pitch = 1.1 + (TIGHT_SECONDS - seconds) * 0.05;
    this.sounds.play("pick", pitch);
  }

  // 마감: 손님이 일어선다. 긋던 획은 그 자리에서 맺고, 지금 얼굴 그대로 사진이 찍힌다
  private timeUp() {
    const { stage, ticket } = this;
    if (!stage || !ticket) return;
    this.isLeaving = true;
    stage.letGo();
    stage.isLocked = true;
    this.hush();
    ticket.say(LEAVING_SAYS, true);
    this.sounds.play("ready", WRONG_PITCH);
    this.frame.after(LEAVE_MS, () => this.shoot());
  }

  private pick() {
    const { makeup, stage } = this;
    if (!makeup || !stage) return;
    this.sounds.play("pick");
    const zone = makeup.product.zone;
    this.frameFace();
    // 손으로 옮겨 둔 화면은 건드리지 않는다
    if (stage.preset !== "free") this.goTo(FOCUS[zone]);
    const id = makeup.product.id,
      held = makeup.reading(id);
    // 한쪽 눈만 발라 둔 제품이면 덜 바른 쪽을 보여 준다
    this.guide(held);
    this.isOff = held.isTouched && isMessy(held);
    this.spillBefore = held.stray;
    this.showGuide();
    this.frame.after(DEMO_AFTER_MS, () => this.demo(id));
  }

  // 쿠션을 들었으면 얼굴 둘레가 다 들어오게 물러나 잡는다(세운 폰에서는 양 볼 끝의 점선이 잘린다)
  private frameFace() {
    const { stage, makeup } = this;
    if (!stage || !makeup) return;
    stage.isRoomy = makeup.product.id === "base";
    if (stage.preset === "full") stage.goTo("full");
  }

  private undo() {
    if (this.stage?.isPainting) return;
    this.makeup?.undo();
    this.showAll();
    const makeup = this.makeup;
    if (makeup) this.spillBefore = makeup.reading(makeup.product.id).stray;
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

  // 셔터: 주문받은 것을 다 발랐으면 마감 전에 일찍 찍는다. 아니면 아직 남은 칸을 튀겨 알린다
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
    const marks = round.marks(applied, (id) => makeup.score(id));
    if (round.canShoot(marks)) return this.shoot();
    // 다 덮긴 했는데 죄다 삐뚤다: 붉은 칸을 짚는다
    ticket.hint(NOT_YET_SAYS, HINT_MS);
    for (const step of round.steps) if (this.isCrooked(step.product)) ticket.pop(step.product);
  }

  // 사진을 찍는다: 지금 얼굴 그대로(안 바른 것은 0점). 찍을 만한 얼굴이 아니면 판을 깨지 못하고 새 손님으로 돌아간다
  private shoot() {
    const { stage, makeup, round, ticket } = this;
    if (!stage || !makeup || !round || !ticket || this.stopped) return;
    const applied = this.applied(),
      marks = round.finished(applied, (id) => makeup.score(id));
    stage.isLocked = true;
    this.hush();
    if (!round.canShoot(marks)) {
      const says = applied.length === 0 ? BARE_SAYS : MESSY_SAYS;
      ticket.say(says, true);
      this.sounds.play("dab", WRONG_PITCH);
      this.frame.after(BACK_MS, () => this.playAgain());
      return;
    }
    this.sounds.play("shutter");
    this.flash();
    const now = performance.now();
    round.shoot(now);
    const offTone = applied.filter((id) => makeup.isOffTone(id)).length,
      score = round.score(applied, (id) => makeup.score(id), now, offTone);
    if (!this.hasCleared) {
      this.hasCleared = true;
      const started = this.startedAt ?? now,
        elapsed = now - started,
        seconds = recordSeconds(elapsed);
      // 이 게임은 빨리가 아니라 잘 바른 만큼 겨룬다 — 틀과 랭킹이 초 대신 점수로 견준다
      this.host.onClear({ seconds, score });
    }
    const bonus = round.timeBonus(applied, now);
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
    const marks = round.marks(applied, (id) => makeup.score(id));
    const steps = round.steps.map((step, index) => {
      const id = step.product,
        name = makeup.products.find((each) => each.id === id)?.name ?? "";
      const points = marks[index];
      // 마감에 찍혀 손도 못 댄 것은 0점이다. 바르다 만 것은 칠한 만큼 받고 어디가 비었는지 말한다
      if (points === 0) return { product: id, score: 0, why: `${name}: ${NOT_DONE}` };
      const flaw = makeup.flaw(id),
        said = whyOf(id, name, flaw),
        // 흠이 없는 판도 다음에 올릴 데를 짚는다(다 만점이면 칭찬만)
        why = said === NO_FLAW && points < 100 ? `${name} ${points}` : said;
      return { product: id, score: points, why };
    });
    const hasAvoided = round.avoided(applied).length > 0,
      line = verdictOf(score, hasAvoided);
    // 선물은 판마다 한 번이다. 계속 놀다가 다시 찍은 사진에서는 화장대로 돌아간다
    const isFirst = !this.hasFinished;
    this.card = openCard(this.parent, {
      before: stage.photo(true),
      after: stage.photo(false),
      score,
      steps,
      best: this.bestBefore,
      bonus,
      line,
      action: isFirst ? "NEXT" : "KEEP PLAYING",
      canRetry: this.hasSeenGift,
      onRetry: () => this.playAgain(),
      isWide: this.isWide,
      later: (ms, run) => this.frame.after(ms, run),
      onAction: () => {
        if (!isFirst) return this.keepPlaying();
        this.hasFinished = true;
        this.hasSeenGift = true;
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
    // 사진을 찍은 뒤로 더 꾸밀 때는 시간을 재지 않는다
    if (this.hasCleared) this.ticket?.setRush(null);
  }
}

/* ─── 내부 ─────────────────────────── */

// 그 점(층 px)이 밑그림 안쪽인가(위아래·양옆 reach 칸까지) — 시연의 손끝이 점선 밖에서 시작하지 않게 한다
function isWellInside(target: Target, x: number, y: number, reach: number): boolean {
  const across = x / GRADE_CELL,
    down = y / GRADE_CELL,
    column = Math.floor(across),
    row = Math.floor(down);
  const around = [
    [0, 0],
    [reach, 0],
    [-reach, 0],
    [0, reach],
    [0, -reach],
  ];
  return around.every(([dx, dy]) => target.part[(row + dy) * GRADE_W + column + dx] > 0);
}

// 시험 창구(개발 빌드에만): 대신 발라 보는 스크립트가 밑그림을 따라가는 길과 읽은 값을 꺼내 보고,
// 주문에 없는 제품도 집어 보고, 층의 점이 화면 어디인지 묻는다
function openProbe(makeup: Makeup, stage: Stage, vanity: Vanity) {
  const spine = (id: ProductId) => {
    const product = makeup.products.find((each) => each.id === id) ?? makeup.product,
      radius = product.radius * SCALE,
      band = bandOf(radius),
      target = makeup.target(id);
    return spineOf(target, GRID, band);
  };
  const choose = (id: ProductId) => vanity.choose(id),
    toScreen = (x: number, y: number) => stage.toScreen(x, y);
  Object.assign(window, { __ffProbe: { makeup, spine, choose, toScreen } });
}

function productsOf() {
  return productsFor(FACE.skin);
}
