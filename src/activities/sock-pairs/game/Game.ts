import type { GameHost } from "@/activities/game";
import { recordLine, recordText } from "@/lib/game-labels";
import { GameFrame, recordSeconds } from "@/lib/game-kit/frame";
import { MUTED_KEY } from "@/lib/game-kit/sound";
import { LIME, REDUCED_MOTION } from "@/lib/game-kit/theme";

import { ENDING_NOTE, LOAD_WORDS, MISSED_WORDS, SWIPE_WORD, TIP } from "./copy";
import type { Probe } from "./debug";
import { devSeed, exposeProbe } from "./debug";
import type { SockKind } from "./kinds";
import { GOAL, seeded } from "./kinds";
import type { Box, Layout } from "./layout";
import { cellBox, isInside, layoutFor, slotBox } from "./layout";
import {
  paintCard,
  paintCat,
  paintDrawer,
  paintDrawerFront,
  paintHint,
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
/** 서랍이 닫히는 시간과, 닫힌 뒤 끝 화면·랜덤박스까지의 틈(ms) */
const SHUT_MS = 520;
const ENDING_AT_MS = 1000;
const FINISH_AT_MS = 3200;
/** 아래 안전 영역만큼 판을 띄운다(px) — 홈 막대에 맨 아랫줄이 걸리지 않게 */
const SAFE_BOTTOM = 14;

/** 양말 한 장의 움직임 */
interface Look {
  turn: number;
  bornAt: number;
  shakeUntil: number;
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
  private missed = 0;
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
    this.missed = 0;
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
    if (this.clearedAt !== null) return;
    const box = this.canvas.getBoundingClientRect(),
      x = e.clientX - box.left,
      y = e.clientY - box.top,
      card = this.cardAt(x, y);
    if (!card) return;
    const now = performance.now(),
      wasUp = card.isUp,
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

  private cardAt(x: number, y: number): Card | undefined {
    for (const card of this.round.cards.values()) {
      const box = cellBox(this.layout, card.cell);
      if (isInside(box, x, y)) return card;
    }
    return undefined;
  }

  private lookOf(id: number): Look {
    let look = this.looks.get(id);
    if (!look) {
      look = { turn: 0, bornAt: -Infinity, shakeUntil: 0 };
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
        if (event.isMissed) this.scold(event.a, event.b, now);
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

  private scold(a: number, b: number, now: number) {
    this.lookOf(a).shakeUntil = now + SHAKE_MS;
    this.lookOf(b).shakeUntil = now + SHAKE_MS;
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

  private scatter(kind: SockKind, ids: number[], slot: number, now: number) {
    const from = slotBox(this.layout, slot);
    for (const id of ids) {
      const card = this.round.cards.get(id);
      if (!card) continue;
      const to = cellBox(this.layout, card.cell),
        since = now + 250;
      this.ghosts.push({ kind, from, to, since, slot: -1 });
      this.lookOf(id).bornAt = since + FLY_MS;
    }
    this.showCount();
    this.say(SWIPE_WORD, now);
  }

  private say(text: string, now: number) {
    this.word = { text, since: now };
  }

  private clear(now: number) {
    this.clearedAt = now;
    if (!this.isGoalOn) {
      this.frame.after(ENDING_AT_MS, () => this.keepPlaying());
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
    this.frame.after(ENDING_AT_MS, () => this.frame.showEnding(ENDING_NOTE, title, 18, extra));
    this.frame.after(FINISH_AT_MS, () => this.host.onFinished());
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
    this.drawDrawer(ctx, now);
    if (this.round.isCatHere) this.drawCat(ctx, now);
    for (const card of this.round.cards.values()) this.drawCard(ctx, card, now, step);
    this.lingers = this.lingers.filter((linger) => now < linger.until);
    for (const linger of this.lingers) paintCard(ctx, linger.box, 1, linger.kind);
    this.drawHint(ctx, now);
    this.drawGhosts(ctx, now);
    const word = this.word;
    if (word && now - word.since < WORD_MS) {
      const age = (now - word.since) / WORD_MS,
        left = (1 - age) * 4,
        fade = Math.min(1, left),
        x = this.canvas.clientWidth / 2;
      paintWord(ctx, word.text, x, layout.stripY, fade, this.font);
    }
  }

  private drawDrawer(ctx: CanvasRenderingContext2D, now: number) {
    const { layout } = this,
      slots = Array.from({ length: GOAL }, (_, index) => slotBox(layout, index)),
      flying = new Set(this.ghosts.map((ghost) => ghost.slot));
    paintDrawer(ctx, layout.drawer, slots);
    this.round.drawer.forEach((kind, index) => {
      if (flying.has(index)) return;
      const box = shrunk(slots[index], 0.16);
      paintSock(ctx, kind, box, LIME, "transparent");
    });
    if (this.clearedAt === null || !this.isGoalOn) return;
    const wait = LINGER_MS + FLY_MS + 80,
      age = (now - this.clearedAt - wait) / SHUT_MS,
      shut = REDUCED_MOTION ? 1 : clamp(age),
      eased = easeOut(shut);
    if (age > 0) paintDrawerFront(ctx, layout.drawer, eased);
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
    const box = cellBox(this.layout, card.cell),
      sinceBorn = (now - look.bornAt) / 260,
      born = clamp(sinceBorn),
      fall = REDUCED_MOTION ? 0 : (1 - easeOut(born)) * -40,
      shaking = now < look.shakeUntil && !REDUCED_MOTION,
      swing = now / 18,
      wobble = shaking ? Math.sin(swing) * 4 : 0,
      placed: Box = { x: box.x + wobble, y: box.y + fall, w: box.w, h: box.h };
    ctx.globalAlpha = born;
    paintCard(ctx, placed, look.turn, card.kind);
    ctx.globalAlpha = 1;
  }

  // 첫 짝을 맞추기 전까지만 다음에 누를 곳을 고리로 알려 준다: 처음엔 아무 양말, 열린 양말의 짝을 이미 봤으면 그 짝
  private drawHint(ctx: CanvasRenderingContext2D, now: number) {
    if (!this.isGoalOn || this.round.count > 0 || this.round.isCatHere) return;
    const cards = [...this.round.cards.values()],
      open = cards.find((card) => card.id === this.round.openId),
      isFresh = this.startedAt === null,
      mate = open && cards.find((card) => !card.isUp && card.kind === open.kind),
      lowest = cards.reduce((low, card) => (card.cell < low.cell ? card : low), cards[0]),
      target = isFresh ? lowest : mate;
    if (!target) return;
    const phase = (now % 900) / 900,
      pulse = REDUCED_MOTION ? 0 : phase,
      cell = cellBox(this.layout, target.cell),
      box = shrunk(cell, 0.07);
    paintHint(ctx, box, pulse);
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
      const box = cellBox(this.layout, card.cell);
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

// 네모를 가운데로 ratio 만큼 줄인다
function shrunk(box: Box, ratio: number): Box {
  const pad = box.w * ratio;
  return { x: box.x + pad, y: box.y + pad, w: box.w - pad * 2, h: box.h - pad * 2 };
}
