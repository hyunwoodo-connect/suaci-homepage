import * as THREE from "three";

import type { GameHost } from "@/activities/game";
import { ease } from "@/lib/avatar/motion";
import type { Actor } from "@/lib/game-kit/actor";
import { style } from "@/lib/game-kit/dom";
import { FLOPPED } from "@/lib/game-kit/flop";
import { buzz } from "@/lib/game-kit/haptic";
import { clamp } from "@/lib/game-kit/maths";
import { Play } from "@/lib/game-kit/play";
import { onScreen } from "@/lib/game-kit/pops";
import { INK, LIME, REDUCED_MOTION } from "@/lib/game-kit/theme";
import { say, tallyLine } from "@/lib/game-words";

import { SNOWMEN } from "../goal";
import { SnowAngel } from "./angel";
import type { SoundKey } from "./assets";
import { BUNDLE, MODELS, SOUNDS } from "./assets";
import { Ground } from "./ground";
import { ANGEL, Hero } from "./hero";
import { Stick } from "./hud";
import { Lumps } from "./lumps";
import { distance, FLAT, LIVELY } from "./math";
import { DogView, PlowView } from "./movers";
import type { Happening } from "./round";
import { HOP, Round, SMALLEST } from "./round";
import { Scenery } from "./scenery";
import { Snowball, snowMaterial, SUNK, thingShape } from "./snowball";
import { Snowmen } from "./snowmen";
import { Sunbeams } from "./sunbeams";
import { SizeRing } from "./target";
import type { Spot } from "./town";

// 눈 온 김에: 판정(round)을 돌리고, 일어난 일을 눈덩이·사람·동네·소리로 옮긴다

/** 이만큼(px) 끌면 온 힘 · 이보다 짧으면 안 끈 것 */
const PULL = 46,
  DEAD = 7;
/** 발에서 판정 글자까지의 높이(m) */
const HEAD = 2.5;
/** 끝: 뛰어내리기까지의 틈 · 눈사람을 돌아가는 한 번의 뜀(초) */
const PAUSE = 0.35,
  DETOUR = 0.5;
/** 다 된 눈 천사를 보여 주는 시간(초) */
const HOLD = 0.9;
/** 끝: 눈사람 가운데에서 이만큼은 비켜 뛴다(m) */
const BERTH = 1.8;
const LONGEST_STEP = 1 / 50;
/** 작은 눈덩이 꼭대기의 높이 · 누운 몸의 반 길이(m) */
const STEP = SMALLEST * 2 - SUNK,
  HALF_BODY = 0.6;
const FLAKES = 170;
const WHITE = ["#ffffff", "#dfeaff", "#ffffff"],
  PARTY = ["#caf15e", "#ffffff", "#ff8fb8", "#7fe0ff"];
const KEYS: Record<string, readonly [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};
/** 세운 수에 따라 바뀌는 하늘과 빛: 푸른 새벽 · 파란 낮 · 눈 펑펑 오는 짙푸른 저녁 · 비껴드는 주황 해.
 * 앞의 셋을 푸르게 두어야 해가 나는 순간이 크게 달라 보인다 */
const MOODS = [
  { sky: "#cfe6ff", sun: "#f1f6ff", air: "#f4f9ff", low: "#c6dcff", power: 1.8, fill: 1.5 },
  { sky: "#aed6ff", sun: "#eaf3ff", air: "#eaf4ff", low: "#b4d2ff", power: 1.75, fill: 1.45 },
  { sky: "#8fb2ee", sun: "#d6e4ff", air: "#d8e6ff", low: "#9dbbf5", power: 1.6, fill: 1.5 },
  { sky: "#ffc08a", sun: "#ffb271", air: "#eef0ff", low: "#c3ceff", power: 3.5, fill: 1.5 },
] as const;

