import * as THREE from "three";

import type { GameHost } from "@/activities/game";
import { ease } from "@/lib/avatar/motion";
import { isPcScreen } from "@/lib/game-kit/dom";
import { fetchCast } from "@/lib/game-kit/fetch";
import { Sounds } from "@/lib/game-kit/sound";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import type { SoundKey } from "./assets";
import { BUNDLE, MODELS, SOUNDS } from "./assets";
import type { WordKey } from "./bits";
import { Bits } from "./bits";
import { Bot, GULP_SECONDS } from "./bot";
import { Den, PERCH, SEAT_Z } from "./den";
import { cellX, cellZ, worldX, worldZ } from "./fit";
import { Pet } from "./pet";
import type { Props } from "./props";
import { disposeProps } from "./props";
import { Rider } from "./rider";
import type { Dir, Room } from "./room";
import { cellAt, COLS, isOpen, ROWS, stepFrom, stride } from "./room";
import { PREVIEW_AT, WAVES } from "./rules";
import type { Run, RunEvent } from "./run";
import { comingDust } from "./run";
import { Stage } from "./stage";
import type { View, ViewFrame } from "./view";

// 3D 무대: 거실(den)·청소기(bot)와 그 위에 탄 사람(rider)·바닥의 작은 것들(bits)·짝(pet)을 한 장면에 세우고,
// 판정에서 일어난 일을 몸짓과 소리로 옮긴다. 화면은 탄 사람을 따라간다. 판정은 건드리지 않는다

/** 먼지를 이 시간(초) 안에 이어 먹으면 연달아 먹은 것이다 */
const STREAK_GAP = 0.9;
/** 연달아 이만큼 먹을 때마다 탄 사람이 두 팔을 든다 */
const STREAK_CHEER = 4;
/** 박았을 때·양말·공에 화면이 흔들리는 세기 */
const SHAKES: Readonly<Record<WordKey, number>> = { bonk: 0.7, sock: 0.9, bump: 0.5, nap: 0 };
/** 화면에 들어와야 하는 방의 가장자리: 칸 끝에서 앞뒤로, 옆벽 쪽으로 */
const EDGE = 0.3,
  SIDE_EDGE = 0.5;
/** 판이 깔리기 전에 서 있는 자리(소파 자리 기준: 소파 앞 단 위) */
const WAIT: readonly [number, number, number] = [1.3, 0.3, -0.55];
/** 소파에 올라서서 앉는 자리(소파 자리 기준 x·좌석 앞으로 나온 거리)와 "z" 가 뜨는 머리 옆(x·좌석 위로) */
const SIT_X = 0.2,
  SIT_FRONT = 0.6,
  DOZE_X = -1,
  DOZE_TALL = 2.6;
/** 끝 장면에서 화면이 바라보는 소파의 높이(소파 자리 기준) */
const SOFA_GAZE = 2.4;
/** 소파로 뛰어 올라설 때 발이 닿는 좌석 윗면의 높이(소파 자리 기준) */
const COUCH_TALL = 2.12;
/** 잠든 동안 "z" 가 떠오르는 간격(초)과, 잠든 정도가 이만큼 차면 뜨기 시작한다 — 잠든 정도는 1 에 끝없이 다가가기만 해서 1 을 기다리면 끝 장면 안에 뜨지 않는다 */
const SNORE_EVERY = 0.5,
  SNORE_FROM = 0.6;
/** 판이 깔릴 때 방 전체를 보여 주다 다가가는 시간(초) */
const INTRO_SECONDS = 1.1;
/** 공이 굴러 들어올 때 화면이 물러났다 돌아오는 시간(초)과 물러나는 정도 */
const GLANCE_SECONDS = 1.8,
  GLANCE_WIDE = 0.28;
/** 화면이 가장 가까운 먼지 쪽으로 미리 가 있는 거리: 먼지까지의 이 비율만큼, 많아야 이만큼(칸) */
const LEAD_SHARE = 0.4,
  LEAD_MAX = 2.4;
/** 가구 옆을 지날 때 그려지는 청소기가 가구에서 비켜서는 거리(칸) — 한 칸보다 큰 몸이 가구 밑으로 파고들지 않는다 */
const DODGE = 0.34;
/** 짝이 올라타는 자리: 올라선 사람의 발 뒤, 청소기의 뒤 테두리(발판 윗면 기준 뒤로·아래로) */
const PET_BEHIND = 0.86,
  PET_LIFT = -0.3;
