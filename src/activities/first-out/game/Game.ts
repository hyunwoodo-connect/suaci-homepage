import * as THREE from "three";

import type { GameHost } from "@/activities/game";
import { fetchCast } from "@/lib/game-kit/fetch";
import { recordSeconds } from "@/lib/game-kit/frame";
import { Sounds } from "@/lib/game-kit/sound";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";
import { recordLine, recordText } from "@/lib/game-labels";

import type { ModelKey } from "./assets";
import { BUNDLE, MODELS, SOUNDS } from "./assets";
import { dealWeek } from "./deal";
import { farewell } from "./farewell";
import { buzz } from "./feel";
import type { HeroBase } from "./hero";
import { BODY_SCALE, Hero } from "./hero";
import { Hud } from "./hud";
import { Lane, SLOT_X } from "./lane";
import { openProbe } from "./probe";
import { scrapModel } from "./props";
import type { RoundEvent } from "./round";
import { Round } from "./round";
import { DAYS, FINALE_MS, LEAVE_MS } from "./rules";
import { Stage } from "./stage";
import type { CarModels } from "./wagons";
import { buildMine, colorOf, Wagon } from "./wagons";

/** 한 프레임이 이보다 길게 건너뛰지 않는다(초) — 탭을 벗어났다 돌아와도 몸짓이 튀지 않는다 */
const FRAME_MAX = 0.05;
/** 손짓: 있는 힘껏 미는 길이(화면 높이의 비율과 그 범위, px) · 이보다 짧으면 쓸기가 아니다 · 톡 누르기로 치는 움직임과 시간 */
const FULL_RATIO = 0.25,
  FULL_LEAST = 110,
  FULL_MOST = 230,
  SWIPE_LEAST = 20,
  TAP_MOVE = 12,
  TAP_MS = 350;
/** 있는 힘껏 미는 길이를 이 시간 안에 쓸어야 제 힘이 다 실린다(ms) — 느릿하게 끌면 힘이 이만큼까지 빠진다 */
const BRISK_MS = 320,
  SLOW_POWER = 0.75;
/** 나가는 길: 내 차가 뒤에서 와 서는 때 · 지붕에 올라타는 때 · 다 깬 날 카메라가 앞으로 도는 때 · 끝 글이 뜨는 때(ms) */
const ARRIVE_MS = 480,
  HOP_ON_MS = 400,
  TURN_MS = 1500,
  BANNER_MS = 2100;
/** 내 차가 오는 거리 · 차단기를 지나 달려 나가는 거리 · 다 깬 날 찻길에 서는 거리(m) */
const COME_FROM = 11,
  DRIVE_AWAY = 18,
  DRIVE_FINAL = 7.5;
/** 버스를 밀 때 더 물러서는 거리(m) */
const BUS_OFF = 0.6;
/** 주차한 차가 비켜 들어가는 자리(왼쪽 옆 칸, x) */
const SCOOT_X = -SLOT_X - 0.15;
/** 이어서 주차할 때마다 소리가 높아진다 */
const CHAIN_STEP = 0.06;
/** 말풍선: 전화 · 쿵 · 굴러오는 차 · 꿈쩍 안 하는 차. 쿵은 이만큼 떠 있다(ms) */
const CALL_SAYS = "“차 좀 빼 주세요”",
  HONK_SAYS = "빵—!",
  ROLL_SAYS = "어어, 굴러온다!",
  STUCK_SAYS = "더 세게!",
  HONK_MS = 900;
/** 폰이 떠는 박자(ms): 전화 · 쿵 */
const CALL_BUZZ = [70, 90, 70],
  BUMP_BUZZ = [25, 40, 25];
/** 날이 바뀌면 안내 한 줄이 이만큼 떠 있다(ms). 월요일은 첫 손짓까지 */
const TELL_MS = 3400;
/** 이만큼 손을 놓고 있으면 손 그림이 다시 나온다(ms) */
const LOST_MS = 6000;

