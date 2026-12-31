import * as THREE from "three";

import type { GameHost } from "@/activities/game";
import { fetchCast } from "@/lib/game-kit/fetch";
import { recordSeconds } from "@/lib/game-kit/frame";
import { buzz } from "@/lib/game-kit/haptic";
import { Sounds } from "@/lib/game-kit/sound";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";
import { recordLine, recordText } from "@/lib/game-labels";
import { say, tallyLine } from "@/lib/game-words";

import type { ModelKey } from "./assets";
import { BUNDLE, MODELS, SOUNDS } from "./assets";
import { dealWeek } from "./deal";
import type { HeroAct, HeroBase } from "./hero";
import { Hero } from "./hero";
import { DEMO_MS, Hud } from "./hud";
import { Lane, SLOT_X } from "./lane";
import { openProbe } from "./probe";
import { scrapModel } from "./props";
import type { RoundEvent } from "./round";
import { Round } from "./round";
import { besideOf, BODY_SCALE, DAYS, FINALE_MS, LEAVE_MS, MAKES } from "./rules";
import { Stage } from "./stage";
import type { CarModels } from "./wagons";
import { buildMine, colorOf, Wagon } from "./wagons";

/** 한 프레임이 이보다 길게 건너뛰지 않는다(초) — 탭을 벗어났다 돌아와도 몸짓이 튀지 않는다 */
const FRAME_MAX = 0.05;
/** 손가락이 1 m 를 끄는 길이: 화면 너비의 이만큼, 이 범위 안(px) */
const DRAG_RATIO = 0.2,
  DRAG_LEAST = 64,
  DRAG_MOST = 120;
/** 톡 누르기로 치는 움직임(px)과 시간(ms) */
const TAP_MOVE = 12,
  TAP_MS = 350;
/** 나가는 길: 내 차가 뒤에서 와 서는 때 · 떠날 채비를 하는 때 · 끝 글이 뜨는 때(ms).
 * 다 깬 날은 카메라가 먼저 앞으로 돌고, 그 뒤에 내 차가 카메라 앞을 크게 지나 나간다: 도는 때 · 떠나는 때 · 다 나간 때 */
const ARRIVE_MS = 730,
  HOP_ON_MS = 730,
  TURN_MS = 500,
  FINAL_GO_MS = 1500,
  FINAL_GONE_MS = 3300,
  BANNER_MS = 3100;
/** 갇힌 내 차가 서 있는 자리(아바타의 첫 자리에서 뒤로, m) · 차단기를 지나 달려 나가는 거리(m) */
const MINE_BEHIND = 3.1,
  DRIVE_AWAY = 18;
/** 첫 손짓이 닿을 때까지 갇힌 내 차까지 한 화면에 담느라 뒤로 더 담는 길이(m) · 내 차 위의 말 */
const INTRO_ROOM = 2.4,
  MINE_SAYS = say({ ko: "내 차", en: "My car", ja: "私の車" }),
  MINE_LIFT = 0.2;
/** 주차한 차가 굴러 들어가는 자리(건너편 칸, x) */
const SCOOT_X = -SLOT_X - 0.15;
/** 마지막 차의 화면에 차단기까지 더 담는 길이(m) · 미는 아바타가 판정의 자리보다 물러서는 거리(m) · 주차한 차가 머리를 돌릴 때는 이만큼 물러선다(도는 차의 모서리가 몸을 스치지 않게) · 나갈 때 차 옆(카메라 쪽)으로 비켜서는 시간(ms) · 끝 장면에서 카메라를 보는 각 · 나갈 때 카메라가 따라가는 끝(차단기에서, m) */
const GATE_ROOM = 2.4,
  HERO_BACK = 0.3,
  HERO_CLEAR = 1.15,
  STEP_ASIDE_MS = 250,
  FINALE_FACING = 2.33,
  LOT_END = 2.5;
