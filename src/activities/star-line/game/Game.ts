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
import { Cat, LEAP_HIT, LEAP_SECONDS } from "./cat";
import { Heavens } from "./heavens";
import type { HeroAct, HeroAim } from "./hero";
import { Hero } from "./hero";
import { Hud } from "./hud";
import type { HeroSnapshot, Snapshot } from "./probe";
import { openProbe } from "./probe";
import { Roof } from "./roof";
import type { Round, RoundEvent } from "./round";
import {
  GAUGE_FULL,
  GOAL,
  HIT,
  drag,
  glow,
  isStunned,
  lift,
  litStars,
  needsHelp,
  press,
  previewStar,
  resizeArena,
  startRound,
  targetStar,
  tick,
  tipStar,
} from "./round";
import { passerAt, starAt } from "./sky";
import { Stage } from "./stage";
import type { Fit, Point } from "./view";
import { fitSky, toScreen, toSky } from "./view";
import {
  DASH_WORD,
  DROP_WORD,
  EASE_WORD,
  FIRST_CUT_WORD,
  FIRST_WORD,
  NUDGE_WORD,
  PENALTY_WORD,
  STAGE_WORDS,
  SWAT_WORD,
  TIP_WORD,
  cutWord,
  cutsNote,
  farewell,
  namedWord,
  roundNote,
  slipWord,
} from "./words";

// 게임의 진행: 받기 → 첫 별을 누른다(시계 시작) → 손을 떼지 않고 별을 이어 별자리 여덟을 그린다 → 눕는다.
// 손가락이 닿은 자리를 돗자리의 내 아바타가 별 지팡이로 가리키고, 빛줄기는 그 지팡이 끝에서 나간다.
// 판정은 round, 하늘은 heavens, 무대는 roof·stage, 사람과 고양이는 hero·cat, 글자는 hud 가 한다.
// 여기서는 손가락을 받아 판정에 넘기고, 일어난 일을 순서대로 그들에게 알린다.
// 기록은 벽시계로 잰다 — 화면을 떠난 시간도 흐르고, 떠나면 긋던 손은 놓은 것으로 친다

/** 한 프레임은 길어도 이만큼(초) */
const MAX_STEP = 0.05;
/** 깬 뒤(초): 지팡이를 내리고 눕기 시작한다 · 다 누우면 이번 판의 한 줄이 뜬다 · 끝 화면이 뜬다 · 끝 화면이 떠 있는 시간 */
const LIE_AFTER = 0.55,
  VERDICT_AFTER = 1.7,
  ENDING_AFTER = 4.9,
  ENDING_SECONDS = 2.3;
/** 깬 뒤 이만큼은 지나야 끝 연출을 넘길 수 있다(초) — 긋던 손이 넘겨 버리지 않게. 처음 깬 판은 누운 모습을 좀 더 본 뒤에 */
const SKIP_AFTER = 0.8,
  SKIP_AFTER_FIRST = 2.4;
/** 끝 화면이 번져 나오는 자리(화면 높이의 %) */
const ENDING_FROM = 30;
/** 별자리가 뜨고 지팡이를 번쩍 드는 시간(초), 고양이가 신난 시간(초), 선이 끊겨 지팡이를 움켜쥐는 시간(초) */
const CHEER_SECONDS = 0.6,
  HAPPY_SECONDS = 0.9,
  CLUTCH_SECONDS = 0.55;
/** 달의 자리(화면의 비율, 왼쪽 위가 0)와 지름(짧은 변의 비율): 세로 화면 · 눕힌 화면 */
const MOON_TALL = { x: 0.88, y: 0.105, size: 0.13 },
  MOON_WIDE = { x: 0.3, y: 0.3, size: 0.17 },
  MOON_REST = { x: 0.8, y: 0.1, size: 0.14 },
  MOON_REST_WIDE = { x: 0.08, y: 0.3, size: 0.17 };
/** 먼 별로 치는 거리(짧은 변의 비율) — 여기까지 뻗으면 엉덩이를 다 든다 */
const FAR_REACH = 0.95;
/** 손 모양이 긋는 법을 보여 주는 한 바퀴(초)와 그 안의 때(0..1): 끌기 시작한다 · 다 그었다 · 거둔다 — 첫 별에 눌린 채 나타나 다음 별까지 선을 끌고, 닿으면 사라졌다가 첫 별에서 다시 한다(돌아가는 길은 안 보인다) */
const DEMO_SECONDS = 1.5,
  DEMO_PRESS = 0.06,
  DEMO_DONE = 0.7,
  DEMO_LIFT = 0.88;
