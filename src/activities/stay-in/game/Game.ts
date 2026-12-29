import * as THREE from "three";

import type { GameHost, RunningGame } from "@/activities/game";
import { recordLine, recordText } from "@/lib/game-labels";
import { fetchCast } from "@/lib/game-kit/fetch";
import { recordSeconds } from "@/lib/game-kit/frame";
import { isOnTop } from "@/lib/game-kit/input";
import { TallyHud } from "@/lib/game-kit/tally-hud";

import { BUNDLE, MODELS } from "./assets";
import { Hero } from "./hero";
import { Blanket, Cat, Goods, Grabber } from "./props";
import type { Hand, Kind, Round, RoundEvent } from "./rules";
import { begin, GOAL, HAND, keepGoing, newRound, REEL, stepRound, WANTS, waveOf } from "./rules";
import { Stage } from "./stage";

// 이불 밖은 위험해: 판(rules)을 돌리고, 그 결과를 방·집게·아바타·표시에 옮긴다

/** 한 프레임이 이보다 길면 잘라 계산한다(초) */
const MAX_STEP = 0.05;
/** 깬 뒤: 만세를 보여 주는 시간, 끝 화면을 보여 주는 시간(초) */
/** 끝 장면에서 고양이가 눕는 자리(이불 자락 바깥) */
const NAP = { x: 1.02, z: 0.72 } as const;
const CHEER = 3.4,
  ENDING = 1.5;
const CLAW_ICON =
  '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21V11"/><path d="M12 11c-4 0-6-2.5-6-6"/><path d="M12 11c4 0 6-2.5 6-6"/></svg>';
/** 고비가 바뀔 때의 한마디 */
const WAVE_LINES: readonly string[] = ["", "고양이가 깼다", "점점 멀리 있다", "고양이 신났다"];
/** 끌어왔을 때의 한마디 */
const NAMES: Readonly<Record<Kind, string>> = {
  remote: "리모컨 확보",
  tangerine: "귤 확보",
  phone: "폰 확보",
  snack: "과자 확보",
  charger: "충전기 확보",
  book: "만화책 확보",
  mask: "안대 확보",
  doll: "인형 확보",
  tissue: "휴지 확보",
  sock: "수면 양말 확보",
  roller: "굴러간 귤 확보",
  cup: "코코아 확보",
  glasses: "안경 확보",
  cushion: "쿠션 확보",
  tablet: "태블릿 확보",
  delivery: "배달 왔다!",
};

