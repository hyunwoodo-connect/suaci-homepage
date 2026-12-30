import * as THREE from "three";

import type { GameHost } from "@/activities/game";
import { seeded } from "@/lib/game-kit/random";
import { recordLine, recordText } from "@/lib/game-labels";
import { fetchCast } from "@/lib/game-kit/fetch";
import { recordSeconds } from "@/lib/game-kit/frame";
import { Sounds } from "@/lib/game-kit/sound";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";
import { say, tallyLine } from "@/lib/game-words";

import { DO_NOT_DISTURB_GOAL } from "../goal";
import { BUNDLE, MODELS, SOUNDS } from "./assets";
import { Blade } from "./blade";
import { Flock } from "./flock";
import { Fx } from "./fx";
import { Hero } from "./hero";
import type { HeroAct } from "./hero";
import { Hud } from "./hud";
import type { KeySlash } from "./input";
import { Input } from "./input";
import { BLADE_EDGE, HALO } from "./palette";
import { Reactions } from "./react";
import { Room } from "./room";
import type { Round, RoundEvent } from "./round";
import {
  HOVER_Y,
  PHONE_Y,
  beginStroke,
  idleRound,
  slashRound,
  startRound,
  stepRound,
} from "./round";
import { firstPlay, roundSeed } from "./seeded";
import { Shapes } from "./shapes";
import { PLANE_Z, Stage } from "./stage";

// 화면에 나가는 말
const SWIPE_TO_SILENCE_TEXT = say({
  ko: "쓱 그어서 꺼요",
  en: "Swipe to silence",
  ja: "スワイプで消す",
});

// 게임의 진행: 받기 → 첫 손길(시계 시작) → 폰에서 튀어 오르는 알림을 그어 끈다 → 목표만큼 끄면 '방해 금지'가 켜지고 끝 화면.
// 판정은 round, 그리기는 room·flock·hero·blade·fx·stage, 글자는 hud, 눈과 귀의 반응은 react 가 한다

/** 스위치가 켜진 뒤 끝 화면이 뜨기까지와 떠 있는 시간(초) */
const ENDING_AFTER = 1.1,
  ENDING_SECONDS = 2.3;
/** 한 프레임은 길어도 이만큼(초) — 다른 탭에 다녀와도 알림이 순간 이동하지 않게 */
const MAX_STEP = 0.05;
/** 다 끈 순간 느려지는 정도와 그 시간(초) */
const SLOW = 0.25,
  SLOW_SECONDS = 0.5;
/** 키보드로 긋는 높이의 범위(m)와 옮기는 빠르기(m/s) */
const AIM_LOW = 0.7,
  AIM_HIGH = 2.7,
  AIM_SPEED = 1.9;
/** 시연하는 손이 긋는 높이: 떠 있는 첫 알림을 비스듬히 가로지른다 */
const SWIPE_FROM_Y = HOVER_Y - 0.2,
  SWIPE_TO_Y = HOVER_Y + 0.2;
/** 반가운 알림을 알려 주는 말이 떠 있는 시간(초) */
const NICE_TIP_SECONDS = 4;

/** 무엇을 하는 중: 첫 손길 기다리기 · 놀기 · 다 끄고 스위치 켜지기 · 끝 화면 */
type Phase = "ready" | "play" | "hush" | "ending";

