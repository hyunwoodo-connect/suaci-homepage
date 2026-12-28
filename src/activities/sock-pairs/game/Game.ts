import type { GameHost } from "@/activities/game";
import { recordLine, recordText } from "@/lib/game-labels";
import { GameFrame, recordSeconds } from "@/lib/game-kit/frame";
import { MUTED_KEY } from "@/lib/game-kit/sound";
import { INK, LIME, REDUCED_MOTION } from "@/lib/game-kit/theme";

import {
  ENDING_NOTE,
  LOAD_WORDS,
  MISSED_WORDS,
  SIT_WORD,
  SWAP_WORD,
  SWIPE_WORD,
  TIP,
} from "./copy";
import type { Probe } from "./debug";
import { devSeed, exposeProbe } from "./debug";
import type { SockKind } from "./kinds";
import { GOAL, seeded } from "./kinds";
import type { Box, Layout, Point } from "./layout";
import {
  cellBox,
  closingBoxes,
  isInside,
  layoutFor,
  slotBox,
  swapArcs,
  swapBounds,
  swapBox,
  swapSwell,
} from "./layout";
import {
  paintCard,
  paintCat,
  paintDrawer,
  paintDrawerFront,
  paintFinger,
  paintHint,
  paintLoaf,
  paintMark,
  paintPaw,
  paintRest,
  paintRule,
  paintSlotGlow,
  paintSock,
  paintSwapSign,
  paintWord,
} from "./paint";
import type { Card, RoundEvent } from "./round";
import { CAT_LIMIT, Round, SIT_NUDGES } from "./round";

// 화면: 판정(round)이 알린 일을 도형으로 그리고, 손짓을 판정에 넘긴다. 시계·끝 화면·나가기는 틀의 것(game-kit)을 쓴다

/** 양말이 뒤집히는 데 걸리는 시간(ms) */
const FLIP_MS = 130;
/** 맞춘 켤레가 서랍으로 날아가는 시간(ms) */
const FLY_MS = 360;
/** 맞춘 둘이 제자리에서 크게 한 번 튕기는 시간(ms) — 맞았다는 것을 눈으로 본 뒤에 날아간다 */
const POP_MS = 220;
/** 켤레가 닿은 서랍 칸이 부풀었다 잦아드는 시간(ms) */
const PUFF_MS = 340;
/** 손이 묶인 동안 덮인 양말이 흐려지는 정도와, 흐려지고 돌아오는 시간(ms) */
const DIM = 0.62;
const DIM_MS = 140;
/** 말 한 줄이 떠 있는 시간(ms) */
const WORD_MS = 1300;
/** 놓쳤을 때 양말이 떠는 시간(ms) */
const SHAKE_MS = 320;
/** 놓친 짝이 들썩이는 시간(ms) */
const HOP_MS = 460;
/** 고양이가 자리를 바꾸기 전에 두 장을 짚어 보이는 시간(ms) — 맞춘 켤레가 서랍에 닿을 즈음(SWAP_WAIT_MS 뒤)에 짚기 시작한다 */
const SWAP_WAIT_MS = 480;
const POINT_MS = 340;
/** 고양이가 두 장의 자리를 바꾸는 시간(ms) — 눈이 두 장을 따로 따라갈 수 있는 빠르기 */
const SWAP_MS = 750;
/** 움직임을 줄였을 때 바뀐 두 장의 테두리와 화살표가 떠 있는 시간(ms) */
const SWAP_SIGN_MS = 1000;
/** 잇달아 바꿀 때 앞의 것이 끝나고 다음 것을 짚기까지의 틈(ms) */
const SWAP_GAP_MS = 140;
/** 고양이가 양말 위로 뛰어내리고, 비켜서 제자리로 돌아가는 시간(ms) */
const LEAP_MS = 420;
/** 깔고 앉은 고양이가 톡 맞아 납작해지며 옆으로 밀려나는 시간(ms) */
const NUDGE_MS = 240;
/** 한 번 맞을 때마다 밀려나는 폭(칸의 한 변에 대한 비) — 두 번 맞으면 깔린 양말이 반 넘게 드러난다 */
const NUDGE_SCOOT = 0.3;
/** 고양이 앞발이 서랍까지 뻗는 시간(ms) — 그 뒤에 양말이 끌려 나온다 */
const PAW_MS = 260;
/** 고양이가 올 때 규칙 그림(✕ 셋 → 서랍에서 한 켤레)이 떠 있는 시간(ms) */
const RULE_MS = 3600;
/** 시작 시연(손가락이 두 장을 톡톡)의 한 바퀴(ms) */
const DEMO_MS = 1900;
/** 끝 장면(깬 뒤 ms): 큰 서랍이 가운데로 → 닫힌다 → 눕는다 → 끝 화면 → 랜덤박스 */
const GROW_AT_MS = 620;
const GROW_MS = 380;
const SHUT_AT_MS = 1050;
const SHUT_MS = 480;
const REST_AT_MS = 1600;
const REST_MS = 460;
const DOZE_MS = 900;
const ENDING_AT_MS = 3100;
const FINISH_AFTER_MS = 2300;
/** 끝 장면을 눌러 넘길 수 있게 되는 때(깬 뒤 ms) — 마지막 양말을 누르던 손이 그대로 넘기지 않게 */
const SKIP_FROM_MS = 1000;
const FINISH_AFTER_SKIP_MS = 1200;
/** 자리 바꾸기 한 번이 화면에 걸리는 시간(ms): 짚고 옮기기까지. 움직임을 줄였으면 표시가 떠 있는 동안 */
const TRADE_MS = REDUCED_MOTION ? SWAP_SIGN_MS : POINT_MS + SWAP_MS;
/** 아래 안전 영역만큼 판을 띄운다(px) — 홈 막대에 맨 아랫줄이 걸리지 않게 */
const SAFE_BOTTOM = 14;

