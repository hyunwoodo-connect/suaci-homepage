import type { GameHost } from "@/activities/game";
import { fetchCast } from "@/lib/game-kit/fetch";
import { recordSeconds } from "@/lib/game-kit/frame";
import { buzz } from "@/lib/game-kit/haptic";
import { isForButton, isOnTop } from "@/lib/game-kit/input";
import { Sounds } from "@/lib/game-kit/sound";
import { recordLine, recordText } from "@/lib/game-labels";
import { say, tallyLine } from "@/lib/game-words";

import { SKIP_MONDAY_GOAL } from "../goal";
import type { ModelKey } from "./assets";
import { BUNDLE, MODELS, SOUNDS } from "./assets";
import type { Demo } from "./demo";
import { demoAt } from "./demo";
import { Hero } from "./hero";
import { Hud } from "./hud";
import { FULL_HOLD, holdFor } from "./jump";
import { loadType } from "./print";
import type { Round, RoundEvent } from "./round";
import { cancel, currentWeek, goOn, press, release, startRound, stepRound } from "./round";
import { Show, loadOf } from "./show";
import { Stage } from "./stage";

// 화면에 나가는 말
const DAY_OFF_TEXT = say({ ko: "연차!", en: "Day off!", ja: "有給！" }),
  HOLIDAY_TEXT = say({ ko: "빨간 날!", en: "Holiday!", ja: "祝日！" });

// 게임의 진행: 받기 → 첫 손길(시계 시작) → 날짜 칸을 건너 주말 넷 → 의자에 눕고 끝 화면. 판정은 round, 그리기는 show·stage,
// 글자는 hud 가 한다. 여기서는 손짓을 넘기고, 일어난 일의 순서대로 그들을 부른다

/** 끝 화면이 뜨기까지와 떠 있는 시간(초) */
const ENDING_AFTER = 2.9,
  ENDING_SECONDS = 2.3;
/** 끝 화면의 라임이 번지기 시작하는 높이(화면 높이의 %) */
const ENDING_FROM = 42;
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
/** 판이 시작됐는데 한 칸도 못 옮긴 채 이만큼(초) 서 있으면 시연을 다시 보인다 */
const DEMO_AFTER = 1.6;
/** 같은 주에서 이만큼 떨어지면 그 주의 주말까지 닿을 자리를 점선으로 보여 준다 */
const HELPED_FALLS = 2;
/** 월요일이 이만큼 가라앉으면 째깍 소리로도 알린다. 소리의 사이(초)는 가라앉을수록 줄어든다 */
const SINK_ALARM = 0.5,
  SINK_TICKS = { slow: 0.5, fast: 0.14 };
/** 주말에 닿는 순간 판이 멎는 시간(초) — 닿았다는 무게 */
const HIT_STOP = 0.06;
/** 제자리 폴짝 중에 톡 치면 몸이 눌리는 세기 */
const HOP_TAP_KICK = -1.6;
/** 닿을 때의 떨림(ms): 칸 · 한가운데 · 주말 */
const BUZZ = { land: 8, perfect: 14, weekend: [12, 40, 22] };

/** 무엇을 하는 중: 첫 손길 기다리기 · 놀기 · 깬 뒤 */
type Phase = "ready" | "play" | "ending";