/** 이어서 주차할 때마다 소리가 높아진다 */
const CHAIN_STEP = 0.06;
/** 말풍선: 전화 · 쿵 · 굴러오는 차 · 내려오는 차단기. 쿵은 이만큼 떠 있다(ms) */
const CALL_SAYS = say({
    ko: "차 좀 빼 주세요",
    en: "Please move your car",
    ja: "車どかしてください",
  }),
  HONK_SAYS = say({ ko: "빵!", en: "Honk!", ja: "プップー！" }),
  ROLL_SAYS = say({ ko: "어, 굴러온다!", en: "It's rolling!", ja: "転がってくる！" }),
  GATE_SAYS = say({ ko: "차단기 내려와요!", en: "Gate's closing!", ja: "ゲートが閉まる！" }),
  HONK_MS = 900;
/** 폰이 떠는 박자(ms): 전화 · 쿵 */
const CALL_BUZZ = [70, 90, 70],
  BUMP_BUZZ = [25, 40, 25];
/** 날이 바뀌면 안내 한 줄이 이만큼 떠 있다(ms). 월요일은 첫 손짓까지 */
const TELL_MS = 3400;
/** 이만큼 손을 놓고 있으면 손 그림이 다시 나온다(ms) */
const LOST_MS = 6000;

/** 차 좀 뺄게요: 퇴근길 주차장에서 통로를 막은 차를 한 대씩 손가락이 끄는 만큼 어깨로 밀어 빈 칸에 세운다(월요일부터 금요일까지) */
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
  private readonly heroBox = new THREE.Box3();
  private readonly carBox = new THREE.Box3();
  private readonly models = new Map<ModelKey, THREE.Group>();
  private carModels: CarModels = { car: null, bus: null };
  private hero: Hero | null = null;
  private wagons: Wagon[] = [];
  private mine: Wagon | null = null;
  private round!: Round;
  private isGoalOn = true;
  private hasStarted = false;
  /** 화면에 얹힌 손가락: 지금 자리와 누른 때, 그동안 움직인 길이 */
  private finger: { id: number; x: number; y: number; at: number; moved: number } | null = null;
  private lastHeroAt = 0;
  private heroBack = HERO_BACK;
  private honkUntil = 0;
  private honkAt = new THREE.Vector3();
  private tellUntil = 0;
  private lastInputAt = 0;
  private wasRinging = false;
  private hasHoppedOn = false;
  private hasBanner = false;
  private hasMorning = false;
  private isShowingDrag = false;
  private gateSaysUntil = 0;
  private mineAt = 0;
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
    canvas.addEventListener("lostpointercapture", this.onCancel);
    this.closeProbe = openProbe({
      round: () => this.round,
      pxPerM: () => this.pxPerM(),
      heroTall: () => this.heroTall(),
      heroSpot: () => this.heroSpot(),
      clash: () => this.clash(),
      pin: (act) => this.hero?.pin(act as HeroAct | null),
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
      this.lane.deck.add(this.hero.root);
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
    this.canvas.removeEventListener("lostpointercapture", this.onCancel);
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
      this.lane.deck.add(wagon.root);
      return wagon;
    });
    // 내 차는 막은 차들 뒤에 갇혀 서 있다(길이 뚫리면 거기서 나온다)
    this.mineAt = round.heroAt - MINE_BEHIND;
    this.mine = buildMine(this.carModels);
    this.mine.place(this.mineAt);
    this.lane.deck.add(this.mine.root);
    this.finger = null;
    this.hasHoppedOn = false;
    this.hasBanner = false;
    this.hasMorning = false;
    this.gateSaysUntil = 0;
    this.honkUntil = 0;
    this.lastHeroAt = round.heroAt;
    this.hero?.look(null);
    if (isDropping) this.hero?.dropIn();
    const shownDay = this.isGoalOn ? dayAt : null,
      total = this.isGoalOn ? shift.jobs.length : 0;
    this.hud.setDay(shownDay);
    this.hud.setCars(total, 0);
    this.hud.tell(shift.says);
    this.tellUntil = performance.now() + TELL_MS;
    this.lastInputAt = performance.now();
  }

  private readonly onDown = (e: PointerEvent) => {
    if (this.finger) return;
    const now = performance.now();
    this.canvas.setPointerCapture(e.pointerId);
    this.finger = { id: e.pointerId, x: e.clientX, y: e.clientY, at: now, moved: 0 };
    this.round.grab(now);
    this.afterInput(now);
  };

  // 손가락이 옆으로 간 만큼 차를 민다(오른쪽이 앞)
  private readonly onMove = (e: PointerEvent) => {
    const { finger } = this;
    if (!finger || finger.id !== e.pointerId) return;
    const now = performance.now(),
      across = e.clientX - finger.x,
      down = e.clientY - finger.y,
      meters = across / this.pxPerM();
    finger.moved += Math.hypot(across, down);
    finger.x = e.clientX;
    finger.y = e.clientY;
    this.round.drag(meters, now);
    this.afterInput(now);
  };

  private readonly onUp = (e: PointerEvent) => {
    const { finger } = this;
    if (!finger || finger.id !== e.pointerId) return;
    const now = performance.now(),
      isTap = finger.moved < TAP_MOVE && now - finger.at < TAP_MS;
    this.finger = null;
    this.round.release(now);
    if (isTap) this.round.tap(now);
    this.afterInput(now);
  };

  private readonly onCancel = (e: PointerEvent) => {
    if (this.finger?.id !== e.pointerId) return;
    const now = performance.now();
    this.finger = null;
    this.round.release(now);
  };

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

  // 손가락이 1 m 를 끄는 길이(px)
  private pxPerM(): number {
    const wide = this.canvas.clientWidth * DRAG_RATIO,
      capped = Math.min(DRAG_MOST, wide);
    return Math.max(DRAG_LEAST, capped);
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

  // 아바타의 허리가 화면에 놓인 자리(px, 읽기 창)
  private heroSpot(): { x: number; y: number } {
    if (!this.hero) return { x: 0, y: 0 };
    this.hero.root.getWorldPosition(this.spot);
    this.spot.y += 0.8 * BODY_SCALE;
    return this.stage.project(this.spot);
  }

  // 아바타의 몸과 차들이 겹친 깊이(m, 읽기 창): 0 보다 크면 몸이 차를 뚫었다. 지금 미는 차와 내 차를 잰다
  private clash(): number {
    const { hero, heroBox, carBox } = this;
    if (!hero) return 0;
    hero.measure(heroBox);
    let deepest = -Infinity;
    for (const wagon of [this.wagons[this.round.jobAt], this.mine]) {
      if (!wagon?.root.visible) continue;
      carBox.setFromObject(wagon.root);
      const across = Math.min(heroBox.max.x, carBox.max.x) - Math.max(heroBox.min.x, carBox.min.x),
        along = Math.min(heroBox.max.z, carBox.max.z) - Math.max(heroBox.min.z, carBox.min.z),
        up = Math.min(heroBox.max.y, carBox.max.y) - Math.max(heroBox.min.y, carBox.min.y),
        depth = Math.min(across, along, up);
      deepest = Math.max(deepest, depth);
    }
    return deepest;
  }

  // 판에서 일어난 일을 몸짓과 소리로
  private onEvent(event: RoundEvent, now: number) {
    const { round, hero, lane } = this,
      wagon = this.wagons[round.jobAt];
    switch (event.type) {
      case "grab":
        wagon?.press(0.45);
        this.sounds.play("push", 0.95);
        buzz(10);
        lane.chock(null);
        this.hud.show(null);
        if (round.dayAt === 0) this.tellUntil = 0;
        break;
      case "let": {
        const pitch = 0.9 + event.speed * 0.06;
        if (event.speed > 1) this.sounds.play("pop", pitch);
        break;
      }
      case "hopped":
        wagon?.jump(false, 0.5);
        this.sounds.play("thunk", 1.1);
        break;
      case "closing":
        this.gateSaysUntil = now + 1800;
        this.sounds.play("uhoh", 1.1);
        break;
      case "shut":
        this.sounds.play("thunk", 0.6);
        this.stage.bump(0.4);
        break;
      case "caught":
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
        lane.setOpen(1);
        lane.setBay(round.shift.jobs.length, round.shift);
        this.sounds.play("vroom");
        break;
      case "day":
        // 막이 화면을 다 덮은 채로 새 날을 깐다(떨어져 놓이는 것이 막에 비치지 않게, 차도 아바타도 제자리에 선 채로)
        this.layDay(false);
        this.hud.wipe(this.stage.skyColor);
        break;
      case "done":
        if (this.isGoalOn) this.host.onFinished();
        else this.deal(true);
        break;
    }
  }

  // 착: 차가 머리를 돌려 건너편 칸으로 굴러 들어간다. 마지막 차였으면 기록을 낸다
  private onParked(car: number) {
    const { round } = this,
      pitch = 1 + round.jobAt * CHAIN_STEP + round.dayAt * CHAIN_STEP;
    const { bay } = round.shift.jobs[car];
    this.wagons[car]?.press(1);
    this.wagons[car]?.scootTo(SCOOT_X, bay);
    const total = this.isGoalOn ? round.shift.jobs.length : 0,
      done = car + 1;
    this.hud.setCars(total, done);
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

  // 쿵: 뒤차(나 차단기)가 폴짝 뛰며 빵 하고, 아바타는 선 채로 뒤로 휘청한다
  private onBump(isAhead: boolean, now: number) {
    const { round } = this,
      struck = isAhead ? this.wagons[round.jobAt + 1] : this.wagons[round.jobAt],
      tied = isAhead ? 0.85 : 0.9;
    struck?.jump(true);
    this.wagons[round.jobAt]?.press(1);
    this.hero?.punch("reel", tied);
    this.lane.cheer(0.7);
    const { kind, half } = round.job;
    const long = MAKES[kind].long + half * 2,
      eased = round.ease * 2;
    this.lane.widen(round.jobAt, long, eased);
    this.sounds.play("thunk", 0.6);
    this.sounds.play("flop");
    if (isAhead) this.sounds.play("uhoh", 1.25);
    this.stage.bump(0.6);
    buzz(BUMP_BUZZ);
    this.honkUntil = now + HONK_MS;
    const ahead = round.wall + 2,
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
    const { hint, flag } = round;
    // 처음 보는 사람에게: 밀 차와 세울 칸을 바닥의 점선과 깃발로 잇는다
    if (flag === null && this.isShowingDrag) lane.setFlag(round.car.s, round.job.bay, 1);
    else if (flag === null) lane.setFlag(null);
    else lane.setFlag(round.car.s, flag, hint);
    const gate = round.gateLeft(now);
    if (gate !== null) lane.setOpen(gate);
    this.frameShot(now, dt);
    this.speak(now);
    this.stage.render();
  };

  // 카메라: 아바타와 그 앞의 빈 칸 끝까지를 옆에서 담는다. 나갈 때는 주차장 안에 남고, 다 깬 날은 찻길의 내 차 앞으로 돈다
  private frameShot(now: number, dt: number) {
    const { round } = this,
      isFinale = round.isCleared && round.leaving(now) * (LEAVE_MS + FINALE_MS) >= TURN_MS,
      end = round.job.bay + round.job.half + round.make.long / 2,
      ahead = end - round.heroAt,
      // 차단기가 내려오는 마지막 차는 칸 뒤의 차단기까지 담는다
      reach = round.gateLeft(now) === null ? ahead : ahead + GATE_ROOM,
      // 판의 첫머리에는 뒤에 갇힌 내 차까지 담는다(첫 손짓이 닿으면 바로 푼다)
      isIntro = round.dayAt === 0 && round.startedAt === null,
      room = isIntro ? INTRO_ROOM : 0,
      span = round.isLeaving ? 7 : Math.max(4, reach) + room,
      edge = LOT_END - round.shift.gate;
    if (round.isLeaving && !isFinale) this.feet.z = Math.max(edge, this.feet.z);
    this.feet.z += room;
    this.stage.follow(this.feet, span, dt, isFinale);
  }

  // 아바타의 자리와 늘 하는 몸짓: 차에 붙어 어깨를 대고, 끄는 동안 다리로 바닥을 차며 밀고, 차가 멀어지면 쫓아 뛴다
  private moveHero(now: number, dt: number) {
    const { round, hero } = this;
    if (!hero || this.hasHoppedOn) return;
    const speed = (round.heroAt - this.lastHeroAt) / Math.max(dt, 0.001);
    this.lastHeroAt = round.heroAt;
    // 어깨가 차 꽁무니에 닿게 반 걸음 물러 세운다(몸이 차에 묻히지 않게)
    const wantBack = round.isScooting ? HERO_CLEAR : HERO_BACK,
      quick = dt * 22,
      mix = Math.min(1, quick);
    this.heroBack += (wantBack - this.heroBack) * mix;
    const z = this.heroBack - round.heroAt;
    hero.moveTo(0, 0, z);
    // 손은 차 꽁무니의 겉에 닿는다(손이 닿는 동안만)
    const isTouching = round.mode === "push" || (round.isInReach && !round.isScooting);
    const rear = isTouching ? -round.rear : null,
      isTall = round.job.kind === "bus";
    hero.touch(rear, isTall, this.wagons[round.jobAt] ?? null);
    let base: HeroBase = round.isInReach && !round.isScooting ? "brace" : "stand";
    if (round.mode === "push" && round.car.v > 0.3) base = "push";
    if (round.mode !== "push" && speed > 0.8) base = "jog";
    if (speed < -0.3) base = "pull";
    // 처음 보는 사람에게: 손 그림이 끄는 박자에 맞춰 미는 시늉을 한다
    const beat = (now % DEMO_MS) / DEMO_MS;
    if (this.isShowingDrag && beat > 0.14 && beat < 0.6) base = "push";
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

  // 그날의 차를 다 치웠다: 내 차가 뒤에서 와 서고, 아바타가 그 곁을 같이 뛰어 차단기를 나간다
  private followLeaving(now: number) {
    const { round, mine, hero } = this;
    if (!round.isLeaving || !mine) return;
    const isFinal = round.isCleared,
      whole = isFinal ? LEAVE_MS + FINALE_MS : LEAVE_MS,
      progress = REDUCED_MOTION && !isFinal ? 1 : round.leaving(now),
      ms = progress * whole,
      stand = round.heroAt - 0.4,
      // 아바타가 먼저 옆으로 비켜선 뒤에 차가 온다(오는 차가 몸을 지나가지 않는다)
      come = (ms - STEP_ASIDE_MS) / (ARRIVE_MS - STEP_ASIDE_MS),
      coming = THREE.MathUtils.clamp(come, 0, 1),
      arrived = this.mineAt + (stand - this.mineAt) * coming * (2 - coming),
      goes = isFinal ? FINAL_GO_MS : ARRIVE_MS,
      gone = isFinal ? FINAL_GONE_MS : LEAVE_MS,
      raw = (ms - goes) / (gone - goes),
      t = THREE.MathUtils.clamp(raw, 0, 1),
      // 열린 차단기를 지나 달려 나간다(다 깬 날도 — 아바타는 남아서 손을 흔든다)
      far = round.shift.gate - stand + DRIVE_AWAY,
      at = arrived + t * t * far;
    mine.place(at);
    if (ms >= HOP_ON_MS && !this.hasHoppedOn) {
      this.hasHoppedOn = true;
      mine.press(1);
      this.sounds.play("pop", 1.2);
    }
    if (hero) {
      // 차에 타지 않는다(몸이 차와 겹쳐 보이지 않게): 옆으로 비켜섰다가 차 곁을 같이 뛰어 나간다.
      // 다 깬 날은 그 자리에 서서 나가는 차에 한 손을 흔들고, 카메라가 돌아오면 카메라를 본다
      const aside = ms / STEP_ASIDE_MS,
        // 차의 너비에 팔 길이와 틈을 더한 만큼 떨어져 선다 — 어느 차든, 어느 화면이든 몸이 차에 닿지 않는다
        x = besideOf(mine.wide) * Math.min(1, aside),
        beside = isFinal ? round.heroAt : Math.max(round.heroAt, at),
        running = this.hasHoppedOn && !isFinal ? "jog" : "stand",
        base = isFinal && this.hasHoppedOn ? "wave" : running;
      hero.touch(null);
      hero.moveTo(x, 0, -beside);
      hero.setBase(base);
      if (isFinal && ms >= TURN_MS) hero.look(FINALE_FACING);
    }
    // 차단기를 나서면 하늘이 주말 아침으로 밝는다
    if (isFinal && ms >= TURN_MS && !this.hasMorning) {
      this.hasMorning = true;
      this.stage.setMood(0);
    }
    if (isFinal && this.isGoalOn && ms >= BANNER_MS && !this.hasBanner) this.showBanner(now);
  }

  // 끝 장면 위의 글: 그 판의 일이 실린 한 줄, 기록, 내 최고와 견준 줄
  private showBanner(now: number) {
    const { round } = this,
      elapsed = round.elapsed(now),
      record = recordSeconds(elapsed),
      best = this.bestBefore,
      note = tallyLine({ misses: round.bumps }),
      title = recordText(record),
      line = recordLine(record, best) ?? "";
    this.hasBanner = true;
    this.hud.showEnding(note, title, line);
  }

  // 안내 한 줄과 손 그림: 월요일은 첫 손짓까지 끌기를, 넘친 차 앞에서는 당기기를, 오르막은 칸 위에서 톡 누르기를 보여 준다
  private coach(now: number) {
    const { round } = this,
      isPlaying = !round.isLeaving && !round.isCleared && !round.isScooting,
      isFirst = round.dayAt === 0 && round.startedAt === null && this.isGoalOn,
      isHill = round.ground.slope > 0 && round.isOverBay,
      isChockable = isHill && (round.mode === "roll" || round.car.v === 0),
      isIdle = round.mode === "rest" && round.isInReach && !round.isTied(now),
      isOver = isIdle && round.car.s > round.job.bay + round.job.half,
      // 한참 손을 놓고 있으면 끌기를 다시 보여 준다
      isLost = isIdle && now - this.lastInputAt > LOST_MS;
    if (now > this.tellUntil && !isFirst) this.hud.tell("");
    let demo: "drag" | "pull" | "tap" | null = null;
    if (isFirst || isLost) demo = "drag";
    if (isOver && !this.finger) demo = "pull";
    if (isChockable && round.mode !== "chocked") demo = "tap";
    if (!isPlaying) demo = null;
    this.isShowingDrag = demo === "drag";
    if (demo) this.aimDemo();
    this.hud.show(demo);
  }

  // 손 그림이 밀 차를 잡아 빈 칸까지 끌게, 화면에서의 두 자리를 일러 준다
  private aimDemo() {
    const { round, lane, stage, spot } = this;
    spot.set(0, 0.5, -round.car.s);
    lane.deck.localToWorld(spot);
    const from = stage.project(spot);
    spot.set(0, 0.5, -round.job.bay);
    lane.deck.localToWorld(spot);
    const to = stage.project(spot);
    this.hud.aim(from.x, to.x, from.y);
  }

  // 지금 미는 차의 지붕 위(마당 안의 자리)를 spot 에
  private aboveCar(wagon: Wagon) {
    const y = wagon.tall + 0.9,
      { z } = wagon.root.position;
    this.spot.set(0, y, z);
  }

  // 말풍선: 전화는 아바타 머리 위에, 빵은 들이받힌 차 위에, 굴러오는 차는 그 차 위에
  private speak(now: number) {
    const { round, hero, lane } = this,
      wagon = this.wagons[round.jobAt];
    let text = "";
    if ((round.mode === "warn" || round.mode === "runaway") && wagon) {
      text = ROLL_SAYS;
      this.aboveCar(wagon);
    }
    // 차단기가 내려오기 시작하면 화면 가운데에 크게 알린다
    const gateSays = now < this.gateSaysUntil ? GATE_SAYS : "";
    this.hud.warn(gateSays);
    if (this.mine && round.dayAt === 0 && round.startedAt === null) {
      text = MINE_SAYS;
      // 높이 띄우면 옆에서 본 화면에서 뒤차 위에 얹혀 보인다 — 지붕에 바로 붙인다
      const roof = this.mine.tall + MINE_LIFT,
        { z } = this.mine.root.position;
      this.spot.set(0, roof, z);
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
    lane.deck.localToWorld(this.spot);
    const { x, y } = this.stage.project(this.spot);
    this.hud.say(text, x, y);
  }
}
