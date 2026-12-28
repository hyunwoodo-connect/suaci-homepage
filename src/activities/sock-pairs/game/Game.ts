import type { GameHost } from "@/activities/game";
import { recordLine, recordText } from "@/lib/game-labels";
import { GameFrame, recordSeconds } from "@/lib/game-kit/frame";
import { MUTED_KEY } from "@/lib/game-kit/sound";
import { LIME, REDUCED_MOTION } from "@/lib/game-kit/theme";

import { ENDING_NOTE, LOAD_WORDS, MISSED_WORDS, SWAP_WORD, SWIPE_WORD, TIP } from "./copy";
import type { Probe } from "./debug";
import { devSeed, exposeProbe } from "./debug";
import type { SockKind } from "./kinds";
import { GOAL, seeded } from "./kinds";
import type { Box, Layout } from "./layout";
import { cellBox, closingBoxes, isInside, layoutFor, slotBox } from "./layout";
import {
  paintCard,
  paintCat,
  paintDrawer,
  paintDrawerFront,
  paintFinger,
  paintHint,
  paintPaw,
  paintRest,
  paintRule,
  paintSock,
  paintWord,
} from "./paint";
import type { Card, RoundEvent } from "./round";
import { CAT_LIMIT, Round } from "./round";

// 화면: 판정(round)이 알린 일을 도형으로 그리고, 손짓을 판정에 넘긴다. 시계·끝 화면·나가기는 틀의 것(game-kit)을 쓴다

/** 양말이 뒤집히는 데 걸리는 시간(ms) */
const FLIP_MS = 130;
/** 맞춘 켤레가 서랍으로 날아가는 시간(ms) */
const FLY_MS = 360;
/** 맞춘 둘을 열린 채로 잠깐 보여 주는 시간(ms) — 맞았다는 것을 눈으로 본 뒤에 날아간다 */
const LINGER_MS = 150;
/** 말 한 줄이 떠 있는 시간(ms) */
const WORD_MS = 1300;
/** 놓쳤을 때 양말이 떠는 시간(ms) */
const SHAKE_MS = 320;
/** 놓친 짝이 들썩이는 시간(ms) */
const HOP_MS = 460;
/** 고양이가 두 장의 자리를 바꾸는 시간(ms) */
const SWAP_MS = 520;
/** 고양이 앞발이 서랍까지 뻗는 시간(ms) — 그 뒤에 양말이 끌려 나온다 */
const PAW_MS = 260;
/** 고양이가 올 때 규칙 그림(✕ 셋 → 서랍에서 한 켤레)이 떠 있는 시간(ms) */
const RULE_MS = 3600;
/** 시작 시연(손가락이 두 장을 톡톡)의 한 바퀴(ms) */
const DEMO_MS = 1900;
/** 끝 장면(깬 뒤 ms): 큰 서랍이 가운데로 → 닫힌다 → 눕는다 → 끝 화면 → 랜덤박스 */
const GROW_AT_MS = 560;
const GROW_MS = 380;
const SHUT_AT_MS = 1050;
const SHUT_MS = 480;
const REST_AT_MS = 1600;
const REST_MS = 460;
const ENDING_AT_MS = 3100;
const FINISH_AFTER_MS = 2300;
/** 끝 장면을 눌러 넘길 수 있게 되는 때(깬 뒤 ms) — 마지막 양말을 누르던 손이 그대로 넘기지 않게 */
const SKIP_FROM_MS = 1000;
const FINISH_AFTER_SKIP_MS = 1200;
/** 아래 안전 영역만큼 판을 띄운다(px) — 홈 막대에 맨 아랫줄이 걸리지 않게 */
const SAFE_BOTTOM = 14;

/** 양말 한 장의 움직임 */
interface Look {
  turn: number;
  bornAt: number;
  shakeUntil: number;
  /** 놓친 짝으로 들썩이기 시작한 때 */
  hopAt: number;
  /** 고양이가 옮기는 중이면 떠난 자리와 떠난 때, 휘는 쪽(±1) */
  slideFrom: Box | null;
  slideAt: number;
  bend: number;
}

/** 서랍과 판 사이를 날아가는 양말 */
interface Ghost {
  kind: SockKind;
  from: Box;
  to: Box;
  since: number;
  /** 서랍에 닿을 때까지 비워 둘 서랍 칸(판으로 나오는 양말이면 -1) */
  slot: number;
}

