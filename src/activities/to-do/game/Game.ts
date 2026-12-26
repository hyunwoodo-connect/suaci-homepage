import * as THREE from "three";

import type { GameHost } from "@/activities/game";
import { ease } from "@/lib/avatar/motion";
import { fetchCast } from "@/lib/game-kit/fetch";
import { recordSeconds } from "@/lib/game-kit/frame";
import { Sounds } from "@/lib/game-kit/sound";
import { recordLine, recordText } from "@/lib/game-labels";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import { BUNDLE, MODELS, SOUNDS } from "./assets";
import { BALL_Z, Balls } from "./balls";
import { Bits } from "./bits";
import { cellX, cellY } from "./board";
import type { Note } from "./board";
import type { Ball } from "./bounce";
import { Controls } from "./controls";
import { PUNCHLINE, recapLine } from "./farewell";
import { about, buzz, chainRate, countDown, lastSpot, newRound, paperOf, watchedX } from "./feel";
import type { HeroAct } from "./hero";
import { Hero } from "./hero";
import { Hud } from "./hud";
import { PAPER, TRIM } from "./palette";
import { Props } from "./props";
import { Room } from "./room";
import type { Round, RoundEvent, TornBy } from "./round";
import { freeRound, launch, movePaddle, notesLeft, paddleWidth, stepRound } from "./round";
import { GOAL, PADDLE_Y } from "./rules";
import { Sheets } from "./sheets";
import { Stage } from "./stage";

// 할 일 다 부숴: 쿠션을 든 내 아바타가 공을 받아쳐 벽의 포스트잇을 모두 뗀다.
// 판정은 round, 그리기는 나머지가 한다. 여기서는 일이 일어난 순서대로 그들을 부른다

/** 한 프레임은 길어도 이만큼(초) — 다른 탭에 다녀와도 한꺼번에 쏟아지지 않게 */
const MAX_STEP = 0.05;
/** 손가락이 민 것보다 쿠션이 조금 더 간다 — 엄지를 덜 움직여도 벽 끝까지 닿는다 */
const DRAG_GAIN = 1.3;
/** 화살표 키로 옮기는 빠르기(m/초) */
const KEY_SPEED = 5.2;
/** 다 뗀 순간 느려지는 정도와 그 시간(초) */
const SLOW_RATE = 0.22,
  SLOW_SECONDS = 0.9;
/** 끝 화면이 뜨기까지와 떠 있는 시간(초) */
const ENDING_AFTER = 2.9,
  ENDING_SECONDS = 2.4;
/** 놓친 뒤 풀이 죽어 있는 시간(초) */
const SLUMP_SECONDS = 0.75;
/** 넓어진 쿠션이 돌아가기 전에 이만큼 미리 깜빡인다(초) */
const SHRINK_WARNING = 1.6;
/** 이만큼 이어지면 숫자를 띄운다 */
const CHAIN_FROM = 4;

/** 무엇을 하는 중: 첫 손길 기다리기 · 놀기 · 깨고 나서 */
type Phase = "ready" | "play" | "ending";

