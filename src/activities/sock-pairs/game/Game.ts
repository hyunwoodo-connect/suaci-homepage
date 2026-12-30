import * as THREE from "three";

import type { GameHost } from "@/activities/game";
import { recordLine, recordText } from "@/lib/game-labels";
import { fetchCast } from "@/lib/game-kit/fetch";
import { recordSeconds } from "@/lib/game-kit/frame";
import { Sounds } from "@/lib/game-kit/sound";

import type { Props } from "./assets";
import { BUNDLE, MODELS, SOUNDS } from "./assets";
import { Bootie } from "./bootie";
import { Cat } from "./cat";
import {
  CAUGHT_WORD,
  CHASE_WORDS,
  ENDING_NOTE,
  FOOT_WORD,
  EARLY_WORD,
  FOUND_WORDS,
  HOLD_WORD,
  LATE_WORD,
  JUNK_WORDS,
  LOST_WORD,
  NIGHT_WORD,
  OFF_WORD,
  OPENING_WORD,
  SLIP_WORDS,
  SWIPE_WORD,
  tallyLine,
} from "./copy";
import type { BodyBoxes, Probe } from "./debug";
import { devSeed, exposeProbe } from "./debug";
import { CHEST_FOOT, Dresser } from "./dresser";
import { Hero } from "./hero";
import { Hud } from "./hud";
import type { SockKind } from "./kinds";
import { GOAL, seeded } from "./kinds";
import { CAT_SEAT, Nooks } from "./nooks";
import { HOME, Room } from "./room";
import type { Hunt, Nook, Place, RoundEvent } from "./round";
import { Rope } from "./rope";
import { CAT_LIMIT, JUNK_MS, NOOKS, Round, SLIP_MS } from "./round";
import { ROLL_MS, SOCK_LENGTH, Socks, trimOf } from "./socks";
import type { Cut } from "./stage";
import { Stage } from "./stage";
import type { Tug } from "./tug";
import { easedBeat, isSlack, startTug, stepTug, tensionAt, YANK_LINE } from "./tug";

// 게임의 진행: 받기 → 한 짝을 들고 선다 → 같은 무늬의 발끝을 잡아 당기면 그 옆으로 뛰어가 두 손으로 줄다리기를 한다(처음 뽑을 때 시계 시작)
// → 저쪽이 힘을 줄 때 당기면 놓쳐 휘청, 풀릴 때 확 당기면 쑥 뽑힌다 → 말아서 서랍으로. 다른 무늬면 엉뚱한 것이 딸려 나온다
// → 고양이가 문 한 짝은 고양이째 끌어오고, 마지막 한 짝은 내 발(신발 위에 덧신었다)에서 깡충거리며 벗긴다 → 열두 켤레를 넣으면 서랍이 닫히고, 짝 맞는 양말을 두 발에 신고 러그에 벌렁 눕는다.
// 판정은 round·tug, 그리기는 room·nooks·socks·rope·dresser·cat·hero·stage, 글자는 hud 가 한다. 여기서는 일이 일어난 순서대로 그들을 부른다

/** 주먹에 건 양말의 크기(양말 모델에 대한 배율) — 얼굴과 몸을 덮지 않을 만큼 */
const HELD_SIZE = 0.52;
/** 한 프레임은 길어도 이만큼(초) */
const MAX_STEP = 0.05;
/** 누른 자리에서 이만큼 안의 가장 가까운 곳이 잡힌다(px) — 숨을 곳 사이가 넓어 손가락 하나보다 넉넉하다 */
const TOUCH_REACH = 58;
/** 잡은 채 이만큼 끌면 끝까지 당긴 것이다(px). 이보다 더 끌어도 조금만 더 늘어난다 */
const PULL_REACH = 84,
  MAX_PULL = 1.35;
/** 이만큼도 안 움직이고 떼면 톡 누른 것이다(px) */
const TAP_SLOP = 8;
/** 뽑은 뒤의 박자(ms): 앞으로 내민다 → 말아 던진다 → 제자리로 */
const SHOW_MS = 200,
  HOME_AT_MS = 900;
/** 내 짝을 문 고양이가 나를 노려보는 쪽(왼쪽 — 내가 거기서 당긴다) */
const CAT_GLARE = -1.35;
/** 고양이가 서랍에 닿아 한 켤레를 꺼내기까지(ms) */
const PAW_MS = 320;
/** 마지막 한 짝을 못 찾고 있으면 이만큼 뒤에 머리를 긁는다(ms) */
const LOST_AFTER_MS = 2200;
/** 해가 지는 켤레 수, 해 지고 한마디 할 때까지(ms) */
const NIGHT_FROM = 6,
  NIGHT_WORD_MS = 900;
/** 시작 시연의 한 바퀴(ms)와 그 안의 박자(0..1): 살짝 당겨 팽팽해질 때 · 확 채는 때 · 손을 떼는 때 */
const DEMO_MS = 2100,
  DEMO_DRAWN = 0.12,
  DEMO_YANK = 0.55,
  DEMO_END = 0.74;
/** 끝 장면(깬 뒤 ms): 서랍을 가까이서 본다 → 마지막 뭉치가 들어가면 탁 닫힌다 → 짝 맞는 양말을 신고 러그에 눕는다 → 고양이가 옆으로 → 끝 화면 → 랜덤박스 */
const CHEST_CUT_AT_MS = 1150,
  SHUT_AT_MS = 2250,
  REST_AT_MS = 2900,
  CUDDLE_AT_MS = 3750,
  ENDING_AT_MS = 5300,
  FINISH_AFTER_MS = 2300;
/** 끝 장면을 눌러 넘길 수 있게 되는 때(깬 뒤 ms) — 마지막 발을 누르던 손이 그대로 넘기지 않게 */
const SKIP_FROM_MS = 1600,
  FINISH_AFTER_SKIP_MS = 1200;
/** 깬 뒤 내가 비켜서는 자리(러그의 왼쪽, 건조대와 빨래 바구니 사이) — 서랍을 가까이서 볼 때 화면을 가리지 않는다 */
const ASIDE = { x: -0.95, z: 0.3 } as const;
/** 다 찾고 눕는 자리(러그 한가운데 — 머리가 왼쪽, 발이 오른쪽)와 고양이가 와서 붙는 자리(내 배 앞), 고양이가 보는 쪽 */
const LIE_AT = { x: 0.05, z: 0.35 } as const,
  CUDDLE_AT = new THREE.Vector3(0.2, 0, 1.2),
  CUDDLE_FACE = -1.2;
