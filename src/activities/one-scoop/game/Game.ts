import type { GameHost } from "@/activities/game";
import { fetchCast } from "@/lib/game-kit/fetch";
import { recordSeconds } from "@/lib/game-kit/frame";
import { buzz } from "@/lib/game-kit/haptic";
import { isForButton, isOnTop } from "@/lib/game-kit/input";
import { Sounds } from "@/lib/game-kit/sound";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";
import { recordLine } from "@/lib/game-labels";
import { tallyLine } from "@/lib/game-words";

import { ONE_SCOOP_GOAL } from "../goal";
import { BUNDLE, MODELS, SOUNDS } from "./assets";
import { Hero } from "./hero";
import { Hud } from "./hud";
import type { Shot } from "./stage";
import { Stage } from "./stage";
import type { Tower, TowerEvent } from "./tower";
import { drawPlan } from "./swing";
import {
  SCOOP_RADIUS,
  dangerOf,
  isReady,
  keepStacking,
  scooperX,
  startTower,
  stepTower,
  topX,
} from "./tower";
import { World } from "./world";

// 게임의 진행: 받기 → 첫 톡(시계 시작) → 한 스쿱씩 쌓기 → 스무 개면 탑 전체를 보여 주고 끝 화면.
// 판정은 tower, 그리기는 world·hero·stage, 글자는 hud 가 한다

/** 한 프레임은 길어도 이만큼(초) — 다른 탭에 다녀와도 스쿱이 탑을 뚫지 않게 */
const MAX_STEP = 0.05;
/** 깬 뒤: 탑 전체를 보여 준 다음 끝 화면이 뜨기까지·떠 있는 시간(초) */
const ENDING_AFTER = 2.9,
  ENDING_SECONDS = 2.3;
/** 떨어뜨리는 키 */
const DROP_KEYS: readonly string[] = ["Space", "Enter", "ArrowDown"];
/** 이어서 맞힐 때마다 오르는 음(반음) — 끝까지 오르면 그 음에 머문다 */
const SCALE = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16];
/** 이만큼 쌓으면 조작은 익힌 것이다: 안내 글은 첫 스쿱까지, 그림 안내(점선·고리·손가락)는 셋째까지 */
const LEARNED = 1,
  GUIDED = 3;
/** 그림 안내가 '지금'이라고 알리는 너비(m) — 이 안에서 놓으면 넉넉히 얹힌다 */
const GUIDE_NOW = 0.2;
/** 손에 오는 떨림(ms): 딱 · 쏟아짐 · 깸 */
const BUZZ_SNAP = 12,
  BUZZ_SPILL = 35,
  BUZZ_CLEAR = [18, 50, 30];
/** 스치고 떨어졌을 때·절반을 쌓았을 때 탑 전체를 힐끗 보여 주는 시간(초) */
const PEEK_SPILL = 0.95,
  PEEK_HALF = 0.8;
/** '어, 어어?'가 떠 있는 시간(ms) */
/** 이어 맞힌 수가 이만큼이면 '더 빨리'를 붙인다 */
const QUICK_SHOUT = 3;
const TEETER_SHOUT = 1300,
  RECORD_SHOUT = 2600;
/** 절반 */
const HALF_WAY = ONE_SCOOP_GOAL.count / 2;
/** 화면에서 아바타가 사라졌다고 치는 높이(m) — 카메라가 이보다 위를 보면 작은 창을 띄운다 */
const HERO_HIDDEN = 0.95;

