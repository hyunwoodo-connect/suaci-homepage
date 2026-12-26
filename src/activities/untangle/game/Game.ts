import type { GameHost } from "@/activities/game";
import { fetchCast } from "@/lib/game-kit/fetch";
import { recordSeconds } from "@/lib/game-kit/frame";
import { isOnTop } from "@/lib/game-kit/input";
import { Sounds } from "@/lib/game-kit/sound";
import { recordLine, recordText } from "@/lib/game-labels";

import { UNTANGLE_GOAL } from "../goal";
import { BUNDLE, MODELS, SOUNDS } from "./assets";
import { Coil } from "./coil";
import { Desk } from "./desk";
import { punchline } from "./farewell";
import { Feel, buzz } from "./feel";
import { Hands } from "./hands";
import { Hero } from "./hero";
import type { HeroMood } from "./hero";
import { Hud } from "./hud";
import { KNOTS } from "./knots";
import { Paw } from "./paw";
import type { Round } from "./round";
import { pointOut, preview, resetClock, startRound, stepRound } from "./round";
import { WIND_INTRO } from "./rules";
import { Sparkles } from "./sparkles";
import { Stage } from "./stage";
import { Strings } from "./strings";

// 꼬인 하루: 탁자에 쏟아진 줄의 구슬을 끌어 겹친 데를 없앤다. 일곱 줄을 풀고 이어폰을 감으면 깬다.
// 판정은 round, 손은 hands, 손맛은 feel, 그리기는 strings·coil·paw·hero·stage, 글자는 hud 가 한다. 여기서는 한 판의 흐름을 잡는다

/** 한 프레임은 길어도 이만큼(초) — 다른 탭에 다녀와도 한꺼번에 흐르지 않게 */
const MAX_STEP = 0.05;
/** 끝 연출: 다 감은 이어폰을 주머니에 넣고(TUCK), 꼬인 것이 튀어나오며 한 줄이 뜨고(POP), 끝 화면이 뜨고(SHOW), 박스로 넘어간다 */
const TUCK_AT = 0.7,
  POP_AT = 1.3,
  SHOW_AT = 3.5,
  SHOWN_SECONDS = 2.2;
/** 꼬인 것이 나오고 이만큼 지나면(초) 처음 깬 사람도 눌러서 넘길 수 있다 — 한 줄을 읽을 틈은 준다 */
const SKIP_AFTER = 0.6;
/** 깬 순간부터 이만큼(초)은 아무도 넘기지 못한다 */
const SKIP_FROM = 0.8;
/** 낮은 화면에서 끝의 한 줄이 뜰 때 카메라가 물러나는 정도(lean 의 값, 음수가 뒤) */
const LOW_BACK = -4;
/** 빙빙 돌리는 손짓이 그리는 원의 반지름(px) · 이만큼 감으면 손짓을 거둔다(바퀴) */
const SPIN_RADIUS = 74,
  SPIN_LEARNED = 1.5;
/** 다 감았을 때 터지는 색 */
const PARTY: readonly string[] = ["#ff5f6d", "#ffd23f", "#59c3ff", "#d2f074", "#ff8fd0"];

/** 무엇을 하는 중: 첫 손길 기다리기 · 놀기 · 깨고 나서 */
type Phase = "ready" | "play" | "ending";

