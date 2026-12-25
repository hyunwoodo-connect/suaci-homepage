import type { GameHost } from "@/activities/game";
import { fetchCast } from "@/lib/game-kit/fetch";
import { isForButton, isOnTop } from "@/lib/game-kit/input";
import { Sounds } from "@/lib/game-kit/sound";

import { SKIP_MONDAY_GOAL } from "../goal";
import type { ModelKey } from "./assets";
import { BUNDLE, MODELS, SOUNDS } from "./assets";
import { Hero } from "./hero";
import { Hud } from "./hud";
import { loadType } from "./print";
import { endingNote, fallLine, perfectLine, weekendLine } from "./quips";
import type { Round, RoundEvent } from "./round";
import { cancel, currentWeek, goOn, press, release, startRound, stepRound } from "./round";
import { Show, loadOf } from "./show";
import { Stage } from "./stage";

// 게임의 진행: 받기 → 첫 손길(시계 시작) → 날짜 칸을 건너 주말 넷 → 의자에 눕고 끝 화면. 판정은 round, 그리기는 show·stage,
// 글자는 hud 가 한다. 여기서는 손짓을 넘기고, 일어난 일의 순서대로 그들을 부른다

/** 끝 화면이 뜨기까지와 떠 있는 시간(초) */
const ENDING_AFTER = 2.9,
  ENDING_SECONDS = 2.3;
/** 한 프레임은 길어도 이만큼(초) — 다른 탭에 다녀와도 판정이 건너뛰지 않게 */
const MAX_STEP = 0.05;
/** 뛰는 키 */
const JUMP_KEYS: readonly string[] = ["Space", "ArrowUp"];
/** 힘을 모으는 동안 소리가 나는 사이(초) */
const TICK_EVERY = 0.085;
/** 이어진 한가운데의 음높이(도·레·미) */
const COMBO_RATES = [1, 1.122, 1.26] as const;
/** 이만큼 옮기면 조작은 익힌 것이다 */
const LEARNED_LANDS = 2;

/** 무엇을 하는 중: 첫 손길 기다리기 · 놀기 · 깬 뒤 */
type Phase = "ready" | "play" | "ending";

