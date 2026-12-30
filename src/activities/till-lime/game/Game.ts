import * as THREE from "three";

import type { GameHost } from "@/activities/game";
import { ease } from "@/lib/avatar/motion";
import { fetchCast } from "@/lib/game-kit/fetch";
import { recordSeconds } from "@/lib/game-kit/frame";
import { Sounds } from "@/lib/game-kit/sound";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";
import { recordLine, recordText } from "@/lib/game-labels";
import { tallyLine } from "@/lib/game-words";

import { TILL_LIME_GOAL } from "../goal";
import { aimsAtTwin, openTwins } from "./aim";
import { BUNDLE, MODELS, SOUNDS } from "./assets";
import { Bodies } from "./bodies";
import { Cat } from "./cat";
import { Controls } from "./controls";
import { CrateView } from "./crateView";
import { FruitView } from "./fruitView";
import { LIME_TIER, radiusOf } from "./fruits";
import { Guide } from "./guide";
import type { HeroAct } from "./hero";
import { Hero } from "./hero";
import { Hud } from "./hud";
import { Juice } from "./juice";
import { AWNING_CREAM, JUICE } from "./palette";
import { clampInside, landingY } from "./physics";
import type { Body } from "./physics";
import type { Round, RoundEvent } from "./round";
import { DROP_GAP, SHAKES, brimOf, dropAt, shakeCrate, startRound, stepRound } from "./round";
import { Shop } from "./shop";
import { Stage } from "./stage";

// 라임이 될 때까지: 그네를 탄 내 아바타가 상자에 과일을 떨어뜨리고, 같은 것끼리 합쳐 라임 둘을 만든다.
// 손에 든 과일의 짝이 상자에서 두근거린다 — 거기에 놓으면 합쳐지고, 딴 데 놓으면 튕겨 나가 손이 한참 빈다.
// 판정은 round 와 physics, 그리기는 나머지가 한다. 여기서는 일이 일어난 순서대로 그들을 부른다

/** 한 프레임은 길어도 이만큼(초) — 다른 탭에 다녀와도 한꺼번에 쏟아지지 않게 */
const MAX_STEP = 0.05;
/** 라임이 나온 순간 느려지는 정도와 그 시간(초) */
const SLOW_RATE = 0.3,
  SLOW_SECONDS = 1.15;
/** 라임이 위의 칸까지 날아가는 시간(초)·날아가는 깊이(m) */
const FLIGHT_SECONDS = 0.72,
  FLIGHT_Z = 1.6;
/** 끝 화면이 뜨기까지와 떠 있는 시간(초) */
const ENDING_AFTER = 3,
  ENDING_SECONDS = 2.4;
/** 화살표 키로 옮기는 빠르기(m/초) */
const KEY_SPEED = 3;
/** 이보다 살살 닿으면 소리를 내지 않는다(m/초) */
const AUDIBLE = 1.2;
/** 합쳐질 때마다 오르는 음(반음) — 펜타토닉이라 어디서 멈춰도 어울린다 */
const SCALE: readonly number[] = [0, 2, 4, 7, 9, 12, 14, 16, 19];
/** 이만큼 이어지면 숫자를 띄운다 */
const CHAIN_FROM = 3;
/** 조작 안내를 거두는 때(떨어뜨린 수) */
const LEARNED_AFTER = 2;
/** 아직 못 놓는 동안의 안내선·짝 고리의 진하기 */
const WAITING_GUIDE = 0.5;
/** 넘칠 듯하다고 소리로 알리는 때(brimOf) */
const BRIM_WARNING = 0.3;
/** 진동(ms): 큰 합체 · 라임 · 빗맞힘 · 쏟아짐 */
const BUZZ_MERGE = 12,
  BUZZ_LIME = 60,
  BUZZ_MISS = 30,
  BUZZ_SPILL: readonly number[] = [40, 50, 40];

