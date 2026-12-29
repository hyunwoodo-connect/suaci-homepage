import * as THREE from "three";

import type { GameHost, RunningGame } from "@/activities/game";
import { recordLine, recordText } from "@/lib/game-labels";
import { fetchCast } from "@/lib/game-kit/fetch";
import { recordSeconds } from "@/lib/game-kit/frame";
import { isOnTop } from "@/lib/game-kit/input";

import { BUNDLE, MODELS } from "./assets";
import { Hero } from "./hero";
import type { HeroFrame } from "./hero";
import { Hud } from "./hud";
import { Ladle, Pot, Table } from "./props";
import type { Round, RoundEvent, Step } from "./rules";
import { bandOf, begin, doneOf, keepGoing, newRound, stepRound } from "./rules";
import { Stage } from "./stage";

// 라면 물 올렸어: 판(rules)을 돌리고, 그 결과를 부엌·냄비·아바타·표시에 옮긴다

/** 한 프레임이 이보다 길면 잘라 계산한다(초) */
const MAX_STEP = 0.05;
/** 깬 뒤: 만세를 보여 주는 시간, 끝 화면을 보여 주는 시간(초) */
const CHEER = 1.5,
  ENDING = 1.5;
/** 단계가 바뀔 때의 한마디 */
const LINES: Readonly<Record<Step, string>> = {
  boil: "물부터 팔팔",
  noodle: "면 넣었다, 불 줄여!",
  soup: "스프 투하, 넘칠라",
  egg: "달걀은 약불에 살살",
};

