import * as THREE from "three";

import type { GameHost } from "@/activities/game";
import { ease } from "@/lib/avatar/motion";
import { fetchCast } from "@/lib/game-kit/fetch";
import { Sounds } from "@/lib/game-kit/sound";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import { FIVE_MORE_GOAL } from "../goal";
import { BUNDLE, MODELS, SOUNDS } from "./assets";
import type { Bump } from "./blanket";
import { Blanket } from "./blanket";
import { Calendar } from "./calendar";
import { swing } from "./curve";
import { blankDaylight, daylightAt } from "./daylight";
import { Hud } from "./hud";
import { Input } from "./input";
import { clockFace, goodMorning } from "./morning";
import type { Ghost, Target } from "./pick";
import { isAfterTap, pick } from "./pick";
import { blankPlush } from "./plush";
import { poseAt } from "./poses";
import { Room } from "./room";
import type { Round, RoundEvent, Thing } from "./round";
import { beginRound, loudness, pressEmpty, pressThing, startRound, stepRound } from "./round";
import { Sleeper } from "./sleeper";
import type { Burst } from "./sparks";
import { Sparks } from "./sparks";
import { SPOTS } from "./spots";
import { Stage } from "./stage";
import { ThingKit } from "./thingKit";
import { Things } from "./things";
import { WindowView } from "./window";

// 5분만 더: 판정(round)을 돌리고, 일어난 일을 방·이불·사람·소리로 옮긴다

/** 한 프레임은 길어도 이만큼(초) — 다른 탭에 다녀와도 잠이 한꺼번에 깎이지 않게 */
const MAX_STEP = 0.05;
/** 벌떡 앉아 있는 시간과, 이불을 뒤집어쓰기 시작하는 때(초) */
const SIT_SECONDS = 1.2,
  HIDE_AFTER = 1.35;
/** 깬 뒤(초): 벌떡 앉고 → 일력의 어제 장이 떨어지고 → 도로 눕고 → 끝 화면 → 랜덤박스 */
const ENDING = { sit: 0.55, tear: 1.15, lie: 2.85, show: 3.7, finish: 6 } as const;
/** 잠 눈금이 떠 있는 자리: 머리맡, 디지털시계 바로 밑 */
const METER_AT = new THREE.Vector3(0, 1.3, -1.6);
/** 방의 반사가 더하는 밝기 */
const REFLECTION = 0.16;
/** 이만큼 시끄러우면(round 의 loudness) 두 손이 귀로 간다 */
const FULL_NOISE = 2.2;
/** 울리는 소리의 사이(초) */
const RING_GAP = 0.46;
/** 콤보마다 오르는 음(다섯 음계 — 반음 수) */
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];

const STARS: Burst = {
  colors: ["#ffd257", "#ffffff", "#ff8f70", "#8ff5ff"],
  count: 12,
  size: 0.062,
  rise: 3.1,
  gravity: 6.5,
};
const FLUFF: Burst = {
  colors: ["#ffffff", "#e8e4ff"],
  count: 8,
  size: 0.045,
  rise: 1.5,
  gravity: 1.4,
};

/** 5분만 더 */
export class Game {
  private readonly stage: Stage;
  private readonly plush = blankPlush();
  private readonly light = blankDaylight();
  private readonly room = new Room(this.plush);
  private readonly pane = new WindowView(this.plush);
  private readonly calendar = new Calendar();
  private readonly blanket = new Blanket(this.plush);
  private readonly kit = new ThingKit();
  private readonly things: Things;
  private readonly sparks = new Sparks();
  private readonly sounds = new Sounds(SOUNDS);
  private readonly hud: Hud;
  private readonly input: Input;
  private sleeper: Sleeper | null = null;
  private round: Round = startRound(FIVE_MORE_GOAL.count);
  private startedAt: number | null = null;
  private time = 0;
  /** 하루가 간 정도(0 = 새벽, 1 = 아침) */
  private day = 0;
  private ringIn = 0;
  private ringTurn = 0;
  private bubbleLeft = 0;
  /** 깬 뒤 어디까지 보여 줬나 */
  private hasShownEnding = false;
  private hasFinished = false;
  private targets: Target[] = [];
  private ghosts: Ghost[] = [];
  private readonly bumps: Bump[] = [];
  private readonly spot = new THREE.Vector3();
  private raf = 0;
  private last = 0;
  private stopped = false;
  private readonly sizer: ResizeObserver;