/** 한 게임 */
export class Game {
  private readonly ctx: CanvasRenderingContext2D | null;
  private readonly frame: GameFrame;
  private readonly countEl: HTMLElement;
  private readonly font: string;
  private readonly hideProbe: () => void;
  private readonly looks = new Map<number, Look>();
  private ghosts: Ghost[] = [];
  /** 방금 맞아 열린 채로 잠깐 남는 양말 */
  private lingers: { box: Box; kind: SockKind; until: number }[] = [];
  private round: Round;
  private layout: Layout = layoutFor(1, 1);
  private word: { text: string; since: number } | null = null;
  /** 끝 화면에 띄울 기록(깬 뒤에만) */
  private result: { title: string; extra: string } | null = null;
  private isEndingShown = false;
  private missed = 0;
  private swaps = 0;
  private ruleSince = -Infinity;
  /** 고양이 앞발이 뻗기 시작한 때와 닿을 곳(서랍 칸이나 바꾸는 두 장의 사이) */
  private paw: { since: number; to: { x: number; y: number }; ms: number } | null = null;
  private isGoalOn = true;
  private startedAt: number | null = null;
  private clearedAt: number | null = null;
  private catSince = 0;
  private alertAt = -Infinity;
  private lastFrame = 0;
  private raf = 0;

