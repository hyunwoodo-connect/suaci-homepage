import * as THREE from "three";

import type { GameHost } from "@/activities/game";
import { ease } from "@/lib/avatar/motion";
import { fetchCast } from "@/lib/game-kit/fetch";
import { recordSeconds } from "@/lib/game-kit/frame";
import { buzz } from "@/lib/game-kit/haptic";
import { Sounds } from "@/lib/game-kit/sound";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";
import { recordLine, recordText } from "@/lib/game-labels";
import { tallyLine } from "@/lib/game-words";

import { BUNDLE, MODELS, SOUNDS } from "./assets";
import { Bins, MOUTHS } from "./bins";
import { CatKit } from "./cat";
import { Controls } from "./controls";
import { Encore } from "./encore";
import { Finale } from "./finale";
import { BIN_SOUNDS, pitchOf } from "./feel";
import { Fx } from "./fx";
import type { HeroAct } from "./hero";
import { Hero } from "./hero";
import type { Hint } from "./hud";
import { Hud } from "./hud";
import { ItemKit } from "./itemKit";
import type { Dir } from "./items";
import { Mound } from "./mound";
import { BIN_COLORS, CONFETTI } from "./palette";
import { GOAL } from "./queue";
import type { Input, Round, RoundEvent } from "./round";
import { BUFFER_SECONDS, COMBO_FULL, SCARE_SECONDS, SPIT_SECONDS } from "./round";
import { act, answerOf, needsHint, openDirs, startRound, stepRound } from "./round";
import { Stage } from "./stage";
import { CAREFUL_REACH, REACH } from "./swipe";
import type { Landing } from "./things";
import { Things } from "./things";
import { Veranda } from "./veranda";

// 버릴 건 버려: 밀린 분리수거 날. 손앞의 물건을 맞는 통 쪽으로 밀어 베란다의 더미를 비운다.
// 판정은 round, 그리기는 나머지가 한다. 여기서는 일이 일어난 순서대로 그들을 부른다

/** 한 프레임은 길어도 이만큼(초) — 다른 탭에 다녀와도 한꺼번에 쏟아지지 않게 */
const MAX_STEP = 0.05;
/** 마지막 상자가 날아가는 동안 느려지는 정도와 그 시간(초) */
const SLOW_RATE = 0.28,
  SLOW_SECONDS = 0.75;
/** 이만큼 이어 맞히면 숫자를 띄운다 */
const COMBO_FROM = 3;
/** 조작 안내를 거두는 때(넣은 수) */
const LEARNED_AFTER = 2;

/** 무엇을 하는 중: 첫 손길 기다리기 · 놀기 · 깨고 나서 */
type Phase = "ready" | "play" | "ending";