/** "쿵" 이 청소기에서 부딪힌 쪽으로 비켜 뜨는 거리(칸) */
const WORD_ASIDE = 1.25;
const UP = new THREE.Vector3(0, 1, 0);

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
  const rider = new Rider(actor);
  return new World(canvas, rider, props);
}

class World implements View {
  private readonly stage: Stage;
  private readonly den: Den;
  private readonly bot: Bot;
  private readonly bits = new Bits();
  private readonly pet: Pet;
  private readonly sounds = new Sounds(SOUNDS);
  private readonly spot = new THREE.Vector3();
  private readonly back = new THREE.Vector3();
  /** 끝 장면에서 바라보는 소파와 조는 사람의 머리 옆(세계의 자리) */
  private readonly sofa = new THREE.Vector3();
  private readonly pillow = new THREE.Vector3();
  /** 청소기 등의 발판 윗면과 화면이 따라갈 곳 */
  private readonly seat = new THREE.Vector3();
  private readonly lead = new THREE.Vector3();
  /** 가구에서 비켜선 정도(칸) */
  private dodgeX = 0;
  private dodgeZ = 0;
  private introAge = 0;
  private glance = 0;
  private isHome = false;
  /** 시작 단추를 누르기 전이다 — 그때까지 소파에 누워 기다린다 */
  private isWaiting = true;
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
    private readonly canvas: HTMLCanvasElement,
    private readonly rider: Rider,
    private readonly props: Props,
  ) {
    this.stage = new Stage(canvas);
    this.den = new Den(props);
    this.pet = new Pet(props);
    this.bot = new Bot(props);
    this.stage.scene.add(this.den.root, this.bits.root, this.bot.root, this.pet.root);
    this.stage.scene.add(rider.root);
    // 판은 시작 화면 뒤에서 미리 깔린다 — 첫 누름(시작 단추)에 소파에서 뛰어 올라타야 그 장면이 보인다
    addEventListener("pointerdown", this.wake, { once: true });
    addEventListener("keydown", this.wake, { once: true });
    this.resize();
  }

  get isTurned(): boolean {
    return this.stage.isTurned;
  }

  setMuted(isMuted: boolean) {
    this.sounds.setMuted(isMuted);
  }

  resize() {
    const points = this.mustSee();
    this.stage.resize(points);
    const { lounge } = this.den,
      perch = this.spot.set(...PERCH).applyMatrix4(lounge.matrixWorld),
      sitZ = SEAT_Z + SIT_FRONT,
      dozeY = COUCH_TALL + DOZE_TALL;
    this.pet.sitAt(perch, lounge.rotation.y);
    this.sofa.set(0, SOFA_GAZE, SEAT_Z).applyMatrix4(lounge.matrixWorld);
    this.pillow.set(DOZE_X, dozeY, sitZ).applyMatrix4(lounge.matrixWorld);
    const wait = new THREE.Vector3(...WAIT).applyMatrix4(lounge.matrixWorld),
      couch = new THREE.Vector3(SIT_X, COUCH_TALL, sitZ).applyMatrix4(lounge.matrixWorld);
    this.rider.setHome({ wait, couch });
  }

  deal(run: Run) {
    this.den.furnish(run.layout.room);
    this.bits.clear();
    this.pet.goHome(true);
    this.waveAge = 0;
    this.streak = 0;
    this.glance = 0;
    this.isHome = false;
    if (!this.isWaiting) this.board();
  }

  pushed(dir: Dir, isHeld: boolean) {
    this.bits.aimAt(dir, isHeld);
    const toward = angleOf(dir);
    this.rider.steer(toward);
    this.sounds.play("go");
  }

  react(event: RunEvent, run: Run) {
    if (event.type === "eat") this.ate(event.cell);
    if (event.type === "go") this.bits.settle(event.dir, "taken");
    if (event.type === "drop") this.bits.settle(event.dir, "dropped");
    if (event.type === "bonk") this.thud("bonk", "bonk", run, event.dir);
    if (event.type === "sock") this.thud("sock", "sock", run);
    if (event.type === "bump") this.thud("bump", "bump", run);
    // 벌 없는 첫 벽에도 몸은 휘청인다 — 벽이 무엇인지 몸으로 안다
    if (event.type === "wall") this.rider.ouch();
    // 벽이 답했다 — 화살표는 내린다(다시 밀어야 간다)
    if (event.type === "bonk" || event.type === "wall") this.bits.dropAim();
    if (event.type === "ball") {
      this.ballAge = 0;
      this.glance = GLANCE_SECONDS;
      this.pet.notice();
    }
    if (event.type === "wave") this.newWave(event.wave);
    if (event.type === "clear") {
      this.bits.dropAim();
      if (!REDUCED_MOTION) this.bits.shine();
      this.rider.cheer();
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
    this.introAge += dt;
    const glanced = this.glance - dt;
    this.glance = Math.max(0, glanced);
    if (this.sinceEat > STREAK_GAP) this.streak = 0;
    this.dodge(dt, run.layout.room, frame.robotX, frame.robotY);
    const x = worldX(frame.robotX) + this.dodgeX,
      z = worldZ(frame.robotY) + this.dodgeZ,
      gulped = this.gulpAge / GULP_SECONDS,
      swing = Math.min(1, gulped) * Math.PI,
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
    this.bot.seat(this.seat);
    // 시연: 손 그림이 밀 때마다 탄 사람이 그쪽으로 몸을 기울인다
    const isPushing = demo?.isPushing ?? false;
    if (demo && isPushing && !this.wasPushing) {
      const toward = angleOf(demo.pushed);
      this.rider.steer(toward);
    }
    this.wasPushing = isPushing;
    // 충전대에 닿으면 소파로 뛰어 돌아가 털썩 앉는다
    if (frame.sleep > 0 && !this.isHome) {
      this.isHome = true;
      this.rider.dismount();
    }
    this.rider.update({ dt, seat: this.seat, yaw: this.bot.yaw, isTurbo });
    const coming = run.dust.size <= PREVIEW_AT && !run.isCleared ? comingDust(run) : [],
      shown = demo && demo.slide > 0 ? demo.pushed : null;
    this.bits.update({
      dt,
      time: this.time,
      dust: run.dust,
      coming,
      socks: run.socks,
      falling: run.falling,
      ball: run.ball,
      waveAge: this.waveAge,
      ballAge: this.ballAge,
      isBallOut: run.isCleared,
      botX: x,
      botZ: z,
      hint: demo ? shown : frame.hint,
      handSlide: demo ? demo.slide : null,
    });
    this.back.set(0, PET_LIFT, -PET_BEHIND).applyAxisAngle(UP, this.bot.yaw).add(this.seat);
    this.pet.update(dt, this.time, this.back, this.bot.yaw, frame.sleep);
    this.snore(dt, this.rider.nap, x, z);
    this.lookAhead(run, x, z);
    this.stage.update(dt, {
      follow: this.lead,
      wide: this.wide(),
      closeUp: frame.zoom,
      sofa: this.sofa,
    });
    this.stage.render();
  }

  screenOf(x: number, y: number): { x: number; y: number } {
    const wx = worldX(x),
      wz = worldZ(y);
    this.spot.set(wx, 0.2, wz);
    return this.stage.project(this.spot);
  }

  dispose() {
    removeEventListener("pointerdown", this.wake);
    removeEventListener("keydown", this.wake);
    this.sounds.dispose();
    this.rider.dispose();
    for (const part of [this.den, this.bot, this.bits, this.pet]) part.dispose();
    disposeProps(this.props);
    this.stage.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  private readonly wake = () => {
    if (!this.isWaiting) return;
    this.isWaiting = false;
    this.board();
  };

  // 소파에서 청소기로 뛰어 올라탄다 — 화면은 방 전체에서 탄 사람에게로 다가간다
  private board() {
    this.introAge = 0;
    this.rider.mount();
  }

  // 판이 깔릴 때 다 들어와야 하는 점들: 방의 네 귀와 소파 위
  private mustSee(): THREE.Vector3[] {
    const isPc = isPcScreen(this.canvas);
    this.den.turn(false, isPc);
    const halfX = COLS / 2 + SIDE_EDGE,
      halfZ = ROWS / 2 + EDGE,
      points = [
        new THREE.Vector3(-halfX, 0, -halfZ),
        new THREE.Vector3(halfX, 0, -halfZ),
        new THREE.Vector3(-halfX, 0, halfZ),
        new THREE.Vector3(halfX, 0, halfZ),
      ];
    for (const side of [-3.4, 3.4]) {
      const top = new THREE.Vector3(side, 5.2, SEAT_Z);
      top.applyMatrix4(this.den.lounge.matrixWorld);
      points.push(top);
    }
    return points;
  }

  // 방 전체가 보이게 물러난 정도: 판이 깔릴 때 물러나 있다가 다가가고, 공이 굴러 들어오면 잠깐 물러났다 돌아온다
  private wide(): number {
    if (REDUCED_MOTION) return 0;
    if (this.isWaiting) return 1;
    const came = this.introAge / INTRO_SECONDS,
      t = Math.min(1, came),
      intro = 1 - t * t * (3 - 2 * t),
      phase = (1 - this.glance / GLANCE_SECONDS) * Math.PI,
      glance = Math.sin(phase) * GLANCE_WIDE;
    return Math.max(intro, glance);
  }

  // 화면이 따라갈 곳: 청소기에서 가장 가까운 먼지 쪽으로 조금 미리 가 있다 — 다음에 갈 곳이 먼저 보인다
  private lookAhead(run: Run, x: number, z: number) {
    let toX = 0,
      toZ = 0,
      least = Infinity;
    for (const cell of run.dust) {
      const dx = cellX(cell) - x,
        dz = cellZ(cell) - z,
        far = Math.hypot(dx, dz);
      if (far < least) [toX, toZ, least] = [dx, dz, far];
    }
    if (least === Infinity || least < 0.01) {
      this.lead.set(x, 0, z);
      return;
    }
    const ahead = least * LEAD_SHARE,
      reach = Math.min(ahead, LEAD_MAX),
      share = reach / least,
      leadX = x + toX * share,
      leadZ = z + toZ * share;
    this.lead.set(leadX, 0, leadZ);
  }

  // 그려지는 청소기가 옆 칸의 가구에서 비켜선다(양쪽이 다 막힌 좁은 길에서는 가운데로)
  private dodge(dt: number, room: Room, x: number, y: number) {
    const col = Math.round(x),
      row = Math.round(y),
      cell = cellAt(col, row),
      shut = (dir: Dir) => Number(!isOpen(room, stepFrom(cell, dir))),
      wantX = (shut("left") - shut("right")) * DODGE,
      wantZ = (shut("up") - shut("down")) * DODGE,
      pull = ease(8, dt);
    this.dodgeX += (wantX - this.dodgeX) * pull;
    this.dodgeZ += (wantZ - this.dodgeZ) * pull;
  }

  // 잠든 청소기와 소파의 사람 위로 "z" 가 번갈아 떠오른다
  private snore(dt: number, sleep: number, x: number, z: number) {
    const isAsleep = sleep >= SNORE_FROM;
    this.snoreIn = isAsleep ? this.snoreIn - dt : 0;
    if (!isAsleep || this.snoreIn > 0) return;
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
    this.rider.munch();
    if (this.streak % STREAK_CHEER === 0) this.rider.cheer();
  }

  // 한 글자는 탄 사람 옆, 방 안쪽에 뜬다 — 옆벽 쪽에 띄우면 폰 화면 밖으로 나간다
  private thud(word: WordKey, sound: SoundKey, run: Run, dir?: Dir) {
    this.streak = 0;
    const [dx, dz] = dir ? stride(dir) : [0, 0],
      // 화면 안쪽 벽에 박으면 글자가 올라선 사람 뒤에 묻힌다 — 옆으로 비켜 띄운다
      dodge = dz < 0 ? WORD_ASIDE : 0,
      x = cellX(run.at) - dx * WORD_ASIDE + dodge,
      z = cellZ(run.at) + dz * WORD_ASIDE;
    this.bits.say(word, x, z);
    this.stage.bump(SHAKES[word]);
    this.rider.ouch();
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

// 방의 쪽 → 청소기의 yaw 와 같은 잣대의 각
function angleOf(dir: Dir): number {
  const [dx, dz] = stride(dir);
  return Math.atan2(dx, dz);
}