  constructor(
    canvas: HTMLCanvasElement,
    private readonly host: GameHost,
  ) {
    this.stage = new Stage(canvas);
    this.things = new Things(this.kit, () => this.stomp());
    const { scene } = this.stage;
    scene.add(this.room.root, this.pane.root, this.calendar.root, this.blanket.mesh);
    scene.add(this.things.root, this.sparks.mesh);
    const parent = canvas.parentElement ?? document.body;
    this.hud = new Hud(parent, this.sounds.isMuted, {
      onLeave: () => host.onLeave(),
      onMute: (isMuted) => this.sounds.setMuted(isMuted),
    });
    this.input = new Input(canvas, {
      onTap: (x, y) => this.tap(x, y),
      onPress: (id) => this.press(id),
      targets: () => this.targets,
    });
    this.hud.frame.setClock(0);
    this.sizer = new ResizeObserver(() => {
      this.stage.resize();
      this.hud.fit();
      if (this.sleeper) this.stage.render();
    });
    this.sizer.observe(canvas);
  }

  /** 고양이와 아바타를 받아 침대에 눕힌다 */
  async open() {
    try {
      const actor = await fetchCast({
        bundle: BUNDLE,
        models: MODELS,
        locks: () => this.host.locks(),
        onProp: (_, scene) => this.kit.storeCat(scene),
        onProgress: (ratio) => this.host.onProgress(ratio),
        isStopped: () => this.stopped,
      });
      if (!actor) return;
      this.sleeper = new Sleeper(actor);
      this.stage.scene.add(this.sleeper.root);
      Stage.dimReflection(this.stage.scene, REFLECTION);
      this.things.sync(this.round);
      this.last = performance.now();
      this.raf = requestAnimationFrame(this.tick);
      this.host.onProgress(1);
    } catch (err) {
      console.error("five-more", err);
      if (!this.stopped) this.host.onFail();
    }
  }

  /** 한 번 더: 새벽 6시 55분부터 */
  playAgain() {
    this.restart(FIVE_MORE_GOAL.count);
    this.hud.frame.setClock(0);
  }

  /** 박스를 닫고 계속 논다: 목표도 시계도 없이 알람만 */
  keepPlaying() {
    this.restart(null);
    this.hud.frame.setClock(null);
  }

