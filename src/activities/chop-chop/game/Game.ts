import * as THREE from "three";

import type { GameHost } from "@/activities/game";
import { ease } from "@/lib/avatar/motion";
import { recordLine, recordText } from "@/lib/game-labels";
import { fetchCast } from "@/lib/game-kit/fetch";
import { recordSeconds } from "@/lib/game-kit/frame";
import { Sounds } from "@/lib/game-kit/sound";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import { BUNDLE, MODELS, SOUNDS } from "./assets";
import { Bits } from "./bits";
import { Camp, PIT_Z } from "./camp";
import { buzz } from "./feel";
import { Fire } from "./fire";
import { Drip } from "./drip";
import { BARK_BITS, CHIPS, DROPS, DUST, FINALE, GLITTER, IGNITE, SPARKS } from "./fx";
import type { HeroAct } from "./hero";
import { Hero } from "./hero";
import { cueFor } from "./hint";
import type { Spot } from "./hud";
import { Hud } from "./hud";
import { Taps } from "./input";
import { Logs } from "./logs";
import { endingNote } from "./note";
import type { Round, RoundEvent } from "./round";
import { freeRound, startRound, stepRound, tapRound } from "./round";
import type { Side } from "./rules";
import { FULL_TEMPO } from "./rules";
import { Sky } from "./sky";
import { Squirrel } from "./squirrel";
import { Stage } from "./stage";
import { Wood } from "./wood";

// 게임의 진행: 받기 → 첫 도끼질(시계 시작) → 통나무마다 옹이 없는 쪽에서 쪼개기 → 다 모으면 불이 붙고 밤이 된다 → 끝 화면.
// 판정은 round, 그리기는 stage·sky·camp·logs·hero·squirrel·fire·bits, 글자는 hud 가 한다. 여기서는 일이 일어난 순서대로 그들을 부른다

/** 판정 한 걸음은 길어도 이만큼(초). 프레임이 더 길면 여러 걸음으로 나눠, 느린 기기에서도 게임이 시계만큼 간다 */
const MAX_STEP = 0.05;
/** 한 프레임에 따라잡는 시간은 이만큼까지(초) — 다른 탭에 다녀온 사이는 건너뛴다 */
const MAX_FRAME = 0.25;
/** 마지막 장작: 느려지는 시간(초)과 그동안의 빠르기 */
const SLOW_SECONDS = 0.4,
  SLOW_RATE = 0.25;
/** 끝 장면: 불이 붙는 때·끝 화면이 뜨는 때·그 뒤 틀에 넘기기까지(초) */
const IGNITE_AT = 1,
  ENDING_AFTER = 4.3,
  ENDING_SECONDS = 2.3;
/** 깬 적 있는 사람이 끝 장면을 눌러 넘길 수 있는 때(초) — 불이 붙는 것은 누구나 본다 */
const SKIP_FROM = IGNITE_AT + 0.9;
/** 마지막 장작의 진동(떨기·쉬기 ms) */
const LAST_BUZZ = [40, 50, 40, 50, 140];
/** 이만큼 쪼개면 조작은 익힌 것이다 — 안내 글을 거둔다 */
const TIP_UNTIL = 7;
/** 박자가 이만큼 붙으면 숫자를 띄운다 */
const COMBO_FROM = 3;

/** 무엇을 하는 중: 첫 손길 기다리기 · 놀기 · 끝 장면 */
type Phase = "ready" | "play" | "ending";