/** 양말 한 장의 움직임 */
interface Look {
  turn: number;
  bornAt: number;
  shakeUntil: number;
  /** 놓친 짝으로 들썩이기 시작한 때 */
  hopAt: number;
  /** 손이 묶여 흐려진 정도(0..1) */
  dim: number;
}

/** 고양이가 두 장의 자리를 바꾸는 한 번: 짚기 시작하는 때와 옮기기 시작하는 때, a 가 떠나는 칸과 닿는 칸(b 는 그 반대로 간다). a 가 띄워서 위로 지나가는 장이다 */
interface Trade {
  a: number;
  b: number;
  since: number;
  moveAt: number;
  from: number;
  to: number;
}

/** 양말을 깔고 앉은 고양이: 내려앉기 시작한 때, 더 쳐야 하는 수, 마지막으로 맞은 때, 비켜난 때(아직이면 null) */
interface Perch {
  id: number;
  since: number;
  left: number;
  nudgedAt: number;
  leftAt: number | null;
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
  /** 방금 맞아 제자리에서 튕기는 양말 */
  private lingers: { box: Box; kind: SockKind; since: number }[] = [];
  /** 켤레가 닿아 부푸는 서랍 칸과 닿는 때 */
  private puffs: { slot: number; at: number }[] = [];
  /** 고양이가 자리를 바꾸는 일들(잇달아 바꾸면 차례로 줄을 선다) */
  private trades: Trade[] = [];
  private perch: Perch | null = null;
  /** 깔고 앉은 고양이가 지금 그려진 자리 — 양말 칸 밖으로 밀려난 고양이를 눌러도 치는 것으로 받는다 */
  private perchBox: Box | null = null;
  /** 끝 화면 위에 눕는 그림을 이어 그리는 판(끝 화면은 게임 화면을 덮는다) */
  private readonly restEl: HTMLCanvasElement;
  private readonly restCtx: CanvasRenderingContext2D | null;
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
  /** 지금 손이 묶여 있나(이번 프레임) */
  private isHeld = false;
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
    this.restEl = document.createElement("canvas");
    this.restEl.style.cssText =
      "position:absolute;inset:0;width:100%;height:100%;z-index:3;pointer-events:none;display:none";
    this.frame.root.append(this.restEl);
    this.restCtx = this.restEl.getContext("2d");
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
    this.puffs = [];
    this.trades = [];
    this.perch = null;
    this.perchBox = null;
    this.restEl.style.display = "none";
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
    for (const each of [canvas, this.restEl]) {
      each.width = Math.round(pixelsWide);
      each.height = Math.round(pixelsHigh);
    }
    ctx?.setTransform(ratio, 0, 0, ratio, 0, 0);
    this.restCtx?.setTransform(ratio, 0, 0, ratio, 0, 0);
    this.layout = layoutFor(width, height, SAFE_BOTTOM);
    // 안내 한 줄은 서랍과 양말 사이 띠에 둔다 — 아래에 두면 맨 아랫줄 양말을 가린다
    this.frame.tip.style.bottom = "auto";
    this.frame.tip.style.top = `${this.layout.stripY - 22}px`;
    this.frame.tip.style.padding = "10px 18px";
    this.frame.tip.style.fontSize = "15px";
    this.fitEnding();
  }

  // 눕힌 폰에서는 끝 화면의 글을 왼쪽 절반에만 둔다 — 오른쪽 절반은 침대의 자리다.
  // 큰 글의 크기는 틀이 화면 너비로 잡은 것을 절반 너비에 맞춰 다시 잡는다(틀의 식: 글자 수로 나눈 너비)
  private fitEnding() {
    const ending = this.frame.ending,
      title = ending.children.item(1),
      isWide = this.canvas.clientWidth > this.canvas.clientHeight;
    ending.style.paddingRight = isWide ? "50%" : "24px";
    if (!(title instanceof HTMLElement)) return;
    const letters = Math.max(1, title.textContent.length),
      room = isWide ? 44 : 96,
      perLetter = room / letters,
      size = Math.min(26, perLetter);
    title.style.fontSize = `min(${size}vw, 120px)`;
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
      card = this.satAt(x, y) ?? this.cardAt(x, y, now);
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

  // 깔고 앉은 고양이를 눌렀으면 그 밑의 양말
  private satAt(x: number, y: number): Card | undefined {
    const id = this.round.sitId,
      box = this.perchBox;
    if (id === null || !box || !isInside(box, x, y)) return undefined;
    return this.round.cards.get(id);
  }

  // 양말이 지금 그려지는 자리: 줄 선 자리 바꾸기를 차례로 따라간다(아직 안 온 차례 앞에서는 그 전의 칸에 있다)
  private boxOf(card: Card, now: number): Box {
    const { layout } = this,
      mine = this.trades.filter((trade) => trade.a === card.id || trade.b === card.id);
    if (mine.length === 0) return cellBox(layout, card.cell);
    const bounds = swapBounds(layout, this.canvas.clientWidth),
      first = mine[0],
      start = first.a === card.id ? first.from : first.to;
    let box = cellBox(layout, start);
    for (const trade of mine) {
      if (now < trade.moveAt) break;
      const isLifted = trade.a === card.id,
        from = cellBox(layout, trade.from),
        to = cellBox(layout, trade.to),
        arcs = swapArcs(from, to, bounds),
        age = (now - trade.moveAt) / SWAP_MS,
        isThere = age >= 1 || REDUCED_MOTION,
        [leave, land, arc] = isLifted ? [from, to, arcs.a] : [to, from, arcs.b];
      box = isThere ? land : swapBox(leave, land, arc, age, bounds);
    }
    return box;
  }

  // 지금 짚고 옮기는 중(움직임을 줄였으면 표시가 떠 있는 중)인 자리 바꾸기 가운데 이 양말이 든 것
  private tradeOf(id: number, now: number): Trade | undefined {
    return this.trades.find((trade) => {
      const age = now - trade.since,
        isMine = trade.a === id || trade.b === id;
      return isMine && age >= 0 && age < TRADE_MS;
    });
  }

  private lookOf(id: number): Look {
    let look = this.looks.get(id);
    if (!look) {
      look = { turn: 0, bornAt: -Infinity, shakeUntil: 0, hopAt: -Infinity, dim: 0 };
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
        this.trade(event, now);
        break;
      case "sit":
        this.perch = {
          id: event.id,
          since: now + POP_MS,
          left: SIT_NUDGES,
          nudgedAt: -Infinity,
          leftAt: null,
        };
        this.say(SIT_WORD, now);
        break;
      case "nudge":
        this.shoo(event.id, event.left, now);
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
    const at = now + POP_MS + FLY_MS;
    this.puffs.push({ slot, at });
    this.showCount();
  }

  private announce(load: number, now: number) {
    const word = LOAD_WORDS[load - 1];
    this.say(word, now);
  }

  private fly(card: Card, kind: SockKind, slot: number, now: number) {
    const from = cellBox(this.layout, card.cell),
      to = slotBox(this.layout, slot),
      since = now + POP_MS;
    this.lingers.push({ box: from, kind, since: now });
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

  // 고양이가 두 장의 자리를 바꾼다: 먼저 두 장을 짚어 보이고, 한 장은 크게 떠서 한쪽으로·다른 장은 반대쪽으로 비켜 지나간다.
  // 움직임을 줄였으면 두 장이 그 자리에서 바뀌고, 같은 테두리와 양쪽 화살표가 그 사실을 알린다.
  // 잇달아 바꾸면 앞의 것이 끝난 뒤에 다음 것을 짚는다 — 한 번에 한 쌍만 움직여야 눈이 따라간다
  private trade(event: Extract<RoundEvent, { type: "swap" }>, now: number) {
    const last = this.trades.at(-1),
      free = last ? last.since + TRADE_MS + SWAP_GAP_MS : 0,
      soonest = now + SWAP_WAIT_MS,
      since = Math.max(soonest, free),
      moveAt = REDUCED_MOTION ? since : since + POINT_MS;
    // a 는 b 가 닿는 칸에서 떠난다
    this.trades.push({ a: event.a, b: event.b, since, moveAt, from: event.toB, to: event.toA });
    if (!last) this.alertAt = since;
    if (this.swaps === 0) this.say(SWAP_WORD, now);
    this.swaps += 1;
  }

  // 깔고 앉은 고양이가 톡 맞았다: 맞을 때마다 옆으로 성큼 밀려나고, 다 맞으면 제자리로 돌아간다
  private shoo(id: number, left: number, now: number) {
    const perch = this.perch;
    if (!perch) return;
    perch.left = left;
    perch.nudgedAt = now;
    if (left > 0) return;
    perch.leftAt = now;
    // 풀려난 양말이 '여기 있어' 하고 한 번 들썩인다
    this.lookOf(id).hopAt = now + LEAP_MS / 2;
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
    this.fitEnding();
    // 끝 화면이 게임 화면을 덮으므로, 눕는 그림은 그 위의 판에 이어 그린다 — 누운 채로 기록을 본다
    this.restEl.style.display = "block";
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
    if (this.isEndingShown) this.drawRestOver(now);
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
    this.trades = this.trades.filter((trade) => now < trade.since + TRADE_MS);
    this.drawDrawer(ctx, now);
    const perch = this.perch,
      isCatAway = perch !== null && now >= perch.since;
    if (this.round.isCatHere && !isCatAway) this.drawCat(ctx, now);
    this.isHeld = this.round.isBlocked(now);
    const cards = [...this.round.cards.values()],
      // 짚은 두 장은 맨 위에 그린다 — 띄운 장이 가장 위다
      marked = cards.filter((card) => this.tradeOf(card.id, now) !== undefined),
      ordered = marked.sort((one, other) => this.liftOf(one.id, now) - this.liftOf(other.id, now)),
      still = cards.filter((card) => !marked.includes(card));
    for (const card of still) this.drawCard(ctx, card, now, step);
    this.drawLingers(ctx, now);
    this.drawPaw(ctx, now);
    for (const card of ordered) {
      const box = this.drawCard(ctx, card, now, step);
      paintMark(ctx, box, card.isUp);
    }
    this.drawSwapSign(ctx, now);
    this.drawPerch(ctx, now);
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

  private liftOf(id: number, now: number): number {
    return this.tradeOf(id, now)?.a === id ? 1 : 0;
  }

  // 옮겨지는 양말의 배율: 짚일 때 한 번 볼록하고, 띄운 장은 건너가는 동안 커져 있다
  private swellOf(id: number, now: number): number {
    const trade = this.tradeOf(id, now);
    if (!trade || REDUCED_MOTION) return 1;
    const pointAge = (now - trade.since) / POINT_MS,
      moveAge = (now - trade.moveAt) / SWAP_MS;
    if (pointAge < 1) return 1 + bell(pointAge) * 0.1;
    return trade.a === id ? swapSwell(moveAge) : 1;
  }

  // 움직임을 줄였을 때: 바뀐 두 자리를 양쪽 화살표로 잇는다(카드 가장자리에서 가장자리까지)
  private drawSwapSign(ctx: CanvasRenderingContext2D, now: number) {
    if (!REDUCED_MOTION) return;
    const trade = this.trades.find((each) => now >= each.since);
    if (!trade) return;
    const boxA = cellBox(this.layout, trade.to),
      boxB = cellBox(this.layout, trade.from),
      from = centerOf(boxA),
      to = centerOf(boxB),
      dx = to.x - from.x,
      dy = to.y - from.y,
      length = Math.hypot(dx, dy),
      trim = (this.layout.cell * 0.36) / length,
      start = { x: from.x + (to.x - from.x) * trim, y: from.y + (to.y - from.y) * trim },
      end = { x: to.x + (from.x - to.x) * trim, y: to.y + (from.y - to.y) * trim },
      left = (SWAP_SIGN_MS - (now - trade.since)) / 200,
      fade = Math.min(1, left);
    paintSwapSign(ctx, start, end, fade);
  }

  private drawLingers(ctx: CanvasRenderingContext2D, now: number) {
    this.lingers = this.lingers.filter((linger) => now - linger.since < POP_MS);
    for (const linger of this.lingers) {
      const age = (now - linger.since) / POP_MS,
        bump = REDUCED_MOTION ? 1 : 1 + bell(age) * 0.2,
        box = scaled(linger.box, bump);
      paintCard(ctx, box, 1, linger.kind);
    }
  }

  // 양말을 깔고 앉은 고양이: 제자리에서 양말 위로 뛰어내리고, 맞을 때마다 옆으로 성큼 밀려나다가, 다 맞으면 돌아간다
  private drawPerch(ctx: CanvasRenderingContext2D, now: number) {
    const perch = this.perch;
    this.perchBox = null;
    if (!perch || now < perch.since) return;
    const card = this.round.cards.get(perch.id);
    if (!card) return;
    const { layout } = this,
      seat = cellBox(layout, card.cell),
      homeSide = layout.cat.r * 2.6,
      home: Box = {
        x: layout.cat.x - homeSide / 2,
        y: layout.cat.y - homeSide * 0.45,
        w: homeSide,
        h: homeSide,
      },
      nudgeAge = (now - perch.nudgedAt) / NUDGE_MS,
      isNudged = nudgeAge >= 0 && nudgeAge < 1 && !REDUCED_MOTION,
      squash = isNudged ? bell(nudgeAge) : 0,
      // 방금 맞은 한 번은 밀려나는 중이다
      hits = SIT_NUDGES - perch.left,
      landed = isNudged ? hits - 1 + easeOut(nudgeAge) : hits,
      scoot = this.scootSide(card) * landed * seat.w * NUDGE_SCOOT,
      jump = squash * seat.h * 0.1,
      sat: Box = { x: seat.x + scoot, y: seat.y - seat.h * 0.08 - jump, w: seat.w, h: seat.h },
      comeAge = (now - perch.since) / LEAP_MS,
      goAge = perch.leftAt === null ? 0 : (now - perch.leftAt) / LEAP_MS;
    if (goAge >= 1) {
      this.perch = null;
      return;
    }
    const going = REDUCED_MOTION ? Math.ceil(goAge) : easeInOut(goAge),
      coming = REDUCED_MOTION ? 1 : easeInOut(comeAge),
      // 0 = 제자리(서랍 옆), 1 = 양말 위
      staying = 1 - going,
      t = Math.min(coming, staying),
      leap = REDUCED_MOTION ? 0 : bell(t) * seat.h * 0.5,
      box: Box = {
        x: home.x + (sat.x - home.x) * t,
        y: home.y + (sat.y - home.y) * t - leap,
        w: home.w + (sat.w - home.w) * t,
        h: home.h + (sat.h - home.h) * t,
      };
    paintLoaf(ctx, box, squash);
    // 앉아 있는 동안 손가락이 고양이를 톡톡 친다 — 무엇을 누를지 글 없이 알린다
    if (perch.leftAt !== null || comeAge < 1) return;
    this.perchBox = box;
    // 한 바퀴(DEMO_MS 의 반)에 한 번 톡
    const beat = DEMO_MS / 2,
      phase = REDUCED_MOTION ? 0 : ((now % beat) / beat) * 0.4,
      press = pressAt(phase),
      size = layout.cell * 0.5,
      tip = { x: box.x + box.w * 0.62, y: box.y + box.h * 0.6 };
    paintFinger(ctx, tip, size, press);
  }

  // 깔고 앉은 고양이가 밀려나는 쪽(1 = 오른쪽): 판 밖으로도, 남은 한 짝 위로도 가지 않는다
  private scootSide(card: Card): number {
    const { cols } = this.layout,
      col = card.cell % cols,
      others = [...this.round.cards.values()],
      isRightTaken = others.some((other) => other.cell === card.cell + 1),
      isRightOpen = col < cols - 1 && !isRightTaken;
    if (isRightOpen || col === 0) return 1;
    return -1;
  }

  private drawPaw(ctx: CanvasRenderingContext2D, now: number) {
    if (REDUCED_MOTION) return;
    const paw = this.paw;
    if (paw) this.reach(ctx, paw.since, paw.to, paw.ms, now);
    // 자리를 바꿀 때는 짚는 동안에만 두 장 사이로 나왔다 들어간다 — 옮겨 가는 길을 가리지 않는다
    const ms = POINT_MS / 2;
    for (const trade of this.trades) {
      const from = cellBox(this.layout, trade.from),
        to = cellBox(this.layout, trade.to),
        one = centerOf(from),
        other = centerOf(to),
        between = { x: (one.x + other.x) / 2, y: (one.y + other.y) / 2 };
      this.reach(ctx, trade.since, between, ms, now);
    }
  }

  // 앞발을 since 부터 ms 동안 to 까지 뻗었다가 같은 시간만큼 걸려 거둔다
  private reach(ctx: CanvasRenderingContext2D, since: number, to: Point, ms: number, now: number) {
    const age = (now - since) / ms;
    if (age < 0 || age >= 2) return;
    const out = age < 1 ? easeOut(age) : 2 - age;
    paintPaw(ctx, this.layout.cat, to, out);
  }

  // 끝 화면이 뜬 뒤: 눕는 그림을 끝 화면 위의 판에 같은 자리로 이어 그린다
  private drawRestOver(now: number) {
    const ctx = this.restCtx;
    if (!ctx || this.clearedAt === null) return;
    const width = this.canvas.clientWidth,
      height = this.canvas.clientHeight;
    ctx.clearRect(0, 0, width, height);
    const sinceClear = now - this.clearedAt;
    this.drawRest(ctx, sinceClear);
  }

  private drawRest(ctx: CanvasRenderingContext2D, sinceClear: number) {
    const { bed } = closingBoxes(this.canvas.clientWidth, this.canvas.clientHeight),
      restAge = (sinceClear - REST_AT_MS) / REST_MS,
      dozeAge = (sinceClear - REST_AT_MS - REST_MS) / DOZE_MS,
      resting = clamp(restAge),
      doze = clamp(dozeAge),
      flop = REDUCED_MOTION ? Math.ceil(resting) : easeIn(resting);
    if (resting <= 0) return;
    const last = this.round.drawer.at(-1) ?? "stripes";
    paintRest(ctx, bed, flop, doze, last);
  }

  // 끝 장면: 큰 서랍이 화면 가운데로 나와 닫히고, 그 아래 침대에 풀썩 눕는다
  private drawClosing(ctx: CanvasRenderingContext2D, sinceClear: number) {
    const width = this.canvas.clientWidth,
      height = this.canvas.clientHeight,
      { drawer, slots } = closingBoxes(width, height),
      growAge = (sinceClear - GROW_AT_MS) / GROW_MS,
      grown = clamp(growAge),
      shutAge = (sinceClear - SHUT_AT_MS) / SHUT_MS,
      shutting = clamp(shutAge),
      grow = REDUCED_MOTION ? 1 : easeOut(grown),
      shut = REDUCED_MOTION ? Math.ceil(shutting) : easeOut(shutting),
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
    this.drawRest(ctx, sinceClear);
  }

  private drawDrawer(ctx: CanvasRenderingContext2D, now: number) {
    const { layout } = this,
      slots = Array.from({ length: GOAL }, (_, index) => slotBox(layout, index)),
      flying = new Set(this.ghosts.map((ghost) => ghost.slot));
    paintDrawer(ctx, layout.drawer, slots);
    this.puffs = this.puffs.filter((puff) => now - puff.at < PUFF_MS);
    this.round.drawer.forEach((kind, index) => {
      if (flying.has(index)) return;
      // 막 닿은 칸은 번쩍이며 양말이 부풀었다 잦아든다
      const puff = this.puffs.find((each) => each.slot === index && now >= each.at),
        age = puff ? (now - puff.at) / PUFF_MS : 1,
        isPuffing = age < 1,
        swell = REDUCED_MOTION ? 1 : 1 + bell(age) * 0.7,
        inner = shrunk(slots[index], 0.16),
        box = scaled(inner, swell),
        glow = 1 - age,
        // 번쩍이는 라임 위에서도 양말이 보이게 그동안은 속을 짙게 채운다
        paper = isPuffing ? INK : "transparent";
      if (isPuffing) paintSlotGlow(ctx, slots[index], glow);
      paintSock(ctx, kind, box, LIME, paper);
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

  // 양말 한 장을 그리고, 그린 자리를 돌려준다
  private drawCard(ctx: CanvasRenderingContext2D, card: Card, now: number, step: number): Box {
    const look = this.lookOf(card.id),
      target = card.isUp ? 1 : 0,
      move = REDUCED_MOTION ? 1 : step / FLIP_MS,
      delta = target - look.turn,
      far = Math.abs(delta),
      moved = Math.min(far, move);
    look.turn += Math.sign(delta) * moved;
    // 손이 묶인 동안 덮인 양말은 흐려진다 — 지금은 눌러도 안 먹는다는 것이 보인다
    const dimTo = this.isHeld && !card.isUp ? 1 : 0,
      dimStep = step / DIM_MS,
      dimFar = dimTo - look.dim,
      dimGap = Math.abs(dimFar),
      dimMoved = Math.min(dimGap, dimStep);
    look.dim += Math.sign(dimFar) * dimMoved;
    const cell = this.boxOf(card, now),
      swell = this.swellOf(card.id, now),
      box = scaled(cell, swell);
    if (now < look.bornAt) return box;
    const sinceBorn = (now - look.bornAt) / 260,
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
    ctx.globalAlpha = born * (1 - look.dim * DIM);
    paintCard(ctx, placed, look.turn, card.kind);
    ctx.globalAlpha = 1;
    if (!isHopping) return placed;
    const ring = shrunk(placed, 0.07);
    paintHint(ctx, ring, hopAge);
    return placed;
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
      sat: this.round.sitId,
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

// 네모를 가운데를 붙들고 scale 배로
function scaled(box: Box, scale: number): Box {
  const w = box.w * scale,
    h = box.h * scale;
  return { x: box.x + (box.w - w) / 2, y: box.y + (box.h - h) / 2, w, h };
}

// 0 → 1 → 0 으로 한 번 솟는 값(age 0..1)
function bell(age: number): number {
  const halfTurn = clamp(age) * Math.PI;
  return Math.sin(halfTurn);
}

function centerOf(box: Box): Point {
  return { x: box.x + box.w / 2, y: box.y + box.h / 2 };
}

// 네모를 가운데로 ratio 만큼 줄인다
function shrunk(box: Box, ratio: number): Box {
  const pad = box.w * ratio;
  return { x: box.x + pad, y: box.y + pad, w: box.w - pad * 2, h: box.h - pad * 2 };
}
