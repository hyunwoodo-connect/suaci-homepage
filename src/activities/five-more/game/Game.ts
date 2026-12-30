import * as THREE from "three";

import type { GameHost } from "@/activities/game";
import { recordLine, recordText } from "@/lib/game-labels";
import { fetchCast } from "@/lib/game-kit/fetch";
import { recordSeconds } from "@/lib/game-kit/frame";
import { Sounds } from "@/lib/game-kit/sound";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";
import { say, tallyLine } from "@/lib/game-words";

import { FIVE_MORE_GOAL } from "../goal";
import { BUNDLE, MODELS, SOUNDS } from "./assets";
import { Bedroom, FINALE_STARS, FLUFF, SIT_SECONDS, STARS } from "./bedroom";
import { ENDING, Finale } from "./finale";
import { Hud } from "./hud";
import { Input } from "./input";
import type { Ghost, Target } from "./pick";
import { isAfterTap, isOnHint, pick } from "./pick";
import { Ringer } from "./ringer";
import type { Round, RoundEvent, Thing } from "./round";
import { beginRound, pressEmpty, pressThing, startRound, stepRound } from "./round";
import type { Sleeper } from "./sleeper";
import { SILL_SPOT, SPOTS } from "./spots";

// 5분만 더: 판정(round)을 돌리고, 일어난 일을 방·이불·사람·소리로 옮긴다

/** 한 프레임은 길어도 이만큼(초) — 다른 탭에 다녀와도 잠이 한꺼번에 깎이지 않게 */
const MAX_STEP = 0.05;
/** 잠 눈금이 떠 있는 자리: 머리맡, 디지털시계 바로 밑 */
const METER_AT = new THREE.Vector3(0, 1.3, -1.6);
/** 잠이 이만큼 남으면 한 번 알린다 */
const LOW_SLEEP = 0.35;
/** 마지막 알람을 끈 순간: 이만큼(초) 동안 느리게 간다 — 별이 천천히 퍼진다 */
const LAST_SLOW = { seconds: 0.32, rate: 0.3 } as const;
/** 마지막 알람에 차례로 오르는 음(빠르기)과 그 사이(ms) */
const CHORD = [1.2, 1.5, 1.8, 2.4],
  CHORD_GAP = 75;
/** 방금 끈 자리 옆에 고양이가 와 있을 때 연타를 봐주는 시간(초) */
const CAT_GRACE = 0.3;
/** 처음 몇 번만 그림으로 일러 준다: 고양이 위의 가위표, 한 번 끈 휴대폰의 한마디 */
const CAT_TIPS = 2,
  SNOOZE_TIPS = 2;
/** 물건의 가운데 높이(m) — 곧 솟을 자리를 미리 누른 손을 알아보는 데 쓴다 */
const MIDDLE = 0.27;
/** 콤보마다 오르는 음(다섯 음계 — 반음 수) */
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];

/** 마지막 알람의 별이 터지는 세 자리(옆으로, m) */
const FINALE_SPREAD = [0, -0.55, 0.55];

/** 5분만 더 */
export class Game {
  private readonly bed: Bedroom;
  private readonly sounds = new Sounds(SOUNDS);
  private readonly hud: Hud;
  private readonly input: Input;
  private round: Round = startRound(FIVE_MORE_GOAL.count);
  private startedAt: number | null = null;
  private time = 0;
  private readonly ringer = new Ringer();
  private readonly finale = new Finale();
  /** 이번에 걸린 시간(초)과, 깨기 전까지의 내 최고 기록(깬 적이 없으면 undefined) */
  private seconds = 0;
  private before: number | undefined = undefined;
  private slowLeft = 0;
  private wasLow = false;
  private catsSeen = 0;
  private snoozes = 0;
  /** 가위표를 띄울 고양이 */
  private markedCat: number | null = null;
  private targets: Target[] = [];
  /** 곧 솟을 자리들(px) */
  private readonly hints: { x: number; y: number }[] = [];
  private ghosts: Ghost[] = [];
  private readonly spot = new THREE.Vector3();
  private raf = 0;
  private last = 0;
  private stopped = false;
  private readonly sizer: ResizeObserver;