/** 게임 하나 */
export class Game implements RunningGame {
  private readonly stage: Stage;
  private readonly hud: Hud;
  private readonly pot = new Pot();
  private readonly table = new Table();
  private readonly ladle = new Ladle();
  private stir = 0;
  private readonly sizer: ResizeObserver;
  private readonly grip = new THREE.Vector3();
  private hero: Hero | null = null;
  private round: Round = newRound();
  private raf = 0;
  private last = 0;
  private stopped = false;
  private isDown = false;
  private finger: number | null = null;
  private startedAt: number | null = null;
  private isGoalOn = true;
  private mess: "spill" | "cold" | null = null;
  private cheer = 0;
  private isEndingShown = false;
  private isFinished = false;
  private ending: { note: string; title: string; extra: string } | null = null;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly host: GameHost,
  ) {
    this.stage = new Stage(canvas);
    this.stage.scene.add(this.pot.root, this.table.root, this.ladle.root);
    const parent = canvas.parentElement ?? document.body;
    this.hud = new Hud(parent, false, { onLeave: () => host.onLeave(), onMute: () => {} });
    this.hud.frame.setClock(0);
    canvas.addEventListener("pointerdown", this.onDown);
    window.addEventListener("pointerup", this.onUp);
    window.addEventListener("pointercancel", this.onUp);
    window.addEventListener("keydown", this.onKey);
    window.addEventListener("keyup", this.onKey);
    this.sizer = new ResizeObserver(() => this.stage.resize());
    this.sizer.observe(canvas);
    // 개발 빌드에서만: 자동으로 해 보는 도구가 판과 지금의 띠를 읽는다
    if (process.env.NODE_ENV !== "production")
      Object.assign(window, { __ramyeon: () => ({ ...this.round, band: bandOf(this.round) }) });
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
      console.error("ramyeon", err);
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
    this.hud.setBowl(null);
    this.resetEnding();
    keepGoing(this.round);
  }

  stop() {
    this.stopped = true;
    cancelAnimationFrame(this.raf);
    this.sizer.disconnect();
    this.canvas.removeEventListener("pointerdown", this.onDown);
    window.removeEventListener("pointerup", this.onUp);
    window.removeEventListener("pointercancel", this.onUp);
    window.removeEventListener("keydown", this.onKey);
    window.removeEventListener("keyup", this.onKey);
    this.hud.frame.dispose();
    this.pot.dispose();
    this.ladle.dispose();
    this.table.dispose();
    this.stage.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  private restart() {
    this.round = newRound();
    this.startedAt = null;
    this.isDown = false;
    this.finger = null;
    this.mess = null;
    this.resetEnding();
    this.table.setBowls(0);
    this.hud.setBowl(0);
    this.hud.frame.showTip(true);
  }

  private resetEnding() {
    this.cheer = 0;
    this.isEndingShown = false;
    this.isFinished = false;
    this.ending = null;
  }

  // 누름: 첫 손가락만 센다(둘째 손가락이 닿아도 불은 그대로다)
  private readonly onDown = (e: PointerEvent) => {
    if (!isOnTop(this.canvas) || this.finger !== null) return;
    this.finger = e.pointerId;
    this.press(true);
  };

  private readonly onUp = (e: PointerEvent) => {
    if (e.pointerId !== this.finger) return;
    this.finger = null;
    this.press(false);
  };

  private readonly onKey = (e: KeyboardEvent) => {
    if (e.code !== "Space" || e.repeat) return;
    e.preventDefault();
    this.press(e.type === "keydown");
  };

  private press(isDown: boolean) {
    this.isDown = isDown;
    if (!isDown || this.round.phase !== "ready") return;
    begin(this.round);
    this.hud.frame.showTip(false);
    this.hud.say(LINES.boil, 1200);
    if (!this.isGoalOn) return;
    this.startedAt = performance.now();
    this.host.onRound();
  }

  private readonly tick = (now: number) => {
    this.raf = requestAnimationFrame(this.tick);
    const elapsed = (now - this.last) / 1000;
    this.last = now;
    let left = Math.min(0.25, elapsed);
    while (left > 0) {
      const dt = Math.min(MAX_STEP, left);
      left -= dt;
      const events = stepRound(this.round, dt, this.isDown);
      for (const event of events) this.react(event);
    }
    const dt = Math.min(0.1, elapsed);
    this.draw(dt);
  };

  private react(event: RoundEvent) {
    const { hud, round } = this;
    if (event.type === "step") {
      this.hero?.hand(this.grip);
      this.table.toss(event.step, this.grip);
      hud.say(LINES[event.step], 1300);
    }
    if (event.type === "spill") {
      this.mess = "spill";
      this.stage.jolt();
      hud.say("넘친다, 넘쳐!", 1200);
    }
    if (event.type === "cold") {
      this.mess = "cold";
      hud.say("다 식었네… 다시", 1200);
    }
    if (event.type === "back") this.mess = null;
    if (event.type === "bowl") {
      const line = event.isClean ? "한 그릇 뚝딱" : "한 그릇 완성";
      hud.say(line, 1100);
      const made = event.bowl + 1;
      this.table.setBowls(made);
    }
    if (event.type === "next") {
      if (this.isGoalOn) hud.setBowl(round.bowl);
      hud.say(LINES.boil, 1100);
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
    const { spills, colds } = this.round,
      parts = [spills > 0 ? `넘침 ${spills}번` : "", colds > 0 ? `식힘 ${colds}번` : ""].filter(
        Boolean,
      ),
      note = parts.length > 0 ? parts.join(" · ") : "한 번도 안 넘겼다";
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
    const isDone = round.phase === "done",
      isServing = round.phase === "serve" || isDone,
      mood: HeroFrame["mood"] = isDone ? "done" : isServing ? "serve" : (this.mess ?? "cook");
    hero.update({ dt, isDown: this.isDown, isRight: round.isRight, foam: round.foam, mood });
    const now = bandOf(round),
      room = now.high - now.low,
      level = (round.heat - now.low) / room;
    this.pot.update({
      dt,
      time: round.time,
      heat: round.heat,
      foam: round.foam,
      level,
      chill: round.chill,
      stage: round.stage,
      isDown: this.isDown && !isServing,
      isServing,
    });
    this.table.update(dt);
    // 국자: 알맞게 끓을 때 빨리 젓는다. 팔을 벌리는 동안(넘침·담기)은 내려놓는다
    const pace = round.isRight ? 5.5 : 2.4;
    this.stir += dt * pace;
    hero.hand(this.grip);
    this.ladle.root.visible = mood === "cook" || mood === "cold";
    this.ladle.aim(this.grip, this.stir);
    const done = isServing ? 1 : doneOf(round);
    hud.setDone(done);
    stage.render(dt, round.time);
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