  private readonly onResize = () => this.resize();
  private readonly onPointerDown = (e: PointerEvent) => this.press(e);

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly host: GameHost,
  ) {
    this.ctx = canvas.getContext("2d");
    this.font = getComputedStyle(canvas).fontFamily;
    const parent = canvas.parentElement ?? document.body,
      isMuted = readMuted();
    // 소리는 에셋 단계에서 붙는다 — 그때까지 소리 단추는 눌려도 할 일이 없다
    this.frame = new GameFrame(parent, TIP, isMuted, {
      onLeave: () => host.onLeave(),
      onMute: () => {},
    });
    this.countEl = document.createElement("span");
    this.countEl.style.fontSize = "15px";
    this.countEl.style.fontWeight = "600";
    this.frame.pill.prepend(this.countEl);
    this.round = this.newRound();
    this.hideProbe = exposeProbe(() => this.probe());

    window.addEventListener("resize", this.onResize);
    canvas.addEventListener("pointerdown", this.onPointerDown);
    this.resize();
    this.reset(true);
    this.raf = requestAnimationFrame((time) => this.tick(time));
    host.onProgress(1);
  }

  /** 한 번 더: 목표가 처음으로 */
  playAgain() {
    this.round = this.newRound();
    this.reset(true);
  }

  /** 박스를 닫고 계속 논다(시계도 기록도 없이) */
  keepPlaying() {
    this.round = this.newRound();
    this.reset(false);
  }

  /** 멈추고 치운다 */
  stop() {
    cancelAnimationFrame(this.raf);
    window.removeEventListener("resize", this.onResize);
    this.canvas.removeEventListener("pointerdown", this.onPointerDown);
    this.hideProbe();
    this.frame.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  private newRound(): Round {
    const roll = Math.random() * 4294967296,
      seed = devSeed() ?? Math.floor(roll),
      rng = seeded(seed);
    return new Round(rng);
  }

  private reset(isGoalOn: boolean) {
    this.isGoalOn = isGoalOn;
    this.startedAt = null;
    this.clearedAt = null;
    this.word = null;
    this.result = null;
    this.isEndingShown = false;
    this.missed = 0;
    this.swaps = 0;
    this.ruleSince = -Infinity;
    this.paw = null;
    this.ghosts = [];
    this.lingers = [];
    this.looks.clear();
    this.frame.clear();
    this.frame.showTip(true);
    const clock = isGoalOn ? 0 : null;
    this.frame.setClock(clock);
    this.countEl.style.display = isGoalOn ? "block" : "none";
    this.showCount();
  }

  private showCount() {
    this.countEl.textContent = `${this.round.count}/${GOAL}`;
  }

  private resize() {
    const { canvas, ctx } = this,
      width = canvas.clientWidth,
      height = canvas.clientHeight,
      ratio = Math.min(window.devicePixelRatio || 1, 3);
    const pixelsWide = width * ratio,
      pixelsHigh = height * ratio;
    canvas.width = Math.round(pixelsWide);
    canvas.height = Math.round(pixelsHigh);
    ctx?.setTransform(ratio, 0, 0, ratio, 0, 0);
    this.layout = layoutFor(width, height, SAFE_BOTTOM);
    // 안내 한 줄은 서랍과 양말 사이 띠에 둔다 — 아래에 두면 맨 아랫줄 양말을 가린다
    this.frame.tip.style.bottom = "auto";
    this.frame.tip.style.top = `${this.layout.stripY - 22}px`;
    this.frame.tip.style.padding = "10px 18px";
    this.frame.tip.style.fontSize = "15px";
  }

  private press(e: PointerEvent) {
    const now = performance.now();
    if (this.clearedAt !== null) {
      const sinceClear = now - this.clearedAt;
      this.skip(sinceClear);
      return;
    }
    const box = this.canvas.getBoundingClientRect(),
      x = e.clientX - box.left,
      y = e.clientY - box.top,
      card = this.cardAt(x, y, now);
    if (!card) return;
    const wasUp = card.isUp,
      events = this.round.tap(card.id, now),
      hasFlipped = events.some((event) => event.type === "flip");
    if (hasFlipped && this.startedAt === null) {
      this.startedAt = now;
      this.frame.showTip(false);
      // 시계는 첫 양말을 뒤집은 때부터 — 그때 틀에 판이 시작됐다고 알린다
      if (this.isGoalOn) this.host.onRound();
    }
    // 이미 열린 양말을 누르면 살짝 떨어 '벌써 열렸다'고 답한다
    if (wasUp && events.length === 0) this.lookOf(card.id).shakeUntil = now + SHAKE_MS / 2;
    this.handle(events, now);
  }

  // 누른 자리는 양말이 지금 그려진 곳으로 찾는다 — 고양이가 옮기는 중에도 보이는 것이 눌린다
  private cardAt(x: number, y: number, now: number): Card | undefined {
    for (const card of this.round.cards.values()) {
      const box = this.boxOf(card, now);
      if (isInside(box, x, y)) return card;
    }
    return undefined;
  }

  private boxOf(card: Card, now: number): Box {
    const box = cellBox(this.layout, card.cell),
      look = this.lookOf(card.id),
      from = look.slideFrom,
      age = (now - look.slideAt) / SWAP_MS;
    if (!from || age >= 1 || REDUCED_MOTION) return box;
    const t = easeInOut(age),
      halfTurn = t * Math.PI,
      // 둘이 서로 다른 쪽으로 휘어 지나가 겹치지 않는다
      arc = Math.sin(halfTurn) * box.w * 0.22 * look.bend;
    return {
      x: from.x + (box.x - from.x) * t + arc,
      y: from.y + (box.y - from.y) * t + arc,
      w: box.w,
      h: box.h,
    };
  }

  private lookOf(id: number): Look {
    let look = this.looks.get(id);
    if (!look) {
      look = {
        turn: 0,
        bornAt: -Infinity,
        shakeUntil: 0,
        hopAt: -Infinity,
        slideFrom: null,
        slideAt: 0,
        bend: 1,
      };
      this.looks.set(id, look);
    }
    return look;
  }

  private handle(events: RoundEvent[], now: number) {
    for (const event of events) this.show(event, now);
  }

  private show(event: RoundEvent, now: number) {
    switch (event.type) {
      case "match":
        this.stow(event.a, event.b, event.kind, now);
        break;
      case "miss":
        if (event.isMissed) this.scold(event.a, event.b, event.mate, now);
        break;
      case "swap":
        this.trade(event.a, event.b, now);
        break;
      case "blocked":
        this.alertAt = now;
        break;
      case "load":
        this.drop(event.ids, now);
        this.announce(event.index, now);
        break;
      case "cat":
        this.catSince = now;
        this.ruleSince = now;
        break;
      case "swipe":
        this.scatter(event.kind, event.ids, event.count, now);
        break;
      case "clear":
        this.clear(now);
        break;
      default:
        break;
    }
  }

  private stow(a: Card, b: Card, kind: SockKind, now: number) {
    const slot = this.round.count - 1;
    this.fly(a, kind, slot, now);
    this.fly(b, kind, slot, now);
    this.looks.delete(a.id);
    this.looks.delete(b.id);
    this.showCount();
  }

  private announce(load: number, now: number) {
    const word = LOAD_WORDS[load - 1];
    this.say(word, now);
  }

  private fly(card: Card, kind: SockKind, slot: number, now: number) {
    const from = cellBox(this.layout, card.cell),
      to = slotBox(this.layout, slot),
      since = now + LINGER_MS;
    this.lingers.push({ box: from, kind, until: since });
    this.ghosts.push({ kind, from, to, since, slot });
  }

  private scold(a: number, b: number, mate: number | null, now: number) {
    this.lookOf(a).shakeUntil = now + SHAKE_MS;
    this.lookOf(b).shakeUntil = now + SHAKE_MS;
    // 왜 틀렸는지: 아까 본 짝이 '나 여기 있었는데' 하고 한 번 들썩인다
    if (mate !== null) this.lookOf(mate).hopAt = now + SHAKE_MS / 2;
    this.alertAt = now;
    const turn = this.missed % MISSED_WORDS.length;
    this.say(MISSED_WORDS[turn], now);
    this.missed += 1;
  }

  private drop(ids: number[], now: number) {
    ids.forEach((id, order) => {
      this.lookOf(id).bornAt = now + order * 35;
    });
  }

  // 고양이가 앞발을 서랍까지 뻗고, 그 켤레가 끌려 나와 판으로 날아간다
  private scatter(kind: SockKind, ids: number[], slot: number, now: number) {
    const from = slotBox(this.layout, slot),
      to = { x: from.x + from.w / 2, y: from.y + from.h / 2 };
    this.paw = { since: now, to, ms: PAW_MS };
    for (const id of ids) {
      const card = this.round.cards.get(id);
      if (!card) continue;
      const cell = cellBox(this.layout, card.cell),
        since = now + PAW_MS;
      this.ghosts.push({ kind, from, to: cell, since, slot: -1 });
      this.lookOf(id).bornAt = since + FLY_MS;
    }
    this.showCount();
    this.say(SWIPE_WORD, now);
  }

  // 고양이가 두 장의 자리를 바꾼다: 둘이 서로 휘어 지나가고, 앞발이 그 사이로 나왔다 들어간다
  private trade(a: number, b: number, now: number) {
    const first = this.round.cards.get(a),
      second = this.round.cards.get(b);
    if (!first || !second) return;
    const toFirst = cellBox(this.layout, first.cell),
      toSecond = cellBox(this.layout, second.cell),
      since = now + LINGER_MS;
    this.slide(a, toSecond, since, 1);
    this.slide(b, toFirst, since, -1);
    const to = {
      x: (toFirst.x + toSecond.x + toFirst.w) / 2,
      y: (toFirst.y + toSecond.y + toFirst.h) / 2,
    };
    this.paw = { since, to, ms: SWAP_MS / 2 };
    this.alertAt = now;
    if (this.swaps === 0) this.say(SWAP_WORD, now);
    this.swaps += 1;
  }

  private slide(id: number, from: Box, since: number, bend: number) {
    const look = this.lookOf(id);
    look.slideFrom = from;
    look.slideAt = since;
    look.bend = bend;
  }

  private say(text: string, now: number) {
    this.word = { text, since: now };
  }

  private clear(now: number) {
    this.clearedAt = now;
    if (!this.isGoalOn) {
      this.frame.after(SHUT_AT_MS, () => this.keepPlaying());
      return;
    }
    const started = this.startedAt ?? now,
      elapsed = now - started,
      seconds = recordSeconds(elapsed),
      // 최고 기록은 onClear 가 이번 기록을 적기 전에 읽어 둔다
      before = this.host.best();
    this.frame.setClock(seconds);
    this.host.onClear({ seconds });
    const title = recordText(seconds),
      extra = recordLine(seconds, before) ?? "";
    this.result = { title, extra };
    this.frame.after(ENDING_AT_MS, () => this.showEnding(FINISH_AFTER_MS));
  }

  private showEnding(finishAfter: number) {
    const result = this.result;
    if (!result || this.isEndingShown) return;
    this.isEndingShown = true;
    this.frame.showEnding(ENDING_NOTE, result.title, 36, result.extra);
    this.frame.after(finishAfter, () => this.host.onFinished());
  }

  // 손이 급한 사람은 끝 장면을 눌러 넘긴다 — 깬 직후의 누름은 마지막 양말을 누르던 손이라 받지 않는다
  private skip(sinceClear: number) {
    if (sinceClear < SKIP_FROM_MS) return;
    this.showEnding(FINISH_AFTER_SKIP_MS);
  }

  private tick(time: number) {
    this.raf = requestAnimationFrame((next) => this.tick(next));
    const now = performance.now(),
      passed = time - this.lastFrame,
      step = Math.min(passed, 100);
    this.lastFrame = time;
    const settled = this.round.settle(now);
    this.handle(settled, now);
    if (this.isGoalOn && this.startedAt !== null && this.clearedAt === null) {
      const seconds = (now - this.startedAt) / 1000;
      this.frame.setClock(seconds);
    }
    this.draw(now, step);
  }

  private draw(now: number, step: number) {
    const { ctx, layout } = this;
    if (!ctx) return;
    ctx.fillStyle = LIME;
    ctx.fillRect(0, 0, this.canvas.clientWidth, this.canvas.clientHeight);
    const sinceClear = this.clearedAt === null || !this.isGoalOn ? -1 : now - this.clearedAt;
    if (sinceClear >= GROW_AT_MS) {
      this.drawClosing(ctx, sinceClear);
      return;
    }
    this.drawDrawer(ctx);
    if (this.round.isCatHere) this.drawCat(ctx, now);
    const cards = [...this.round.cards.values()],
      moving = cards.filter((card) => this.isSliding(card.id, now)),
      still = cards.filter((card) => !moving.includes(card));
    for (const card of still) this.drawCard(ctx, card, now, step);
    this.lingers = this.lingers.filter((linger) => now < linger.until);
    for (const linger of this.lingers) paintCard(ctx, linger.box, 1, linger.kind);
    this.drawPaw(ctx, now);
    // 옮겨지는 두 장은 맨 위에, 고리를 둘러 눈이 따라가게 한다
    for (const card of moving) {
      this.drawCard(ctx, card, now, step);
      const box = this.boxOf(card, now),
        ring = shrunk(box, 0.07);
      paintHint(ctx, ring, 0);
    }
    this.drawDemo(ctx, now);
    this.drawGhosts(ctx, now);
    const word = this.word,
      ruleAge = (now - this.ruleSince) / RULE_MS;
    if (ruleAge < 1) {
      const left = (1 - ruleAge) * 6,
        fade = Math.min(1, left),
        shown = REDUCED_MOTION ? 1 : ruleAge * 3,
        x = this.canvas.clientWidth / 2;
      paintRule(ctx, x, layout.stripY, shown, fade);
    } else if (word && now - word.since < WORD_MS) {
      const age = (now - word.since) / WORD_MS,
        left = (1 - age) * 4,
        fade = Math.min(1, left),
        x = this.canvas.clientWidth / 2;
      paintWord(ctx, word.text, x, layout.stripY, fade, this.font);
    }
  }

  private isSliding(id: number, now: number): boolean {
    const look = this.lookOf(id);
    return look.slideFrom !== null && now >= look.slideAt && now - look.slideAt < SWAP_MS;
  }

  private drawPaw(ctx: CanvasRenderingContext2D, now: number) {
    const paw = this.paw;
    if (!paw || REDUCED_MOTION) return;
    // 뻗었다가(ms) 같은 시간만큼 걸려 거둔다
    const age = (now - paw.since) / paw.ms;
    if (age < 0 || age >= 2) return;
    const out = age < 1 ? easeOut(age) : 2 - age,
      { cat } = this.layout;
    paintPaw(ctx, cat, paw.to, out);
  }

  // 끝 장면: 큰 서랍이 화면 가운데로 나와 닫히고, 그 아래 침대에 풀썩 눕는다
  private drawClosing(ctx: CanvasRenderingContext2D, sinceClear: number) {
    const width = this.canvas.clientWidth,
      height = this.canvas.clientHeight,
      { drawer, slots, bed } = closingBoxes(width, height),
      growAge = (sinceClear - GROW_AT_MS) / GROW_MS,
      restAge = (sinceClear - REST_AT_MS) / REST_MS,
      dozeAge = (sinceClear - REST_AT_MS - REST_MS) / 900,
      grown = clamp(growAge),
      shutAge = (sinceClear - SHUT_AT_MS) / SHUT_MS,
      shutting = clamp(shutAge),
      resting = clamp(restAge),
      doze = clamp(dozeAge),
      grow = REDUCED_MOTION ? 1 : easeOut(grown),
      shut = REDUCED_MOTION ? Math.ceil(shutting) : easeOut(shutting),
      flop = REDUCED_MOTION ? Math.ceil(resting) : easeIn(resting),
      centerX = drawer.x + drawer.w / 2,
      centerY = drawer.y + drawer.h / 2,
      scale = 0.7 + grow * 0.3,
      // 서랍이 쾅 닫히는 순간 한 번 움찔한다
      isSlamming = shutAge >= 1 && shutAge < 1.5 && !REDUCED_MOTION,
      jolt = shutAge * 40,
      slam = isSlamming ? Math.sin(jolt) * 3 : 0,
      slammedY = centerY + slam,
      fadeIn = grown * 2;
    ctx.save();
    ctx.globalAlpha = Math.min(1, fadeIn);
    ctx.translate(centerX, slammedY);
    ctx.scale(scale, scale);
    ctx.translate(-centerX, -centerY);
    paintDrawer(ctx, drawer, slots);
    this.round.drawer.forEach((kind, index) => {
      const box = shrunk(slots[index], 0.16);
      paintSock(ctx, kind, box, LIME, "transparent");
    });
    if (shut > 0) paintDrawerFront(ctx, drawer, shut);
    ctx.restore();
    if (resting <= 0) return;
    const last = this.round.drawer.at(-1) ?? "stripes";
    paintRest(ctx, bed, flop, doze, last);
  }

  private drawDrawer(ctx: CanvasRenderingContext2D) {
    const { layout } = this,
      slots = Array.from({ length: GOAL }, (_, index) => slotBox(layout, index)),
      flying = new Set(this.ghosts.map((ghost) => ghost.slot));
    paintDrawer(ctx, layout.drawer, slots);
    this.round.drawer.forEach((kind, index) => {
      if (flying.has(index)) return;
      const box = shrunk(slots[index], 0.16);
      paintSock(ctx, kind, box, LIME, "transparent");
    });
  }

  private drawCat(ctx: CanvasRenderingContext2D, now: number) {
    const { layout } = this,
      sinceCat = (now - this.catSince) / 400,
      arrive = clamp(sinceCat),
      slide = REDUCED_MOTION ? 0 : (1 - easeOut(arrive)) * layout.cat.r * 4,
      sinceAlert = (now - this.alertAt) / 500,
      startle = REDUCED_MOTION ? 0 : 1 - clamp(sinceAlert),
      resting = this.round.catStrikes / CAT_LIMIT,
      alert = Math.max(resting, startle),
      cat = { x: layout.cat.x + slide, y: layout.cat.y, r: layout.cat.r };
    paintCat(ctx, cat, this.round.catStrikes, CAT_LIMIT, alert);
  }

  private drawCard(ctx: CanvasRenderingContext2D, card: Card, now: number, step: number) {
    const look = this.lookOf(card.id),
      target = card.isUp ? 1 : 0,
      move = REDUCED_MOTION ? 1 : step / FLIP_MS,
      delta = target - look.turn,
      far = Math.abs(delta),
      moved = Math.min(far, move);
    look.turn += Math.sign(delta) * moved;
    if (now < look.bornAt) return;
    const box = this.boxOf(card, now),
      sinceBorn = (now - look.bornAt) / 260,
      born = clamp(sinceBorn),
      fall = REDUCED_MOTION ? 0 : (1 - easeOut(born)) * -40,
      shaking = now < look.shakeUntil && !REDUCED_MOTION,
      swing = now / 18,
      wobble = shaking ? Math.sin(swing) * 4 : 0,
      hopAge = (now - look.hopAt) / HOP_MS,
      isHopping = hopAge >= 0 && hopAge < 1,
      hopTurn = hopAge * Math.PI,
      hop = isHopping && !REDUCED_MOTION ? Math.sin(hopTurn) * box.h * 0.16 : 0,
      placed: Box = { x: box.x + wobble, y: box.y + fall - hop, w: box.w, h: box.h };
    ctx.globalAlpha = born;
    paintCard(ctx, placed, look.turn, card.kind);
    ctx.globalAlpha = 1;
    if (!isHopping) return;
    const ring = shrunk(placed, 0.07);
    paintHint(ctx, ring, hopAge);
  }

  // 첫 짝을 맞추기 전까지만 손가락이 시연한다: 시작 전에는 맨 아래 두 장을 차례로 톡, 톡. 한 장을 열었으면 다음 한 장을 톡
  private drawDemo(ctx: CanvasRenderingContext2D, now: number) {
    if (!this.isGoalOn || this.round.count > 0 || this.round.isCatHere) return;
    const down = [...this.round.cards.values()]
      .filter((card) => !card.isUp)
      .sort((one, other) => one.cell - other.cell);
    if (down.length < 2) return;
    const isFresh = this.startedAt === null,
      phase = REDUCED_MOTION ? 0.3 : (now % DEMO_MS) / DEMO_MS,
      // 한 바퀴: 첫 장으로 가서 톡(0.1~0.3) → 둘째 장으로 옮겨 톡(0.5~0.7) → 쉰다
      isSecond = isFresh && phase >= 0.4,
      local = isSecond ? phase - 0.4 : phase,
      press = pressAt(local),
      [here, there] = isSecond ? [down[1], down[0]] : down,
      target = cellBox(this.layout, here.cell),
      other = cellBox(this.layout, there.cell),
      travel = isFresh && !REDUCED_MOTION ? glideAt(phase, isSecond) : 0,
      size = this.layout.cell * 0.5,
      tip = {
        x: target.x + target.w * 0.5 + (other.x - target.x) * travel,
        y: target.y + target.h * 0.56 + (other.y - target.y) * travel,
      };
    paintFinger(ctx, tip, size, press);
  }

  private drawGhosts(ctx: CanvasRenderingContext2D, now: number) {
    this.ghosts = this.ghosts.filter((ghost) => now - ghost.since < FLY_MS);
    for (const ghost of this.ghosts) {
      if (now < ghost.since) continue;
      const age = (now - ghost.since) / FLY_MS,
        t = REDUCED_MOTION ? 1 : easeOut(age),
        from = shrunk(ghost.from, 0.2),
        to = shrunk(ghost.to, 0.16),
        box: Box = {
          x: from.x + (to.x - from.x) * t,
          y: from.y + (to.y - from.y) * t,
          w: from.w + (to.w - from.w) * t,
          h: from.h + (to.h - from.h) * t,
        };
      paintSock(ctx, ghost.kind, box);
    }
  }

  private probe(): Probe {
    const rect = this.canvas.getBoundingClientRect(),
      now = performance.now();
    const cards = [...this.round.cards.values()].map((card) => {
      const box = this.boxOf(card, now);
      return {
        id: card.id,
        x: rect.left + box.x + box.w / 2,
        y: rect.top + box.y + box.h / 2,
        kind: card.kind,
        isUp: card.isUp,
      };
    });
    return {
      count: this.round.count,
      strikes: this.round.catStrikes,
      isCleared: this.round.isCleared,
      isBlocked: this.round.isBlocked(now),
      cards,
    };
  }
}

