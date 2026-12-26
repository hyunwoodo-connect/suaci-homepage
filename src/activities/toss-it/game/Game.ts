import * as THREE from "three";

import type { GameHost } from "@/activities/game";
import { fetchCast } from "@/lib/game-kit/fetch";
import { Sounds } from "@/lib/game-kit/sound";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import { TOSS_IT_GOAL } from "../goal";
import { AimLine } from "./aim";
import { BUNDLE, MODELS, SOUNDS } from "./assets";
import { Bin } from "./bin";
import { Cat } from "./cat";
import { Controls } from "./controls";
import { Fan } from "./fan";
import type { Throw } from "./flick";
import { fullSwipe, swipeOf } from "./flick";
import { rimHeight } from "./flight";
import { Guide } from "./guide";
import { Hero } from "./hero";
import type { HeroAct } from "./hero";
import { Hud } from "./hud";
import { recapLine } from "./note";
import { CONFETTI, PAPER } from "./palette";
import { Papers } from "./paper";
import { Room, STACK_TOP } from "./room";
import type { Round, RoundEvent } from "./round";
import { FETCH_SECONDS, beginRound, catAct, startRound, stepRound } from "./round";
import { Sparks } from "./sparks";
import { Stage } from "./stage";
import { reportName } from "./stages";
import { goalWord, missWord } from "./words";

// 게임의 진행: 받기 → 첫 손길(시계 시작) → 구기고 겨누고 던지기 → 열두 장을 넣으면 끝 화면.
// 판정은 round, 그리기는 room·bin·fan·cat·paper·hero·stage, 글자는 hud 가 한다. 여기서는 일이 일어난 순서대로 그들을 부른다

/** 한 프레임은 길어도 이만큼(초) — 다른 탭에 다녀와도 종이가 벽을 뚫지 않게 */
const MAX_STEP = 0.05;
/** 마지막 골 뒤: 느리게 보이는 시간·끝 화면이 뜨기까지·떠 있는 시간(초) */
const SLOW_SECONDS = 0.7,
  ENDING_AFTER = 1.7,
  ENDING_SECONDS = 2.3;
/** 골이 들어간 순간 잠깐 멈추는 시간(초) */
const HIT_STOP = 0.045;
/** 기뻐하고 아쉬워하는 몸짓의 길이(초) */
const CHEER_SECONDS = 0.6,
  GROAN_SECONDS = 0.3;

