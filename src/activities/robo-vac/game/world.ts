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
import { Den, PERCH, SEAT_X, SEAT_Z } from "./den";
import { cellX, cellZ, toScreen, worldX, worldZ } from "./fit";
import { Lounger } from "./lounger";
import { Pet } from "./pet";
import type { Props } from "./props";
import { disposeProps } from "./props";
import type { Dir } from "./room";
import { COLS, ROWS } from "./room";
import { PREVIEW_AT, WAVES } from "./rules";
import type { Run, RunEvent } from "./run";
import { comingDust } from "./run";
import { Stage } from "./stage";
import type { View, ViewFrame } from "./view";

// 3D 무대: 거실(den)·청소기(bot)·바닥의 작은 것들(bits)·짝(pet)·소파의 사람(lounger)을 한 장면에 세우고,
// 판정에서 일어난 일을 몸짓과 소리로 옮긴다. 판정은 건드리지 않는다

/** 먼지를 이 시간(초) 안에 이어 먹으면 연달아 먹은 것이다 */
const STREAK_GAP = 0.9;
/** 연달아 이만큼 먹을 때마다 소파의 사람이 좋아한다 */
const STREAK_CHEER = 4;
/** 박았을 때·양말·공에 화면이 흔들리는 세기 */
const SHAKES: Readonly<Record<WordKey, number>> = { bonk: 0.6, sock: 0.9, bump: 0.4, nap: 0 };
/** 끝 장면에서 화면이 다가가는 곳(소파 자리 기준 x): 앉은 사람과 소파의 가운데 사이 */
const SOFA_MIDDLE = SEAT_X + 1.2;
/** 화면에 들어와야 하는 방의 가장자리: 칸 끝에서 앞뒤로, 옆벽 쪽으로 */
const EDGE = 0.3,
  SIDE_EDGE = 0.5;
/** 청소기 등의 높이(양이 올라타는 곳) */
const BOT_BACK = 0.6;
/** 잠든 동안 "z" 가 떠오르는 간격(초) */
const SNORE_EVERY = 0.5;

/** 내 아바타를 받아 무대를 세운다. 받는 사이에 게임이 멈췄으면 null, 못 받으면 던진다 */
export async function openWorld(
  canvas: HTMLCanvasElement,
  host: GameHost,
  isStopped: () => boolean,
): Promise<View | null> {
  const props = new Map<string, THREE.Group>();
  const actor = await fetchCast({
    bundle: BUNDLE,
    models: MODELS,
    locks: () => host.locks(),
    onProp: (key, scene) => void props.set(key, scene),
    onProgress: (ratio) => host.onProgress(ratio),
    isStopped,
  });
  if (!actor) return null;
  const lounger = new Lounger(actor);
  return new World(canvas, lounger, props);
}