/** 불멍 준비 */
export class Game {
  private readonly stage: Stage;
  private readonly sky: Sky;
  private readonly camp = new Camp();
  private readonly wood = new Wood();
  private readonly logs = new Logs(this.wood);
  private readonly bits = new Bits();
  private readonly fire = new Fire(this.bits);
  private readonly squirrel = new Squirrel();
  private readonly sounds = new Sounds(SOUNDS);
  private readonly hud: Hud;
  private readonly taps: Taps;
  private hero: Hero | null = null;
  private round: Round = newRound();
  private phase: Phase = "ready";
  /** 이 상태로 지난 시간(초) */
  private phaseTime = 0;
  private isGoalOn = true;
  private startedAt: number | null = null;
  /** 이번 판의 기록(초)과, 깨기 전까지의 내 최고 */
  private record = 0;
  private before: number | undefined;
  /** 남은 느려짐(초)·밤이 된 정도(0..1)와 그 목표 */
  private slow = 0;
  private night = 0;
  private nightGoal = 0;
  private isLit = false;
  private readonly drip = new Drip();
  private isEndingShown = false;
  private isFinished = false;
  private raf = 0;
  private last = 0;
  private stopped = false;
  private readonly sizer: ResizeObserver;
  private readonly spot = new THREE.Vector3();
  private readonly perch = new THREE.Vector3();
  private readonly pitHeart = new THREE.Vector3(0, 0.45, PIT_Z);

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly host: GameHost,
  ) {
    this.stage = new Stage(canvas);
    const { scene, camera } = this.stage;
    this.sky = new Sky(scene, camera);
    scene.add(this.camp.root, this.logs.root, this.bits.root, this.fire.root, this.squirrel.root);
    const parent = canvas.parentElement ?? document.body;
    this.hud = new Hud(parent, this.sounds.isMuted, {
      onLeave: () => host.onLeave(),
      onMute: (isMuted) => this.sounds.setMuted(isMuted),
    });
    this.hud.setWood(0, this.round.goal);
    this.hud.frame.setClock(0);
    this.logs.reset(this.round);
    this.sizer = new ResizeObserver(() => this.resize());
    this.sizer.observe(canvas);
    this.resize();
    this.taps = new Taps(canvas, this.tap);
  }

  /** 다람쥐와 아바타를 받아 그루터기 뒤에 세운다 */
  async open() {
    try {
      const actor = await fetchCast({
        bundle: BUNDLE,
        models: MODELS,
        locks: () => this.host.locks(),
        onProp: (_key, scene) => this.squirrel.dress(scene),
        onProgress: (ratio) => this.host.onProgress(ratio),
        isStopped: () => this.stopped,
      });
      if (!actor) return;
      const hero = new Hero(actor);
      this.hero = hero;
      this.stage.scene.add(hero.root, hero.axe.root);
      this.last = performance.now();
      this.raf = requestAnimationFrame(this.tick);
      this.host.onProgress(1);
    } catch (err) {
      console.error("chop-chop", err);
      if (!this.stopped) this.host.onFail();
    }
  }

  /** 한 번 더: 장작 없이 처음부터 */
  playAgain() {
    this.hud.clear();
    this.isGoalOn = true;
    this.startedAt = null;
    this.round = newRound();
    this.logs.reset(this.round);
    this.hud.setWood(0, this.round.goal);
    this.hud.frame.setClock(0);
    this.hud.frame.showTip(true);
    this.backToDusk();
    this.go("ready");
  }

  /** 박스를 닫고 계속 논다: 목표 없이 끝없이 팬다 */
  keepPlaying() {
    this.hud.clear();
    this.isGoalOn = false;
    this.startedAt = null;
    this.hud.frame.setClock(null);
    this.hud.frame.showTip(false);
    this.backToDusk();
    this.go("play");
    const events = freeRound(this.round);
    for (const event of events) this.react(event);
    this.hud.setWood(this.round.wood, null);
  }

  /** 멈추고 만든 것을 모두 치운다 */
  stop() {
    this.stopped = true;
    cancelAnimationFrame(this.raf);
    this.sizer.disconnect();
    this.taps.dispose();
    this.hud.dispose();
    this.sounds.dispose();
    this.hero?.dispose();
    this.squirrel.dispose();
    this.fire.dispose();
    this.bits.dispose();
    this.logs.dispose();
    this.wood.dispose();
    this.camp.dispose();
    this.sky.dispose();
    this.stage.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  private readonly tick = (now: number) => {
    if (this.stopped) return;
    this.raf = requestAnimationFrame(this.tick);
    const elapsed = (now - this.last) / 1000;
    this.last = now;
    let left = Math.min(MAX_FRAME, elapsed);
    while (left > 1e-4) {
      const dt = Math.min(MAX_STEP, left);
      this.update(dt);
      left -= dt;
    }
    this.stage.render();
  };

  private resize() {
    this.stage.resize();
    this.sky.setAspect(this.stage.camera.aspect);
    this.hud.layout(this.stage.isLow);
    if (this.hero) this.stage.render();
  }

  private go(phase: Phase) {
    this.phase = phase;
    this.phaseTime = 0;
  }

  // 누름은 그 자리에서 판정한다(다음 프레임을 기다리지 않는다)
  private readonly tap = (side: Side, at: Spot | null) => {
    if (!this.hero || this.stopped) return;
    if (at) this.hud.mark(at);
    if (this.phase === "ending") {
      this.skip();
      return;
    }
    if (this.phase === "ready") this.begin();
    const events = tapRound(this.round, side);
    for (const event of events) this.react(event);
  };

  private begin() {
    this.startedAt = performance.now();
    this.before = this.host.best();
    this.host.onRound();
    this.go("play");
  }

  private update(elapsed: number) {
    const hero = this.hero;
    if (!hero) return;
    this.phaseTime += elapsed;
    if (this.isGoalOn && this.startedAt !== null) {
      const seconds = (performance.now() - this.startedAt) / 1000;
      this.hud.frame.setClock(seconds);
    }
    const dt = this.slow > 0 ? elapsed * SLOW_RATE : elapsed;
    const slowLeft = this.slow - elapsed;
    this.slow = Math.max(0, slowLeft);
    if (this.phase === "play") {
      const events = stepRound(this.round, dt);
      for (const event of events) this.react(event);
    }
    if (this.phase === "ending") this.end();
    this.paint(hero, dt);
  }

  // 판정의 결과를 화면으로
  private paint(hero: Hero, dt: number) {
    const { round, stage, logs } = this;
    logs.update(dt, round);
    const act = this.actNow();
    hero.update({ dt, act, target: logs.top });
    const hasRider = logs.rider(this.perch),
      isPerched = round.phase === "perch",
      nearLeap = 1 - round.phaseLeft / 0.3,
      eager = isPerched ? THREE.MathUtils.clamp(nearLeap, 0, 1) : 0;
    const perch = hasRider ? this.perch : null;
    this.squirrel.update(dt, perch, eager);
    this.drip.update(dt, logs, round, this.bits);
    this.bits.update(dt);
    this.fire.update(dt);
    this.night += (this.nightGoal - this.night) * ease(1.6, dt);
    this.sky.setNight(this.night, this.fire.glow);
    this.camp.setNight(this.night);
    stage.update(dt);
    const head = stage.project(hero.crown);
    this.hud.follow(head);
    this.cue();
  }

  private actNow(): HeroAct {
    if (this.phase === "ending") return this.phaseTime < IGNITE_AT ? "cheer" : "sit";
    if (this.round.phase === "stuck") return "stuck";
    return this.round.phase === "scared" ? "scared" : "chop";
  }

  // 손 그림: 처음 깨 보는 사람에게는 종류마다 처음 몇 번, 깬 적 있는 사람에게는 첫 통나무와 그르친 통나무에서만
  private cue() {
    const { round, phase } = this;
    const isOn = this.isGoalOn && phase !== "ending",
      isKnown = this.host.best() !== undefined,
      isNeeded = !isKnown || round.hasFailedHere || phase === "ready";
    const cue = isOn && isNeeded ? cueFor(round) : null;
    this.hud.showHand(cue, this.stage.isLow);
  }

  private react(event: RoundEvent) {
    const { sounds, logs, round, hero } = this;
    if (!hero) return;
    if (event.type === "arrive") logs.arrive(round.queue);
    if (event.type === "land") {
      const rate = 0.9 + Math.random() * 0.25;
      sounds.play("land", rate);
      this.burst(logs.top, DUST, 0, -0.4);
    }
    if (event.type === "slip") {
      sounds.play("slip");
      this.burst(logs.top, DROPS, 0, -0.2);
      this.popAt(logs.top, "미끌!");
    }
    if (event.type === "leave") {
      logs.dropRider();
      this.squirrel.flee();
    }
    if (event.type === "hold") hero.ready(event.side);
    if (event.type === "crack") {
      hero.swing(event.side);
      logs.crack();
      sounds.play("chop", 0.72);
      buzz(12);
      this.burst(logs.top, DUST, event.side, 0);
      if (!REDUCED_MOTION) this.stage.jolt(event.side, 0.5);
    }
    if (event.type === "split") this.cheerSplit(hero, event);
    if (event.type === "stuck") {
      hero.swing(event.side);
      logs.stick(event.side);
      sounds.play("thunk");
      buzz(60);
      this.burst(logs.top, BARK_BITS, event.side, 0);
      this.hud.say("어… 박혔다");
      if (!REDUCED_MOTION) this.stage.bump(0.8);
    }
    if (event.type === "wiggle") {
      logs.stick(1);
      const rate = 1.25 + Math.random() * 0.3;
      sounds.play("yank", rate);
    }
    if (event.type === "free") {
      logs.stick(0);
      sounds.play("yank");
      if (event.isKnotGone) {
        logs.dropKnot();
        this.burst(logs.top, BARK_BITS, 0, -0.1);
        this.popAt(logs.top, "옹이 빠짐");
      }
    }
    if (event.type === "scare") this.startle(event.isStolen);
    if (event.type === "gold") {
      logs.swap(event.at, round.queue[event.at]);
      logs.waitingSpot(event.at, this.spot);
      this.burst(this.spot, GLITTER, 0, 0);
      sounds.play("gold", 1.3);
    }
    if (event.type === "ease") logs.swap(0, round.queue[0]);
    if (event.type === "clear") this.finish();
  }

  // 쪼갰다: 반쪽이 날아가고 부스러기가 튄다. 이어 쪼갤수록 소리가 높아지고 불티가 섞인다
  private cheerSplit(hero: Hero, event: Extract<RoundEvent, { type: "split" }>) {
    const { sounds, logs, round } = this;
    const { side, kind, combo, worth } = event;
    hero.swing(side);
    this.spot.copy(logs.top);
    logs.split(side, kind);
    const tempo = Math.min(combo, FULL_TEMPO) / FULL_TEMPO,
      rate = 0.94 + tempo * 0.3 + Math.random() * 0.04;
    sounds.play("chop", rate);
    buzz(18);
    this.burst(this.spot, CHIPS, -side, 0);
    if (combo >= COMBO_FROM) this.burst(this.spot, SPARKS, -side, 0);
    const power = 0.6 + tempo * 0.4;
    if (!REDUCED_MOTION) this.stage.jolt(side, power);
    if (kind === "gold") {
      sounds.play("gold");
      this.burst(this.spot, GLITTER, 0, 0);
    }
    this.hud.setWood(round.wood, round.goal);
    const pile = logs.stackTop(this.perch);
    if (worth > 1) this.popAt(pile, `+${worth}`);
    if (combo >= COMBO_FROM && !event.isLast) {
      this.spot.y += 0.5;
      const at = this.stage.project(this.spot);
      this.hud.pop(at, `×${combo}`, true);
    }
    if (round.splits === TIP_UNTIL) this.hud.frame.showTip(false);
  }

  // 다람쥐가 앉아 있는데 휘둘렀다: 다람쥐가 놀라 장작을 하나 물고 달아난다
  private startle(isStolen: boolean) {
    const { logs, round } = this;
    logs.dropRider();
    logs.steal(this.spot);
    this.squirrel.raid(this.spot, isStolen);
    this.sounds.play("squeak");
    buzz(40);
    const cry = isStolen ? "야, 내 장작!" : "앗, 깜짝이야";
    this.hud.say(cry);
    this.hud.setWood(round.wood, round.goal);
    if (isStolen) this.popAt(this.spot, "-1");
    if (!REDUCED_MOTION) this.stage.bump(0.5);
  }

  private burst(
    from: THREE.Vector3,
    burst: Parameters<Bits["burst"]>[1],
    lean: number,
    lift: number,
  ) {
    this.spot.copy(from);
    this.spot.y += lift;
    this.bits.burst(this.spot, { ...burst, lean });
  }

  private popAt(where: THREE.Vector3, text: string) {
    const at = this.stage.project(where);
    this.hud.pop(at, text);
  }

  // 다 모았다: 기록을 재서 틀에 알리고, 끝 장면으로 간다
  private finish() {
    const started = this.startedAt ?? performance.now();
    const elapsed = performance.now() - started;
    this.startedAt = null;
    this.record = recordSeconds(elapsed);
    this.hud.frame.setClock(this.record);
    // 내 최고는 알리기 전에 읽는다 — 알린 뒤에는 이번 기록이 섞인다
    this.before = this.host.best();
    this.host.onClear({ seconds: this.record });
    this.isEndingShown = false;
    this.isFinished = false;
    this.isLit = false;
    this.go("ending");
    this.sounds.play("chop", 0.6);
    buzz(LAST_BUZZ);
    this.spot.set(0, 0.9, 0);
    for (const burst of FINALE) this.bits.burst(this.spot, burst);
    if (REDUCED_MOTION) return;
    this.slow = SLOW_SECONDS;
    this.stage.bump(1);
  }

  // 끝 장면: 신나서 뛰고 → 불이 붙고 밤이 되며 그루터기에 앉는다 → 끝 화면 → 틀에 넘긴다
  private end() {
    if (!this.isLit && this.phaseTime > IGNITE_AT) {
      this.isLit = true;
      this.fire.light(true);
      this.nightGoal = 1;
      this.sounds.play("ignite");
      this.bits.burst(this.pitHeart, IGNITE);
      this.stage.closeIn(1, REDUCED_MOTION);
      this.squirrel.warm();
    }
    if (!this.isEndingShown && this.phaseTime > ENDING_AFTER) {
      this.isEndingShown = true;
      this.sounds.play("win");
      const note = endingNote(this.round),
        title = recordText(this.record),
        line = recordLine(this.record, this.before) ?? "";
      const { y } = this.stage.project(this.pitHeart),
        fromY = (y / this.canvas.clientHeight) * 100;
      this.hud.frame.showEnding(note, title, fromY, line);
    }
    if (this.isFinished || this.phaseTime < ENDING_AFTER + ENDING_SECONDS) return;
    this.isFinished = true;
    this.host.onFinished();
  }

  // 깬 적 있는 사람은 끝 장면을 눌러서 넘긴다
  private skip() {
    // 박자를 타던 손은 깬 뒤에도 한두 번 더 누른다 — 불이 붙어 자리를 잡기 전의 누름은 넘기기가 아니다
    if (this.phaseTime < SKIP_FROM) return;
    if (this.before === undefined || this.isEndingShown) return;
    this.phaseTime = Math.max(this.phaseTime, ENDING_AFTER);
  }

  private backToDusk() {
    this.fire.light(false, true);
    this.nightGoal = 0;
    this.slow = 0;
    this.isLit = false;
    this.stage.closeIn(0, true);
    this.squirrel.hide();
    this.hero?.reset();
  }
}

/* ─── 내부 ─────────────────────────── */

// 판마다 옹이의 쪽이 달라진다(통나무의 종류가 오는 차례는 늘 같다)
function newRound(): Round {
  const roll = Math.random() * 0x7fffffff,
    seed = Math.floor(roll) + 1;
  return startRound(seed);
}
