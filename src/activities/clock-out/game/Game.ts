import * as THREE from "three";

import type { GameHost } from "@/activities/game";
import { ease } from "@/lib/avatar/motion";
import { buzz } from "@/lib/game-kit/haptic";
import { recordLine, recordText } from "@/lib/game-labels";
import { recordSeconds } from "@/lib/game-kit/frame";
import { fetchCast } from "@/lib/game-kit/fetch";
import { Sounds } from "@/lib/game-kit/sound";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import { CLOCK_OUT_GOAL } from "../goal";
import type { ModelKey } from "./assets";
import { BUNDLE, MODELS, SOUNDS } from "./assets";
import { farewell } from "./farewell";
import { FLOORS, drawFloors, floorOf } from "./floors";
import { isSeeing } from "./gaze";
import { Hero } from "./hero";
import { cueOf } from "./hint";
import { Hold } from "./hold";
import type { HeroAct } from "./hero";
import { Hud } from "./hud";
import type { Office } from "./office";
import { LIFT_STAND, OfficeKit, buildOffice } from "./office";
import { CONFETTI, LIME_ONLY, Papers, WHITE } from "./papers";
import type { Round, RoundEvent } from "./round";
import { startRound, stepRound } from "./round";
import { Stage } from "./stage";
import type { WatcherView } from "./watchers";
import { createWatcher } from "./watchers";

// 게임의 진행: 받기 → 첫 손길(시계 시작) → 층마다 걷고 숨기 → 엘리베이터에서 도장 → 다음 층 → 1층을 나서면 끝 화면.
// 판정은 round, 그리기는 office·watchers·hero·stage, 글자는 hud 가 한다. 여기서는 일이 일어난 순서대로 그들을 부른다

/** 엘리베이터에 다 들어서기까지(초)·들어서는 빠르기(초당) */
const BOARD_SECONDS = 0.5,
  BOARD_RATE = 8;
/** 라임이 번지는 빠르기(m/초) */
const SPREAD_SPEED = 26;
/** 끝 화면이 뜨기까지와 떠 있는 시간(초), 라임이 번져 나오는 높이(화면의 %) */
const ENDING_AFTER = 0.75,
  ENDING_SECONDS = 2.3,
  ENDING_FROM = 42;
/** 판정 한 걸음은 길어도 이만큼(초) — 벽을 뚫지 않게. 프레임이 더 길면 여러 걸음으로 나눠, 느린 기기에서도 게임이 시계만큼 간다 */
const MAX_STEP = 0.05;
/** 한 프레임에 따라잡는 시간은 이만큼까지(초) — 다른 탭에 다녀온 사이는 건너뛴다 */
const MAX_FRAME = 0.25;
/** 들킨 순간 화면이 멎는 시간(초) */
const HIT_STOP = 0.08;
/** 마지막 도장: 느려지는 시간(초)과 그동안의 빠르기, 꽃가루가 터지는 때(ms) */
const SLOW_SECONDS = 0.35,
  SLOW_RATE = 0.3;
const CONFETTI_AT: readonly number[] = [0, 240, 480];
/** 마지막 도장의 진동(떨기·쉬기 ms) */
const LAST_BUZZ = [40, 50, 40, 50, 140];
/** 배우는 동안 조작 안내 글이 떠 있는 길이(m) — 첫 눈을 지날 때까지 */
const TIP_UNTIL = 5.5;
/** 스스로 이만큼 숨어 보면 조작은 익힌 것이다 */
const OWN_HIDES = 2;
/** 발소리 하나의 길이(m) */
const STEP_LENGTH = 0.76;
/** 의자·문소리가 들리는 거리(m) */
const HEARING = 6;
/** 엘리베이터 문이 열리기 시작하는 거리(m) */
const DOOR_NEAR = 3;

/** 무엇을 하는 중: 첫 손길 기다리기 · 놀기 · 엘리베이터에 타기 · 층 옮기기 · 끝 화면 */
type Phase = "ready" | "play" | "board" | "ride" | "ending";

