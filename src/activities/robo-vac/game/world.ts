import * as THREE from "three";

import type { GameHost } from "@/activities/game";
import { fetchCast } from "@/lib/game-kit/fetch";
import { Sounds } from "@/lib/game-kit/sound";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import type { SoundKey } from "./assets";
import { BUNDLE, MODELS, SOUNDS } from "./assets";
import type { WordKey } from "./bits";
import { Bits } from "./bits";
import { Bot, GULP_SECONDS } from "./bot";
import { Cat } from "./cat";
import { Den, PERCH, SEAT_X, SEAT_Z } from "./den";
import { toScreen, worldX, worldZ } from "./fit";
import { Lounger } from "./lounger";
import type { Dir } from "./room";
import { COLS, ROWS, xOf, yOf } from "./room";
import { PREVIEW_AT, WAVES } from "./rules";
import type { Run, RunEvent } from "./run";
import { comingDust } from "./run";
import { Stage } from "./stage";
import type { View, ViewFrame } from "./view";

// 3D 무대: 거실(den)·청소기(bot)·바닥의 작은 것들(bits)·고양이(cat)·소파의 사람(lounger)을 한 장면에 세우고,
// 판정에서 일어난 일을 몸짓과 소리로 옮긴다. 판정은 건드리지 않는다

/** 먼지를 이 시간(초) 안에 이어 먹으면 연달아 먹은 것이다 */
const STREAK_GAP = 0.9;
/** 연달아 이만큼 먹을 때마다 소파의 사람이 좋아한다 */
const STREAK_CHEER = 4;
/** 박았을 때·양말·공에 화면이 흔들리는 세기 */
const SHAKES: Readonly<Record<WordKey, number>> = { bonk: 0.6, sock: 0.9, bump: 0.4, nap: 0 };
/** 잠든 동안 "z" 가 떠오르는 간격(초) */
const SNORE_EVERY = 0.5;

/** 내 아바타를 받아 무대를 세운다. 받는 사이에 게임이 멈췄으면 null, 못 받으면 던진다 */
export async function openWorld(
  canvas: HTMLCanvasElement,
  host: GameHost,
  isStopped: () => boolean,
): Promise<View | null> {
  const actor = await fetchCast({
    bundle: BUNDLE,
    models: MODELS,
    locks: () => host.locks(),
    onProp: () => {},
    onProgress: (ratio) => host.onProgress(ratio),
    isStopped,
  });
  if (!actor) return null;
  const lounger = new Lounger(actor);
  return new World(canvas, lounger);
}

class World implements View {
  private readonly stage: Stage;
  private readonly den = new Den();
  private readonly bot = new Bot();
  private readonly ghost = new Bot(true);
  private readonly bits = new Bits();
  private readonly cat = new Cat();
  private readonly sounds = new Sounds(SOUNDS);
  private readonly spot = new THREE.Vector3();
  private readonly back = new THREE.Vector3();
  private readonly sofa = new THREE.Vector3();
  private snoreIn = 0;
  private isBotSnoring = false;
  private time = 0;
  private waveAge = 0;
  private ballAge = 0;
  private gulpAge = 9;
  private sinceEat = 9;
  private streak = 0;
  private wasPushing = false;

  constructor(
    canvas: HTMLCanvasElement,
    private readonly lounger: Lounger,
  ) {
    this.stage = new Stage(canvas);
    this.den.lounge.add(lounger.root);
    this.stage.scene.add(this.den.root, this.bits.root, this.bot.root, this.ghost.root);
    this.stage.scene.add(this.cat.root);
    this.resize();
  }

  get isTurned(): boolean {
    return this.stage.isTurned;
  }

  setMuted(isMuted: boolean) {
    this.sounds.setMuted(isMuted);
  }

  resize() {
    this.stage.resize((isTurned) => this.mustSee(isTurned));
    const { lounge } = this.den,
      perch = this.spot.set(...PERCH).applyMatrix4(lounge.matrixWorld);
    this.cat.sitAt(perch, lounge.rotation.y);
    this.sofa.set(SEAT_X + 1.2, 2.6, SEAT_Z).applyMatrix4(lounge.matrixWorld);
  }

  deal(run: Run) {
    this.den.furnish(run.layout.room);
    this.bits.clear();
    this.cat.goHome(true);
    this.waveAge = 0;
    this.streak = 0;
  }

  pushed(dir: Dir, isHeld: boolean) {
    this.bits.aimAt(dir, isHeld);
    this.lounger.point(toScreen(dir, this.isTurned));
    this.sounds.play("go");
  }

  react(event: RunEvent, run: Run) {
    if (event.type === "eat") this.ate(event.cell);
    if (event.type === "go") this.bits.settle(event.dir, "taken");
    if (event.type === "drop") this.bits.settle(event.dir, "dropped");
    if (event.type === "bonk") this.thud("bonk", "bonk", run);
    if (event.type === "sock") this.thud("sock", "sock", run);
    if (event.type === "bump") this.thud("bump", "bump", run);
    // 벽이 답했다 — 화살표는 내린다(다시 밀어야 간다)
    if (event.type === "bonk" || event.type === "wall") this.bits.dropAim();
    if (event.type === "ball") {
      this.ballAge = 0;
      this.cat.notice();
    }
    if (event.type === "wave") this.newWave(event.wave);
    if (event.type === "clear") {
      this.bits.dropAim();
      if (!REDUCED_MOTION) this.bits.shine();
      this.lounger.cheer();
      this.sounds.play("win");
    }
  }

