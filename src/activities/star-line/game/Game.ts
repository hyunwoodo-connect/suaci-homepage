import * as THREE from "three";

import type { GameHost } from "@/activities/game";
import { fetchCast } from "@/lib/game-kit/fetch";
import { recordSeconds } from "@/lib/game-kit/frame";
import { isOnTop } from "@/lib/game-kit/input";
import { Sounds } from "@/lib/game-kit/sound";
import { recordLine, recordText } from "@/lib/game-labels";

import type { PropKey } from "./assets";
import { BUNDLE, MODELS, SOUNDS } from "./assets";
import type { CatAct } from "./cat";
import { Cat } from "./cat";
import { Heavens } from "./heavens";
import type { HeroAct, HeroAim } from "./hero";
import { Hero } from "./hero";
import { Hud } from "./hud";
import type { Snapshot } from "./probe";
import { openProbe } from "./probe";
import { Roof } from "./roof";
import type { Round, RoundEvent } from "./round";
import {
  BRIGHT_STREAK,
  GOAL,
  GUIDE_SLIPS,
  HIT,
  PEEK_STEP_MS,
  cometAt,
  drag,
  isGuided,
  isStunned,
  lift,
  litStars,
  markedStars,
  needsHelp,
  press,
  resizeArena,
  startRound,
  tick,
  tipStar,
} from "./round";
import type { Cloud } from "./sky";
import { cloudAt, isHidden, planeAt, starAt } from "./sky";
import { Stage } from "./stage";
import type { Fit, Point } from "./view";
import { fitSky, toScreen, toSky } from "./view";
import {
  BRIGHT_WORD,
  CLOUD_WORD,
  COMET_WORD,
  COST_WORD,
  DASH_WORD,
  DRIFT_WORD,
  DROP_WORD,
  FIRST_WORD,
  GUIDE_WORD,
  NUDGE_WORD,
  PLANE_WORD,
  RESUME_WORD,
  SHOWER_WORD,
  SWAT_WORD,
  TIP_WORD,
  farewell,
  namedWord,
  slipWord,
} from "./words";

// 게임의 진행: 받기 → 첫 별을 누른다(시계 시작) → 손을 떼지 않고 별을 이어 별자리 여덟을 그린다 → 눕는다.
// 손가락이 닿은 자리를 돗자리의 내 아바타가 별 지팡이로 가리키고, 빛줄기는 그 지팡이 끝에서 나간다.
// 판정은 round, 하늘은 heavens, 무대는 roof·stage, 사람과 고양이는 hero·cat, 글자는 hud 가 한다.
// 여기서는 손가락을 받아 판정에 넘기고, 일어난 일을 순서대로 그들에게 알린다.
// 기록은 벽시계로 잰다 — 화면을 떠난 시간도 흐르고, 떠나면 긋던 손은 놓은 것으로 친다

/** 한 프레임은 길어도 이만큼(초) */
const MAX_STEP = 0.05;
/** 깬 뒤(초): 지팡이를 내리고 눕기 시작한다 · 끝 화면이 뜬다 · 끝 화면이 떠 있는 시간 */
const LIE_AFTER = 0.55,
  ENDING_AFTER = 2.9,
  ENDING_SECONDS = 2.3;
/** 깬 뒤 이만큼은 지나야 끝 연출을 넘길 수 있다(초) — 긋던 손이 넘겨 버리지 않게 */
const SKIP_AFTER = 0.8;
/** 끝 화면이 번져 나오는 자리(화면 높이의 %) */
const ENDING_FROM = 30;
/** 별자리가 뜨고 지팡이를 번쩍 드는 시간(초), 별똥별을 잡고 고양이가 신난 시간(초), 고양이가 별을 치는 시간(초) */
const CHEER_SECONDS = 0.6,
  HAPPY_SECONDS = 0.9,
  SWAT_SECONDS = 0.9;
