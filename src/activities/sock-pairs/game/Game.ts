import * as THREE from "three";

import type { GameHost } from "@/activities/game";
import { Bits } from "@/lib/game-kit/bits";
import { isPcScreen } from "@/lib/game-kit/dom";
import { fetchCast } from "@/lib/game-kit/fetch";
import { Loop } from "@/lib/game-kit/loop";
import { seeded } from "@/lib/game-kit/random";
import { RoundClock } from "@/lib/game-kit/round-clock";
import { Sounds } from "@/lib/game-kit/sound";
import { tallyLine } from "@/lib/game-words";

import { Aim } from "./aim";
import type { Props } from "./assets";
import { BUNDLE, MODELS, SOUNDS } from "./assets";
import { Cat } from "./cat";
import { COMBO_WORD, FOOT_WORD, MISS_WORD, PAIR_WORD, STEAL_WORD } from "./copy";
import type { Probe } from "./debug";
import { devSeed, exposeProbe } from "./debug";
import { demoAt } from "./demo";
import { Dresser } from "./dresser";
import { Finale } from "./finale";
import { Footwear } from "./footwear";
import { Hero } from "./hero";
import { Hud } from "./hud";
import { GOAL } from "./kinds";
import { LastSock } from "./lastSock";
import { Mischief } from "./mischief";
import { KIND_COLORS } from "./patterns";
import { Pile } from "./pile";
import { BASKET_MOUTH, Room } from "./room";
import type { RoundEvent } from "./rules";
import { Round } from "./rules";
import { Socks } from "./socks";
import { Stage } from "./stage";

// 게임의 진행: 받기 → 방바닥에 양말 네 켤레가 흩어져 있고 손 그림이 같은 무늬 둘을 차례로 누른다 → 한 짝을 누르면 들리고(이때 시계 시작),
// 같은 무늬의 다른 한 짝을 누르면 둘이 만나 돌돌 말려 서랍으로 날아간다. 다른 무늬면 MISS — 둘 다 떨고 손이 잠깐 묶인다
// → 맞출수록 바구니에서 새 양말이 쏟아져 더미가 촘촘해지고, 고양이가 눌러앉고 물고 달아난다(누르면 비키고 뱉는다)
// → 마지막 한 짝의 짝은 내 발에 신겨 있다 → 열두 켤레를 넣으면 서랍이 닫히고 소파에 벌렁 눕는다(finale).
// 판정은 rules, 그리기는 room·pile·socks·dresser·cat·hero·stage, 글자는 hud 가 한다. 여기서는 일이 일어난 순서대로 그들을 부른다

/** 한 프레임은 길어도 이만큼(초) */
const MAX_STEP = 0.05;
/** 해가 지는 켤레 수 */
const NIGHT_FROM = 6;