  draw(frame: ViewFrame) {
    const { dt, run, demo } = frame;
    this.time += dt;
    this.waveAge += dt;
    this.ballAge += dt;
    this.gulpAge += dt;
    this.sinceEat += dt;
    if (this.sinceEat > STREAK_GAP) this.streak = 0;
    const x = worldX(frame.robotX),
      z = worldZ(frame.robotY),
      swing = Math.min(1, this.gulpAge / GULP_SECONDS) * Math.PI,
      isTurbo = run.wave === WAVES - 1 && !run.isCleared;
    this.bot.update({
      dt,
      time: this.time,
      x,
      z,
      facing: run.facing,
      gulp: Math.sin(swing),
      isStunned: run.stunMs > 0 && !run.isCleared,
      isTurbo,
      sleep: frame.sleep,
    });
    this.ghost.fade(demo?.isMoving ? demo.fade : 0);
    if (demo)
      this.ghost.update({
        dt,
        time: this.time,
        x: worldX(demo.x),
        z: worldZ(demo.y),
        facing: demo.heading,
        gulp: demo.gulp,
        isStunned: false,
        isTurbo: false,
        sleep: 0,
      });
    const isPushing = demo?.isPushing ?? false;
    if (demo && isPushing && !this.wasPushing)
      this.lounger.point(toScreen(demo.pushed, this.isTurned));
    this.wasPushing = isPushing;
    const coming = run.dust.size <= PREVIEW_AT && !run.isCleared ? comingDust(run) : [];
    this.bits.update({
      dt,
      time: this.time,
      dust: run.dust,
      hidden: demo?.eaten ?? null,
      coming,
      socks: run.socks,
      falling: run.falling,
      ball: run.ball,
      waveAge: this.waveAge,
      ballAge: this.ballAge,
      botX: demo ? worldX(demo.x) : x,
      botZ: demo ? worldZ(demo.y) : z,
      hint: demo ? demo.aim : frame.hint,
    });
    this.lounger.update(dt, isTurbo, frame.sleep);
    this.back.set(x, 0.3, z);
    this.cat.update(dt, this.time, this.back, this.bot.root.rotation.y, frame.sleep);
    this.snore(dt, frame.sleep, x, z);
    this.stage.update(dt, frame.zoom, this.sofa);
    this.stage.render();
  }

  screenOf(x: number, y: number): { x: number; y: number } {
    this.spot.set(worldX(x), 0.2, worldZ(y));
    return this.stage.project(this.spot);
  }

  dispose() {
    this.sounds.dispose();
    this.lounger.dispose();
    for (const part of [this.den, this.bot, this.ghost, this.bits, this.cat]) part.dispose();
    this.stage.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  // 화면에 다 들어와야 하는 점들: 방의 네 귀와 소파에 앉은 사람의 머리 위
  private mustSee(isTurned: boolean): THREE.Vector3[] {
    this.den.turn(isTurned);
    const halfX = COLS / 2 + 0.3,
      halfZ = ROWS / 2 + 0.3,
      points = [
        new THREE.Vector3(-halfX, 0, -halfZ),
        new THREE.Vector3(halfX, 0, -halfZ),
        new THREE.Vector3(-halfX, 0, halfZ),
        new THREE.Vector3(halfX, 0, halfZ),
      ];
    for (const side of [-2.2, 2.2]) {
      const head = new THREE.Vector3(SEAT_X + side, 5.9, SEAT_Z);
      points.push(head.applyMatrix4(this.den.lounge.matrixWorld));
    }
    return points;
  }

  // 잠든 청소기와 소파의 사람 위로 "z" 가 번갈아 떠오른다
  private snore(dt: number, sleep: number, x: number, z: number) {
    this.snoreIn = sleep < 1 ? 0 : this.snoreIn - dt;
    if (sleep < 1 || this.snoreIn > 0) return;
    this.snoreIn = SNORE_EVERY;
    this.isBotSnoring = !this.isBotSnoring;
    if (this.isBotSnoring) this.bits.say("nap", x, z, 1.4);
    else this.bits.say("nap", this.sofa.x - 2.6, this.sofa.z + 0.6, this.sofa.y + 1.6);
  }

  private ate(cell: number) {
    this.bits.suck(cell);
    this.gulpAge = 0;
    this.streak = this.sinceEat <= STREAK_GAP ? this.streak + 1 : 1;
    this.sinceEat = 0;
    // 연달아 먹을수록 소리가 높아진다
    const climb = Math.min(this.streak, 10) * 0.06;
    this.sounds.play("eat", 1 + climb);
    if (this.streak % STREAK_CHEER === 0) this.lounger.cheer();
  }

  private thud(word: WordKey, sound: SoundKey, run: Run) {
    this.streak = 0;
    this.bits.say(word, worldX(xOf(run.at)), worldZ(yOf(run.at)));
    this.stage.bump(SHAKES[word]);
    this.lounger.ouch();
    this.sounds.play(sound);
  }

  // 묶음이 새로 떨어졌다. 마지막 묶음(터보)에는 고양이가 청소기에 올라타고, 끝없는 판이 앞 묶음으로 돌아가면 내린다
  private newWave(wave: number) {
    this.waveAge = 0;
    const isTurbo = wave === WAVES - 1;
    if (isTurbo) this.cat.hopOn();
    if (!isTurbo) this.cat.goHome(false);
    this.sounds.play(isTurbo ? "turbo" : "tick");
  }
}