  constructor(
    canvas: HTMLCanvasElement,
    private readonly host: GameHost,
  ) {
    this.bed = new Bedroom(canvas, {
      onStomp: () => this.stomp(),
      onFallBack: () => this.sounds.play("flop"),
    });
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
      this.bed.stage.resize();
      this.hud.fit();
      this.fit();
      if (this.bed.sleeper) this.bed.stage.render();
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
        onProp: (_, scene) => this.bed.kit.storeCat(scene),
        onProgress: (ratio) => this.host.onProgress(ratio),
        isStopped: () => this.stopped,
      });
      if (!actor) return;
      this.bed.lay(actor);
      this.bed.things.sync(this.round);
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
    this.bed.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  private restart(goal: number | null) {
    this.hud.clear();
    this.round = startRound(goal);
    this.fit();
    this.bed.reset(this.round);
    this.startedAt = null;
    this.finale.reset();
    this.slowLeft = 0;
    this.wasLow = false;
    this.markedCat = null;
    this.ghosts = [];
  }

  // 눕힌 폰에서는 창틀의 자리가 위 판에 가려진다 — 그 자리를 쓰지 않는다
  private fit() {
    this.round.shut = this.hud.isShort ? [SILL_SPOT] : [];
  }

  private readonly tick = (now: number) => {
    if (this.stopped) return;
    this.raf = requestAnimationFrame(this.tick);
    const elapsed = (now - this.last) / 1000;
    this.last = now;
    // 마지막 알람을 끈 바로 뒤에는 잠깐 느리게 간다
    const rate = this.slowLeft > 0 ? LAST_SLOW.rate : 1,
      dt = Math.min(MAX_STEP, elapsed) * rate;
    this.slowLeft -= elapsed;
    this.update(dt);
    this.bed.stage.render();
  };

  private update(dt: number) {
    const { round } = this,
      { sleeper } = this.bed;
    if (!sleeper) return;
    this.time += dt;
    const events = stepRound(round, dt, Math.random);
    for (const event of events) this.react(event);
    if (round.goal !== null && this.startedAt !== null) {
      const seconds = (performance.now() - this.startedAt) / 1000;
      this.hud.frame.setClock(seconds);
    }
    const ring = this.ringer.step(round, dt);
    if (ring) this.sounds.play(ring.voice, ring.rate);
    this.warn();
    if (round.mode === "clear") this.end();
    this.bed.paint(round, dt, this.time, this.input.chosen);
    this.aim();
    this.write(sleeper);
  }

  // 화면의 그 자리를 눌렀다
  private tap(x: number, y: number) {
    if (!this.bed.sleeper) return;
    if (this.round.mode === "clear") {
      this.skip();
      return;
    }
    const target = pick(this.targets, x, y);
    if (target) {
      // 방금 끈 자리 옆에 고양이가 와 있었다면, 이어진 연타는 고양이를 누른 것이 아니다
      const isCat = this.round.things.some(
        (thing) => thing.id === target.id && thing.kind === "cat",
      );
      if (isCat && isAfterTap(this.ghosts, x, y, this.time, CAT_GRACE)) return;
      this.press(target.id);
      return;
    }
    this.begin();
    // 방금 끈 자리의 연타도, 들썩이는 자리를 미리 누른 것도 틀린 손이 아니다
    if (isAfterTap(this.ghosts, x, y, this.time) || isOnHint(this.hints, x, y)) return;
    const events = pressEmpty(this.round);
    const at = this.bed.stage.touch(x, y);
    if (events.length > 0) {
      this.bed.blanket.poke(at.x, at.z, 0.045);
      this.bed.sparks.burst(at, FLUFF);
    }
    for (const event of events) this.react(event);
  }

  // 솟은 것을 눌렀다. id 가 없으면 키보드가 허공을 눌렀다
  private press(id: number | null) {
    if (this.round.mode === "clear") {
      this.skip();
      return;
    }
    this.begin();
    const events = id === null ? pressEmpty(this.round) : pressThing(this.round, id);
    for (const event of events) this.react(event);
  }

  // 깬 적이 있는 사람은 깬 뒤의 이야기를 눌러서 넘긴다(처음 보는 사람에게는 끝까지 보여 준다)
  private skip() {
    if (this.before === undefined) return;
    const jumped = this.finale.skip(this.round.time);
    if (jumped !== null) this.round.time = jumped;
  }

  private begin() {
    if (this.round.mode !== "wait") return;
    beginRound(this.round);
    this.startedAt = performance.now();
    this.host.onRound();
  }

  private react(event: RoundEvent) {
    const { sounds } = this,
      { things, stage } = this.bed;
    if (event.type === "rise") this.rise(event.thing);
    if (event.type === "hop") {
      const rate = 1.1 + Math.random() * 0.4;
      sounds.play("hop", rate);
      this.dent(event.thing, 0.03);
    }
    if (event.type === "again") {
      things.again(event.thing);
      this.ringer.hurry();
    }
    if (event.type === "leave") things.leave(event.thing, "hide");
    if (event.type === "snooze") {
      things.snooze(event.thing);
      sounds.play("off", 0.75);
      this.snoozes += 1;
      // 처음 몇 번만 말로도 일러 준다 — 그 뒤로는 조여 드는 고리가 말한다
      const text = this.snoozes <= SNOOZE_TIPS ? "SNOOZE!" : "";
      this.hit(event.thing, text);
    }
    if (event.type === "wait") {
      things.nudge(event.thing);
      sounds.play("hop", 1.8);
    }
    if (event.type === "off") this.turnOff(event.thing, event.combo);
    if (event.type === "clear") this.clear();
    if (event.type === "cat") {
      things.leave(event.thing, "pounce");
      const rate = 0.95 + Math.random() * 0.15;
      sounds.play("cat", rate);
      this.buzz([12, 40, 12]);
      this.remember(event.thing);
    }
    if (event.type === "empty") {
      const rate = 0.9 + Math.random() * 0.25;
      sounds.play("pat", rate);
      this.bed.sleeper?.twitch(0.8);
    }
    if (event.type === "flop") {
      things.hideAll();
      sounds.play("jolt");
      this.buzz([30, 50, 30]);
      this.bed.blanket.poke(0, -0.3, -0.07);
      if (!REDUCED_MOTION) stage.bump(1);
    }
  }

  private rise(thing: Thing) {
    this.bed.things.add(thing);
    this.dent(thing, -0.05);
    this.ringer.hurry();
    this.input.choose(thing.id);
    if (thing.kind !== "cat") return;
    const rate = 1 + Math.random() * 0.2;
    this.sounds.play("mew", rate);
    this.catsSeen += 1;
    if (this.catsSeen <= CAT_TIPS) this.markedCat = thing.id;
  }

  private turnOff(thing: Thing, combo: number) {
    this.bed.things.leave(thing, "squash");
    const highest = SCALE.length - 1,
      step = Math.min(highest, combo),
      octaves = SCALE[step] / 12;
    const rate = Math.pow(2, octaves) * 0.9;
    this.sounds.play("off", rate);
    const isLast = this.round.mode === "clear",
      text = combo > 1 && !isLast ? `×${combo}` : "";
    this.hit(thing, text);
    this.buzz(8);
    const at = this.bed.things.middleOf(thing.id);
    const count = STARS.count + Math.min(10, combo),
      stars = { ...STARS, count };
    if (at && !isLast) this.bed.sparks.burst(at, stars);
    if (at && isLast) this.celebrate(at);
  }

  // 마지막 알람: 음이 차례로 오르고, 별이 세 군데서 크게 터지고, 잠깐 느리게 간다
  private celebrate(at: THREE.Vector3) {
    CHORD.forEach((rate, i) => {
      this.hud.frame.after(i * CHORD_GAP, () => this.sounds.play("off", rate));
    });
    this.buzz([20, 40, 30]);
    for (const side of FINALE_SPREAD) {
      this.spot.copy(at);
      this.spot.x += side;
      this.spot.y += Math.abs(side) * 0.5;
      this.bed.sparks.burst(this.spot, FINALE_STARS);
    }
    const spot = this.bed.stage.project(at);
    this.hud.pop("ALL OFF!", spot, true);
    if (REDUCED_MOTION) return;
    this.slowLeft = LAST_SLOW.seconds;
    this.bed.stage.punch(0.05);
  }

  // 손에 닿는 짧은 떨림 — 소리를 껐거나 움직임을 줄인 기기에서는 뺀다
  private buzz(pattern: number | number[]) {
    if (this.sounds.isMuted || REDUCED_MOTION || typeof navigator.vibrate !== "function") return;
    navigator.vibrate(pattern);
  }

  // 잠이 얼마 안 남았다: 한 번 알린다
  private warn() {
    const isLow = this.round.mode === "play" && this.round.sleep < LOW_SLEEP;
    if (isLow && !this.wasLow) {
      this.sounds.play("low");
      this.buzz(25);
    }
    this.wasLow = isLow;
  }

  // 눌린 자리가 움푹 들어가고 글이 튄다
  private hit(thing: Thing, text: string) {
    this.dent(thing, 0.07);
    this.remember(thing);
    if (!REDUCED_MOTION) this.bed.stage.punch(0.018);
    const at = this.bed.things.middleOf(thing.id);
    if (!at || text === "") return;
    const spot = this.bed.stage.project(at);
    this.hud.pop(text, spot);
  }

  private dent(thing: Thing, power: number) {
    const [x, , z] = SPOTS[thing.spot].at;
    this.bed.blanket.poke(x, z, power);
  }

  private remember(thing: Thing) {
    const at = this.bed.things.middleOf(thing.id);
    if (!at) return;
    this.ghosts = this.ghosts.slice(-3);
    const { x, y } = this.bed.stage.project(at);
    this.ghosts.push({ x, y, at: this.time });
  }

  private stomp() {
    this.sounds.play("pat", 1.3);
    this.bed.sleeper?.twitch(1);
    this.bed.blanket.poke(0, -0.8, 0.03);
  }

  // 깬 순간: 걸린 시간을 틀에 알리고 이 기기의 최고 기록과 견준다
  private clear() {
    if (this.startedAt === null) return;
    const elapsed = performance.now() - this.startedAt;
    this.startedAt = null;
    this.seconds = recordSeconds(elapsed);
    this.hud.frame.setClock(this.seconds);
    // 틀이 이번 기록을 적기 전에 읽어 둔다
    this.before = this.host.best();
    this.host.onClear({ seconds: this.seconds });
  }

  // 깬 뒤: 늦었다! 하고 벌떡 일어났는데, 일력의 어제 장이 떨어진다
  private end() {
    const cues = this.finale.step(this.round.time);
    if (cues.tear) {
      this.bed.calendar.tear();
      this.sounds.play("tear");
    }
    if (cues.show) this.showEnding();
    if (cues.finish) this.host.onFinished();
  }

  private showEnding() {
    const { seconds, hud } = this;
    this.sounds.play("win");
    const note = tallyLine({}),
      title = recordText(seconds),
      extra = recordLine(seconds, this.before) ?? "";
    hud.frame.showEnding(note, title, 34, extra);
  }

  // 누를 수 있는 것들과 곧 솟을 자리들의 화면 자리. 한 번 끈 휴대폰도 남긴다 — 또 눌러도 빈 곳을 누른 것이 아니다
  private aim() {
    const { round } = this,
      { stage } = this.bed;
    this.targets = [];
    for (const thing of round.things) {
      const at = this.bed.things.middleOf(thing.id);
      if (!at) continue;
      const { x, y } = stage.project(at);
      const radius = stage.pixelsPerMeter(at) * 0.27;
      this.targets.push({ id: thing.id, x, y, radius });
    }
    this.hints.length = 0;
    for (const { spot } of round.coming) {
      const [x, y, z] = SPOTS[spot].at;
      const height = y + MIDDLE;
      this.spot.set(x, height, z);
      const hint = stage.project(this.spot);
      this.hints.push(hint);
    }
    this.input.keepChosen();
  }

  private write(sleeper: Sleeper) {
    const { round, hud } = this;
    hud.setCount(round.count, round.goal);
    const shade = 1 - this.bed.day * 0.8;
    hud.setShade(shade);
    hud.frame.showTip(round.goal !== null && round.count < 1 && round.mode !== "clear");
    const over = this.bed.stage.project(METER_AT);
    // 고양이가 얼굴을 밟는 동안은 눈금이 고양이를 가리지 않게 비킨다
    const isAwake = round.mode === "flop" || round.mode === "clear",
      isAsleep = !isAwake && !this.bed.things.isStomping();
    const meterAt = isAsleep ? over : null;
    hud.setSleep(round.sleep, meterAt, this.time);
    this.spot.copy(sleeper.face);
    this.spot.x += 0.42;
    this.spot.y -= 0.02;
    const beside = this.bed.stage.project(this.spot);
    const line = this.line();
    hud.say(line, beside);
    // 첫 손길 전에는 손가락이 첫 알람을 두드려 보인다. 처음 보는 고양이 위에는 가위표
    const first = round.mode === "wait" ? this.targets[0] : null;
    hud.hints.tapAt(first ?? null, this.time);
    const cat = this.targets.find((target) => target.id === this.markedCat),
      above = cat ? { x: cat.x, y: cat.y - cat.radius - 26 } : null;
    hud.hints.crossAt(above, this.time);
  }

  private line(): string | null {
    const { mode, time } = this.round;
    if (mode === "flop")
      return time < SIT_SECONDS
        ? say({ ko: "몇 시야?!", en: "What time is it?!", ja: "今何時？！" })
        : say({ ko: "5분만…", en: "5 more minutes…", ja: "あと5分…" });
    if (mode !== "clear" || time < ENDING.sit || this.finale.isShown) return null;
    if (time < ENDING.tear + 0.9) return say({ ko: "지각이다!", en: "I'm late!", ja: "遅刻だ！" });
    return time < ENDING.lie ? "…?" : null;
  }
}