/** 게임 */
export class Game extends Play<SoundKey> {
  private round = new Round(Math.random);
  private hero: Hero | null = null;
  private readonly snow = snowMaterial();
  private readonly ground = new Ground();
  private readonly scenery = new Scenery(this.toy);
  private readonly men = new Snowmen(this.toy, this.snow);
  private readonly dog = new DogView(this.toy);
  private readonly plow = new PlowView(this.toy);
  private ball = new Snowball(this.toy, this.snow);
  /** 자리로 올라가는 눈덩이 */
  private flying: Snowball | null = null;
  private readonly arrow: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly angel = new SnowAngel();
  private readonly flakes: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>;
  private readonly sky = new THREE.Color();
  private readonly stick: Stick;
  private readonly ring = new SizeRing();
  private readonly lumps = new Lumps();
  private readonly beams = new Sunbeams();
  private readonly guide = this.hand();
  private touch: { id: number; x: number; y: number; dx: number; dy: number } | null = null;
  private readonly held = new Set<string>();
  private readonly look = new THREE.Vector3();
  private far = 8;
  private wasFit = false;
  private isExact = false;
  private fell = false;
  /** 해가 난 뒤 지난 시간. 아직이면 -1 */
  private sunny = -1;
  private drip = 0;
  /** 해가 낮아진 정도(0..1) */
  private low = 0;
  /** 눈사람 뒤에서 깼으면 옆을 돌아 뛴다 */
  private isAround = false;
  private readonly aside = new THREE.Vector3();
  private crunch = 0;
  private readonly from = new THREE.Vector3();
  private readonly to = new THREE.Vector3();
  private readonly goal = new THREE.Vector3();
  private readonly tint = new THREE.Color();

  constructor(canvas: HTMLCanvasElement, host: GameHost) {
    super(canvas, host, {
      id: "snowball",
      bundle: BUNDLE,
      models: MODELS,
      sounds: SOUNDS,
      tip: rollTip(),
      showAt: PAUSE + DETOUR + FLOPPED + ANGEL + HOLD,
      skipAt: 1.2,
    });
    this.stick = new Stick(this.frame.root);
    const { guide } = this;
    style(guide, { left: "0", top: "0", bottom: "auto", marginLeft: "0" });
    // 손은 늘 고리 위에 온다
    this.frame.root.append(guide);
    const icon = document.createElement("img");
    icon.src = "/events/snowball/goal.svg";
    icon.alt = "";
    style(icon, { width: "26px", height: "26px" });
    this.frame.pill.prepend(icon);
    this.arrow = pointer();
    this.flakes = flakes();
    if (process.env.NODE_ENV !== "production") this.openProbe();
  }

  override stop() {
    super.stop();
    this.scenery.dispose();
    this.snow.dispose();
    this.angel.dispose();
    this.ring.dispose();
    this.lumps.dispose();
    this.beams.dispose();
  }

  protected build(actor: Actor) {
    this.hero = new Hero(actor);
    this.scene.background = this.sky;
    this.scene.fog = new THREE.Fog("#ffffff", 18, 34);
    this.scene.add(
      this.ground.mesh,
      this.scenery.root,
      this.men.root,
      this.dog.root,
      this.plow.root,
      this.ball.root,
      this.arrow,
      this.angel.mesh,
      this.ring.root,
      this.lumps.mesh,
      this.beams.root,
      this.flakes,
    );
    this.shade(9, 10, 34);
  }

  protected fit(aspect: number) {
    this.camera.fov = aspect > 1 ? 40 : 50;
  }

  protected reset() {
    this.round = new Round(Math.random);
    const { town, field } = this.round;
    this.flying?.root.removeFromParent();
    this.flying = null;
    // 끝 장면이 감추고 줄여 놓은 눈덩이를 되살린다
    this.ball.bare();
    this.ball.root.visible = true;
    this.settle(this.ball, this.round.ball, SMALLEST);
    this.scene.add(this.ball.root);
    this.ground.lay(town, field);
    this.scenery.lay(town);
    this.men.lay(town);
    this.hero?.reset();
    this.touch = null;
    this.held.clear();
    this.wasFit = false;
    this.fell = false;
    this.sunny = -1;
    this.lumps.clear();
    this.beams.clear();
    this.ring.reset(this.round.wish.r);
    this.isExact = false;
    this.isAround = false;
    this.crunch = 0;
    this.drip = 0;
    this.angel.wipe();
    this.stick.hide();
    this.frame.tip.textContent = rollTip();
    this.showCount();
    this.mood(1);
    this.aim();
    this.look.copy(this.goal);
    this.far = this.distance();
    this.guide.style.display = "block";
  }

