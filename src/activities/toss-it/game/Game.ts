import * as THREE from "three";

import type { GameHost } from "@/activities/game";
import { recordLine, recordText } from "@/lib/game-labels";
import { fetchCast } from "@/lib/game-kit/fetch";
import { recordSeconds } from "@/lib/game-kit/frame";
import { Sounds } from "@/lib/game-kit/sound";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";
import { tallyLine } from "@/lib/game-words";

import { TOSS_IT_GOAL } from "../goal";
import { AimLine } from "./aim";
import { BUNDLE, MODELS, SOUNDS } from "./assets";
import { Bin } from "./bin";
import type { CatAct } from "./cat";
import { Cat } from "./cat";
import { Controls } from "./controls";
import { Fan } from "./fan";
import { Feel } from "./feel";
import type { Throw } from "./flick";
import { fullSwipe, swipeOf } from "./flick";
import { rimHeight } from "./flight";
import { Guide } from "./guide";
import { Hero } from "./hero";
import type { HeroAct } from "./hero";
import { Hud } from "./hud";
import { CONFETTI, PAPER } from "./palette";
import { Papers } from "./paper";
import { Room, STACK_TOP } from "./room";
import type { Round, RoundEvent } from "./round";
import {
  aimed,
  beginRound,
  binAhead,
  CAT_LEAP,
  CAT_WARNING,
  catAct,
  FETCH_SECONDS,
  startRound,
  stepRound,
} from "./round";
import { Sparks } from "./sparks";
import { Stage } from "./stage";
import { reportName, drawSpots } from "./stages";

// 게임의 진행: 받기 → 첫 손길(시계 시작) → 구기고 겨누고 던지기 → 열두 장을 넣으면 끝 화면.
// 판정은 round, 그리기는 room·bin·fan·cat·paper·hero·stage, 글자는 hud 가 한다. 여기서는 일이 일어난 순서대로 그들을 부른다

/** 한 프레임은 길어도 이만큼(초) — 다른 탭에 다녀와도 종이가 벽을 뚫지 않게 */
const MAX_STEP = 0.05;
/** 마지막 골 뒤: 느리게 보이는 시간·끝 화면이 뜨기까지·떠 있는 시간(초) */
const SLOW_SECONDS = 0.7,
  ENDING_AFTER = 1.7,
  ENDING_SECONDS = 2.3;