/** 월요일 건너뛰기 */
export class Game {
  private readonly stage: Stage;
  private readonly sounds = new Sounds(SOUNDS);
  private readonly hud: Hud;
  private hero: Hero | null = null;
  private show: Show | null = null;
  private round: Round = startRound(SKIP_MONDAY_GOAL.count);
  private phase: Phase = "ready";
  private isGoalOn = true;
  private startedAt: number | null = null;
  /** 깬 뒤로 지난 시간(초) */
  private endingTime = 0;
  private isEndingShown = false;
  private isFinished = false;
  /** 떨어진 뒤 다시 설 때까지 점선으로 돕는다 */
  private isHelped = false;
  private lands = 0;
  private tickLeft = 0;
  /** 누르고 있는 손가락이나 키 하나. 둘째 손가락은 못 본 척한다 */
  private holder: number | string | null = null;
  private raf = 0;
  private last = 0;
  private stopped = false;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly host: GameHost,
  ) {
    this.stage = new Stage(canvas);
    const parent = canvas.parentElement ?? document.body;
    this.hud = new Hud(parent, SKIP_MONDAY_GOAL.count, this.sounds.isMuted, {
      onLeave: () => host.onLeave(),
      onMute: (isMuted) => this.sounds.setMuted(isMuted),
    });
    this.hud.setWeekends(0);
    this.hud.frame.setClock(0);
    canvas.style.touchAction = "none";
    canvas.addEventListener("pointerdown", this.onPointerDown);
    canvas.addEventListener("contextmenu", this.onMenu);
    addEventListener("pointerup", this.onPointerUp);
    addEventListener("pointercancel", this.onPointerCancel);
    addEventListener("keydown", this.onKeyDown);
    addEventListener("keyup", this.onKeyUp);
    addEventListener("blur", this.onBlur);
  }

  /** 소품과 아바타를 받아 첫 주를 깐다 */
  async open() {
    const kept = new Map<ModelKey, Parameters<Show["kit"]["store"]>[1]>();
    try {
      const [actor] = await Promise.all([
        fetchCast({
          bundle: BUNDLE,
          models: MODELS,
          locks: () => this.host.locks(),
          onProp: (key, scene) => void kept.set(key as ModelKey, scene),
          onProgress: (ratio) => this.host.onProgress(ratio),
          isStopped: () => this.stopped,
        }),
        loadType(),
      ]);
      if (!actor) return;
      if (this.stopped) {
        actor.dispose();
        return;
      }
      const hero = new Hero(actor);
      const show = new Show(this.stage, hero);
      for (const [key, scene] of kept) show.kit.store(key, scene);
      this.hero = hero;
      this.show = show;
      show.lay(this.round);
      this.last = performance.now();
      this.tick(this.last);
      this.host.onProgress(1);
    } catch (err) {
      console.error("skip-monday", err);
      if (!this.stopped) this.host.onFail();
    }
  }

  /** 한 번 더: 첫 월요일부터 */
  playAgain() {
    this.hud.clear();
    this.isGoalOn = true;
    this.startedAt = null;
    this.phase = "ready";
    this.lands = 0;
    this.isHelped = false;
    this.holder = null;
    this.hud.setWeek(null);
    this.hud.setWeekends(0);
    this.hud.frame.setClock(0);
    this.hud.frame.showTip(true);
    this.round = startRound(SKIP_MONDAY_GOAL.count);
    this.show?.lay(this.round);
  }

  /** 박스를 닫고 계속 논다: 다음 월요일이 기다린다 */
  keepPlaying() {
    this.hud.clear();
    this.isGoalOn = false;
    this.phase = "play";
    this.holder = null;
    cancel(this.round);
    goOn(this.round);
    this.hud.frame.setClock(null);
    this.countWeek();
  }

  /** 멈추고 만든 것을 모두 치운다 */
  stop() {
    this.stopped = true;
    cancelAnimationFrame(this.raf);
    this.canvas.removeEventListener("pointerdown", this.onPointerDown);
    this.canvas.removeEventListener("contextmenu", this.onMenu);
    removeEventListener("pointerup", this.onPointerUp);
    removeEventListener("pointercancel", this.onPointerCancel);
    removeEventListener("keydown", this.onKeyDown);
    removeEventListener("keyup", this.onKeyUp);
    removeEventListener("blur", this.onBlur);
    this.hud.dispose();
    this.sounds.dispose();
    this.show?.dispose();
    this.hero?.dispose();
    this.stage.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  private readonly onPointerDown = (e: PointerEvent) => {
    if (e.button === 0) this.hold(e.pointerId);
  };
  private readonly onPointerUp = (e: PointerEvent) => this.letGo(e.pointerId);
  private readonly onPointerCancel = (e: PointerEvent) => {
    if (this.holder === e.pointerId) this.drop();
  };
  private readonly onKeyDown = (e: KeyboardEvent) => {
    if (!JUMP_KEYS.includes(e.code) || !isOnTop(this.canvas)) return;
    // 나가기·소리 단추나 시작 화면에 초점이 있으면 그 단추의 키다
    if (isForButton(e)) return;
    e.preventDefault();
    if (!e.repeat) this.hold(e.code);
  };
  private readonly onKeyUp = (e: KeyboardEvent) => this.letGo(e.code);
  private readonly onBlur = () => this.drop();
  // 길게 눌러 뜨는 메뉴는 손을 뗀 것을 삼킨다
  private readonly onMenu = (e: Event) => e.preventDefault();

  private hold(by: number | string) {
    if (this.holder !== null || !this.show || this.phase === "ending") return;
    this.holder = by;
    if (this.phase === "ready") this.begin();
    press(this.round);
  }

  private letGo(by: number | string) {
    if (this.holder !== by) return;
    this.holder = null;
    const events = release(this.round);
    this.reactAll(events);
  }

  // 모으던 힘을 버린다 — 화면을 떠난 손이 뜀이 되지 않게
  private drop() {
    this.holder = null;
    cancel(this.round);
  }

  private readonly tick = (now: number) => {
    if (this.stopped) return;
    this.raf = requestAnimationFrame(this.tick);
    const elapsed = (now - this.last) / 1000,
      waited = Math.max(0, elapsed);
    this.last = now;
    const dt = Math.min(MAX_STEP, waited);
    this.update(dt);
    this.stage.render();
  };

  private begin() {
    this.startedAt = performance.now();
    this.phase = "play";
    this.host.onRound();
  }

  private update(dt: number) {
    const { show, round } = this;
    if (!show) return;
    if (this.phase === "play") {
      const events = stepRound(round, dt);
      this.reactAll(events);
      this.tickCharge(dt);
    }
    if (this.phase === "ending") this.end(dt);
    if (this.isGoalOn && this.startedAt !== null) {
      const seconds = (performance.now() - this.startedAt) / 1000;
      this.hud.frame.setClock(seconds);
    }
    const isFirstWeek = this.isGoalOn && currentWeek(round) === 0;
    const isEnding = this.phase === "ending";
    show.update(round, dt, {
      isAimShown: isFirstWeek || this.isHelped,
      endingTime: isEnding ? this.endingTime : null,
      isWaiting: this.phase === "ready",
    });
  }

  // 모을수록 높아지는 소리
  private tickCharge(dt: number) {
    if (this.round.charge === null) {
      this.tickLeft = TICK_EVERY;
      return;
    }
    this.tickLeft -= dt;
    if (this.tickLeft > 0) return;
    this.tickLeft = TICK_EVERY;
    const rate = 0.7 + loadOf(this.round) * 1.3;
    this.sounds.play("tick", rate);
  }

  private reactAll(events: readonly RoundEvent[]) {
    for (const event of events) this.react(event);
  }

  private react(event: RoundEvent) {
    const { show, sounds, round } = this;
    if (!show) return;
    if (event.type === "jump") {
      show.takeOff(round);
      const seconds = round.jump?.seconds ?? 0.7,
        rate = 1.6 - seconds * 0.8;
      const sound = event.isAuto ? "spring" : "jump";
      sounds.play(sound, rate);
    }
    if (event.type === "land") this.land(event.isMoved, event.combo);
    if (event.type === "leave") this.say("연차!");
    if (event.type === "holiday") this.say("빨간 날!");
    if (event.type === "skipMonday") {
      this.say("월요일 건너뜀!");
      show.cheerSkip();
      sounds.play("back", 1.3);
    }
    if (event.type === "weekend") {
      show.arrive(round);
      sounds.play("weekend");
      if (this.isGoalOn) this.hud.setWeekends(round.weekends);
      const line = weekendLine(round.weekends);
      this.say(line);
    }
    if (event.type === "fall") {
      show.drop();
      sounds.play("fall", 1.25);
      this.isHelped = true;
      const line = fallLine(event.weekday);
      this.say(line, true);
    }
    if (event.type === "back") {
      show.comeBack(round);
      sounds.play("back");
      this.countWeek();
    }
    if (event.type === "clear") this.finish();
  }

  private land(isMoved: boolean, combo: number) {
    const { show, sounds, round } = this;
    const rate = 0.92 + Math.random() * 0.16;
    sounds.play("land", rate);
    if (!isMoved) {
      this.hero?.kick(-3);
      return;
    }
    show?.touchDown(round, combo);
    this.isHelped = false;
    this.lands += 1;
    if (this.lands === LEARNED_LANDS) this.hud.frame.showTip(false);
    this.countWeek();
    if (combo === 0) return;
    const pitch = COMBO_RATES[combo - 1];
    sounds.play("perfect", pitch);
    const line = perfectLine(combo);
    this.say(line);
  }

  private say(text: string, isLine = false) {
    const at = this.show?.overhead();
    if (at) this.hud.say(text, at, isLine);
  }

  private countWeek() {
    if (this.isGoalOn) return;
    const week = currentWeek(this.round) + 1;
    this.hud.setWeek(week);
  }

  private finish() {
    const started = this.startedAt ?? performance.now();
    const elapsed = performance.now() - started;
    this.startedAt = null;
    const seconds = elapsed / 1000,
      tenths = elapsed / 100;
    this.hud.frame.setClock(seconds);
    this.hud.frame.showTip(false);
    this.phase = "ending";
    this.endingTime = 0;
    this.isEndingShown = false;
    this.isFinished = false;
    this.holder = null;
    const record = Math.round(tenths) / 10;
    this.host.onClear({ seconds: record });
  }

  private end(dt: number) {
    this.endingTime += dt;
    if (!this.isEndingShown && this.endingTime > ENDING_AFTER) {
      this.isEndingShown = true;
      this.sounds.play("win");
      const now = new Date(),
        note = endingNote(now, this.round);
      this.hud.frame.showEnding(note, "주말이다");
    }
    if (this.isFinished || this.endingTime < ENDING_AFTER + ENDING_SECONDS) return;
    this.isFinished = true;
    this.host.onFinished();
  }
}