/** 버릴 건 버려 */
export class Game {
  private readonly stage: Stage;
  private readonly kit = new ItemKit();
  private readonly catKit = new CatKit();
  private readonly veranda = new Veranda();
  private readonly mound = new Mound(this.kit);
  private readonly bins = new Bins();
  private readonly fx = new Fx();
  private readonly encore = new Encore(this.kit);
  private readonly things: Things;
  private readonly sounds = new Sounds(SOUNDS);
  private readonly hud: Hud;
  private readonly controls: Controls;
  private readonly sizer: ResizeObserver;
  private hero: Hero | null = null;
  private round: Round = newRound(false);
  private phase: Phase = "ready";
  /** 이 상태로 지난 시간(초) */
  private phaseTime = 0;
  private isGoalOn = true;
  private startedAt: number | null = null;
  /** 이번에 깬 기록(초)과, 그 전까지의 내 최고 */
  private record = 0;
  private bestBefore: number | undefined;
  /** 느린 시간의 남은 초와 지금 시간이 흐르는 빠르기 */
  private slowLeft = 0;
  private pace = 1;
  private frozenLeft = 0;
  private readonly finale = new Finale();
  private raf = 0;
  private last = 0;
  private stopped = false;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly host: GameHost,
  ) {
    this.stage = new Stage(canvas);
    this.things = new Things(this.kit, this.catKit, (landing, at) => this.land(landing, at));
    const { scene } = this.stage;
    scene.add(this.veranda.root, this.mound.root, this.bins.root);
    scene.add(this.things.root, this.encore.root, this.fx.root);
    const parent = canvas.parentElement ?? document.body;
    this.hud = new Hud(parent, this.sounds.isMuted, {
      onLeave: () => host.onLeave(),
      onMute: (isMuted) => this.sounds.setMuted(isMuted),
    });
    this.hud.frame.setClock(0);
    this.sizer = new ResizeObserver(() => {
      this.stage.resize();
      this.hud.stepAside(this.stage.isLow);
      if (this.hero) this.stage.render();
    });
    this.sizer.observe(canvas);
    this.controls = new Controls(canvas, {
      onPress: () => this.press(),
      onSwipe: (dir) => this.play({ type: "swipe", dir }),
      onTap: () => this.play({ type: "tap" }),
      reach: () => (answerOf(this.round) === "tap" ? CAREFUL_REACH : REACH),
    });
    this.setTable();
  }

  /** 내 아바타를 받아 통들 사이에 세운다 */
  async open() {
    try {
      const actor = await fetchCast({
        bundle: BUNDLE,
        models: MODELS,
        locks: () => this.host.locks(),
        onProp: () => {},
        onProgress: (ratio) => this.host.onProgress(ratio),
        isStopped: () => this.stopped,
      });
      if (!actor) return;
      this.hero = new Hero(actor);
      this.stage.scene.add(this.hero.root);
      this.last = performance.now();
      this.raf = requestAnimationFrame(this.tick);
      this.host.onProgress(1);
    } catch (err) {
      console.error("sort-it", err);
      if (!this.stopped) this.host.onFail();
    }
  }

  /** 한 번 더: 더미가 다시 쌓여 있다 */
  playAgain() {
    this.hud.frame.clear();
    this.isGoalOn = true;
    this.startedAt = null;
    this.round = newRound(false);
    this.hud.frame.setClock(0);
    this.hud.frame.showTip(true);
    this.setTable();
    this.go("ready");
  }

  /** 박스를 닫고 계속 논다: 통 넷으로 끝없이, 시계 없이 */
  keepPlaying() {
    this.hud.frame.clear();
    this.isGoalOn = false;
    this.startedAt = null;
    this.round = newRound(true);
    this.hud.frame.setClock(null);
    this.hud.frame.showTip(false);
    this.setTable();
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
    this.things.clear();
    this.hero?.dispose();
    this.encore.dispose();
    this.fx.dispose();
    this.bins.dispose();
    this.mound.dispose();
    this.veranda.dispose();
    this.catKit.dispose();
    this.kit.dispose();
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
    this.finale.start();
  }

  // 판을 차린다: 손과 머리 위에 첫 두 물건, 그 뒤의 것들은 더미에
  private setTable() {
    const { round } = this;
    this.slowLeft = 0;
    this.pace = 1;
    this.frozenLeft = 0;
    this.stage.lean(0);
    this.fx.clear();
    this.encore.hide();
    this.hud.calm();
    const open = openDirs(round).length;
    this.bins.reset(open);
    this.things.reset(round.kind, round.next);
    this.showMound();
    this.showCount();
  }

  private showMound() {
    const { slots, at } = this.round;
    this.mound.show(slots.slice(at + 2).map((slot) => slot.kind));
  }

  private showCount() {
    const { round } = this;
    const left = GOAL - round.sorted;
    if (this.isGoalOn) this.hud.setCount(left);
    else this.hud.setCount(round.sorted);
  }

  // 손이 닿았다: 판의 첫 손길이면 시계를 켠다. 깬 적 있는 사람은 끝 장면을 눌러 넘긴다
  private press() {
    if (this.phase === "ready") {
      this.startedAt = performance.now();
      this.host.onRound();
      this.go("play");
    }
    // 깬 적 있는 사람은 끝 장면을 기다리지 않는다: 누르면 끝 화면으로, 한 번 더 누르면 박스로
    if (this.phase === "ending" && this.bestBefore !== undefined) this.finale.skip();
    this.things.press();
  }

  private play(input: Input) {
    if (this.phase !== "play" || !this.hero) return;
    const { round } = this;
    const wasLocked = round.lock > 0;
    // 새 통이 내려앉는 중에 민 것은 통이 앉으면 나간다
    const isHeld = !wasLocked && round.binLock > 0 && input.type === "swipe";
    for (const event of act(round, input)) this.react(event, this.hero);
    if (isHeld && input.type === "swipe") this.things.nudge(input.dir, 0.35);
    // 물건이 오는 중에 민 것은 오자마자 나간다 — 그때까지 그쪽으로 움찔해 손이 먹혔음을 보인다(버려질 손짓에는 보이지 않는다)
    const isKept = round.lock <= BUFFER_SECONDS;
    if (wasLocked && isKept && input.type === "swipe") this.things.nudge(input.dir, 0.35);
  }

  private update(dt: number) {
    const hero = this.hero;
    if (!hero) return;
    const slow = this.slowLeft - dt,
      frozen = this.frozenLeft - dt;
    this.slowLeft = Math.max(0, slow);
    this.frozenLeft = Math.max(0, frozen);
    const wantedPace = this.slowLeft > 0 ? SLOW_RATE : 1;
    // 느려질 때는 단번에, 풀릴 때는 스르르
    const paceRate = this.slowLeft > 0 ? 40 : 7;
    this.pace += (wantedPace - this.pace) * ease(paceRate, dt);
    const slowed = dt * this.pace;

    if (this.phase === "play")
      for (const event of stepRound(this.round, dt)) this.react(event, hero);
    if (this.isGoalOn && this.startedAt !== null) {
      const seconds = (performance.now() - this.startedAt) / 1000;
      this.hud.frame.setClock(seconds);
    }
    if (this.phase === "ending") this.end(dt);
    this.paint(hero, dt, slowed);
  }

  private react(event: RoundEvent, hero: Hero) {
    const { things, round } = this;
    if (event.type === "toss") {
      const { kind, dir, combo } = event;
      const isLast = this.isGoalOn && event.sorted >= GOAL;
      hero.throwTo(dir);
      things.toss({ dir, kind, isIn: true, isLast, combo });
      const rate = 0.95 + Math.random() * 0.2;
      this.sounds.play("toss", rate);
    }
    if (event.type === "spit") {
      const { kind, dir } = event;
      hero.throwTo(dir);
      things.bounce(
        { dir, kind, isIn: false, isLast: false, combo: 0 },
        SPIT_SECONDS,
        event.isKnocked,
      );
      this.sounds.play("toss", 0.85);
      this.hud.frame.after(SPIT_SECONDS * 1000 - 80, () => hero.recoil());
    }
    if (event.type === "serve") {
      const left = round.slots.length - round.at - 1,
        hasNext = round.slots.length === 0 || left > 0,
        next = hasNext ? round.next : null,
        // 머리 위로 오를 것이 지금 더미의 맨 위다
        onTop = Math.max(1, left),
        from = this.mound.top(onTop);
      things.serve(next, event.gap, from);
      this.showMound();
    }
    if (event.type === "open") {
      this.bins.open(event.dir);
      this.hud.frame.after(260, () => this.sounds.play("land"));
    }
    if (event.type === "peel") this.peel(hero);
    if (event.type === "pet") this.pet(hero, event.left);
    if (event.type === "scare") {
      things.scare(event.dir);
      this.frozenLeft = SCARE_SECONDS * 0.8;
      this.sounds.play("yowl");
      if (!REDUCED_MOTION) this.stage.bump(0.55);
    }
    if (event.type === "refuse") {
      things.nudge(null);
      this.sounds.play("purr", 0.8);
    }
    if (event.type === "nudge") things.nudge(event.dir);
    if (event.type === "clear") this.finish();
  }

  private peel(hero: Hero) {
    const at = this.things.held;
    this.things.peel();
    hero.touch();
    const rate = 0.95 + Math.random() * 0.15;
    this.sounds.play("peel", rate);
    if (at) this.fx.puff("label", at);
    buzz(6);
  }

  private pet(hero: Hero, left: number) {
    const at = this.things.held;
    this.things.pet(left);
    hero.touch();
    const rate = 1.3 - left * 0.15;
    this.sounds.play("purr", rate);
    if (at) this.fx.puff("fur", at);
    buzz(6);
  }

  // 물건이 통에 닿았다: 들어갔으면 통이 꿀꺽하고 색종이가 튀고, 아니면 도리질하며 뱉는다
  private land(landing: Landing, at: THREE.Vector3) {
    const { dir, combo, isLast } = landing;
    if (!landing.isIn) {
      this.bins.refuse(dir);
      const rate = 0.92 + Math.random() * 0.16;
      this.sounds.play("spit", rate);
      this.fx.puff("spit", at);
      if (!REDUCED_MOTION) this.stage.bump(0.4);
      buzz(30);
      return;
    }
    const heat = combo / COMBO_FULL,
      warmth = Math.min(1, heat);
    this.bins.gulp(dir, warmth);
    this.hero?.hop();
    const rate = pitchOf(combo) * (0.98 + Math.random() * 0.04);
    this.sounds.play(BIN_SOUNDS[dir], rate);
    const colors = [BIN_COLORS[dir], ...CONFETTI];
    const more = warmth * 12,
      count = 8 + Math.round(more),
      power = 2 + warmth;
    this.fx.burst({
      at,
      colors,
      count,
      power,
      lift: 0.85,
      size: 0.06,
    });
    this.showCount();
    buzz(10);
    const spot = this.stage.project(at);
    if (combo >= COMBO_FROM && !isLast) this.hud.showCombo(combo, spot);
    if (combo > 0 && combo % 10 === 0 && !REDUCED_MOTION) this.stage.bump(0.3);
    if (isLast) this.celebrate(at);
  }

  // 마지막 상자가 들어갔다: 큰 색종이와 소리
  private celebrate(at: THREE.Vector3) {
    this.sounds.play("win");
    this.fx.puff("win", at);
    if (!REDUCED_MOTION) this.stage.bump(0.8);
    buzz(60);
  }

  // 마지막 것을 던진 순간이 깬 순간이다. round 가 한 번만 알리므로 여기도 한 번만 온다
  private finish() {
    const started = this.startedAt ?? performance.now();
    const elapsed = performance.now() - started;
    this.startedAt = null;
    this.record = recordSeconds(elapsed);
    // onClear 가 이번 기록을 적기 전에, 그 전까지의 최고를 읽어 둔다
    this.bestBefore = this.host.best();
    this.hud.frame.setClock(this.record);
    this.hud.showHint(null);
    this.go("ending");
    if (!REDUCED_MOTION) this.slowLeft = SLOW_SECONDS;
    this.stage.lean(1);
    this.host.onClear({ seconds: this.record });
  }

  private end(dt: number) {
    for (const beat of this.finale.step(dt)) {
      if (beat === "drop") this.dropEncore();
      if (beat === "thud") this.thud();
      if (beat === "ending") this.showEnding();
      if (beat === "finished") this.host.onFinished();
    }
  }

  // 새 택배가 온다: 발 앞의 봉투가 먼저 비켜 준다
  private dropEncore() {
    this.bins.stow("down");
    this.encore.drop();
  }

  private thud() {
    if (!this.encore.isOut) this.dropEncore();
    this.encore.land();
    this.sounds.play("land", 0.7);
    if (!REDUCED_MOTION) this.stage.bump(0.7);
    this.fx.puff("thud", this.encore.spot);
    buzz(40);
  }

  private showEnding() {
    this.things.clearLoose();
    const note = tallyLine({ misses: this.round.mistakes, combo: this.round.bestCombo }),
      title = recordText(this.record),
      extra = recordLine(this.record, this.bestBefore) ?? "";
    this.hud.frame.showEnding(note, title, 46, extra);
  }

  // 판정의 결과를 화면으로. dt 는 진짜 시간, slowed 는 마지막에 느려진 시간이다
  private paint(hero: Hero, dt: number, slowed: number) {
    const { round, stage } = this;
    const heat = round.combo / COMBO_FULL,
      groove = Math.min(1, heat),
      pose = this.actOf();
    hero.update(slowed, pose, groove);
    this.things.update(slowed, hero.grip, hero.crown);
    this.encore.update(dt);
    this.bins.update(slowed);
    this.fx.update(slowed);
    this.veranda.update(dt);
    stage.update(dt);

    const hint = this.hintOf(hero);
    this.hud.showHint(hint.shown);
    this.bins.beckon(hint.dir, dt);
    const isLearning = this.isGoalOn && round.sorted < LEARNED_AFTER;
    this.hud.frame.showTip(isLearning);
  }

  // 손 그림으로 보여 줄 것: 처음 보는 물건이거나, 한 번 틀렸거나, 오래 망설일 때 — 물건이 손에 온 뒤에만
  private hintOf(hero: Hero): { shown: Hint | null; dir: Dir | null } {
    const { round } = this;
    const isWaiting = this.phase !== "ending" && round.lock === 0 && needsHint(round);
    if (!isWaiting) return { shown: null, dir: null };
    const answer = answerOf(round),
      from = this.stage.project(hero.grip);
    if (answer === "tap") return { shown: { from, to: null }, dir: null };
    const to = this.stage.project(MOUTHS[answer]);
    return { shown: { from, to }, dir: answer };
  }

  private actOf(): HeroAct {
    if (this.frozenLeft > 0) return "frozen";
    return this.phase === "ending" && this.slowLeft === 0 ? this.finale.mood : "hold";
  }
}

/* ─── 내부 ─────────────────────────── */

function newRound(isEndless: boolean): Round {
  const any = Math.random() * 0x7fffffff,
    seed = Math.floor(any);
  return startRound(seed, isEndless);
}
