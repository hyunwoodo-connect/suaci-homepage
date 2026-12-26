import type { GameHost } from "@/activities/game";
import { recordLine, recordText } from "@/lib/game-labels";
import { fetchCast } from "@/lib/game-kit/fetch";
import { recordSeconds } from "@/lib/game-kit/frame";
import { Sounds } from "@/lib/game-kit/sound";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import { DAY_OFF_GOAL } from "../goal";
import { BUNDLE, MODELS, SOUNDS } from "./assets";
import type { Burst } from "./bits";
import { Bits } from "./bits";
import { Controls } from "./controls";
import type { Pest, Stamp } from "./course";
import { MID } from "./course";
import * as FX from "./effects";
import { Finale } from "./finale";
import type { Flight, FlightEvent } from "./flight";
import { SHIELD_SECONDS, flyOn, startFlight, stepFlight } from "./flight";
import { Glider } from "./glider";
import type { Phase } from "./hero";
import { Hero, actOf } from "./hero";
import { Hud } from "./hud";
import { Island } from "./island";
import { advanceJourney, moodAt, startJourney } from "./journey";
import { ease } from "./motion";
import { flightNote } from "./note";
import { Pests } from "./pests";
import { chainPitch, vary } from "./pitch";
import { quipOf } from "./quips";
import { BASE_SPEED, CEIL, FLOOR, TOP_SPEED } from "./rules";
import { Scenery } from "./scenery";
import { Sky } from "./sky";
import { Stage } from "./stage";
import { Stamps } from "./stamps";

// 게임의 진행: 받기 → 손 그림이 꾹 누르고 떼는 것을 보여 주며 기다림 → 첫 손길에 출발(시계 시작) → 물결을 그리며 도장 모으기
// → 백사십 개 → 섬에 내림 → 끝 화면. 판정은 flight, 그리기는 나머지가 한다. 여기서는 일이 일어난 순서대로 그들을 부른다

/** 한 프레임은 길어도 이만큼(초) — 다른 탭에 다녀와도 길을 건너뛰지 않게 */
const MAX_STEP = 0.05;
/** 기다리는 동안 손 그림이 누르고 떼는 박자(초)와 비행기가 오르내리는 빠르기(m/초) */
const DEMO_BEAT = 0.8,
  DEMO_SPEED = 0.8;
/** 기다리는 동안 풍경 속을 나아가는 빠르기(m/초) */
const IDLE_SPEED = 3.2;
/** 꼬리에 김을 남기는 간격(m) */
const TRAIL_GAP = 0.55;
/** 첫 안내가 떠 있는 길이(m) */
const TIP_UNTIL = 55;
/** 끝 장면을 눌러서 넘길 수 있게 되는 때(초, 깬 뒤) — 깬 순간 누르고 있던 손이 바로 넘기지 않게 */
const SKIP_FROM = 0.7;
/** 마지막 도장을 낚은 뒤 느리게 흐르는 시간(초)과 그 빠르기 */
const SLOW_SECONDS = 0.45,
  SLOW_RATE = 0.3;

/** 높이를 흩어 내는 소리 */
type SoundKey = "whoosh" | "land" | "gold" | "hit" | "boing";

/** 연차 냈어요 */
export class Game {
  private readonly stage: Stage;
  private readonly sky = new Sky();
  private readonly scenery = new Scenery();
  private readonly stamps = new Stamps();
  private readonly pests = new Pests();
  private readonly bits = new Bits();
  private readonly glider = new Glider();
  private readonly island = new Island();
  private readonly sounds = new Sounds(SOUNDS);
  private readonly hud: Hud;
  private readonly controls: Controls;
  private readonly sizer: ResizeObserver;
  private readonly finale: Finale;
  private hero: Hero | null = null;
  private flight: Flight = startFlight(DAY_OFF_GOAL.count);
  private borders = startJourney();
  private phase: Phase = "ready";
  private phaseTime = 0;
  private time = 0;
  /** 길의 자리에 더해 세계의 자리가 되는 만큼(m) — 기다리는 동안 풍경 속을 나아간 거리 */
  private shift = 0;
  /** 비행기의 세계 자리와 기울기(그리는 값) */
  private x = 0;
  private y = MID;
  private slope = 0;
  private demoSpeed = 0;
  private isHolding = false;
  private startedAt: number | null = null;
  private trail = 0;
  private quipTurn = 0;
  private raf = 0;
  private last = 0;
  private stopped = false;

