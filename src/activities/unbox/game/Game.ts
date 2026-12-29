import * as THREE from "three";

import type { GameHost } from "@/activities/game";
import { ease } from "@/lib/avatar/motion";
import { fetchCast } from "@/lib/game-kit/fetch";
import { recordSeconds } from "@/lib/game-kit/frame";
import { Sounds } from "@/lib/game-kit/sound";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";
import { recordLine, recordText } from "@/lib/game-labels";

import { BUNDLE, MODELS, SOUNDS } from "./assets";
import { Cat, END_NOOKS, NOOKS, WIDE_NOOKS } from "./cat";
import { BOX_HEIGHT, toField, toWorld, TOP_Y } from "./field";
import { Goods } from "./goods";
import type { HeroAct } from "./hero";
import { Hero } from "./hero";
import { Hud } from "./hud";
import { Parcel } from "./parcel";
import type { Point } from "./path";
import { pointAt } from "./path";
import type { ProbeView } from "./probe";
import { openProbe } from "./probe";
import { Room } from "./room";
import type { Outcome } from "./round";
import {
  backTo,
  drag,
  isShortOfSticker,
  lift,
  NEXT_BOX_SECONDS,
  pawStop,
  press,
  shoo,
  startRound,
} from "./round";
import { Stage } from "./stage";
import { TapeArt } from "./tape";
import type { Tape } from "./tapes";
import { FIELD, GOAL, MARGIN } from "./tapes";
import {
  boxWord,
  CAT_AGAIN_WORD,
  CAT_WORD,
  HERE,
  OPENING,
  punchline,
  RING_TIP,
  RUSH_SLIP,
  slipWord,
  STICKER_SLIP,
} from "./words";

// 택배 왔다: 현관에 쌓인 택배 열 개를, 테이프를 따라 칼로 그어 뜯는다.
// 판정은 round 가 하고(상자 칸의 단위), 여기서는 손길을 상자 윗면의 자리로 옮겨 넘기고 무대의 것들에게 결과를 알린다

/** 한 프레임은 길어도 이만큼(초) — 다른 탭에 다녀와도 몸짓이 한꺼번에 흐르지 않게(시계는 벽시계라 그대로 흐른다) */
const MAX_STEP = 0.05;
/** 손짓 시연: 긋는 시간(초) · 다 긋고 쉬는 시간(초) */
const DEMO_DRAW = 1.3,
  DEMO_REST = 0.7,
  DEMO_LAP = DEMO_DRAW + DEMO_REST;
/** 끝 연출: 물건 사이에 벌렁 눕고 이번 판의 한 줄이 뜬다(LINE_AT 초부터 SHOW_AT 초까지 — 3초 넘게).
 * 그 뒤 끝 화면이 뜨고, SHOWN 초에 박스로 넘어간다 */
const LINE_AT = 0.9,
  SHOW_AT = 4.2,
  SHOWN_SECONDS = 3.2;
/** 깬 순간부터 이만큼(초)은 눌러도 넘어가지 않는다 — 마지막을 긋던 손이 다시 닿거나 연타하던 손에 눕는 장면이 넘어가지 않는다 */
const SKIP_FROM = 1.5;
/** 꺼낸 것을 보고 좋아하는 동안(초) · 삐끗하고 손을 터는 동안(초) */
const CHEER_SECONDS = 1.1,
  OOPS_SECONDS = 0.55;
/** 다음 상자는 그을 수 있기 이만큼(초) 전에 떨어진다 — 그 전에는 빈 상자가 날아가고 물건이 튀어나오는 것만 보인다 */
const DROP_LEAD = 0.36;
/** 누르고 이만큼(상자 칸)을 움직였는데 하나도 못 뜯었으면 처음 자리를 알려 준다 */
const LOST_AFTER = 50;
/** 위 판(시계 알약)의 아래 끝(px)에 머리 위 한마디가 뜰 자리를 더한 것 — 머리 꼭대기가 이보다 위로 가면 카메라가 물러난다 */
const HEAD_ROOM = 118,
  HEAD_ROOM_NARROW = 150,
  NARROW = 376;
/** 머리 위 한마디: 꼭대기에서 이만큼(px) 위에, 위 판 아래로는 이보다 올라가지 않는다 */
const WORD_ABOVE = 26,
  WORD_TOP = 94;
/** 누른 순간 손가락과 칼끝을 잇는 줄: 진하게 보이는 시간(초) · 그 뒤 누르는 동안 남는 진하기 */
const TIE_SECONDS = 0.7,
  TIE_FAINT = 0.3;