function readMuted(): boolean {
  try {
    return localStorage.getItem(MUTED_KEY) === "1";
  } catch {
    return false;
  }
}

function clamp(value: number): number {
  const floored = Math.max(0, value);
  return Math.min(1, floored);
}

function easeOut(t: number): number {
  const rest = 1 - t;
  return 1 - rest * rest * rest;
}

function easeIn(t: number): number {
  return t * t * t;
}

function easeInOut(t: number): number {
  const tight = clamp(t);
  return tight * tight * (3 - 2 * tight);
}

// 시연 손가락이 누르는 정도(0..1): 한 번의 톡은 0.1 에서 내려가 0.2 에 닿고 0.3 에 뗀다
function pressAt(local: number): number {
  if (local < 0.1 || local > 0.3) return 0;
  const fromTouch = local - 0.2;
  return 1 - Math.abs(fromTouch) / 0.1;
}

// 시연 손가락이 다음 장으로 옮겨 가는 정도(0 = 지금 장 위, 1 = 다른 장 위): 첫 톡 뒤(0.3~0.4)에 둘째 장으로, 끝(0.8~1)에 첫 장으로 돌아간다
function glideAt(phase: number, isSecond: boolean): number {
  if (!isSecond) {
    const leaving = (phase - 0.3) / 0.1;
    return phase > 0.3 ? easeInOut(leaving) : 0;
  }
  const returning = (phase - 0.8) / 0.2;
  return phase > 0.8 ? easeInOut(returning) : 0;
}

// 네모를 가운데로 ratio 만큼 줄인다
function shrunk(box: Box, ratio: number): Box {
  const pad = box.w * ratio;
  return { x: box.x + pad, y: box.y + pad, w: box.w - pad * 2, h: box.h - pad * 2 };
}