  constructor(
    canvas: HTMLCanvasElement,
    private readonly host: GameHost,
  ) {
    this.stage = new Stage(canvas);
    const { scenery, stamps, pests, bits, glider, island, sky } = this;
    this.stage.scene.add(sky.mesh, scenery.root, island.root, stamps.root, pests.root);
    this.stage.scene.add(bits.root, glider.root);
    const parent = canvas.parentElement ?? document.body;
    const onLeave = () => host.onLeave(),
      onMute = (isMuted: boolean) => this.sounds.setMuted(isMuted);
    this.hud = new Hud(parent, this.sounds.isMuted, { onLeave, onMute }, () => this.skip());

    this.finale = new Finale({
      stage: this.stage,
      hud: this.hud,
      pests,
      bits,
      island,
      sounds: this.sounds,
      onFinished: () => host.onFinished(),
    });
    this.controls = new Controls(canvas, (isHolding) => this.hold(isHolding));
    this.sizer = new ResizeObserver(() => {
      this.stage.resize();
      this.hud.layout();
      if (this.hero) this.stage.render();
    });
    this.sizer.observe(canvas);
  }

  /** 아바타를 받아 비행기에 태운다 */
  async open() {
    try {
      const actor = await fetchCast({
        bundle: BUNDLE,
        models: MODELS,
        locks: () => this.host.locks(),
        onProp: () => {},
        onProgress: (ratio) => this.host.onProgress(ratio),
        isStopped: () => this.stopped,
      });
      if (!actor) return;
      const hero = new Hero(actor);
      this.hero = hero;
      this.glider.body.add(hero.root);
      this.setOut();
      this.update(0.016);
      this.stage.render();
      this.last = performance.now();
      this.raf = requestAnimationFrame(this.tick);
      this.host.onProgress(1);
    } catch (err) {
      console.error("day-off", err);
      if (!this.stopped) this.host.onFail();
    }
  }

  /** 한 번 더: 도장 없이 처음부터 */
  playAgain() {
    this.hud.clear();
    this.setOut();
  }

  /** 박스를 닫고 계속 논다: 섬에서 다시 날아오른다 */
  keepPlaying() {
    this.hud.clear();
    flyOn(this.flight);
    // 내린 자리에서 이어 난다 — 길의 자리는 건너뛰어도 세계의 자리는 그대로다
    this.shift = this.x - this.flight.x;
    this.hud.setCount(this.flight.count, null);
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
    const { sky, scenery, stamps, pests, bits, glider, island, stage } = this;
    for (const it of [sky, scenery, stamps, pests, bits, glider, island, stage]) it.dispose();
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
    this.update(dt);
    this.stage.render();
  };

  private go(phase: Phase) {
    this.phase = phase;
    this.phaseTime = 0;
  }

  // 새 길을 깔고 출발선에 뜬다
  private setOut() {
    this.flight = startFlight(DAY_OFF_GOAL.count);
    this.borders = startJourney();
    this.shift = 0;
    this.x = 0;
    this.y = MID;
    this.slope = 0;
    this.demoSpeed = 0;
    this.startedAt = null;
    this.trail = 0;
    this.scenery.reset();
    this.pests.reset();
    this.bits.reset();
    this.island.hide();
    this.finale.reset();
    this.stage.jumpTo(MID);
    this.hud.setCount(0, DAY_OFF_GOAL.count);
    this.hud.setWind(0);
    this.hud.frame.setClock(0);
    this.hud.frame.showTip(true);
    this.hud.showGuide(true);
    this.go("ready");
  }

  // 손과 키: 누르기 시작했거나 모두 뗐다
  private hold(isHolding: boolean) {
    this.isHolding = isHolding;
    if (!this.hero) return;
    if (this.phase === "landing") {
      if (isHolding) this.skip();
      return;
    }
    if (isHolding && this.phase === "ready") this.begin();
    // 누르는 순간 바로 보이고 들린다: 코가 톡 들리고 꼬리에서 김이 난다
    this.glider.flickNose(isHolding);
    if (!isHolding) return;
    this.ring("whoosh", 1.05, 0.15);
    this.puff(FX.FLICK, -1.2, -0.1, -2);
  }

  // 끝 장면을 눌렀다(캔버스든 끝 화면이든)
  private skip() {
    if (this.phase === "landing" && this.phaseTime > SKIP_FROM) this.finale.skip();
  }

  // 첫 손길: 시계가 돌고 손 그림을 거둔다. 기다리며 오르내리던 자리에서 그대로 이어 난다
  private begin() {
    this.startedAt = performance.now();
    this.host.onRound();
    this.shift = this.x;
    const slope = this.demoSpeed / BASE_SPEED;
    Object.assign(this.flight, { y: this.y, slope });
    this.hud.showGuide(false);
    this.stage.nudge(0.5);
    this.go("play");
  }