/** 스탠드는 마지막 상자부터 켜진다 — 그때 방은 밤이다 */
const LAMP_FROM = GOAL - 1;
/** 목표 없이 놀 때의 방 빛(노을이 든 채로 둔다) */
const ENDLESS_DUSK = 0.6;
/** 고양이가 칼이 멈추는 자리에서 이만큼(상자 칸) 더 간 데에 앉는다 */
const CAT_SEAT = 34;
/** 고양이가 테이프에서 옆으로 비켜 앉는 폭 · 상자 가장자리에서 떨어져 앉는 폭(상자 칸) */
const CAT_ASIDE = 62,
  CAT_EDGE = 30;
/** 빈 상자가 고양이 자리에 닿기까지(초) · 긋는 소리 사이(초) */
const FLING_SECONDS = 0.42,
  RIP_EVERY = 0.085;
/** 목표 없이 놀 때 문 옆에 늘 쌓여 있는 택배의 수 */
const ENDLESS_PILE = 4;
/** 대신 하는 손이 따라갈 길을 이만큼(상자 칸)마다 찍어 준다 */
const PROBE_EVERY = 6;

/** 무엇을 하는 중: 첫 손길 기다리기 · 뜯기 · 깨고 나서 */
type Phase = "ready" | "play" | "ending";