  /** 멈추고 만든 것을 모두 치운다 */
  stop() {
    this.stopped = true;
    cancelAnimationFrame(this.raf);
    this.sizer.disconnect();
    this.input.dispose();
    this.hud.dispose();
    this.sounds.dispose();
    this.things.clear();
    this.sleeper?.dispose();
    this.stage.dispose();
    this.kit.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  private restart(goal: number | null) {
    this.hud.clear();
    this.things.clear();
    this.calendar.reset();
    this.round = startRound(goal);
    this.startedAt = null;
    this.bubbleLeft = 0;
    this.hasShownEnding = false;
    this.hasFinished = false;
    this.ghosts = [];
    this.things.sync(this.round);
  }

  private readonly tick = (now: number) => {
    if (this.stopped) return;
    this.raf = requestAnimationFrame(this.tick);
    const elapsed = (now - this.last) / 1000;
    this.last = now;
    const dt = Math.min(MAX_STEP, elapsed);
    this.update(dt);
    this.stage.render();
  };

  private update(dt: number) {
    const { sleeper, round } = this;
    if (!sleeper) return;
    this.time += dt;
    const events = stepRound(round, dt, Math.random);
    for (const event of events) this.react(event);
    if (round.goal !== null && this.startedAt !== null) {
      const seconds = (performance.now() - this.startedAt) / 1000;
      this.hud.frame.setClock(seconds);
    }
    this.ring(dt);
    if (round.mode === "clear") this.end();
    this.paint(sleeper, dt);
  }

  // 화면의 그 자리를 눌렀다
  private tap(x: number, y: number) {
    if (!this.sleeper) return;
    const target = pick(this.targets, x, y);
    if (target) {
      this.press(target.id);
      return;
    }
    this.begin();
    if (isAfterTap(this.ghosts, x, y, this.time)) return;
    const events = pressEmpty(this.round);
    const at = this.stage.touch(x, y);
    if (events.length > 0) {
      this.blanket.poke(at.x, at.z, 0.045);
      this.sparks.burst(at, FLUFF);
    }
    for (const event of events) this.react(event);
  }

  // 솟은 것을 눌렀다. id 가 없으면 키보드가 허공을 눌렀다
  private press(id: number | null) {
    this.begin();
    const events = id === null ? pressEmpty(this.round) : pressThing(this.round, id);
    for (const event of events) this.react(event);
  }

  private begin() {
    if (this.round.mode !== "wait") return;
    beginRound(this.round);
    this.startedAt = performance.now();
    this.host.onRound();
  }

  private react(event: RoundEvent) {
    const { sounds, things, stage } = this;
    if (event.type === "rise") this.rise(event.thing);
    if (event.type === "hop") {
      const rate = 1.1 + Math.random() * 0.4;
      sounds.play("hop", rate);
      this.dent(event.thing, 0.03);
    }
    if (event.type === "again") {
      things.again(event.thing);
      this.ringIn = 0;
    }
    if (event.type === "leave") things.leave(event.thing, "hide");
    if (event.type === "snooze") {
      things.snooze(event.thing);
      sounds.play("off", 0.75);
      this.hit(event.thing, "한 번 더");
    }
    if (event.type === "off") this.turnOff(event.thing, event.combo);
    if (event.type === "cat") {
      things.leave(event.thing, "pounce");
      const rate = 0.95 + Math.random() * 0.15;
      sounds.play("cat", rate);
      this.remember(event.thing);
    }
    if (event.type === "empty") {
      const rate = 0.9 + Math.random() * 0.25;
      sounds.play("pat", rate);
      this.sleeper?.twitch(0.8);
    }
    if (event.type === "flop") {
      things.hideAll();
      sounds.play("jolt");
      this.blanket.poke(0, -0.3, -0.07);
      if (!REDUCED_MOTION) stage.bump(1);
    }
  }

  private rise(thing: Thing) {
    this.things.add(thing);
    this.dent(thing, -0.05);
    this.ringIn = 0;
    this.input.choose(thing.id);
  }

  private turnOff(thing: Thing, combo: number) {
    this.things.leave(thing, "squash");
    const highest = SCALE.length - 1,
      step = Math.min(highest, combo),
      octaves = SCALE[step] / 12;
    const rate = Math.pow(2, octaves) * 0.9;
    this.sounds.play("off", rate);
    const text = combo > 1 ? `×${combo}` : "";
    this.hit(thing, text);
    const at = this.things.middleOf(thing.id);
    const count = STARS.count + Math.min(10, combo),
      stars = { ...STARS, count };
    if (at) this.sparks.burst(at, stars);
  }

  // 눌린 자리가 움푹 들어가고 글이 튄다
  private hit(thing: Thing, text: string) {
    this.dent(thing, 0.07);
    this.remember(thing);
    if (!REDUCED_MOTION) this.stage.punch(0.018);
    const at = this.things.middleOf(thing.id);
    if (!at || text === "") return;
    const spot = this.stage.project(at);
    this.hud.pop(text, spot);
  }

  private dent(thing: Thing, power: number) {
    const [x, , z] = SPOTS[thing.spot].at;
    this.blanket.poke(x, z, power);
  }

  private remember(thing: Thing) {
    const at = this.things.middleOf(thing.id);
    if (!at) return;
    this.ghosts = this.ghosts.slice(-3);
    const { x, y } = this.stage.project(at);
    this.ghosts.push({ x, y, at: this.time });
  }

  private stomp() {
    this.sounds.play("pat", 1.3);
    this.sleeper?.twitch(1);
    this.blanket.poke(0, -0.8, 0.03);
  }

  // 울리는 것들이 번갈아 운다
  private ring(dt: number) {
    this.ringIn -= dt;
    if (this.ringIn > 0 || this.round.mode === "wait") return;
    const ringing = this.round.things.filter(
      (thing) => thing.kind !== "cat" && thing.state === "ring",
    );
    if (ringing.length === 0) return;
    this.ringTurn += 1;
    const thing = ringing[this.ringTurn % ringing.length];
    const rate = 0.92 + (thing.id % 4) * 0.09;
    const voice = thing.kind === "phone" ? "buzz" : "ring";
    this.sounds.play(voice, rate);
    this.ringIn = RING_GAP / Math.sqrt(ringing.length);
  }

  // 깬 뒤: 늦었다! 하고 벌떡 일어났는데, 일력의 어제 장이 떨어진다
  private end() {
    const { time } = this.round;
    if (this.startedAt !== null) this.finish(this.startedAt);
    if (time > ENDING.tear) this.calendar.tear();
    if (!this.hasShownEnding && time > ENDING.show) {
      this.hasShownEnding = true;
      this.sounds.play("win");
      const now = new Date(),
        note = goodMorning(now);
      this.hud.frame.showEnding(note, "일요일이었다", 34);
    }
    if (this.hasFinished || time < ENDING.finish) return;
    this.hasFinished = true;
    this.host.onFinished();
  }

  private finish(started: number) {
    this.startedAt = null;
    const elapsed = performance.now() - started;
    const seconds = elapsed / 1000,
      tenths = elapsed / 100;
    this.hud.frame.setClock(seconds);
    const record = Math.round(tenths) / 10;
    this.host.onClear({ seconds: record });
  }

  // 판정의 결과를 방으로
  private paint(sleeper: Sleeper, dt: number) {
    const { round, stage, blanket, things, time } = this;
    const isFlopping = round.mode === "flop",
      isEnding = round.mode === "clear";
    const isSitting =
      (isFlopping && round.time < SIT_SECONDS) ||
      (isEnding && round.time > ENDING.sit && round.time < ENDING.lie);
    const isHiding =
      (isFlopping && round.time > HIDE_AFTER) || (isEnding && round.time > ENDING.lie + 0.12);
    this.shine(dt);
    const loud = loudness(round) / FULL_NOISE,
      noise = Math.min(1, loud);
    const pose = poseAt(round.count);
    const wasDown = this.isDown;
    this.isDown = !isSitting;
    if (this.isDown && !wasDown) this.fallBack();
    sleeper.update({ dt, pose, noise, sleep: round.sleep, isSitting, isHiding });
    this.bumps.length = 0;
    sleeper.addBumps(this.bumps);
    things.addBumps(this.bumps);
    blanket.update({ dt, time, bumps: this.bumps, pull: sleeper.pull });
    const weight = isSitting ? 0 : 1,
      face = clockFace(round.count);
    this.room.pressPillow(weight);
    this.room.setClock(face);
    this.calendar.update(dt, time);
    things.update({ dt, time, blanket, face: sleeper.face, chosen: this.input.chosen });
    this.sparks.update(dt);
    const closeness = isEnding && round.time > ENDING.sit ? 1 : isFlopping ? 0.35 : 0;
    stage.follow(closeness, dt);
    this.aim();
    this.write(sleeper);
  }

  private isDown = true;

  private fallBack() {
    this.sounds.play("flop");
    this.blanket.poke(0, -0.6, 0.09);
    this.blanket.poke(0, 0.3, -0.05);
    if (!REDUCED_MOTION) this.stage.bump(0.5);
  }

  private shine(dt: number) {
    const { round, light, stage } = this;
    // 계속 놀 때는 해가 떴다 지기를 되풀이한다
    const laps = round.count / FIVE_MORE_GOAL.count,
      lap = laps % 2,
      wanted = lap > 1 ? 2 - lap : lap;
    this.day += (wanted - this.day) * ease(1.6, dt);
    daylightAt(this.day, light);
    stage.light(light);
    this.plush.uRim.value.copy(light.rim);
    this.plush.uThrough.value = 0.1 + light.beam * 0.7;
    this.room.setLamp(light.lamp);
    const pixels = stage.renderer.domElement.height * 0.045;
    this.pane.update(light, this.day, this.time, pixels);
    const shade = 1 - this.day * 0.8;
    this.hud.setShade(shade);
    const loudest = round.things.find((thing) => thing.kind !== "cat" && thing.state === "ring");
    const at = loudest ? this.things.middleOf(loudest.id) : null;
    const pulse = 0.7 + swing(this.time, 19, 0.3),
      glow = at ? (1.9 - this.day) * pulse * 1.3 : 0;
    stage.alarmLight(at ?? this.spot, glow);
  }

  // 누를 수 있는 것들의 화면 자리
  private aim() {
    const { stage } = this;
    this.targets = [];
    for (const thing of this.round.things) {
      const at = this.things.middleOf(thing.id);
      if (!at || thing.state === "snooze") continue;
      const { x, y } = stage.project(at);
      const radius = stage.pixelsPerMeter(at) * 0.27;
      this.targets.push({ id: thing.id, x, y, radius });
    }
    this.input.keepChosen();
  }

  private write(sleeper: Sleeper) {
    const { round, hud } = this;
    hud.setCount(round.count, round.goal);
    hud.frame.showTip(round.goal !== null && round.count < 1 && round.mode !== "clear");
    const over = this.stage.project(METER_AT);
    // 고양이가 얼굴을 밟는 동안은 눈금이 고양이를 가리지 않게 비킨다
    const isAwake = round.mode === "flop" || round.mode === "clear",
      isAsleep = !isAwake && !this.things.isStomping();
    const meterAt = isAsleep ? over : null;
    hud.setSleep(round.sleep, meterAt, this.time);
    this.spot.copy(sleeper.face);
    this.spot.x += 0.42;
    this.spot.y -= 0.02;
    const beside = this.stage.project(this.spot);
    const line = this.line();
    hud.say(line, beside);
  }

  private line(): string | null {
    const { mode, time } = this.round;
    if (mode === "flop") return time < SIT_SECONDS ? "몇 시야?!" : "5분만…";
    if (mode !== "clear" || time < ENDING.sit || this.hasShownEnding) return null;
    if (time < ENDING.tear + 0.9) return "지각이다!";
    return time < ENDING.lie ? "…어?" : null;
  }
}
