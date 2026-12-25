import * as THREE from "three";

import type { GameHost } from "@/activities/game";
import type { AssetLoader, LoadedAsset } from "@/lib/asset-kit/load";
import { createAssetLoader } from "@/lib/asset-kit/load";
import type { Manifest } from "@/lib/asset-kit/manifest";
import { AVATAR_BUNDLE, loadAvatarManifest } from "@/lib/avatar/bundle";
import { ease } from "@/lib/avatar/motion";

import { CLOCK_OUT_GOAL } from "../goal";
import type { ModelKey } from "./assets";
import { BUNDLE, MODELS, MODEL_KEYS } from "./assets";
import { farewell } from "./farewell";
import type { Floor } from "./floors";
import { FLOORS, basement } from "./floors";
import { isSeeing } from "./gaze";
import { Hero } from "./hero";
import type { HeroAct } from "./hero";
import { Hud } from "./hud";
import type { Office } from "./office";
import { LIFT_STAND, OfficeKit, buildOffice } from "./office";
import { LIME, REDUCED_MOTION } from "./palette";
import { Papers } from "./papers";
import type { Round, RoundEvent } from "./round";
import { startRound, stepRound } from "./round";
import { Sounds } from "./sound";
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
/** 끝 화면이 뜨기까지와 떠 있는 시간(초) */
const ENDING_AFTER = 0.75,
  ENDING_SECONDS = 2.3;