  protected override press(e: PointerEvent) {
    if (this.touch) return;
    this.touch = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 };
    this.showStick();
  }

  protected override move(e: PointerEvent) {
    const { touch } = this;
    if (!touch || touch.id !== e.pointerId) return;
    touch.dx = e.clientX - touch.x;
    touch.dy = e.clientY - touch.y;
    const long = Math.hypot(touch.dx, touch.dy);
    // 멀리 끌면 고리가 따라온다 — 어느 쪽으로든 바로 꺾을 수 있게
    if (long > PULL) {
      const share = PULL / long,
        dx = touch.dx * share,
        dy = touch.dy * share;
      touch.x = e.clientX - dx;
      touch.y = e.clientY - dy;
      touch.dx = dx;
      touch.dy = dy;
    }
    if (long > DEAD) this.first();
    this.showStick();
  }

  protected override release(e: PointerEvent) {
    if (this.touch?.id !== e.pointerId) return;
    this.touch = null;
    this.stick.hide();
  }

  protected override key(name: string, isDown: boolean): boolean {
    if (!KEYS[name]) return false;
    if (isDown) {
      this.held.add(name);
      this.first();
    } else this.held.delete(name);
    return true;
  }

  protected override blur() {
    this.touch = null;
    this.held.clear();
    this.stick.hide();
  }

  protected step(dt: number, time: number) {
    const { round, rested, hero } = this;
    const { ball } = round,
      oldX = ball.x,
      oldZ = ball.z;
    if (this.isStarted && rested < 0) {
      const want = this.want();
      let left = dt;
      while (left > 1e-4 && this.rested < 0) {
        const slice = Math.min(LONGEST_STEP, left);
        left -= slice;
        for (const event of round.step(slice, want.x, want.z)) this.react(event);
      }
    }
    if (rested >= 0) this.rest(rested, dt);
    else if (round.leap) this.fly();
    else {
      const dx = ball.x - oldX,
        dz = ball.z - oldZ;
      this.ball.roll(dx, dz);
      this.settle(this.ball, ball, ball.r);
      const { x, z, r, vx, vz } = ball,
        y = r * 2 - SUNK;
      hero?.ride(dt, time, { x, y, z, r, vx, vz });
      this.trail(dt);
    }
    const isOver = rested >= 0;
    if (isOver) round.field.cover(this.to, 2.6, dt);
    const near = isOver ? this.to.z : ball.z;
    this.ground.update(dt, near, round.plow.isRunning);
    this.scenery.update(dt, time, round, isOver);
    this.men.update(dt, time, round, isOver);
    this.dog.update(dt, time, round.dog);
    this.plow.update(time, round.plow);
    // 끝 장면에는 강아지도 제설차도 끼어들지 않는다
    this.dog.root.visible = !isOver || rested < PAUSE;
    this.plow.root.visible = !isOver;
    this.showArrow(time, isOver);
    const isFit = round.size === 0 && !round.leap;
    if (isFit && !this.wasFit && rested < 0) this.fits();
    this.wasFit = isFit;
    if (round.isThaw && rested < 0) this.shine(dt);
    this.soak(dt, isOver);
    this.lumps.update(dt);
    this.mood(dt);
    this.blowFlakes(dt, time);
    this.follow(dt);
    this.showRing(dt, time, isFit, isOver);
    if (!this.isStarted) this.showHand(time);
  }

  /* ─── 내부 ─────────────────────────── */

  // 첫 손짓: 시계를 켜고 안내를 거둔다
  private first() {
    if (this.isStarted) return;
    this.begin();
    this.guide.style.display = "none";
    this.frame.showTip(false);
  }

  // 눈덩이를 땅에 얹는다
  private settle(view: Snowball, at: Spot, r: number) {
    const y = r - SUNK;
    view.put(at.x, y, at.z, r);
  }

  private want(): { x: number; z: number } {
    if (this.touch) {
      const { dx, dy } = this.touch,
        long = Math.hypot(dx, dy);
      if (long < DEAD) return { x: 0, z: 0 };
      return { x: dx / PULL, z: dy / PULL };
    }
    let x = 0,
      z = 0;
    for (const name of this.held) {
      x += KEYS[name][0];
      z += KEYS[name][1];
    }
    return { x, z };
  }

  private react(event: Happening) {
    const { sounds, hero, round } = this,
      { ball } = round;
    if (event.type === "stick") {
      const { thing } = event,
        mesh = thingShape(thing.kind, this.toy),
        dx = thing.x - ball.x,
        dz = thing.z - ball.z;
      this.ball.stick(mesh, thing.kind, dx, dz);
      const high = 0.08 + thing.size * 0.05,
        pitch = 1.25 - thing.size * 0.2,
        chips = 6 + thing.size * 5;
      sounds.play("snap", pitch);
      buzz(8);
      hero?.hop(high);
      this.bits.burst([thing.x, 0.3, thing.z], chips, WHITE, 1.8);
      return;
    }
    if (event.type === "cap") {
      const { block } = event;
      sounds.play("plop", 0.7);
      sounds.play("snap", 0.7);
      buzz(20);
      hero?.hop(0.26);
      this.shake(0.5);
      this.bits.burst([block.x, 1.3, block.z], 30, WHITE, 3);
      return;
    }
    if (event.type === "bump") {
      const pitch = 1.3 - event.power * 0.3;
      sounds.play("bonk", pitch);
      this.lean(event.x, event.z, 0.4);
      this.bits.burst([event.x, 0.4, event.z], 5, WHITE, 1.2);
      return;
    }
    if (event.type === "crash") {
      sounds.play("bonk", 0.8);
      sounds.play("oops");
      buzz([24, 30, 24]);
      this.ball.shed();
      this.lean(event.x, event.z, 1);
      this.shake(1.2);
      this.bits.burst([event.x, 0.6, event.z], 28, WHITE, 3.2);
      this.lumps.chip(event.x, ball.r, event.z, 11, ball.r);
      this.ring.shrink(event.before);
      const side = event.x > ball.x ? -1 : 1;
      this.callBeside("CRASH", side);
      return;
    }
    if (event.type === "wrong") {
      sounds.play("oops", 1.2);
      const word = event.isBig ? "TOO BIG" : "TOO SMALL";
      const side = round.site.x > ball.x ? -1 : 1;
      this.callBeside(word, side);
      return;
    }
    if (event.type === "growl") {
      const { dog } = round;
      sounds.play("bark", 1.1);
      this.call("!", dog.x, 1.2, dog.z);
      return;
    }
    if (event.type === "honk") {
      sounds.play("vroom", 0.8);
      buzz([16, 40, 16]);
      const { plow } = round,
        side = -plow.way * 6,
        left = ball.x - 1.5,
        right = ball.x + 1.5,
        near = clamp(side, left, right);
      this.call("!", near, 0.6, plow.z, true);
      return;
    }
    if (event.type === "place") return this.launch(event);
    if (event.type === "land") return this.land();
    this.finale();
  }

  // 자리에 닿았다: 굴려 온 눈덩이는 올라가고 사람은 새 눈덩이로 뛴다
  private launch(event: Extract<Happening, { type: "place" }>) {
    const { leap, ball } = this.round;
    if (!leap) return;
    this.isExact = event.isExact;
    this.flying = this.ball;
    this.ball = new Snowball(this.toy, this.snow);
    this.settle(this.ball, ball, 0.01);
    this.scene.add(this.ball.root);
    const { from, r } = leap,
      high = r * 2 - SUNK;
    this.from.set(from.x, high, from.z);
    this.to.set(ball.x, STEP, ball.z);
    this.sounds.play("whoosh");
  }

  private fly() {
    const { leap, ball, town } = this.round;
    if (!leap || !this.flying) return;
    const share = leap.since / HOP,
      t = Math.min(1, share),
      site = town.sites[leap.site],
      moved = THREE.MathUtils.smoothstep(t, 0.08, 0.85),
      high = this.men.seat(leap.site, leap.r),
      low = leap.r - SUNK,
      arcPhase = moved * Math.PI,
      isHead = leap.wish.part === "head",
      arc = Math.sin(arcPhase) * (isHead ? 0.9 : 0.25),
      x = leap.from.x + (site.x - leap.from.x) * moved,
      z = leap.from.z + (site.z - leap.from.z) * moved,
      // 머리는 몸통을 스치지 않게 먼저 솟고 나서 다가간다
      sooner = moved * 1.9,
      early = Math.min(1, sooner),
      risen = isHead ? early : moved,
      y = low + (high - low) * risen + arc;
    this.flying.put(x, y, z, leap.r);
    const grown = THREE.MathUtils.smoothstep(t, 0.2, 0.75) * SMALLEST,
      r = Math.max(0.01, grown);
    this.settle(this.ball, ball, r);
    this.hero?.leap(this.from, this.to, t, this.isExact);
  }

  private land() {
    const { flying, round } = this;
    if (!flying) return;
    this.flying = null;
    const isDone = round.placed === 0,
      at = isDone ? round.stage - 1 : round.stage,
      sizes = round.built[at],
      r = sizes[sizes.length - 1],
      site = round.town.sites[at],
      high = this.men.seat(at, r),
      top = high + r,
      front = site.z + r;
    this.men.put(at, flying, r);
    this.sounds.play("plop", 0.8);
    buzz([14, 24, 14]);
    this.shake(0.7);
    this.bits.burst([site.x, high, front], 22, WHITE, 2.6);
    this.hero?.hop(0.12);
    this.hero?.knock(0.3, 0.2, 0.3);
    this.showCount();
    // 새 눈덩이에 내려선 사람의 머리 위에
    const word = this.isExact ? "PERFECT" : "NICE",
      { ball } = round,
      above = ball.r * 2 + HEAD;
    this.call(word, ball.x, above, ball.z, true);
    if (!isDone) return;
    this.sounds.play("ding");
    this.bits.burst([site.x, top, site.z], 26, PARTY, 3.6);
    this.scenery.light(round.stage >= 2);
  }

  // 까닭을 눈덩이 옆에 띄운다. side: 오른쪽(1)·왼쪽(-1)
  private callBeside(word: string, side: number) {
    const { ball } = this.round,
      x = ball.x + side * (ball.r + 0.85);
    this.call(word, x, ball.r, ball.z);
  }

  private finale() {
    this.sounds.play("win");
    buzz([20, 40, 30]);
    this.stick.hide();
    this.touch = null;
    this.frame.showTip(false);
    const { ball, town, built } = this.round,
      site = town.sites[SNOWMEN - 1],
      [body] = built[SNOWMEN - 1],
      // 발을 왼쪽에 두어 누운 몸이 눈사람 앞 가운데에 온다
      x = site.x - HALF_BODY,
      z = site.z + body + 1.5;
    this.from.set(ball.x, STEP, ball.z);
    this.to.set(x, 0.01, z);
    this.planLeap(site);
    this.round.clearAround(this.to);
    this.round.clearAround(site);
    const tally = tallyLine({ misses: this.round.misses });
    this.clear(tally);
  }

  // 곧장 뛰면 눈사람을 지나는지 본다. 지나면 옆을 거쳐 간다
  private planLeap(site: Spot) {
    const { ball } = this.round,
      dx = this.to.x - ball.x,
      dz = this.to.z - ball.z,
      long = Math.hypot(dx, dz) || 1,
      toX = site.x - ball.x,
      toZ = site.z - ball.z,
      along = (toX * dx + toZ * dz) / long,
      off = (toX * dz - toZ * dx) / long,
      side = ball.x < site.x ? -1 : 1,
      x = site.x + side * 2.55,
      z = site.z + 0.4;
    this.isAround = along > 0 && along < long && Math.abs(off) < BERTH;
    this.aside.set(x, 0, z);
  }

  // 끝 장면: 눈밭에 누워 눈 천사를 만들고, 눈사람 셋이 모여 선다
  private rest(rested: number, dt: number) {
    const { hero, angel, to } = this,
      detour = this.isAround ? DETOUR : 0,
      since = rested - PAUSE,
      t = since - detour,
      left = 1 - rested / PAUSE,
      share = Math.max(0, left),
      shrunk = SMALLEST * share,
      r = Math.max(0.01, shrunk),
      { ball } = this.round;
    const called = t - 0.55;
    this.men.gather(called);
    this.ball.root.visible = share > 0;
    this.settle(this.ball, ball, r);
    if (since <= 0) {
      // 눈덩이가 폭 꺼지며 사람을 내려놓는다
      const y = r * 2 - SUNK;
      hero?.ride(dt, rested, { x: ball.x, y, z: ball.z, r: SMALLEST, vx: 0, vz: 0 });
      this.from.set(ball.x, 0, ball.z);
      return;
    }
    if (t <= 0) {
      const share = since / detour;
      hero?.leap(this.from, this.aside, share, false);
      return;
    }
    const start = this.isAround ? this.aside : this.from,
      wave = hero?.rest(start, to, t) ?? 0,
      lain = t - FLOPPED;
    if (t > FLOPPED - 0.12 && !this.fell) {
      this.fell = true;
      const middle = to.x + HALF_BODY;
      angel.lay(middle, to.z);
      this.sounds.play("plop", 0.6);
      this.shake(0.6);
      this.bits.burst([to.x, 0.2, to.z], 34, WHITE, 2.8);
    }
    if (!this.fell || !hero || lain > ANGEL) return;
    const pressed = ease(5, dt),
      limbs = hero.limbs();
    angel.press(limbs, pressed);
    if (Math.abs(wave) > 0.97 && lain > 0.3) {
      const x = to.x + 0.5 + Math.random() * 0.4,
        z = to.z + 0.7;
      this.bits.burst([x, 0.1, z], 2, WHITE, 1);
    }
  }

  // 마지막 머리: 해가 나고 눈밭에 물이 듣는다
  private shine(dt: number) {
    const { ball } = this.round;
    if (this.sunny < 0) {
      this.sunny = 0;
      this.sounds.play("ding", 0.8);
      buzz([12, 40, 12]);
    }
    this.drip -= dt;
    if (this.drip > 0) return;
    this.drip = 0.13;
    // 눈덩이가 닿은 자리 둘레의 눈밭에 젖은 자국만 남긴다
    const side = Math.random() * Math.PI * 2,
      out = ball.r * (0.7 + Math.random() * 0.5),
      x = ball.x + Math.cos(side) * out,
      z = ball.z + Math.sin(side) * out,
      size = 0.035 + Math.random() * 0.03;
    this.lumps.drip(x, z, size);
  }

  // 해가 난 뒤의 눈밭과 해 기둥. 끝 장면에서는 새 눈이 덮어 얼룩이 걷힌다
  private soak(dt: number, isOver: boolean) {
    if (this.sunny >= 0) this.sunny += dt;
    const { look, sunny } = this,
      soaking = sunny / 2.5,
      wet = isOver ? 0 : clamp(soaking, 0, 1);
    this.ground.soak(wet);
    this.beams.update(dt, look.x, look.z, sunny);
  }

  // 크기가 맞았다: 화살표가 커져 자리를 가리킨다
  private fits() {
    this.sounds.play("combo");
    buzz(12);
  }

  private showRing(dt: number, time: number, isFit: boolean, isOver: boolean) {
    const { ring, round, camera } = this,
      { ball, wish } = round,
      { x, z, r } = ball,
      y = r - SUNK;
    ring.root.visible = !isOver && !round.leap;
    ring.update(dt, time, { x, y, z, r, wish: wish.r, isFit }, camera);
  }

  private lean(x: number, z: number, power: number) {
    const { ball } = this.round,
      far = distance(ball, { x, z }) || 1,
      nx = (x - ball.x) / far,
      nz = (z - ball.z) / far;
    this.hero?.knock(nx, nz, power);
  }

  // 새 눈을 밟을 때의 눈가루와 소리
  private trail(dt: number) {
    const { ball, field, melting } = this.round,
      speed = Math.hypot(ball.vx, ball.vz);
    this.crunch -= dt * speed;
    if (this.crunch > 0 || speed < 0.6) return;
    this.crunch = 0.75;
    const ahead = ball.r * 1.05,
      x = ball.x + (ball.vx / speed) * ahead,
      z = ball.z + (ball.vz / speed) * ahead;
    if (melting) {
      this.bits.burst([ball.x, 0.2, ball.z], 4, ["#8fd0ff", "#c8ecff"], 1.4);
      this.sounds.play("rustle", 1.6);
      return;
    }
    if (field.at(x, z) < 0.4) return;
    const pitch = 1.1 - ball.r * 0.3 + Math.random() * 0.15;
    this.sounds.play("rustle", pitch);
    this.bits.burst([x, 0.05, z], 3, WHITE, 1.2);
  }

  private showStick() {
    const { touch } = this;
    if (!touch) return;
    const box = this.canvas.getBoundingClientRect(),
      at = { x: touch.x - box.left, y: touch.y - box.top };
    this.stick.show(at, touch.dx, touch.dy);
  }

  private showCount() {
    const count = Math.min(SNOWMEN, this.round.stage);
    this.setTally(`${count}/${SNOWMEN}`);
  }

  // 눈덩이 둘레의 화살표가 자리를 가리킨다. 크기가 맞으면 커져서 들썩인다
  private showArrow(time: number, isOver: boolean) {
    const { ball, site, size, leap, touch } = this.round,
      dx = site.x - ball.x,
      dz = site.z - ball.z,
      far = Math.hypot(dx, dz) || 1,
      isReady = size === 0,
      phase = time * 9,
      wave = Math.sin(phase),
      push = isReady ? Math.abs(wave) * 0.32 * LIVELY : 0,
      out = ball.r + 0.5 + push,
      big = isReady ? 1.5 : 0.8,
      x = ball.x + (dx / far) * out,
      z = ball.z + (dz / far) * out;
    this.arrow.visible = !isOver && !leap && far > touch + 1.3;
    this.arrow.position.set(x, 0.07, z);
    this.arrow.rotation.y = Math.atan2(dx, dz);
    this.arrow.scale.setScalar(big);
    this.arrow.material.opacity = isReady ? 1 : 0.55;
  }

  private distance(): number {
    const { r } = this.round.ball,
      isWide = this.camera.aspect > 1,
      near = isWide ? 6.9 : 8.4,
      // 시작하기 전에는 첫 눈사람 자리까지 보이게 물러나 있다
      back = isWide ? 3 : 1.6,
      base = this.isStarted ? near : near + back;
    return base + (r - SMALLEST) * 5.2;
  }

  // 카메라가 볼 자리: 가는 쪽을 더 보여 주고, 위쪽 표시에 가리지 않게 사람을 조금 아래에 둔다
  private aim() {
    const { round, goal, isStarted } = this,
      { ball, site } = round,
      isWide = this.camera.aspect > 1,
      above = isWide ? 0.35 : 0.75,
      ahead = isStarted ? 0.42 : 0,
      y = ball.r + 0.75;
    let x = ball.x + ball.vx * ahead,
      z = ball.z + ball.vz * ahead - above;
    if (!isStarted) {
      x = (ball.x + site.x) / 2;
      z = (ball.z + site.z) / 2;
      // 손 시범을 보일 빈 눈밭을 아래에 남긴다
      z += isWide ? 0.95 : 1.1;
    }
    goal.set(x, y, z);
  }

  private follow(dt: number) {
    const { camera, rested, look, goal } = this,
      isOver = rested >= PAUSE,
      isWide = camera.aspect > 1,
      // 눈사람을 돌아가는 동안은 사람이 화면 밖으로 나가지 않게 그쪽을 본다
      isPassing = isOver && this.isAround && rested < PAUSE + DETOUR,
      quick = isOver ? 2.6 : 5,
      share = ease(quick, dt);
    if (isOver) {
      // 누운 사람과 눈사람의 모자 끝까지 한 화면에
      const x = isPassing ? this.aside.x : this.to.x + HALF_BODY,
        z = this.to.z - (isWide ? 1.2 : 1.5);
      const y = isWide ? 1.5 : 1.1;
      goal.set(x, y, z);
    } else this.aim();
    look.lerp(goal, share);
    // 세운 폰에서는 눈사람 셋의 너비가 들어올 만큼 물러난다
    const roomy = 4.95 / camera.aspect,
      ending = isWide ? 9.6 : roomy,
      wanted = isOver ? ending : this.distance();
    this.far += (wanted - this.far) * share * 0.6;
    const lift = 0.8,
      y = look.y + Math.sin(lift) * this.far,
      z = look.z + Math.cos(lift) * this.far;
    camera.position.set(look.x, y, z);
    camera.lookAt(look);
  }

  private mood(dt: number) {
    const last = MOODS.length - 1,
      { round } = this,
      // 마지막 머리가 올라가는 동안에도 해는 그대로다
      isOut = this.sunny >= 0,
      stage = isOut ? last : Math.min(last, round.stage),
      mood = MOODS[stage],
      { sun, air, tint, sky, scene } = this,
      rate = this.sunny >= 0 ? 3.2 : 1.6,
      share = dt >= 1 ? 1 : ease(rate, dt);
    const blend = (color: THREE.Color, to: string) => {
      tint.set(to);
      color.lerp(tint, share);
    };
    blend(sky, mood.sky);
    if (scene.fog) scene.fog.color.copy(sky);
    blend(sun.color, mood.sun);
    blend(air.color, mood.air);
    blend(air.groundColor, mood.low);
    sun.intensity += (mood.power - sun.intensity) * share;
    air.intensity += (mood.fill - air.intensity) * share;
    // 해가 낮게 비껴들면 그림자가 길어진다
    const { x, z } = this.look,
      { low } = this;
    this.low = dt >= 1 ? 0 : low + ((isOut ? 1 : 0) - low) * share;
    const left = x - 5 - this.low * 4,
      high = 11 - this.low * 3.4,
      front = z + 5 - this.low * 1.5;
    sun.position.set(left, high, front);
    sun.target.position.set(x, 0, z);
    const snowing = 0.35 + stage * 0.2,
      thick = isOut ? 0 : snowing;
    const { material } = this.flakes;
    material.opacity += (thick - material.opacity) * share;
    if (dt >= 1) this.scenery.light(false);
  }

  private blowFlakes(dt: number, time: number) {
    const { flakes, look, round } = this;
    flakes.position.set(look.x, 0, look.z);
    if (REDUCED_MOTION) return;
    const at = flakes.geometry.attributes.position,
      fall = dt * (0.9 + round.stage * 0.6);
    for (let i = 0; i < FLAKES; i += 1) {
      const y = at.getY(i) - fall * (0.7 + (i % 5) * 0.15),
        next = y < 0 ? y + 9 : y,
        phase = time + i,
        x = at.getX(i) + Math.sin(phase) * dt * 0.3;
      at.setY(i, next);
      at.setX(i, x);
    }
    at.needsUpdate = true;
    const thick = round.stage >= 2 ? 1 : 0.3 + round.stage * 0.25,
      many = FLAKES * thick,
      shown = Math.floor(many);
    flakes.geometry.setDrawRange(0, shown);
  }

  // 첫 시범: 사람 아래 빈 눈밭을 누르면 고리가 생기고, 자리 쪽으로 끌면 손잡이가 늘어난다
  private showHand(time: number) {
    const { guide, touch, stick, round } = this;
    guide.style.display = touch ? "none" : "block";
    if (touch) return;
    const { ball, site } = round,
      wide = this.canvas.clientWidth,
      tall = this.canvas.clientHeight,
      isWide = wide > tall;
    this.goal.set(ball.x, -SUNK, ball.z);
    const foot = onScreen(this.goal, this.camera, this.canvas),
      lowest = tall - 150,
      under = foot.y + 84,
      at = isWide ? { x: foot.x + 170, y: tall * 0.5 } : { x: foot.x, y: Math.min(lowest, under) };
    const phase = REDUCED_MOTION ? 0.6 : (time / 2.4) % 1,
      pressed = THREE.MathUtils.smoothstep(phase, 0.06, 0.18),
      pulled = THREE.MathUtils.smoothstep(phase, 0.24, 0.52),
      gone = THREE.MathUtils.smoothstep(phase, 0.86, 0.97),
      dx = site.x - ball.x,
      dz = site.z - ball.z,
      far = Math.hypot(dx, dz) || 1,
      pullX = (dx / far) * PULL * pulled,
      pullY = (dz / far) * PULL * pulled,
      shown = pressed * (1 - gone),
      size = 1.5 - pressed * 0.5,
      ringShown = shown * 0.6;
    stick.show(at, pullX, pullY, ringShown, size);
    // 손끝이 손잡이 가운데에 온다
    const left = at.x + pullX - 22,
      top = at.y + pullY - 4;
    style(guide, {
      opacity: `${1 - gone}`,
      transform: `translate(${left}px, ${top}px)`,
    });
  }

  // 개발 빌드의 시험 창구: 지금 판을 읽고, 손 모형이 끌 쪽을 알려 준다(판을 바꾸지 않는다)
  private openProbe() {
    // 운영 묶음에는 손 모형이 실리지 않는다
    if (process.env.NODE_ENV === "production") return;
    if (!new URLSearchParams(location.search).has("probe")) return;
    void import("./testing").then(({ Hand, SKILLS }) => {
      const hands = {
        good: new Hand(SKILLS.good, Math.random),
        usual: new Hand(SKILLS.usual, Math.random),
        poor: new Hand(SKILLS.poor, Math.random),
      };
      const read = () => ({ round: this.round, rested: this.rested, isStarted: this.isStarted });
      const steer = (name: keyof typeof hands, dt: number) => hands[name].steer(this.round, dt);
      Object.assign(window, { __snowball: { read, steer } });
    });
  }
}

