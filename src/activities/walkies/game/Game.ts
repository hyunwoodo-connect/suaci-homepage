import * as THREE from "three";

import type { GameHost } from "@/activities/game";
import { ease } from "@/lib/avatar/motion";
import { fetchCast } from "@/lib/game-kit/fetch";
import { recordSeconds } from "@/lib/game-kit/frame";
import { Sounds } from "@/lib/game-kit/sound";
import { recordLine, recordText } from "@/lib/game-labels";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import { WALKIES_GOAL } from "../goal";
import type { Phase } from "./acting";
import { actOf, isStanding, shotOf } from "./acting";
import { BUNDLE, MODELS, SOUNDS } from "./assets";
import { createWorldUniforms } from "./bend";
import { Bits } from "./bits";
import { Controls } from "./controls";
import type { Thing } from "./course";
import { LESSON_END } from "./course";
import { buzz } from "./device";
import { Dog } from "./dog";
import * as FX from "./effects";
import { waitingLine, walkNote } from "./farewell";
import { Ground } from "./ground";
import { planDog } from "./guide";
import { Hero } from "./hero";
import { Hud } from "./hud";
import { Leash } from "./leash";
import { countDown, wave } from "./motion";
import { DOG_LEAD, laneX, sectionAt } from "./rules";
import type { Run, RunEvent } from "./run";
import { DOWN_SECONDS, coastRun, comboRatio, command, fillCourse, startRun } from "./run";
import { stepRun, sweepAhead } from "./run";
import { Scenery } from "./scenery";
import { Sky } from "./sky";
import { Stage } from "./stage";
import type { Move } from "./swipe";
import { RoadThings } from "./things";

// 게임의 진행: 받기 → 강아지가 돌아보며 기다림 → 첫 손길에 튀어 나감(시계 시작) → 달리고 넘어지고 줍기 → 공 스무 개 → 끝 화면.
// 판정은 run, 그리기는 나머지가 한다. 여기서는 일이 일어난 순서대로 그들을 부른다

/** 끝 화면이 뜨기까지와 떠 있는 시간(초) */
const ENDING_AFTER = 2.1,
  ENDING_SECONDS = 2.4;
/** 한 프레임은 길어도 이만큼(초) — 다른 탭에 다녀와도 길을 건너뛰지 않게 */
const MAX_STEP = 0.05;
/** 연속으로 주울 때 소리가 한 칸씩 오르는 음(장음계, 반음 수) */
const SCALE: readonly number[] = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16];
/** 다 모으고 카메라를 보는 쪽(라디안) */
const POSE_FACING = REDUCED_MOTION ? 0.42 : 2.15;
/** 다 모으면 앞을 이만큼 비운다(m) — 카메라가 앞에 선다 */
const FINALE_ROOM = 20,
  FINALE_NEAR = 11;
/** 줄을 바꿀 때 카메라가 따라가는 만큼(1 이면 사람이 늘 가운데) */
const TRACK = 0.62;
/** 넘어진 순간 화면이 멎는 시간(초), 다 모은 순간 잠깐 느려지는 시간(초)과 그 빠르기 */
const [HITSTOP, SLOW_SECONDS, SLOW_PACE] = [0.07, 0.3, 0.35];

/** 산책 갈 사람? */
export class Game {
  private readonly world = createWorldUniforms();
  private readonly stage: Stage;
  private readonly scenery = new Scenery(this.world);
  private readonly ground = new Ground(this.world);
  private readonly things = new RoadThings(this.world);
  private readonly sky = new Sky();
  private readonly bits = new Bits();
  private readonly dog = new Dog();
  private readonly leash = new Leash(this.world);
  private readonly sounds = new Sounds(SOUNDS);
  private readonly hud: Hud;
  private readonly controls: Controls;
  private readonly sizer: ResizeObserver;
  private hero: Hero | null = null;
  private run: Run = startRun(Math.random, WALKIES_GOAL.count);
  private phase: Phase = "ready";
  /** 이 상태로 지난 시간(초) */
  private phaseTime = 0;
  private startedAt: number | null = null;
  private clearSeconds = 0;
  private isEndingShown = false;
  private isFinished = false;
  private dogX = 0;
  private puffAt = 0;
  private line = "";
  /** 이번 판 전의 내 최고 기록(초) */
  private best: number | undefined;
  private hold = 0;
  private raf = 0;
  private last = 0;
  private stopped = false;
  private readonly mouth = new THREE.Vector3();
  private lead = DOG_LEAD;
  private heroSway = -0.35;

