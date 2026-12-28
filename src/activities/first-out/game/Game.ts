import * as THREE from "three";

import type { GameHost } from "@/activities/game";
import { fetchCast } from "@/lib/game-kit/fetch";
import { recordSeconds } from "@/lib/game-kit/frame";
import { Sounds } from "@/lib/game-kit/sound";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";
import { recordLine, recordText } from "@/lib/game-labels";

import type { ModelKey } from "./assets";
import { BUNDLE, MODELS, SOUNDS } from "./assets";
import type { Board } from "./board";
import { MINE } from "./board";
import { Cars } from "./cars";
import { Mate } from "./mate";
import { scrapModel } from "./props";
import { dealFree, dealRound } from "./deal";
import { farewell } from "./farewell";
import { buzz } from "./feel";
import { cellOf, HALF, middleOf, stanceOf, swipeOf } from "./grid";
import { Hero } from "./hero";
import { Hud } from "./hud";
import { Lot } from "./lot";
import { openProbe } from "./probe";
import type { Pushed, Round, Shove } from "./round";
import { blockerOf, carNear } from "./round";
import { DAYS } from "./rules";
import { Stage } from "./stage";

/** 한 프레임이 이보다 길게 건너뛰지 않는다(초) — 탭을 벗어났다 돌아와도 차가 튀지 않는다 */
const FRAME_MAX = 0.05;
/** 아바타가 달려가 닿은 뒤에 차가 구르기 시작한다(초) */
const ROLL_AFTER = 0.13;
/** 빠져나가는 시간 가운데: 지붕에 올라타는 때 · 달려 나가기 시작하는 때 · 막은 차들을 치우는 때(0..1) */
const HOP_ON_AT = 0.16,
  DRIVE_FROM = 0.3,
  CLEAR_AT = 0.62;
/** 내 차가 출구 밖으로 달려 나가는 거리(칸): 다음 날로 넘어갈 때 · 다 깨고 오르막에 설 때 */
const DRIVE_AWAY = 8,
  DRIVE_FINAL = 3.3;
/** 아바타가 내 차 뒤에 서는 자리(주차장 가운데에서 앞으로, m) */
const HOME_Z = HALF + 2.05;
/** 이어서 밀 때마다 소리가 높아진다: 이어진 것으로 치는 사이(ms) · 한 번에 오르는 만큼 · 끝 */
const CHAIN_MS = 1700,
  CHAIN_STEP = 0.07,
  CHAIN_MAX = 6;
/** 끝 화면이 뜨기까지 · 떠 있는 동안(ms) · 번지기 시작하는 높이(%) */
const ENDING_AFTER_MS = 1500,
  ENDING_MS = 2300,
  ENDING_FROM = 30;
/** 말풍선: 전화 · 굴러오는 차 */
const CALL_SAYS = "“차 좀 빼 주세요”",
  ROLL_SAYS = "어어, 굴러온다! 막아요!";
/** 폰이 떠는 박자(ms): 전화 · 엉덩방아 */
const CALL_BUZZ = [70, 90, 70],
  FLOP_BUZZ = [25, 40, 25];