/** 한 스쿱 더 */
export class Game {
  readonly stage: Stage;
  tower: Tower = newTower();
  private readonly world: World;
  private readonly sounds = new Sounds(SOUNDS);
  private readonly hud: Hud;
  private hero: Hero | null = null;
  /** 시계를 켠 때 */
  private startedAt: number | null = null;
  private feast = { seconds: 0, spilled: 0, best: 0 };
  /** 이번 판 전의 내 최고 기록(초) */
  private record: number | undefined;
  /** 조작을 아는 사람인가(깬 적이 있다) — 그림 안내를 띄우지 않는다 */
  private isSchooled = false;
  private hasFeltWind = false;
  /** 깬 뒤 지난 시간(깨기 전에는 null) */
  private wonFor: number | null = null;
  private isEndingShown = false;
  private isFinished = false;
  /** 탑 전체를 힐끗 보여 주는 남은 시간(초) */
  private peek = 0;
  private wantsDrop = false;
  private pointer: number | null = null;
  private raf = 0;
  private last = 0;
  private stopped = false;
  private readonly sizer: ResizeObserver;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly host: GameHost,
  ) {
    this.stage = new Stage(canvas);
    this.world = new World(
      ({ isOnHead }) => {
        const rate = isOnHead ? 1.25 : 0.85 + Math.random() * 0.25;
        this.sounds.play("splat", rate);
        if (isOnHead) this.hero?.bear(1.3);
      },
      () => {
        this.sounds.play("splat", 0.55);
        this.sounds.play("wobble", 0.7);
        this.shake(1);
      },
    );
    this.stage.scene.add(this.world.root);
    const parent = canvas.parentElement ?? document.body;
    this.hud = new Hud(parent, ONE_SCOOP_GOAL.count, this.sounds.isMuted, {
      onLeave: () => host.onLeave(),
      onMute: (isMuted) => this.sounds.setMuted(isMuted),
    });
    this.hud.setCount(0, false);
    this.hud.frame.setClock(0);
    this.sizer = new ResizeObserver(() => {
      this.stage.resize();
      this.hud.setShort(this.stage.isShort);
      if (this.hero) this.draw(0);
    });
    this.sizer.observe(canvas);
    canvas.addEventListener("pointerdown", this.onPointerDown);
    canvas.addEventListener("contextmenu", this.onMenu);
    for (const type of ["pointerup", "pointercancel"] as const)
      addEventListener(type, this.onPointerUp);
    addEventListener("blur", this.onBlur);
    addEventListener("keydown", this.onKeyDown);
  }

  /** 비둘기와 아바타를 받아 첫 화면을 세운다 */
  async open() {
    try {
      const actor = await fetchCast({
        bundle: BUNDLE,
        models: MODELS,
        locks: () => this.host.locks(),
        onProp: (_key, scene) => this.world.flock.hatch(scene),
        onProgress: (ratio) => this.host.onProgress(ratio),
        isStopped: () => this.stopped,
      });
      if (!actor) return;
      const hero = new Hero(actor);
      this.hero = hero;
      this.world.root.add(hero.root, hero.cone);
      this.restart();
      this.last = performance.now();
      this.raf = requestAnimationFrame(this.tick);
      this.host.onProgress(1);
    } catch (err) {
      console.error("one-scoop", err);
      if (!this.stopped) this.host.onFail();
    }
  }

  /** 한 번 더: 빈 콘부터 */
  playAgain() {
    this.hud.clear();
    this.hud.setGoalShown(true);
    this.hud.frame.setClock(0);
    this.hud.frame.showTip(true);
    this.restart();
  }

  /** 박스를 닫고 계속 논다: 깬 탑 위에 목표 없이 */
  keepPlaying() {
    this.hud.clear();
    this.hud.setGoalShown(false);
    this.hud.frame.setClock(null);
    this.wonFor = null;
    keepStacking(this.tower);
    this.world.tower.uncrown();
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
    removeEventListener("blur", this.onBlur);
    removeEventListener("keydown", this.onKeyDown);
    this.hud.dispose();
    this.sounds.dispose();
    this.hero?.dispose();
    this.world.dispose();
    this.stage.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  // 두 손가락째는 세지 않는다 — 한 손가락 놀이라 같이 닿은 손이 스쿱을 버리지 않게
  private readonly onPointerDown = (e: PointerEvent) => {
    if (e.button !== 0 || this.pointer !== null) return;
    this.pointer = e.pointerId;
    this.wantsDrop = true;
  };
  private readonly onPointerUp = (e: PointerEvent) => {
    if (e.pointerId === this.pointer) this.pointer = null;
  };
  private readonly onBlur = () => {
    this.pointer = null;
  };
  private readonly onKeyDown = (e: KeyboardEvent) => {
    if (!DROP_KEYS.includes(e.code) || !isOnTop(this.canvas) || isForButton(e)) return;
    e.preventDefault();
    if (!e.repeat) this.wantsDrop = true;
  };
  private readonly onMenu = (e: Event) => e.preventDefault();

  private readonly tick = (now: number) => {
    if (this.stopped) return;
    this.raf = requestAnimationFrame(this.tick);
    const elapsed = (now - this.last) / 1000;
    this.last = now;
    const dt = Math.min(MAX_STEP, elapsed);
    this.update(dt);
    this.draw(dt);
  };

  private restart() {
    this.tower = newTower();
    this.startedAt = null;
    this.feast = { seconds: 0, spilled: 0, best: 0 };
    this.wonFor = null;
    this.isEndingShown = false;
    this.isFinished = false;
    this.peek = 0;
    this.wantsDrop = false;
    this.hasFeltWind = false;
    this.isSchooled = this.host.best() !== undefined;
    this.world.reset(this.tower);
    this.hud.setCount(0, false);
    const shot = this.shot();
    this.stage.jump(shot);
  }

  private update(dt: number) {
    this.peek -= dt;
    const events = stepTower(this.tower, this.wantsDrop, dt);
    this.wantsDrop = false;
    for (const event of events) this.react(event);
    if (this.startedAt !== null) {
      const seconds = (performance.now() - this.startedAt) / 1000;
      this.hud.frame.setClock(seconds);
    }
    if (this.wonFor !== null) {
      this.wonFor += dt;
      this.end(this.wonFor);
    }
    const isLearning = this.tower.goal !== null && this.tower.layers.length < LEARNED;
    this.hud.frame.showTip(isLearning);
  }

  private draw(dt: number) {
    const { hero, stage, tower, world } = this;
    if (!hero) return;
    const danger = dangerOf(tower),
      isTeetering = tower.mode === "teeter";
    const reach = topX(tower) * 1.6,
      held = Math.min(1, reach),
      lean = Math.max(-1, held);
    const worry = (danger - 0.45) * 1.6,
      panic = isTeetering ? 1 : Math.max(0, worry);
    const isWon = tower.mode === "done";
    hero.update({ dt, lean, panic, isWon, hasHat: world.spills.hasHat });
    const shot = this.shot();
    stage.follow(shot, dt);
    world.update(tower, { camera: stage.camera, headX: hero.headX, view: stage.viewHeight }, dt);
    this.pointOut();
    // 말은 꼭대기 스쿱의 오른쪽 위에 붙는다(멀리 빠지면 그만큼 다가붙는다)
    const top = world.topOf(tower);
    top.x += 0.3;
    top.y += 0.1;
    const at = stage.project(top);
    this.hud.update(at);
    const isLensOn = (stage.isShort || stage.bottom > HERO_HIDDEN) && !shot.isWide;
    stage.render(hero.root, isLensOn, dt);
  }

  // 쏟아지는 순간과 깬 순간에는 아래의 아바타까지 쭉 빠진다
  private shot(): Shot {
    const { tower } = this;
    // 움직임 줄이기에서는 쏟아질 때 빠지지 않는다(구석의 창이 아래를 비춘다)
    const isShown = tower.mode !== "play" || this.peek > 0,
      isWide = tower.mode === "done" || (isShown && !REDUCED_MOTION);
    const rate = tower.mode === "done" ? 2.1 : isWide ? 5 : 3.6;
    return { topX: topX(tower), topY: this.world.tower.topY(tower), isWide, rate };
  }

  private react(event: TowerEvent) {
    const { sounds, tower, world } = this;
    const pitch = randomPitch();
    if (event.type === "drop") {
      if (this.startedAt === null && tower.goal !== null) {
        this.startedAt = performance.now();
        this.host.onRound();
      }
      const dropped = tower.nextId - 1;
      world.tower.release(dropped);
      world.disher.snick();
      sounds.play("drop", pitch);
    }
    if (event.type === "early") {
      world.disher.snick();
      world.poke(tower);
      this.hud.nudge();
    }
    if (event.type === "land") this.landed(event.isSnap, event.combo);
    if (event.type === "miss") {
      sounds.play("slip", pitch);
      this.shout("MISS");
      this.pour([event.id, ...event.lost], event.side);
      this.hud.setCount(tower.layers.length, false);
      this.shake(0.4);
      if (event.lost.length > 0) {
        this.peek = PEEK_SPILL;
        buzz(BUZZ_SPILL);
      }
    }
    if (event.type === "warn") {
      const urgency = tower.mode === "teeter" ? 1.15 : 0.95;
      sounds.play("wobble", urgency);
      if (tower.mode === "teeter") this.shout("!!!", TEETER_SHOUT);
      else this.shout("!");
    }
    if (event.type === "topple") {
      this.pour(event.lost, event.side);
      this.hud.setCount(tower.layers.length, false);
      this.shake(0.6);
      buzz(BUZZ_SPILL);
    }
    if (event.type === "bird") {
      world.flock.land(event.side);
      sounds.play("coo");
    }
    if (event.type === "shoo") {
      world.flock.shoo();
      sounds.play("coo", 1.35);
    }
    if (event.type === "gust") {
      sounds.play("wind", pitch);
      // 소리를 꺼도 알게: 처음 부는 바람은 말로도 알린다(그 뒤로는 흰 줄이 보인다)
      if (!this.hasFeltWind) this.shout("WIND!", TEETER_SHOUT);
      this.hasFeltWind = true;
    }
    if (event.type === "clear") this.clear();
  }

  private landed(isSnap: boolean, combo: number) {
    const { sounds, tower, world } = this;
    const pitch = randomPitch();
    sounds.play("plop", pitch);
    world.land(tower, isSnap, combo);
    const weight = isSnap ? 0.7 : 1;
    this.hero?.bear(weight);
    this.hud.setCount(tower.layers.length, true);
    if (tower.layers.length === HALF_WAY && !REDUCED_MOTION) this.peek = PEEK_HALF;
    this.feast.best = Math.max(this.feast.best, combo);
    if (!isSnap) return;
    const step = SCALE[Math.min(combo, SCALE.length) - 1];
    const note = 2 ** (step / 12) * 0.75;
    sounds.play("snap", note);
    this.shake(0.16);
    buzz(BUZZ_SNAP);
    // 딱을 이으면 다음 스쿱이 빨리 온다는 것을 처음 한 번만 말로 알린다
    if (combo === QUICK_SHOUT) this.shout(`PERFECT ×${combo} · SPEED UP`);
    else if (combo >= 2) this.shout(`PERFECT ×${combo}`);
    else this.shout("PERFECT!");
  }

  // 흘린 스쿱: 첫 번째는 아바타의 머리로, 나머지는 바닥으로
  private pour(ids: readonly number[], side: number) {
    const { world } = this;
    const canHat = !world.spills.hasHat;
    ids.forEach((id, i) => {
      const body = world.tower.take(id);
      if (body) world.spills.pour(body, side, i, canHat && i === 0);
    });
  }

  // 처음 온 사람에게 그림으로: 스쿠퍼 아래 점선, 떨어질 자리의 고리, 놓을 때 톡 누르는 손가락
  private pointOut() {
    const { stage, tower, world } = this;
    const isGuided =
      !this.isSchooled &&
      tower.goal !== null &&
      tower.mode === "play" &&
      tower.layers.length < GUIDED;
    if (!isGuided) {
      this.hud.guide(null);
      return;
    }
    const top = world.topOf(tower),
      to = stage.project(top);
    top.x += SCOOP_RADIUS;
    const edge = stage.project(top),
      held = world.heldAt(tower),
      from = stage.project(held);
    const away = scooperX(tower) - topX(tower),
      isHeld = isReady(tower),
      isNow = isHeld && Math.abs(away) <= GUIDE_NOW,
      radius = edge.x - to.x;
    this.hud.guide({ from, to, radius, isHeld, isNow });
  }

  private shout(text: string, ms?: number) {
    this.hud.shout(text, ms);
  }

  private shake(power: number) {
    if (!REDUCED_MOTION) this.stage.bump(power);
  }

  private clear() {
    const now = performance.now(),
      elapsed = now - (this.startedAt ?? now);
    this.startedAt = null;
    this.feast.seconds = recordSeconds(elapsed);
    this.feast.spilled = this.tower.spilled;
    // 틀이 이번 기록을 적기(onClear) 전의 최고와 견준다
    this.record = this.host.best();
    buzz(BUZZ_CLEAR);
    // 내 최고를 깼으면 탑이 다 보이는 동안 먼저 알린다(끝 화면의 한 줄은 그 뒤)
    if (this.record !== undefined && this.feast.seconds < this.record)
      this.shout("NEW RECORD!", RECORD_SHOUT);
    this.hud.frame.setClock(this.feast.seconds);
    this.host.onClear({ seconds: this.feast.seconds });
    this.sounds.play("win");
    this.world.celebrate(this.tower);
    this.wonFor = 0;
  }

  private end(seconds: number) {
    if (!this.isEndingShown && seconds > ENDING_AFTER) {
      this.isEndingShown = true;
      const note = tallyLine({ misses: this.feast.spilled, combo: this.feast.best }),
        line = recordLine(this.feast.seconds, this.record) ?? "";
      this.hud.showEnding(note, this.feast.seconds, line);
    }
    if (this.isFinished || seconds < ENDING_AFTER + ENDING_SECONDS) return;
    this.isFinished = true;
    this.host.onFinished();
  }
}

// 같은 소리가 되풀이되지 않게 높이를 조금씩 흔든다
function randomPitch(): number {
  return 0.93 + Math.random() * 0.17;
}

/* ─── 내부 ─────────────────────────── */

// 새 판: 스쿠퍼의 움직임이 판마다 다르다
function newTower(): Tower {
  const plan = drawPlan(Math.random);
  return startTower(ONE_SCOOP_GOAL.count, plan);
}