/** 구겨서 던져 */
export class Game {
  private readonly stage: Stage;
  private readonly room = new Room();
  private readonly bin = new Bin();
  private readonly fan = new Fan();
  private readonly papers = new Papers();
  private readonly aimLine = new AimLine();
  private readonly sparks = new Sparks();
  private readonly sounds = new Sounds(SOUNDS);
  private readonly hud: Hud;
  private readonly controls: Controls;
  private readonly guide = new Guide();
  private hero: Hero | null = null;
  private cat: Cat | null = null;
  private catModel: THREE.Group | null = null;
  private round: Round = startRound(TOSS_IT_GOAL.count);
  private isGoalOn = true;
  private startedAt: number | null = null;
  /** 이번 프레임에 들어온 던지기 */
  private pending: Throw | null = null;
  /** 기뻐하거나 아쉬워하는 중이면 그 몸짓과 남은 시간(초) */
  private mood: { act: HeroAct; left: number } = { act: "hold", left: 0 };
  /** 골의 순간에 멈춰 있을 남은 시간(초) */
  private freeze = 0;
  /** 깬 뒤 지난 시간(초). 깨기 전에는 null */
  private wonFor: number | null = null;
  private isEndingShown = false;
  private isFinished = false;
  private hasThrown = false;
  private windWas = 0;
  private time = 0;
  private raf = 0;
  private last = 0;
  private stopped = false;
  private readonly sizer: ResizeObserver;
  private readonly releasedAt = new THREE.Vector3();
  private readonly spot = new THREE.Vector3();
  private readonly ballAt = new THREE.Vector3();

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly host: GameHost,
  ) {
    this.stage = new Stage(canvas);
    const { scene } = this.stage;
    scene.add(this.room.root, this.bin.root, this.fan.root, this.papers.root);
    scene.add(this.aimLine.root, this.sparks.mesh);
    const parent = canvas.parentElement ?? document.body;
    this.hud = new Hud(parent, this.sounds.isMuted, {
      onLeave: () => host.onLeave(),
      onMute: (isMuted) => this.sounds.setMuted(isMuted),
    });
    this.hud.setGoal(TOSS_IT_GOAL.count);
    this.hud.setCount(0, false);
    this.hud.frame.setClock(0);
    this.controls = new Controls(canvas, {
      onTouch: () => this.begin(),
      onThrow: (input) => {
        this.pending = input;
      },
    });
    this.sizer = new ResizeObserver(() => {
      this.stage.resize();
      if (this.hero) this.stage.render();
    });
    this.sizer.observe(canvas);
  }

  /** 고양이와 아바타를 받아 사무실에 앉힌다 */
  async open() {
    try {
      const actor = await fetchCast({
        bundle: BUNDLE,
        models: MODELS,
        locks: () => this.host.locks(),
        onProp: (_key, scene) => {
          this.catModel = scene;
        },
        onProgress: (ratio) => this.host.onProgress(ratio),
        isStopped: () => this.stopped,
      });
      if (!actor) return;
      this.hero = new Hero(actor);
      this.stage.scene.add(this.hero.root);
      if (this.catModel) {
        this.cat = new Cat(this.catModel);
        this.stage.scene.add(this.cat.root);
      }
      this.last = performance.now();
      this.raf = requestAnimationFrame(this.tick);
      this.host.onProgress(1);
    } catch (err) {
      console.error("toss-it", err);
      if (!this.stopped) this.host.onFail();
    }
  }

  /** 한 번 더: 첫 보고서부터, 바닥도 치우고 */
  playAgain() {
    this.reset(TOSS_IT_GOAL.count, 0);
    this.isGoalOn = true;
    this.hud.frame.setClock(0);
    this.hud.frame.showTip(true);
  }

  /** 박스를 닫고 계속 논다: 목표 없이 보고서가 끝없이 온다 */
  keepPlaying() {
    this.reset(null, TOSS_IT_GOAL.count);
    this.isGoalOn = false;
    this.hud.frame.setClock(null);
    this.hud.frame.showTip(false);
    this.round.phase = "fetch";
    this.announce();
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
    this.cat?.dispose();
    for (const part of [this.room, this.bin, this.fan, this.papers, this.aimLine, this.sparks])
      part.dispose();
    this.stage.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  // 새로 반려된 보고서의 이름표
  private announce() {
    const name = reportName(this.round.spot.stage);
    this.hud.showReport(name);
  }

  private reset(goal: number | null, first: number) {
    this.hud.clear();
    this.round = startRound(goal, first);
    this.startedAt = null;
    this.pending = null;
    this.mood.left = 0;
    this.freeze = 0;
    this.wonFor = null;
    this.isEndingShown = false;
    this.isFinished = false;
    this.hasThrown = false;
    this.guide.rest();
    this.papers.sweep();
    this.sparks.clear();
    this.hud.setGoal(goal);
    this.hud.setCount(0, false);
    this.hud.setStreak(0);
  }

  private readonly tick = (now: number) => {
    if (this.stopped) return;
    this.raf = requestAnimationFrame(this.tick);
    const elapsed = (now - this.last) / 1000;
    this.last = now;
    const dt = Math.min(MAX_STEP, elapsed);
    this.update(dt);
    this.stage.render();
  };

  // 첫 손길: 시계를 켠다. 끝없이 놀 때는 시계가 없다
  private begin() {
    this.guide.touch();
    if (this.round.phase !== "ready") return;
    beginRound(this.round);
    this.announce();
    if (!this.isGoalOn) return;
    this.startedAt = performance.now();
    this.host.onRound();
  }

  private update(real: number) {
    const hero = this.hero;
    if (!hero) return;
    this.time += real;
    const frozen = this.freeze - real;
    this.freeze = Math.max(0, frozen);
    if (this.wonFor !== null) this.wonFor += real;
    // 마지막 골은 느리게 본다
    const isSlow = this.wonFor !== null && this.wonFor < SLOW_SECONDS && !REDUCED_MOTION,
      pace = this.freeze > 0 ? 0 : isSlow ? 0.3 : 1,
      dt = real * pace;
    const input = this.pending;
    this.pending = null;
    const was = this.round.phase;
    const events = stepRound(this.round, dt, input);
    for (const event of events) this.react(event, hero);
    if (was !== "fetch" && this.round.phase === "fetch") this.crumple();
    if (this.isGoalOn && this.startedAt !== null) {
      const seconds = (performance.now() - this.startedAt) / 1000;
      this.hud.frame.setClock(seconds);
    }
    this.mood.left -= dt;
    if (this.wonFor !== null) this.end();
    this.paint(hero, dt, real);
  }

  private react(event: RoundEvent, hero: Hero) {
    if (event.type === "throw") {
      this.hasThrown = true;
      this.mood.left = 0;
      hero.toss();
      this.releasedAt.copy(hero.palm);
      const rate = 0.92 + Math.random() * 0.2;
      this.sounds.play("whoosh", rate);
      this.hud.frame.showTip(false);
    }
    if (event.type === "bump") this.bump(event.what);
    if (event.type === "goal") this.score(event, hero);
    if (event.type === "miss") this.miss(event);
    if (event.type === "move" && event.isNewReport) {
      this.sounds.play("chime");
      this.announce();
    }
    if (event.type === "clear") this.finish(hero);
  }

  private bump(what: "rim" | "side" | "wall" | "cat") {
    const { ball, target } = this.round;
    if (!ball) return;
    this.spot.set(ball.x, ball.y, ball.z);
    const rate = 0.9 + Math.random() * 0.25;
    if (what === "rim" || what === "side") {
      const pitch = what === "rim" ? rate : rate * 0.7,
        dx = ball.x - target.x,
        dz = ball.z - target.z;
      this.sounds.play("rim", pitch);
      this.bin.clank(dx, dz);
      this.sparks.burst(this.spot, {
        count: 5,
        colors: [PAPER],
        spread: 1,
        rise: 1.4,
        size: 0.035,
      });
      this.stage.bump(0.18);
    }
    if (what === "wall") this.sounds.play("floor", 0.75);
    if (what === "cat") {
      this.sounds.play("meow", rate);
      this.cat?.bonk();
      this.stage.bump(0.3);
      this.sparks.burst(this.spot, { count: 8, colors: [PAPER], spread: 1.4, rise: 2, size: 0.04 });
      if (this.cat) this.sayAt("야옹!", this.cat.head, false);
    }
  }

  private score(event: Extract<RoundEvent, { type: "goal" }>, hero: Hero) {
    const { combo, style, ball } = event;
    const { round } = this;
    // 연속일수록 '쏙' 소리가 한 음씩 올라간다
    const streak = combo - 1,
      step = Math.min(streak, 8),
      rate = Math.pow(1.06, step),
      heat = combo / 5,
      power = Math.min(1, heat);
    this.sounds.play("in", rate);
    if (combo >= 3) this.sounds.play("combo", rate);
    this.bin.gulp(power);
    this.papers.swallow(ball, round.target);
    const bits = 14 + combo * 5,
      count = Math.min(44, bits),
      shake = 0.22 + 0.2 * power;
    this.sparks.burst(this.bin.mouth, {
      count,
      colors: CONFETTI,
      spread: 1.6,
      rise: 3.4,
      size: 0.06,
    });
    this.stage.bump(shake);
    if (!REDUCED_MOTION) this.freeze = HIT_STOP;
    this.mood = { act: "cheer", left: CHEER_SECONDS };
    if (combo >= 3) hero.twirl(1);
    this.hud.setCount(round.made, true);
    this.hud.setStreak(combo);
    const word = goalWord(style, combo);
    this.sayAt(word, this.bin.mouth, true);
    if (typeof navigator.vibrate === "function") navigator.vibrate(12);
  }

  private miss({ ball, isNear }: Extract<RoundEvent, { type: "miss" }>) {
    const { round } = this;
    this.papers.drop(ball);
    const rate = 0.85 + Math.random() * 0.3;
    this.sounds.play("floor", rate);
    if (isNear) this.sounds.play("oops", rate);
    this.mood = { act: "groan", left: isNear ? GROAN_SECONDS * 1.4 : GROAN_SECONDS };
    this.hud.setStreak(0);
    this.spot.set(ball.x, 0.5, ball.z);
    const isWindy = round.spot.wind !== 0,
      nth = round.misses - 1,
      word = missWord(isNear, isWindy, nth);
    this.sayAt(word, this.spot, false);
  }

  private crumple() {
    const rate = 0.9 + Math.random() * 0.25;
    this.sounds.play("crumple", rate);
  }

  private sayAt(text: string, at: THREE.Vector3, isGood: boolean) {
    const spot = this.stage.project(at);
    this.hud.say(text, spot, isGood);
  }

  // 깬 순간: 기록을 알리고 크게 터뜨린다
  private finish(hero: Hero) {
    const started = this.startedAt ?? performance.now();
    const elapsed = performance.now() - started;
    this.startedAt = null;
    const seconds = elapsed / 1000,
      tenths = elapsed / 100;
    this.hud.frame.setClock(seconds);
    const record = Math.round(tenths) / 10;
    this.host.onClear({ seconds: record });
    this.wonFor = 0;
    this.freeze = 0;
    this.mood = { act: "cheer", left: 9 };
    hero.twirl(2);
    this.sounds.play("win");
    this.sparks.burst(this.bin.mouth, {
      count: 70,
      colors: CONFETTI,
      spread: 2.6,
      rise: 5,
      size: 0.075,
    });
  }

  private end() {
    const wonFor = this.wonFor ?? 0;
    if (!this.isEndingShown && wonFor > ENDING_AFTER) {
      this.isEndingShown = true;
      const note = recapLine(this.round);
      this.hud.frame.showEnding(note, "반려를 반려");
    }
    if (this.isFinished || wonFor < ENDING_AFTER + ENDING_SECONDS) return;
    this.isFinished = true;
    this.host.onFinished();
  }

  // 판정의 결과를 화면으로
  private paint(hero: Hero, dt: number, real: number) {
    const { round, controls, stage } = this;
    const { ball, target, spot, phase } = round;
    const canAim = phase !== "done" && phase !== "shift";
    const shown = this.guide.update(round, controls.isHeld, real);
    const aim = canAim ? (controls.aim ?? shown) : null;
    const top = rimHeight(target);
    this.aimLine.show(aim, top, real);
    this.showHints(shown);

    const isMoody = this.mood.left > 0,
      act: HeroAct = isMoody ? this.mood.act : actOf(round);
    const drift = ball ? ball.x - target.x : 0;
    hero.update({ dt, act, aim, isHeld: controls.isHeld, drift });
    this.holdPaper(hero, isMoody);
    if (ball) {
      this.ballAt.set(ball.x, ball.y, ball.z);
      // 연속 골 중에는 꼬리가 색종이다
      const beat = this.time * 30,
        pick = Math.floor(beat) % CONFETTI.length,
        tail = round.combo >= 2 ? CONFETTI[pick] : PAPER;
      if (dt > 0) this.sparks.trail(this.ballAt, tail, 0.05);
    }
    this.papers.fly(ball, this.releasedAt, dt);
    this.papers.roll(target, spot.wind, dt);
    this.bin.update(target, dt);
    const wind = phase === "ready" ? 0 : spot.wind;
    if (wind !== 0 && Math.sign(wind) !== Math.sign(this.windWas)) this.sounds.play("fan");
    this.windWas = wind;
    this.fan.update(wind, dt);
    const cat = spot.hasCat ? catAct(spot, round.spotTime) : null;
    const watched = ball ? this.ballAt : null,
      catDoes = cat?.act ?? "home",
      catTime = cat?.t ?? 0,
      hasWon = this.wonFor !== null;
    this.cat?.update(catDoes, catTime, target, watched, dt);
    this.sparks.update(dt);
    stage.update(real, watched, hasWon);
  }

  // 손에 쥔 종이: 더미에서 한 장이 날아와 두 손 사이에서 구겨지고, 오른손에 쥔다
  private holdPaper(hero: Hero, isMoody: boolean) {
    const { phase, phaseTime } = this.round;
    if (phase === "ready" || phase === "aim") {
      this.papers.hold(hero.palm, 1, this.time);
      return;
    }
    if (phase !== "fetch" || isMoody) {
      this.papers.hold(null, 0, this.time);
      return;
    }
    // 책상의 더미에서 머리 위를 넘어 오른손으로
    const done = phaseTime / FETCH_SECONDS,
      made = Math.min(1, done),
      hurried = made * 1.8,
      way = Math.min(1, hurried),
      swing = way * Math.PI,
      arc = Math.sin(swing) * 0.55;
    this.spot.lerpVectors(STACK_TOP, hero.palm, way);
    this.spot.y += arc;
    this.papers.hold(this.spot, made, this.time);
  }

  // 밀어 보라는 손과 누른 자리의 고리
  private showHints(shown: Throw | null) {
    const { controls, hud, canvas } = this;
    hud.showAnchor(controls.from);
    if (!shown) {
      hud.showHand(null);
      return;
    }
    const full = fullSwipe(canvas.clientWidth, canvas.clientHeight),
      swipe = swipeOf(shown, full);
    const x = canvas.clientWidth * 0.62 + swipe.right,
      y = canvas.clientHeight * 0.8 - swipe.up;
    hud.showHand({ x, y }, this.guide.fade);
  }
}

/* ─── 내부 ─────────────────────────── */

function actOf(round: Round): HeroAct {
  if (round.phase === "fetch") return "fetch";
  if (round.phase === "fly") return "watch";
  if (round.phase === "score" || round.phase === "done") return "cheer";
  return "hold";
}