  constructor(
    canvas: HTMLCanvasElement,
    private readonly host: GameHost,
  ) {
    this.stage = new Stage(canvas, this.world);
    const { scenery, things, sky, bits, dog } = this;
    this.stage.scene.add(sky.root, this.ground.mesh, scenery.root, things.root);
    this.stage.scene.add(bits.root, dog.root, this.leash.mesh);
    const parent = canvas.parentElement ?? document.body;
    this.hud = new Hud(parent, this.sounds.isMuted, {
      onLeave: () => host.onLeave(),
      onMute: (isMuted) => this.sounds.setMuted(isMuted),
    });
    this.controls = new Controls(
      canvas,
      () => this.begin(),
      (move) => this.obey(move),
      () => this.poke(),
    );
    this.sizer = new ResizeObserver(() => {
      this.stage.resize();
      if (this.hero) this.stage.render();
    });
    this.sizer.observe(canvas);
  }

  /** 강아지와 아바타를 받아 출발선에 세운다 */
  async open() {
    try {
      const actor = await fetchCast({
        bundle: BUNDLE,
        models: MODELS,
        locks: () => this.host.locks(),
        onProp: (_key, scene) => this.dog.adopt(scene),
        onProgress: (ratio) => this.host.onProgress(ratio),
        isStopped: () => this.stopped,
      });
      if (!actor) return;
      const hero = new Hero(actor);
      this.hero = hero;
      this.stage.scene.add(hero.root);
      this.setOut(WALKIES_GOAL.count);
      this.update(0.016);
      this.stage.render();
      this.last = performance.now();
      this.raf = requestAnimationFrame(this.tick);
      this.host.onProgress(1);
    } catch (err) {
      console.error("walkies", err);
      if (!this.stopped) this.host.onFail();
    }
  }

  /** 한 번 더: 공 없이 처음부터 */
  playAgain() {
    this.hud.clear();
    this.setOut(WALKIES_GOAL.count);
  }

  /** 박스를 닫고 계속 논다: 그 자리에서 이어 달린다 */
  keepPlaying() {
    this.hud.clear();
    this.run.goal = null;
    this.run.grace = 1.5;
    this.hud.setBalls(this.run.balls, null);
    this.hud.frame.setClock(null);
    this.go("play");
  }