/** 꼬인 하루 */
export class Game {
  private readonly stage: Stage;
  private readonly desk = new Desk();
  private readonly strings = new Strings();
  private readonly sparkles = new Sparkles();
  private readonly paw = new Paw();
  private readonly coil = new Coil();
  private readonly sounds = new Sounds(SOUNDS);
  private readonly hud: Hud;
  private readonly hands: Hands;
  private readonly feel: Feel;
  private hero: Hero | null = null;
  private round: Round = startRound(1);
  private phase: Phase = "ready";
  private phaseTime = 0;
  private isGoalOn = true;
  /** 처음 구슬을 집은 때(performance.now). 시계가 꺼져 있으면 null. 기록은 벽시계로 잰다 — 화면을 떠난 시간도 흐른다 */
  private startedAt: number | null = null;
  private isDemoOn = false;
  /** 시연이 옮겨 보이는 구슬이 원래 있던 자리 */
  private readonly demoFrom = { x: 0, y: 0 };
  /** 끝 연출의 어디까지 왔나 */
  private endStep = 0;
  private endNote = "";
  private endTitle = "";
  private endExtra = "";
  private canSkip = false;
  private raf = 0;
  private last = 0;
  private stopped = false;
  private readonly sizer: ResizeObserver;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly host: GameHost,
  ) {
    this.stage = new Stage(canvas);
    const { stage, strings, sparkles, paw, coil, sounds } = this;
    stage.scene.add(this.desk.root, strings.root, coil.root, paw.root, sparkles.points);
    const parent = canvas.parentElement ?? document.body;
    this.hud = new Hud(parent, UNTANGLE_GOAL.count, sounds.isMuted, {
      onLeave: () => host.onLeave(),
      onMute: (isMuted) => sounds.setMuted(isMuted),
    });
    const { hud } = this;
    hud.frame.setClock(0);
    hud.stepAside(stage.isLow);
    this.feel = new Feel({ sounds, strings, stage, hud, paw, coil, sparkles });
    // 끄는 동안 화면이 같이 밀리지 않게
    canvas.style.touchAction = "none";
    this.hands = new Hands(canvas, stage, {
      round: () => this.round,
      touch: () => this.touch(),
      grabbed: () => this.begin(),
    });
    this.sizer = new ResizeObserver(() => {
      stage.resize();
      hud.stepAside(stage.isLow);
      // 손짓은 화면의 자리로 그리니 다시 잰다(옮겨 보이던 구슬은 먼저 제자리에)
      if (this.phase === "ready") this.showMove(0);
      this.isDemoOn = false;
      hud.hideDemo();
      if (this.hero) stage.render();
    });
    this.sizer.observe(canvas);
  }

  /** 아바타를 받아 탁자 뒤에 세운다 */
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
      this.fresh(false);
      this.last = performance.now();
      this.raf = requestAnimationFrame(this.tick);
      this.host.onProgress(1);
    } catch (err) {
      console.error("untangle", err);
      if (!this.stopped) this.host.onFail();
    }
  }

  /** 한 번 더: 첫 줄부터 */
  playAgain() {
    this.isGoalOn = true;
    this.fresh(false);
    this.hud.frame.setClock(0);
    this.hud.frame.showTip(!this.feel.isLearned);
  }

  /** 박스를 닫고 계속 논다: 목표도 시계도 없이 줄이 끝없이 나온다 */
  keepPlaying() {
    this.isGoalOn = false;
    this.fresh(true);
    this.hud.frame.setClock(null);
    this.hud.frame.showTip(false);
    this.hud.setTally(0);
    this.go("play");
  }

  /** 멈추고 만든 것을 모두 치운다 */
  stop() {
    this.stopped = true;
    cancelAnimationFrame(this.raf);
    this.sizer.disconnect();
    this.hands.dispose();
    this.hud.dispose();
    this.sounds.dispose();
    this.hero?.dispose();
    this.desk.dispose();
    this.strings.dispose();
    this.sparkles.dispose();
    this.paw.dispose();
    this.coil.dispose();
    this.stage.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  // 새 판을 깐다(앞 판의 것은 모두 치운다)
  private fresh(isEndless: boolean) {
    const roll = Math.random() * 2 ** 31,
      seed = Math.floor(roll);
    this.round = startRound(seed, isEndless);
    this.round.events.length = 0;
    this.startedAt = null;
    this.endStep = 0;
    this.isDemoOn = false;
    this.hands.reset();
    this.feel.reset();
    this.hud.clear();
    this.hud.setDone(0);
    this.sparkles.clear();
    this.paw.leave();
    this.coil.reset();
    this.stage.lean(0);
    this.strings.deal(this.round, false);
    this.go("ready");
  }

  private go(phase: Phase) {
    this.phase = phase;
    this.phaseTime = 0;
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

  private update(dt: number) {
    const { round } = this;
    this.phaseTime += dt;
    // 시작 화면이 덮고 있는 동안은 줄을 쏟지 않는다 — 걷힌 뒤에 쏟아지는 것을 보여 준다
    const isWaiting = this.phase === "ready" && !isOnTop(this.canvas);
    // 손짓을 보여 주는 동안은 판을 멈춰 둔다(시연으로 옮겨 보인 구슬이 풀린 것으로 쳐지면 안 된다)
    const isShowing = this.phase === "ready" && round.phase === "play";
    if (!isWaiting) this.hands.steer(dt);
    if (!isWaiting && !isShowing) stepRound(round, dt);
    for (const event of round.events) {
      if (event.type === "clear") this.finish();
      else this.feel.react(event, round, this.hands.spot, this.isGoalOn);
    }
    round.events.length = 0;
    if (this.phase === "ready") this.teach();
    if (this.phase === "ending") this.end();
    if (this.isGoalOn && this.startedAt !== null) {
      const seconds = (performance.now() - this.startedAt) / 1000;
      this.hud.frame.setClock(seconds);
    }
    this.paint(dt, isWaiting);
  }

  // 손길이 왔다. 판을 만져도 되면 true
  private touch(): boolean {
    if (this.phase === "ending") {
      this.skip();
      return false;
    }
    // 시연으로 옮겨 보이던 구슬은 손이 닿기 전에 제자리에 둔다
    if (this.phase === "ready") this.showMove(0);
    return true;
  }

  // 구슬을 집었다. 처음 집은 것이면 시계를 켠다(빈 곳을 누른 것으로는 켜지 않는다)
  private begin() {
    if (this.phase !== "ready") return;
    this.startedAt = performance.now();
    this.host.onRound();
    resetClock(this.round);
    this.go("play");
    this.hud.hideDemo();
    this.isDemoOn = false;
  }

  // 시작 전: 줄이 다 쏟아지면 어느 구슬을 어디로 끄는지 손으로 보여 준다 — 구슬도 손을 따라가 줄이 풀리는 것까지 보인다
  private teach() {
    const { round } = this;
    if (round.phase !== "play") return;
    if (this.isDemoOn) {
      this.showMove(this.hud.dragged);
      return;
    }
    this.isDemoOn = true;
    pointOut(round);
    const { hint } = round;
    if (!hint) return;
    const bead = round.beads[hint.bead];
    this.demoFrom.x = bead.x;
    this.demoFrom.y = bead.y;
    const from = this.stage.project(bead.x, 0.05, bead.y),
      to = this.stage.project(hint.x, 0.05, hint.y);
    this.hud.pointDrag(from, to);
  }

  // 시연: 손짓이 끌고 간 만큼(0..1) 구슬을 옮겨 보인다
  private showMove(along: number) {
    const { round, demoFrom } = this,
      { hint } = round;
    if (!hint || !this.isDemoOn || round.held >= 0) return;
    const x = demoFrom.x + (hint.x - demoFrom.x) * along,
      y = demoFrom.y + (hint.y - demoFrom.y) * along;
    preview(round, hint.bead, x, y);
  }

  // 깼다: 시계를 멈추고 알린다. 끝 화면에 쓸 글은 이때 정해 둔다(onClear 가 이번 기록을 적기 전에 내 최고를 읽는다)
  private finish() {
    if (this.phase !== "play" || !this.isGoalOn) return;
    const started = this.startedAt ?? performance.now(),
      elapsed = performance.now() - started,
      seconds = recordSeconds(elapsed),
      before = this.host.best();
    this.startedAt = null;
    this.go("ending");
    this.endStep = 0;
    this.canSkip = before !== undefined;
    const { moves, swats, helped } = this.round,
      par = KNOTS.reduce((sum, knot) => sum + knot.moves, 0);
    this.endNote = punchline({ moves, par, swats, helped });
    this.endTitle = recordText(seconds);
    this.endExtra = recordLine(seconds, before) ?? "";
    this.hud.frame.setClock(seconds);
    this.hud.hideDemo();
    this.hud.setDone(UNTANGLE_GOAL.count);
    this.sounds.play("win");
    this.sounds.play("ting", 2);
    buzz(80);
    this.stage.bump(0, 0.04);
    this.stage.lean(0.5);
    const { hub } = this.coil;
    PARTY.forEach((color, i) => {
      const around = (i / PARTY.length) * Math.PI * 2;
      this.sparkles.burst({
        x: hub.x + Math.cos(around) * 0.12,
        y: 0.1,
        z: hub.z + Math.sin(around) * 0.12,
        count: 26,
        color,
        speed: 2.4,
        life: 1.5,
      });
    });
    this.host.onClear({ seconds });
  }

  // 끝 연출: 곱게 감은 이어폰을 주머니에 넣는다 → 꼬인 채로 튀어나온다 → 끝 화면
  private end() {
    const t = this.phaseTime;
    if (this.endStep === 0 && t > TUCK_AT) {
      this.endStep = 1;
      this.coil.tuck();
    }
    if (this.endStep === 1 && t > POP_AT) {
      this.endStep = 2;
      this.coil.pop();
      this.sounds.play("snag", 0.8);
      // 낮은 화면은 판을 크게 담느라 얼굴이 잘려 있다 — 이때만 물러나서 어이없어하는 얼굴을 보여 준다
      const back = this.stage.isLow ? LOW_BACK : 0;
      this.stage.lean(back);
      this.hud.say(this.endNote);
    }
    if (this.endStep === 2 && t > SHOW_AT) {
      this.endStep = 3;
      this.sparkles.clear();
      this.hud.hush();
      this.hud.frame.showEnding(this.endNote, this.endTitle, 46, this.endExtra);
    }
    if (this.endStep === 3 && t > SHOW_AT + SHOWN_SECONDS) {
      this.endStep = 4;
      this.host.onFinished();
    }
  }

  // 끝 연출을 눌러 넘긴다: 한 번 누르면 끝 화면, 또 누르면 박스로.
  // 깬 적 있는 사람은 거의 바로, 처음 깬 사람은 꼬인 것이 나와 한 줄을 읽을 틈이 지난 뒤부터
  private skip() {
    // 감던 손이 깬 직후에 다시 닿은 것은 넘기는 손짓이 아니다
    if (this.phaseTime < SKIP_FROM) return;
    const isRead = this.endStep >= 2 && this.phaseTime > POP_AT + SKIP_AFTER;
    if ((!this.canSkip && !isRead) || this.endStep >= 4) return;
    if (this.endStep < 2) {
      this.coil.tuck();
      this.coil.pop();
      this.endStep = 2;
    }
    const jump = this.endStep === 3 ? SHOW_AT + SHOWN_SECONDS : SHOW_AT;
    this.phaseTime = Math.max(this.phaseTime, jump);
  }

  private moodOf(): HeroMood {
    if (this.phase !== "ending") return this.feel.mood(this.round);
    if (this.endStep === 0) return "cheer";
    return this.endStep === 1 ? "tuck" : "aghast";
  }

  // 판정의 결과를 화면으로
  private paint(dt: number, isWaiting: boolean) {
    const { round, hero } = this;
    this.feel.update(dt);
    // 덮여 있는 동안은 구슬도 떨어지지 않는다
    const spillDt = isWaiting ? 0 : dt;
    this.strings.update(round, spillDt);
    const isWinding = round.phase === "wind" || round.phase === "done",
      intro = isWinding && this.isGoalOn ? this.windTime() : -1;
    this.coil.update(dt, round.wound, intro);
    this.showSpin();
    this.paw.update(dt);
    this.sparkles.update(dt);
    this.stage.update(dt);
    if (!hero) return;
    const held = round.held >= 0 ? round.beads[round.held] : null,
      aim = held ?? round.hint ?? null;
    hero.update({
      dt,
      mood: this.moodOf(),
      lookX: aim ? aim.x : 0,
      lookY: aim ? aim.y : 0,
      crank: round.wound * Math.PI * 2,
    });
  }

  // 감는 판에서 흐른 시간(끝난 뒤에도 고리는 그대로 보인다)
  private windTime(): number {
    return this.round.phase === "wind" ? this.round.phaseTime : WIND_INTRO;
  }

  // 이어폰이 펼쳐지면 빙빙 돌리는 손짓을 보여 주고, 두어 바퀴 감으면 거둔다
  private showSpin() {
    const { round } = this;
    const isDue =
      round.phase === "wind" && round.phaseTime > WIND_INTRO && round.wound < SPIN_LEARNED;
    if (isDue === this.isDemoOn || this.phase !== "play") return;
    this.isDemoOn = isDue;
    if (!isDue) {
      this.hud.hideDemo();
      return;
    }
    const { hub } = this.coil,
      center = this.stage.project(hub.x, hub.y, hub.z);
    this.hud.pointSpin(center, SPIN_RADIUS);
  }
}