/** 택배 왔다 */
export class Game {
  private readonly stage: Stage;
  private readonly room = new Room();
  private readonly parcels = [new Parcel(), new Parcel(), new Parcel()];
  private readonly tapeArt = new TapeArt();
  private readonly goods = new Goods();
  private readonly cat = new Cat();
  private readonly sounds = new Sounds(SOUNDS);
  private readonly hud: Hud;
  private readonly sizer: ResizeObserver;
  private hero: Hero | null = null;
  private round = startRound(1);
  /** 지금 뜯는 상자(parcels 의 차례) */
  private live = 0;
  private phase: Phase = "ready";
  private phaseTime = 0;
  private isGoalOn = true;
  /** 처음 칼을 쥔 때(performance.now). 시계가 꺼져 있으면 null. 기록은 벽시계로 잰다 — 화면을 떠난 시간도 흐른다 */
  private startedAt: number | null = null;
  /** 손가락을 댄 자리(상자 칸). 상자 윗면을 벗어난 손길이면 null · 누른 손가락이 마지막으로 있던 화면 자리(px) */
  private lastAt: Point | null = null;
  private readonly lastPx = { x: 0, y: 0 };
  private cheerFor = 0;
  private oopsFor = 0;
  /** 다음 상자가 놓여 그을 수 있기까지 남은 시간(초) · 아직 안 떨어졌나 · 그동안 눌러 기다리는 손가락 */
  private arriveFor = 0;
  private isBoxDue = false;
  private waiting: number | null = null;
  /** 무대에 붙여 놓은 테이프 — 판정이 테이프를 뒤집으면(배우는 상자) 다시 붙인다 */
  private laid: Tape | null = null;
  /** 저녁이 온 만큼 · 스탠드가 켜진 만큼(0..1) */
  private dusk = 0;
  private night = 0;
  /** 꺼낸 물건이 날아간 쪽 */
  private look = 1;
  /** 이번에 누른 뒤 처음 자리를 알려 줬나 · 고양이에게 말을 걸었나 */
  private hasNudged = false;
  private hasToldCat = false;
  /** 이 상자에서 고양이가 뛰어들 차례를 기다리나 · 빈 상자가 놓이는 자리들 · 칼을 쥔 뒤 흐른 시간(초) */
  private isCatDue = false;
  private nooks = NOOKS;
  private heldFor = 0;
  /** 누른 손가락의 화면 자리(px) */
  private readonly touch = { x: 0, y: 0 };
  private close = 0;
  private sinceRip = 0;
  private isEndingShown = false;
  /** "고리까지 가서 떼"를 이 판에 이미 말했나 — 한 번만 말한다 */
  private hasToldRing = false;
  private endNote = "";
  private endTitle = "";
  private endExtra = "";
  private raf = 0;
  private last = 0;
  private stopped = false;
  private readonly knifeAt = new THREE.Vector3();
  private readonly spot = new THREE.Vector3();
  private closeProbe = () => {};

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly host: GameHost,
  ) {
    this.stage = new Stage(canvas);
    const { scene } = this.stage,
      roots = this.parcels.map((parcel) => parcel.root);
    scene.add(this.room.root, this.tapeArt.root, this.goods.root, this.cat.root, ...roots);
    const parent = canvas.parentElement ?? document.body,
      { sounds } = this;
    this.hud = new Hud(parent, GOAL, sounds.isMuted, {
      onLeave: () => host.onLeave(),
      onMute: (isMuted) => sounds.setMuted(isMuted),
    });
    // 긋는 동안 화면이 같이 밀리지 않게
    canvas.style.touchAction = "none";
    canvas.addEventListener("pointerdown", this.onDown);
    canvas.addEventListener("pointermove", this.onMove);
    canvas.addEventListener("pointerup", this.onUp);
    canvas.addEventListener("pointercancel", this.onUp);
    this.sizer = new ResizeObserver(() => this.resize());
    this.sizer.observe(canvas);
  }

  /** 내 아바타를 받아 현관에 앉힌다 */
  async open() {
    try {
      const actor = await fetchCast({
        bundle: BUNDLE,
        models: MODELS,
        locks: () => this.host.locks(),
        onProp: (key, scene) => this.goods.deliver(key, scene),
        onProgress: (ratio) => this.host.onProgress(ratio),
        isStopped: () => this.stopped,
      });
      if (!actor) return;
      this.hero = new Hero(actor);
      this.stage.scene.add(this.hero.root);
      this.fresh();
      this.resize();
      this.hud.frame.setClock(0);
      this.closeProbe = openProbe(() => this.view());
      this.last = performance.now();
      this.raf = requestAnimationFrame(this.tick);
      this.host.onProgress(1);
    } catch (err) {
      console.error("unbox", err);
      if (!this.stopped) this.host.onFail();
    }
  }

  /** 한 번 더: 열 개를 처음부터 */
  playAgain() {
    this.isGoalOn = true;
    this.fresh();
    this.hud.frame.setClock(0);
    this.hud.frame.showTip(true);
  }

  /** 박스를 닫고 계속 논다: 목표도 시계도 없이 상자가 끝없이 온다 */
  keepPlaying() {
    this.isGoalOn = false;
    this.fresh();
    this.hud.frame.setClock(null);
    this.hud.frame.showTip(false);
    this.go("play");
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
    this.hud.dispose();
    this.sounds.dispose();
    this.hero?.dispose();
    for (const part of [this.room, this.tapeArt, this.goods, this.cat, ...this.parcels])
      part.dispose();
    this.stage.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  // 새 판: 테이프가 놓이는 모양을 새로 뽑고 무대를 처음으로
  private fresh() {
    const pick = Math.random() * 0x7fffffff,
      seed = Math.floor(pick),
      // 목표 없이 계속 놀 때는 열 개를 뜯은 뒤의 상자부터 — 배우는 상자는 다시 나오지 않는다
      from = this.isGoalOn ? 0 : GOAL;
    this.round = startRound(seed, from);
    this.startedAt = null;
    this.lastAt = null;
    this.isEndingShown = false;
    this.hasToldRing = false;
    this.cheerFor = 0;
    this.oopsFor = 0;
    this.arriveFor = 0;
    this.isBoxDue = false;
    this.waiting = null;
    this.hasToldCat = false;
    this.isCatDue = false;
    this.live = 0;
    this.parcels.forEach((parcel, index) => {
      parcel.place(false);
      parcel.root.visible = index === 0;
    });
    this.tapeArt.root.visible = true;
    this.relay();
    this.goods.reset(seed);
    this.cat.reset();
    // 계속 놀 때의 첫 상자는 고양이가 앉는 무늬일 수 있다 — 숨긴 채 두면 보이지 않는 고양이가 칼을 막는다
    const { tape } = this.round;
    this.isCatDue = tape.paw !== null && tape.pawFrom > 0;
    if (tape.paw !== null && !this.isCatDue) this.seatCat(tape, 0.12);
    this.hero?.reset();
    this.hud.frame.clear();
    this.go("ready");
    this.greet();
  }

  // 첫 상자 앞의 한마디(목표를 세는 판만): 처음 칼을 쥘 때까지 떠 있다
  private greet() {
    this.hud.hush();
    if (this.phase !== "ready" || !this.isGoalOn || !this.hero) return;
    this.say(OPENING, true);
  }

  private go(phase: Phase) {
    this.phase = phase;
    this.phaseTime = 0;
  }

  private resize() {
    this.stage.resize();
    const { clientWidth, clientHeight } = this.canvas,
      isLow = clientWidth > clientHeight;
    this.hud.stepAside(isLow);
    this.nooks = isLow ? WIDE_NOOKS : NOOKS;
    this.goods.fit(isLow);
    this.step(0);
    this.clearHead();
    this.greet();
  }

  // 머리 장식이 큰 사람: 꼭대기가 위 판에 가리지 않을 때까지 카메라가 조금씩 물러난다
  private clearHead() {
    const { hero, stage } = this;
    if (!hero || this.phase === "ending") return;
    // 눕힌 폰에서는 위 판이 옆으로 비켜 있고 한마디도 얼굴 옆에 뜬다 — 화면 위 끝까지 쓴다
    const { clientWidth, clientHeight } = this.canvas,
      room = clientWidth < NARROW ? HEAD_ROOM_NARROW : HEAD_ROOM,
      ceiling = clientWidth > clientHeight ? 8 : room;
    for (let k = 0; k < 16 && stage.project(hero.tallest).y < ceiling; k += 1)
      if (!stage.backOff()) break;
  }

  // 판정의 테이프를 무대에 붙인다
  private relay() {
    this.laid = this.round.tape;
    this.tapeArt.lay(this.laid);
  }

  private readonly tick = (now: number) => {
    const elapsed = (now - this.last) / 1000,
      dt = Math.min(elapsed, MAX_STEP);
    this.last = now;
    this.step(dt);
    this.raf = requestAnimationFrame(this.tick);
  };

  // 한 프레임: 무대의 것들을 움직이고 그린다
  private step(dt: number) {
    const { round, hero, stage } = this;
    this.phaseTime += dt;
    this.cheerFor -= dt;
    this.oopsFor -= dt;
    this.sinceRip += dt;
    this.close *= 1 - ease(6, dt);
    if (this.phase === "ending") this.end();
    if (this.isGoalOn && this.startedAt !== null) {
      const seconds = (performance.now() - this.startedAt) / 1000;
      this.hud.frame.setClock(seconds);
    }
    this.arrive(dt);
    const now = performance.now() / 1000;
    if (shoo(round, now)) this.cat.goHome();
    if (this.isCatDue && round.cut >= round.tape.pawFrom) this.pounce();
    this.heldFor += dt;
    this.tie();
    if (round.tape !== this.laid) this.relay();
    const opened = this.isGoalOn ? round.opened : round.opened - GOAL,
      piled = this.isGoalOn ? GOAL - round.opened - 1 : ENDLESS_PILE,
      liveBox = this.parcels[this.live],
      tension = Math.max(this.close, round.haste),
      isHeld = round.knife !== null,
      isDemoDown = this.isDemoDown(),
      heat = this.heatNow();
    this.hud.setOpened(opened, this.isGoalOn);
    this.room.setWaiting(piled);
    this.dim(dt);
    for (const parcel of this.parcels) parcel.update(dt);
    this.tapeArt.root.position.y = liveBox.root.position.y;
    this.tapeArt.update(dt, {
      cut: round.cut,
      start: this.phase === "ready" ? this.demoAlong() : round.cut,
      isHeld,
      isDemoDown,
      kept: backTo(round.tape, round.cut),
      heat,
    });
    this.cat.update(dt);
    this.findKnife();
    if (hero) {
      hero.update({
        dt,
        act: this.actNow(),
        knife: this.knifeAt,
        isDown: isHeld || isDemoDown,
        tension,
        look: this.look,
        heat,
      });
    }
    this.goods.update(dt);
    stage.update(dt, this.phase === "ending");
    stage.render();
  }

  // 다음 상자가 놓이는 동안: 때가 되면 상자가 떨어지고, 다 놓이면 누르고 기다리던 손가락이 칼을 쥔다
  private arrive(dt: number) {
    if (this.arriveFor <= 0) return;
    this.arriveFor -= dt;
    if (this.isBoxDue && this.arriveFor <= DROP_LEAD) this.dropBox();
    if (this.arriveFor > 0 || this.waiting === null) return;
    const finger = this.waiting,
      now = performance.now() / 1000;
    this.waiting = null;
    this.grab(finger, now);
  }

  // 새 상자가 툭 떨어진다. 고양이가 앉는 상자면 고양이가 그 위로 뛰어오른다
  private dropBox() {
    const { round } = this,
      { tape } = round,
      next = (this.live + 1) % this.parcels.length;
    this.isBoxDue = false;
    this.live = next;
    this.parcels[next].place(true);
    this.tapeArt.root.visible = true;
    this.relay();
    this.isCatDue = tape.paw !== null && tape.pawFrom > 0;
    if (tape.paw !== null && !this.isCatDue) this.seatCat(tape, 0.12);
  }

  // 고양이가 칼이 멈추는 자리 바로 너머, 테이프 옆(상자 가장자리 쪽)에 올라앉는다 — 남은 테이프를 깔고 앉지 않는다
  private seatCat(tape: Tape, delay: number) {
    const paw = tape.paw ?? 0,
      beyond = paw + CAT_SEAT,
      seat = pointAt(tape.line, beyond),
      before = beyond - 6,
      after = beyond + 6,
      back = pointAt(tape.line, before),
      front = pointAt(tape.line, after),
      beside = besideTape(seat, back, front),
      { x, z } = toWorld(beside);
    this.spot.set(x, BOX_HEIGHT, z);
    this.cat.perch(this.spot, delay);
  }

  // 긋는 도중에 고양이가 다시 뛰어든다
  private pounce() {
    this.isCatDue = false;
    this.seatCat(this.round.tape, 0);
    this.sounds.play("meow", 1.35);
    buzz(14);
  }

  // 누른 손가락에서 칼끝까지 가는 줄: 누른 순간 진하게, 누르는 동안은 옅게 남는다
  private tie() {
    const { round, stage } = this,
      isHeld = round.knife !== null && this.phase === "play",
      left = 1 - this.heldFor / TIE_SECONDS,
      strength = Math.max(TIE_FAINT, left),
      to = stage.project(this.knifeAt);
    const from = isHeld ? this.touch : null;
    this.hud.tie(from, to, strength);
  }

  // 방의 빛: 상자를 뜯을 때마다 한 단계씩 낮 → 노을 → 보랏빛 → 밤. 마지막 상자에서 스탠드가 켜지고 방은 어둑해진다
  private dim(dt: number) {
    const { opened } = this.round,
      share = opened / LAMP_FROM,
      gone = Math.min(1, share),
      level = this.isGoalOn ? gone : ENDLESS_DUSK,
      isLit = this.isGoalOn && (opened >= LAMP_FROM || this.phase === "ending"),
      lit = Number(isLit);
    this.dusk += (level - this.dusk) * ease(2.5, dt);
    this.night += (lit - this.night) * ease(1.6, dt);
    const lampAt = this.stage.project(this.room.lampSpot);
    this.stage.setDusk(this.dusk, this.night, lampAt);
    this.room.setDusk(this.dusk, this.night);
  }

  // 살살 구간을 긋는 중이면 그 빠르기(한계의 몇 배), 아니면 -1
  private heatNow(): number {
    const { round } = this,
      { cut } = round,
      isIn = round.tape.gentles.some((span) => cut > span.from - 4 && cut < span.to);
    return round.knife !== null && isIn ? round.haste : -1;
  }

  // 사람의 몸짓: 칼을 쥐고 있으면 늘 긋는다 — 좋아하기와 손 털기는 손을 뗀 동안만
  private actNow(): HeroAct {
    if (this.phase === "ending") return "flop";
    if (this.round.knife) return "cut";
    if (this.oopsFor > 0) return "oops";
    return this.cheerFor > 0 ? "cheer" : "cut";
  }

  // 칼의 자리(무대): 쥐고 있으면 칼, 아니면 뜯긴 데의 끝, 시작 전에는 시연하는 자리
  private findKnife() {
    const { round } = this,
      { line } = round.tape,
      along = this.phase === "ready" ? this.demoAlong() : round.cut,
      at = round.knife ?? pointAt(line, along),
      { x, z } = toWorld(at);
    this.knifeAt.set(x, TOP_Y, z);
  }

  private readonly onDown = (e: PointerEvent) => {
    if (this.phase === "ending") {
      this.skip();
      return;
    }
    if (!this.hero || this.round.finger !== null || this.waiting !== null) return;
    this.lastAt = this.fieldAt(e);
    this.lastPx.x = e.clientX;
    this.lastPx.y = e.clientY;
    this.touch.x = e.clientX;
    this.touch.y = e.clientY;
    if (this.canvas.hasPointerCapture?.(e.pointerId) === false)
      this.canvas.setPointerCapture(e.pointerId);
    // 다음 상자가 놓이는 중이면 누른 채 기다렸다가 쥔다
    const at = e.timeStamp / 1000;
    if (this.arriveFor > 0) this.waiting = e.pointerId;
    else this.grab(e.pointerId, at);
  };

  // 칼을 쥔다(at: 그때, 초)
  private grab(finger: number, at: number) {
    if (!press(this.round, finger, at, this.lastAt ?? undefined)) return;
    this.oopsFor = 0;
    this.cheerFor = 0;
    this.hasNudged = false;
    this.heldFor = 0;
    this.tapeArt.ping();
    if (this.phase === "ready") this.begin();
  }

  private readonly onMove = (e: PointerEvent) => {
    if (this.waiting === e.pointerId) {
      this.lastAt = this.fieldAt(e);
      this.lastPx.x = e.clientX;
      this.lastPx.y = e.clientY;
    }
    if (this.round.finger !== e.pointerId || this.phase !== "play") return;
    this.touch.x = e.clientX;
    this.touch.y = e.clientY;
    // 브라우저가 한 프레임에 묶어 준 움직임을 풀어서 본다 — 모서리를 돈 손의 길이 그대로 들어온다
    const packed = e.getCoalescedEvents?.() ?? [],
      moves = packed.length > 0 ? packed : [e];
    for (const move of moves) {
      const overX = move.clientX - this.lastPx.x,
        overY = move.clientY - this.lastPx.y,
        gone = this.movedBy(overX, overY);
      this.lastPx.x = move.clientX;
      this.lastPx.y = move.clientY;
      if (!gone) continue;
      // 손길이 온 때로 빠르기를 잰다 — 화면이 끊겨 늦게 받아도 손이 움직인 때 그대로다
      const at = move.timeStamp / 1000,
        out = drag(this.round, e.pointerId, gone.x, gone.y, at);
      this.react(out);
      if (out === "slip" || out === "astray" || out === "open" || out === "clear") break;
    }
  };

  private readonly onUp = (e: PointerEvent) => {
    if (this.waiting === e.pointerId) this.waiting = null;
    const { round } = this,
      { tape, cut } = round,
      isShort = round.knife !== null && isShortOfSticker(tape, cut),
      isHop = lift(round, e.pointerId);
    if (isHop) {
      this.sounds.play("hop");
      buzz(10);
      return;
    }
    if (!isShort || this.hasToldRing || this.phase !== "play") return;
    this.hasToldRing = true;
    this.say(RING_TIP);
  };

  // 손가락이 화면에서 (overX, overY)px 움직였을 때 칼이 상자 윗면에서 갈 만큼(상자 칸). 칼이 화면에서 손가락과 똑같이 움직이게
  // 칼의 자리에서 잰다 — 칼에서 떨어진 데(상자 앞 바닥, 깃발 쪽)를 누르고 그어도 보이는 테이프를 따라 그으면 칼이 테이프를 따라간다
  private movedBy(overX: number, overY: number): Point | null {
    const { knife } = this.round;
    if (!knife) return null;
    const { x, z } = toWorld(knife);
    this.spot.set(x, TOP_Y, z);
    const on = this.stage.project(this.spot),
      box = this.canvas.getBoundingClientRect(),
      toX = box.left + on.x + overX,
      toY = box.top + on.y + overY,
      hit = this.stage.onTop(toX, toY);
    if (!hit) return null;
    const there = toField(hit.x, hit.z);
    return { x: there.x - knife.x, y: there.y - knife.y };
  }

  // 손길이 가리키는 상자 윗면의 자리(상자 칸) — 어느 끝에 가까이 댔는지 본다
  private fieldAt(e: PointerEvent): Point | null {
    const hit = this.stage.onTop(e.clientX, e.clientY);
    return hit ? toField(hit.x, hit.z) : null;
  }

  // 처음 칼을 쥐었다: 시계를 켠다
  private begin() {
    this.startedAt = performance.now();
    this.host.onRound();
    this.go("play");
    this.hud.frame.showTip(false);
    this.hud.hush();
  }

  // 판정의 결과에 무대가 답한다
  private react(out: Outcome) {
    const { round, sounds } = this;
    if (out === "close") this.close = 1;
    if ((out === "cut" || out === "close") && this.sinceRip > RIP_EVERY) {
      // 끝으로 갈수록 소리가 높아진다
      const pitch = 0.85 + (round.cut / round.tape.line.total) * 0.5;
      this.sinceRip = 0;
      sounds.play("rip", pitch);
    }
    if (out === "slip") {
      const said = { sticker: STICKER_SLIP, rush: RUSH_SLIP, edge: slipWord(round.slips) };
      this.oopsFor = OOPS_SECONDS;
      this.parcels[this.live].rattle();
      this.cat.startle();
      this.stage.bump(0.8);
      if (round.slipAt) this.tapeArt.scar(round.slipAt);
      sounds.play("slip");
      buzz([30, 40, 30]);
      // 벗어난 손끝 바로 위에 뜬다
      const word = said[round.slipCause ?? "edge"],
        above = this.touch.y - 64;
      this.sayAt(word, this.touch.x, above);
    }
    const isStuck = round.knife !== null && round.cut === round.pressedCut,
      isLost = out === "none" && isStuck && round.stroke > LOST_AFTER;
    if (out === "astray" || (isLost && !this.hasNudged)) this.pointOut();
    if (out === "bump") this.meetCat();
    if (out === "open" || out === "clear") this.unpack(out === "clear" && this.isGoalOn);
  }

  // 엉뚱한 데를 긋는 손에게: 처음 자리의 손 그림이 튀고 그 위에 "여기서부터"
  private pointOut() {
    const { round } = this,
      from = pointAt(round.tape.line, round.cut),
      { x, z } = toWorld(from);
    this.hasNudged = true;
    this.tapeArt.nudge();
    this.spot.set(x, TOP_Y, z);
    const at = this.stage.project(this.spot),
      above = at.y - 78;
    this.sayAt(HERE, at.x, above);
    buzz(8);
  }

  // 칼이 고양이에 닿았다: 꿈틀하고, 처음이면 한마디
  private meetCat() {
    this.cat.poke();
    if (this.hasToldCat) return;
    this.hasToldCat = true;
    this.sounds.play("meow", 1.2);
    const isAgain = this.round.tape.pawFrom > 0,
      word = isAgain ? CAT_AGAIN_WORD : CAT_WORD;
    this.say(word);
  }

  // 상자 하나를 뜯었다: 빈 상자는 고양이에게 날아가고, 물건이 옆으로 튀어나오고, 조금 뒤에 새 상자가 놓인다
  private unpack(isLast: boolean) {
    const { round, sounds } = this,
      slot = round.opened - 1,
      spot = slot % this.nooks.length,
      // 마지막 상자: 사람이 누울 자리를 비우게 빈 상자들이 왼쪽으로 밀려난다
      nook = isLast ? END_NOOKS[spot] : this.nooks[spot],
      next = round.tape,
      isCatStaying = next.paw !== null && next.pawFrom === 0,
      word = this.isGoalOn ? boxWord(round.opened) : null;
    this.parcels[this.live].fling(nook);
    if (isLast) this.shove(spot);
    // 다음 상자에 올라앉을 고양이는 빈 상자로 가지 않는다
    if (!isCatStaying || isLast) this.cat.moveTo(nook, FLING_SECONDS);
    this.goods.pop(slot);
    this.look = this.goods.sideOf(slot);
    this.cheerFor = CHEER_SECONDS;
    this.hasToldCat = false;
    this.tapeArt.root.visible = false;
    this.arriveFor = NEXT_BOX_SECONDS;
    this.isBoxDue = !isLast;
    // 같은 소리가 이어지니 상자마다 높이를 조금씩 바꾼다
    const openPitch = 0.9 + (slot % 5) * 0.06,
      meowPitch = 0.9 + (slot % 3) * 0.12,
      landsIn = FLING_SECONDS * 1000;
    sounds.play("open", openPitch);
    this.hud.frame.after(landsIn, () => sounds.play("meow", meowPitch));
    buzz(12);
    if (word) this.say(word);
    else this.hud.hush();
    if (isLast) this.finish();
  }

  // 끝: 먼저 놓여 있던 빈 상자 둘도 저마다 왼쪽 벽 쪽으로 밀려난다(spot: 방금 뜯은 상자가 가는 자리)
  private shove(spot: number) {
    const count = this.parcels.length,
      under = this.parcels[(this.live + 1) % count],
      other = this.parcels[(this.live + 2) % count],
      rest = 1 - spot;
    if (under.root.visible) under.fling(END_NOOKS[2]);
    if (other.root.visible) other.fling(END_NOOKS[rest]);
  }

  // 사람 얼굴 곁에 한마디: 세로 화면은 머리 위, 눕힌 폰은 얼굴 옆(머리 위에는 자리가 없다)
  private say(word: string, isStaying = false) {
    const { hero, canvas } = this;
    if (!hero) return;
    const at = this.stage.project(hero.headSpot),
      crown = this.stage.project(hero.crown),
      width = canvas.clientWidth,
      isLow = width > canvas.clientHeight,
      // 눕힌 폰: 왼쪽에 앉은 사람의 머리 오른쪽 위, 상자 너머의 빈 벽에
      aside = at.x + width * 0.22,
      beside = crown.y + 30,
      over = crown.y - WORD_ABOVE,
      above = Math.max(WORD_TOP, over);
    const x = isLow ? aside : at.x,
      y = isLow ? beside : above;
    this.sayAt(word, x, y, isStaying);
  }

  // 화면의 자리(px)에 한마디 — 화면 밖으로 나가지 않게 당긴다
  private sayAt(word: string, x: number, y: number, isStaying = false) {
    const width = this.canvas.clientWidth,
      height = this.canvas.clientHeight,
      left = width * 0.3,
      right = width * 0.7,
      low = height - 60,
      clampedX = THREE.MathUtils.clamp(x, left, right),
      clampedY = THREE.MathUtils.clamp(y, 40, low),
      maxWidth = width - 28;
    this.hud.say(word, { x: clampedX, y: clampedY, maxWidth }, isStaying);
  }

  // 깼다: 시계를 멈추고 알린다. 끝 화면에 쓸 글은 이때 정해 둔다(onClear 가 이번 기록을 적기 전에 내 최고를 읽는다)
  private finish() {
    const started = this.startedAt ?? performance.now(),
      elapsed = performance.now() - started,
      seconds = recordSeconds(elapsed),
      before = this.host.best();
    this.startedAt = null;
    this.go("ending");
    this.endNote = punchline(this.round.slips, this.round.slipsBy, this.round.causesBy);
    this.endTitle = recordText(seconds);
    this.endExtra = recordLine(seconds, before) ?? "";
    this.hud.frame.setClock(seconds);
    this.hud.frame.after(500, () => this.goods.surround());
    // 누운 사람의 발치에 이번 판의 한 줄 — 끝 화면이 뜰 때까지 떠 있다
    this.hud.frame.after(LINE_AT * 1000, () => {
      const { clientWidth, clientHeight } = this.canvas,
        middle = clientWidth / 2,
        low = clientHeight * 0.84;
      this.sayAt(this.endNote, middle, low, true);
    });
    this.sounds.play("win");
    buzz(80);
    this.host.onClear({ seconds });
  }

  // 끝 연출: 물건 사이에 벌렁 눕고 한 줄 → 끝 화면 → 박스
  private end() {
    if (this.isEndingShown || this.phaseTime < SHOW_AT) return;
    this.isEndingShown = true;
    this.hud.hush();
    this.hud.frame.showEnding(this.endNote, this.endTitle, 46, this.endExtra);
    this.hud.frame.after(SHOWN_SECONDS * 1000, () => this.host.onFinished());
  }

  // 끝 연출을 눌러 넘긴다(끝 화면이 뜨기 전에만 — 끝 화면은 기록을 읽을 틈이라 그대로 둔다)
  private skip() {
    if (this.phaseTime < SKIP_FROM) return;
    this.phaseTime = Math.max(this.phaseTime, SHOW_AT);
  }

  // 시작 전의 손짓 시연: 사람이 첫 테이프 위로 칼을 처음부터 끝까지 가져가 보고, 잠깐 쉬고, 다시
  private demoAlong(): number {
    const { total } = this.round.tape.line,
      lap = this.phaseTime % DEMO_LAP,
      drawn = lap / DEMO_DRAW,
      ratio = Math.min(1, drawn),
      eased = ratio * ratio * (3 - 2 * ratio);
    return REDUCED_MOTION ? 0 : total * eased;
  }

  private isDemoDown(): boolean {
    return this.phase === "ready" && this.phaseTime % DEMO_LAP < DEMO_DRAW;
  }

  // 시험 창구가 읽어 가는 지금의 모습(읽기만 한다)
  private view(): ProbeView {
    const { round, stage } = this,
      { line, stickers, gentles } = round.tape,
      wall = pawStop(round),
      path: ProbeView["path"] = [];
    for (let along = 0; along <= line.total; along += PROBE_EVERY) {
      const spot = pointAt(line, along),
        { x, z } = toWorld(spot);
      this.spot.set(x, TOP_Y, z);
      const onScreen = stage.project(this.spot);
      path.push({ along, ...onScreen });
    }
    return {
      phase: this.phase,
      opened: round.opened,
      cut: round.cut,
      total: line.total,
      isHeld: round.knife !== null,
      canPress: this.arriveFor <= 0,
      paw: Number.isFinite(wall) ? wall : null,
      dusk: this.dusk,
      slips: round.slips,
      stickers,
      gentles,
      path,
      knife: stage.project(this.knifeAt),
      hero: this.hero?.probe() ?? null,
    };
  }
}