/** 퇴근할게요 */
export class Game {
  private readonly stage: Stage;
  private readonly kit = new OfficeKit();
  private readonly papers = new Papers();
  private readonly sounds = new Sounds(SOUNDS);
  private readonly hud: Hud;
  private hero: Hero | null = null;
  private office: Office | null = null;
  private watchers: WatcherView[] = [];
  /** 이번 판의 다섯 층 */
  private floors = drawFloors(Math.random);
  private round: Round = startRound(this.floors[0]);
  private phase: Phase = "ready";
  /** 이 상태로 지난 시간(초) */
  private phaseTime = 0;
  /** 몇 번째 층(0 = 5층). 목표를 다 하면 지하로 이어진다 */
  private floorAt = 0;
  private isGoalOn = true;
  private startedAt: number | null = null;
  /** 이번 판의 기록(초)과, 그 전까지의 내 최고 */
  private record = 0;
  private best: number | undefined;
  /** 이번 판에 스스로 손을 떼어 숨은 횟수 */
  private ownHides = 0;
  /** 남은 멎음·느려짐(초) */
  private freeze = 0;
  private slow = 0;
  /** 이번에 들킨 눈 */
  private caughtBy = -1;
  private doors = 0;
  private walked = 0;
  private readonly hold: Hold;
  private raf = 0;
  private last = 0;
  private stopped = false;
  private readonly sizer: ResizeObserver;
  private readonly heroSpot = new THREE.Vector3();

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly host: GameHost,
  ) {
    this.stage = new Stage(canvas);
    this.best = host.best();
    this.stage.scene.add(this.papers.mesh);
    const parent = canvas.parentElement ?? document.body;
    this.hud = new Hud(parent, CLOCK_OUT_GOAL.count, this.sounds.isMuted, {
      onLeave: () => host.onLeave(),
      onMute: (isMuted) => this.sounds.setMuted(isMuted),
    });
    this.hud.setStamps(0);
    this.hud.frame.setClock(0);
    this.sizer = new ResizeObserver(() => {
      this.stage.resize();
      this.hud.layout();
      if (this.office) this.stage.render();
    });
    this.sizer.observe(canvas);
    this.hold = new Hold(canvas);
  }

  /** 소품과 아바타를 받아 첫 층을 세운다 */
  async open() {
    try {
      const actor = await fetchCast({
        bundle: BUNDLE,
        models: MODELS,
        locks: () => this.host.locks(),
        onProp: (key, scene) => this.kit.store(key as ModelKey, scene),
        onProgress: (ratio) => this.host.onProgress(ratio),
        isStopped: () => this.stopped,
      });
      if (!actor) return;
      const hero = new Hero(actor);
      this.hero = hero;
      // 사람은 복도의 안쪽(-z)을 본다
      hero.root.rotation.y = Math.PI;
      this.stage.scene.add(hero.root);
      this.enter(0);
      this.last = performance.now();
      this.raf = requestAnimationFrame(this.tick);
      this.host.onProgress(1);
    } catch (err) {
      console.error("clock-out", err);
      if (!this.stopped) this.host.onFail();
    }
  }

  /** 한 번 더: 5층부터, 도장 없이 */
  playAgain() {
    this.hud.clear();
    this.isGoalOn = true;
    this.startedAt = null;
    this.hud.setDepth(null);
    this.hud.setStamps(0);
    this.hud.frame.setClock(0);
    this.enter(0);
    this.go("ready");
    this.hud.frame.showTip(true);
  }

  /** 박스를 닫고 계속 논다: 지하로 내려간다 */
  keepPlaying() {
    this.hud.clear();
    this.isGoalOn = false;
    this.hud.frame.setClock(null);
    this.enter(FLOORS.length);
    this.go("play");
  }

  /** 멈추고 만든 것을 모두 치운다 */
  stop() {
    this.stopped = true;
    cancelAnimationFrame(this.raf);
    this.sizer.disconnect();
    this.hold.dispose();
    this.leaveFloor();
    this.hud.dispose();
    this.sounds.dispose();
    this.hero?.dispose();
    this.papers.dispose();
    this.kit.dispose();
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

  private go(phase: Phase) {
    this.phase = phase;
    this.phaseTime = 0;
  }

  private update(elapsed: number) {
    const hero = this.hero;
    if (!hero) return;
    this.phaseTime += elapsed;
    if (this.isGoalOn && this.startedAt !== null) {
      const seconds = (performance.now() - this.startedAt) / 1000;
      this.hud.frame.setClock(seconds);
    }
    // 들킨 순간: 잠깐 그대로 멎는다(시계는 간다)
    if (this.freeze > 0) {
      this.freeze -= elapsed;
      return;
    }
    const dt = this.slow > 0 ? elapsed * SLOW_RATE : elapsed;
    const slowLeft = this.slow - elapsed;
    this.slow = Math.max(0, slowLeft);
    const isHeld = this.hold.isOn;
    if (this.phase === "ready" && isHeld) this.begin();
    const before = this.round.s;
    // 첫 손길 전에도 사무실은 돌아간다(동료들이 두리번거린다) — 사람은 상자 속에서 기다린다
    const canWalk = this.phase === "play" && isHeld;
    const events = stepRound(this.round, canWalk, dt);
    if (this.phase === "play") for (const event of events) this.react(event);
    if (this.phase === "board") this.board();
    if (this.phase === "ending") this.end();
    const gone = this.round.s - before,
      moved = Math.max(0, gone);
    this.paint(hero, moved, dt);
    this.cue(isHeld);
  }

  // 손 그림과 안내 글: 처음 깨 보는 사람의 5층에서는 늘, 그 뒤로는 손을 떼야 하는데 누르고만 있을 때만
  private cue(isHeld: boolean) {
    const { round, phase } = this;
    const isFirstFloor = this.isGoalOn && this.floorAt === 0;
    this.heroSpot.set(0, 0, -round.s);
    const feet = this.stage.project(this.heroSpot);
    if (phase === "ready") this.hud.showHand("press", true, feet);
    if (phase === "ready" || (phase !== "play" && phase !== "board")) return;
    // 5층을 누르고만 지나온 사람에게는 스스로 숨어 볼 때까지 손 그림이 따라간다
    const isNew = this.isGoalOn && this.best === undefined,
      isLearning = isNew && (isFirstFloor || this.ownHides < OWN_HIDES);
    const cue = phase === "play" ? cueOf(round, isHeld, isLearning) : null;
    this.hud.showHand(cue?.advice ?? null, cue?.isLoud ?? false, feet);
  }

  private begin() {
    this.startedAt = performance.now();
    this.ownHides = 0;
    this.host.onRound();
    // 기다리는 동안 돌던 박자를 처음으로 — 기록은 늘 같은 박자에서 잰다
    this.round = startRound(this.floors[0]);
    this.go("play");
  }

  private react(event: RoundEvent) {
    const { sounds } = this;
    if (event.type === "lift") sounds.play("lift");
    if (event.type === "hide") {
      this.ownHides += 1;
      const rate = 0.95 + Math.random() * 0.12;
      sounds.play("hide", rate);
    }
    if (event.type === "tell" || event.type === "look") this.hear(event.type, event.watcher);
    if (event.type === "balk") sounds.play("step", 0.6);
    if (event.type === "dodge") this.cheerDodge(event.chain);
    if (event.type === "caught") {
      sounds.play("caught");
      buzz(70);
      this.freeze = HIT_STOP;
      this.caughtBy = event.watcher;
      this.scatter(22, WHITE, 0.24, 3.4);
      if (!REDUCED_MOTION) this.stage.bump(1);
    }
    if (event.type === "return") {
      this.caughtBy = -1;
      this.hud.sayWait(null);
    }
    if (event.type === "arrive") {
      sounds.play("ding");
      this.go("board");
    }
  }

  // 아슬아슬하게 숨었다: 글자가 튀고 라임 조각이 흩어진다. 이어 갈수록 소리가 높아진다
  private cheerDodge(chain: number) {
    const climb = Math.min(chain, 6) - 1,
      rate = 1 + climb * 0.08;
    this.sounds.play("boost", rate);
    buzz(18);
    this.scatter(16, LIME_ONLY, 0.15, 3.8);
    this.heroSpot.set(0, 2.5, -this.round.s);
    const at = this.stage.project(this.heroSpot);
    const text = chain > 1 ? `CLOSE! ×${chain}` : "CLOSE!";
    this.hud.pop(at, text);
  }

  // 의자 소리·문소리는 가까운 눈의 것만(멀리서 도는 의자까지 울리면 시끄럽다)
  private hear(type: "tell" | "look", watcher: number) {
    const w = this.round.floor.watchers[watcher];
    const away = w.at - this.round.s;
    if (Math.abs(away) > HEARING) return;
    if (type === "tell" && w.kind === "desk") this.sounds.play("turn", 1.1);
    if (type === "tell" && w.kind === "door") this.sounds.play("doors", 1.7);
  }

  private scatter(count: number, colors: readonly string[], size: number, rise: number) {
    const depth = this.hero?.root.position.z ?? 0;
    const at = new THREE.Vector3(0, 1.1, depth);
    this.papers.burst(at, count, { colors, size, rise });
  }

  // 엘리베이터에 들어서면 도장을 찍는다. 마지막 층이면 이때가 깬 순간이다
  private board() {
    if (this.phaseTime < BOARD_SECONDS) return;
    this.go("ride");
    this.sounds.play("stamp");
    const next = this.floorAt + 1;
    const isLast = this.isGoalOn && next === FLOORS.length;
    const bump = isLast ? 1 : 0.5,
      shiver = isLast ? LAST_BUZZ : 30;
    if (!REDUCED_MOTION) this.stage.bump(bump);
    buzz(shiver);
    if (isLast) this.finish();
    this.hud.slam(isLast, () => {
      if (this.isGoalOn) this.hud.setStamps(next);
      if (isLast) {
        this.go("ending");
        return;
      }
      this.sounds.play("doors");
      const { label } = floorOf(next, this.floors);
      this.hud.rideLift(
        label,
        () => this.enter(next),
        () => this.go("play"),
      );
    });
  }

  // 마지막 도장: 잠깐 느려지고 꽃가루가 세 번 터진다
  private celebrate() {
    if (!REDUCED_MOTION) this.slow = SLOW_SECONDS;
    for (const ms of CONFETTI_AT)
      this.hud.frame.after(ms, () => this.scatter(30, CONFETTI, 0.2, 4.6));
  }

  private finish() {
    this.celebrate();
    const started = this.startedAt ?? performance.now();
    const elapsed = performance.now() - started;
    this.startedAt = null;
    const seconds = elapsed / 1000;
    this.hud.frame.setClock(seconds);
    this.record = recordSeconds(elapsed);
    // 알리기 전에 읽는다 — 알리고 나면 이번 기록이 곧 최고다
    this.best = this.host.best();
    this.host.onClear({ seconds: this.record });
  }

  private isEndingShown = false;
  private isFinished = false;

  private end() {
    if (!this.isEndingShown && this.phaseTime > ENDING_AFTER) {
      this.isEndingShown = true;
      this.sounds.play("win");
      // 큰 글자는 걸린 시간 — 순위가 이것으로 갈린다
      const now = new Date(),
        note = farewell(now),
        title = recordText(this.record),
        line = recordLine(this.record, this.best) ?? "";
      const isNew = this.best !== undefined && this.record < this.best;
      this.hud.frame.showEnding(note, title, ENDING_FROM, line);
      if (isNew) buzz([30, 40, 30]);
    }
    if (this.isFinished || this.phaseTime < ENDING_AFTER + ENDING_SECONDS) return;
    this.isFinished = true;
    this.host.onFinished();
  }

  // 층을 새로 짓고 그 처음에 선다
  private enter(at: number) {
    this.leaveFloor();
    this.floorAt = at;
    // 5층부터 다시 시작하면 새 판이다 — 배우는 5층은 늘 같으니 도중에 바뀌어도 어긋나지 않는다
    if (at === 0) this.floors = drawFloors(Math.random);
    const floor = floorOf(at, this.floors);
    // 아슬아슬은 층이 바뀌어도 이어진다(새 판은 처음부터)
    const chain = at === 0 ? 0 : this.round.chain;
    this.round = startRound(floor, chain);
    this.caughtBy = -1;
    this.freeze = 0;
    this.slow = 0;
    this.doors = 0;
    this.isEndingShown = false;
    this.isFinished = false;
    const { spread } = this.kit;
    spread.uSpread.value = 0;
    spread.uTrail.value = 0;
    const heart = -(floor.length + LIFT_STAND);
    spread.uHeart.value.set(0, 1, heart);
    const office = buildOffice(this.kit, floor);
    this.office = office;
    this.watchers = floor.watchers.map((w) => createWatcher(this.kit, w));
    for (const view of this.watchers) office.root.add(view.root);
    this.stage.scene.add(office.root);
    this.stage.jumpTo(0);
    const depth = at - FLOORS.length + 1;
    if (!this.isGoalOn) this.hud.setDepth(depth);
  }

  private leaveFloor() {
    for (const view of this.watchers) view.dispose();
    this.watchers = [];
    this.office?.dispose();
    this.office = null;
  }

  // 판정의 결과를 화면으로
  private paint(hero: Hero, moved: number, dt: number) {
    const { round, office, kit } = this;
    const hasArrived = round.mode === "arrived";
    const isDoorOpen = hasArrived || round.floor.length - round.s < DOOR_NEAR;
    this.doors += (Number(isDoorOpen) - this.doors) * ease(7, dt);
    office?.setDoors(this.doors);
    round.gazes.forEach((gaze, i) => {
      // 엘리베이터에 타면 짙은 자리를 거둔다 — 물든 층에 얼룩으로 남지 않게
      const shown = hasArrived ? { ...gaze, state: "rest" as const } : gaze;
      this.watchers[i]?.update(shown, round.time, dt, i === this.caughtBy);
    });

    // 엘리베이터 안으로 들어서서 돌아선다
    const target = hasArrived ? round.floor.length + LIFT_STAND : round.s;
    const { root } = hero;
    const was = -root.position.z;
    const s = hasArrived ? was + (target - was) * ease(BOARD_RATE, dt) : target;
    root.position.set(0, 0, -s);
    const isTurned = hasArrived && target - s < 0.35;
    const facing = isTurned ? 0 : Math.PI;
    const turnRate = hasArrived ? 12 : 60;
    root.rotation.y += (facing - root.rotation.y) * ease(turnRate, dt);
    const boarded = s - was,
      strode = hasArrived ? Math.max(0, boarded) : moved;
    const isWatched = round.gazes.some((gaze) => isSeeing(gaze, round.s));
    const act = this.actOf(isTurned);
    const isNagging = round.mustRelease && this.hold.isOn,
      isRushing = round.boost > 0 && strode > 0;
    hero.update({ dt, act, moved: strode, isWatched, isNagging, isRushing });
    // 엘리베이터에 닿으면 속도선은 바로 거둔다(도장 위에 남지 않게)
    this.hud.setRush(isRushing && !hasArrived);
    this.stage.rush(isRushing && !REDUCED_MOTION);

    this.walked += strode;
    if (this.walked > STEP_LENGTH) {
      this.walked = 0;
      const rate = 0.9 + Math.random() * 0.25;
      this.sounds.play("step", rate);
    }
    const { spread } = kit;
    spread.uTrail.value = Math.max(spread.uTrail.value, s);
    if (hasArrived && this.phase !== "board") spread.uSpread.value += SPREAD_SPEED * dt;
    this.papers.update(dt);
    this.stage.follow(s, hasArrived, dt);
    if (round.mode === "caught" && this.caughtBy >= 0) {
      const { mouth } = this.watchers[this.caughtBy];
      this.heroSpot.copy(mouth);
      const at = this.stage.project(this.heroSpot);
      this.hud.sayWait(at);
    }
    // 첫 눈을 지나면 조작은 익힌 것이다
    const isLearning = this.isGoalOn && this.floorAt === 0 && round.s < TIP_UNTIL;
    this.hud.frame.showTip(isLearning && !hasArrived);
  }

  private actOf(isTurned: boolean): HeroAct {
    const { round } = this;
    if (round.mode === "caught") return "caught";
    if (round.mode === "arrived") return isTurned ? "cheer" : "walk";
    if (round.isBalking) return "balk";
    return round.isHidden ? "hide" : "walk";
  }
}