class World implements View {
  private readonly stage: Stage;
  private readonly den: Den;
  private readonly bot: Bot;
  private readonly ghost: Bot;
  private readonly bits = new Bits();
  private readonly pet: Pet;
  private readonly sounds = new Sounds(SOUNDS);
  private readonly spot = new THREE.Vector3();
  private readonly back = new THREE.Vector3();
  /** 소파에 앉은 사람의 가슴께와, 누웠을 때 머리 위(세계의 자리) */
  private readonly sofa = new THREE.Vector3();
  private readonly pillow = new THREE.Vector3();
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
    private readonly props: Props,
  ) {
    this.stage = new Stage(canvas);
    this.den = new Den(props);
    this.pet = new Pet(props);
    this.bot = new Bot(props);
    this.ghost = new Bot(props, true);
    this.den.lounge.add(lounger.root);
    this.stage.scene.add(this.den.root, this.bits.root, this.bot.root, this.ghost.root);
    this.stage.scene.add(this.pet.root);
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
    this.pet.sitAt(perch, lounge.rotation.y);
    this.sofa.set(SOFA_MIDDLE, 2.6, SEAT_Z).applyMatrix4(lounge.matrixWorld);
    this.pillow.set(-2.6, 4.4, -1.2).applyMatrix4(lounge.matrixWorld);
  }

  deal(run: Run) {
    this.den.furnish(run.layout.room);
    this.bits.clear();
    this.pet.goHome(true);
    this.waveAge = 0;
    this.streak = 0;
  }

  pushed(dir: Dir, isHeld: boolean) {
    this.bits.aimAt(dir, isHeld);
    const onScreen = toScreen(dir, this.isTurned);
    this.lounger.point(onScreen);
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
      this.pet.notice();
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
      gulped = this.gulpAge / GULP_SECONDS,
      swing = Math.min(1, gulped) * Math.PI,
      ghostFade = demo?.isMoving ? demo.fade : 0,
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
    this.ghost.fade(ghostFade);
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
    if (demo && isPushing && !this.wasPushing) {
      const onScreen = toScreen(demo.pushed, this.isTurned);
      this.lounger.point(onScreen);
    }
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
    this.back.set(x, BOT_BACK, z);
    this.pet.update(dt, this.time, this.back, this.bot.root.rotation.y, frame.sleep);
    this.snore(dt, frame.sleep, x, z);
    this.stage.update(dt, frame.zoom, this.sofa);
    this.stage.render();
  }

  screenOf(x: number, y: number): { x: number; y: number } {
    const wx = worldX(x),
      wz = worldZ(y);
    this.spot.set(wx, 0.2, wz);
    return this.stage.project(this.spot);
  }

  dispose() {
    this.sounds.dispose();
    this.lounger.dispose();
    for (const part of [this.den, this.bot, this.ghost, this.bits, this.pet]) part.dispose();
    disposeProps(this.props);
    this.stage.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  // 화면에 다 들어와야 하는 점들: 방의 네 귀와 소파에 앉은 사람의 머리 위
  private mustSee(isTurned: boolean): THREE.Vector3[] {
    this.den.turn(isTurned);
    const halfX = COLS / 2 + (isTurned ? EDGE : SIDE_EDGE),
      halfZ = ROWS / 2 + (isTurned ? SIDE_EDGE : EDGE),
      points = [
        new THREE.Vector3(-halfX, 0, -halfZ),
        new THREE.Vector3(halfX, 0, -halfZ),
        new THREE.Vector3(-halfX, 0, halfZ),
        new THREE.Vector3(halfX, 0, halfZ),
      ];
    for (const side of [-2.2, 2.2]) {
      const head = new THREE.Vector3(SEAT_X, 6.4, SEAT_Z);
      head.x += side;
      head.applyMatrix4(this.den.lounge.matrixWorld);
      points.push(head);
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
    else this.bits.say("nap", this.pillow.x, this.pillow.z, this.pillow.y);
  }

  private ate(cell: number) {
    this.bits.suck(cell);
    this.gulpAge = 0;
    this.streak = this.sinceEat <= STREAK_GAP ? this.streak + 1 : 1;
    this.sinceEat = 0;
    // 연달아 먹을수록 소리가 높아진다
    const climb = Math.min(this.streak, 10) * 0.06;
    const pitch = 1 + climb;
    this.sounds.play("eat", pitch);
    if (this.streak % STREAK_CHEER === 0) this.lounger.cheer();
  }

  private thud(word: WordKey, sound: SoundKey, run: Run) {
    this.streak = 0;
    const x = cellX(run.at),
      z = cellZ(run.at);
    this.bits.say(word, x, z);
    this.stage.bump(SHAKES[word]);
    this.lounger.ouch();
    this.sounds.play(sound);
  }

  // 묶음이 새로 떨어졌다. 마지막 묶음(터보)에는 양이 청소기에 올라타고, 끝없는 판이 앞 묶음으로 돌아가면 내린다
  private newWave(wave: number) {
    this.waveAge = 0;
    const isTurbo = wave === WAVES - 1;
    if (isTurbo) this.pet.hopOn();
    if (!isTurbo) this.pet.goHome(false);
    const sound = isTurbo ? "turbo" : "tick";
    this.sounds.play(sound);
  }
}
