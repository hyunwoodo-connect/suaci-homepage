import * as THREE from "three";

import type { GameHost } from "@/activities/game";
import { recordLine, recordText } from "@/lib/game-labels";
import { fetchCast } from "@/lib/game-kit/fetch";
import { recordSeconds } from "@/lib/game-kit/frame";
import { Sounds } from "@/lib/game-kit/sound";

import type { Props } from "./assets";
import { BUNDLE, MODELS, SOUNDS } from "./assets";
import { Cat } from "./cat";
import {
  CAT_WORD,
  EMPTY_WORDS,
  ENDING_NOTE,
  FOUND_WORD,
  LOAD_WORDS,
  LOST_WORD,
  MISSED_WORDS,
  NUDGE_WORD,
  STIR_WORD,
  SWAP_WORD,
  SWIPE_WORD,
  tallyLine,
} from "./copy";
import type { Probe } from "./debug";
import { devSeed, exposeProbe } from "./debug";
import { CHEST_FOOT, CHEST_TOP, Dresser } from "./dresser";
import { Hero } from "./hero";
import { Hud } from "./hud";
import type { SockKind } from "./kinds";
import { GOAL, seeded } from "./kinds";
import { BASKET_MOUTH, BED_FOOT, BED_REST, Room } from "./room";
import type { Card, Hideout, RoundEvent, Trade } from "./round";
import { CAT_LIMIT, HIDEOUTS, Round, SCOLD_MS, SIT_NUDGES, STIR_MS } from "./round";
import { GATHER_MS, POP_MS, ROLL_MS, Socks } from "./socks";
import { NOOKS, perchOf, spotOf } from "./spots";
import type { Cut } from "./stage";
import { Stage } from "./stage";

// 게임의 진행: 받기 → 첫 양말(시계 시작) → 뒤집어 짝 맞추기 → 아홉 켤레에서 고양이가 판을 흔든다 → 마지막 한 짝이 없어져 찾는다
// → 열일곱 켤레를 넣으면 서랍이 닫히고 침대에 눕는다.
// 판정은 round, 그리기는 room·socks·dresser·cat·hero·stage, 글자는 hud 가 한다. 여기서는 일이 일어난 순서대로 그들을 부른다

/** 한 프레임은 길어도 이만큼(초) */
const MAX_STEP = 0.05;
/** 누른 자리에서 이만큼 안의 가장 가까운 양말이 눌린다(px) — 양말 사이가 넓어 손가락 하나보다 넉넉하다 */
const TOUCH_REACH = 48;
/** 새 빨래가 바구니에서 한 장씩 쏟아지는 틈(ms) */
const POUR_GAP_MS = 45;
/** 고양이가 자리를 바꾸기 전에 기다리는 시간 · 두 장을 짚어 보이는 시간 · 두 장이 자리를 바꾸는 시간 · 잇달아 바꿀 때의 틈(ms) */
const SWAP_WAIT_MS = 520,
  POINT_MS = 380,
  SWAP_MS = 780,
  SWAP_GAP_MS = 160;
/** 고양이가 서랍에 닿아 한 켤레를 꺼내기까지(ms) */
const PAW_MS = 320;
/** 숨을 만한 곳은 이만큼 안을 누르면 뒤진다(px) */
const NOOK_REACH = 54;
/** 숨은 한 짝이 '나 여기' 하고 들썩이는 틈(ms) */
const PEEK_EVERY_MS = 1500;
/** 양말 위에 앉은 고양이의 높이(m) */
const PERCH_HEIGHT = 0.1;
/** 시작 시연(손이 두 장을 톡톡)의 한 바퀴(ms) */
const DEMO_MS = 1900;
/** 끝 장면(깬 뒤 ms): 서랍을 가까이서 본다 → 마지막 뭉치가 들어가면 탁 닫힌다 → 침대에 눕는다 → 고양이가 배 위로 → 끝 화면 → 랜덤박스 */
const CHEST_CUT_AT_MS = 420,
  SHUT_AT_MS = 1500,
  REST_AT_MS = 2150,
  CUDDLE_AT_MS = 3000,
  ENDING_AT_MS = 4650,
  FINISH_AFTER_MS = 2300;
/** 끝 장면을 눌러 넘길 수 있게 되는 때(깬 뒤 ms) — 마지막 양말을 누르던 손이 그대로 넘기지 않게 */
const SKIP_FROM_MS = 1000,
  FINISH_AFTER_SKIP_MS = 1200;