  /** 멈추고 만든 것을 모두 치운다 */
  stop() {
    this.stopped = true;
    cancelAnimationFrame(this.raf);
    this.sizer.disconnect();
    this.controls.dispose();
    this.hud.dispose();
    this.sounds.dispose();
    this.hero?.dispose();
    const { dog, leash, bits, sky, things, scenery, ground, stage } = this;
    for (const it of [dog, leash, bits, sky, things, scenery, ground, stage]) it.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  private readonly tick = (now: number) => {
    if (this.stopped) return;
    this.raf = requestAnimationFrame(this.tick);
    // 첫 프레임의 시각은 기다리던 사이에 찍혀 last 보다 이를 수 있다
    const waited = now - this.last,
      elapsed = Math.max(0, waited) / 1000;
    this.last = now;
    const dt = Math.min(MAX_STEP, elapsed);
    this.hold = countDown(this.hold, elapsed);
    if (this.hold === 0) this.update(dt);
    this.stage.render();
  };

  private go(phase: Phase) {
    this.phase = phase;
    this.phaseTime = 0;
    this.isEndingShown = false;
    this.isFinished = false;
  }

  // 새 길을 깔고 출발선에 선다
  private setOut(goal: number) {
    const isNew = this.host.best() === undefined;
    this.run = startRun(Math.random, goal, isNew);
    this.startedAt = null;
    this.hud.coach.reset(isNew);
    this.dogX = 0.8;
    this.heroSway = -0.35;
    this.things.reset();
    this.scenery.reset();
    this.dog.reset();
    this.stage.jumpTo("wait", 0);
    const laid = fillCourse(this.run);
    for (const event of laid) this.react(event);
    this.hud.setBalls(0, goal);
    this.hud.pop(false, 0);
    this.hud.frame.setClock(0);
    this.hud.frame.showTip(true);
    this.go("ready");
  }

  // 첫 손길: 강아지가 튀어 나가고 시계가 돈다
  private begin() {
    if (this.phase !== "ready" || !this.hero) return;
    this.startedAt = performance.now();
    this.host.onRound();
    this.go("play");
    this.sounds.play("bark", 1.05);
    this.leash.tug(1);
    this.stage.bump(0.6);
    this.puff(FX.LAUNCH, 0);
  }

  private obey(move: Move) {
    if (this.phase !== "play") return;
    const events = command(this.run, move);
    for (const event of events) this.react(event);
  }

  // 밀지 않고 톡 치기만 했다: 강아지가 줄을 한 번 당기고, 손 그림이 지금 할 손짓을 보여 준다
  private poke() {
    if (this.phase !== "play" || this.phaseTime < 0.4 || this.run.down > 0) return;
    this.hud.coach.poke(this.run);
    this.leash.tug(0.35);
    this.sounds.play("dash", 1.4);
  }

  private update(frame: number) {
    const { hero, run } = this;
    if (!hero) return;
    this.phaseTime += frame;
    const isSlow = this.phase === "ending" && this.phaseTime < SLOW_SECONDS && !REDUCED_MOTION,
      dt = isSlow ? frame * SLOW_PACE : frame;
    this.world.uTime.value += dt;
    const before = run.s;
    if (this.phase === "play") {
      const events = stepRun(run, dt);
      for (const event of events) this.react(event);
    } else if (this.phase === "ending") coastRun(run, dt);
    if (this.startedAt !== null) {
      const seconds = (performance.now() - this.startedAt) / 1000;
      this.hud.frame.setClock(seconds);
    }
    if (this.phase === "ending") this.end();
    const moved = run.s - before;
    this.paint(hero, moved, dt);
  }

  private react(event: RunEvent) {
    const { sounds, things, stage, run } = this;
    const rate = 0.93 + Math.random() * 0.14;
    switch (event.type) {
      case "spawn":
        things.place(event.thing);
        break;
      case "gone":
        things.remove(event.thing);
        break;
      case "ball":
        this.gain(event.thing, event.combo);
        break;
      case "bone":
        things.remove(event.thing);
        sounds.play("turbo");
        sounds.play("bark", 1.25);
        this.burst(event.thing, 0.9, FX.TREAT);
        this.leash.tug(1);
        stage.bump(0.5);
        break;
      case "smash":
        things.knock(event.thing, 2);
        sounds.play("smash", rate);
        this.burst(event.thing, 0.7, FX.SPLINTER);
        stage.bump(0.45);
        break;
      case "hit":
        this.tumble(event.thing, event.lost);
        break;
      case "up":
      case "yank":
        sounds.play("bark", rate);
        this.leash.tug(1);
        this.puff(FX.LAUNCH, 0);
        break;
      case "pigeons":
        things.scatter(event.thing);
        sounds.play("flap", rate);
        this.burst(event.thing, 0.5, FX.FEATHER);
        break;
      case "splash":
        sounds.play("splash", rate);
        this.puff(FX.SPLASH, 0.1);
        break;
      case "lane":
        sounds.play("dash", rate);
        this.leash.tug(0.45);
        this.puff(FX.SKID, 0.08);
        break;
      case "jump":
        sounds.play("jump", rate);
        this.puff(FX.SKID, 0.08);
        break;
      case "duck":
        sounds.play("dash", 0.7);
        this.puff(FX.SKID, 0.08);
        break;
      case "land":
        this.hero?.land();
        this.puff(FX.LAND, 0.08);
        break;
      case "turboEnd":
        this.leash.tug(0.6);
        break;
      case "clear":
        this.finish(run);
        break;
    }
  }

  private gain(thing: Thing, combo: number) {
    this.things.remove(thing);
    const step = Math.min(SCALE.length, combo) - 1;
    const pitch = 0.84 * 2 ** (SCALE[step] / 12);
    this.sounds.play("ball", pitch);
    this.burst(thing, thing.y, FX.POP);
    this.hud.setBalls(this.run.balls, this.run.goal);
    const pace = comboRatio(combo);
    this.hud.pop(true, pace);
    buzz(8);
  }

  private tumble(thing: Thing, lost: number) {
    this.things.knock(thing, 0.8);
    this.sounds.play("fall");
    this.stage.bump(1);
    this.leash.tug(1);
    this.puff(FX.CRASH, 0.4);
    if (lost > 0) this.puff({ ...FX.DROPPED, count: lost }, 0.8);
    this.hud.setBalls(this.run.balls, this.run.goal);
    this.hud.pop(false, 0);
    this.line = waitingLine(this.run.hits);
    buzz(30);
    if (!REDUCED_MOTION) this.hold = HITSTOP;
  }

  /** 사람의 발치에서 */
  private puff(burst: FX.Burst, y: number) {
    const { x, s, y: height } = this.run;
    // 먼지도 얼마쯤 같이 딸려 온다 — 제자리에 두면 눈 깜빡할 새 화면 밖이다
    const forward = this.run.speed * 0.7;
    const atX = x + this.heroSway,
      atY = height + y,
      atZ = 0.1 - s;
    this.bits.burst(atX, atY, atZ, { ...burst, forward });
  }

  private burst(thing: Thing, y: number, burst: FX.Burst) {
    const x = laneX(thing.lane);
    this.bits.burst(x, y, -thing.s, burst);
  }

  private finish(run: Run) {
    const started = this.startedAt ?? performance.now();
    const elapsed = performance.now() - started;
    this.startedAt = null;
    this.clearSeconds = recordSeconds(elapsed);
    // 알리기 전에 읽는다 — 알리고 나면 이번 기록이 곧 최고다
    this.best = this.host.best();
    this.hud.frame.setClock(this.clearSeconds);
    this.hud.frame.showTip(false);
    this.host.onClear({ seconds: this.clearSeconds });
    this.go("ending");
    // 길 가운데로 모여 선다
    run.lane = 1;
    const swept = sweepAhead(run, FINALE_ROOM);
    for (const thing of swept) {
      // 앞에 와 서는 카메라와 사람 사이의 것은 날리지 않고 터뜨린다 — 날아가며 화면을 가린다
      const isSolid = thing.kind !== "ball" && thing.kind !== "puddle",
        isNear = thing.s - run.s < FINALE_NEAR && !REDUCED_MOTION;
      if (thing.kind === "pigeons") this.things.scatter(thing);
      else if (!isSolid || isNear) this.things.remove(thing);
      else this.things.knock(thing, 1.6);
      if (isSolid && isNear && thing.kind !== "pigeons") this.burst(thing, 0.7, FX.SPLINTER);
    }
    this.sounds.play("win");
    const confettiZ = -run.s - 1.5;
    this.bits.burst(run.x, 1.6, confettiZ, FX.CONFETTI);
  }

  private end() {
    if (!this.isEndingShown && this.phaseTime > ENDING_AFTER) {
      this.isEndingShown = true;
      const { s: meters, hits } = this.run;
      const note = walkNote({ seconds: this.clearSeconds, meters, hits }),
        title = recordText(this.clearSeconds),
        line = recordLine(this.clearSeconds, this.best) ?? "";
      this.hud.frame.showEnding(note, title, undefined, line);
      this.sounds.play("bark", 0.95);
    }
    if (this.isFinished || this.phaseTime < ENDING_AFTER + ENDING_SECONDS) return;
    this.isFinished = true;
    this.host.onFinished();
  }

  // 판정의 결과를 화면으로
  private paint(hero: Hero, moved: number, dt: number) {
    const { run, dog, world, phase } = this;
    const isTurbo = run.turbo > 0,
      isDown = run.down > 0,
      isHeld = phase === "play" && isStanding(run),
      isWaiting = phase === "ready" || isDown || isHeld || (phase === "ending" && run.speed < 1.6);
    const time = world.uTime.value;
    // 강아지와 사람이 서로 반대로 흔들려 한 줄로 겹치지 않는다
    const weave = phase === "play" && !isDown ? wave(time, 1.25) : 0;
    // 기다릴 때는 옆으로 비켜서서 사람 어깨 너머로 얼굴을 보인다
    const away = run.lane === 2 ? -1 : 1;
    const step = isWaiting ? 0.8 * away : (isTurbo ? -0.45 : -0.4) - weave * 0.14;
    // 달릴 때 사람은 판정의 자리(run.x)에서 거의 벗어나지 않는다 — 보이는 대로 부딪힌다
    const dogWanted = laneX(run.lane) + step,
      aside = isHeld ? 0 : -0.35 * away,
      sway = isWaiting ? aside : (isTurbo ? 0.2 : 0.14) + weave * 0.06;
    this.heroSway += (sway - this.heroSway) * ease(8, dt);
    const heroX = run.x + this.heroSway;
    this.dogX += (dogWanted - this.dogX) * ease(16, dt);
    const lead = isWaiting ? DOG_LEAD - 0.7 : DOG_LEAD + (isTurbo ? 0.35 : 0);
    this.lead += (lead - this.lead) * ease(9, dt);
    const dogS = run.s + this.lead;
    const { hop, isLow } = planDog(run, dogS);
    if (hop > 0 && phase === "play") dog.hop(hop);
    // 다 모으면 둘 다 앞으로 돌아온 카메라를 본다
    const isPosing = phase === "ending" && run.speed < 4,
      side = phase === "ending" ? POSE_FACING : 0.42 * away,
      gaze = isWaiting ? side : null,
      facing = isPosing ? POSE_FACING : Math.PI;
    const { dogX } = this;
    dog.update({ dt, moved, s: dogS, x: dogX, gaze, isTurbo, isLow });

    const fallen = isDown ? DOWN_SECONDS - run.down : null;
    const act = actOf(phase, run);
    hero.update({ dt, act, moved, s: run.s, x: heroX, y: run.y, facing, fallen });
    const slack = isWaiting ? 0.8 : act === "drag" ? 0.12 : 0;
    this.leash.update(hero.grip, dog.collar, slack, dt);
    this.kickDust(moved, act);

    this.things.update(dt);
    this.scenery.update(run.s);
    if (phase === "ending") this.scenery.clearNear(this.stage.camera.position);
    const laneAt = laneX(run.lane),
      pace = phase === "play" && !isDown ? comboRatio(run.combo) : 0,
      wind = isTurbo ? 1 : pace * 0.5;
    this.ground.follow(run.x, run.s, laneAt, dt);
    this.bits.update(run.s, run.speed, wind, dt);
    // 오래 서 있으면 강아지가 한 번씩 짖고 줄을 당긴다
    if (this.hud.coach.update(dt, phase, run)) this.react({ type: "up" });
    const shot = shotOf(phase, run),
      gap = laneAt - run.x,
      hurry = gap * 20,
      drift = THREE.MathUtils.clamp(hurry, -8, 8);
    // 서 있을 때는 강아지와 사람을 같이, 달릴 때는 길을 넓게 담는다
    const between = (heroX + dogX) / 2,
      centre = isWaiting ? between : run.x * TRACK;
    this.stage.follow(shot, centre, run.s, drift, dt);
    const { x } = this.stage.camera.position;
    this.sky.follow(x, run.s, dt);
    const isSaying = isDown && run.down < DOWN_SECONDS - 0.4;
    const bubbleX = dogX + 0.3;
    this.mouth.set(bubbleX, 1.25, -dogS);
    const spoken = isSaying ? this.stage.project(this.mouth) : null;
    this.hud.say(this.line, spoken);
    if (phase === "play" && run.goal !== null) this.hud.frame.showTip(run.s < LESSON_END);
  }

  private kickDust(moved: number, act: ReturnType<typeof actOf>) {
    this.puffAt += moved;
    if (this.puffAt < 1.1 || (act !== "drag" && act !== "slide")) return;
    this.puffAt = 0;
    const isOnGrass = sectionAt(this.run.s) === "park";
    const dust = this.run.wet > 0 ? FX.SPRAY : isOnGrass ? FX.PETAL_DUST : FX.DUST;
    this.puff(dust, 0.06);
  }
}