/** 풀렸다가 다시 붙든 지 이 안에 당기면 늦은 것이다(ms) */
const LATE_WITHIN_MS = 350;
const QUARTER_TURN = Math.PI / 2;
/** 내 발에서 당기는 양말: 굵기의 비 · 가운데가 휘어 나가는 쪽(바깥·앞, m) · 덧신 앞코에서 떨어져 시작하는 거리(m) — 다리·덧신·치마에 닿지 않는다 */
const FOOT_SLIM = 0.55,
  FOOT_BOW = new THREE.Vector3(0.2, 0, 0.34),
  TOE_CLEAR = 0.055;
/** 시험 창구가 무릎 아래·머리 아래로 보는 높이(m) */
const KNEE_HIGH = 0.45,
  CHIN_HIGH = 1.05;
/** 고양이가 문 양말: 크기, 입 옆으로 늘어진 각(라디안)과 고양이가 보는 쪽에 따라 더 눕는 정도 */
const BITTEN_LOW = 0.02,
  BITTEN_SIZE = 0.46,
  BITTEN_DROOP = -0.75,
  BITTEN_SWAY = 0.45;

/** 양말 한 짝 어디 갔어 */
export class Game {
  private readonly stage: Stage;
  private readonly room = new Room();
  private readonly socks = new Socks();
  private readonly dresser = new Dresser(this.socks);
  private readonly nooks = new Nooks(this.socks, this.room.basket);
  private readonly sounds = new Sounds(SOUNDS);
  private readonly hud: Hud;
  private readonly hideProbe: () => void;
  /** 내가 든 한 짝 · 방금 꺼낸 것 · 내 발에 신긴 한 짝 · 고양이가 문 한 짝 */
  private readonly held: THREE.Mesh;
  private readonly pulled: THREE.Mesh;
  private readonly worn = new Bootie();
  /** 다 찾고 누웠을 때 다른 발에 신는 짝 */
  private readonly wornMate = new Bootie();
  /** 고양이 입에 물린 양말의 뭉치 — 문 쪽 끝을 덮는다 */
  private readonly wad: THREE.Mesh;
  private readonly bitten: THREE.Mesh;
  private hero: Hero | null = null;
  private cat: Cat | null = null;
  private round: Round;
  private isGoalOn = true;
  private startedAt: number | null = null;
  private clearedAt: number | null = null;
  /** 끝 화면에 띄울 기록(깬 뒤에만) */
  private result: { title: string; extra: string; tally: string } | null = null;
  private isEndingShown = false;
  /** 찾은 수·헛짚은 수·쫓은 수(말을 돌려 가며 하려고), 잇달아 찾은 수 */
  private finds = 0;
  private fumbles = 0;
  private chases = 0;
  private streak = 0;
  /** 진짜 짝이 지금 내 발에 신겨 있나 · 고양이 입에 물려 있나 */
  private isOnFoot = false;
  private isBitten = false;
  /** 다 찾고 두 발에 짝 맞는 양말을 신고 누웠나 */
  private isResting = false;
  /** 한 짝을 왼손에 들고 있나(찾아서 말기 전까지) */
  private isHolding = false;
  /** 손가락이 잡고 있는 곳과 잡은 자리(px), 끄는 정도, 줄다리기(가짜는 null), 저쪽이 주는 힘과 풀렸나, 끌기는 했나 */
  private grab: {
    place: Place;
    x: number;
    y: number;
    pull: number;
    tug: Tug | null;
    tension: number;
    isLoose: boolean;
    /** 풀렸다가 다시 붙든 때(ms). 아직 한 번도 안 풀렸으면 null */
    shutAt: number | null;
    hasMoved: boolean;
  } | null = null;
  /** 놓았다 다시 잡을 때 이어 갈 것: 그 짝에서 당겨 낸 수 */
  private kept: { hunt: Hunt; stage: number } | null = null;
  /** 그 짝에서 놓친 수 — 두 번 놓치면 느슨한 틈이 길어진다 */
  private fallen: { hunt: Hunt; count: number } | null = null;
  /** 놓친 수(말을 돌려 가며), 처음 버티는 것을 봤나, 내 발의 한 짝을 잡아 봤나 */
  private slips = 0;
  /** 해가 졌나 */
  private isNight = false;
  /** 이 판에서 아깝게 늦은 수 — 쌓이면 느슨한 틈이 길어진다 */
  private nears = 0;
  private hasSeenHold = false;
  private hasSeenFoot = false;
  private readonly rope: Rope;
  private readonly end = new THREE.Vector3();
  private raf = 0;
  private last = 0;
  private stopped = false;
  private readonly sizer: ResizeObserver;
  private readonly spot = new THREE.Vector3();

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly host: GameHost,
  ) {
    this.stage = new Stage(canvas);
    const { scene } = this.stage;
    const blank = this.socks.materialOf("solid");
    this.held = this.socks.sock(blank);
    this.pulled = this.socks.sock(blank);
    this.bitten = this.socks.sock(blank);
    this.rope = new Rope();
    const booties = [this.worn.root, this.wornMate.root],
      carried = [this.held, this.pulled, ...booties, this.bitten, this.rope.root];
    // 손에 든 양말은 늘 넓은 면이 화면을 보고(무늬를 읽어야 한다), 쥔 목을 축으로 화면 안에서 흔들린다
    for (const sock of [this.held, this.pulled, this.bitten]) {
      sock.rotation.order = "ZXY";
      sock.rotation.x = QUARTER_TURN;
      sock.scale.setScalar(HELD_SIZE);
    }
    // 고양이가 문 것은 입에서 바닥까지 늘어진다 — 얼굴을 덮지 않게 작다
    this.bitten.scale.setScalar(BITTEN_SIZE);
    this.wad = this.socks.pairBall("solid");
    this.wad.scale.set(0.62, 0.5, 0.56);
    this.wad.visible = false;
    scene.add(this.room.root, this.socks.root, this.dresser.root, this.nooks.root, ...carried);
    const parent = canvas.parentElement ?? document.body;
    this.hud = new Hud(parent, this.sounds.isMuted, {
      onLeave: () => host.onLeave(),
      onMute: (isMuted) => this.sounds.setMuted(isMuted),
    });
    this.round = this.newRound();
    this.hideProbe = exposeProbe(
      () => this.probe(),
      (yaw) => {
        if (this.hero) this.hero.turned = yaw;
      },
      () => this.bodyBoxes(),
    );
    canvas.addEventListener("pointerdown", this.onGrab);
    canvas.addEventListener("pointermove", this.onPull);
    canvas.addEventListener("pointerup", this.onDrop);
    canvas.addEventListener("pointercancel", this.onDrop);
    canvas.addEventListener("lostpointercapture", this.onDrop);
    this.sizer = new ResizeObserver(() => this.resize());
    this.sizer.observe(canvas);
    this.resize();
    this.reset(true);
  }

  /** 내 아바타를 받아 방 한가운데 세운다 */
  async open() {
    const props: Partial<Props> = {};
    try {
      const actor = await fetchCast({
        bundle: BUNDLE,
        models: MODELS,
        locks: () => this.host.locks(),
        onProp: (key, scene) => {
          props[key as keyof Props] = scene;
        },
        onProgress: (ratio) => this.host.onProgress(ratio),
        isStopped: () => this.stopped,
      });
      const { cat, bed, basket } = props;
      if (!actor) return;
      if (!cat || !bed || !basket) throw new Error("소품을 받지 못했다");
      this.room.furnish(bed, basket);
      this.cat = new Cat(cat);
      this.cat.jaw.add(this.wad);
      this.hero = new Hero(actor);
      this.stage.scene.add(this.hero.root, this.cat.root);
      this.resize();
      this.reset(true);
      this.last = performance.now();
      this.raf = requestAnimationFrame(this.tick);
      this.host.onProgress(1);
    } catch (err) {
      console.error("sock-pairs", err);
      if (!this.stopped) this.host.onFail();
    }
  }

  /** 한 번 더: 목표가 처음으로 */
  playAgain() {
    this.round = this.newRound();
    this.reset(true);
  }

  /** 박스를 닫고 계속 논다(시계도 기록도 없이) */
  keepPlaying() {
    this.round = this.newRound();
    this.reset(false);
  }

  /** 멈추고 만든 것을 모두 치운다 */
  stop() {
    this.stopped = true;
    cancelAnimationFrame(this.raf);
    this.sizer.disconnect();
    this.canvas.removeEventListener("pointerdown", this.onGrab);
    this.canvas.removeEventListener("pointermove", this.onPull);
    this.canvas.removeEventListener("pointerup", this.onDrop);
    this.canvas.removeEventListener("pointercancel", this.onDrop);
    this.canvas.removeEventListener("lostpointercapture", this.onDrop);
    removeEventListener("pointerdown", this.onSkip);
    this.hideProbe();
    this.hud.dispose();
    this.sounds.dispose();
    this.hero?.dispose();
    this.cat?.dispose();
    for (const sock of [this.held, this.pulled, this.wad, this.bitten]) sock.removeFromParent();
    this.rope.dispose();
    this.worn.dispose();
    this.wornMate.dispose();
    for (const part of [this.nooks, this.dresser, this.socks, this.room]) part.dispose();
    this.stage.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  private newRound(): Round {
    const roll = Math.random() * 4294967296,
      seed = devSeed() ?? Math.floor(roll),
      rng = seeded(seed);
    return new Round(rng);
  }

  private reset(isGoalOn: boolean) {
    this.isGoalOn = isGoalOn;
    this.startedAt = null;
    this.clearedAt = null;
    this.result = null;
    this.isEndingShown = false;
    this.finds = 0;
    this.fumbles = 0;
    this.chases = 0;
    this.streak = 0;
    this.isOnFoot = false;
    this.isBitten = false;
    this.isResting = false;
    this.isHolding = false;
    this.grab = null;
    this.kept = null;
    this.fallen = null;
    this.slips = 0;
    this.isNight = false;
    this.stage.setNight(false);
    this.nears = 0;
    this.hasSeenHold = false;
    this.hasSeenFoot = false;
    this.rope.hide();
    this.room.tuckIn(false);
    this.room.showBed(false);
    removeEventListener("pointerdown", this.onSkip);
    this.hud.clear();
    this.hud.frame.showTip(true);
    const clock = isGoalOn ? 0 : null,
      goal = isGoalOn ? GOAL : null;
    this.hud.frame.setClock(clock);
    this.hud.setCount(0, goal);
    this.socks.clear();
    this.dresser.empty();
    this.nooks.reset();
    this.hero?.reset();
    this.cat?.put(CAT_SEAT, 0.35);
    this.pulled.visible = false;
    const { hunt } = this.round;
    if (hunt) this.openHunt(hunt);
    if (this.hero) this.hud.say(OPENING_WORD, 2.6);
  }

  private resize() {
    this.stage.resize();
    const isWide = this.canvas.clientWidth > this.canvas.clientHeight;
    const { tip } = this.hud.frame;
    tip.style.padding = "10px 18px";
    tip.style.fontSize = "15px";
    // 세운 화면은 위쪽 벽이 비어 있다 — 안내를 거기 두어 아래의 발끝과 손 시연을 덮지 않게 한다
    tip.style.bottom = isWide ? "calc(10px + env(safe-area-inset-bottom))" : "auto";
    tip.style.top = isWide ? "auto" : "calc(72px + env(safe-area-inset-top))";
    // 눕힌 화면의 방은 가운데에 있고 양옆 바닥이 빈다 — 안내를 왼쪽 빈 바닥에 두어 러그 둔덕과 발끝을 덮지 않는다
    tip.style.left = isWide ? "calc(14px + env(safe-area-inset-left))" : "50%";
    tip.style.transform = isWide ? "none" : "translateX(-50%)";
    if (this.hero) this.stage.render();
  }

  // 잡는다: 손가락 밑의 발끝(이나 고양이가 문 한 짝, 내 발의 한 짝)을 쥔다 — 내가 그 옆으로 뛰어가 두 손으로 잡는다
  /** 양말을 잡은 손가락 */
  private finger = -1;

  private readonly onGrab = (event: PointerEvent) => {
    const now = performance.now(),
      { hero, round } = this,
      { hunt } = round;
    if (!hero || !hunt || this.grab || this.clearedAt !== null || round.isBlocked(now)) return;
    const box = this.canvas.getBoundingClientRect(),
      x = event.clientX - box.left,
      y = event.clientY - box.top,
      place = this.placeAt(x, y);
    if (!place) return;
    const isReal = place === hunt.home,
      toe = hunt.toes.find((each) => each.nook === place),
      kind = isReal ? hunt.kind : toe?.kind;
    if (!kind) {
      this.poke(place);
      return;
    }
    this.canvas.setPointerCapture(event.pointerId);
    this.finger = event.pointerId;
    // 놓았다 다시 잡아도 당겨 낸 만큼은 남는다(힘겨루기는 처음부터)
    const stage = this.kept?.hunt === hunt ? this.kept.stage : 0,
      tug = isReal ? { ...startTug(), stage } : null;
    this.grab = {
      place,
      x,
      y,
      pull: 0,
      tug,
      tension: 0,
      isLoose: false,
      shutAt: null,
      hasMoved: false,
    };
    const pattern = this.socks.materialOf(kind),
      isFoot = place === "foot",
      slim = isFoot ? FOOT_SLIM : 1,
      bow = isFoot ? FOOT_BOW : null;
    this.rope.wear(pattern);
    this.rope.shape(slim, bow);
    const stand = this.standOf(place),
      end = this.endOf(place);
    hero.grab(stand.x, stand.z, end.x, end.z, place === "foot");
    this.sounds.play("flip", 1.3);
    if (place !== "foot" || this.hasSeenFoot) return;
    this.hasSeenFoot = true;
    this.hud.say(FOOT_WORD, 1.4);
  };

  // 끈다: 손가락이 잡은 자리에서 멀어진 만큼 당긴다(어느 쪽으로든)
  private readonly onPull = (event: PointerEvent) => {
    const { grab } = this;
    // 잡은 손가락만 당긴다 — 다른 손가락이나 손바닥이 닿아도 당김이 튀지 않는다
    if (!grab || event.pointerId !== this.finger) return;
    const box = this.canvas.getBoundingClientRect(),
      dx = event.clientX - box.left - grab.x,
      dy = event.clientY - box.top - grab.y,
      far = Math.hypot(dx, dy);
    if (far > TAP_SLOP) grab.hasMoved = true;
    const pull = far / PULL_REACH;
    grab.pull = Math.min(MAX_PULL, pull);
  };

  // 놓는다: 당겨 낸 만큼은 남고 양말은 도로 쏙 들어간다. 끌지 않고 톡 누르기만 했으면 발끝이 늘었다 돌아온다
  private readonly onDrop = (event: PointerEvent) => {
    const { grab } = this;
    if (!grab || event.pointerId !== this.finger) return;
    this.release();
    if (!grab.hasMoved && grab.place !== "foot") this.nooks.poke(grab.place);
  };

  private release() {
    this.grab = null;
    this.rope.hide();
    this.nooks.grip(null);
    this.hero?.letGo();
  }

  // 당기는 중의 판정: 가짜는 끝까지 끌면 그냥 뽑히고, 진짜는 줄다리기다
  private judge(now: number, dtMs: number) {
    const { grab } = this,
      { hunt } = this.round;
    if (!grab || !hunt) return;
    const { tug, place } = grab;
    if (!tug) {
      if (grab.pull < YANK_LINE) return;
      this.release();
      this.pluck(place, now);
      return;
    }
    const slips = this.fallen?.hunt === hunt ? this.fallen.count : 0,
      beat = easedBeat(hunt.beat, slips, this.nears),
      nearsBefore = tug.nears,
      step = stepTug(beat, tug, grab.pull, dtMs);
    this.nears += tug.nears - nearsBefore;
    this.kept = { hunt, stage: tug.stage };
    if (step === "out" || step === "slip") this.release();
    if (step === "out") this.pluck(place, now);
    if (step === "slip") this.slip(now);
    if (step === "yank") {
      // 새로 붙든다 — 이 버팀은 아직 한 번도 안 풀렸다
      grab.isLoose = false;
      grab.shutAt = null;
      this.heave();
    }
    if (step === "late") this.balk(now, grab.isLoose, grab.shutAt);
    if (step !== "none" && step !== "late") return;
    const isLoose = beat.holds.length > 0 && isSlack(beat, tug);
    grab.tension = tensionAt(beat, tug);
    if (isLoose === grab.isLoose) return;
    grab.isLoose = isLoose;
    if (!isLoose) grab.shutAt = now;
    this.cue(isLoose);
  }

  // 저쪽이 힘을 풀었다 · 다시 줬다: 소리로도 알린다(고양이는 으르렁)
  private cue(isLoose: boolean) {
    if (isLoose) {
      this.sounds.play("swap", 1.5);
      return;
    }
    if (this.isBitten) this.sounds.play("mew", 0.55);
    else this.sounds.play("pat", 0.6);
    if (this.hasSeenHold) return;
    this.hasSeenHold = true;
    this.hud.say(HOLD_WORD, 2);
  }

  // 헛당겼다(저쪽이 막 붙든 참): 양말이 팅 튕긴다 — 왜 안 뽑히는지 보인다. 벌은 없다.
  // 아직 한 번도 안 풀렸으면 "아직!" 하고 고개를 젓고, 풀렸다가 막 다시 붙든 참이면(wasLoose 이거나 shutAt 에서 0.35초 안) "늦었다!" 하고 고개를 떨군다
  private balk(now: number, wasLoose: boolean, shutAt: number | null) {
    const time = now / 1000,
      sinceShut = shutAt === null ? Infinity : now - shutAt,
      isLate = wasLoose || sinceShut <= LATE_WITHIN_MS;
    this.rope.twang(time);
    this.sounds.play("pat", 0.8);
    if (isLate) {
      this.hero?.rue();
      this.hud.say(LATE_WORD, 0.7);
      return;
    }
    this.hero?.refuse();
    this.hud.say(EARLY_WORD, 0.6);
  }

  // 한 번 딸려 나왔다: 고양이가 물고 있으면 질질 끌려온다
  private heave() {
    this.sounds.play("pat", 1.3);
    this.stage.bump(0.2);
    const { cat, hero } = this;
    if (!this.isBitten || !cat || !hero) return;
    const from = cat.root.position,
      gapX = hero.root.position.x - from.x,
      gapZ = hero.root.position.z - from.z,
      gap = Math.hypot(gapX, gapZ),
      room = gap - 0.75,
      step = Math.min(0.2, room) / gap,
      face = Math.atan2(gapX, gapZ),
      x = from.x + gapX * step,
      z = from.z + gapZ * step;
    this.spot.set(x, 0, z);
    cat.hopTo(this.spot, 0.16, face);
    this.sounds.play("mew", 1.5);
  }

  // 놓쳤다: 뒤로 휘청인다. 고양이는 물고 제자리로 돌아간다
  private slip(now: number) {
    const events = this.round.slip(now);
    if (events.length === 0) return;
    this.begin(now);
    const { hunt } = this.round;
    if (hunt) this.countMiss(hunt);
    const seconds = (SLIP_MS - 200) / 1000;
    this.hero?.fall(seconds);
    this.sounds.play("miss");
    this.sounds.play("plop", 1.1);
    this.stage.bump(0.55);
    const turn = this.slips % SLIP_WORDS.length;
    this.hud.say(SLIP_WORDS[turn], 0.9);
    this.slips += 1;
    this.streak = 0;
    if (this.isBitten) this.cat?.hopTo(CAT_SEAT, 0.3, CAT_GLARE);
  }

  // 그 양말에서 놓쳤다: 쌓이면 느슨한 틈이 길어진다
  private countMiss(hunt: Hunt) {
    const before = this.fallen?.hunt === hunt ? this.fallen.count : 0;
    this.fallen = { hunt, count: before + 1 };
  }

  // 뽑았다: 판정에 묻고 일어난 일을 보인다
  private pluck(place: Place, now: number) {
    const events = this.round.tap(place, now);
    if (events.length > 0) this.begin(now);
    for (const each of events) this.show(each, now);
  }

  // 시계는 처음 뽑은 때부터 — 그때 틀에 판이 시작됐다고 알린다
  private begin(now: number) {
    if (this.startedAt !== null) return;
    this.startedAt = now;
    this.hud.frame.showTip(false);
    if (this.isGoalOn) this.host.onRound();
  }

  // 그곳의 양말을 당길 때 내가 설 자리: 내 발이면 선 자리, 고양이가 물었으면 고양이 옆
  private standOf(place: Place): { x: number; z: number } {
    if (place === "foot" && this.hero) return this.hero.root.position;
    return this.nooks.standOf(place as Nook, CAT_SEAT);
  }

  // 늘어난 양말의 저쪽 끝(세계): 숨을 곳의 입구 · 고양이의 입 · 내 발
  private endOf(place: Place): THREE.Vector3 {
    const { hero, cat } = this;
    if (place === "foot" && hero) {
      // 덧신은 양말의 발끝 — 늘어난 양말은 앞코의 바로 앞에서 시작한다(덧신 속으로 꽂히지 않는다)
      this.end.copy(this.worn.toe);
      this.end.z += TOE_CLEAR;
      this.end.applyQuaternion(hero.footTurn);
      return this.end.add(hero.foot);
    }
    if (place === "cat" && this.isBitten && cat) {
      return this.end.copy(cat.mouth);
    }
    const mouth = this.nooks.mouthOf(place as Nook);
    return this.end.copy(mouth);
  }

  // 그곳을 누를 자리(화면): 숨을 곳은 나와 있는 발끝, 고양이가 물었으면 그 입, 내 발은 발
  private pointOf(place: Place): { x: number; y: number } {
    if (place === "foot" && this.hero) return this.stage.project(this.hero.foot);
    if (place === "cat" && this.isBitten) {
      const bite = this.endOf(place);
      return this.stage.project(bite);
    }
    this.nooks.pointOf(place as Nook, this.spot);
    return this.stage.project(this.spot);
  }

  // 누른 자리에서 가장 가까운 곳
  private placeAt(x: number, y: number): Place | null {
    let best: Place | null = null,
      nearest = TOUCH_REACH;
    for (const place of [...NOOKS, "foot"] as const) {
      const at = this.pointOf(place),
        dx = at.x - x,
        dy = at.y - y,
        gap = Math.hypot(dx, dy);
      if (gap >= nearest) continue;
      nearest = gap;
      best = place;
    }
    return best;
  }

  private show(event: RoundEvent, now: number) {
    switch (event.type) {
      case "hunt":
        this.openHunt(event.hunt);
        break;
      case "found":
        this.find(event.place, event.kind, event.slot, now);
        break;
      case "junk":
        this.fumble(event.nook, event.kind, event.strikes);
        break;
      case "swipe":
        this.swipe(event.slot);
        break;
      case "clear":
        this.clear(now);
        break;
      default:
        break;
    }
  }

  // 새 한 짝을 든다: 발끝들이 삐져나오고, 굴곡이 있는 판이면 고양이가 물고 버티거나 내 발에 신겨 있다
  private openHunt(hunt: Hunt) {
    const { round } = this,
      pattern = this.socks.materialOf(hunt.kind);
    this.held.material = pattern;
    this.socks.tint(this.held, hunt.kind);
    this.isHolding = true;
    this.nooks.show(hunt.toes);
    this.pulled.visible = false;
    if (pattern.map) this.hud.setWanted(pattern.map.image as CanvasImageSource);
    if (hunt.isBitten && this.cat) {
      this.bitten.material = pattern;
      this.socks.tint(this.bitten, hunt.kind);
      this.wad.material = pattern;
      this.isBitten = true;
      this.cat.hopTo(CAT_SEAT, 0.3, CAT_GLARE);
      const turn = this.chases % CHASE_WORDS.length;
      this.hud.say(CHASE_WORDS[turn], 1.5);
      this.chases += 1;
      this.sounds.play("mew", 1.2);
    }
    if (hunt.home !== "foot") return;
    const trim = trimOf(hunt.kind);
    this.worn.wear(pattern, trim);
    this.isOnFoot = true;
    this.hud.frame.after(LOST_AFTER_MS, () => {
      if (this.round !== round || round.hunt !== hunt || this.hasSeenFoot) return;
      this.hud.say(LOST_WORD, 2.4);
      if (!this.grab) this.hero?.scratch(1.3);
    });
  }

  // 뽑았다: 쑥 뽑힌 짝을 쥐어 앞으로 내밀고, 두 짝을 말아 뒤의 서랍 칸으로 던진다 — 던지는 동안 다음 발끝을 잡아도 된다
  private find(place: Place, kind: SockKind, slot: number, now: number) {
    const { hero, round } = this;
    if (!hero) return;
    const still = () => this.round === round,
      wasBitten = this.isBitten;
    this.nooks.show([]);
    if (place !== "foot") this.nooks.rummage(place);
    this.pulled.material = this.socks.materialOf(kind);
    this.socks.tint(this.pulled, kind);
    this.pulled.visible = true;
    this.isOnFoot = false;
    this.isBitten = false;
    const showSeconds = SHOW_MS / 1000;
    hero.show(showSeconds);
    this.stage.bump(0.3);
    const steps = Math.min(this.streak, 6),
      rate = 1 + steps * 0.06;
    this.sounds.play("match", rate);
    this.streak += 1;
    this.say(place, wasBitten);
    this.finds += 1;
    if (wasBitten) this.cat?.hopTo(CAT_SEAT, 0.4, 0.35);
    const into = new THREE.Vector3(),
      rollSeconds = ROLL_MS / 1000,
      throwAt = now + SHOW_MS + ROLL_MS;
    this.dresser.slotAt(slot, into);
    this.hud.frame.after(SHOW_MS, () => {
      if (!still()) return;
      this.pulled.visible = false;
      if (!this.grab) hero.rollAndThrow(rollSeconds);
      this.socks.toss(kind, hero.hands, into, throwAt, () => {
        // 닿기 전에 고양이가 도로 꺼내 갔거나 새 판이 됐으면 넣지 않는다
        if (!still() || round.drawer[slot] !== kind) return;
        this.dresser.put(slot, kind);
        this.sounds.play("plop", 1.5);
        this.stage.bump(0.22);
        this.showCount();
      });
    });
    this.hud.frame.after(HOME_AT_MS, () => {
      if (!still() || this.grab) return;
      if (round.isCleared) hero.goTo(ASIDE.x, ASIDE.z);
      else hero.goTo(HOME.x, HOME.z);
    });
  }

  // 뽑은 곳에 맞는 한마디(짧게)
  private say(place: Place, wasBitten: boolean) {
    const turn = this.finds % FOUND_WORDS.length;
    let word: string = FOUND_WORDS[turn];
    if (place === "foot") word = OFF_WORD;
    if (wasBitten) word = CAUGHT_WORD;
    this.hud.say(word, 1);
  }

  // 다른 무늬였다: 꺼낸 것을 팔을 뻗어 들고 갸웃하고, 엉뚱한 것이 딸려 나와 러그에 떨어진다
  private fumble(nook: Nook, kind: SockKind, strikes: number) {
    const { hero, round } = this;
    if (!hero) return;
    const still = () => this.round === round;
    this.nooks.show([]);
    this.nooks.rummage(nook);
    this.streak = 0;
    this.pulled.material = this.socks.materialOf(kind);
    this.socks.tint(this.pulled, kind);
    this.pulled.visible = true;
    hero.frown(0.45);
    this.nooks.fling(nook);
    const turn = this.fumbles % JUNK_WORDS.length;
    this.hud.say(JUNK_WORDS[turn], 1.2);
    this.fumbles += 1;
    this.sounds.play("miss");
    this.stage.bump(0.35);
    const mood = strikes / CAT_LIMIT;
    this.cat?.setMood(mood);
    this.hud.frame.after(JUNK_MS - 120, () => {
      if (!still()) return;
      this.pulled.visible = false;
      hero.goTo(HOME.x, HOME.z);
    });
  }

  // 헛짚은 것이 찼다: 고양이가 서랍 앞으로 뛰어가 앞발로 한 켤레를 꺼낸다
  private swipe(slot: number) {
    const { cat, round } = this;
    if (!cat) return;
    const still = () => this.round === round,
      leap = PAW_MS / 1000,
      startAt = JUNK_MS - 350;
    this.hud.frame.after(startAt, () => {
      if (!still()) return;
      cat.setMood(0);
      cat.hopTo(CHEST_FOOT, leap, Math.PI);
      cat.then(() => cat.swat());
      this.hud.say(SWIPE_WORD, 1.4);
      this.hero?.gasp(1);
      this.sounds.play("mew");
    });
    this.hud.frame.after(startAt + PAW_MS + 140, () => {
      if (!still()) return;
      this.dresser.take(slot);
      this.sounds.play("swipe");
      this.showCount();
      cat.hopTo(CAT_SEAT, 0.5, 0.35);
    });
  }

  // 발끝이 없는 곳을 눌렀다: 벌은 없다 — 고양이만 꿈쩍한다
  private poke(place: Place) {
    this.sounds.play("flip", 0.6);
    if (place === "cat" && this.cat && !this.cat.isBusy) this.cat.nudge(0, 0);
  }

  private showCount() {
    const goal = this.isGoalOn ? GOAL : null;
    this.hud.setCount(this.round.count, goal);
    // 절반을 찾으면 해가 진다 — 스탠드가 켜지고 방이 밤이 된다
    // 한 번 진 해는 이 판에서 다시 뜨지 않는다(고양이가 한 켤레를 도로 물어 가도)
    const isNight = this.isNight || (this.isGoalOn && this.round.count >= NIGHT_FROM);
    if (isNight && !this.isNight) {
      this.sounds.play("pat", 0.8);
      this.hud.frame.after(NIGHT_WORD_MS, () => {
        if (this.isNight) this.hud.say(NIGHT_WORD, 1.3);
      });
    }
    this.isNight = isNight;
    this.stage.setNight(isNight);
  }

  private clear(now: number) {
    this.clearedAt = now;
    const { round } = this,
      still = () => this.round === round;
    if (this.isGoalOn) this.hud.frame.after(CHEST_CUT_AT_MS, () => this.nooks.clearAway(still()));
    this.hud.frame.after(SHUT_AT_MS, () => {
      if (!still()) return;
      this.dresser.close(true);
      this.sounds.play("shut");
      this.stage.bump(0.8);
    });
    if (!this.isGoalOn) {
      this.hud.frame.after(SHUT_AT_MS + 700, () => this.keepPlaying());
      return;
    }
    const started = this.startedAt ?? now,
      elapsed = now - started,
      seconds = recordSeconds(elapsed),
      // 최고 기록은 onClear 가 이번 기록을 적기 전에 읽어 둔다
      before = this.host.best();
    this.hud.frame.setClock(seconds);
    const tally = tallyLine(round.slipCount, round.swipeCount);
    this.host.onClear({ seconds, note: tally });
    const title = recordText(seconds),
      extra = recordLine(seconds, before) ?? "";
    this.result = { title, extra, tally };
    this.hud.frame.after(800, () => this.sounds.play("win"));
    this.hud.frame.after(REST_AT_MS, () => {
      // 러그 한가운데로 가 벌렁 눕는다. 누울 때부터 두 발에는 마지막에 찾은 켤레가 신겨 있다(신발 위에 덧신는다 — 신발은 몸 색칠이라 벗길 수 없다)
      if (!still()) return;
      const last = round.drawer.at(-1) ?? "solid",
        pattern = this.socks.materialOf(last),
        trim = trimOf(last);
      this.worn.wear(pattern, trim);
      this.wornMate.wear(pattern, trim);
      this.isHolding = false;
      this.pulled.visible = false;
      this.isResting = true;
      this.hero?.lieDown(LIE_AT.x, LIE_AT.z);
    });
    this.hud.frame.after(CUDDLE_AT_MS, () => {
      // 고양이도 내 배 앞으로 폴짝 뛰어와 식빵처럼 만다
      if (!still()) return;
      this.cat?.hopTo(CUDDLE_AT, 0.5, CUDDLE_FACE);
      this.cat?.then(() => this.sounds.play("mew", 0.9));
    });
    this.hud.frame.after(ENDING_AT_MS, () => this.showEnding(FINISH_AFTER_MS));
    // 끝 화면이 뜨면 손길이 캔버스가 아니라 그 위에 떨어진다 — 넘기기는 창에서 듣는다
    addEventListener("pointerdown", this.onSkip);
  }

  private showEnding(finishAfter: number) {
    const result = this.result;
    if (!result || this.isEndingShown) return;
    this.isEndingShown = true;
    const { frame } = this.hud;
    frame.showEnding(ENDING_NOTE, result.title, 30, result.extra);
    // 다음 판에 줄일 것: 놓침와 고양이에게 뺏긴 켤레
    const tally = document.createElement("div");
    tally.textContent = result.tally;
    tally.style.marginTop = "12px";
    tally.style.fontSize = "16px";
    tally.style.fontWeight = "600";
    tally.style.fontVariantNumeric = "tabular-nums";
    frame.ending.append(tally);
    this.hud.frame.after(finishAfter, () => this.host.onFinished());
  }

  // 손이 급한 사람은 끝 장면을 눌러 넘긴다 — 깬 직후의 누름은 마지막 발을 누르던 손이라 받지 않는다
  private readonly onSkip = (event: PointerEvent) => {
    const isButton = event.target instanceof Element && event.target.closest("button") !== null;
    if (this.clearedAt === null || isButton) return;
    const sinceClear = performance.now() - this.clearedAt;
    if (sinceClear >= SKIP_FROM_MS) this.showEnding(FINISH_AFTER_SKIP_MS);
  };

  private readonly tick = (time: number) => {
    if (this.stopped) return;
    this.raf = requestAnimationFrame(this.tick);
    const elapsed = (time - this.last) / 1000;
    this.last = time;
    const dt = Math.min(MAX_STEP, elapsed),
      now = performance.now();
    const settled = this.round.settle(now);
    for (const each of settled) this.show(each, now);
    const dtMs = dt * 1000;
    this.judge(now, dtMs);
    if (this.isGoalOn && this.startedAt !== null && this.clearedAt === null) {
      const seconds = (now - this.startedAt) / 1000;
      this.hud.frame.setClock(seconds);
    }
    this.paint(now, dt);
    this.stage.render();
  };

  // 판정의 결과를 화면으로
  private paint(now: number, dt: number) {
    const { hero, cat, stage, round } = this;
    if (!hero || !cat) return;
    hero.update(dt);
    cat.update(dt);
    this.pull(now, hero);
    this.nooks.update(dt, CAT_SEAT);
    this.socks.update(now, dt);
    this.dresser.update(dt);
    const cut = this.cutAt(now);
    stage.update(dt, cut);
    this.room.darken(stage.dusk);
    this.carry(now, hero);
    const head = stage.project(hero.crown);
    this.hud.update(dt, head);
    const isWatching = this.clearedAt === null,
      catHead = isWatching ? stage.project(cat.crown) : null;
    this.hud.showMarks(catHead, round.strikes, CAT_LIMIT, false);
    this.demo(now);
  }

  // 당기는 중의 모습: 내 몸은 끄는 만큼 젖혀지고, 양말은 저쪽 끝에서 내 두 손까지 늘어나고, 붙든 곳은 떤다
  private pull(now: number, hero: Hero) {
    const { grab } = this;
    if (!grab) return;
    const end = this.endOf(grab.place);
    hero.strain(grab.pull, grab.tension, end);
    const isNook = grab.place !== "foot" && !(grab.place === "cat" && this.isBitten);
    if (isNook) this.nooks.grip(grab.place as Nook, grab.tension);
    // 팽팽하면 고양이가 움찔거린다 — 버티는 쪽이 보인다
    const isCatTaut = !isNook && grab.place === "cat" && grab.tension > 0.6;
    if (isCatTaut && this.cat && !this.cat.isBusy) this.cat.flinch(grab.tension);
    const time = now / 1000;
    // 양말의 잡힌 끝은 두 주먹 사이에 놓인다(손을 양말에 맞추지 않는다)
    const via = isNook ? this.nooks.viaOf(grab.place as Nook) : null,
      [ground, farGround] = isNook ? this.nooks.shelfOf(grab.place as Nook) : [0, 0];
    this.rope.isPinched = isNook && this.nooks.isSlit(grab.place as Nook);
    this.rope.stretch(end, hero.hands, grab.tension, grab.isLoose, time, via, ground, farGround);
  }

  // 들고 있는 것들을 제자리에: 내 왼손의 한 짝, 오른손의 꺼낸 것, 내 발의 한 짝, 고양이가 문 한 짝
  private carry(now: number, hero: Hero) {
    const swingPhase = now / 190,
      swing = Math.sin(swingPhase) * 0.09;
    const { grab } = this;
    // 든 한 짝은 가슴 아래 앞으로 내민 왼 주먹에 걸려 있다 — 두 손으로 당기는 동안에는 내려놓는다(찾는 무늬는 위 알약에도 있다)
    this.held.visible = this.isHolding && !grab;
    this.hang(this.held, hero.leftFist, swing);
    this.hang(this.pulled, hero.rightFist, -swing);
    // 내 발의 한 짝은 신발 위에 덧신겨 있다 — 다 벗길 때까지 발에 남는다
    if (this.worn.isLoose && hero.shoe) this.worn.fit(hero.shoe);
    if (this.wornMate.isLoose && hero.otherShoe) this.wornMate.fit(hero.otherShoe);
    const isWorn = this.isOnFoot || this.isResting;
    this.worn.root.visible = isWorn;
    hero.tuckShoes(isWorn, this.isResting);
    this.worn.root.position.copy(hero.foot);
    this.worn.root.quaternion.copy(hero.footTurn);
    this.wornMate.root.visible = this.isResting;
    this.wornMate.root.position.copy(hero.otherFoot);
    this.wornMate.root.quaternion.copy(hero.otherFootTurn);
    this.wad.visible = this.isBitten;
    this.bitten.visible = this.isBitten && grab?.place !== "cat";
    const { cat } = this;
    if (!this.bitten.visible || !cat) return;
    // 문 양말은 입에서 고양이가 보는 쪽 옆으로 늘어진다 — 목은 입 안의 뭉치에 묻혀 있다
    const flapPhase = now / 90,
      flap = Math.sin(flapPhase) * 0.12,
      heading = Math.sin(cat.root.rotation.y),
      droop = BITTEN_DROOP + heading * BITTEN_SWAY + flap;
    this.hang(this.bitten, cat.mouth, droop);
    // 양말의 목은 입 아래로 — 윗변이 턱에 걸리고 눈 쪽으로 올라오지 않는다
    this.bitten.position.y -= BITTEN_LOW;
  }

  // 양말을 주먹에 건다: 양말의 목이 주먹 속에 들고 그 아래로 늘어져 흔들린다(주먹이 가는 곳을 양말이 따라간다)
  private hang(sock: THREE.Mesh, fist: THREE.Vector3, swing: number) {
    const size = sock.scale.x * SOCK_LENGTH,
      cuffX = -0.21 * size,
      cuffY = 0.42 * size,
      deep = 0.14 * size,
      sine = Math.sin(swing),
      cosine = Math.cos(swing),
      x = cuffX * cosine - cuffY * sine,
      y = cuffX * sine + cuffY * cosine;
    sock.position.copy(fist);
    sock.position.x -= x;
    sock.position.y -= y;
    sock.position.z -= deep;
    sock.rotation.z = swing;
  }

  // 끝 장면의 카메라: 서랍이 닫히는 것을 가까이서 보고, 침대로 간다(목표 없이 놀 때는 방을 그대로 본다)
  private cutAt(now: number): Cut | null {
    if (this.clearedAt === null || !this.isGoalOn) return null;
    const since = now - this.clearedAt;
    if (since < CHEST_CUT_AT_MS) return null;
    return since < REST_AT_MS ? "chest" : null;
  }

  // 시작 시연: 처음 뒤지기 전에는 손이 같은 무늬의 발끝을 살짝 당겨 버티다가 확 잡아챈다
  private demo(now: number) {
    const { hunt } = this.round;
    if (this.startedAt !== null || !hunt) {
      this.hud.showFinger(null);
      return;
    }
    const lap = (now % DEMO_MS) / DEMO_MS,
      isPulling = lap < DEMO_END,
      press = isPulling ? 1 : 0,
      taut = demoPull(lap) * press,
      at = this.pointOf(hunt.home),
      // 화면 아래쪽의 발끝은 위로 끈다 — 손이 화면 밖으로 나가지 않는다
      isLow = at.y > this.canvas.clientHeight * 0.6,
      way = isLow ? -1 : 1;
    at.y += taut * PULL_REACH * way;
    // 시연의 손도 발끝을 끌어낸다(내 손가락이 잡고 있지 않을 때만)
    if (!this.grab && hunt.home !== "foot") this.nooks.tug(hunt.home, taut);
    at.y += taut * 20 * way;
    this.hud.showFinger(at, press);
  }

  private bodyBoxes(): BodyBoxes | null {
    const { hero } = this;
    if (!hero) return null;
    const box = new THREE.Box3(),
      low = hero.boxOf(KNEE_HIGH, box).clone(),
      all = hero.boxOf(CHIN_HIGH, box);
    return {
      low: [...low.min.toArray(), ...low.max.toArray()],
      all: [...all.min.toArray(), ...all.max.toArray()],
    };
  }

  private probe(): Probe {
    const now = performance.now(),
      { round, hero, cat } = this,
      { hunt } = round,
      { grab } = this,
      tug =
        grab?.tug && hunt
          ? {
              tension: grab.tension,
              isSlack: grab.isLoose,
              stage: grab.tug.stage,
              need: hunt.beat.holds.length,
            }
          : null,
      toes = (hunt?.toes ?? []).map((toe) => ({
        place: toe.nook,
        kind: toe.kind,
        ...this.pointOf(toe.nook),
      }));
    return {
      count: round.count,
      strikes: round.strikes,
      isCleared: round.isCleared,
      isBlocked: round.isBlocked(now),
      held: hunt?.kind ?? null,
      toes,
      tug,
      cat: { ...this.pointOf("cat"), isBiting: cat !== null && this.isBitten },
      foot: { ...this.pointOf("foot"), isSocked: hero !== null && this.worn.root.visible },
    };
  }
}

/* ─── 내부 ─────────────────────────── */

// 시연의 손이 그 박자(0..1)에 당긴 정도(0..1): 살짝 당겨 팽팽하게 버티다가, 확 잡아챈다
function demoPull(lap: number): number {
  const start = lap / DEMO_DRAWN,
    drawn = Math.min(1, start) * 0.3,
    trembling = lap * 90,
    tremble = lap < DEMO_YANK ? Math.sin(trembling) * 0.025 : 0,
    past = (lap - DEMO_YANK) / 0.07,
    yank = THREE.MathUtils.clamp(past, 0, 1);
  return drawn + tremble * drawn * 3 + yank * 0.7;
}