/** 읽기 창이 지나가는 것의 앞날을 내다봐 주는 때(ms 뒤) — 대신 하는 손이 틈을 읽는 데 쓴다 */
const AHEAD_MS: readonly number[] = Array.from({ length: 60 }, (_, index) => (index + 1) * 100);
/** 선을 이었을 때·손을 놓쳤을 때의 떨림(ms) */
const BUZZ_LINK = 8,
  BUZZ_SLIP = 40;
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
  // 이번 판에 벌로 시계에 더한 시간
  private finedMs = 0;
  /** 지팡이 번쩍·고양이의 신남·고양이의 장난이 남은 시간(초) */
  private cheerLeft = 0;
  private happyLeft = 0;
  private clutchLeft = 0;
  /** 고양이가 이번 별자리에서 이미 뛰었나 */
  private hasLeapt = false;
  /** 시연하는 손 그림이 누르고 있는 자리(화면 px). 시연이 없으면 null */
  private ghost: Point | null = null;
  /** 이번에 걸린 시간과 그전까지의 내 최고(초) */
  private record: { seconds: number; before: number | undefined } = {
    seconds: 0,
    before: undefined,
  };
  /** 깬 뒤 지난 시간(초). 깨기 전에는 null */
  private wonFor: number | null = null;
  private isEndingShown = false;
  private isVerdictShown = false;
  /** 시연하는 손 그림이 선을 끌기 시작한 자리 */
  private ghostFrom: Point | null = null;
  private isFinished = false;
  private time = 0;
  private raf = 0;
  private last = 0;
  private stopped = false;
  private readonly spot = new THREE.Vector3();
  private readonly leapSpot = new THREE.Vector3();
  private readonly aimSpot = new THREE.Vector3();

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly host: GameHost,
  ) {
    this.stage = new Stage(canvas);
    this.stage.scene.add(this.roof.root, this.cat.root);
    this.stage.sky.add(this.heavens.root);
    const width = canvas.clientWidth || innerWidth,
      height = canvas.clientHeight || innerHeight;
    const rail = this.stage.railY();
    this.fit = fitSky(width, height, rail);
    const seed = newSeed();
    this.round = startRound(GOAL, seed, this.fit.arena);
    const parent = canvas.parentElement ?? document.body;
    this.hud = new Hud(parent, this.sounds.isMuted, {
      onLeave: () => host.onLeave(),
      onMute: (isMuted) => this.sounds.setMuted(isMuted),
    });
    this.hud.setDone(0, GOAL);
    this.hud.setGauge(0, GAUGE_FULL);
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
    this.clutchLeft = 0;
    this.hasLeapt = false;
    this.ghost = null;
    this.wonFor = null;
    this.isEndingShown = false;
    this.isVerdictShown = false;
    this.isFinished = false;
    this.heavens.clear();
    this.heavens.rise();
    this.hud.setDone(first, goal);
    this.hud.setGauge(0, GAUGE_FULL);
  }

  private resize() {
    const { canvas } = this,
      width = canvas.clientWidth || innerWidth,
      height = canvas.clientHeight || innerHeight;
    this.stage.resize();
    const rail = this.stage.railY();
    this.fit = fitSky(width, height, rail);
    this.heavens.resize(width, height);
    this.hud.layout(width, height);
    this.hangMoon();
    this.hero?.face(width > height);
    this.cat.face(width > height);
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
    const events = lift(this.round);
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
        lively = event.isBright ? 4 + event.gauge : 1;
      heavens.pop(event.star, at, lively);
      hero?.nod();
      if (event.node > 0) hero?.swing();
      const pitch = event.isBright ? 1.15 + event.gauge * 0.1 : 0.9;
      sounds.play("link", pitch);
      navigator.vibrate?.(BUZZ_LINK);
      hud.setGauge(event.gauge, GAUGE_FULL);
      if (event.node === 0) this.begin();
      if (event.isBright) sounds.play("bright");
    }
    if (event.type === "slip") {
      const stunned = round.stunUntil - now;
      this.stunTotal = Math.max(1, stunned);
      this.finger = null;
      heavens.wince();
      heavens.frown(event.star);
      hero?.startle();
      this.stage.bump(0.7);
      const word = slipWord(Math.random);
      hud.say(word);
      hud.setGauge(0, GAUGE_FULL);
      sounds.play("slip");
      navigator.vibrate?.(BUZZ_SLIP);
    }
    if (event.type === "cut") {
      const stunned = round.stunUntil - now;
      this.stunTotal = Math.max(1, stunned);
      this.finger = null;
      this.pointer = null;
      heavens.wince();
      const at = toScreen(fit, event.at),
        eased = event.isEased ? EASE_WORD : cutWord(event.by),
        word = event.isFree ? FIRST_CUT_WORD : eased;
      heavens.flash(at);
      hero?.reel();
      this.fine(event.penaltyMs);
      this.clutchLeft = CLUTCH_SECONDS;
      this.stage.bump(0.5);
      hud.say(word);
      hud.setGauge(round.gauge, GAUGE_FULL);
      sounds.play("slip", 1.25);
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
      hud.setGauge(GAUGE_FULL, GAUGE_FULL);
      sounds.play("comet", 1.2);
      this.happyLeft = HAPPY_SECONDS;
    }
    if (event.type === "swat") {
      const at = this.starSpot(event.star);
      heavens.pop(event.star, at, 6);
      hud.say(SWAT_WORD);
      sounds.play("drop", 1.4);
    }
    if (event.type === "drop") {
      hud.say(DROP_WORD);
      sounds.play("drop");
    }
    if (event.type === "refuse" && event.star !== null) heavens.frown(event.star);
    if (event.type === "refuse" && event.why !== "stun") {
      const word = event.why === "first" ? FIRST_WORD : TIP_WORD;
      hud.say(word);
      sounds.play("drop", 0.8);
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
      hero?.hop();
    }
    if (event.type === "next") {
      heavens.rise();
      this.hasLeapt = false;
      const word = this.isGoalOn ? STAGE_WORDS[round.done] : undefined;
      if (word) hud.say(word);
    }
    if (event.type === "clear") this.finish();
  }

  // 끊겼다: 기록에 그만큼 붙는다(시계가 그만큼 앞서 간다). 끝없이 놀 때는 시계가 없다
  private fine(penaltyMs: number) {
    if (penaltyMs <= 0 || this.startedAt === null) return;
    this.startedAt -= penaltyMs;
    this.finedMs += penaltyMs;
    this.hud.showPenalty(PENALTY_WORD);
  }

  // 첫 별을 눌렀다: 시계를 켠다. 끝없이 놀 때는 시계가 없다
  private begin() {
    this.hud.showTip(false);
    if (!this.isGoalOn || this.startedAt !== null || this.round.done > 0) return;
    this.startedAt = performance.now();
    this.finedMs = 0;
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
    // 벌로 붙은 시간은 실제로 흐르지 않았다 — 서버가 자기 시계와 댈 때 빼도록 따로 알린다
    const penalty = this.finedMs / 1000;
    this.host.onClear({ seconds, penalty });
    this.record = { seconds, before };
    this.wonFor = 0;
    this.sounds.play("win");
  }

  private end() {
    const wonFor = this.wonFor ?? 0;
    if (!this.isVerdictShown && wonFor > VERDICT_AFTER && wonFor < ENDING_AFTER) {
      this.isVerdictShown = true;
      const { seconds } = this.record,
        { slips, cuts } = this.round,
        line = farewell(seconds, slips),
        record = `${recordText(seconds)} · ${cutsNote(cuts)}`;
      this.hud.quiet();
      this.hud.showVerdict(line, record);
    }
    if (!this.isEndingShown && wonFor > ENDING_AFTER) {
      this.isEndingShown = true;
      const { seconds, before } = this.record;
      const { slips, cutsBy, sparks } = this.round,
        note = farewell(seconds, slips),
        title = recordText(seconds),
        // 그 판의 한 줄(무엇에 몇 번 끊겼나)을 내 최고와 견준 줄 옆에 싣는다
        lines = [recordLine(seconds, before), roundNote(cutsBy, sparks)],
        extra = lines.filter(Boolean).join(" · ");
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
    if (wonFor === null || isButton || this.isFinished) return;
    const skipAfter = this.record.before === undefined ? SKIP_AFTER_FIRST : SKIP_AFTER;
    if (wonFor < skipAfter) return;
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
    this.clutchLeft -= dt;
    this.leapCat(now);
    const wonFor = this.wonFor ?? 0,
      isLying = wonFor > LIE_AFTER,
      isHurt = isStunned(round, now);
    this.stage.update(dt, isLying);
    this.hangMoon();
    this.showHints(now, isHurt);
    // 사람: 긋는 손가락을(시연 중에는 손 그림을), 안 긋는 동안에는 이을 별을 지팡이로 짚는다
    const pointed = this.pointedAt(),
      isDrawing = round.isHeld || this.ghost !== null;
    const act: HeroAct = isLying
      ? "sleep"
      : this.cheerLeft > 0
        ? "cheer"
        : this.clutchLeft > 0
          ? "clutch"
          : isHurt
            ? "ouch"
            : isDrawing
              ? "draw"
              : "wait";
    const aim = pointed ? this.aimOf(pointed, hero) : null;
    hero.update({ dt, act, aim, eye: this.stage.camera.position });
    // 하늘: 빛줄기는 지팡이 끝에서 손가락 자리로 간다
    const lit = round.isHeld ? this.finger : this.ghost,
      wand = lit ? this.wandSpot(hero) : null;
    this.heavens.update({
      round,
      now,
      dt,
      fit,
      finger: lit,
      ghostFrom: round.isHeld ? null : this.ghostFrom,
      wand,
      shy: this.hasLeapt && round.swatAt !== null ? round.sky.path[round.swatNode] : null,
      isEnding: isLying,
    });
    this.roof.update(dt, isLying);
    // 고양이: 지나가는 것을 눈으로 따라간다
    const [passer] = round.sky.passers,
      passing = passer ? passerAt(passer, now) : null,
      watched = passing ? toScreen(fit, passing) : pointed,
      look = watched ? (watched.x / this.canvas.clientWidth) * 2 - 1 : 0;
    const mood: CatAct = isLying
      ? "sleep"
      : isHurt
        ? "flinch"
        : this.happyLeft > 0
          ? "happy"
          : "watch";
    this.cat.update({ dt, act: mood, look });
  }

  // 고양이가 별을 칠 때가 다가오면 난간에서 그 별로 뛰어오른다(앞발이 닿는 순간에 별이 밀려난다)
  private leapCat(now: number) {
    const { round } = this,
      { swatAt } = round;
    if (swatAt === null || this.hasLeapt || round.swatNode < round.reached) return;
    if (now < swatAt - LEAP_SECONDS * LEAP_HIT * 1000) return;
    this.hasLeapt = true;
    const star = round.sky.path[round.swatNode],
      at = this.starSpot(star),
      below = { x: at.x, y: at.y + this.fit.unit * 0.09 };
    this.stage.toSky(below.x, below.y, this.leapSpot);
    this.stage.sky.localToWorld(this.leapSpot);
    this.cat.leap(this.leapSpot);
    this.happyLeft = 0;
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
    stage.atDepthOf(at, hero.fist, this.aimSpot);
    return { right, up, far: Math.min(1, far), spot: this.aimSpot };
  }

  // 지팡이 끝의 별이 화면의 어디에 있나(px)
  private wandSpot(hero: Hero): Point {
    const { canvas, stage, spot } = this;
    stage.onSky(hero.tip, spot);
    return { x: spot.x + canvas.clientWidth / 2, y: canvas.clientHeight / 2 - spot.y };
  }

  // 읽기 창에 내는 사람의 값: 화면에서 차지하는 네모, 밑창과 돗자리 사이, 지팡이가 짚을 곳에서 벗어난 각(도)
  private heroCheck(hero: Hero): HeroSnapshot {
    const { canvas, stage, spot } = this,
      midX = canvas.clientWidth / 2,
      midY = canvas.clientHeight / 2;
    stage.onSky(hero.root.position, spot);
    const feet = { x: spot.x + midX, y: midY - spot.y };
    stage.onSky(hero.crown, spot);
    const head = { x: spot.x + midX, y: midY - spot.y };
    stage.onSky(hero.fist, spot);
    const fist = { x: spot.x + midX, y: midY - spot.y },
      tip = this.wandSpot(hero),
      tall = feet.y - head.y,
      left = Math.min(feet.x, head.x, tip.x, fist.x),
      right = Math.max(feet.x, head.x, tip.x, fist.x),
      above = head.y - tall * 0.3,
      top = Math.min(above, tip.y);
    const pointed = this.pointedAt() ?? tip,
      wandWay = wayOf(fist, tip),
      wantWay = wayOf(fist, pointed),
      off = wandWay - wantWay,
      sine = Math.sin(off),
      cosine = Math.cos(off),
      turn = Math.atan2(sine, cosine);
    return {
      ...hero.check(),
      box: { x0: left - tall * 0.35, y0: top, x1: right + tall * 0.35, y1: feet.y + tall * 0.12 },
      wandOff: THREE.MathUtils.radToDeg(turn),
    };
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
      tip = tipStar(round);
    this.ghost = null;
    this.ghostFrom = null;
    const tipAt = tip === null ? null : this.starSpot(tip);
    const left = (round.stunUntil - now) / this.stunTotal;
    const ringAt = isHurt ? tipAt : null;
    hud.showStun(ringAt, left);
    // 아직 한 번도 안 그어 본 손에게, 그리고 한참 못 나아간 손에게: 숨 쉬는 별을 누르고 다음 별까지 끄는 것만 되풀이한다
    const isNew = round.done === 0 && round.reached < 2 && !round.isHeld,
      isLost = needsHelp(round, now),
      from = tip ?? round.sky.path[0],
      to = tip === null ? previewStar(round) : targetStar(round);
    if (round.phase !== "draw" || isHurt || (!isNew && !isLost) || this.pointer !== null) {
      hud.showHand(null);
      return;
    }
    const a = this.starSpot(from),
      b = this.starSpot(to ?? from);
    const lap = (this.time % DEMO_SECONDS) / DEMO_SECONDS,
      along = (lap - DEMO_PRESS) / (DEMO_DONE - DEMO_PRESS),
      ahead = Math.max(0, along),
      t = Math.min(1, ahead),
      smooth = t * t * (3 - 2 * t),
      at = { x: a.x + (b.x - a.x) * smooth, y: a.y + (b.y - a.y) * smooth },
      isShown = lap < DEMO_LIFT;
    const handAt = isShown ? at : null;
    hud.showHand(handAt);
    // 눌린 손 그림이 첫 별에서 끄는 대로 흰 선이 따라 자란다(지팡이의 빛줄기는 시연에 끼지 않는다)
    if (!isShown) return;
    this.ghost = at;
    this.ghostFrom = a;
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
      next = targetStar(round),
      soon = previewStar(round),
      tip = tipStar(round),
      stunLeft = round.stunUntil - now;
    const spotAt = (passer: (typeof sky.passers)[number], when: number) => {
      const at = passerAt(passer, when);
      return at ? toScreen(fit, at) : null;
    };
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
        isNext: i === next,
        isSoon: i === soon,
        isTip: i === tip,
      })),
      passers: sky.passers.map((passer) => ({
        kind: passer.kind,
        r: passer.r * fit.unit,
        at: spotAt(passer, now),
        ahead: AHEAD_MS.map((later) => spotAt(passer, now + later)),
      })),
      glow: glow(round, now),
      gauge: round.gauge,
      slips: round.slips,
      cuts: round.cuts,
      sparks: round.sparks,
      rail: this.stage.railY(),
      wand: this.hero ? this.wandSpot(this.hero) : null,
      hero: this.hero ? this.heroCheck(this.hero) : null,
      isLeaping: this.hasLeapt,
      seconds: this.startedAt === null ? null : (performance.now() - this.startedAt) / 1000,
    };
  }
}

/* ─── 내부 ─────────────────────────── */

function newSeed(): number {
  const roll = Math.random() * 0xffffffff;
  return Math.floor(roll);
}

// 화면에서 from 이 to 를 보는 각(라디안)
function wayOf(from: Point, to: Point): number {
  const dx = to.x - from.x,
    dy = to.y - from.y;
  return Math.atan2(dy, dx);
}