/** 방해 금지 */
export class Game {
  private readonly stage: Stage;
  private readonly room = new Room();
  private readonly shapes = new Shapes();
  private readonly flock = new Flock(this.shapes);
  private readonly blade = new Blade();
  private readonly fx = new Fx();
  private readonly sounds = new Sounds(SOUNDS);
  private readonly hud: Hud;
  private readonly input: Input;
  private readonly aimLine: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private hero: Hero | null = null;
  private reactions: Reactions | null = null;
  private round: Round;
  private phase: Phase = "ready";
  /** 이 상태로 지난 시간(초) */
  private phaseTime = 0;
  private isGoalOn = true;
  private startedAt: number | null = null;
  /** 판 번호 — 화면을 열 때마다 다른 데서 시작해, 다시 열어도 같은 판이 되풀이되지 않는다 */
  private plays = firstPlay();
  /** 지금 긋는 획의 마지막 자리(판 위, m). 긋고 있지 않으면 null */
  private last: { x: number; y: number } | null = null;
  private readonly point = { x: 0, y: 0 };
  private aimY = HOVER_Y;
  /** 반가운 알림 안내를 거둘 때(판의 시각). 아직 안 나왔으면 null */
  private niceTipUntil: number | null = null;
  private isEndingShown = false;
  private isFinished = false;
  private raf = 0;
  private lastFrame = 0;
  private stopped = false;
  private readonly sizer: ResizeObserver;
  private readonly spot = new THREE.Vector3();

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly host: GameHost,
  ) {
    this.stage = new Stage(canvas);
    this.round = this.newRound(DO_NOT_DISTURB_GOAL.count);
    const line = new THREE.PlaneGeometry(1, 0.014);
    const faint = new THREE.MeshBasicMaterial({
      color: HALO,
      transparent: true,
      opacity: 0.7,
      depthTest: false,
    });
    this.aimLine = new THREE.Mesh(line, faint);
    this.aimLine.visible = false;
    this.aimLine.renderOrder = 15;
    this.stage.scene.add(
      this.room.root,
      this.flock.root,
      this.fx.root,
      this.blade.mesh,
      this.aimLine,
    );
    const parent = canvas.parentElement ?? document.body;
    this.hud = new Hud(parent, DO_NOT_DISTURB_GOAL.count, this.sounds.isMuted, {
      onLeave: () => host.onLeave(),
      onMute: (isMuted) => this.sounds.setMuted(isMuted),
    });
    this.hud.setCount(0, true);
    this.hud.frame.setClock(0);
    this.input = new Input(canvas, {
      onStart: (x, y) => this.startStroke(x, y),
      onMove: (x, y) => this.moveStroke(x, y),
      onEnd: () => this.endStroke(),
      onKeySlash: (where) => this.keySlash(where),
    });
    this.sizer = new ResizeObserver(() => {
      this.stage.resize();
      this.round.reach = this.stage.reach;
      this.round.ceiling = this.stage.ceiling;
      this.hud.layout();
      if (this.phase === "ready") this.showSwipe();
      if (this.hero) this.stage.render();
    });
    this.sizer.observe(canvas);
  }

  /** 내 아바타를 받아 소파에 앉힌다 */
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
      const hero = new Hero(actor);
      this.hero = hero;
      this.stage.scene.add(hero.root);
      this.reactions = new Reactions({
        stage: this.stage,
        flock: this.flock,
        fx: this.fx,
        hero,
        hud: this.hud,
        sounds: this.sounds,
        toScreen: (x, y) => this.toScreen(x, y),
      });
      this.showSwipe();
      this.lastFrame = performance.now();
      this.raf = requestAnimationFrame(this.tick);
      this.host.onProgress(1);
    } catch (err) {
      console.error("do-not-disturb", err);
      if (!this.stopped) this.host.onFail();
    }
  }

  /** 한 번 더: 0개부터 */
  playAgain() {
    this.restart(DO_NOT_DISTURB_GOAL.count);
    this.hud.frame.setClock(0);
    this.go("ready");
    this.showSwipe();
  }

  /** 박스를 닫고 계속 논다: 목표 없이 알림이 끝없이 온다 */
  keepPlaying() {
    this.restart(null);
    this.hud.frame.setClock(null);
    this.go("play");
  }

  /** 멈추고 만든 것을 모두 치운다 */
  stop() {
    this.stopped = true;
    cancelAnimationFrame(this.raf);
    this.sizer.disconnect();
    this.input.dispose();
    this.hud.dispose();
    this.sounds.dispose();
    this.hero?.dispose();
    this.flock.dispose();
    this.shapes.dispose();
    this.blade.dispose();
    this.fx.dispose();
    this.room.dispose();
    this.aimLine.geometry.dispose();
    this.aimLine.material.dispose();
    this.stage.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  private newRound(goal: number | null): Round {
    // 판마다 다른 알림이 다른 자리로 난다(묶음의 차례와 크기는 같다 — 기록은 운이 아니라 손이 정한다)
    this.plays += 1;
    const today = new Date(),
      seed = roundSeed(today, this.plays),
      rand = seeded(seed);
    const round = startRound(goal, rand, this.stage.reach);
    round.ceiling = this.stage.ceiling;
    return round;
  }

  private restart(goal: number | null) {
    this.hud.clear();
    this.isGoalOn = goal !== null;
    this.startedAt = null;
    this.round = this.newRound(goal);
    this.last = null;
    this.niceTipUntil = null;
    this.isEndingShown = false;
    this.isFinished = false;
    this.flock.clear();
    this.fx.clear();
    this.blade.cut();
    this.blade.setDull(false);
    this.room.reset();
    this.reactions?.reset();
    this.hero?.reset();
    this.hud.setTip(SWIPE_TO_SILENCE_TEXT);
    this.hud.setCount(0, this.isGoalOn);
  }

  private go(phase: Phase) {
    this.phase = phase;
    this.phaseTime = 0;
  }

  // 첫 손길: 시계를 켠다
  private begin() {
    this.startedAt = performance.now();
    this.host.onRound();
    this.hud.showSwipe(null);
    this.go("play");
  }

  private startStroke(x: number, y: number) {
    if (this.phase === "ready") this.begin();
    if (this.phase !== "play") return;
    this.stage.toField(x, y, this.point);
    this.last = { ...this.point };
    beginStroke(this.round);
    this.blade.setDull(false);
    this.blade.touch(this.point.x, this.point.y, true);
    // 닿은 그 프레임에 손끝에서 작은 고리가 번진다(획은 움직여야 보이므로)
    this.fx.ring(this.point.x, this.point.y, BLADE_EDGE, 0.45);
    // 알림을 콕 눌러도 꺼진다
    this.slash(this.point.x, this.point.y, this.point.x, this.point.y);
  }

  private moveStroke(x: number, y: number) {
    const { last } = this;
    if (!last || this.phase !== "play") return;
    this.stage.toField(x, y, this.point);
    this.blade.touch(this.point.x, this.point.y, false);
    this.slash(last.x, last.y, this.point.x, this.point.y);
    last.x = this.point.x;
    last.y = this.point.y;
  }

  private endStroke() {
    this.last = null;
  }

  // 키보드: 지금 높이에서 가로로 한 번에 긋는다
  private keySlash(where: KeySlash) {
    if (this.phase === "ready") this.begin();
    if (this.phase !== "play") return;
    const side = this.stage.reach + 0.3;
    const from = where === "right" ? 0 : -side,
      to = where === "left" ? 0 : side;
    beginStroke(this.round);
    this.blade.setDull(false);
    for (let i = 0; i <= 8; i += 1) {
      const x = from + ((to - from) * i) / 8;
      this.blade.touch(x, this.aimY, i === 0);
    }
    this.slash(from, this.aimY, to, this.aimY);
  }

  private slash(ax: number, ay: number, bx: number, by: number) {
    const events = slashRound(this.round, ax, ay, bx, by);
    for (const event of events) this.react(event);
  }

  private react(event: RoundEvent) {
    if (event.type === "clear") {
      this.finish();
      return;
    }
    if (event.type === "buzz") {
      // 곧 튀어나온다: 폰에서 물결이 먼저 번진다
      this.fx.ring(0, PHONE_Y, BLADE_EDGE, 0.5);
      return;
    }
    this.reactions?.handle(event);
    if (event.type === "oops") this.blade.setDull(true);
    if (event.type === "spawn" && event.item.isNice && this.niceTipUntil === null) {
      this.niceTipUntil = this.round.time + NICE_TIP_SECONDS;
      this.hud.setTip(
        say({
          ko: "반가운 알림은 그냥 두세요",
          en: "Leave the good ones",
          ja: "うれしい通知は残して",
        }),
      );
    }
  }

  // 깬 순간: 기록을 알리고, 남은 알림이 스러지며 '방해 금지'가 켜진다
  private finish() {
    const started = this.startedAt ?? performance.now();
    const elapsed = performance.now() - started;
    this.startedAt = null;
    const seconds = recordSeconds(elapsed);
    this.hud.frame.setClock(seconds);
    // 이번 기록을 적기 전의 내 최고와 견준다
    const before = this.host.best();
    this.host.onClear({ seconds });
    this.last = null;
    this.go("hush");
    this.flock.hush();
    this.blade.cut();
    this.sounds.play("win");
    this.hero?.toss();
    if (!REDUCED_MOTION) this.stage.zoom(1);
    const { oops, bestCombo } = this.round;
    const note = tallyLine({ misses: oops, combo: bestCombo });
    this.hud.switchOn(() => {
      this.go("ending");
      this.ending = { note, title: recordText(seconds), extra: recordLine(seconds, before) ?? "" };
    });
  }

  private ending: { note: string; title: string; extra: string } | null = null;

  private end() {
    if (!this.isEndingShown && this.phaseTime > ENDING_AFTER && this.ending) {
      this.isEndingShown = true;
      const { note, title, extra } = this.ending;
      this.hud.frame.showEnding(note, title, 30, extra);
    }
    if (this.isFinished || this.phaseTime < ENDING_AFTER + ENDING_SECONDS) return;
    this.isFinished = true;
    this.host.onFinished();
  }

  private readonly tick = (now: number) => {
    if (this.stopped) return;
    this.raf = requestAnimationFrame(this.tick);
    const elapsed = (now - this.lastFrame) / 1000;
    this.lastFrame = now;
    const dt = Math.min(MAX_STEP, elapsed);
    this.update(dt);
    this.stage.render();
  };

  private update(dt: number) {
    const { hero, reactions, round } = this;
    if (!hero || !reactions) return;
    this.phaseTime += dt;
    // 껐을 때의 잠깐 멈춤은 그림에만 건다(갈라진 조각이 그 자리에 붙들린다). 판과 시계는 서지 않는다 — 움직임을 줄인 화면과 같은 기록이 나오게
    const isFrozen = reactions.freeze > 0;
    reactions.freeze = isFrozen ? reactions.freeze - dt : 0;
    const worldDt = isFrozen ? 0 : dt;
    if (this.phase === "ready") idleRound(round, this.phaseTime);
    if (this.phase === "play") {
      const events = stepRound(round, dt);
      for (const event of events) this.react(event);
    }
    if (this.phase === "ending") this.end();
    if (this.isGoalOn && this.startedAt !== null) {
      const seconds = (performance.now() - this.startedAt) / 1000;
      this.hud.frame.setClock(seconds);
    }
    this.hud.setCount(round.count, this.isGoalOn);
    this.paint(hero, reactions, dt, worldDt);
  }

  // 판정의 결과를 화면으로
  private paint(hero: Hero, reactions: Reactions, dt: number, worldDt: number) {
    const { round, stage } = this;
    const isOff = this.phase === "hush" || this.phase === "ending";
    const isSlow = this.phase === "hush" && this.phaseTime < SLOW_SECONDS && !REDUCED_MOTION;
    const pace = isSlow ? SLOW : 1;
    const goal = round.goal ?? DO_NOT_DISTURB_GOAL.count,
      done = round.count / goal,
      progress = isOff || done > 1 ? 1 : done;
    reactions.update(dt);
    const act = this.actOf(reactions);
    hero.update({ dt, act, calm: progress });
    const cozy = this.room.update(dt, progress, isOff);
    stage.setMood(cozy);
    stage.update(dt);
    const flockDt = worldDt * pace,
      fxDt = dt * pace;
    this.flock.update(round.items, flockDt);
    this.fx.update(fxDt);
    this.blade.update(dt);
    this.aim(dt);
    const isLearning = this.phase === "ready" || (round.cuts < 2 && round.time < 7);
    const isWarned = this.niceTipUntil !== null && round.time < this.niceTipUntil;
    this.hud.frame.showTip(this.isGoalOn && !isOff && (isLearning || isWarned));
  }

  private actOf(reactions: Reactions): HeroAct {
    if (this.phase === "hush") return "stretch";
    if (this.phase === "ending") return "lounge";
    return reactions.shock > 0 ? "shock" : "sit";
  }

  // 키보드로 놀 때만 긋는 높이의 선을 보인다
  private aim(dt: number) {
    const moved = this.aimY + this.input.aim * AIM_SPEED * dt;
    this.aimY = THREE.MathUtils.clamp(moved, AIM_LOW, AIM_HIGH);
    this.aimLine.visible =
      this.input.hasKeyboard && this.phase !== "hush" && this.phase !== "ending";
    this.aimLine.position.set(0, this.aimY, PLANE_Z);
    this.aimLine.scale.x = this.stage.width;
  }

  // 첫 손길 전: 떠 있는 첫 알림을 가로질러 긋는 손을 보여 준다
  private showSwipe() {
    const from = this.toScreen(-0.42, SWIPE_FROM_Y),
      to = this.toScreen(0.42, SWIPE_TO_Y);
    this.hud.showSwipe({ from, to });
  }

  private toScreen(x: number, y: number): { x: number; y: number } {
    this.spot.set(x, y, PLANE_Z);
    return this.stage.project(this.spot);
  }
}