/** 월요일 건너뛰기 */
export class Game {
  private readonly stage: Stage;
  private readonly sounds = new Sounds(SOUNDS);
  private readonly hud: Hud;
  private hero: Hero | null = null;
  private show: Show | null = null;
  private round: Round = newRound();
  private phase: Phase = "ready";
  private isGoalOn = true;
  private startedAt: number | null = null;
  /** 깬 뒤로 지난 시간(초)과, 이번 판의 기록(초) */
  private endingTime = 0;
  private record = 0;
  /** 이번 판 전의 내 최고(초) */
  private before: number | undefined;
  private isEndingShown = false;
  private isFinished = false;
  /** 떨어진 뒤 다시 설 때까지 점선으로 돕는다 */
  private isHelped = false;
  /** 이번 주에 떨어진 수 */
  private weekFalls = 0;
  private lands = 0;
  private tickLeft = 0;
  private sinkTickLeft = 0;
  /** 시연이 돈 시간과, 판이 시작된 뒤 가만히 선 시간(초) */
  private demoTime = 0;
  private idle = 0;
  /** 판이 멎어 있을 남은 시간(초) */
  private freeze = 0;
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
    this.weekFalls = 0;
    this.demoTime = 0;
    this.idle = 0;
    this.freeze = 0;
    this.holder = null;
    this.hud.setWeek(null);
    this.hud.setWeekends(0);
    this.hud.frame.setClock(0);
    this.hud.frame.showTip(true);
    this.round = newRound();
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
    const { mode, jump, at } = this.round;
    // 제자리 폴짝 중의 톡은 뛰지 못해도 눌린 티는 난다 — 삼킨 입력처럼 보이지 않게
    if (mode === "air" && jump?.landsOn === at) this.hero?.kick(HOP_TAP_KICK);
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
    this.freeze -= dt;
    if (this.freeze <= 0) this.update(dt);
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
      this.tickSink(dt);
    }
    if (this.phase === "ending") this.end(dt);
    if (this.isGoalOn && this.startedAt !== null) {
      const seconds = (performance.now() - this.startedAt) / 1000;
      this.hud.frame.setClock(seconds);
    }
    const isFirstWeek = this.isGoalOn && currentWeek(round) === 0;
    const isEnding = this.phase === "ending";
    const demo = this.demoOf(dt);
    show.update(round, dt, {
      isAimShown: isFirstWeek || this.isHelped || this.weekFalls >= HELPED_FALLS,
      endingTime: isEnding ? this.endingTime : null,
      isWaiting: this.phase === "ready",
      demo,
    });
  }

  // 글 없는 가르침: 첫 손길 전에, 그리고 시작하고도 한 칸을 못 옮긴 채 서 있으면 아바타와 손 그림이 눌렀다 떼기를 해 보인다
  private demoOf(dt: number): Demo | null {
    const { round } = this;
    const isIdle = round.mode === "stand" && round.charge === null;
    this.idle = isIdle ? this.idle + dt : 0;
    const isStuck = this.phase === "play" && this.lands === 0 && this.idle > DEMO_AFTER;
    if (this.phase !== "ready" && !isStuck) {
      this.demoTime = 0;
      this.hud.showHand(null);
      return null;
    }
    this.demoTime += dt;
    const next = round.days[round.at + 1];
    const dx = next.x - round.pos.x,
      dz = next.z - round.pos.z,
      away = Math.hypot(dx, dz);
    const full = holdFor(away),
      demo = demoAt(this.demoTime, full);
    this.hud.showHand(demo, full);
    return demo;
  }

  // 모을수록 높아지는 소리. 다 모이면 멎는다 — 더 눌러도 더 멀리 가지 않는다
  private tickCharge(dt: number) {
    const { charge } = this.round;
    if (charge === null || charge >= FULL_HOLD) {
      this.tickLeft = charge === null ? 0 : TICK_EVERY;
      return;
    }
    this.tickLeft -= dt;
    if (this.tickLeft > 0) return;
    this.tickLeft = TICK_EVERY;
    const rate = 0.7 + loadOf(this.round) * 1.3;
    this.sounds.play("tick", rate);
  }

  // 곧 잠길 월요일은 째깍거린다 — 가라앉는 것만으로는 놓치기 쉽다
  private tickSink(dt: number) {
    const { mode, sunk } = this.round;
    if (mode !== "stand" || sunk < SINK_ALARM) {
      this.sinkTickLeft = 0;
      return;
    }
    this.sinkTickLeft -= dt;
    if (this.sinkTickLeft > 0) return;
    const urgency = (sunk - SINK_ALARM) / (1 - SINK_ALARM);
    this.sinkTickLeft = SINK_TICKS.slow + (SINK_TICKS.fast - SINK_TICKS.slow) * urgency;
    this.sounds.play("tick", 0.5);
  }

  private reactAll(events: readonly RoundEvent[]) {
    for (const event of events) this.react(event);
  }

  private react(event: RoundEvent) {
    const { show, sounds, round } = this;
    if (!show) return;
    if (event.type === "charge") show.pressDown(round);
    if (event.type === "jump") {
      show.takeOff(round);
      const seconds = round.jump?.seconds ?? 0.7,
        rate = 1.6 - seconds * 0.8;
      const sound = event.isAuto ? "spring" : "jump";
      sounds.play(sound, rate);
    }
    if (event.type === "land") this.land(event.isMoved, event.combo);
    if (event.type === "leave") this.say(DAY_OFF_TEXT);
    if (event.type === "holiday") this.say(HOLIDAY_TEXT);
    if (event.type === "skipMonday") {
      this.say("SKIP!");
      show.cheerSkip();
      sounds.play("back", 1.3);
    }
    if (event.type === "weekend") {
      show.arrive(round);
      sounds.play("weekend");
      buzz(BUZZ.weekend);
      this.freeze = HIT_STOP;
      this.weekFalls = 0;
      if (this.isGoalOn) this.hud.setWeekends(round.weekends);
      this.say(`${say(SKIP_MONDAY_GOAL.name)} ×${round.weekends}`);
    }
    if (event.type === "fall") {
      show.drop();
      sounds.play("fall", 1.25);
      this.isHelped = true;
      this.weekFalls += 1;
      this.say("MISS", true);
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
    const pattern = combo === 0 ? BUZZ.land : BUZZ.perfect;
    buzz(pattern);
    if (combo === 0) return;
    const pitch = COMBO_RATES[combo - 1];
    sounds.play("perfect", pitch);
    const word = combo > 1 ? `PERFECT ×${combo}` : "PERFECT!";
    this.say(word);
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
    const seconds = elapsed / 1000;
    this.hud.frame.setClock(seconds);
    this.hud.frame.showTip(false);
    this.phase = "ending";
    this.endingTime = 0;
    this.isEndingShown = false;
    this.isFinished = false;
    this.holder = null;
    this.record = recordSeconds(elapsed);
    // 알리기 전에 읽는다 — 알리고 나면 이번 기록이 곧 최고다
    this.before = this.host.best();
    this.host.onClear({ seconds: this.record });
  }

  private end(dt: number) {
    this.endingTime += dt;
    if (!this.isEndingShown && this.endingTime > ENDING_AFTER) {
      this.isEndingShown = true;
      this.sounds.play("win");
      const note = tallyLine({});
      const { record, before } = this,
        title = recordText(record),
        line = recordLine(record, before) ?? "";
      const isNewBest = before !== undefined && record < before;
      if (isNewBest) this.sounds.play("perfect", COMBO_RATES[2]);
      this.hud.frame.showEnding(note, title, ENDING_FROM, line);
    }
    if (this.isFinished || this.endingTime < ENDING_AFTER + ENDING_SECONDS) return;
    this.isFinished = true;
    this.host.onFinished();
  }
}

/* ─── 내부 ─────────────────────────── */

// 새 판: 판마다 다른 달력
function newRound(): Round {
  const roll = Math.random() * 0x7fffffff,
    seed = 1 + Math.floor(roll);
  return startRound(SKIP_MONDAY_GOAL.count, seed);
}