/** 깬 뒤 이만큼은 지나야 끝 연출을 넘길 수 있다(초) — 마지막 골의 손길이 넘겨 버리지 않게 */
const SKIP_AFTER = 0.5;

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
  private readonly firstSpots = drawSpots(Math.random);
  private round: Round = startRound(TOSS_IT_GOAL.count, 0, this.firstSpots);
  private isGoalOn = true;
  private startedAt: number | null = null;
  /** 이번 프레임에 들어온 던지기 */
  private pending: Throw | null = null;
  private readonly feel: Feel;
  private catWas: CatAct = "home";
  /** 이번에 걸린 시간과 그전까지의 내 최고(초) */
  private record: { seconds: number; before: number | undefined } = {
    seconds: 0,
    before: undefined,
  };
  /** 깬 뒤 지난 시간(초). 깨기 전에는 null */
  private wonFor: number | null = null;
  private isEndingShown = false;
  private isFinished = false;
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
    scene.add(this.aimLine.root, this.sparks.mesh, this.bin.floorMarks);
    const parent = canvas.parentElement ?? document.body;
    this.hud = new Hud(parent, this.sounds.isMuted, {
      onLeave: () => host.onLeave(),
      onMute: (isMuted) => this.sounds.setMuted(isMuted),
    });
    this.feel = new Feel({
      sounds: this.sounds,
      stage: this.stage,
      bin: this.bin,
      papers: this.papers,
      sparks: this.sparks,
      hud: this.hud,
      cat: () => this.cat,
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
    // 끝 화면이 뜨면 손길이 캔버스가 아니라 그 위의 끝 화면에 떨어진다 — 넘기기는 창에서 듣는다
    addEventListener("pointerdown", this.onTap);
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
    removeEventListener("pointerdown", this.onTap);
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
    const spots = drawSpots(Math.random);
    this.round = startRound(goal, first, spots);
    this.startedAt = null;
    this.pending = null;
    this.feel.rest();
    this.wonFor = null;
    this.isEndingShown = false;
    this.isFinished = false;
    this.guide.rest();
    this.papers.sweep();
    this.sparks.clear();
    this.hud.setGoal(goal);
    this.hud.setCount(0, false);
    this.hud.setStreak(0);
  }

  private readonly binAhead = (seconds: number) => binAhead(this.round, seconds);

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
    // 손이 닿았으면 안내는 할 일을 다했다
    this.hud.frame.showTip(false);
    if (!this.isGoalOn) return;
    this.startedAt = performance.now();
    this.host.onRound();
  }

  private update(real: number) {
    const hero = this.hero;
    if (!hero) return;
    this.time += real;
    const { feel } = this;
    const frozen = feel.freeze - real;
    feel.freeze = Math.max(0, frozen);
    if (this.wonFor !== null) this.wonFor += real;
    // 마지막 골은 느리게 본다
    const isSlow = this.wonFor !== null && this.wonFor < SLOW_SECONDS && !REDUCED_MOTION,
      pace = feel.freeze > 0 ? 0 : isSlow ? 0.3 : 1,
      dt = real * pace;
    const input = this.pending;
    this.pending = null;
    const was = this.round.phase;
    const events = stepRound(this.round, dt, input);
    for (const event of events) this.react(event, hero);
    if (was !== "fetch" && this.round.phase === "fetch") feel.crumple();
    if (this.isGoalOn && this.startedAt !== null) {
      const seconds = (performance.now() - this.startedAt) / 1000;
      this.hud.frame.setClock(seconds);
    }
    feel.mood.left -= dt;
    if (this.wonFor !== null) this.end();
    this.paint(hero, dt, real);
  }

  private react(event: RoundEvent, hero: Hero) {
    const { round, feel, spot } = this;
    const { ball, target } = round;
    if (event.type === "throw") {
      feel.toss(hero);
      this.releasedAt.copy(hero.palm);
    }
    if (event.type === "bump" && ball) {
      spot.set(ball.x, ball.y, ball.z);
      const dx = ball.x - target.x,
        dz = ball.z - target.z;
      feel.bump(event.what, spot, dx, dz);
    }
    if (event.type === "goal") feel.score(round, event, hero);
    if (event.type === "miss") {
      spot.set(event.ball.x, 0.5, event.ball.z);
      feel.miss(round, event, spot);
    }
    if (event.type === "move" && event.isNewReport) {
      this.sounds.play("chime");
      this.announce();
    }
    if (event.type === "clear") this.finish(hero);
  }

  // 깬 순간: 기록을 알리고 크게 터뜨린다
  private finish(hero: Hero) {
    const started = this.startedAt ?? performance.now();
    const elapsed = performance.now() - started;
    this.startedAt = null;
    const seconds = recordSeconds(elapsed);
    this.hud.frame.setClock(seconds);
    // 틀이 이번 기록을 적기 전에 그전까지의 내 최고를 읽어 둔다
    const before = this.host.best();
    this.host.onClear({ seconds });
    this.record = { seconds, before };
    this.wonFor = 0;
    this.feel.win(hero);
  }

  private end() {
    const wonFor = this.wonFor ?? 0;
    if (!this.isEndingShown && wonFor > ENDING_AFTER) {
      this.isEndingShown = true;
      const { seconds, before } = this.record;
      const note = tallyLine({ misses: this.round.misses, combo: this.round.bestCombo }),
        title = recordText(seconds),
        extra = recordLine(seconds, before) ?? "";
      this.hud.frame.showEnding(note, title, 42, extra);
    }
    if (this.isFinished || wonFor < ENDING_AFTER + ENDING_SECONDS) return;
    this.isFinished = true;
    this.host.onFinished();
  }

  // 끝 연출 넘기기: 한 번 누르면 끝 화면으로, 한 번 더 누르면 박스로(단추를 누른 것은 넘기기가 아니다)
  private readonly onTap = (event: PointerEvent) => {
    const wonFor = this.wonFor;
    const isButton = event.target instanceof Element && event.target.closest("button") !== null;
    // 깬 적이 있는 사람만 넘길 수 있다(처음 깬 판은 다 본다)
    if (wonFor === null || isButton || this.isFinished) return;
    if (this.record.before === undefined || wonFor < SKIP_AFTER) return;
    const next = this.isEndingShown ? ENDING_AFTER + ENDING_SECONDS : ENDING_AFTER;
    this.wonFor = Math.max(wonFor, next);
  };

  // 판정의 결과를 화면으로
  private paint(hero: Hero, dt: number, real: number) {
    const { round, controls, stage } = this;
    const { ball, target, spot, phase } = round;
    const canAim = phase !== "done" && phase !== "shift";
    const shown = this.guide.update(round, controls.isHeld, real);
    // 점선은 실제로 날아갈 길이다(첫 장의 도움도 넣어서)
    const mine = controls.aim ? aimed(round, controls.aim) : null,
      aim = canAim ? (mine ?? shown) : null;
    this.aimLine.show({
      input: aim,
      wind: spot.wind,
      rim: rimHeight(target),
      isMoving: spot.sway > 0,
      binAhead: this.binAhead,
      binZ: target.z,
      dt: real,
    });
    this.showHints(shown);

    const { feel } = this,
      { mood } = feel;
    const isMoody = mood.left > 0,
      act: HeroAct = isMoody ? mood.act : actOf(round);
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
    this.bin.update(target, spot, dt);
    const wind = phase === "ready" ? 0 : spot.wind;
    if (wind !== 0 && Math.sign(wind) !== Math.sign(this.windWas)) this.sounds.play("fan");
    this.windWas = wind;
    this.fan.update(wind, dt);
    const cat = spot.hasCat ? catAct(round) : null;
    const watched = ball ? this.ballAt : null,
      catDoes = cat?.act ?? "home",
      catTime = cat?.t ?? 0,
      hasWon = this.wonFor !== null;
    // 예고가 시작되는 순간: 벌떡 일어나고 "!" 와 소리로도 알린다
    if (catDoes === "warn" && this.catWas !== "warn") feel.alarm();
    this.catWas = catDoes;
    const isAboutToLeap = catDoes === "warn" && catTime < CAT_WARNING - CAT_LEAP;
    // 던질 수 있거나 곧 던질 수 있을 때만(종이가 날거나 골을 기뻐하는 중에는 미룬다)
    const canThrowSoon = phase === "aim" || phase === "fetch";
    feel.warn(isAboutToLeap && canThrowSoon);
    this.cat?.update({ act: catDoes, t: catTime, target, look: watched, wind: spot.wind, dt });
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