/** 차 좀 뺄게요: 퇴근길 주차장에서 막은 차를 밀어 길을 내고 내 차를 뺀다(월요일부터 금요일까지) */
export class Game {
  private readonly stage: Stage;
  private readonly lot = new Lot();
  private readonly cars: Cars;
  private readonly mate: Mate;
  private readonly hud: Hud;
  private readonly sounds = new Sounds(SOUNDS);
  private readonly sizer: ResizeObserver;
  private readonly touchAction: string;
  private readonly closeProbe: () => void;
  private readonly touched = new THREE.Vector3();
  private readonly roof = new THREE.Vector3();
  private readonly spot = new THREE.Vector3();
  private hero: Hero | null = null;
  private readonly models = new Map<ModelKey, THREE.Group>();
  private round!: Round;
  private picks: string[] = [];
  private note = "";
  private isGoalOn = true;
  private opened = 0;
  /** 손가락이 얹힌 차와 얹은 자리(무대, m) */
  private hold: { pointer: number; car: number; x: number; z: number } | null = null;
  private hint: Shove | null = null;
  private chain = 0;
  private chainAt = 0;
  private wasRinging = false;
  private wasRolling = false;
  private hasHoppedOn = false;
  private hasCleared = false;
  private raf = 0;
  private last = 0;
  private stopped = false;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly host: GameHost,
  ) {
    this.stage = new Stage(canvas);
    this.cars = new Cars({
      onStop: (index) => this.onStop(index),
      onLand: (index) => this.onLand(index),
    });
    this.mate = new Mate(this.lot.perch);
    this.stage.scene.add(this.lot.root, this.cars.root, this.mate.root);
    const parent = canvas.parentElement ?? document.body;
    this.hud = new Hud(parent, this.sounds.isMuted, {
      onLeave: () => host.onLeave(),
      onMute: (isMuted) => this.sounds.setMuted(isMuted),
    });
    this.touchAction = canvas.style.touchAction;
    canvas.style.touchAction = "none";
    this.deal(false);
    this.sizer = new ResizeObserver(() => {
      this.stage.resize();
      if (this.hero) this.stage.render();
    });
    this.sizer.observe(canvas);
    canvas.addEventListener("pointerdown", this.onDown);
    canvas.addEventListener("pointermove", this.onMove);
    canvas.addEventListener("pointerup", this.onUp);
    canvas.addEventListener("pointercancel", this.onUp);
    this.closeProbe = openProbe({
      round: () => this.round,
      hint: () => this.hint,
      project: (x, z) => this.stage.project(this.spot.set(x, 0.4, z)),
    });
  }

  /** 아바타를 받아 내 차 뒤에 세운다 */
  async open() {
    try {
      const actor = await fetchCast({
        bundle: BUNDLE,
        models: MODELS,
        locks: () => this.host.locks(),
        onProp: (key, scene) => this.models.set(key as ModelKey, scene),
        onProgress: (ratio) => this.host.onProgress(ratio),
        isStopped: () => this.stopped,
      });
      if (!actor) return;
      this.useModels();
      this.hero = new Hero(actor);
      this.stage.scene.add(this.hero.root, this.hero.prop);
      this.standHome(false);
      this.last = performance.now();
      this.raf = requestAnimationFrame(this.tick);
      this.host.onProgress(1);
    } catch (err) {
      console.error("first-out", err);
      if (!this.stopped) this.host.onFail();
    }
  }

  /** 한 번 더: 월요일부터, 다른 판으로 */
  playAgain() {
    this.hud.frame.clear();
    this.isGoalOn = true;
    this.deal(true);
  }

  /** 박스를 닫고 계속 논다: 판이 끝없이 나온다(시계 없이) */
  keepPlaying() {
    this.hud.frame.clear();
    this.isGoalOn = false;
    this.dealFree();
  }

  /** 멈추고 만든 것을 모두 치운다 */
  stop() {
    this.stopped = true;
    cancelAnimationFrame(this.raf);
    this.sizer.disconnect();
    this.closeProbe();
    this.canvas.removeEventListener("pointerdown", this.onDown);
    this.canvas.removeEventListener("pointermove", this.onMove);
    this.canvas.removeEventListener("pointerup", this.onUp);
    this.canvas.removeEventListener("pointercancel", this.onUp);
    this.canvas.style.touchAction = this.touchAction;
    this.hud.frame.dispose();
    this.sounds.dispose();
    this.hero?.dispose();
    this.mate.dispose();
    for (const model of this.models.values()) scrapModel(model);
    this.cars.dispose();
    this.lot.dispose();
    this.stage.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  private deal(isDropping: boolean) {
    const isBack = this.host.best() !== undefined,
      dealt = dealRound(Math.random, this.picks, isBack);
    this.picks = dealt.seen;
    this.enter(dealt.round, isDropping);
    this.hud.frame.setClock(0);
  }

  private dealFree() {
    const dealt = dealFree(Math.random, this.picks);
    this.picks = dealt.seen;
    this.enter(dealt.round, true);
    this.hud.frame.setClock(null);
  }

  private enter(round: Round, isDropping: boolean) {
    this.round = round;
    this.opened = 0;
    this.hasCleared = false;
    this.chain = 0;
    this.layDay(isDropping);
    this.hud.frame.showTip(this.isGoalOn);
  }

  // 지금 날의 판을 무대에 세운다
  private layDay(isDropping: boolean) {
    const { board, dayAt } = this.round;
    this.hold = null;
    this.hint = null;
    this.hasHoppedOn = false;
    this.wasRolling = false;
    this.lot.setPillars(board.pillars);
    const mark = this.isGoalOn ? DAYS[dayAt].mark : "오늘",
      shownDay = this.isGoalOn ? dayAt : null;
    this.lot.setDay(mark);
    this.lot.setOpen(false);
    this.cars.lay(board, isDropping);
    this.standHome(isDropping);
    this.hud.setDay(shownDay, this.opened);
  }

  // 받은 소품 모델을 무대에 쓴다: 차와 버스, 짝인 양, 정류장과 꽃. 깔려 있던 판은 모델로 다시 세운다
  private useModels() {
    const { models } = this,
      car = models.get("car") ?? null,
      bus = models.get("bus") ?? null,
      sheep = models.get("sheep"),
      stop = models.get("stop") ?? null,
      flower = models.get("flower") ?? null;
    this.cars.setModels({ car, bus });
    this.cars.lay(this.round.board, false);
    if (sheep) this.mate.wear(sheep);
    this.lot.addProps({ stop, flower });
  }

  private standHome(isDropping: boolean) {
    const mine = this.round.board.cars[MINE],
      { x } = middleOf(mine, mine.at);
    this.hero?.standAt(x, HOME_Z, isDropping);
  }

  private readonly onDown = (e: PointerEvent) => {
    if (this.hold || !this.stage.touch(e.clientX, e.clientY, this.touched)) return;
    const cell = cellOf(this.touched),
      car = carNear(this.round.board, cell);
    if (car === null) return;
    this.canvas.setPointerCapture(e.pointerId);
    this.hold = { pointer: e.pointerId, car, x: this.touched.x, z: this.touched.z };
    this.cars.press(car);
  };

  private readonly onMove = (e: PointerEvent) => {
    const { hold } = this;
    if (!hold || hold.pointer !== e.pointerId) return;
    if (!this.stage.touch(e.clientX, e.clientY, this.touched)) return;
    const car = this.round.board.cars[hold.car],
      dx = this.touched.x - hold.x,
      dz = this.touched.z - hold.z,
      toward = swipeOf(car, dx, dz);
    if (toward === null) return;
    // 한 번 쓸면 한 번 민다
    this.hold = null;
    this.cars.press(null);
    this.shove({ car: hold.car, toward });
  };

  private readonly onUp = (e: PointerEvent) => {
    if (this.hold?.pointer !== e.pointerId) return;
    this.hold = null;
    this.cars.press(null);
  };

  // 차를 민다: 판정에 묻고, 그 답을 몸짓과 소리로 옮긴다
  private shove(shove: Shove) {
    const now = performance.now(),
      { round } = this,
      before = round.board,
      wasStarted = round.startedAt !== null,
      pushed = round.push(shove, now);
    if (pushed === "busy") {
      this.cars.hop(shove.car, false, 0.35);
      return;
    }
    if (!wasStarted && this.isGoalOn) this.host.onRound();
    this.hud.frame.showTip(false);
    const stance = stanceOf(before, shove),
      isFlop = pushed === "flop" || pushed === "called";
    this.hero?.shove(stance, isFlop);
    if (isFlop) this.flop(before, shove);
    else this.rollOn(shove.car, pushed, now);
  }

  // 막힌 쪽으로 밀었다: 차는 부르르, 막은 차는 폴짝 뛰며 번쩍, 양은 깔깔
  private flop(before: Board, shove: Shove) {
    const blocker = blockerOf(before, shove);
    this.cars.shake(shove.car);
    if (typeof blocker === "number") this.cars.hop(blocker, true);
    this.mate.laugh();
    this.sounds.play("flop");
    this.stage.bump(0.5);
    buzz(FLOP_BUZZ);
    this.chain = 0;
  }

  // 차가 굴러간다
  private rollOn(index: number, pushed: Pushed, now: number) {
    const to = this.round.board.cars[index].at,
      isChained = now - this.chainAt < CHAIN_MS;
    const next = this.chain + 1,
      longer = Math.min(CHAIN_MAX, next);
    this.chain = isChained ? longer : 0;
    this.chainAt = now;
    const pitch = 1 + this.chain * CHAIN_STEP,
      sound = pushed === "caught" ? "catch" : "push";
    this.sounds.play(sound, pitch);
    this.cars.roll(index, to, ROLL_AFTER);
    buzz(12);
    if (pushed === "rolled") {
      this.sounds.play("uhoh");
      buzz(CALL_BUZZ);
    }
    if (pushed === "caught") this.mate.laugh();
    if (pushed !== "out" && pushed !== "cleared") return;
    this.opened += 1;
    const shownDay = this.isGoalOn ? this.round.dayAt : null;
    this.hud.setDay(shownDay, this.opened);
  }

  private onStop(index: number) {
    const pitch = 0.9 + index * 0.04;
    this.sounds.play("thunk", pitch);
    this.stage.bump(0.3);
    buzz(8);
  }

  private onLand(index: number) {
    const pitch = 0.8 + index * 0.09;
    this.sounds.play("pop", pitch);
  }

  private readonly tick = (now: number) => {
    if (this.stopped) return;
    this.raf = requestAnimationFrame(this.tick);
    const elapsed = (now - this.last) / 1000,
      dt = Math.min(FRAME_MAX, elapsed);
    this.last = now;
    const { round } = this;
    if (round.tick(now)) this.layDay(true);
    this.followRolling(now);
    this.followCall(now);
    this.followLeaving(now);
    this.followHint(now);
    if (this.isGoalOn && !round.isCleared) {
      const seconds = round.elapsed(now) / 1000;
      this.hud.frame.setClock(seconds);
    }
    this.cars.update(dt);
    this.cars.roofOf(MINE, this.roof);
    this.hero?.update(dt, this.roof);
    this.lot.update(dt);
    this.mate.update(dt);
    this.stage.update(dt);
    this.speak(now);
    this.stage.render();
  };

  // 굴러오는 차는 판정의 시계를 따라 온다. 다 굴러와 섰으면 통 한다
  private followRolling(now: number) {
    const { rolling, board } = this.round;
    if (rolling) {
      const t = REDUCED_MOTION ? 1 : this.round.rolled(now),
        to = board.cars[rolling.car].at,
        along = rolling.from + (to - rolling.from) * t * t;
      this.cars.place(rolling.car, along);
    }
    const isRolling = rolling !== null;
    if (this.wasRolling && !isRolling) this.settleRoll();
    this.wasRolling = isRolling;
  }

  // 굴러오던 것이 끝났다: 붙잡았으면 제자리로 굴려 보내고, 아니면 선 자리에서 통 한다
  private settleRoll() {
    for (const [index, car] of this.round.board.cars.entries()) this.cars.roll(index, car.at);
    this.stage.bump(0.4);
  }

  private followCall(now: number) {
    const isRinging = this.round.isCalled && this.round.calling(now) > 0;
    this.hero?.setCalling(isRinging);
    if (isRinging && !this.wasRinging) {
      this.sounds.play("ring");
      buzz(CALL_BUZZ);
    }
    this.wasRinging = isRinging;
  }

  // 내 차가 빠져나간다: 아바타가 지붕에 올라타고, 차단기가 열리고, 부릉 나간다
  private followLeaving(now: number) {
    const { round } = this;
    if (!round.isLeaving) return;
    const leaving = REDUCED_MOTION ? 1 : round.leaving(now),
      isFinal = round.isCleared;
    if (leaving >= HOP_ON_AT && !this.hasHoppedOn) {
      this.hasHoppedOn = true;
      this.hero?.ride(isFinal);
      this.lot.setOpen(true);
      this.sounds.play("vroom");
    }
    const raw = (leaving - DRIVE_FROM) / (CLEAR_AT - DRIVE_FROM),
      t = THREE.MathUtils.clamp(raw, 0, 1),
      // 다 깬 날은 오르막에 멈춰 선다(끝이 느려진다)
      eased = isFinal ? t * (2 - t) : t * t,
      far = isFinal ? DRIVE_FINAL : DRIVE_AWAY,
      driven = eased * far;
    this.cars.setDrive(driven);
    if (leaving >= CLEAR_AT && !isFinal) this.cars.clearOthers();
    if (isFinal && !this.hasCleared) this.finish(now);
  }

  // 한참 못 다가섰으면 먼저 밀 차가 들썩이고, 더 지나면 양이 그 차로 건너가 밀 쪽을 짚는다
  private followHint(now: number) {
    const { round } = this,
      isSettled = !this.cars.isDropping,
      hint = isSettled ? round.hint(now) : null,
      nudge = isSettled && !hint ? round.nudge(now) : null;
    this.hint = hint;
    this.cars.nudge(nudge);
    if (!hint) {
      this.mate.sitAt(this.lot.perch);
      this.mate.point(null);
      return;
    }
    const facing = stanceOf(round.board, hint).facing;
    this.cars.roofOf(hint.car, this.spot);
    this.mate.sitAt(this.spot);
    this.mate.point(facing);
  }

  // 말풍선: 전화는 아바타 머리 위에, 굴러오는 차는 그 차 위에
  private speak(now: number) {
    const { round } = this;
    let text = "",
      at = this.spot;
    if (round.rolling) {
      text = ROLL_SAYS;
      this.cars.roofOf(round.rolling.car, this.spot);
      this.spot.y += 0.5;
    } else if (this.hero && round.isCalled && round.calling(now) > 0) {
      text = CALL_SAYS;
      at = this.hero.head;
    }
    const { x, y } = text ? this.stage.project(at) : { x: 0, y: 0 };
    this.hud.say(text, x, y);
  }

  private finish(now: number) {
    const { frame } = this.hud;
    this.hasCleared = true;
    this.sounds.play("win");
    buzz(40);
    if (!this.isGoalOn) {
      frame.after(ENDING_AFTER_MS, () => this.dealFree());
      return;
    }
    const elapsed = this.round.elapsed(now),
      record = recordSeconds(elapsed),
      best = this.host.best(),
      seconds = elapsed / 1000;
    frame.setClock(seconds);
    this.host.onClear({ seconds: record });
    frame.after(ENDING_AFTER_MS, () => {
      const note = farewell(Math.random, this.note, this.round.calls),
        title = recordText(record),
        line = recordLine(record, best) ?? "";
      this.note = note;
      frame.showEnding(note, title, ENDING_FROM, line);
    });
    frame.after(ENDING_AFTER_MS + ENDING_MS, () => this.host.onFinished());
  }
}