/* ─── 내부 ─────────────────────────── */

// 테이프 위의 자리(at) 옆으로 비켜난 자리: 테이프가 뻗는 쪽(from → to)에 수직으로, 상자 가장자리 쪽을 먼저 고른다(자리가 모자라면 안쪽)
function besideTape(at: Point, from: Point, to: Point): Point {
  const dx = to.x - from.x,
    dy = to.y - from.y,
    long = Math.hypot(dx, dy) || 1,
    nx = -dy / long,
    ny = dx / long,
    middle = FIELD / 2,
    outward = (at.x - middle) * nx + (at.y - middle) * ny,
    side = outward >= 0 ? 1 : -1,
    low = CAT_EDGE - MARGIN,
    high = FIELD + MARGIN - CAT_EDGE,
    step = (way: number): Point => {
      const x = at.x + nx * CAT_ASIDE * way,
        y = at.y + ny * CAT_ASIDE * way;
      return { x: THREE.MathUtils.clamp(x, low, high), y: THREE.MathUtils.clamp(y, low, high) };
    },
    out = step(side),
    gapX = out.x - at.x,
    gapY = out.y - at.y,
    room = Math.hypot(gapX, gapY);
  return room >= CAT_ASIDE * 0.8 ? out : step(-side);
}

// 떨림(되는 기기만)
function buzz(pattern: number | number[]) {
  if (typeof navigator.vibrate === "function") navigator.vibrate(pattern);
}