/** 양말 한 짝 어디 갔어 */
export class Game {
  private readonly stage: Stage;
  private readonly room = new Room();
  private readonly socks = new Socks();
  private readonly dresser = new Dresser(this.socks);
  private readonly pile = new Pile(this.socks);
  private readonly bits = new Bits();
  private readonly sounds = new Sounds(SOUNDS);
  private readonly hud: Hud;
  private readonly hideProbe: () => void;
  private readonly footwear = new Footwear(this.socks);
  private readonly finale: Finale;
  private readonly aim: Aim;
  private hero: Hero | null = null;
  private cat: Cat | null = null;
  private mischief: Mischief | null = null;
  private round: Round;
  private isGoalOn = true;
  private readonly clock: RoundClock;
  private isNight = false;
  /** 처음 한 짝을 들었나(그 전에는 손 그림이 하는 법을 보인다) */
  private hasBegun = false;
  private readonly lastSock: LastSock;
  private readonly loop = new Loop((elapsed) => this.tick(elapsed));
  private readonly sizer: ResizeObserver;
  private readonly spot = new THREE.Vector3();

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly host: GameHost,
  ) {
    this.stage = new Stage(canvas);
    const { scene } = this.stage,
      parts = [this.room, this.socks, this.dresser, this.pile];
    scene.add(...parts.map((part) => part.root), ...this.footwear.roots, this.bits.mesh);
    const parent = canvas.parentElement ?? document.body;
    this.hud = new Hud(parent, this.sounds.isMuted, {
      onLeave: () => host.onLeave(),
      onMute: (isMuted) => this.sounds.setMuted(isMuted),
    });
    this.clock = new RoundClock(host, this.hud.frame);
    this.finale = new Finale(host, this.hud, this.stage, this.sounds);
    this.aim = new Aim(this.stage, this.pile);
    this.lastSock = new LastSock(this.hud);
    this.round = this.newRound();
    this.hideProbe = exposeProbe(() => this.probe());
    canvas.addEventListener("pointerdown", this.onTap);
    this.sizer = new ResizeObserver(() => this.resize());
    this.sizer.observe(canvas);
    this.resize();
  }

  /** 내 아바타와 소품을 받아 방을 차린다 */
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
        isStopped: () => this.loop.isStopped,
      });
      const { cat, basket } = props;
      if (!actor) return;
      if (!cat || !basket) throw new Error("소품을 받지 못했다");
      this.room.furnish(basket);
      this.cat = new Cat(cat);
      this.mischief = new Mischief(this.cat, this.pile, this.dresser, this.sounds);
      this.hero = new Hero(actor);
      this.stage.scene.add(this.hero.root, this.cat.root);
      this.resize();
      this.reset(true);
      this.loop.start();
      this.host.onProgress(1);
    } catch (err) {
      console.error("sock-pairs", err);
      if (!this.loop.isStopped) this.host.onFail();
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
    this.loop.stop();
    this.sizer.disconnect();
    this.canvas.removeEventListener("pointerdown", this.onTap);
    this.finale.dispose();
    this.hideProbe();
    this.hud.dispose();
    this.sounds.dispose();
    this.hero?.dispose();
    this.cat?.dispose();
    this.bits.dispose();
    for (const part of [this.footwear, this.pile, this.dresser, this.socks, this.room])
      part.dispose();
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
    const { round, hero } = this;
    this.isGoalOn = isGoalOn;
    this.clock.reset();
    this.finale.reset();
    this.isNight = false;
    this.hasBegun = false;
    this.lastSock.reset();
    this.stage.setNight(false);
    this.hud.clear();
    this.hud.frame.showTip(true);
    const clock = isGoalOn ? 0 : null;
    this.hud.frame.setClock(clock);
    this.socks.clear();
    this.dresser.empty();
    this.pile.reset();
    for (const sock of round.floor) this.pile.lay(sock);
    hero?.reset();
    this.mischief?.home();
    // 내 발의 한 짝은 처음부터 신겨 있다 — 제목의 답이 눈앞에 숨어 있다
    const foot = round.sockOf(round.footId);
    if (foot) this.footwear.wear(foot.kind);
    this.showCount();
  }

  private resize() {
    this.stage.resize();
    const isPc = isPcScreen(this.canvas);
    this.room.widen(isPc);
    if (this.hero) this.stage.render();
  }

  // 누른다: 손가락 밑의 것(고양이·양말·내 발)을 규칙에 알리고 일어난 일을 보인다
  private readonly onTap = (event: PointerEvent) => {
    const now = performance.now(),
      { hero, cat } = this;
    if (!hero || !cat || this.finale.isOn) return;
    const box = this.canvas.getBoundingClientRect(),
      at = { x: event.clientX - box.left, y: event.clientY - box.top },
      target = this.aim.targetAt(at, this.round, cat, hero);
    if (target === null) return;
    const events = this.round.tap(target, now);
    if (target === "cat" && events.length === 0) this.mischief?.pat();
    for (const each of events) this.show(each, now);
  };

  // 시계는 처음 한 짝을 든 때부터 — 그때 틀에 판이 시작됐다고 알린다
  private begin() {
    if (this.hasBegun || this.finale.isOn) return;
    this.hasBegun = true;
    this.clock.start(this.isGoalOn);
    this.hud.frame.showTip(false);
  }

  private show(event: RoundEvent, now: number) {
    const { pile, hero, sounds, round } = this;
    if (!hero) return;
    switch (event.type) {
      case "pick":
        this.begin();
        pile.pick(event.id);
        sounds.play("flip", 1.25);
        break;
      case "drop":
        pile.pick(null);
        sounds.play("flip", 0.8);
        break;
      case "pair":
        this.pair(event);
        break;
      case "miss":
        this.miss(event, hero);
        break;
      case "pour":
        this.room.pour();
        sounds.play("pour");
        event.socks.forEach((sock, order) => pile.throwIn(sock, BASKET_MOUTH, order));
        this.hud.frame.after(460, () => sounds.play("plop", 1.3));
        break;
      case "clear":
        this.clear(now);
        break;
      default:
        this.mischief?.show(event, round, () => this.round === round, {
          onLeap: () => {
            this.hud.say(STEAL_WORD, 1.5);
            hero.gasp();
          },
          onSwat: () => {
            pile.settle(round);
            this.stage.bump(0.4);
            this.showCount();
          },
        });
    }
    pile.settle(round);
  }

  // 짝이 아니다: 둘 다 떨고 제자리에 남는다
  private miss(event: Extract<RoundEvent, { type: "miss" }>, hero: Hero) {
    const at = this.aim.pointOf(event.ids[1], hero);
    this.pile.shake(event.ids);
    this.hud.pop(MISS_WORD, at, false);
    this.sounds.play("miss");
    this.stage.bump(0.35);
    hero.shrug();
    this.mischief?.fret(event.strikes);
  }

  // 짝이 맞았다: 두 짝이 만나 돌돌 말려 서랍 칸으로 날아간다. 닿으면 수가 오른다
  private pair(event: Extract<RoundEvent, { type: "pair" }>) {
    const { round, hero, pile } = this;
    if (!hero) return;
    const { kind, slot, combo } = event,
      at = this.aim.pointOf(event.ids[1], hero),
      wasOnFoot = event.ids.includes(round.footId);
    pile.pick(null);
    if (wasOnFoot) this.hud.say(FOOT_WORD, 1.6);
    pile.join(event.ids, hero.foot, (met) => {
      this.bits.burst([met.x, met.y, met.z], 12, KIND_COLORS[kind], 2.4);
      const into = this.dresser.slotAt(slot, this.spot);
      this.socks.toss(kind, met, into, performance.now(), () => {
        // 닿기 전에 고양이가 도로 꺼내 갔거나 새 판이 됐으면 넣지 않는다
        if (this.round !== round || round.drawer[slot] !== kind) return;
        this.dresser.put(slot, kind);
        this.sounds.play("plop", 1.5);
        this.stage.bump(0.22);
        this.showCount();
      });
    });
    // 이어 맞출수록 소리가 높아진다
    const steps = combo > 6 ? 6 : combo - 1,
      pitch = 1 + steps * 0.06,
      word = combo > 1 ? `${COMBO_WORD}${combo}` : PAIR_WORD;
    this.sounds.play("match", pitch);
    this.hud.pop(word, at, true);
    hero.cheer();
    this.stage.bump(0.25);
    this.mischief?.fret(round.strikes);
  }

  private showCount() {
    const { round } = this,
      goal = this.isGoalOn ? GOAL : null;
    this.hud.setCount(round.count, goal);
    // 절반을 맞추면 해가 진다 — 스탠드가 켜지고 방이 밤이 된다. 한 번 진 해는 이 판에서 다시 뜨지 않는다
    const isNight = this.isNight || (this.isGoalOn && round.count >= NIGHT_FROM);
    if (isNight && !this.isNight) this.sounds.play("pat", 0.8);
    this.isNight = isNight;
    this.stage.setNight(isNight);
  }

  private clear(now: number) {
    const { round, hero } = this;
    if (!hero) return;
    const last = round.drawer.at(-1) ?? "solid",
      record = this.isGoalOn ? this.clock.stop() : null,
      tally = tallyLine({ misses: round.missCount, combo: round.bestCombo }),
      result = record ? { title: record.title, extra: record.extra, tally } : null;
    if (record) this.host.onClear({ seconds: record.seconds, note: tally });
    this.hud.hush();
    this.finale.start(now, result, {
      onShut: () => this.dresser.close(true),
      onRest: () => {
        // 소파로 뛰어가 눕는다. 두 발에는 마지막에 맞춘 켤레가 신겨 있다
        this.footwear.wearBoth(last);
        hero.rest();
      },
      onCuddle: () => this.mischief?.perch(),
      onAgain: () => this.keepPlaying(),
    });
  }

  private tick(elapsed: number) {
    const dt = Math.min(MAX_STEP, elapsed),
      now = performance.now();
    for (const each of this.round.step(now)) this.show(each, now);
    if (this.isGoalOn) this.clock.show();
    this.paint(now, dt);
    this.stage.render();
  }

  // 판정의 결과를 화면으로
  private paint(now: number, dt: number) {
    const { hero, cat, stage, round } = this;
    if (!hero || !cat) return;
    this.lastSock.update(now, round, hero, this.finale.isOn);
    hero.update(dt);
    cat.update(dt);
    this.room.update(dt);
    this.pile.update(dt);
    this.socks.update(now, dt);
    this.dresser.update(dt);
    this.bits.update(dt);
    const cut = this.finale.cutAt(now);
    stage.update(dt, cut);
    this.room.darken(stage.dusk);
    const isOnFoot = round.sockOf(round.footId)?.where === "foot";
    this.footwear.update(hero, isOnFoot, this.finale.isResting);
    const head = stage.project(hero.crown);
    this.hud.update(dt, head);
    if (!this.hasBegun && !this.finale.isOn && round.picked === null) {
      this.demo(now, hero);
      return;
    }
    this.hud.showFinger(null);
    // 든 것의 짝을 오래 못 찾으면 짝이 꼼지락거린다(고양이가 깔고 앉았으면 고양이가 들썩인다)
    const hint = this.finale.isOn ? null : round.hintAt(now),
      mate = typeof hint === "number" ? hint : null;
    this.pile.nudge(mate);
    if (hint === "cat") this.mischief?.fidget(now);
  }

  // 시작 시연: 손 그림이 같은 무늬 두 짝을 차례로 누른다
  private demo(now: number, hero: Hero) {
    const [first, second] = this.round.firstPair,
      from = this.aim.pointOf(first.id, hero),
      to = this.aim.pointOf(second.id, hero),
      frame = demoAt(now, from, to),
      lifted = frame.isFirstUp ? first.id : null,
      wiggling = frame.isSecondUp ? second.id : null;
    this.hud.showFinger(frame.finger, frame.press);
    this.pile.pick(lifted);
    this.pile.nudge(wiggling);
  }

  private probe(): Probe | null {
    const { hero, cat } = this;
    if (!hero || !cat) return null;
    const now = performance.now();
    return this.aim.probe(this.round, cat, hero, now);
  }
}