/** 할 일 다 부숴 */
export class Game {
  private readonly stage: Stage;
  private readonly room = new Room();
  private readonly props = new Props();
  private readonly sheets = new Sheets();
  private readonly balls = new Balls();
  private readonly bits = new Bits();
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
  /** 쿠션을 두려는 가로 자리(m) */
  private aim = 0;
  /** 받아치는 법을 알았나(손짓을 거둔다) */
  private hasLearned = false;
  /** 느린 시간·멈춘 시간·풀 죽은 시간의 남은 초 */
  private slowLeft = 0;
  private stopLeft = 0;
  private slumpLeft = 0;
  private pace = 1;
  /** 카메라가 다가갈 자리(마지막 한 장) */
  private focus: { x: number; y: number } | null = null;
  /** 이번 판의 기록(초)과, 그 전까지의 내 최고 */
  private record = 0;
  private before: number | undefined;
  private hasTossed = false;
  private isEndingShown = false;
  private isFinished = false;
  private raf = 0;
  private last = 0;
  private stopped = false;
  private readonly push = new THREE.Vector2();

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly host: GameHost,
  ) {
    this.stage = new Stage(canvas);
    this.stage.scene.add(this.room.root, this.props.root);
    this.stage.scene.add(this.sheets.root, this.balls.root, this.bits.root);
    const parent = canvas.parentElement ?? document.body;
    this.hud = new Hud(parent, this.sounds.isMuted, {
      onLeave: () => host.onLeave(),
      onMute: (isMuted) => this.sounds.setMuted(isMuted),
    });
    this.sheets.reset(this.round.cells);
    this.hud.setLeft(GOAL);
    this.hud.frame.setClock(0);
    this.sizer = new ResizeObserver(() => {
      this.stage.resize();
      this.hud.stepAside(this.stage.isLow);
      if (this.hero) this.stage.render();
    });
    this.sizer.observe(canvas);
    this.controls = new Controls(canvas, {
      onTouch: () => this.begin(),
      onDrag: (px) => this.drag(px),
      onPoint: (px) => this.point(px),
    });
  }

  /** 아바타를 받아 쿠션을 들린다 */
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
      console.error("to-do", err);
      if (!this.stopped) this.host.onFail();
    }
  }

  /** 한 번 더: 새 벽부터 */
  playAgain() {
    this.hud.frame.clear();
    this.isGoalOn = true;
    this.startedAt = null;
    this.round = newRound();
    this.sheets.reset(this.round.cells);
    this.calm();
    this.aim = 0;
    this.hasLearned = false;
    this.hud.setLeft(GOAL);
    this.hud.frame.setClock(0);
    this.go("ready");
  }

  /** 박스를 닫고 계속 논다: 벽에 끝없이 붙고, 시계는 없다 */
  keepPlaying() {
    this.hud.frame.clear();
    this.isGoalOn = false;
    this.calm();
    freeRound(this.round);
    this.hud.frame.setClock(null);
    this.hud.setTally(this.round.everTorn);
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
    this.bits.dispose();
    this.balls.dispose();
    this.sheets.dispose();
    this.props.dispose();
    this.room.dispose();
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
    this.hasTossed = false;
    this.isEndingShown = false;
    this.isFinished = false;
  }

  // 느린 시간·풀 죽음·카메라를 거둔다
  private calm() {
    this.slowLeft = 0;
    this.stopLeft = 0;
    this.slumpLeft = 0;
    this.pace = 1;
    this.focus = null;
  }

  // 첫 손길: 시계가 돌고 공이 나간다
  private begin() {
    if (this.phase !== "ready" || !this.hero) return;
    this.startedAt = performance.now();
    this.host.onRound();
    launch(this.round);
    this.go("play");
  }

  private drag(px: number) {
    if (this.phase === "ending") return;
    this.aim += px * this.stage.metersPerPixel * DRAG_GAIN;
    this.steer();
  }

  private point(px: number) {
    if (this.phase === "ending") return;
    const middle = this.canvas.clientWidth / 2;
    this.aim = (px - middle) * this.stage.metersPerPixel;
    this.steer();
  }

  // 쿠션을 겨눈 자리로 — 벽에 막힌 만큼은 겨눈 자리도 되돌린다(끝에서 손가락이 헛돌지 않게)
  private steer() {
    movePaddle(this.round, this.aim);
    this.aim = this.round.paddleX;
  }

  private update(dt: number) {
    const hero = this.hero;
    if (!hero) return;
    this.phaseTime += dt;
    this.slowLeft = countDown(this.slowLeft, dt);
    this.slumpLeft = countDown(this.slumpLeft, dt);
    const wantedPace = this.slowLeft > 0 ? SLOW_RATE : 1,
      paceRate = this.slowLeft > 0 ? 40 : 5;
    this.pace += (wantedPace - this.pace) * ease(paceRate, dt);
    // 크게 터진 순간 아주 잠깐 멈춘다 — 맞았다는 것이 눈에 남는다
    const isHeld = this.stopLeft > 0;
    this.stopLeft = countDown(this.stopLeft, dt);
    const slowed = isHeld ? 0 : dt * this.pace;

    if (this.phase !== "ending" && this.controls.push !== 0) {
      this.aim += this.controls.push * KEY_SPEED * dt;
      this.steer();
    }
    const events = stepRound(this.round, slowed);
    let redone = 0;
    for (const event of events) {
      if (event.type === "stick" && event.why === "redo") redone += 1;
      this.react(event, hero);
    }
    if (redone > 0) this.showRedo(redone);
    if (this.isGoalOn && this.startedAt !== null) {
      const seconds = (performance.now() - this.startedAt) / 1000;
      this.hud.frame.setClock(seconds);
    }
    if (this.phase === "ending") this.end();
    this.paint(hero, dt, slowed);
  }

  private react(event: RoundEvent, hero: Hero) {
    if (event.type === "launch") this.sounds.play("poof", 1.35);
    if (event.type === "bounce") this.bounce(event.ball, event.on, hero);
    if (event.type === "dent") this.dent(event.note);
    if (event.type === "tear") this.tear(event.note, event);
    if (event.type === "stick") this.stick(event.note, event.why === "redo");
    if (event.type === "split") this.split(event.ball);
    if (event.type === "fade") this.bits.puff(event.ball.x, event.ball.y, BALL_Z, 4, 0.07);
    if (event.type === "wide" || event.type === "narrow") this.resize(event.type === "wide", hero);
    if (event.type === "drop") this.drop(event.ball, event.isLast);
    if (event.type === "clear") this.finish();
  }

  private bounce(ball: Ball, on: "cushion" | "wall" | "ceiling", hero: Hero) {
    this.balls.squish(ball);
    if (on === "cushion") {
      const half = paddleWidth(this.round) / 2,
        off = (ball.x - this.round.paddleX) / half,
        rate = 0.92 + Math.abs(off) * 0.22 + Math.random() * 0.1,
        top = PADDLE_Y + 0.04,
        front = BALL_Z + 0.2;
      hero.catch(off);
      this.sounds.play("poof", rate);
      this.bits.puff(ball.x, top, front, 5, 0.085);
      this.hasLearned = true;
      return;
    }
    const side = on === "wall" ? Math.sign(ball.x) : 0,
      rate = (on === "wall" ? 1 : 1.3) + Math.random() * 0.16,
      nudgeX = side * 0.012,
      nudgeY = on === "ceiling" ? 0.012 : 0;
    this.room.knock(side);
    this.sounds.play("tok", rate);
    this.bits.ring(ball.x, ball.y, 0.22, TRIM);
    if (!REDUCED_MOTION) this.stage.bump(nudgeX, nudgeY);
  }

  // 급한 일의 윗장이 떨어졌다
  private dent(note: Note) {
    const x = cellX(note.col),
      y = cellY(note.row);
    this.sheets.dent(note, 0, 1);
    this.push.set(0, 0);
    this.bits.tear(x, y, PAPER.urgent, 5, this.push);
    this.bits.ring(x, y, 0.34, PAPER.urgent);
    const rate = about(0.78, 0.08);
    this.sounds.play("tear", rate);
  }

  private tear(note: Note, how: { vx: number; vy: number; chain: number; by: TornBy }) {
    const x = cellX(note.col),
      y = cellY(note.row),
      color = paperOf(note),
      isBig = note.kind === "burst",
      scraps = isBig ? 14 : 8,
      ringSize = isBig ? 0.85 : 0.4,
      rate = chainRate(how.chain);
    this.sheets.tear(note, how.vx, how.vy);
    this.push.set(how.vx, how.vy);
    this.bits.tear(x, y, color, scraps, this.push);
    this.bits.ring(x, y, ringSize, color);
    this.sounds.play("tear", rate);
    if (isBig) {
      this.sounds.play("whoosh", 1.25);
      this.stopLeft = REDUCED_MOTION ? 0 : 0.05;
    }
    this.count();
    if (!REDUCED_MOTION) {
      const power = isBig ? 0.012 : 0.0045,
        ms = isBig ? 18 : 6;
      this.push.multiplyScalar(power);
      this.stage.bump(this.push.x, this.push.y);
      buzz(ms);
    }
    if (how.chain < CHAIN_FROM) return;
    const above = y + 0.2,
      at = this.stage.project(x, above, 0.2);
    this.hud.pop(`×${how.chain}`, at, how.chain);
  }

  private stick(note: Note, isRedo: boolean) {
    const x = cellX(note.col),
      y = cellY(note.row);
    this.sheets.stick(note, isRedo);
    const under = y - 0.1,
      rate = about(0.9, 0.35);
    this.bits.puff(x, under, 0.25, 3, 0.06);
    this.sounds.play("slap", rate);
    this.count();
  }

  private split(ball: Ball) {
    const rate = about(0.95, 0.2);
    this.sounds.play("split", rate);
    this.bits.ring(ball.x, ball.y, 0.6, PAPER.multi);
  }

  private resize(isWide: boolean, hero: Hero) {
    hero.stretch();
    const rate = isWide ? 1 : 0.72;
    this.sounds.play("stretch", rate);
  }

  // 공이 바닥에 떨어졌다. 마지막 공이었으면 놓친 것이다
  private drop(ball: Ball, isLast: boolean) {
    const z = BALL_Z + 0.9;
    this.bits.puff(ball.x, 0.06, z, 6, 0.11);
    this.sounds.play("tok", 0.6);
    if (!isLast || this.phase !== "play") return;
    this.slumpLeft = SLUMP_SECONDS;
    this.sounds.play("oops");
    if (REDUCED_MOTION) return;
    this.stage.bump(0, -0.07);
    buzz(45);
  }

  // 놓쳐서 다시 붙은 장수를 남은 수 옆에 띄운다 — 왜 늘었는지 보이게
  private showRedo(count: number) {
    const box = this.hud.frame.pill.getBoundingClientRect(),
      home = this.hud.frame.root.getBoundingClientRect(),
      at = { x: box.left - home.left + 36, y: box.bottom - home.top + 52 };
    this.hud.pop(`+${count}`, at, 2);
  }

  // 깼다: 시계가 멈추고, 시간이 느려지며 마지막 한 장으로 다가간다
  private finish() {
    if (this.phase !== "play" || !this.isGoalOn) return;
    const started = this.startedAt ?? performance.now(),
      elapsed = performance.now() - started;
    this.startedAt = null;
    this.hud.setLeft(0);
    this.slowLeft = SLOW_SECONDS;
    this.slumpLeft = 0;
    this.go("ending");
    this.sounds.play("win");
    buzz(80);
    this.record = recordSeconds(elapsed);
    this.hud.frame.setClock(this.record);
    // 알리기 전에 읽는다 — 알리고 나면 이번 기록이 곧 최고다
    this.before = this.host.best();
    this.host.onClear({ seconds: this.record });
  }

  private end() {
    // 느린 시간이 풀리면 바닥에 쌓인 종이를 한꺼번에 날린다
    if (!this.hasTossed && this.phaseTime > SLOW_SECONDS) {
      this.hasTossed = true;
      this.focus = null;
      this.sheets.toss();
      this.sounds.play("whoosh");
      if (!REDUCED_MOTION) this.stage.bump(0, 0.1);
    }
    if (!this.isEndingShown && this.phaseTime > ENDING_AFTER) {
      this.isEndingShown = true;
      const { misses, bestChain } = this.round,
        seconds = this.round.time,
        recap = recapLine({ torn: GOAL, misses, bestChain, seconds }),
        title = recordText(this.record),
        line = recordLine(this.record, this.before) ?? "";
      this.hud.frame.showEnding(`${recap} ${PUNCHLINE}`, title, 30, line);
    }
    if (this.isFinished || this.phaseTime < ENDING_AFTER + ENDING_SECONDS) return;
    this.isFinished = true;
    this.host.onFinished();
  }

  // 판정의 결과를 화면으로. dt 는 진짜 시간, slowed 는 다 뗀 순간 느려진 시간이다
  private paint(hero: Hero, dt: number, slowed: number) {
    const { round } = this;
    hero.update({
      dt,
      act: this.actOf(),
      x: round.paddleX,
      width: paddleWidth(round),
      isShrinking: round.wideLeft > 0 && round.wideLeft < SHRINK_WARNING,
      watch: watchedX(round),
    });
    this.balls.update(round.balls, dt);
    this.sheets.update(slowed);
    this.bits.update(slowed);
    this.room.update(dt);
    this.props.update(dt);
    const focus = REDUCED_MOTION || this.slowLeft <= 0 ? null : this.focus;
    this.stage.update(dt, focus);
    const isLearning = this.isGoalOn && !this.hasLearned && this.phase !== "ending";
    this.hud.showHint(isLearning);
    if (this.phase === "play" && notesLeft(round) === 1) this.focus = lastSpot(round);
  }

  // 위의 숫자: 목표가 있으면 남은 장수, 계속 놀 때는 뗀 장수
  private count() {
    if (!this.isGoalOn) return this.hud.setTally(this.round.everTorn);
    const left = notesLeft(this.round);
    this.hud.setLeft(left);
  }

  private actOf(): HeroAct {
    if (this.phase === "ending") return "cheer";
    return this.slumpLeft > 0 ? "slump" : "play";
  }
}

/* ─── 내부 ─────────────────────────── */