/** 무엇을 하는 중: 첫 손길 기다리기 · 놀기 · 깨고 나서 */
type Phase = "ready" | "play" | "ending";

/** 위의 칸으로 날아가는 라임 */
interface Flight {
  from: { x: number; y: number };
  angle: number;
  age: number;
  /** 도착하면 칸에 찰 수 */
  count: number;
}

/** 라임이 될 때까지 */
export class Game {
  private readonly stage: Stage;
  private readonly fruits = new FruitView();
  private readonly crate = new CrateView();
  private readonly shop = new Shop(this.fruits);
  private readonly bodies = new Bodies(this.fruits);
  private readonly juice = new Juice();
  private readonly guide = new Guide();
  private readonly cat = new Cat(this.fruits);
  private readonly sounds = new Sounds(SOUNDS);
  private readonly hud: Hud;
  private readonly controls: Controls;
  private readonly sizer: ResizeObserver;
  private hero: Hero | null = null;
  private round: Round = newRound();
  private phase: Phase = "ready";
  /** 이 상태로 지난 시간(초) */
  private phaseTime = 0;
  private isGoalOn = true;
  private startedAt: number | null = null;
  /** 겨눈 가로 자리(m) */
  private aim = 0;
  private flight: Flight | null = null;
  /** 느린 시간의 남은 초와 지금 시간이 흐르는 빠르기 */
  private slowLeft = 0;
  private pace = 1;
  private cheerLeft = 0;
  private startledLeft = 0;
  private spotlight: Body | null = null;
  /** 지금까지 만든 가장 큰 과일(단계) */
  private reached = 0;
  /** 손이 비기 시작한 때의 길이(초) — 고리가 여기서부터 줄어든다 */
  private waitFrom = 0;
  private hasWarned = false;
  /** 끝 화면의 큰 글(걸린 시간)과 그 아래 한 줄 */
  private record = "";
  private compared = "";
  private isEndingShown = false;
  private isFinished = false;
  private raf = 0;
  private last = 0;
  private stopped = false;
  private readonly spot = new THREE.Vector3();

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly host: GameHost,
  ) {
    this.stage = new Stage(canvas);
    const { scene } = this.stage;
    scene.add(this.shop.root, this.crate.root, this.cat.root, this.fruits.root);
    scene.add(this.guide.root, this.juice.root);
    const parent = canvas.parentElement ?? document.body;
    this.hud = new Hud(parent, TILL_LIME_GOAL.count, SHAKES, this.sounds.isMuted, {
      onLeave: () => host.onLeave(),
      onMute: (isMuted) => this.sounds.setMuted(isMuted),
      onShake: () => this.shake(),
    });
    this.hud.setLimes(0);
    this.hud.setShakes(SHAKES);
    this.hud.setReached(0);
    this.hud.frame.setClock(0);
    this.sizer = new ResizeObserver(() => {
      this.stage.resize();
      this.shop.showShelves(this.stage.isWide);
      this.hud.stepAside(this.stage.isLow);
      if (this.hero) this.stage.render();
    });
    this.sizer.observe(canvas);
    this.controls = new Controls(canvas, {
      onTouch: () => this.begin(),
      onAim: (px) => this.aimAt(px),
      onDrop: () => this.drop(),
      onShake: () => this.shake(),
    });
  }

  /** 고양이와 아바타를 받아 그네에 앉힌다 */
  async open() {
    try {
      const actor = await fetchCast({
        bundle: BUNDLE,
        models: MODELS,
        locks: () => this.host.locks(),
        onProp: (_key, scene) => this.cat.dress(scene),
        onProgress: (ratio) => this.host.onProgress(ratio),
        isStopped: () => this.stopped,
      });
      if (!actor) return;
      this.hero = new Hero(actor, this.fruits);
      this.stage.scene.add(this.hero.root);
      this.last = performance.now();
      this.raf = requestAnimationFrame(this.tick);
      this.host.onProgress(1);
    } catch (err) {
      console.error("till-lime", err);
      if (!this.stopped) this.host.onFail();
    }
  }

  /** 한 번 더: 빈 상자부터 */
  playAgain() {
    this.hud.frame.clear();
    this.isGoalOn = true;
    this.startedAt = null;
    this.round = newRound();
    this.bodies.clear();
    this.cat.reset();
    this.calm();
    this.crate.setStocked(false);
    this.hud.setTally(null);
    this.hud.setLimes(0);
    this.hud.setShakes(SHAKES);
    this.hud.showButton(true);
    this.hud.setReached(0);
    this.hud.frame.setClock(0);
    this.hud.frame.showTip(true);
    this.go("ready");
  }

  /** 박스를 닫고 계속 논다: 쌓인 과일 그대로, 시계 없이 */
  keepPlaying() {
    this.hud.frame.clear();
    this.isGoalOn = false;
    this.calm();
    this.hud.frame.setClock(null);
    this.hud.setTally(this.round.limes);
    this.hud.showButton(true);
    this.go("play");
  }

  /** 멈추고 만든 것을 모두 치운다 */
  stop() {
    this.stopped = true;
    cancelAnimationFrame(this.raf);
    this.sizer.disconnect();
    this.controls.dispose();
    this.hud.dispose();
    this.sounds.dispose();
    this.hero?.dispose();
    this.cat.dispose();
    this.guide.dispose();
    this.juice.dispose();
    this.shop.dispose();
    this.crate.dispose();
    this.fruits.dispose();
    this.stage.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  private readonly tick = (now: number) => {
    if (this.stopped) return;
    this.raf = requestAnimationFrame(this.tick);
    const elapsed = (now - this.last) / 1000;
    this.last = now;
    const dt = Math.min(MAX_STEP, elapsed);
    this.update(dt);
    this.stage.render();
  };

  private go(phase: Phase) {
    this.phase = phase;
    this.phaseTime = 0;
    this.isEndingShown = false;
    this.isFinished = false;
  }

  // 느린 시간·만세·날아가던 라임을 거둔다
  private calm() {
    this.flight = null;
    this.spotlight = null;
    this.slowLeft = 0;
    this.pace = 1;
    this.cheerLeft = 0;
    this.startledLeft = 0;
    this.reached = 0;
    this.waitFrom = 0;
    this.hasWarned = false;
  }

  private begin() {
    if (this.phase !== "ready") return;
    this.startedAt = performance.now();
    this.host.onRound();
    this.go("play");
  }

  private aimAt(px: number) {
    if (this.phase === "ending") return;
    this.stage.unproject(px, 0, 0, this.spot);
    this.aim = this.spot.x;
  }

  private drop() {
    if (this.phase === "play") dropAt(this.round, this.aim);
  }

  private shake() {
    if (this.phase === "ready") this.begin();
    if (this.phase !== "play" || !shakeCrate(this.round)) return;
    this.sounds.play("shake");
    this.crate.shake(1);
    this.hud.setShakes(this.round.shakes);
    if (!REDUCED_MOTION) this.stage.bump(0.35);
  }

  private update(dt: number) {
    const hero = this.hero;
    if (!hero) return;
    this.phaseTime += dt;
    this.slowLeft = countDown(this.slowLeft, dt);
    this.cheerLeft = countDown(this.cheerLeft, dt);
    this.startledLeft = countDown(this.startledLeft, dt);
    const wantedPace = this.slowLeft > 0 ? SLOW_RATE : 1,
      paceRate = this.slowLeft > 0 ? 30 : 6;
    this.pace += (wantedPace - this.pace) * ease(paceRate, dt);
    const slowed = dt * this.pace;

    const held = radiusOf(this.round.held);
    const pushed = this.aim + this.controls.push * KEY_SPEED * dt;
    this.aim = clampInside(pushed, held);
    for (const event of stepRound(this.round, slowed)) this.react(event, hero);
    if (this.isGoalOn && this.startedAt !== null) {
      const seconds = (performance.now() - this.startedAt) / 1000;
      this.hud.frame.setClock(seconds);
    }
    if (this.phase === "ending") this.end();
    this.paint(hero, dt, slowed);
  }

  private react(event: RoundEvent, hero: Hero) {
    if (event.type === "drop") {
      this.bodies.release(event.body, hero.grip);
      const rate = 1.25 - radiusOf(event.body.tier) * 0.9;
      this.sounds.play("drop", rate);
    }
    if (event.type === "land") this.land(event.body, event.speed);
    if (event.type === "merge") this.merge(event.body, event.from, event.chain);
    if (event.type === "lime") this.bloom(event.body);
    if (event.type === "pick") this.pick(event.body);
    if (event.type === "miss") this.miss(event.body, event.twins);
    if (event.type === "spill") this.spill(event.bodies);
  }

  private land(body: Body, speed: number) {
    const hardness = speed / 8,
      power = Math.min(1, hardness);
    this.bodies.squish(body, power);
    if (speed < AUDIBLE) return;
    const rate = 1.5 - body.r * 1.1 + Math.random() * 0.12;
    this.sounds.play("land", rate);
  }

  private merge(body: Body, from: readonly [Body, Body], chain: number) {
    this.bodies.merge(body, from);
    for (const other of this.round.world.bodies) {
      if (other === body) continue;
      const dx = other.x - body.x,
        dy = other.y - body.y,
        apart = Math.hypot(dx, dy) - other.r;
      if (apart < radiusOf(body.tier) + 0.15) this.bodies.squish(other, 0.35);
    }
    const { x, y, tier } = body;
    if (tier > this.reached) {
      this.reached = tier;
      this.hud.setReached(tier);
    }
    const r = radiusOf(tier),
      halo = r * 1.25,
      color = JUICE[tier - 1],
      count = 7 + tier * 2,
      power = 1.6 + tier * 0.35;
    this.juice.splash(x, y, r, { color, count, power });
    if (!REDUCED_MOTION) this.juice.ring(x, y, halo, AWNING_CREAM);
    if (tier === LIME_TIER) return;
    // 연쇄가 이어질수록 오르고, 큰 과일일수록 낮게 울린다
    const note = SCALE[Math.min(SCALE.length, chain) - 1] - tier * 1.2,
      rate = 1.12 * 2 ** (note / 12);
    this.sounds.play("pop", rate);
    const jolt = 0.16 * (tier - 3);
    if (!REDUCED_MOTION && jolt > 0) this.stage.bump(jolt);
    if (jolt > 0) buzz(BUZZ_MERGE);
    if (chain < CHAIN_FROM) return;
    const at = this.stage.project(x, y, 0.8);
    this.hud.showChain(chain, at);
  }

  // 라임이 나왔다: 시간이 느려지고 모두 그쪽을 본다. 마지막 라임이면 이때가 깬 순간이다
  private bloom(body: Body) {
    this.sounds.play("lime");
    buzz(BUZZ_LIME);
    this.spotlight = body;
    this.slowLeft = SLOW_SECONDS;
    this.cheerLeft = 2.2;
    const { x, y } = body;
    const r = radiusOf(LIME_TIER),
      skin = r * 0.8,
      halo = r * 1.6,
      lime = JUICE[LIME_TIER];
    this.juice.splash(x, y, skin, { color: lime, count: 26, power: 4.2 });
    if (!REDUCED_MOTION) {
      this.juice.ring(x, y, halo, lime);
      this.stage.bump(0.7);
    }
    // 두 라임이 한 프레임에 나와도 깨는 것은 한 번이다
    const isDone = this.round.limes >= TILL_LIME_GOAL.count;
    if (this.isGoalOn && isDone && this.phase === "play") this.finish();
  }

  // 라임이 상자를 떠나 위의 칸으로
  private pick(body: Body) {
    const { x, y, angle } = body;
    this.spotlight = null;
    this.flight = { from: { x, y }, angle, age: 0, count: this.round.limes };
    this.juice.splash(x, y, body.r, { color: JUICE[LIME_TIER], count: 26, power: 3.4 });
    const halo = body.r * 1.3;
    if (!REDUCED_MOTION) this.juice.ring(x, y, halo, AWNING_CREAM);
    this.crate.shake(0.5);
  }

  // 짝을 두고 딴 데 놓았다: 과일은 통 튀어 상자 밖으로 나가고, 놓친 짝이 여기였다고 출렁인다
  private miss(body: Body, twins: readonly Body[]) {
    this.bodies.fling(body);
    // 깬 순간과 겹치면 조용히 튕겨 나가기만 한다 — 만세에 놀람이 끼지 않게
    if (this.phase === "ending") return;
    this.sounds.play("land", 0.62);
    this.sounds.play("drop", 0.55);
    buzz(BUZZ_MISS);
    for (const twin of twins) this.bodies.squish(twin, 1);
    this.guide.point(twins);
    this.startledLeft = 0.9;
    this.waitFrom = this.round.gap;
    this.crate.shake(0.4);
  }

  private spill(bodies: readonly Body[]) {
    this.sounds.play("spill");
    buzz(BUZZ_SPILL);
    this.waitFrom = this.round.gap;
    this.bodies.spill(bodies);
    this.crate.open();
    this.startledLeft = 1.3;
    this.hud.setShakes(this.round.shakes);
    if (!REDUCED_MOTION) this.stage.bump(0.8);
    const smallest = bodies[0]?.tier ?? 0;
    this.hud.frame.after(420, () => {
      this.sounds.play("meow");
      const hat = Math.min(1, smallest);
      this.cat.startle(hat);
    });
  }

  private finish() {
    const started = this.startedAt ?? performance.now();
    const elapsed = performance.now() - started;
    this.startedAt = null;
    this.hud.showButton(false);
    this.go("ending");
    const record = recordSeconds(elapsed);
    this.hud.frame.setClock(record);
    this.record = recordText(record);
    // 지난 최고는 onClear 보다 먼저 읽는다 — onClear 가 이번 기록을 적는다
    const before = this.host.best();
    this.compared = recordLine(record, before) ?? "";
    this.host.onClear({ seconds: record });
  }

  private end() {
    if (!this.isEndingShown && this.phaseTime > ENDING_AFTER) {
      this.isEndingShown = true;
      this.sounds.play("win");
      const note = tallyLine({ misses: this.round.misses, combo: this.round.bestChain });
      this.hud.frame.showEnding(note, this.record, 5, this.compared);
    }
    if (this.isFinished || this.phaseTime < ENDING_AFTER + ENDING_SECONDS) return;
    this.isFinished = true;
    this.host.onFinished();
  }

  // 판정의 결과를 화면으로. dt 는 진짜 시간, slowed 는 라임이 나왔을 때 느려진 시간이다
  private paint(hero: Hero, dt: number, slowed: number) {
    const { round, fruits, stage } = this;
    const brim = brimOf(round);
    fruits.begin();
    hero.update({
      dt,
      act: this.actOf(brim),
      x: this.aim,
      held: round.held,
      next: round.next,
      gap: round.gap,
      isJudged: round.watched !== null,
    });
    const r = radiusOf(round.held),
      isAiming = this.phase !== "ending",
      // 아직 못 놓는 동안에는 흐리게 — 기다리는 동안에도 다음에 놓을 자리가 보인다
      strength = round.gap > 0 ? WAITING_GUIDE : 1;
    const twins = isAiming ? openTwins(round.world, round.held) : [];
    this.bodies.update(round.world.bodies, slowed, twins);
    this.cat.update(dt);
    if (this.flight) this.fly(this.flight, dt);
    fruits.end();

    const to = landingY(round.world, this.aim, r),
      isLocked = twins.length > 0 && aimsAtTwin(round.world, round.held, this.aim);
    const drop = { x: this.aim, from: hero.grip.y, to, r, strength };
    this.guide.update(dt, isAiming, drop, twins, isLocked);
    this.showWait(hero);
    this.juice.update(slowed);
    this.crate.update(dt, brim);
    if (brim > BRIM_WARNING && round.shakes > 0) this.hud.urgeShake();
    this.warn(brim);
    const focus = REDUCED_MOTION ? null : this.spotlight;
    stage.update(dt, focus);
    const isLearning = this.isGoalOn && round.drops < LEARNED_AFTER;
    this.hud.frame.showTip(isLearning);
    this.hud.showDemo(isLearning && this.phase !== "ending");
  }

  // 손이 평소보다 오래 비는 동안(빗맞힌 뒤·쏟은 뒤) 손 자리에 줄어드는 고리를 띄운다
  private showWait(hero: Hero) {
    const extra = this.round.gap - DROP_GAP,
      whole = this.waitFrom - DROP_GAP;
    const isWaiting = extra > 0 && whole > 0 && this.phase === "play";
    const { x, y } = hero.grip;
    const at = this.stage.project(x, y, 0);
    const left = isWaiting ? extra / whole : 0;
    this.hud.showWait(at, left);
  }

  // 넘칠 듯해지는 순간 나무를 두 번 두드리는 소리로 알린다(눈으로는 선이 깜빡인다)
  private warn(brim: number) {
    const isNear = brim > BRIM_WARNING;
    if (isNear && !this.hasWarned) {
      this.sounds.play("land", 0.8);
      this.hud.frame.after(130, () => this.sounds.play("land", 0.8));
    }
    this.hasWarned = isNear;
  }

  // 톡 떠올라 빙글 돌며 작아져 위의 칸에 꽂힌다
  private fly(flight: Flight, dt: number) {
    flight.age += dt;
    const passed = flight.age / FLIGHT_SECONDS,
      t = Math.min(1, passed),
      along = t * t * (3 - 2 * t);
    const slot = this.hud.slotSpot(),
      seat = this.stage.unproject(slot.x, slot.y, FLIGHT_Z, this.spot);
    const half = t * Math.PI,
      arc = Math.sin(half),
      quick = t * 2.5,
      nearing = Math.min(1, quick),
      puffing = nearing * Math.PI;
    const { from } = flight;
    const x = from.x + (seat.x - from.x) * along,
      y = from.y + (seat.y - from.y) * along + arc * 0.35,
      z = FLIGHT_Z * nearing;
    const swell = 1 + Math.sin(puffing) * 0.12,
      r = radiusOf(LIME_TIER) * (1 - along * 0.88) * swell,
      angle = flight.angle + along * Math.PI * 4;
    this.fruits.put({ tier: LIME_TIER, x, y, z, r, angle, id: 0, glow: 0.25 });
    if (t < 1) return;
    this.flight = null;
    this.crate.setStocked(true);
    if (this.isGoalOn) this.hud.setLimes(flight.count);
    else this.hud.setTally(flight.count);
    this.sounds.play("pop", 1.7);
  }

  private actOf(brim: number): HeroAct {
    if (this.startledLeft > 0) return "startled";
    if (this.cheerLeft > 0 || this.phase === "ending") return "cheer";
    return brim > 0.25 ? "panic" : "aim";
  }
}

/* ─── 내부 ─────────────────────────── */

function newRound(): Round {
  const any = Math.random() * 0x7fffffff,
    seed = Math.floor(any);
  return startRound(seed);
}

// 되는 기기에서는 손에도 알린다(진동)
function buzz(pattern: number | readonly number[]) {
  if (REDUCED_MOTION || typeof navigator.vibrate !== "function") return;
  const beats = typeof pattern === "number" ? pattern : [...pattern];
  navigator.vibrate(beats);
}

function countDown(left: number, dt: number): number {
  const rest = left - dt;
  return Math.max(0, rest);
}
