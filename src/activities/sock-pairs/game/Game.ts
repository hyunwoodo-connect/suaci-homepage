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
  ENDING_NOTE,
  LOAD_WORDS,
  MISSED_WORDS,
  SIT_WORD,
  SWAP_WORD,
  SWIPE_WORD,
} from "./copy";
import type { Probe } from "./debug";
import { devSeed, exposeProbe } from "./debug";
import { CHEST_FOOT, CHEST_TOP, Dresser } from "./dresser";
import { Hero } from "./hero";
import { Hud } from "./hud";
import type { SockKind } from "./kinds";
import { GOAL, seeded } from "./kinds";
import { BASKET_MOUTH, BED_FOOT, BED_REST, Room } from "./room";
import type { Card, RoundEvent } from "./round";
import { CAT_LIMIT, Round, SCOLD_MS } from "./round";
import { GATHER_MS, POP_MS, ROLL_MS, Socks, TUCK_MS } from "./socks";
import { spotOf } from "./spots";
import { Stage } from "./stage";

// 게임의 진행: 받기 → 첫 양말(시계 시작) → 뒤집어 짝 맞추기 → 열일곱 켤레를 넣으면 서랍이 닫히고 침대에 눕는다.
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
/** 깔고 앉은 고양이가 한 번 맞을 때마다 밀려나는 폭(m) */
const NUDGE_SCOOT = 0.2;
/** 시작 시연(손이 두 장을 톡톡)의 한 바퀴(ms) */
const DEMO_MS = 1900;
/** 끝 장면(깬 뒤 ms): 서랍이 닫힌다 → 침대에 눕는다 → 고양이가 배 위로 → 끝 화면 → 랜덤박스 */
const SHUT_AT_MS = 1050,
  REST_AT_MS = 1500,
  CUDDLE_AT_MS = 2350,
  ENDING_AT_MS = 4000,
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
  private result: { title: string; extra: string } | null = null;
  private isEndingShown = false;
  /** 놓친 횟수(말을 돌려 가며 하려고) · 자리 바꾸기를 본 횟수 · 잇달아 맞춘 수 */
  private missed = 0;
  private swaps = 0;
  private streak = 0;
  /** 앞의 자리 바꾸기가 끝나는 때(ms) */
  private tradeFreeAt = 0;
  /** 묶인 손이 또 눌러 고양이 머리 위의 표시가 떠는 때까지(ms) */
  private alarmUntil = 0;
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
    const yaw = this.isWide ? 0.72 : 0;
    this.hero?.face(yaw);
    for (const card of this.round.cards.values()) this.seat(card);
    // 안내 한 줄은 내 발치(양말 더미의 위)에 둔다 — 아래에 두면 맨 앞줄 양말을 가린다
    const { tip } = this.hud.frame;
    tip.style.padding = "10px 18px";
    tip.style.fontSize = "15px";
    if (this.hero) this.stage.render();
  }

  // 양말을 제 자리 번호의 자리에 둔다
  private seat(card: Card) {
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
      card = this.cardAt(x, y);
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

  // 누른 자리의 양말: 지금 보이는 곳으로 찾는다(고양이가 옮기는 중에도 보이는 것이 눌린다). 깔고 앉은 고양이를 눌러도 그 양말이다
  private cardAt(x: number, y: number): Card | undefined {
    let best: Card | undefined,
      nearest = TOUCH_REACH;
    const sat = this.round.sitId;
    for (const card of this.round.cards.values()) {
      if (!this.socks.centerOf(card.id, this.spot)) continue;
      const at = this.stage.project(this.spot);
      let gap = distance(at, x, y);
      if (card.id === sat && this.cat && !this.cat.isBusy) {
        const cat = this.stage.project(this.cat.crown),
          // 머리 위가 아니라 몸통을 누른다
          bodyY = y - 24,
          catGap = distance(cat, x, bodyY);
        gap = Math.min(gap, catGap);
      }
      if (gap >= nearest) continue;
      nearest = gap;
      best = card;
    }
    return best;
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
        else this.hero?.wonder();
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
      case "sit":
        this.perch(event.id);
        break;
      case "nudge":
        this.shoo(event.id, event.left, now);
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
    if (this.socks.centerOf(id, this.spot)) this.hero?.reach(this.spot);
    const rate = 0.94 + Math.random() * 0.12;
    this.sounds.play("flip", rate);
  }

  // 맞춘 둘: 내 손으로 모여 한 뭉치로 말려 서랍 칸으로 간다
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
      },
    });
    const rollSeconds = (POP_MS + GATHER_MS + ROLL_MS) / 1000,
      tuckSeconds = (TUCK_MS + 160) / 1000;
    hero.rollAndTuck(rollSeconds, tuckSeconds);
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
    const isHome = this.round.sitId !== null || this.clearedAt !== null;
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
      if (this.round !== round) return;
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
      if (this.round !== round) return;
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

  // 마지막 켤레의 한 짝 위에 고양이가 식빵처럼 앉는다
  private perch(id: number) {
    if (!this.socks.homeOf(id, this.spot)) return;
    this.spot.y = 0.08;
    this.cat?.hopTo(this.spot, 0.42);
    this.cat?.then(() => this.sounds.play("plop"));
    this.hud.say(SIT_WORD, 1.8);
    this.sounds.play("mew");
  }

  // 깔고 앉은 고양이를 쳤다: 맞을 때마다 납작해지며 옆으로 성큼 밀려나고, 다 맞으면 옆으로 뛰어내려 앉는다
  private shoo(id: number, left: number, now: number) {
    if (!this.socks.homeOf(id, this.spot)) return;
    // 더미의 가운데 쪽으로 밀려난다 — 화면 밖으로 나가지 않게
    const middle = spotOf(5, this.isWide).x,
      side = this.spot.x > middle ? -1 : 1;
    this.hero?.shoo(this.spot);
    const hits = 3 - left,
      rate = 0.9 + hits * 0.12;
    this.sounds.play("pat", rate);
    this.stage.bump(0.25);
    if (left > 0) {
      const scoot = side * NUDGE_SCOOT;
      this.cat?.nudge(scoot, -0.04);
      return;
    }
    this.spot.x += side * 0.62;
    this.spot.z -= 0.12;
    this.cat?.hopTo(this.spot, 0.36);
    this.sounds.play("mew", 1.15);
    // 풀려난 양말이 '여기 있어' 하고 한 번 들썩인다
    const soon = now + 200;
    this.socks.hop(id, soon);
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
      extra = recordLine(seconds, before) ?? "";
    this.result = { title, extra };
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
    this.hud.frame.showEnding(ENDING_NOTE, result.title, 30, result.extra);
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
    const isBlocked = round.isBlocked(now),
      isResting = this.clearedAt !== null && now - this.clearedAt > REST_AT_MS;
    hero.update(dt);
    this.socks.update(now, dt, isBlocked);
    this.dresser.update(dt);
    cat.update(dt);
    stage.update(dt, isResting && this.isGoalOn);
    const head = stage.project(hero.crown);
    this.hud.update(dt, head);
    const isWatching = round.isCatHere && this.clearedAt === null,
      catHead = isWatching ? stage.project(cat.crown) : null;
    this.hud.showMarks(catHead, round.catStrikes, now < this.alarmUntil);
    this.demo(now);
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
      if (!this.socks.centerOf(card.id, this.spot)) continue;
      const { x, y } = this.stage.project(this.spot);
      cards.push({ id: card.id, x, y, kind: card.kind, isUp: card.isUp });
    }
    return {
      count: round.count,
      strikes: round.catStrikes,
      isCleared: round.isCleared,
      isBlocked: round.isBlocked(now),
      sat: round.sitId,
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