/** 차 좀 뺄게요: 퇴근길 주차장에서 통로를 막은 차를 한 대씩 어깨로 밀어 빈 칸에 세운다(월요일부터 금요일까지) */
export class Game {
  private readonly stage: Stage;
  private readonly lane = new Lane();
  private readonly hud: Hud;
  private readonly sounds = new Sounds(SOUNDS);
  private readonly sizer: ResizeObserver;
  private readonly touchAction: string;
  private readonly closeProbe: () => void;
  private readonly spot = new THREE.Vector3();
  private readonly feet = new THREE.Vector3();
  private readonly models = new Map<ModelKey, THREE.Group>();
  private carModels: CarModels = { car: null, bus: null };
  private hero: Hero | null = null;
  private wagons: Wagon[] = [];
  private mine: Wagon | null = null;
  private round!: Round;
  private note = "";
  private isGoalOn = true;
  private hasStarted = false;
  /** 화면에 얹힌 손가락: 누른 자리와 때, 이미 밀었나 */
  private finger: { id: number; x: number; y: number; at: number; isSpent: boolean } | null = null;
  private lastHeroAt = 0;
  private honkUntil = 0;
  private honkAt = new THREE.Vector3();
  private saysStuckUntil = 0;
  private tellUntil = 0;
  private lastInputAt = 0;
  private wasRinging = false;
  private hasHoppedOn = false;
  private hasBanner = false;
  /** 이번 판을 깨기 전의 내 최고(끝 글이 이것과 견준다) */
  private bestBefore: number | undefined;
  private raf = 0;
  private last = 0;
  private stopped = false;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly host: GameHost,
  ) {
    this.stage = new Stage(canvas);
    this.stage.scene.add(this.lane.root);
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
    canvas.addEventListener("pointercancel", this.onCancel);
    this.closeProbe = openProbe({
      round: () => this.round,
      fullPx: () => this.fullPx(),
      minPx: () => SWIPE_LEAST,
      heroTall: () => this.heroTall(),
    });
  }

  /** 아바타와 소품을 받아 첫 차 뒤에 세운다 */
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
      const car = this.models.get("car") ?? null,
        bus = this.models.get("bus") ?? null,
        sheep = this.models.get("sheep");
      this.carModels = { car, bus };
      if (sheep) this.lane.wearMate(sheep);
      this.hero = new Hero(actor);
      this.lane.root.add(this.hero.root);
      this.stage.scene.add(this.hero.prop);
      this.layDay(false);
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
    this.deal(true);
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
    this.canvas.removeEventListener("pointercancel", this.onCancel);
    this.canvas.style.touchAction = this.touchAction;
    this.hud.frame.dispose();
    this.sounds.dispose();
    this.hero?.dispose();
    for (const wagon of this.wagons) wagon.dispose();
    this.mine?.dispose();
    for (const model of this.models.values()) scrapModel(model);
    this.lane.dispose();
    this.stage.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  private deal(isDropping: boolean) {
    const week = dealWeek(Math.random);
    this.round = new Round(week);
    this.hasStarted = false;
    this.hud.showEnding("");
    const clock = this.isGoalOn ? 0 : null;
    this.hud.frame.setClock(clock);
    this.layDay(isDropping);
  }

  // 지금 날의 통로와 차들을 세운다
  private layDay(isDropping: boolean) {
    const { round } = this,
      { shift, dayAt } = round,
      day = DAYS[dayAt];
    for (const wagon of this.wagons) wagon.dispose();
    this.mine?.dispose();
    this.lane.layDay(shift, day.mark, this.carModels, Math.random);
    this.stage.setMood(dayAt);
    this.stage.cut();
    this.wagons = shift.jobs.map((job, at) => {
      const turn = dayAt * 3 + at,
        wait = 0.1 + at * 0.09,
        color = colorOf(job.kind, turn),
        pitch = 0.8 + at * 0.12,
        wagon = new Wagon(job.kind, this.carModels, color, false, () => this.sounds.play("pop", pitch)); // prettier-ignore
      wagon.place(job.from);
      if (isDropping) wagon.fall(wait);
      this.lane.root.add(wagon.root);
      return wagon;
    });
    this.mine = buildMine(this.carModels);
    this.mine.hide(true);
    this.lane.root.add(this.mine.root);
    this.finger = null;
    this.hasHoppedOn = false;
    this.hasBanner = false;
    this.honkUntil = 0;
    this.lastHeroAt = round.heroAt;
    if (isDropping) this.hero?.dropIn();
    const shownDay = this.isGoalOn ? dayAt : null;
    this.hud.setDay(shownDay);
    this.hud.tell(day.says);
    this.tellUntil = performance.now() + TELL_MS;
    this.lastInputAt = performance.now();
  }

  private readonly onDown = (e: PointerEvent) => {
    if (this.finger) return;
    this.canvas.setPointerCapture(e.pointerId);
    this.finger = { id: e.pointerId, x: e.clientX, y: e.clientY, at: performance.now(), isSpent: false }; // prettier-ignore
  };

  private readonly onMove = (e: PointerEvent) => {
    const { finger } = this;
    if (!finger || finger.id !== e.pointerId || finger.isSpent) return;
    // 있는 힘껏의 길이를 넘기면 손을 떼기 전에 민다
    const risen = finger.y - e.clientY;
    if (risen < this.fullPx() + SWIPE_LEAST) return;
    finger.isSpent = true;
    this.swipe(risen, finger.at);
  };

  private readonly onUp = (e: PointerEvent) => {
    const { finger } = this;
    if (!finger || finger.id !== e.pointerId) return;
    this.finger = null;
    if (finger.isSpent) return;
    const now = performance.now(),
      risen = finger.y - e.clientY,
      sideways = e.clientX - finger.x,
      across = Math.abs(sideways),
      moved = Math.hypot(risen, across),
      isTap = moved < TAP_MOVE && now - finger.at < TAP_MS;
    if (isTap) this.tap(now);
    else if (risen >= SWIPE_LEAST && risen > across) this.swipe(risen, finger.at);
  };

  private readonly onCancel = (e: PointerEvent) => {
    if (this.finger?.id === e.pointerId) this.finger = null;
  };

  // 아래에서 위로 쓸었다: 길이(와 빠르기)가 미는 세기다
  private swipe(risen: number, since: number) {
    const now = performance.now(),
      full = this.fullPx(),
      ratio = (risen - SWIPE_LEAST) / full,
      length = Math.min(1, ratio),
      held = now - since,
      took = Math.max(16, held),
      pace = (risen / took) * (BRISK_MS / full),
      brisk = Math.min(1, pace),
      power = length * (SLOW_POWER + (1 - SLOW_POWER) * brisk);
    this.round.swipe(power, now);
    this.afterInput(now);
  }

  private tap(now: number) {
    this.round.tap(now);
    this.afterInput(now);
  }

  // 손짓의 답을 그 자리에서 옮긴다(다음 프레임을 기다리지 않는다)
  private afterInput(now: number) {
    const { round } = this;
    this.lastInputAt = now;
    if (round.startedAt !== null && !this.hasStarted) {
      this.hasStarted = true;
      if (this.isGoalOn) this.host.onRound();
    }
    for (const event of round.drain()) this.onEvent(event, now);
  }

  private fullPx(): number {
    const tall = this.canvas.clientHeight * FULL_RATIO,
      capped = Math.min(FULL_MOST, tall);
    return Math.max(FULL_LEAST, capped);
  }

  // 아바타의 키가 화면 높이에서 차지하는 비율(읽기 창)
  private heroTall(): number {
    if (!this.hero) return 0;
    this.hero.root.getWorldPosition(this.feet);
    this.spot.copy(this.feet);
    this.spot.y += 1.5 * BODY_SCALE;
    const top = this.stage.project(this.spot).y,
      bottom = this.stage.project(this.feet).y;
    return (bottom - top) / this.canvas.clientHeight;
  }

  // 판에서 일어난 일을 몸짓과 소리로
  private onEvent(event: RoundEvent, now: number) {
    const { round, hero, lane } = this,
      wagon = this.wagons[round.jobAt];
    switch (event.type) {
      case "shoved": {
        const pitch = 0.85 + event.power * 0.4,
          squash = 0.5 + event.power * 0.5;
        hero?.punch("heave", 0.36);
        wagon?.press(squash);
        this.sounds.play("push", pitch);
        buzz(12);
        lane.chock(null);
        this.hud.show(null);
        if (round.dayAt === 0) this.tellUntil = 0;
        break;
      }
      case "stuck":
      case "weak":
        hero?.punch("strain", 0.42);
        wagon?.shiver(1);
        this.sounds.play("thunk", 0.7);
        this.saysStuckUntil = now + HONK_MS;
        break;
      case "whiff":
        hero?.punch("heave", 0.4);
        this.sounds.play("pop", 0.7);
        break;
      case "caught":
        hero?.punch("heave", 0.3);
        wagon?.press(1);
        lane.cheer(0.8);
        this.sounds.play("catch");
        buzz(18);
        break;
      case "chocked": {
        const behind = round.car.s - 0.6;
        hero?.punch("kick", 0.3);
        lane.chock(behind);
        wagon?.press(0.7);
        this.sounds.play("pop", 1.3);
        buzz(10);
        break;
      }
      case "kicked":
        hero?.punch("kick", 0.3);
        this.sounds.play("pop", 0.6);
        break;
      case "held":
        wagon?.press(0.5);
        this.sounds.play("thunk", 1.2);
        break;
      case "settled":
        wagon?.press(0.3);
        break;
      case "parked":
        this.onParked(event.car);
        break;
      case "bump":
      case "hit":
        this.onBump(event.type === "bump", now);
        break;
      case "next":
        lane.setBay(event.car, round.shift);
        break;
      case "runaway":
        this.wagons[event.car]?.shiver(1);
        this.sounds.play("uhoh");
        buzz(CALL_BUZZ);
        break;
      case "leave":
        lane.setOpen(true);
        lane.setBay(round.shift.jobs.length, round.shift);
        this.sounds.play("vroom");
        break;
      case "day":
        this.layDay(true);
        break;
      case "done":
        if (this.isGoalOn) this.host.onFinished();
        else this.deal(true);
        break;
    }
  }

  // 착: 차가 옆 칸으로 폴짝 비켜 들어간다. 마지막 차였으면 기록을 낸다
  private onParked(car: number) {
    const { round } = this,
      pitch = 1 + round.jobAt * CHAIN_STEP + round.dayAt * CHAIN_STEP;
    this.wagons[car]?.press(1);
    this.wagons[car]?.scootTo(SCOOT_X);
    this.lane.cheer();
    this.lane.chock(null);
    this.sounds.play("catch", pitch);
    this.stage.bump(0.2);
    buzz(14);
    if (!round.isCleared) return;
    this.sounds.play("win");
    buzz(40);
    const shownDay = this.isGoalOn ? round.dayAt : null;
    this.hud.setDay(shownDay, true);
    if (!this.isGoalOn) return;
    const now = performance.now(),
      elapsed = round.elapsed(now),
      record = recordSeconds(elapsed),
      seconds = elapsed / 1000;
    this.hud.frame.setClock(seconds);
    this.bestBefore = this.host.best();
    this.host.onClear({ seconds: record });
  }

  // 쿵: 뒤차(나 차단기)가 폴짝 뛰며 빵 하고, 아바타는 놀라 엉덩방아를 찧는다
  private onBump(isAhead: boolean, now: number) {
    const { round } = this,
      struck = isAhead ? this.wagons[round.jobAt + 1] : this.wagons[round.jobAt],
      tied = isAhead ? 1.1 : 1.2;
    struck?.jump(true);
    this.wagons[round.jobAt]?.press(1);
    this.hero?.punch("flop", tied);
    this.lane.cheer(0.7);
    this.sounds.play("thunk", 0.6);
    this.sounds.play("flop");
    if (isAhead) this.sounds.play("uhoh", 1.25);
    this.stage.bump(0.6);
    buzz(BUMP_BUZZ);
    this.honkUntil = now + HONK_MS;
    const ahead = round.job.bay + 3.2,
      where = isAhead ? ahead : round.car.s;
    this.honkAt.set(0, 2, -where);
  }

  private readonly tick = (now: number) => {
    if (this.stopped) return;
    this.raf = requestAnimationFrame(this.tick);
    const elapsed = (now - this.last) / 1000,
      dt = Math.min(FRAME_MAX, elapsed);
    this.last = now;
    const { round, lane } = this;
    round.tick(now);
    for (const event of round.drain()) this.onEvent(event, now);
    const wagon = this.wagons[round.jobAt];
    if (!round.isScooting && !round.isLeaving) wagon?.place(round.car.s);
    if (round.mode === "warn") wagon?.shiver(0.6);
    for (const each of this.wagons) each.update(dt);
    this.followCall(now);
    this.moveHero(now, dt);
    this.followLeaving(now);
    this.mine?.update(dt);
    this.hero?.update(dt);
    this.hero?.root.getWorldPosition(this.feet);
    const lifted = this.hero?.root.position.y ?? 0,
      floor = this.feet.y - lifted;
    this.feet.y = Math.max(0, floor);
    lane.update(dt, this.hero?.root.position ?? this.feet);
    this.coach(now);
    if (this.isGoalOn && !round.isCleared) {
      const seconds = round.elapsed(now) / 1000;
      this.hud.frame.setClock(seconds);
    }
    const isFinale = round.isCleared && round.leaving(now) * (LEAVE_MS + FINALE_MS) >= TURN_MS;
    this.stage.follow(this.feet, dt, isFinale);
    this.speak(now);
    this.stage.render();
  };

  // 아바타의 자리와 늘 하는 몸짓: 차에 붙어 어깨를 대고, 차가 멀어지면 쫓아 뛴다
  private moveHero(now: number, dt: number) {
    const { round, hero } = this;
    if (!hero || this.hasHoppedOn) return;
    const speed = (round.heroAt - this.lastHeroAt) / Math.max(dt, 0.001);
    this.lastHeroAt = round.heroAt;
    // 버스는 키가 커서 한 걸음 떨어져 민다(몸이 차에 묻히지 않게)
    const back = round.job.kind === "bus" ? BUS_OFF : 0,
      z = back - round.heroAt;
    hero.moveTo(0, 0, z);
    let base: HeroBase = round.isInReach && !round.isScooting ? "brace" : "stand";
    if (this.finger && !this.finger.isSpent) base = "wind";
    if (speed > 0.8) base = "jog";
    if (round.isCalling(now)) base = "phone";
    hero.setBase(base);
  }

  private followCall(now: number) {
    const isRinging = this.round.isCalling(now);
    if (isRinging && !this.wasRinging) {
      this.sounds.play("ring");
      buzz(CALL_BUZZ);
    }
    this.wasRinging = isRinging;
  }

  // 그날의 차를 다 치웠다: 내 차가 뒤에서 와 서고, 아바타가 지붕에 올라타고, 차단기를 지나 부릉 나간다
  private followLeaving(now: number) {
    const { round, mine, hero } = this;
    if (!round.isLeaving || !mine) return;
    const isFinal = round.isCleared,
      whole = isFinal ? LEAVE_MS + FINALE_MS : LEAVE_MS,
      progress = REDUCED_MOTION && !isFinal ? 1 : round.leaving(now),
      ms = progress * whole,
      stand = round.heroAt - 0.4,
      come = ms / ARRIVE_MS,
      coming = Math.min(1, come),
      arrived = stand - COME_FROM * (1 - coming) * (1 - coming),
      raw = (ms - ARRIVE_MS) / (LEAVE_MS - ARRIVE_MS),
      t = THREE.MathUtils.clamp(raw, 0, 1),
      // 다 깬 날은 찻길에 멈춰 선다(끝이 느려진다)
      eased = isFinal ? t * (2 - t) : t * t,
      far = isFinal
        ? round.shift.gate - stand + DRIVE_FINAL
        : round.shift.gate - stand + DRIVE_AWAY,
      at = arrived + eased * far;
    mine.hide(false);
    mine.place(at);
    if (ms >= HOP_ON_MS && !this.hasHoppedOn) {
      this.hasHoppedOn = true;
      mine.press(1);
      this.sounds.play("pop", 1.2);
    }
    if (this.hasHoppedOn && hero) {
      const seat = -at + 0.2,
        isCheering = isFinal && ms >= TURN_MS,
        base = isCheering ? "cheer" : "ride";
      hero.moveTo(0, mine.tall, seat);
      hero.setBase(base);
    }
    if (isFinal && this.isGoalOn && ms >= BANNER_MS && !this.hasBanner) this.showBanner(now);
  }

  // 끝 장면 위의 글: 그 판의 일이 실린 한 줄, 기록, 내 최고와 견준 줄
  private showBanner(now: number) {
    const { round } = this,
      elapsed = round.elapsed(now),
      record = recordSeconds(elapsed),
      best = this.bestBefore,
      note = farewell(Math.random, this.note, round.calls, round.bumps),
      title = recordText(record),
      line = recordLine(record, best) ?? "";
    this.hasBanner = true;
    this.note = note;
    this.hud.showEnding(note, title, line);
  }

  // 안내 한 줄과 손 그림: 월요일은 첫 손짓까지 쓸기를, 오르막은 빈 칸 위를 지날 때 톡 누르기를 보여 준다
  private coach(now: number) {
    const { round } = this,
      isPlaying = !round.isLeaving && !round.isCleared,
      isFirst = round.dayAt === 0 && round.startedAt === null && this.isGoalOn,
      isOverBay = round.ground.slope > 0 && round.mode === "roll" && round.isOverBay,
      // 한참 손을 놓고 있으면 쓸기를 다시 보여 준다
      isLost = round.mode === "rest" && round.isInReach && now - this.lastInputAt > LOST_MS;
    if (now > this.tellUntil && !isFirst) this.hud.tell("");
    let demo: "swipe" | "tap" | null = null;
    if (isFirst || (isLost && isPlaying && !round.isScooting)) demo = "swipe";
    if (isOverBay && isPlaying) demo = "tap";
    this.hud.show(demo);
  }

  // 지금 미는 차의 지붕 위(마당 안의 자리)를 spot 에
  private aboveCar(wagon: Wagon) {
    const y = wagon.tall + 0.9,
      z = -this.round.car.s;
    this.spot.set(0, y, z);
  }

  // 말풍선: 전화는 아바타 머리 위에, 빵은 들이받힌 차 위에, 굴러오는 차는 그 차 위에
  private speak(now: number) {
    const { round, hero, lane } = this,
      wagon = this.wagons[round.jobAt];
    let text = "";
    if (now < this.saysStuckUntil && wagon) {
      text = STUCK_SAYS;
      this.aboveCar(wagon);
    }
    if ((round.mode === "warn" || round.mode === "runaway") && wagon) {
      text = ROLL_SAYS;
      this.aboveCar(wagon);
    }
    if (now < this.honkUntil) {
      text = HONK_SAYS;
      this.spot.copy(this.honkAt);
    }
    if (hero && round.isCalling(now)) {
      text = CALL_SAYS;
      this.spot.copy(hero.head);
    }
    if (!text) {
      this.hud.say("", 0, 0);
      return;
    }
    lane.root.localToWorld(this.spot);
    const { x, y } = this.stage.project(this.spot);
    this.hud.say(text, x, y);
  }
}