/** 달의 자리(화면의 비율, 왼쪽 위가 0)와 지름(짧은 변의 비율): 세로 화면 · 눕힌 화면 */
const MOON_TALL = { x: 0.78, y: 0.215, size: 0.17 },
  MOON_WIDE = { x: 0.35, y: 0.33, size: 0.17 },
  MOON_REST = { x: 0.73, y: 0.14, size: 0.14 },
  MOON_REST_WIDE = { x: 0.1, y: 0.45, size: 0.17 };
/** 먼 별로 치는 거리(짧은 변의 비율) — 여기까지 뻗으면 엉덩이를 다 든다 */
const FAR_REACH = 0.95;
/** 손 모양이 긋는 법을 보여 주는 한 바퀴(초)와 그 안의 때(0..1): 누른다 · 다 그었다 */
const DEMO_SECONDS = 1.9,
  DEMO_PRESS = 0.18,
  DEMO_DONE = 0.78;
/** 선을 이었을 때·손을 놓쳤을 때의 떨림(ms) */
const BUZZ_LINK = 8,
  BUZZ_SLIP = 40;
/** 굴곡이 바뀌는 별자리(몇 번째인가)에 하는 말 */
const STAGE_WORDS: Readonly<Record<number, string>> = {
  2: COST_WORD,
  3: PLANE_WORD,
  4: CLOUD_WORD,
  5: DRIFT_WORD,
  7: SHOWER_WORD,
};