/** 양말 한 짝 어디 갔어 */
export class Game {
  private readonly stage: Stage;
  private readonly room = new Room();
  private readonly socks = new Socks();
  private readonly dresser = new Dresser(this.socks);
  private readonly sounds = new Sounds(SOUNDS);
  private readonly hud: Hud;
  private readonly hideProbe: () => void;
  private hero: Hero | null = null;
  private cat: Cat | null = null;
  private round: Round;
  private isGoalOn = true;
  private startedAt: number | null = null;
  private clearedAt: number | null = null;
  /** 끝 화면에 띄울 기록(깬 뒤에만) */
  private result: { title: string; extra: string; tally: string } | null = null;
  private isEndingShown = false;
  /** 놓친 횟수(말을 돌려 가며 하려고) · 자리 바꾸기를 본 횟수 · 잇달아 맞춘 수 */
  private missed = 0;
  private swaps = 0;
  private streak = 0;
  /** 앞의 자리 바꾸기가 끝나는 때(ms) */
  private tradeFreeAt = 0;
  /** 묶인 손이 또 눌러 고양이 머리 위의 표시가 떠는 때까지(ms) */
  private alarmUntil = 0;
  /** 없어진 한 짝: 숨은 곳과 고양이가 앉은 양말 자리, 고양이가 더 맞아야 하는 수 */
  private lost: { id: number; place: Hideout; cell: number; left: number } | null = null;
  /** 뒤졌는데 없던 횟수(말을 돌려 가며 하려고)와 숨은 한 짝이 다음에 들썩일 때 */
  private empties = 0;
  private peekAt = 0;
  /** 화면이 눕혀져 있나(양말의 줄이 다르다) */
  private isWide = false;
  private raf = 0;
  private last = 0;
  private stopped = false;
  private readonly sizer: ResizeObserver;
  private readonly spot = new THREE.Vector3();
  private readonly from = new THREE.Vector3();

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly host: GameHost,
  ) {
    this.stage = new Stage(canvas);
    const { scene } = this.stage;
    scene.add(this.room.root, this.socks.root, this.dresser.root);
    const parent = canvas.parentElement ?? document.body;
    this.hud = new Hud(parent, this.sounds.isMuted, {
      onLeave: () => host.onLeave(),
      onMute: (isMuted) => this.sounds.setMuted(isMuted),
    });
    this.round = this.newRound();
    this.hideProbe = exposeProbe(() => this.probe());
    canvas.addEventListener("pointerdown", this.onPress);
    this.sizer = new ResizeObserver(() => this.resize());
    this.sizer.observe(canvas);
    this.resize();
    this.reset(true);
  }

  /** 내 아바타를 받아 러그에 앉힌다 */
  async open() {
    const props: Partial<Props> = {};
    try {
      const actor = await fetchCast({
        bundle: BUNDLE,
        models: MODELS,
        locks: () => this.host.locks(),
        onProp: (key, scene) => {
          props[key as keyof Props] = scene;
        },
        onProgress: (ratio) => this.host.onProgress(ratio),
        isStopped: () => this.stopped,
      });
      const { cat, bed, basket } = props;
      if (!actor) return;
      if (!cat || !bed || !basket) throw new Error("소품을 받지 못했다");
      this.room.furnish(bed, basket);
      this.cat = new Cat(cat);
      this.hero = new Hero(actor);
      this.stage.scene.add(this.hero.root, this.cat.root);
      this.resize();
      this.reset(true);
      this.last = performance.now();
      this.raf = requestAnimationFrame(this.tick);
      this.host.onProgress(1);
    } catch (err) {
      console.error("sock-pairs", err);
      if (!this.stopped) this.host.onFail();
    }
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

  /** 멈추고 만든 것을 모두 치운다 */
  stop() {
    this.stopped = true;
    cancelAnimationFrame(this.raf);
    this.sizer.disconnect();
    this.canvas.removeEventListener("pointerdown", this.onPress);
    removeEventListener("pointerdown", this.onSkip);
    this.hideProbe();
    this.hud.dispose();
    this.sounds.dispose();
    this.hero?.dispose();
    this.cat?.dispose();
    for (const part of [this.dresser, this.socks, this.room]) part.dispose();
    this.stage.dispose();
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
    this.result = null;
    this.isEndingShown = false;
    this.missed = 0;
    this.swaps = 0;
    this.streak = 0;
    this.tradeFreeAt = 0;
    this.alarmUntil = 0;
    this.lost = null;
    this.empties = 0;
    removeEventListener("pointerdown", this.onSkip);
    this.hud.clear();
    this.hud.frame.showTip(true);
    const clock = isGoalOn ? 0 : null,
      goal = isGoalOn ? GOAL : null;
    this.hud.frame.setClock(clock);
    this.hud.setCount(0, goal);
    this.socks.clear();
    this.dresser.empty();
    this.hero?.sit();
    // 고양이는 이불 위에서 자고 있다
    this.cat?.put(BED_FOOT, 0.5);
    const ids = [...this.round.cards.keys()],
      now = performance.now();
    const since = now + 250;
    this.pour(ids, BASKET_MOUTH, since);
  }

  private resize() {
    this.stage.resize();
    this.isWide = this.stage.isWide;
    this.room.fit(this.isWide);
    for (const card of this.round.cards.values()) this.seat(card);
    if (this.lost && this.cat && !this.cat.isBusy) {
      const perch = this.perch(this.lost);
      this.cat.put(perch, 0);
    }
    // 눕힌 화면은 아래가 좁다 — 안내 한 줄을 맨 아래로 내려 앞줄 양말을 덮지 않게 한다
    const { tip } = this.hud.frame;
    tip.style.padding = "10px 18px";
    tip.style.fontSize = "15px";
    tip.style.bottom = this.isWide
      ? "calc(8px + env(safe-area-inset-bottom))"
      : "calc(44px + env(safe-area-inset-bottom))";
    if (this.hero) this.stage.render();
  }

  // 양말을 제 자리 번호의 자리에 둔다(침대 밑이나 바구니에 숨은 한 짝은 그대로 둔다)
  private seat(card: Card) {
    if (this.lost?.id === card.id && this.lost.place !== "cat") return;
    const { x, z, turn } = spotOf(card.cell, this.isWide);
    this.socks.place(card.id, x, z, turn);
  }

  // 새 양말들이 from 에서 한 장씩 날아와 제자리에 떨어진다
  private pour(ids: readonly number[], from: THREE.Vector3, since: number) {
    ids.forEach((id, order) => {
      const card = this.round.cards.get(id);
      if (!card) return;
      this.seat(card);
      const at = since + order * POUR_GAP_MS;
      this.socks.drop(id, from, at);
    });
  }

  private readonly onPress = (event: PointerEvent) => {
    if (!this.hero || this.clearedAt !== null) return;
    const now = performance.now(),
      box = this.canvas.getBoundingClientRect(),
      x = event.clientX - box.left,
      y = event.clientY - box.top,
      place = this.lost ? this.nookAt(x, y) : null;
    if (place) {
      const searched = this.round.search(place, now);
      for (const each of searched) this.show(each, now);
      return;
    }
    const card = this.cardAt(x, y);
    if (!card) return;
    const wasUp = card.isUp,
      events = this.round.tap(card.id, now),
      hasFlipped = events.some((each) => each.type === "flip");
    if (hasFlipped && this.startedAt === null) {
      this.startedAt = now;
      this.hud.frame.showTip(false);
      // 시계는 첫 양말을 뒤집은 때부터 — 그때 틀에 판이 시작됐다고 알린다
      if (this.isGoalOn) this.host.onRound();
    }
    // 이미 열린 양말을 누르면 살짝 떨어 '벌써 열렸다'고 답한다
    if (wasUp && events.length === 0) this.socks.shake(card.id, now, 0.5);
    for (const each of events) this.show(each, now);
  };

  // 누른 자리의 양말: 지금 보이는 곳으로 찾는다(고양이가 옮기는 중에도 보이는 것이 눌린다). 없어진 한 짝은 눌리지 않는다
  private cardAt(x: number, y: number): Card | undefined {
    let best: Card | undefined,
      nearest = TOUCH_REACH;
    for (const card of this.round.cards.values()) {
      if (card.id === this.lost?.id || !this.socks.centerOf(card.id, this.spot)) continue;
      const at = this.stage.project(this.spot),
        gap = distance(at, x, y);
      if (gap >= nearest) continue;
      nearest = gap;
      best = card;
    }
    return best;
  }

  // 숨을 만한 곳(고양이·침대 밑·바구니)이 화면의 어디에 있나
  private nookPoint(place: Hideout): { x: number; y: number } {
    if (place === "cat" && this.cat) {
      const head = this.stage.project(this.cat.crown);
      // 머리 위가 아니라 몸통을 누른다
      return { x: head.x, y: head.y + 24 };
    }
    const [x, y, z] = NOOKS[place === "cat" ? "bed" : place];
    const above = y + 0.12;
    this.spot.set(x, above, z);
    return this.stage.project(this.spot);
  }

  // 누른 자리의 숨을 만한 곳
  private nookAt(x: number, y: number): Hideout | null {
    let best: Hideout | null = null,
      nearest = NOOK_REACH;
    for (const place of HIDEOUTS) {
      const at = this.nookPoint(place),
        gap = distance(at, x, y);
      if (gap >= nearest) continue;
      nearest = gap;
      best = place;
    }
    return best;
  }

  // 고양이가 앉을 자리: 없어진 한 짝이 놓였던 양말 자리 위 — 판정의 자리 번호에서 바로 얻는다(화면의 양말이 아직 움직이는 중이어도 어긋나지 않는다)
  private perch(lost: { cell: number; left: number; place: Hideout }): THREE.Vector3 {
    const spot = spotOf(lost.cell, this.isWide),
      { x, z } = perchOf(spot, lost.left),
      height = lost.place === "cat" && lost.left > 0 ? PERCH_HEIGHT : 0;
    return new THREE.Vector3(x, height, z);
  }

  private show(event: RoundEvent, now: number) {
    switch (event.type) {
      case "flip":
        this.flip(event.id, event.kind);
        break;
      case "match":
        this.stow(event.a, event.b, event.kind, now);
        this.fret(event.strikes);
        break;
      case "miss":
        if (event.isMissed) this.scold(event, now);
        else this.sigh(event.a, event.b, now);
        break;
      case "close":
        this.socks.close(event.a);
        this.socks.close(event.b);
        break;
      case "blocked":
        this.alarmUntil = now + 320;
        break;
      case "load":
        this.load(event.ids, event.index, now);
        break;
      case "cat":
        this.wakeCat();
        break;
      case "swipe":
        this.scatter(event.ids, event.count, now);
        break;
      case "swap":
        this.trade(event, now);
        break;
      case "stir":
        this.stir(event.swaps, now);
        break;
      case "lost":
        this.lose(event.id, event.place, now);
        break;
      case "nudge":
        this.shoo(event.left);
        break;
      case "empty":
        this.comeUpEmpty(event.place);
        break;
      case "found":
        this.find(event.id, now);
        break;
      case "clear":
        this.clear(now);
        break;
      default:
        break;
    }
  }

  // 새 빨래 한 통이 바구니에서 쏟아진다
  private load(ids: number[], index: number, now: number) {
    const since = now + POP_MS,
      word = LOAD_WORDS[index - 1];
    this.pour(ids, BASKET_MOUTH, since);
    this.hud.say(word);
    this.sounds.play("pour");
  }

  // 고양이는 놓친 수만큼 약이 오른다
  private fret(strikes: number) {
    const mood = strikes / CAT_LIMIT;
    this.cat?.setMood(mood);
  }

  private flip(id: number, kind: SockKind) {
    this.socks.open(id, kind);
    // 손은 이미 먹었다 — 몸이 그 양말까지 뒤따라가 짚는다
    if (this.socks.homeOf(id, this.spot)) this.hero?.reach(this.spot);
    const rate = 0.94 + Math.random() * 0.12;
    this.sounds.play("flip", rate);
  }

  // 처음 보는 둘이 안 맞았다: 벌은 없지만 바로 몸으로 답한다 — 둘이 살짝 떨고, 나는 으쓱한다
  private sigh(a: number, b: number, now: number) {
    this.socks.shake(a, now, 0.6);
    this.socks.shake(b, now, 0.6);
    this.hero?.shrug();
    this.sounds.play("flip", 0.6);
    this.streak = 0;
  }

  // 맞춘 둘: 내 손으로 모여 한 뭉치로 말려, 어깨 너머 서랍 칸으로 크게 날아가 통 떨어진다
  private stow(a: Card, b: Card, kind: SockKind, now: number) {
    const hero = this.hero;
    if (!hero) return;
    const { round } = this,
      slot = round.count - 1,
      into = new THREE.Vector3();
    this.dresser.slotAt(slot, into);
    this.socks.stow({
      a: a.id,
      b: b.id,
      kind,
      now,
      hands: hero.hands,
      slot: into,
      onLand: () => {
        // 닿기 전에 고양이가 도로 꺼내 갔거나 새 판이 됐으면 넣지 않는다
        if (this.round !== round || round.drawer[slot] !== kind) return;
        this.dresser.put(slot, kind);
        this.sounds.play("plop", 1.5);
        this.stage.bump(0.22);
      },
    });
    const rollSeconds = (POP_MS + GATHER_MS + ROLL_MS) / 1000;
    hero.rollAndThrow(rollSeconds);
    const steps = Math.min(this.streak, 6),
      rate = 1 + steps * 0.06;
    this.sounds.play("match", rate);
    this.streak += 1;
    this.showCount();
  }

  private showCount() {
    const goal = this.isGoalOn ? GOAL : null;
    this.hud.setCount(this.round.count, goal);
  }

  // 아까 본 것을 두고 틀렸다: 둘이 떨고, 놓친 짝이 '나 여기 있었는데' 하고 들썩이고, 나는 머리를 긁는다
  private scold(event: Extract<RoundEvent, { type: "miss" }>, now: number) {
    this.socks.shake(event.a, now);
    this.socks.shake(event.b, now);
    const soon = now + 160;
    if (event.mate !== null) this.socks.hop(event.mate, soon);
    const turn = this.missed % MISSED_WORDS.length;
    this.hud.say(MISSED_WORDS[turn]);
    this.missed += 1;
    this.streak = 0;
    const seconds = SCOLD_MS / 1000;
    this.hero?.scratch(seconds);
    this.fret(event.strikes);
    this.sounds.play("miss");
    this.stage.bump(0.4);
  }

  // 고양이가 깨어 서랍장 위로 올라앉는다
  private wakeCat() {
    this.spot.set(0.42, 0, -1.5);
    this.cat?.hopTo(this.spot, 0.4, null);
    this.cat?.hopTo(CHEST_TOP, 0.45);
    this.hud.say(CAT_WORD, 3.4);
    this.sounds.play("mew");
  }

  // 고양이가 서랍 앞으로 뛰어내려 앞발로 한 켤레를 꺼내고, 두 짝이 러그로 도로 흩어진다
  private scatter(ids: number[], slot: number, now: number) {
    const { round } = this;
    const leap = PAW_MS / 1000;
    this.cat?.hopTo(CHEST_FOOT, leap, Math.PI);
    this.cat?.then(() => this.cat?.swat());
    this.dresser.slotAt(slot, this.from);
    const from = this.from.clone();
    const since = now + PAW_MS + 120;
    this.pour(ids, from, since);
    this.hud.frame.after(PAW_MS, () => {
      if (this.round !== round) return;
      this.dresser.take(slot);
      this.sounds.play("swipe");
    });
    this.hud.frame.after(1000, () => this.sendCatHome());
    this.showCount();
    this.hud.say(SWIPE_WORD);
    this.hero?.gasp();
    this.streak = 0;
  }

  // 할 일이 끝난 고양이는 서랍장 위로 돌아간다(양말을 깔고 앉았으면 그대로 있는다)
  private sendCatHome() {
    const isHome = this.lost !== null || this.clearedAt !== null;
    if (isHome || performance.now() < this.tradeFreeAt) return;
    this.cat?.hopTo(CHEST_TOP, 0.5);
  }

  // 고양이가 두 장의 자리를 바꾼다: 그 사이로 뛰어와 두 장을 짚어 보이고(둘이 들썩인다), 앞발로 쳐서 서로 비켜 지나가게 민다.
  // 잇달아 바꾸면 앞의 것이 끝난 뒤에 다음 것을 짚는다 — 한 번에 한 쌍만 움직여야 눈이 따라간다
  private trade(event: Extract<RoundEvent, { type: "swap" }>, now: number) {
    const { round } = this,
      soonest = now + SWAP_WAIT_MS,
      free = this.tradeFreeAt + SWAP_GAP_MS,
      since = Math.max(soonest, free),
      moveAt = since + POINT_MS,
      until = moveAt + SWAP_MS;
    this.tradeFreeAt = until;
    const toA = spotOf(event.toA, this.isWide),
      toB = spotOf(event.toB, this.isWide);
    this.hud.frame.after(since - now, () => {
      // 한 짝이 없어진 뒤에는 고양이가 그 자리를 지킨다
      if (this.round !== round || this.lost) return;
      // 두 장의 가운데 바로 뒤에 선다(양말을 가리지 않게)
      const middleX = (toA.x + toB.x) / 2,
        middleZ = (toA.z + toB.z) / 2 - 0.3;
      this.spot.set(middleX, 0, middleZ);
      const leap = (POINT_MS / 1000) * 0.8,
        soon = since + 120;
      this.cat?.hopTo(this.spot, leap);
      this.socks.hop(event.a, soon);
      this.socks.hop(event.b, soon);
    });
    this.hud.frame.after(moveAt - now, () => {
      // 없어진 뒤라면 남은 양말은 이미 제자리에 가 있다
      if (this.round !== round || this.lost) return;
      this.cat?.swat();
      this.socks.slide(event.a, toA, moveAt, SWAP_MS, 0.2);
      this.socks.slide(event.b, toB, moveAt, SWAP_MS, 0.2);
      const rate = this.swaps % 2 === 0 ? 1 : 1.12;
      this.sounds.play("swap", rate);
    });
    this.hud.frame.after(until - now + 200, () => this.sendCatHome());
    if (this.swaps === 0) this.hud.say(SWAP_WORD);
    this.swaps += 1;
  }

  // 아홉 켤레: 고양이가 더미 한가운데로 뛰어든다 — 덮인 양말이 다 같이 들썩이고, 두 쌍이 서로 자리를 바꾼다
  private stir(swaps: Trade[], now: number) {
    const { round } = this,
      leap = 0.36,
      landAt = now + leap * 1000,
      moveMs = STIR_MS - leap * 1000 - 120;
    this.tradeFreeAt = now + STIR_MS;
    const first = spotOf(swaps[0].toA, this.isWide),
      second = spotOf(swaps[0].toB, this.isWide);
    const middleX = (first.x + second.x) / 2,
      middleZ = (first.z + second.z) / 2;
    this.spot.set(middleX, 0, middleZ);
    this.cat?.hopTo(this.spot, leap);
    this.cat?.then(() => {
      if (this.round !== round) return;
      this.cat?.swat();
      this.sounds.play("swap", 0.85);
      this.stage.bump(0.5);
    });
    for (const card of round.cards.values()) if (!card.isUp) this.socks.hop(card.id, landAt);
    for (const { a, b, toA, toB } of swaps) {
      const spotA = spotOf(toA, this.isWide),
        spotB = spotOf(toB, this.isWide);
      this.socks.slide(a, spotA, landAt, moveMs, 0.26);
      this.socks.slide(b, spotB, landAt, moveMs, 0.26);
    }
    this.hud.frame.after(STIR_MS + 500, () => this.sendCatHome());
    this.hud.say(STIR_WORD, 1.6);
    this.hero?.gasp(1);
    this.sounds.play("mew", 1.2);
    this.streak = 0;
  }

  // 마지막 한 짝이 없어졌다: 고양이가 그 자리에 식빵처럼 앉고, 한 짝은 그 밑이나 침대 밑이나 바구니 속에 있다
  private lose(id: number, place: Hideout, now: number) {
    const card = this.round.cards.get(id);
    if (!card) return;
    this.lost = { id, place, cell: card.cell, left: SIT_NUDGES };
    // 고양이가 바꾸던 자리는 지금 다 끝낸다 — 남은 양말도 고양이도 판정의 자리에 있어야 한다
    for (const each of this.round.cards.values()) {
      const spot = spotOf(each.cell, this.isWide);
      this.socks.slide(each.id, spot, now, 180, 0);
    }
    if (place !== "cat") {
      const [x, y, z] = NOOKS[place];
      this.spot.set(x, y, z);
      const since = now + 180;
      this.socks.stash(id, this.spot, since, 360);
    }
    const perch = this.perch(this.lost);
    this.cat?.hopTo(perch, 0.42);
    this.cat?.then(() => this.sounds.play("plop"));
    this.peekAt = now + PEEK_EVERY_MS;
    this.hud.say(LOST_WORD, 2.6);
    this.sounds.play("mew");
    this.hero?.gasp(0.9);
  }

  // 고양이 밑에 있다: 맞을 때마다 납작해지며 뒤로 밀려나 양말이 조금씩 드러난다
  private shoo(left: number) {
    const { lost, cat } = this;
    if (!lost || !cat) return;
    const before = this.perch(lost);
    lost.left = left;
    const after = this.perch(lost);
    this.hero?.shoo(before);
    const dx = after.x - before.x,
      dz = after.z - before.z;
    cat.nudge(dx, dz);
    const hits = SIT_NUDGES - left,
      rate = 0.9 + hits * 0.12;
    this.sounds.play("pat", rate);
    this.stage.bump(0.25);
    if (hits === 1) this.hud.say(NUDGE_WORD);
  }

  // 뒤진 곳에 없다: 그쪽으로 손을 휘젓고 한마디 — 고양이는 꿈쩍만 한다
  private comeUpEmpty(place: Hideout) {
    const { cat } = this;
    if (place === "cat" && cat) {
      this.hero?.shoo(cat.root.position);
      cat.nudge(0, 0);
      this.sounds.play("mew", 1.3);
    } else if (place !== "cat") {
      const [x, y, z] = NOOKS[place];
      this.spot.set(x, y, z);
      this.hero?.shoo(this.spot);
      this.sounds.play("pat", 0.75);
    }
    const turn = this.empties % EMPTY_WORDS.length;
    this.hud.say(EMPTY_WORDS[turn]);
    this.empties += 1;
  }

  // 찾았다: 한 짝이 제자리로 날아 돌아오고, 고양이는 옆으로 비킨다
  private find(id: number, now: number) {
    const { lost } = this,
      card = this.round.cards.get(id);
    if (!lost || !card) return;
    const spot = spotOf(card.cell, this.isWide);
    lost.left = 0;
    const aside = this.perch(lost),
      since = now + 80,
      landed = now + 560;
    this.cat?.hopTo(aside, 0.34);
    this.lost = null;
    this.socks.slide(id, spot, since, 460, 0);
    this.socks.hop(id, landed);
    this.hero?.gasp(0.8);
    this.hud.say(FOUND_WORD, 1.5);
    this.sounds.play("match", 1.3);
    this.sounds.play("mew", 1.15);
    this.stage.bump(0.3);
  }

  private clear(now: number) {
    this.clearedAt = now;
    const { round } = this,
      still = () => this.round === round;
    this.hud.frame.after(SHUT_AT_MS, () => {
      if (!still()) return;
      this.dresser.close(true);
      this.sounds.play("shut");
    });
    if (!this.isGoalOn) {
      this.hud.frame.after(SHUT_AT_MS + 700, () => this.keepPlaying());
      return;
    }
    const started = this.startedAt ?? now,
      elapsed = now - started,
      seconds = recordSeconds(elapsed),
      // 최고 기록은 onClear 가 이번 기록을 적기 전에 읽어 둔다
      before = this.host.best();
    this.hud.frame.setClock(seconds);
    this.host.onClear({ seconds });
    const title = recordText(seconds),
      extra = recordLine(seconds, before) ?? "",
      tally = tallyLine(round.missCount, round.swipeCount);
    this.result = { title, extra, tally };
    this.sounds.play("win");
    this.hud.frame.after(REST_AT_MS, () => {
      this.hero?.rest();
      this.hud.frame.after(620, () => this.sounds.play("plop", 0.85));
    });
    this.hud.frame.after(CUDDLE_AT_MS, () => {
      // 고양이도 따라와 배 위에 식빵처럼 앉는다
      this.spot.copy(BED_REST);
      this.spot.x += 0.25;
      this.spot.y += 0.42;
      this.cat?.hopTo(this.spot, 0.5, 0.4);
      this.cat?.then(() => this.sounds.play("mew", 0.9));
    });
    this.hud.frame.after(ENDING_AT_MS, () => this.showEnding(FINISH_AFTER_MS));
    // 끝 화면이 뜨면 손길이 캔버스가 아니라 그 위에 떨어진다 — 넘기기는 창에서 듣는다
    addEventListener("pointerdown", this.onSkip);
  }

  private showEnding(finishAfter: number) {
    const result = this.result;
    if (!result || this.isEndingShown) return;
    this.isEndingShown = true;
    const { frame } = this.hud;
    frame.showEnding(ENDING_NOTE, result.title, 30, result.extra);
    // 다음 판에 줄일 것: 헛짚은 수와 고양이에게 뺏긴 켤레
    const tally = document.createElement("div");
    tally.textContent = result.tally;
    tally.style.marginTop = "12px";
    tally.style.fontSize = "16px";
    tally.style.fontWeight = "600";
    tally.style.fontVariantNumeric = "tabular-nums";
    frame.ending.append(tally);
    this.hud.frame.after(finishAfter, () => this.host.onFinished());
  }

  // 손이 급한 사람은 끝 장면을 눌러 넘긴다 — 깬 직후의 누름은 마지막 양말을 누르던 손이라 받지 않는다
  private readonly onSkip = (event: PointerEvent) => {
    const isButton = event.target instanceof Element && event.target.closest("button") !== null;
    if (this.clearedAt === null || isButton) return;
    const sinceClear = performance.now() - this.clearedAt;
    if (sinceClear >= SKIP_FROM_MS) this.showEnding(FINISH_AFTER_SKIP_MS);
  };

  private readonly tick = (time: number) => {
    if (this.stopped) return;
    this.raf = requestAnimationFrame(this.tick);
    const elapsed = (time - this.last) / 1000;
    this.last = time;
    const dt = Math.min(MAX_STEP, elapsed),
      now = performance.now();
    const settled = this.round.settle(now);
    for (const each of settled) this.show(each, now);
    if (this.isGoalOn && this.startedAt !== null && this.clearedAt === null) {
      const seconds = (now - this.startedAt) / 1000;
      this.hud.frame.setClock(seconds);
    }
    this.paint(now, dt);
    this.stage.render();
  };

  // 판정의 결과를 화면으로
  private paint(now: number, dt: number) {
    const { hero, cat, stage, round } = this;
    if (!hero || !cat) return;
    const isBlocked = round.isBlocked(now);
    hero.update(dt);
    this.socks.update(now, dt, isBlocked);
    this.dresser.update(dt);
    cat.update(dt);
    const cut = this.cutAt(now);
    stage.update(dt, cut);
    this.peek(now);
    const head = stage.project(hero.crown);
    this.hud.update(dt, head);
    const isWatching = round.isCatHere && this.clearedAt === null && !this.lost,
      catHead = isWatching ? stage.project(cat.crown) : null;
    this.hud.showMarks(catHead, round.catStrikes, CAT_LIMIT, now < this.alarmUntil);
    this.demo(now);
  }

  // 끝 장면의 카메라: 서랍이 닫히는 것을 가까이서 보고, 침대로 간다(목표 없이 놀 때는 방을 그대로 본다)
  private cutAt(now: number): Cut | null {
    if (this.clearedAt === null || !this.isGoalOn) return null;
    const since = now - this.clearedAt;
    if (since < CHEST_CUT_AT_MS) return null;
    return since < REST_AT_MS ? "chest" : "bed";
  }

  // 침대 밑이나 바구니에 숨은 한 짝은 이따금 들썩인다 — 눈 밝은 손은 그걸 보고 바로 찾는다
  private peek(now: number) {
    const { lost } = this;
    if (!lost || lost.place === "cat" || now < this.peekAt) return;
    this.peekAt = now + PEEK_EVERY_MS;
    this.socks.hop(lost.id, now);
  }

  // 시작 시연: 첫 양말을 뒤집기 전에는 손이 맨 앞의 두 장을 번갈아 톡톡 짚는다
  private demo(now: number) {
    if (this.startedAt !== null) {
      this.hud.showFinger(null);
      return;
    }
    const lap = (now % DEMO_MS) / DEMO_MS,
      isSecond = lap >= 0.5,
      beat = isSecond ? lap * 2 - 1 : lap * 2,
      swing = (beat / 0.3) * Math.PI,
      press = beat < 0.3 ? Math.sin(swing) : 0;
    const cards = [...this.round.cards.values()].sort((a, b) => a.cell - b.cell),
      card = cards[isSecond ? 2 : 1];
    if (!card || !this.socks.centerOf(card.id, this.spot)) {
      this.hud.showFinger(null);
      return;
    }
    const at = this.stage.project(this.spot);
    this.hud.showFinger(at, press);
  }

  private probe(): Probe {
    const now = performance.now(),
      { round } = this,
      cards: Probe["cards"] = [];
    for (const card of round.cards.values()) {
      if (card.id === this.lost?.id || !this.socks.centerOf(card.id, this.spot)) continue;
      const { x, y } = this.stage.project(this.spot);
      cards.push({ id: card.id, x, y, kind: card.kind, isUp: card.isUp });
    }
    return {
      count: round.count,
      strikes: round.catStrikes,
      isCleared: round.isCleared,
      isBlocked: round.isBlocked(now),
      nooks: this.lost ? HIDEOUTS.map((place) => ({ place, ...this.nookPoint(place) })) : [],
      cards,
    };
  }
}

/* ─── 내부 ─────────────────────────── */

// 화면의 한 점에서 (x, y) 까지(px)
function distance(at: { x: number; y: number }, x: number, y: number): number {
  const dx = at.x - x,
    dy = at.y - y;
  return Math.hypot(dx, dy);
}