  private update(dt: number) {
    const { hero, flight } = this;
    if (!hero) return;
    this.phaseTime += dt;
    this.time += dt;
    if (this.phase === "ready") this.idle(dt);
    else if (this.phase === "play") this.fly(dt);
    else this.land(dt);
    if (this.startedAt !== null) {
      const seconds = (performance.now() - this.startedAt) / 1000;
      this.hud.frame.setClock(seconds);
    }
    this.paint(hero, flight, dt);
  }

  // 기다리는 동안: 손 그림이 누르면 오르고 떼면 내려간다 — 무엇을 하면 되는지 그대로 보여 준다
  private idle(dt: number) {
    const beat = this.phaseTime % (DEMO_BEAT * 2),
      isPressed = beat < DEMO_BEAT && !REDUCED_MOTION,
      wanted = REDUCED_MOTION ? 0 : isPressed ? DEMO_SPEED : -DEMO_SPEED;
    this.hud.pressGuide(isPressed);
    this.demoSpeed += (wanted - this.demoSpeed) * ease(7, dt);
    // 가운데로 살짝 당겨 두어 한쪽으로 흘러가지 않는다
    const pull = (MID - 0.2 - this.y) * 1.2;
    this.y += (this.demoSpeed + pull) * dt;
    this.slope = this.demoSpeed / BASE_SPEED;
    this.shift += IDLE_SPEED * dt;
    this.x = this.shift;
  }

  private fly(dt: number) {
    const { flight } = this;
    flight.isHolding = this.isHolding;
    const before = flight.x,
      events = stepFlight(flight, dt);
    this.x = flight.x + this.shift;
    this.y = flight.y;
    this.slope = flight.slope;
    for (const event of events) this.react(event);
    if (flight.goal !== null) {
      const progress = flight.count / flight.goal;
      advanceJourney(this.borders, progress, this.x);
      this.hud.frame.showTip(flight.x < TIP_UNTIL);
    }
    const moved = flight.x - before;
    this.leaveTrail(moved);
    if (flight.scrape !== 0 && Math.random() < dt * 14) this.scrapeBits(flight.scrape);
  }

  // 다 모은 뒤: 손을 떼고 섬에 내린다(마지막 도장 뒤 잠깐은 느리게 흐른다)
  private land(dt: number) {
    const isSlow = this.phaseTime < SLOW_SECONDS && !REDUCED_MOTION,
      step = isSlow ? dt * SLOW_RATE : dt,
      descent = this.finale.step(step);
    this.x = descent.x;
    this.y = descent.y;
    this.slope = descent.slope;
  }

  private react(event: FlightEvent) {
    const { sounds, stage } = this;
    switch (event.type) {
      case "stamp":
        this.gain(event.stamp, event.chain);
        break;
      case "hit":
        this.crash(event.pest, event.lost);
        break;
      case "deflect":
        this.deflect(event.pest);
        break;
      case "shield":
        sounds.play("beep");
        break;
      case "scrape":
        this.ring("land", 1.65, 0.15);
        this.scrapeBits(event.side);
        stage.bump(0.25);
        break;
      case "gust":
        sounds.play("gust");
        this.puff(FX.GUST, -1, 0, -4);
        this.say("바람 탔다", "good");
        stage.nudge(1);
        break;
      case "clear":
        this.finish();
        break;
      default:
        break;
    }
  }

  private gain(stamp: Stamp, chain: number) {
    const { flight, hud } = this,
      at = stamp.x + this.shift;
    if (stamp.isGold) {
      this.ring("gold", 1, 0.05);
      this.bits.burst(at, stamp.y, 0, FX.GLITTER);
      this.say("+4", "good");
      this.stage.nudge(0.8);
      this.glider.swell(1);
      navigator.vibrate?.(18);
    } else {
      const pitch = chainPitch(chain);
      this.sounds.play("stamp", pitch);
      this.bits.burst(at, stamp.y, 0, FX.POP);
      this.glider.swell(0.45);
    }
    this.hero?.bounce(0.5);
    hud.setCount(flight.count, flight.goal, "up");
  }

  private crash(pest: Pest, lost: number) {
    const { flight, sounds, stage } = this,
      at = pest.x + this.shift,
      away = pest.y > flight.y ? 6 : -4;
    this.pests.fling(pest, this.shift, 5, away);
    this.ring("hit", 1, 0.08);
    sounds.play("ping", 1.1);
    stage.bump(1);
    this.glider.shudder(1);
    this.bits.burst(at, pest.y, 0, FX.PAPERS);
    if (lost > 0) this.puff({ ...FX.DROPPED, count: lost }, -0.6, 0.3, -3);
    const quip = quipOf(pest.kind, this.quipTurn),
      cost = lost > 0 ? ` -${lost}` : "";
    this.quipTurn += 1;
    this.say(`${quip}${cost}`, "bad");
    this.hud.setCount(flight.count, flight.goal, "down");
    navigator.vibrate?.(60);
  }