/** 별 보러 갈래 */
export class Game {
  private readonly stage: Stage;
  private readonly roof = new Roof();
  private readonly heavens = new Heavens();
  private readonly cat = new Cat();
  private readonly sounds = new Sounds(SOUNDS);
  private readonly hud: Hud;
  private readonly sizer: ResizeObserver;
  private readonly closeProbe: () => void;
  private hero: Hero | null = null;
  /** 받은 소품 모델 */
  private readonly props: Partial<Record<PropKey, THREE.Group>> = {};
  private fit: Fit;
  private round: Round;
  /** 판정의 '지금'은 여기서부터 잰 벽시계(ms) */
  private epoch = performance.now();
  private isGoalOn = true;
  /** 첫 별을 누른 때(performance.now). 누르기 전에는 null */
  private startedAt: number | null = null;
  /** 긋는 손가락: 그 포인터와 화면의 자리(px). 두 번째 손가락은 받지 않는다 */
  private pointer: number | null = null;
  private finger: Point | null = null;
  /** 손을 놓쳤을 때 못 잡는 시간의 전체(ms) — 남은 시간 고리가 쓴다 */
  private stunTotal = 1;
  /** 지팡이 번쩍·고양이의 신남·고양이의 장난이 남은 시간(초) */
  private cheerLeft = 0;
  private happyLeft = 0;
  private swatLeft = 0;
  /** 시연하는 손 그림이 누르고 있는 자리(화면 px). 시연이 없으면 null */
  private ghost: Point | null = null;
  /** 비춰 주는 소리: 어느 묶음에서 몇 개까지 울렸나 */
  private peekHeard = { at: -1, count: 0 };
  /** 이번에 걸린 시간과 그전까지의 내 최고(초) */
  private record: { seconds: number; before: number | undefined } = {
    seconds: 0,
    before: undefined,
  };
  /** 깬 뒤 지난 시간(초). 깨기 전에는 null */
  private wonFor: number | null = null;
  private isEndingShown = false;
  private isFinished = false;
  private time = 0;
  private raf = 0;
  private last = 0;
  private stopped = false;
  private readonly spot = new THREE.Vector3();

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly host: GameHost,
  ) {
    this.stage = new Stage(canvas);
    this.stage.scene.add(this.roof.root, this.cat.root);
    this.stage.sky.add(this.heavens.root);
    this.fit = fitSky(canvas.clientWidth || innerWidth, canvas.clientHeight || innerHeight);
    const seed = newSeed();
    this.round = startRound(GOAL, seed, this.fit.arena);
    const parent = canvas.parentElement ?? document.body;
    this.hud = new Hud(parent, this.sounds.isMuted, {
      onLeave: () => host.onLeave(),
      onMute: (isMuted) => this.sounds.setMuted(isMuted),
    });
    this.hud.setDone(0, GOAL);
    this.hud.frame.setClock(0);
    canvas.style.touchAction = "none";
    canvas.addEventListener("pointerdown", this.onDown);
    canvas.addEventListener("pointermove", this.onMove);
    canvas.addEventListener("pointerup", this.onUp);
    canvas.addEventListener("pointercancel", this.onUp);
    // 끝 화면이 뜨면 손길이 캔버스가 아니라 그 위의 끝 화면에 떨어진다 — 넘기기는 창에서 듣는다
    addEventListener("pointerdown", this.onTap);
    addEventListener("blur", this.onAway);
    document.addEventListener("visibilitychange", this.onAway);
    this.sizer = new ResizeObserver(() => this.resize());
    this.sizer.observe(canvas);
    this.resize();
    this.closeProbe = openProbe(() => this.snapshot());
  }

  /** 아바타를 받아 돗자리에 앉힌다 */
  async open() {
    try {
      const actor = await fetchCast({
        bundle: BUNDLE,
        models: MODELS,
        locks: () => this.host.locks(),
        onProp: (key, scene) => {
          this.props[key as PropKey] = scene;
        },
        onProgress: (ratio) => this.host.onProgress(ratio),
        isStopped: () => this.stopped,
      });
      if (!actor) return;
      const { wand, moon, dome, whale } = this.props;
      if (!wand || !moon || !dome || !whale) throw new Error("소품을 다 받지 못했다");
      this.roof.hangMoon(moon, this.stage.sky);
      this.roof.placeDome(dome);
      this.heavens.useCloud(whale);
      this.hero = new Hero(actor, wand);
      this.stage.scene.add(this.hero.root, this.hero.wand);
      this.resize();
      this.last = performance.now();
      this.raf = requestAnimationFrame(this.tick);
      this.host.onProgress(1);
    } catch (err) {
      console.error("star-line", err);
      if (!this.stopped) this.host.onFail();
    }
  }

  /** 한 번 더: 첫 별자리부터 */
  playAgain() {
    this.reset(GOAL, 0);
    this.isGoalOn = true;
    this.hud.frame.setClock(0);
    this.hud.showTip(true);
  }

  /** 박스를 닫고 계속 논다: 목표 없이 뒤쪽 별자리가 끝없이 뜬다 */
  keepPlaying() {
    this.reset(null, GOAL);
    this.isGoalOn = false;
    this.hud.frame.setClock(null);
    this.hud.showTip(false);
  }

  /** 멈추고 만든 것을 모두 치운다 */
  stop() {
    this.stopped = true;
    cancelAnimationFrame(this.raf);
    this.sizer.disconnect();
    this.closeProbe();
    const { canvas } = this;
    canvas.removeEventListener("pointerdown", this.onDown);
    canvas.removeEventListener("pointermove", this.onMove);
    canvas.removeEventListener("pointerup", this.onUp);
    canvas.removeEventListener("pointercancel", this.onUp);
    removeEventListener("pointerdown", this.onTap);
    removeEventListener("blur", this.onAway);
    document.removeEventListener("visibilitychange", this.onAway);
    this.hud.dispose();
    this.sounds.dispose();
    this.hero?.dispose();
    for (const part of [this.roof, this.heavens, this.cat]) part.dispose();
    this.stage.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  private now(): number {
    return performance.now() - this.epoch;
  }

  private reset(goal: number | null, first: number) {
    this.hud.clear();
    this.epoch = performance.now();
    const seed = newSeed();
    this.round = startRound(goal, seed, this.fit.arena, 0, first);
    this.startedAt = null;
    this.pointer = null;
    this.finger = null;
    this.cheerLeft = 0;
    this.happyLeft = 0;
    this.swatLeft = 0;
    this.ghost = null;
    this.wonFor = null;
    this.isEndingShown = false;
    this.isFinished = false;
    this.heavens.clear();
    this.heavens.rise();
    this.hud.setDone(0, goal);
  }

  private resize() {
    const { canvas } = this,
      width = canvas.clientWidth || innerWidth,
      height = canvas.clientHeight || innerHeight;
    this.stage.resize();
    this.fit = fitSky(width, height);
    this.heavens.resize(width, height);
    this.hud.layout(width, height);
    this.hangMoon();
    this.hero?.face(width > height);
    resizeArena(this.round, this.fit.arena);
    if (this.hero) this.stage.render();
  }

  // 달의 자리: 끝 장면의 세로 화면에서는 다 그린 별자리들 위로 비켜 준다
  private hangMoon() {
    const { canvas } = this,
      width = canvas.clientWidth || innerWidth,
      height = canvas.clientHeight || innerHeight,
      isWide = width > height,
      isResting = (this.wonFor ?? 0) > LIE_AFTER,
      resting = isWide ? MOON_REST_WIDE : MOON_REST,
      playing = isWide ? MOON_WIDE : MOON_TALL,
      moon = isResting ? resting : playing,
      size = Math.min(width, height) * moon.size;
    const right = (moon.x - 0.5) * width,
      up = (0.5 - moon.y) * height;
    this.roof.moveMoon(right, up, size);
  }

  private readonly tick = (stamp: number) => {
    if (this.stopped) return;
    this.raf = requestAnimationFrame(this.tick);
    const elapsed = (stamp - this.last) / 1000;
    this.last = stamp;
    const dt = Math.min(MAX_STEP, elapsed);
    this.update(dt);
    this.stage.render();
  };

  /* ---- 손가락 ---- */

  private spotOf(event: PointerEvent): Point {
    const box = this.canvas.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  }

  private readonly onDown = (event: PointerEvent) => {
    // 긋는 손가락은 하나다 — 두 번째 손가락으로 다른 별을 짚어 건너뛸 수 없다
    if (this.pointer !== null || !isOnTop(this.canvas) || this.wonFor !== null) return;
    this.pointer = event.pointerId;
    this.canvas.setPointerCapture(event.pointerId);
    const at = this.spotOf(event),
      now = this.now();
    this.finger = at;
    const spot = toSky(this.fit, at.x, at.y);
    const events = press(this.round, spot, now);
    this.react(events);
  };

  private readonly onMove = (event: PointerEvent) => {
    if (event.pointerId !== this.pointer) return;
    const now = this.now();
    // 한 프레임 사이에 지나간 자리를 다 본다 — 빠른 손이 별을 건너뛰지 않게
    const steps = event.getCoalescedEvents?.() ?? [];
    for (const step of steps.length > 0 ? steps : [event]) {
      const at = this.spotOf(step);
      this.finger = at;
      const spot = toSky(this.fit, at.x, at.y);
      const events = drag(this.round, spot, now);
      this.react(events);
    }
  };

  private readonly onUp = (event: PointerEvent) => {
    if (event.pointerId !== this.pointer) return;
    this.letGo();
  };

  // 화면을 떠나면(탭을 숨기거나 다른 창으로) 긋던 손은 놓은 것이다
  private readonly onAway = () => {
    if (document.hidden || !document.hasFocus()) this.letGo();
  };

  private letGo() {
    if (this.pointer === null) return;
    this.pointer = null;
    this.finger = null;
    const now = this.now(),
      events = lift(this.round, now);
    this.react(events);
  }

  /* ---- 일어난 일 ---- */

  private react(events: RoundEvent[]) {
    for (const event of events) this.reactTo(event);
  }

  private reactTo(event: RoundEvent) {
    const { round, hud, sounds, heavens, fit, hero } = this,
      now = this.now();
    if (event.type === "link") {
      const at = this.starSpot(event.star),
        lively = Math.min(event.streak, 8);
      heavens.pop(event.star, at, lively);
      hero?.nod();
      const pitch = 1 + lively * 0.07;
      sounds.play("link", pitch);
      navigator.vibrate?.(BUZZ_LINK);
      if (event.node === 0) this.begin();
      if (event.streak === BRIGHT_STREAK) {
        hud.say(BRIGHT_WORD);
        sounds.play("bright");
      }
    }
    if (event.type === "slip") {
      const stunned = round.stunUntil - now;
      this.stunTotal = Math.max(1, stunned);
      this.finger = null;
      heavens.wince();
      if (event.star !== null) heavens.frown(event.star);
      hero?.startle();
      this.stage.bump(0.7);
      // 두 번째로 놓치면 이 별자리는 짚어 준다고 알린다
      const isHelped = isGuided(round) && round.missesHere === GUIDE_SLIPS,
        word = isHelped ? GUIDE_WORD : slipWord(event.why, Math.random);
      hud.say(word);
      sounds.play("slip");
      navigator.vibrate?.(BUZZ_SLIP);
    }
    if (event.type === "nudge") {
      heavens.frown(event.star);
      hud.say(NUDGE_WORD);
    }
    if (event.type === "dash" && hero) {
      const from = this.wandSpot(hero);
      heavens.flash(from);
      hud.say(DASH_WORD);
      sounds.play("comet", 1.2);
    }
    if (event.type === "swat") {
      const at = this.starSpot(event.star);
      heavens.pop(event.star, at, 3);
      hud.say(SWAT_WORD);
      sounds.play("drop", 1.4);
      this.swatLeft = SWAT_SECONDS;
    }
    if (event.type === "drop") {
      const word = event.isUndone ? DROP_WORD : RESUME_WORD;
      hud.say(word);
      sounds.play("drop");
    }
    if (event.type === "refuse" && event.why !== "stun") {
      const word = event.why === "first" ? FIRST_WORD : TIP_WORD;
      hud.say(word);
      sounds.play("drop", 0.8);
    }
    if (event.type === "comet") {
      const at = toScreen(fit, event.at);
      heavens.flash(at);
      hud.say(COMET_WORD);
      sounds.play("comet");
      this.happyLeft = HAPPY_SECONDS;
    }
    if (event.type === "named") {
      const slot = round.done - 1;
      heavens.name(round.sky, now, fit, slot);
      hud.setDone(round.done, round.goal);
      const word = namedWord(event.shape.name, event.isClean),
        pitch = event.isClean ? 1.12 : 1;
      hud.say(word);
      sounds.play("named", pitch);
      this.cheerLeft = CHEER_SECONDS;
      this.happyLeft = HAPPY_SECONDS;
      this.finger = null;
    }
    if (event.type === "next") {
      heavens.rise();
      const word = this.isGoalOn ? STAGE_WORDS[round.done] : undefined;
      if (word) hud.say(word);
    }
    if (event.type === "clear") this.finish();
  }

  // 첫 별을 눌렀다: 시계를 켠다. 끝없이 놀 때는 시계가 없다
  private begin() {
    this.hud.showTip(false);
    if (!this.isGoalOn || this.startedAt !== null || this.round.done > 0) return;
    this.startedAt = performance.now();
    this.host.onRound();
  }

  // 깬 순간: 기록을 알린다
  private finish() {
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
    this.sounds.play("win");
  }

  private end() {
    const wonFor = this.wonFor ?? 0;
    if (!this.isEndingShown && wonFor > ENDING_AFTER) {
      this.isEndingShown = true;
      const { seconds, before } = this.record;
      const note = farewell(seconds, this.round.slips),
        title = recordText(seconds),
        extra = recordLine(seconds, before) ?? "";
      this.hud.quiet();
      this.hud.frame.showEnding(note, title, ENDING_FROM, extra);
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

  /* ---- 한 프레임 ---- */

  private update(dt: number) {
    const hero = this.hero;
    if (!hero) return;
    this.time += dt;
    const { round, hud, fit } = this,
      now = this.now();
    const events = tick(round, now);
    this.react(events);
    if (this.wonFor !== null) {
      this.wonFor += dt;
      this.end();
    }
    if (this.isGoalOn && this.startedAt !== null) {
      const seconds = (performance.now() - this.startedAt) / 1000;
      hud.frame.setClock(seconds);
    }
    this.cheerLeft -= dt;
    this.happyLeft -= dt;
    this.swatLeft -= dt;
    const wonFor = this.wonFor ?? 0,
      isLying = wonFor > LIE_AFTER,
      isHurt = isStunned(round, now);
    this.stage.update(dt, isLying);
    this.hangMoon();
    this.showHints(now, isHurt);
    this.hearPeek(now);
    // 사람: 긋는 손가락을(시연 중에는 손 그림을), 안 긋는 동안에는 이을 별을 지팡이로 짚는다
    const pointed = this.pointedAt(),
      isDrawing = round.isHeld || this.ghost !== null;
    const act: HeroAct = isLying
      ? "sleep"
      : this.cheerLeft > 0
        ? "cheer"
        : isHurt
          ? "ouch"
          : isDrawing
            ? "draw"
            : "wait";
    const aim = pointed ? this.aimOf(pointed, hero) : null;
    hero.update({ dt, act, aim });
    // 하늘: 빛줄기는 지팡이 끝에서 손가락 자리로 간다
    const lit = round.isHeld ? this.finger : this.ghost,
      wand = lit ? this.wandSpot(hero) : null;
    this.heavens.update({
      round,
      now,
      dt,
      fit,
      finger: lit,
      isGhost: !round.isHeld,
      wand,
      isEnding: isLying,
    });
    this.roof.update(dt);
    // 고양이: 별똥별이 지나가는 동안 앞발을 휘젓는다
    const flying = cometAt(round, now),
      watched = flying ? toScreen(fit, flying) : pointed,
      look = watched ? (watched.x / this.canvas.clientWidth) * 2 - 1 : 0;
    const mood: CatAct = isLying
      ? "sleep"
      : isHurt
        ? "flinch"
        : this.happyLeft > 0
          ? "happy"
          : flying || this.swatLeft > 0
            ? "swat"
            : "watch";
    this.cat.update({ dt, act: mood, look });
  }

  // 어깨에서 화면의 그 자리까지: 지팡이를 든 팔이 그리로 뻗는다
  private aimOf(at: Point, hero: Hero): HeroAim {
    const { canvas, stage, spot } = this,
      width = canvas.clientWidth,
      height = canvas.clientHeight;
    stage.onSky(hero.shoulder, spot);
    const right = at.x - width / 2 - spot.x,
      up = height / 2 - at.y - spot.y,
      reach = Math.min(width, height) * FAR_REACH,
      far = Math.hypot(right, up) / reach;
    return { right, up, far: Math.min(1, far) };
  }

  // 지팡이 끝의 별이 화면의 어디에 있나(px)
  private wandSpot(hero: Hero): Point {
    const { canvas, stage, spot } = this;
    stage.onSky(hero.tip, spot);
    return { x: spot.x + canvas.clientWidth / 2, y: canvas.clientHeight / 2 - spot.y };
  }

  // 별이 하나씩 비칠 때마다 한 음씩 올라가는 소리를 낸다
  private hearPeek(now: number) {
    const { round, peekHeard } = this,
      since = now - round.peekAt;
    if (round.phase !== "draw" || round.sky.stage.peek === 0 || isGuided(round) || since < 0)
      return;
    if (peekHeard.at !== round.peekAt) this.peekHeard = { at: round.peekAt, count: 0 };
    const steps = since / PEEK_STEP_MS,
      started = Math.floor(steps) + 1,
      count = Math.min(round.peekCount, started),
      heard = this.peekHeard;
    if (count <= heard.count) return;
    heard.count = count;
    const pitch = 0.5 + count * 0.12;
    this.sounds.play("link", pitch);
  }

  // 지팡이가 짚을 화면의 자리: 긋는 손가락(시연 중에는 손 그림), 아니면 손끝이 걸린 별이나 첫 별
  private pointedAt(): Point | null {
    const { round } = this;
    if (round.phase !== "draw") return null;
    if (round.isHeld && this.finger) return this.finger;
    if (this.ghost) return this.ghost;
    const star = tipStar(round) ?? round.sky.path[0];
    return this.starSpot(star);
  }

  // 긋는 법을 보여 주는 손 모양과, 못 잡는 동안의 고리
  private showHints(now: number, isHurt: boolean) {
    const { round, hud } = this,
      tip = tipStar(round),
      [marked] = markedStars(round, now),
      target = tip === null ? round.sky.path[1] : marked;
    this.ghost = null;
    const tipAt = tip === null ? null : this.starSpot(tip);
    const left = (round.stunUntil - now) / this.stunTotal;
    const ringAt = isHurt ? tipAt : null;
    hud.showStun(ringAt, left);
    // 아직 한 번도 안 그어 본 손에게, 그리고 한참 못 나아간 손에게
    const isNew = round.done === 0 && round.reached < 2 && !round.isHeld,
      isLost = needsHelp(round, now);
    if (round.phase !== "draw" || isHurt || (!isNew && !isLost) || this.pointer !== null) {
      hud.showHand(null);
      return;
    }
    const from = tip ?? round.sky.path[0],
      to = target ?? from,
      a = this.starSpot(from),
      b = this.starSpot(to);
    const lap = (this.time % DEMO_SECONDS) / DEMO_SECONDS,
      along = (lap - DEMO_PRESS) / (DEMO_DONE - DEMO_PRESS),
      ahead = Math.max(0, along),
      t = Math.min(1, ahead),
      smooth = t * t * (3 - 2 * t),
      at = { x: a.x + (b.x - a.x) * smooth, y: a.y + (b.y - a.y) * smooth },
      isDown = lap > DEMO_PRESS;
    hud.showHand(at, isDown);
    // 누른 손 그림을 지팡이가 따라가며 빛줄기와 선이 같이 그려진다
    if (isDown) this.ghost = at;
  }

  // 별 하나가 지금 화면의 어디에 있나(px)
  private starSpot(star: number): Point {
    const now = this.now(),
      at = starAt(this.round.sky, star, now);
    return toScreen(this.fit, at);
  }

  // 읽기 창에 내주는 것
  private snapshot(): Snapshot {
    const { round, fit } = this,
      now = this.now(),
      { sky } = round,
      lit = litStars(round),
      marked = markedStars(round, now),
      tip = tipStar(round),
      flying = cometAt(round, now),
      stunLeft = round.stunUntil - now;
    const cloudSpot = (cloud: Cloud) => toScreen(fit, cloudAt(cloud, sky.arena, now));
    return {
      phase: this.wonFor === null ? round.phase : "cleared",
      done: round.done,
      goal: round.goal,
      reached: round.reached,
      steps: sky.path.length,
      isHeld: round.isHeld,
      stunMs: stunLeft > 0 ? stunLeft : 0,
      hit: HIT * fit.unit,
      stars: sky.stars.map((_, i) => ({
        ...this.starSpot(i),
        isLit: lit[i],
        isNext: marked.includes(i),
        isTip: i === tip,
        isHidden: isHidden(sky, i, now),
      })),
      planes: sky.planes.map((plane) => toScreen(fit, planeAt(plane, now))),
      clouds: sky.clouds.map((cloud) => ({
        ...cloudSpot(cloud),
        rx: cloud.rx * fit.unit,
        ry: cloud.ry * fit.unit,
      })),
      comet: flying ? toScreen(fit, flying) : null,
      peek: sky.stage.peek,
      isGuided: isGuided(round),
      wand: this.hero ? this.wandSpot(this.hero) : null,
      seconds: this.startedAt === null ? null : (performance.now() - this.startedAt) / 1000,
    };
  }
}

/* ─── 내부 ─────────────────────────── */

function newSeed(): number {
  const roll = Math.random() * 0xffffffff;
  return Math.floor(roll);
}
