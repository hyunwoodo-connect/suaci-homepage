import type { GameHost } from "@/activities/game";
import { ease } from "@/lib/avatar/motion";
import { recordLine, recordText } from "@/lib/game-labels";
import { fetchCast } from "@/lib/game-kit/fetch";
import { recordSeconds } from "@/lib/game-kit/frame";
import { Sounds } from "@/lib/game-kit/sound";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";
import { tallyLine } from "@/lib/game-words";

import { DAY_OFF_GOAL } from "../goal";
import { BUNDLE, MODELS, SOUNDS } from "./assets";
import { Bits } from "./bits";
import { Controls } from "./controls";
import { MID } from "./course";
import { Finale } from "./finale";
import type { Flight, FlightEvent } from "./flight";
import { SHIELD_SECONDS, flyOn, startFlight, stepFlight } from "./flight";
import { Glider } from "./glider";
import type { Phase } from "./hero";
import { Hero, actOf } from "./hero";
import { Hud } from "./hud";
import { Island } from "./island";
import { Juice } from "./juice";
import { advanceJourney, moodAt, startJourney } from "./journey";
import { Pests } from "./pests";
import { BASE_SPEED, TOP_SPEED } from "./rules";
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
  DEMO_SPEED = 2.6;
/** 기다리는 동안 풍경 속을 나아가는 빠르기(m/초) */
const IDLE_SPEED = 3.2;
/** 부딪힌 순간 멈추는 시간(초) */
const HIT_STOP = 0.07;
/** 첫 안내가 떠 있는 길이(m) */
const TIP_UNTIL = 55;
/** 끝 장면을 눌러서 넘길 수 있게 되는 때(초, 깬 뒤) — 깬 순간 누르고 있던 손이 바로 넘기지 않게 */
const SKIP_FROM = 0.7;
/** 끝 장면에서 누르고 있을 때 흐르는 빠르기(배) */
const HURRY = 2.4;
/** 마지막 도장을 낚은 뒤 느리게 흐르는 시간(초)과 그 빠르기 */
const SLOW_SECONDS = 0.45,
  SLOW_RATE = 0.3;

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
  private readonly juice: Juice;
  private hero: Hero | null = null;
  private flight: Flight = newFlight();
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
  /** 끝 장면에서 새로 누르고 있나 — 깨는 순간부터 누르고 있던 손은 치지 않는다 */
  private isHurrying = false;
  private startedAt: number | null = null;
  private freeze = 0;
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
    const { stage, hud, sounds } = this;
    this.juice = new Juice({ stage, bits, sounds, hud, glider, pests });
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
      this.juice.hero = hero;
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
    this.flight = newFlight();
    this.borders = startJourney();
    this.shift = 0;
    this.x = 0;
    this.y = MID;
    this.slope = 0;
    this.demoSpeed = 0;
    this.startedAt = null;
    this.juice.reset();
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
      this.isHurrying = isHolding;
      if (isHolding) this.skip();
      return;
    }
    if (isHolding && this.phase === "ready") this.begin();
    this.juice.press(isHolding);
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
    // 멈춘 동안에는 그림만 그대로 둔다(시계는 벽시계라 흐른다)
    this.freeze -= dt;
    if (this.freeze > 0) return;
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
      isPressed = beat < DEMO_BEAT,
      swing = isPressed ? DEMO_SPEED : -DEMO_SPEED,
      // 움직임을 줄인 기기에서는 비행기는 가만히 두고 손 그림만 누르고 뗀다
      wanted = REDUCED_MOTION ? 0 : swing;
    this.hud.pressGuide(isPressed);
    this.demoSpeed += (wanted - this.demoSpeed) * ease(7, dt);
    // 가운데로 살짝 당겨 두어 한쪽으로 흘러가지 않는다
    const pull = (MID - this.y) * 0.6;
    this.y += (this.demoSpeed + pull) * dt;
    this.slope = this.demoSpeed / BASE_SPEED;
    this.shift += IDLE_SPEED * dt;
    this.x = this.shift;
  }

  private fly(dt: number) {
    const { flight, juice } = this;
    flight.isHolding = this.isHolding;
    const before = flight.x,
      events = stepFlight(flight, dt);
    this.x = flight.x + this.shift;
    this.y = flight.y;
    this.slope = flight.slope;
    Object.assign(juice, { x: this.x, y: this.y, slope: this.slope, shift: this.shift });
    for (const event of events) this.react(event);
    if (flight.goal !== null) {
      const progress = flight.count / flight.goal;
      advanceJourney(this.borders, progress, this.x);
      this.hud.frame.showTip(flight.x < TIP_UNTIL);
    }
    const moved = flight.x - before;
    juice.leaveTrail(moved, flight.wind);
    if (flight.scrape !== 0 && Math.random() < dt * 14) juice.scrapeBits(flight.scrape);
  }

  // 판정이 알린 일 하나: 깬 것은 여기서, 나머지는 손맛이 답한다
  private react(event: FlightEvent) {
    if (event.type === "clear") this.finish();
    else this.juice.react(event, this.flight);
    // 부딪힌 순간 아주 잠깐 멈춘다 — 덜컹이 손에 닿게
    if (event.type === "hit" && !REDUCED_MOTION) this.freeze = HIT_STOP;
  }

  // 다 모은 뒤: 손을 떼고 섬에 내린다(마지막 도장 뒤 잠깐은 느리게 흐른다)
  private land(dt: number) {
    const isSlow = this.phaseTime < SLOW_SECONDS && !REDUCED_MOTION,
      // 누르고 있으면 끝 장면이 빨리 흐른다(처음 깬 사람도 기다리기만 하지 않게)
      pace = this.isHurrying && this.phaseTime > SKIP_FROM ? HURRY : 1,
      step = isSlow ? dt * SLOW_RATE : dt * pace,
      descent = this.finale.step(step);
    this.x = descent.x;
    this.y = descent.y;
    this.slope = descent.slope;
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
    this.isHurrying = false;
    this.hud.frame.setClock(seconds);
    this.hud.frame.showTip(false);
    this.hud.setShield(0, 1);
    this.hud.setChain(0);
    this.host.onClear({ seconds });
    this.pests.scatter(flight.course.pests, flight.x, this.shift);
    flight.course.pests.length = 0;
    flight.course.stamps.length = 0;
    this.juice.win(flight.speed);
    const note = tallyLine({ misses: flight.hits, combo: flight.bestChain }),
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
    const act = actOf(flight, phase, this.finale);
    hero.update({ dt, act, rush });
    // 기다리는 동안은 카메라가 높이를 따라가지 않는다 — 비행기의 오르내림이 화면에 그대로 보이게
    const watched = phase === "ready" ? MID : y;
    this.stage.follow(x, watched, isLanded, rush, dt);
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

// 판마다 새 하늘길
function newFlight(): Flight {
  const roll = Math.random() * 1e9,
    seed = Math.floor(roll);
  return startFlight(DAY_OFF_GOAL.count, seed);
}