/** 게임 하나 */
export class Game implements RunningGame {
  private readonly stage: Stage;
  private readonly hud: TallyHud;
  private readonly goods = new Goods();
  private readonly grabber = new Grabber();
  private readonly blanket = new Blanket();
  private readonly cat = new Cat();
  private readonly sizer: ResizeObserver;
  private readonly grip = new THREE.Vector3();
  private readonly hand: Hand = { isDown: false, x: HAND.x, z: HAND.z };
  private hero: Hero | null = null;
  private round: Round = newRound();
  private raf = 0;
  private last = 0;
  private stopped = false;
  private startedAt: number | null = null;
  private isGoalOn = true;
  private joy = 0;
  private cheer = 0;
  private isEndingShown = false;
  private isFinished = false;
  private ending: { note: string; title: string; extra: string } | null = null;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly host: GameHost,
  ) {
    this.stage = new Stage(canvas);
    this.stage.scene.add(this.goods.root, this.grabber.root, this.blanket.root, this.cat.root);
    const parent = canvas.parentElement ?? document.body;
    this.hud = new TallyHud(parent, "누른 채 뻗고, 떼면 집어요", CLAW_ICON, false, {
      onLeave: () => host.onLeave(),
      onMute: () => {},
    });
    this.hud.frame.setClock(0);
    canvas.addEventListener("pointerdown", this.onDown);
    window.addEventListener("pointermove", this.onMove);
    window.addEventListener("pointerup", this.onUp);
    window.addEventListener("pointercancel", this.onUp);
    this.sizer = new ResizeObserver(() => this.stage.resize());
    this.sizer.observe(canvas);
    // 개발 빌드에서만: 자동으로 해 보는 도구가 판을 읽고, 바닥의 자리를 화면의 점으로 바꾼다
    if (process.env.NODE_ENV !== "production")
      Object.assign(window, {
        __stayIn: () => ({ ...this.round, wants: WANTS }),
        __stayInPoint: (x: number, z: number) => this.toScreen(x, z),
      });
  }

  /** 아바타를 받아 첫 화면을 세운다 */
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
      this.stage.scene.add(actor.root);
      this.restart();
      this.last = performance.now();
      this.raf = requestAnimationFrame(this.tick);
      this.host.onProgress(1);
    } catch (err) {
      console.error("stay-in", err);
      if (!this.stopped) this.host.onFail();
    }
  }

  playAgain() {
    this.hud.clear();
    this.isGoalOn = true;
    this.hud.frame.setClock(0);
    this.restart();
  }

  keepPlaying() {
    this.hud.clear();
    this.isGoalOn = false;
    this.hud.frame.setClock(null);
    this.hud.setTally(null);
    this.resetEnding();
    keepGoing(this.round);
  }

  stop() {
    this.stopped = true;
    cancelAnimationFrame(this.raf);
    this.sizer.disconnect();
    this.canvas.removeEventListener("pointerdown", this.onDown);
    window.removeEventListener("pointermove", this.onMove);
    window.removeEventListener("pointerup", this.onUp);
    window.removeEventListener("pointercancel", this.onUp);
    this.hud.frame.dispose();
    this.goods.dispose();
    this.grabber.dispose();
    this.blanket.dispose();
    this.cat.dispose();
    this.stage.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  private restart() {
    const flip = Math.random() < 0.5 ? -1 : 1;
    this.round = newRound(flip);
    this.startedAt = null;
    this.hand.isDown = false;
    this.resetEnding();
    this.hud.setTally(`0/${GOAL}`);
    this.hud.frame.showTip(true);
  }

  private resetEnding() {
    this.cheer = 0;
    this.joy = 0;
    this.isEndingShown = false;
    this.isFinished = false;
    this.ending = null;
  }

  // 바닥의 자리를 화면의 점(px)으로
  private toScreen(x: number, z: number) {
    const point = new THREE.Vector3(x, 0, z).project(this.stage.camera),
      box = this.canvas.getBoundingClientRect();
    return {
      x: box.left + ((point.x + 1) / 2) * box.width,
      y: box.top + ((1 - point.y) / 2) * box.height,
    };
  }

  private readonly onDown = (e: PointerEvent) => {
    if (!isOnTop(this.canvas)) return;
    if (!this.stage.pick(e.clientX, e.clientY, this.hand)) return;
    this.hand.isDown = true;
    if (this.round.phase !== "ready") return;
    begin(this.round);
    this.hud.frame.showTip(false);
    if (!this.isGoalOn) return;
    this.startedAt = performance.now();
    this.host.onRound();
  };

  private readonly onMove = (e: PointerEvent) => {
    if (this.hand.isDown) this.stage.pick(e.clientX, e.clientY, this.hand);
  };

  private readonly onUp = () => {
    this.hand.isDown = false;
  };

  private readonly tick = (now: number) => {
    this.raf = requestAnimationFrame(this.tick);
    const elapsed = (now - this.last) / 1000;
    this.last = now;
    let left = Math.min(0.25, elapsed);
    while (left > 0) {
      const dt = Math.min(MAX_STEP, left);
      left -= dt;
      const events = stepRound(this.round, dt, this.hand);
      for (const event of events) this.react(event);
    }
    const dt = Math.min(0.1, elapsed);
    this.draw(dt);
  };

  private react(event: RoundEvent) {
    const { hud, round } = this;
    if (event.type === "got") {
      this.joy = 1;
      const { kind } = WANTS[event.index];
      hud.say(NAMES[kind], 800);
      if (this.isGoalOn) hud.setTally(`${round.got}/${GOAL}`);
    }
    if (event.type === "wrong") hud.say("그거 말고!", 800);
    if (event.type === "miss") hud.say("조금만 더!", 700);
    if (event.type === "pounce") {
      this.cat.pounce();
      hud.say("야옹! 내 장난감", 900);
    }
    if (event.type === "slip") hud.say("으, 추워!", 1400);
    if (event.type === "wave") {
      const line = WAVE_LINES[event.wave] ?? "거의 다 왔다";
      hud.say(line, 1300);
    }
    if (event.type === "clear") this.finish();
  }

  // 깬 순간: 기록을 알린다
  private finish() {
    if (!this.isGoalOn) {
      keepGoing(this.round);
      return;
    }
    const started = this.startedAt ?? performance.now(),
      elapsed = performance.now() - started,
      seconds = recordSeconds(elapsed);
    this.startedAt = null;
    this.hud.frame.setClock(seconds);
    const before = this.host.best();
    const { misses, wrongs, pounces, slips } = this.round,
      fumbles = misses + wrongs,
      parts = [
        fumbles > 0 ? `헛집음 ${fumbles}번` : "",
        pounces > 0 ? `고양이 ${pounces}번` : "",
        slips > 0 ? `이불 ${slips}번` : "",
      ].filter(Boolean),
      stats = parts.length > 0 ? parts.join(" · ") : "한 번도 안 놓쳤다",
      note = `외출 거리 0m · ${stats}`;
    this.hud.say("오늘 외출 거리 0m", 3200);
    this.host.onClear({ seconds, note });
    this.ending = { note, title: recordText(seconds), extra: recordLine(seconds, before) ?? "" };
  }

  private draw(dt: number) {
    const { round, stage, hud, hero } = this;
    if (!hero) return;
    if (this.startedAt !== null) {
      const seconds = (performance.now() - this.startedAt) / 1000;
      hud.frame.setClock(seconds);
    }
    const calmer = this.joy - dt * 2.5;
    this.joy = Math.max(0, calmer);
    const isCold = round.rewrap > 0,
      isDone = round.phase === "done",
      outX = round.claw.x - HAND.x,
      outZ = round.claw.z - HAND.z,
      long = Math.hypot(outX, outZ);
    hero.update({ dt, claw: round.claw, long, isCold, isDone, joy: this.joy });
    const isReeling = round.reel > 0,
      reel = isReeling ? 1 - round.reel / REEL : -1,
      squeeze = isReeling ? 1 : 0;
    this.grabber.root.visible = !isCold && !isDone;
    this.grabber.aim(this.grip, round.claw, squeeze);
    this.goods.update(round, reel, round.claw);
    const aside = THREE.MathUtils.clamp(round.claw.x, -1, 1);
    this.blanket.update(dt, isCold, round.time, aside);
    this.blanket.grip(this.grip);
    const isAsleep = waveOf(round.got) === 0;
    // 다 끌어오면 고양이가 이불 곁으로 와서 같이 잔다
    if (isDone) {
      const pull = dt * 2.2,
        near = Math.min(1, pull);
      round.cat.x += (NAP.x - round.cat.x) * near;
      round.cat.z += (NAP.z - round.cat.z) * near;
    }
    const isNapping = isDone && this.cheer > 1.6;
    this.cat.update(dt, round.cat, round.time, isAsleep || isNapping);
    stage.render();
    if (isDone) this.end(dt);
  }

  // 깬 뒤: 만세 → 끝 화면 → 틀에 넘긴다
  private end(dt: number) {
    this.cheer += dt;
    if (!this.isEndingShown && this.cheer > CHEER && this.ending) {
      this.isEndingShown = true;
      const { note, title, extra } = this.ending;
      this.hud.frame.showEnding(note, title, 30, extra);
    }
    if (this.isFinished || this.cheer < CHEER + ENDING) return;
    this.isFinished = true;
    this.host.onFinished();
  }
}