/** 한 프레임은 길어도 이만큼(초) — 다른 탭에 다녀와도 벽을 뚫지 않게 */
const MAX_STEP = 0.05;
/** 발소리 하나의 길이(m) */
const STEP_LENGTH = 0.76;
/** 걷는 키 */
const WALK_KEYS: readonly string[] = ["Space", "ArrowUp"];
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
  private readonly sounds = new Sounds();
  private readonly hud: Hud;
  private hero: Hero | null = null;
  private office: Office | null = null;
  private watchers: WatcherView[] = [];
  private round: Round = startRound(FLOORS[0]);
  private phase: Phase = "ready";
  /** 이 상태로 지난 시간(초) */
  private phaseTime = 0;
  /** 몇 번째 층(0 = 5층). 목표를 다 하면 지하로 이어진다 */
  private floorAt = 0;
  private isGoalOn = true;
  private startedAt: number | null = null;
  /** 이번에 들킨 눈 */
  private caughtBy = -1;
  private doors = 0;
  private walked = 0;
  /** 지금 누르고 있는 손가락과 키 — 하나라도 남아 있으면 걷는다 */
  private readonly held = new Set<number | string>();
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
    this.stage.scene.add(this.papers.mesh);
    const parent = canvas.parentElement ?? document.body;
    this.hud = new Hud(parent, CLOCK_OUT_GOAL.count, this.sounds.isMuted, {
      onLeave: () => host.onLeave(),
      onMute: (isMuted) => this.sounds.setMuted(isMuted),
    });
    this.hud.setStamps(0);
    this.hud.setClock(0);
    this.sizer = new ResizeObserver(() => {
      this.stage.resize();
      if (this.office) this.stage.render();
    });
    this.sizer.observe(canvas);
    canvas.addEventListener("pointerdown", this.onPointerDown);
    canvas.addEventListener("contextmenu", this.onMenu);
    for (const type of ["pointerup", "pointercancel"] as const)
      addEventListener(type, this.onPointerUp);
    addEventListener("keydown", this.onKeyDown);
    addEventListener("keyup", this.onKeyUp);
    addEventListener("blur", this.onBlur);
  }

  /** 소품과 아바타를 받아 첫 층을 세운다 */
  async open() {
    try {
      const manifest = await loadAvatarManifest();
      if (this.stopped) return;
      const avatarLoader = createAssetLoader(AVATAR_BUNDLE, manifest);
      const hero = new Hero(manifest, avatarLoader, () => this.host.locks());
      this.hero = hero;
      await hero.ready;
      if (this.stopped) return;
      await this.fetchAll(hero, manifest, avatarLoader);
      if (this.stopped) return;
      if (!hero.hasBody || !this.kit.isStocked) throw new Error("아바타나 소품을 받지 못했다");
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
    this.hud.setClock(0);
    this.enter(0);
    this.go("ready");
    this.hud.showTip(true);
  }

  /** 박스를 닫고 계속 논다: 지하로 내려간다 */
  keepPlaying() {
    this.hud.clear();
    this.isGoalOn = false;
    this.enter(FLOORS.length);
    this.go("play");
  }

  /** 멈추고 만든 것을 모두 치운다 */
  stop() {
    this.stopped = true;
    cancelAnimationFrame(this.raf);
    this.sizer.disconnect();
    this.canvas.removeEventListener("pointerdown", this.onPointerDown);
    this.canvas.removeEventListener("contextmenu", this.onMenu);
    for (const type of ["pointerup", "pointercancel"] as const)
      removeEventListener(type, this.onPointerUp);
    removeEventListener("keydown", this.onKeyDown);
    removeEventListener("keyup", this.onKeyUp);
    removeEventListener("blur", this.onBlur);
    this.leaveFloor();
    this.hud.dispose();
    this.sounds.dispose();
    this.hero?.dispose();
    this.papers.dispose();
    this.kit.dispose();
    this.stage.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  // 소품과 아바타를 같이 받는다. 진행은 받은 바이트로 센다(첫 프레임을 그리기 전까지 1 에 닿지 않는다)
  private async fetchAll(hero: Hero, manifest: Manifest, avatarLoader: AssetLoader) {
    const heroKeys = hero.assetKeys();
    const share = { props: 0, hero: 0 };
    const propBytes = sumBytes(MODELS, MODEL_KEYS),
      heroBytes = sumBytes(manifest, heroKeys);
    const report = () => {
      const ratio = (share.props + share.hero) / (propBytes + heroBytes);
      const shown = Math.min(0.98, ratio);
      if (!this.stopped) this.host.onProgress(shown);
    };
    const onProp = (key: string, asset: LoadedAsset) => {
      if (asset.kind === "model") this.kit.store(key as ModelKey, asset.scene);
    };
    const onHero = (key: string, asset: LoadedAsset) => {
      if (asset.kind === "model") hero.deliver(key, asset.scene);
    };
    await Promise.all([
      createAssetLoader(BUNDLE, MODELS).loadMany(MODEL_KEYS, onProp, (loaded) => {
        share.props = loaded;
        report();
      }),
      avatarLoader.loadMany(heroKeys, onHero, (loaded) => {
        share.hero = loaded;
        report();
      }),
    ]);
  }

  private readonly onPointerDown = (e: PointerEvent) => {
    if (e.button !== 0) return;
    this.held.add(e.pointerId);
  };
  private readonly onPointerUp = (e: PointerEvent) => {
    this.held.delete(e.pointerId);
  };
  private readonly onKeyDown = (e: KeyboardEvent) => {
    if (!WALK_KEYS.includes(e.code) || !this.isOnTop()) return;
    // 나가기·소리 단추나 시작 화면에 초점이 있으면 그 단추의 키다
    const { target } = e;
    if (target instanceof HTMLElement && target.closest("button, a, input")) return;
    e.preventDefault();
    this.held.add(e.code);
  };
  private readonly onKeyUp = (e: KeyboardEvent) => {
    this.held.delete(e.code);
  };
  private readonly onBlur = () => this.held.clear();
  // 길게 눌러 뜨는 메뉴는 손을 뗀 것을 삼킨다
  private readonly onMenu = (e: Event) => e.preventDefault();

  // 시작 화면이나 랜덤박스가 게임을 덮고 있지 않나 — 그 뒤에서 키로 판이 시작되지 않게
  private isOnTop(): boolean {
    const { left, top, width, height } = this.canvas.getBoundingClientRect();
    const x = left + width / 2,
      y = top + height / 2;
    return document.elementFromPoint(x, y) === this.canvas;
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

  private go(phase: Phase) {
    this.phase = phase;
    this.phaseTime = 0;
  }

  private update(dt: number) {
    const hero = this.hero;
    if (!hero) return;
    this.phaseTime += dt;
    const isHeld = this.held.size > 0;
    if (this.phase === "ready" && isHeld) this.begin();
    const before = this.round.s;
    // 첫 손길 전에도 사무실은 돌아간다(동료들이 두리번거린다) — 사람은 상자 속에서 기다린다
    const canWalk = this.phase === "play" && isHeld;
    const events = stepRound(this.round, canWalk, dt);
    if (this.phase === "play") for (const event of events) this.react(event);
    if (this.isGoalOn && this.startedAt !== null) {
      const seconds = (performance.now() - this.startedAt) / 1000;
      this.hud.setClock(seconds);
    }
    if (this.phase === "board") this.board();
    if (this.phase === "ending") this.end();
    const gone = this.round.s - before,
      moved = Math.max(0, gone);
    this.paint(hero, moved, dt);
  }

  private begin() {
    this.startedAt = performance.now();
    this.host.onRound();
    // 기다리는 동안 돌던 박자를 처음으로 — 기록은 늘 같은 박자에서 잰다
    this.round = startRound(FLOORS[0]);
    this.go("play");
  }

  private react(event: RoundEvent) {
    const { sounds } = this;
    if (event.type === "lift") sounds.play("lift");
    if (event.type === "hide") {
      const rate = 0.95 + Math.random() * 0.12;
      sounds.play("hide", rate);
    }
    if (event.type === "tell" || event.type === "look") this.hear(event.type, event.watcher);
    if (event.type === "dodge") {
      sounds.play("boost");
      this.scatter(14, LIME, 0.13, 3.6);
    }
    if (event.type === "caught") {
      sounds.play("caught");
      this.caughtBy = event.watcher;
      this.scatter(22, "#ffffff", 0.24, 3.4);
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

  // 의자 소리·문소리는 가까운 눈의 것만(멀리서 도는 의자까지 울리면 시끄럽다)
  private hear(type: "tell" | "look", watcher: number) {
    const w = this.round.floor.watchers[watcher];
    const away = w.at - this.round.s;
    if (Math.abs(away) > HEARING) return;
    if (type === "tell" && w.kind === "desk") this.sounds.play("turn", 1.1);
    if (type === "tell" && w.kind === "door") this.sounds.play("doors", 1.7);
  }

  private scatter(count: number, color: string, size: number, rise: number) {
    const at = new THREE.Vector3(0, 1.1, -this.round.s);
    this.papers.burst(at, count, { color, size, rise });
  }

  // 엘리베이터에 들어서면 도장을 찍는다. 마지막 층이면 이때가 깬 순간이다
  private board() {
    if (this.phaseTime < BOARD_SECONDS) return;
    this.go("ride");
    this.sounds.play("stamp");
    if (!REDUCED_MOTION) this.stage.bump(0.5);
    const next = this.floorAt + 1;
    const isLast = this.isGoalOn && next === FLOORS.length;
    if (isLast) this.finish();
    this.hud.slam(() => {
      if (this.isGoalOn) this.hud.setStamps(next);
      if (isLast) {
        this.go("ending");
        return;
      }
      this.sounds.play("doors");
      const { label } = floorOf(next);
      this.hud.rideLift(
        label,
        () => this.enter(next),
        () => this.go("play"),
      );
    });
  }

  private finish() {
    const started = this.startedAt ?? performance.now();
    const elapsed = performance.now() - started;
    this.startedAt = null;
    const seconds = elapsed / 1000,
      tenths = elapsed / 100;
    this.hud.setClock(seconds);
    const record = Math.round(tenths) / 10;
    this.host.onClear({ seconds: record });
  }

  private isEndingShown = false;
  private isFinished = false;

  private end() {
    if (!this.isEndingShown && this.phaseTime > ENDING_AFTER) {
      this.isEndingShown = true;
      this.sounds.play("win");
      const now = new Date(),
        note = farewell(now);
      this.hud.showEnding(note);
    }
    if (this.isFinished || this.phaseTime < ENDING_AFTER + ENDING_SECONDS) return;
    this.isFinished = true;
    this.host.onFinished();
  }

  // 층을 새로 짓고 그 처음에 선다
  private enter(at: number) {
    this.leaveFloor();
    this.floorAt = at;
    const floor = floorOf(at);
    this.round = startRound(floor);
    this.caughtBy = -1;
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
    hero.update({ dt, act, moved: strode, isWatched });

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
    const isLearning = this.isGoalOn && this.floorAt === 0 && round.s < 5.5;
    this.hud.showTip(isLearning && !hasArrived);
  }

  private actOf(isTurned: boolean): HeroAct {
    const { round } = this;
    if (round.mode === "caught") return "caught";
    if (round.mode === "arrived") return isTurned ? "cheer" : "walk";
    return round.isHidden ? "hide" : "walk";
  }
}

/* ─── 내부 ─────────────────────────── */

// 몇 번째 층의 모양(0 = 5층, 1층 다음은 지하 1층)
function floorOf(at: number): Floor {
  const depth = at - FLOORS.length + 1;
  return FLOORS[at] ?? basement(depth);
}

function sumBytes(manifest: Manifest, keys: readonly string[]): number {
  return keys.reduce((sum, key) => sum + (manifest.assets[key]?.bytes ?? 0), 0);
}