/* ─── 내부 ─────────────────────────── */

function rollTip(): string {
  return say({
    ko: "끌면 그쪽으로 굴러요",
    en: "Drag to roll that way",
    ja: "ドラッグした方へ転がるよ",
  });
}

// 자리를 가리키는 화살표: 라임에 짙은 테
function pointer(): THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> {
  const draw = (grow: number, color: string) => {
    const shape = new THREE.Shape();
    const tip = -0.34 - grow * 1.5,
      half = 0.3 + grow * 1.3,
      back = 0.16 + grow;
    shape.moveTo(0, tip);
    shape.lineTo(half, back);
    shape.lineTo(-half, back);
    const flat = new THREE.ShapeGeometry(shape);
    flat.rotateX(FLAT);
    flat.rotateY(Math.PI);
    const paint = new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false });
    return new THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>(flat, paint);
  };
  const edge = draw(0.07, INK),
    face = draw(0, LIME);
  face.position.y = 0.01;
  face.renderOrder = 1;
  edge.add(face);
  return edge;
}

function flakes(): THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial> {
  const numbers = FLAKES * 3,
    at = new Float32Array(numbers);
  for (let i = 0; i < FLAKES; i += 1) {
    const x = (Math.random() - 0.5) * 15,
      y = Math.random() * 9,
      z = (Math.random() - 0.5) * 15,
      from = i * 3;
    at.set([x, y, z], from);
  }
  const shape = new THREE.BufferGeometry(),
    spots = new THREE.BufferAttribute(at, 3);
  shape.setAttribute("position", spots);
  const pad = document.createElement("canvas");
  pad.width = 32;
  pad.height = 32;
  const pen = pad.getContext("2d");
  if (pen) {
    pen.fillStyle = "#ffffff";
    pen.arc(16, 16, 14, 0, 7);
    pen.fill();
  }
  const map = new THREE.CanvasTexture(pad),
    paint = new THREE.PointsMaterial({
      map,
      size: 0.09,
      transparent: true,
      depthWrite: false,
      color: "#ffffff",
    });
  const points = new THREE.Points(shape, paint);
  points.frustumCulled = false;
  return points;
}