  // 자동응답이 튕겨 냈다
  private deflect(pest: Pest) {
    const away = pest.y > this.flight.y ? 7 : -5,
      at = pest.x + this.shift;
    this.pests.fling(pest, this.shift, 9, away);
    this.ring("boing", 1, 0.12);
    this.bits.burst(at, pest.y, 0, FX.BOUNCE);
    this.say("부재중", "good");
    this.stage.nudge(0.6);
  }

  // 비행기에서 (dx, dy)만큼 떨어진 자리에 흩뿌린다. along: 앞뒤로 쏠리는 빠르기(m/초)
  private puff(burst: Burst, dx: number, dy: number, along: number) {
    const x = this.x + dx,
      y = this.y + dy;
    this.bits.burst(x, y, 0, { ...burst, along });
  }

  // 소리를 낸다: centre 둘레로 조금씩 다른 높이로
  private ring(key: SoundKey, centre: number, spread: number) {
    const rate = vary(centre, spread);
    this.sounds.play(key, rate);
  }

  // 비행기 위에 짧은 말을 띄운다
  private say(text: string, tone: "good" | "bad") {
    const headX = this.x + 0.4,
      headY = this.y + 1.15,
      at = this.stage.project(headX, headY);
    this.hud.say(text, at.x, at.y, tone);
  }

  private scrapeBits(side: number) {
    const edge = side < 0 ? FLOOR + 0.1 : CEIL - 0.1,
      rise = side < 0 ? 1.6 : -1.2;
    const sparks = { ...FX.SCRAPE, rise, along: -2 },
      behind = this.x - 0.4;
    this.bits.burst(behind, edge, 0, sparks);
  }

  // 지나온 길에 김을 남긴다. 바람이 가득하면 반짝이도 섞인다
  private leaveTrail(moved: number) {
    this.trail += moved;
    if (this.trail < TRAIL_GAP) return;
    this.trail = 0;
    const tailX = this.x - 1.35,
      tailY = this.y - this.slope * 1.3;
    this.bits.burst(tailX, tailY, 0, FX.VAPOR);
    if (this.flight.wind > 0.98) this.bits.burst(tailX, tailY, 0, FX.SPARK);
  }

  // 깬 순간: 걸린 시간을 알리고, 떠 있던 것을 날려 보내고, 섬으로 내려간다
  private finish() {
    const { flight } = this,
      started = this.startedAt ?? performance.now(),
      taken = performance.now() - started,
      seconds = recordSeconds(taken),
      // onClear 가 이번 기록을 적기 전에 읽어 둔다
      before = this.host.best();
    this.startedAt = null;
    this.hud.frame.setClock(seconds);
    this.hud.frame.showTip(false);
    this.hud.setShield(0, 1);
    this.host.onClear({ seconds });
    this.pests.scatter(flight.course.pests, flight.x, this.shift);
    flight.course.pests.length = 0;
    flight.course.stamps.length = 0;
    this.sounds.play("win");
    const carried = flight.speed * 0.8;
    this.puff(FX.CONFETTI, 1, 0.5, carried);
    this.stage.nudge(1);
    navigator.vibrate?.([30, 40, 30]);
    const note = flightNote(flight),
      extra = recordLine(seconds, before) ?? "";
    this.finale.start({
      x: this.x,
      y: this.y,
      speed: flight.speed,
      canSkip: before !== undefined,
      ending: { note, title: recordText(seconds), extra },
    });
    this.go("landing");
  }

  // 판정의 결과를 화면으로
  private paint(hero: Hero, flight: Flight, dt: number) {
    const { x, y, slope, phase, time, shift } = this,
      isLanded = phase === "landing" && this.finale.isDown,
      pace = (flight.speed - BASE_SPEED) / (TOP_SPEED - BASE_SPEED),
      rush = phase === "play" ? Math.max(0, pace) : 0,
      mood = moodAt(this.borders, x);
    this.glider.update({ dt, x, y, slope, rush, isLanded });
    const act = actOf(flight, phase, this.finale.isOff);
    hero.update({ dt, act, rush });
    this.stage.follow(x, y, isLanded, rush, dt);
    const eye = this.stage.camera.position.x;
    this.sky.paint(mood, this.stage);
    this.scenery.tintSea(this.sky.haze, this.sky.glow);
    this.scenery.update(eye, this.borders, mood, x, y, time);
    this.stamps.update(flight.course.stamps, flight.x, shift, time);
    this.pests.update(flight.course.pests, flight.x, shift, time, dt);
    this.finale.paint(time, dt);
    this.bits.update(x, y, rush, flight.speed, time, dt);
    if (phase !== "play") return;
    this.hud.setWind(flight.wind);
    this.hud.setShield(flight.shield, SHIELD_SECONDS);
  }
}
