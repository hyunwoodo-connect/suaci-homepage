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
import { pointOut, resetClock, startRound, stepRound } from "./round";
import { WIND_INTRO } from "./rules";
import { Sparkles } from "./sparkles";
import { Stage } from "./stage";
import { Strings } from "./strings";

// 꼬인 하루: 탁자에 쏟아진 줄의 구슬을 끌어 겹친 데를 없앤다. 일곱 줄을 풀고 이어폰을 감으면 깬다.
// 판정은 round, 손은 hands, 손맛은 feel, 그리기는 strings·coil·paw·hero·stage, 글자는 hud 가 한다. 여기서는 한 판의 흐름을 잡는다

/** 한 프레임은 길어도 이만큼(초) — 다른 탭에 다녀와도 한꺼번에 흐르지 않게 */
const MAX_STEP = 0.05;
/** 한 프레임이 이보다 길면(초) 화면을 떠나 있던 것이다 — 그 시간은 기록에 넣지 않는다 */
const AWAY_STEP = 0.25;
/** 끝 연출: 다 감은 이어폰을 주머니에 넣고(TUCK), 꼬인 것이 튀어나오고(POP), 끝 화면이 뜨고(SHOW), 박스로 넘어간다 */
const TUCK_AT = 1,
  POP_AT = 1.75,
  SHOW_AT = 3.3,
  SHOWN_SECONDS = 2.4;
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
  /** 첫 손길부터 흐른 시간(초). 시계가 꺼져 있으면 null */
  private clock: number | null = null;
  private isDemoOn = false;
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
    this.hands = new Hands(canvas, stage, coil, {
      round: () => this.round,
      touch: () => this.touch(),
    });
    this.sizer = new ResizeObserver(() => {
      stage.resize();
      hud.stepAside(stage.isLow);
      // 손짓은 화면의 자리로 그리니 다시 잰다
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
    this.clock = null;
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
    // 기록은 진짜 시간으로 잰다(느린 기기라고 시계가 느리게 가지 않는다). 다른 탭에 가 있던 동안은 치지 않는다
    if (this.clock !== null) this.clock += Math.min(AWAY_STEP, elapsed);
    this.update(dt);
    this.stage.render();
  };

  private update(dt: number) {
    const { round } = this;
    this.phaseTime += dt;
    // 시작 화면이 덮고 있는 동안은 줄을 쏟지 않는다 — 걷힌 뒤에 쏟아지는 것을 보여 준다
    const isWaiting = this.phase === "ready" && !isOnTop(this.canvas);
    if (!isWaiting) {
      this.hands.steer(dt);
      stepRound(round, dt);
    }
    for (const event of round.events) {
      if (event.type === "clear") this.finish();
      else this.feel.react(event, round, this.hands.spot, this.isGoalOn);
    }
    round.events.length = 0;
    if (this.phase === "ready") this.teach();
    if (this.phase === "ending") this.end();
    if (this.isGoalOn && this.clock !== null) this.hud.frame.setClock(this.clock);
    this.paint(dt);
  }

  // 손길이 왔다. 판을 만져도 되면 true
  private touch(): boolean {
    if (this.phase === "ending") {
      this.skip();
      return false;
    }
    if (this.phase === "play") return true;
    // 줄이 아직 쏟아지는 중이면 기다린다(시계는 줄을 만질 수 있을 때부터)
    if (this.round.phase !== "play") return false;
    // 첫 손길: 시계를 켠다
    this.clock = 0;
    this.host.onRound();
    resetClock(this.round);
    this.go("play");
    this.hud.hideDemo();
    this.isDemoOn = false;
    return true;
  }

  // 시작 전: 줄이 다 쏟아지면 어느 구슬을 어디로 끄는지 손으로 보여 준다
  private teach() {
    const { round } = this;
    if (this.isDemoOn || round.phase !== "play") return;
    this.isDemoOn = true;
    pointOut(round);
    const { hint } = round;
    if (!hint) return;
    const bead = round.beads[hint.bead],
      from = this.stage.project(bead.x, 0.05, bead.y),
      to = this.stage.project(hint.x, 0.05, hint.y);
    this.hud.pointDrag(from, to);
  }

  // 깼다: 시계를 멈추고 알린다. 끝 화면에 쓸 글은 이때 정해 둔다(onClear 가 이번 기록을 적기 전에 내 최고를 읽는다)
  private finish() {
    if (this.phase !== "play" || !this.isGoalOn) return;
    const elapsed = (this.clock ?? 0) * 1000,
      seconds = recordSeconds(elapsed),
      before = this.host.best();
    this.clock = null;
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
      this.stage.lean(0);
    }
    if (this.endStep === 2 && t > SHOW_AT) {
      this.endStep = 3;
      this.sparkles.clear();
      this.hud.frame.showEnding(this.endNote, this.endTitle, 46, this.endExtra);
    }
    if (this.endStep === 3 && t > SHOW_AT + SHOWN_SECONDS) {
      this.endStep = 4;
      this.host.onFinished();
    }
  }

  // 깬 적 있는 사람은 끝 연출을 눌러 넘긴다: 한 번 누르면 끝 화면, 또 누르면 박스로
  private skip() {
    if (!this.canSkip || this.endStep >= 4) return;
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
    return this.endStep === 1 ? "tuck" : "slump";
  }

  // 판정의 결과를 화면으로
  private paint(dt: number) {
    const { round, hero } = this;
    this.feel.update(dt);
    this.strings.update(round, dt);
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
