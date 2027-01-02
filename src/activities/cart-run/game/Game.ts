import * as THREE from "three";

import type { GameHost } from "@/activities/game";
import type { Actor } from "@/lib/game-kit/actor";
import { add, isLyingPhone, style } from "@/lib/game-kit/dom";
import { buzz } from "@/lib/game-kit/haptic";
import { Play } from "@/lib/game-kit/play";
import { onScreen } from "@/lib/game-kit/pops";
import { INK, REDUCED_MOTION } from "@/lib/game-kit/theme";
import { say, tallyLine } from "@/lib/game-words";

import { SNACKS } from "../goal";
import type { SoundKey } from "./assets";
import { BUNDLE, MODELS, SOUNDS } from "./assets";
import { BIN, binSpot, buildCart, DECK, LAYER } from "./cart";
import type { Lane } from "./course";
import { BODY, KINDS, slideOf, spotOn } from "./course";
import { Crew } from "./crew";
import { Floor } from "./floor";
import { Glow } from "./glow";
import { Goods } from "./goods";
import { Hero } from "./hero";
import { GAZE, Lot, LOT, PARKED } from "./lot";
import { openProbe } from "./probe";
import type { Rect } from "./racks";
import { rackRects, Racks, TALL } from "./racks";
import type { Happening } from "./rules";
import { CRASH_TIME, Run } from "./rules";
import { FACING, follow, place, TURNING, YAWS } from "./world";

// 카트 타고 한 바퀴: 규칙(rules)을 돌리고, 일어난 일을 카트·몸·가게·소리로 옮긴다

/** 다 담은 뒤 주차장으로 바뀌는 때(초) · 화면이 덮이는 시간 */
const CUT = 0.6,
  FADE = 0.16;
/** 구역마다의 하늘(바닥 끝)·빛의 세기·빛깔 */
const MOODS = [
  { back: "#ffd9cf", sun: 2.1, air: 1.55, tone: "#fff2de" },
  { back: "#ffcfdc", sun: 2, air: 1.5, tone: "#ffe9d2" },
  { back: "#c3e2f7", sun: 1.8, air: 1.4, tone: "#e4f3ff" },
  { back: "#8d86c9", sun: 1.25, air: 1.05, tone: "#d6ccff" },
] as const;
const NIGHT = "#27335f";
/** 첫 화면의 시연(초): 굴러 온다 · 톡 하고 꺾인다 · 잠깐 선다 · 되돌아간다 */
const COME = 1,
  BEND = 1.65,
  REST = 2.1,
  AGAIN = 2.8;
/** 시연에서 카트가 굴러 오는 거리 · 꺾어 나가는 거리(m) */
const ROLL_IN = 1.7,
  ROLL_OUT = 0.95;
/** 시연에서 누르는 자리(띠의 가운데에서) · 누른 뒤 더 미끄러지는 거리(m) */
const ENTER = -0.62,
  SLIDE_ON = 0.62;
/** 천장 불이 하나씩 꺼지는 간식의 수와, 그때마다 남는 빛의 몫 */
const LAMPS = [
  [27, 0.5],
  [28, 0.24],
  [29, 0.08],
] as const;
/** 불이 다 꺼진 가게의 빛깔 */
const DUSK = "#2a2857";
/** 문 닫기 직전: 지나온 통로의 불이 하나씩 꺼지는 사이 · 째깍 소리의 사이(초) */
const DIM_EVERY = 0.35,
  TICK_EVERY = 0.42;
const CONFETTI = ["#caf15e", "#ff8fb8", "#ffd23f", "#7fe0ff"];
const DUST = ["#c9cfea", "#aab3dc"];
const SPARKS = ["#fff6c9", "#ffd23f", "#ffffff"];
const DROPS = ["#bfe9ff", "#7fd0f5", "#ffffff"];
/** 카트로 날아드는 데 걸리는 시간(초) */
const FLIGHT = 0.34;
/** 카트에 담긴 간식의 크기: 이웃과 닿지 않는다 */
const PACKED = 0.41;

/** 카트로 날아드는 간식 */
interface Flying {
  kind: number;
  from: THREE.Vector3;
  slot: number;
  since: number;
}

/** 쏟아진 간식 */
interface Falling {
  kind: number;
  at: THREE.Vector3;
  by: THREE.Vector3;
  turn: THREE.Euler;
  roll: number;
  since: number;
}

/** 게임 */
export class Game extends Play<SoundKey> {
  private run = new Run(Math.random);
  private hero: Hero | null = null;
  private cart: THREE.Mesh | null = null;
  private goods: Goods | null = null;
  private racks: Racks | null = null;
  private floor: Floor | null = null;
  private crew: Crew | null = null;
  private readonly glow = new Glow();
  /** 카트 둘레만 비추는 불 */
  private readonly lamp = new THREE.SpotLight("#fff0cf", 0, 0, 0.62, 0.75, 1.6);
  /** 켜져 있는 천장 불의 몫과, 지금 그림의 밝기 */
  private lit = 1;
  private glowing = 1;
  private lot: Lot | null = null;
  private readonly store = new THREE.Group();
  private readonly guide = this.hand();
  private readonly curtain: HTMLElement;
  private readonly ring: HTMLElement;
  private readonly halo: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  private readonly closeProbe: () => void;
  /** 담긴 간식의 종류(쌓인 차례대로) */
  private held: number[] = [];
  private flying: Flying[] = [];
  private falling: Falling[] = [];
  /** 진열대가 차지하는 바닥 */
  private walls: Rect[] = [];
  private built = "";
  private yaw = YAWS[0];
  private lookU = 0;
  private lookAcross = 0;
  private bump = 0;
  private readonly bumpWay = new THREE.Vector3();
  private lastTap = 0;
  private isOutside = false;
  private isParked = false;
  private isGazing = false;
  private isPaid = false;
  private isSwung = false;
  /** 시연의 시계와, 시연 때문에 카트가 규칙의 자리에서 벗어난 만큼 */
  private shown = 0;
  private readonly shift = new THREE.Vector3();
  /** 이보다 앞선 통로는 불이 꺼졌다 */
  private darkTo = 0;
  private dimmed = 0;
  private ticked = 0;
  private wide = 1;
  private lift = 0;
  /** 첫 손짓 전에는 덜 들어 올려, 눕힌 폰에서도 시연 카트와 손이 다 보인다(0~1) */
  private raised = 0;
  private readonly mark = new THREE.Vector3();
  private readonly aside = new THREE.Vector3();
  /** 진열대에서 통로 쪽 */
  private readonly spill = new THREE.Vector3();
  private readonly feet = new THREE.Vector3();
  private readonly still = new THREE.Euler();
  private readonly back = new THREE.Color();
  private readonly tone = new THREE.Color();

  constructor(canvas: HTMLCanvasElement, host: GameHost) {
    const tip = say({
      ko: "초록 띠에 오면 톡!",
      en: "Tap when you reach the green",
      ja: "緑のところに来たらタップ",
    });
    super(canvas, host, {
      id: "cart-run",
      bundle: BUNDLE,
      models: MODELS,
      sounds: SOUNDS,
      tip,
      showAt: 7.6,
      skipAt: 1.6,
    });
    this.curtain = add(this.frame.root, "div", {
      position: "absolute",
      inset: "0",
      background: INK,
      opacity: "0",
      pointerEvents: "none",
    });
    this.ring = add(this.frame.root, "div", {
      position: "absolute",
      display: "none",
      width: "54px",
      height: "54px",
      boxSizing: "border-box",
      borderRadius: "50%",
      border: `5px solid ${INK}`,
      opacity: "0",
      pointerEvents: "none",
    });
    const ring = new THREE.RingGeometry(0.98, 1.1, 48);
    const lying = -Math.PI / 2;
    ring.rotateX(lying);
    this.halo = new THREE.Mesh(
      ring,
      new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, depthWrite: false }),
    );
    this.halo.renderOrder = 2;
    this.closeProbe = openProbe(() => ({ run: this.run, rested: this.rested }));
  }

  override stop() {
    this.closeProbe();
    this.goods?.dispose();
    this.racks?.dispose();
    this.floor?.dispose();
    super.stop();
  }

  protected build(actor: Actor) {
    const { toy, scene, store } = this;
    this.hero = new Hero(actor);
    this.cart = buildCart(toy);
    this.goods = new Goods(toy);
    this.racks = new Racks(toy);
    this.floor = new Floor();
    this.crew = new Crew(toy);
    this.lot = new Lot(toy);
    this.lot.frame(this.camera.aspect > 1);
    store.add(this.glow.root, this.racks.root, this.floor.root, this.crew.root, this.halo);
    scene.add(this.lamp, this.lamp.target, store, this.cart, this.goods.root, this.lot.root);
    scene.background = this.back;
    this.shade(8.5, 8.5, 34);
  }

  protected fit(aspect: number) {
    const across = 5.3 / aspect,
      upright = Math.max(7.6, across),
      tall = aspect > 1 ? 6.5 : upright;
    this.camera.fov = 32;
    const angle = (this.camera.fov / 360) * Math.PI,
      half = Math.tan(angle);
    this.wide = tall / 2 / half;
    // 눕힌 폰에서는 카트를 화면 아래로 내려, 다음 모서리가 위 표시줄 밑에 보이게 한다
    this.lift = aspect > 1 ? 2.55 : tall * 0.2;
    // 눕힌 폰에서는 안내를 옆으로 비킨다
    const isAside = isLyingPhone(this.canvas);
    style(this.frame.tip, {
      left: isAside ? "22%" : "50%",
      bottom: isAside ? "10%" : "calc(min(44px, 5dvh) + env(safe-area-inset-bottom))",
    });
    this.lot?.frame(aspect > 1);
  }

  protected reset() {
    this.run = new Run(Math.random);
    this.hero?.reset();
    this.crew?.clear();
    this.held = [];
    this.flying = [];
    this.falling = [];
    this.built = "";
    this.yaw = YAWS[0];
    this.bump = 0;
    this.isOutside = false;
    this.lit = 1;
    this.glowing = 1;
    this.lamp.intensity = 0;
    this.raised = this.camera.aspect < 1 ? 1 : 0;
    this.isParked = false;
    this.isGazing = false;
    this.isPaid = false;
    this.isSwung = false;
    this.shown = 0;
    this.shift.set(0, 0, 0);
    this.darkTo = 0;
    this.dimmed = 0;
    this.ticked = 0;
    this.curtain.style.opacity = "0";
    this.store.visible = true;
    this.lot?.open(false);
    const [u, v] = this.run.at;
    this.lookU = u;
    this.lookAcross = u - v;
    this.dye(1);
    this.raise();
    this.showCount();
    this.showHand();
  }

  protected override press() {
    // 두 손가락이 한꺼번에 닿은 것은 한 번으로 친다
    const now = performance.now();
    if (now - this.lastTap < 70) return;
    this.lastTap = now;
    this.tap();
  }

  protected override key(name: string, isDown: boolean, isRepeat: boolean): boolean {
    if (name !== " " && name !== "Enter") return false;
    if (isDown && !isRepeat) this.tap();
    return true;
  }

  protected step(dt: number, time: number) {
    const { run, rested } = this;
    if (rested >= CUT) {
      this.outside(dt, time);
      return;
    }
    for (const event of run.advance(dt)) this.react(event);
    this.close(dt);
    this.raise();
    this.demo(dt);
    this.drive(dt, time);
    this.handle(dt, time);
    const fade = follow(2.2, dt);
    this.dye(fade);
    this.light(dt);
    this.watch(dt);
    this.point(time);
    if (rested > CUT - FADE) {
      const covered = (rested - CUT + FADE) / FADE;
      this.curtain.style.opacity = String(covered);
    }
  }

  /* ─── 내부 ─────────────────────────── */

  private tap() {
    const isFirst = !this.isStarted;
    this.begin();
    for (const event of this.run.tap()) this.react(event);
    if (!isFirst) return;
    this.hideHand();
  }

  private react(event: Happening) {
    const { sounds, run, hero } = this,
      [u, v] = run.at;
    if (event.type === "turn") {
      const isLeft = run.heading === 1,
        side = isLeft ? -1 : 1,
        pitch = 0.9 + Math.random() * 0.25;
      hero?.turn(side, event.isWet);
      sounds.play("turn", pitch);
      if (event.isWet) {
        sounds.play("skid", pitch);
        this.bits.burst([u, 0.1, -v], 12, DROPS, 1.9);
      }
      if (!run.lane.isLesson) this.frame.showTip(false);
      this.hideHand();
      if (event.verdict !== "perfect") return;
      const word = event.chain > 1 ? `PERFECT ×${event.chain}` : "PERFECT",
        more = event.chain - 1,
        step = Math.min(8, more),
        tone = 2 ** (step / 12);
      this.judge(word);
      hero?.rush();
      sounds.play("perfect", tone);
      this.bits.burst([u, 0.15, -v], 10, SPARKS, 2);
      if (event.chain % 5 === 0) hero?.cheer(true);
      buzz(12);
      return;
    }
    if (event.type === "pick") {
      const { snack } = event,
        from = this.snackAt(snack.lane, snack.along, snack.off),
        slot = this.held.length + this.flying.length;
      this.flying.push({ kind: snack.kind, from, slot, since: 0 });
      const tone = 2 ** ((run.count % 8) / 12);
      sounds.play("pick", tone);
      buzz(6);
      this.showCount();
      return;
    }
    if (event.type === "crash") return this.smash(event);
    if (event.type === "scrape") {
      this.judge("CLOSE!");
      this.bits.burst([u, 0.4, -v], 8, SPARKS, 1.8);
      return;
    }
    if (event.type === "zone") {
      sounds.play("zone");
      return;
    }
    if (event.type === "wait" || event.type === "early") {
      this.showHand();
      return;
    }
    this.finale();
  }

  private smash(event: Extract<Happening, { type: "crash" }>) {
    const { sounds, hero } = this,
      { at, way, spilled, isBlocker, miss } = event,
      pitch = 0.9 + Math.random() * 0.2,
      [x, y] = way,
      lurchX = x * 8,
      lurchZ = -y * 8;
    sounds.play("crash", pitch);
    buzz([30, 30, 20]);
    this.shake(1.1);
    this.bump = 1;
    this.bumpWay.set(way[0], 0, -way[1]);
    hero?.stagger();
    hero?.sway(lurchX, lurchZ);
    // 왜 박았는지: 일렀나 늦었나를 말하고, 눌렀어야 할 띠를 번쩍인다
    const why = miss ? miss.fault.toUpperCase() : "MISS",
      word = spilled > 0 ? `${why} −${spilled}` : why;
    if (miss) this.floor?.flash(miss.lane);
    this.judge(word);
    // 담은 것이 카트에서 튀어 나간다
    for (let i = 0; i < spilled; i += 1) {
      const kind = this.held.pop() ?? this.flying.pop()?.kind;
      const from = this.binAt(),
        out = this.sideOut(i);
      if (kind !== undefined) this.toss(kind, from, 0.7, out);
    }
    this.showCount();
    if (isBlocker) return;
    // 진열대의 물건이 와르르
    const rackX = at[0] + x * 0.95,
      rackZ = -at[1] - y * 0.95;
    this.mark.set(rackX, TALL, rackZ);
    this.racks?.rock(this.mark);
    this.spill.copy(this.bumpWay).negate();
    for (let i = 0; i < 9; i += 1) {
      const spread = (i - 4) * 0.2;
      this.aside.set(way[1], 0, way[0]).multiplyScalar(spread).add(this.mark);
      const kind = (i * 3 + this.run.crashes) % KINDS;
      this.toss(kind, this.aside, 0.9, this.spill);
    }
  }

  // 물건 하나가 튀어 올랐다 바닥에 구른다. away: 이쪽으로 쏟아진다
  private toss(kind: number, from: THREE.Vector3, power: number, away?: THREE.Vector3) {
    const angle = Math.random() * Math.PI * 2,
      speed = power * (0.5 + Math.random() * 0.6),
      x = Math.cos(angle) * speed,
      y = 1.6 + Math.random() * 1.6,
      z = Math.sin(angle) * speed,
      by = new THREE.Vector3(x, y, z),
      at = from.clone();
    if (away) by.addScaledVector(away, 1.3);
    const yaw = Math.random() * 6,
      roll = 4 + Math.random() * 6,
      turn = new THREE.Euler(0, yaw, 0);
    this.falling.push({ kind, at, by, turn, roll, since: 0 });
  }

  // 판정은 늘 화면 위쪽 한자리에 뜬다 — 앞길의 펭귄과 간식을 가리지 않게
  private judge(word: string) {
    const { clientWidth, clientHeight } = this.canvas,
      x = clientWidth / 2,
      y = clientHeight * 0.15;
    this.pops.show(word, x, y);
  }

  private finale() {
    const { crashes, bestChain } = this.run,
      [u, v] = this.run.at;
    this.sounds.play("win");
    buzz([20, 40, 30]);
    this.hero?.cheer(true);
    this.bits.burst([u, 1.4, -v], 50, CONFETTI, 4.2);
    const note = tallyLine({ misses: crashes, combo: bestChain });
    this.frame.showTip(false);
    this.clear(note);
  }

  // 새 통로가 이어졌으면 가게를 다시 세운다
  private raise() {
    const { course, lane } = this.run,
      newest = course.lanes[course.lanes.length - 1].id,
      stamp = `${newest}/${lane.id}/${this.darkTo}`;
    if (this.built === stamp) return;
    this.built = stamp;
    course.trim(lane, 5);
    this.racks?.build(course.lanes, this.darkTo);
    this.walls = rackRects(course.lanes);
    this.floor?.build(course.lanes, this.darkTo);
    this.crew?.build(course.lanes, this.walls);
  }

  // 문 닫기 직전: 지나온 통로의 불이 먼 곳부터 하나씩 꺼지고 째깍째깍 소리가 빨라진다
  private close(dt: number) {
    const { run, sounds } = this;
    if (!run.isClosing || run.isClear) return;
    const oldest = run.course.lanes[0].id;
    this.dimmed += dt;
    if (this.dimmed > DIM_EVERY && this.darkTo < run.lane.id) {
      this.dimmed = 0;
      this.darkTo = Math.max(oldest, this.darkTo) + 1;
      sounds.play("thud", 1.5);
    }
    const near = (run.count - 24) * 0.035,
      every = TICK_EVERY - Math.max(0, near);
    // 27개부터 천장 불이 하나씩 꺼진다. 흘려도 다시 켜지지 않는다
    for (const [from, left] of LAMPS)
      if (run.peak >= from && this.lit > left) {
        this.lit = left;
        sounds.play("thud", 0.65);
        buzz(10);
      }
    this.ticked += dt;
    if (this.ticked < every) return;
    this.ticked = 0;
    const pitch = 1.5 + Math.max(0, near) * 2;
    sounds.play("tick", pitch);
  }

  // 천장 불의 밝기와 카트를 따라다니는 불
  private light(dt: number) {
    const { lamp, sun, air } = this;
    this.glowing += (this.lit - this.glowing) * follow(9, dt);
    const dark = 1 - this.glowing,
      { zone } = this.run,
      { sun: noon, air: day, back } = MOODS[zone];
    if (dark < 0.01) return;
    const most = noon * this.glowing,
      mostAir = day * (0.22 + this.glowing * 0.78),
      aheadX = this.mark.x + 0.5,
      aheadZ = this.mark.z - 0.5;
    sun.intensity = Math.min(sun.intensity, most);
    air.intensity = Math.min(air.intensity, mostAir);
    this.tone.set(DUSK);
    this.back.set(back).lerp(this.tone, dark);
    lamp.intensity = dark * 58;
    lamp.position.set(this.mark.x, 6.4, this.mark.z);
    // 가는 쪽을 조금 앞서 비춘다
    lamp.target.position.set(aheadX, 0, aheadZ);
  }

  // 첫 손짓 전: 카트가 굴러 와 띠에서 톡 하고 꺾이는 것을 되풀이해 보여 준다. 시작하면 제자리로 돌아온다
  private demo(dt: number) {
    const { shift, floor } = this;
    if (this.isStarted || REDUCED_MOTION) {
      const fade = -16 * dt,
        kept = Math.exp(fade);
      shift.multiplyScalar(kept);
      floor?.bend(true);
      return;
    }
    const before = this.shown,
      now = (before + dt) % AGAIN,
      { smoothstep } = THREE.MathUtils,
      back = smoothstep(now, REST, AGAIN),
      coming = now / COME,
      came = Math.min(1, coming),
      out = smoothstep(now, COME, BEND),
      // 띠에 막 드는 자리에서 누른다
      along = now < COME ? came * ROLL_IN - ROLL_IN + ENTER : ENTER + out * SLIDE_ON,
      from = now < REST ? along : along - back * (SLIDE_ON + ROLL_IN),
      aside = out * (1 - back),
      z = -aside * ROLL_OUT;
    this.shown = now;
    shift.set(from, 0, z);
    floor?.bend(this.isBending);
    if (before < COME && now >= COME) {
      this.hero?.turn(-1, false);
      this.ripple();
    }
  }

  /** 시연에서 톡 누른 뒤 */
  private get isBending(): boolean {
    return this.shown >= COME && this.shown < REST;
  }

  // 누른 자리에서 번지는 동그라미
  private ripple() {
    const { left, top } = this.guide.style;
    style(this.ring, { left, top, display: "block" });
    this.ring.animate(
      [
        { transform: "translate(-50%, -30%) scale(.3)", opacity: 1 },
        { transform: "translate(-50%, -30%) scale(1.9)", opacity: 0 },
      ],
      { duration: 520, easing: "ease-out", fill: "forwards" },
    );
  }

  // 손 그림: 손끝이 초록 띠 위에 온다. 카트가 띠에 닿는 때 누른다
  private point(time: number) {
    const { run, guide, camera, canvas, aside } = this;
    if (guide.style.display === "none") return;
    const { lane } = run,
      middle = lane.length - slideOf(lane),
      off = -lane.half * 0.62,
      spot = spotOn(lane, middle, off);
    place(spot, 0.03, aside);
    camera.updateMatrixWorld();
    const { x, y } = onScreen(aside, camera, canvas),
      isDemo = !this.isStarted,
      beat = isDemo ? this.shown - COME : ((time * 1.2) % 1) - 0.4,
      far = Math.abs(beat) / 0.2,
      near = 1 - far,
      press = REDUCED_MOTION ? 0 : Math.max(0, near),
      lift = 30 * (1 - press),
      size = 1.2 - press * 0.34,
      top = y - 6;
    style(guide, {
      left: `${x}px`,
      top: `${top}px`,
      bottom: "auto",
      transformOrigin: "46% 10%",
      transform: `translateY(${lift}px) scale(${size})`,
    });
  }

  // 카트와 사람
  private drive(dt: number, time: number) {
    const { run, cart, hero } = this,
      { crashed, heading } = run,
      isCrashed = crashed >= 0;
    if (!cart || !hero) return;
    // 코가 가는 쪽으로 미끄러지듯 돈다
    const rate = isCrashed ? TURNING.crash : TURNING.ride;
    const way = this.isStarted || !this.isBending ? heading : 1;
    this.yaw += (YAWS[way] - this.yaw) * follow(rate, dt);
    const fall = -7 * dt;
    this.bump *= Math.exp(fall);
    const hopping = isCrashed ? (crashed - 0.5) / (CRASH_TIME - 0.5) : 0,
      some = Math.max(0, hopping),
      arc = Math.min(1, some) * Math.PI,
      up = Math.sin(arc) * 0.35,
      phase = time * 40,
      rattle = isCrashed ? Math.sin(phase) * this.bump * 0.05 : 0,
      recoil = -0.16 * this.bump,
      yaw = this.yaw + rattle;
    place(run.at, up, this.mark);
    this.mark.add(this.shift);
    // 박은 만큼 살짝 튕겨 나온다
    this.mark.addScaledVector(this.bumpWay, recoil);
    cart.position.copy(this.mark);
    cart.rotation.set(0, yaw, 0);
    cart.updateMatrixWorld(true);
    this.feet.copy(this.mark);
    this.feet.y += DECK;
    const isRiding = this.isStarted && !run.isWaiting && !isCrashed;
    hero.update({ dt, time, feet: this.feet, way, isRiding });
    this.floor?.follow(this.mark.x, this.mark.z);
    this.floor?.update(dt);
    this.racks?.update(dt);
    this.crew?.update(dt, run.time, time);
    this.signal(time);
  }

  // 지금이 누를 때인지: 바닥의 띠와 카트 둘레의 고리
  private signal(time: number) {
    const { run, halo } = this,
      { lane, aim } = run,
      isLive = run.heading === lane.dir && lane.turn !== null && run.crashed < 0 && !run.isClear;
    // 시연에서는 보이는 카트의 자리로 띠를 켠다
    const at = aim + this.shift.x;
    this.floor?.guide(lane, at, isLive, time);
    halo.position.set(this.mark.x, 0.034, this.mark.z);
    halo.visible = isLive;
    halo.material.opacity = 0.55;
  }

  // 간식: 바닥에 놓인 것, 날아드는 것, 담긴 것, 쏟아진 것
  private handle(dt: number, time: number) {
    const { goods, run, cart, mark, still } = this;
    if (!goods || !cart) return;
    goods.begin();
    this.glow.begin();
    for (const lane of run.course.lanes)
      for (const snack of lane.snacks) {
        if (snack.isTaken) continue;
        const phase = time * 5 + snack.id,
          wave = Math.sin(phase),
          hop = Math.abs(wave) * 0.12,
          turning = time * 2 + snack.id,
          at = this.snackAt(lane, snack.along, snack.off),
          turn = FACING + Math.sin(turning) * 0.35;
        at.y = 0.03 + hop;
        still.set(0, turn, 0, "XYZ");
        const isStar = snack === run.star,
          size = isStar ? 2.7 : 1.45;
        goods.put(snack.kind, at, still, size);
        this.glow.put(snack, at, isStar, time);
      }
    this.glow.end();
    this.pile(goods, cart);
    for (const one of this.flying) {
      one.since += dt;
      const flown = one.since / FLIGHT,
        share = Math.min(1, flown),
        phase = share * Math.PI,
        arc = Math.sin(phase) * 0.42,
        last = BIN - 1,
        shown = Math.min(last, one.slot),
        roll = share * 6;
      binSpot(shown, mark).applyMatrix4(cart.matrixWorld);
      this.aside.lerpVectors(one.from, mark, share);
      this.aside.y += arc;
      still.set(0, roll, 0, "XYZ");
      const size = 1.45 - share * (1.45 - PACKED);
      goods.put(one.kind, this.aside, still, size);
      if (share < 1) continue;
      this.held.push(one.kind);
      this.hero?.bounce();
    }
    this.flying = this.flying.filter((one) => one.since < FLIGHT);
    for (const one of this.falling) this.tumble(one, dt, goods);
    this.falling = this.falling.filter((one) => one.since < 1.5);
    goods.end();
  }

  // 앞 칸에 쌓인 것: 꽉 차면 맨 위의 것이 새것으로 바뀐다
  private pile(goods: Goods, cart: THREE.Mesh) {
    const { held, mark, still } = this,
      over = held.length - BIN,
      extra = Math.max(0, over),
      last = held.length - 1;
    for (let i = 0; i < Math.min(BIN, held.length); i += 1) {
      const isTop = i >= BIN - LAYER,
        shift = isTop ? extra : 0,
        index = i + shift,
        kind = held[Math.min(last, index)],
        turn = this.yaw + ((i * 5) % 7) * 0.9,
        // 저마다 다른 쪽으로 누워 있다
        pitch = ((i * 3) % 5) * 0.28 - 0.56,
        roll = ((i * 7) % 6) * 0.26 - 0.65;
      binSpot(i, mark).applyMatrix4(cart.matrixWorld);
      still.set(pitch, turn, roll, "YXZ");
      goods.lay(kind, mark, still, PACKED);
    }
  }

  private tumble(one: Falling, dt: number, goods: Goods) {
    one.since += dt;
    one.by.y -= 9.5 * dt;
    one.at.addScaledVector(one.by, dt);
    if (one.at.y < 0.02 && one.by.y < 0) {
      one.at.y = 0.02;
      one.by.multiplyScalar(0.45);
      one.by.y *= -0.8;
      one.roll *= 0.4;
    }
    this.shove(one);
    this.clearRacks(one, dt);
    one.turn.y += one.roll * dt;
    const left = (1.5 - one.since) * 4,
      size = Math.min(1, left) * 0.85;
    goods.put(one.kind, one.at, one.turn, size);
  }

  // 구르는 물건은 카트와 사람을 뚫지 않는다: 카트에 닿으면 옆으로 밀려난다
  private shove(one: Falling) {
    if (!this.cart || one.at.y > 2.1) return;
    const { x, z } = this.cart.position,
      ahead = Math.sin(this.yaw),
      side = Math.cos(this.yaw),
      dx = one.at.x - x,
      dz = one.at.z - z,
      along = dx * ahead + dz * side,
      off = dx * side - dz * ahead,
      over = BODY.side + 0.2 - Math.abs(off),
      isBeside = along < BODY.front + 0.2 && along > -BODY.rear - 0.2;
    if (over <= 0 || !isBeside) return;
    const inFront = BODY.front + 0.2 - along;
    // 가까운 쪽으로 민다: 코 앞이면 앞으로, 아니면 옆으로
    if (inFront < over) {
      one.at.x += ahead * inFront;
      one.at.z += side * inFront;
      return;
    }
    const way = Math.sign(off) || 1;
    one.at.x += side * over * way;
    one.at.z -= ahead * over * way;
  }

  // 진열대 속으로 구른 것은 가까운 바깥으로 빠져나온다
  private clearRacks(one: Falling, dt: number) {
    if (one.at.y > TALL - 0.1) return;
    const room = 0.17,
      most = dt * 7;
    for (const [left, right, low, high] of this.walls) {
      const u = one.at.x,
        v = -one.at.z,
        outs = [u - left + room, right + room - u, v - low + room, high + room - v],
        least = Math.min(...outs);
      if (least <= 0) continue;
      const push = Math.min(most, least),
        way = outs.indexOf(least);
      if (way === 0) one.at.x -= push;
      else if (way === 1) one.at.x += push;
      else if (way === 2) one.at.z += push;
      else one.at.z -= push;
    }
  }

  // 담긴 간식이 튀어 나가는 자리(앞 칸의 옆)와 방향
  private binAt(): THREE.Vector3 {
    return new THREE.Vector3(0, 0.75, 0.6).applyMatrix4(
      this.cart?.matrixWorld ?? new THREE.Matrix4(),
    );
  }

  private sideOut(i: number): THREE.Vector3 {
    const way = i % 2 === 0 ? 1 : -1,
      x = Math.cos(this.yaw) * way,
      z = -Math.sin(this.yaw) * way;
    return new THREE.Vector3(x, 0, z).multiplyScalar(1.4);
  }

  private snackAt(lane: Lane, along: number, off: number): THREE.Vector3 {
    const spot = spotOn(lane, along, off),
      at = new THREE.Vector3();
    return place(spot, 0.03, at);
  }

  // 카메라: 카트를 따라가되 다음 모서리 쪽을 조금 먼저 본다
  private watch(dt: number) {
    const { run, camera } = this,
      { lane, at } = run,
      [u, v] = at,
      end = spotOn(lane, lane.length, 0),
      next = lane.turn ?? lane.straight,
      far = next ? spotOn(next, next.length, 0) : end,
      here = u - v,
      soon = end[0] - end[1],
      later = far[0] - far[1],
      wanted = here * 0.5 + soon * 0.3 + later * 0.2,
      along = u + v;
    const goal = this.isStarted || camera.aspect < 1 ? 1 : 0;
    this.raised += (goal - this.raised) * follow(3, dt);
    this.lookAcross += (wanted - this.lookAcross) * follow(2.6, dt);
    this.lookU += (along - this.lookU) * follow(9, dt);
    // 화면 가로(↗−↖)와 세로(↗+↖)를 다시 바닥의 두 축으로
    const up = this.lookU + this.lift * this.raised * Math.SQRT2,
      targetU = (up + this.lookAcross) / 2,
      targetV = (up - this.lookAcross) / 2;
    this.aside.set(targetU, 0, -targetV);
    const height = 0.7,
      rest = (1 - height * height) / 2,
      flat = Math.sqrt(rest);
    camera.position.set(-flat, height, flat).multiplyScalar(this.wide).add(this.aside);
    camera.lookAt(this.aside);
    this.sun.position.copy(this.aside);
    this.sun.position.x -= 5;
    this.sun.position.y += 14;
    this.sun.position.z += 1.5;
    this.sun.target.position.copy(this.aside);
  }

  // 구역마다 불빛이 달라진다. 뒤로 갈수록 가게의 불이 꺼진다
  private dye(share: number) {
    const mood = MOODS[this.run.zone],
      { sun, air } = this;
    this.tone.set(mood.back);
    this.back.lerp(this.tone, share);
    this.tone.set(mood.tone);
    sun.color.lerp(this.tone, share);
    sun.intensity += (mood.sun - sun.intensity) * share;
    air.intensity += (mood.air - air.intensity) * share;
  }

  // 끝 장면: 계산대를 지나 밤 주차장으로
  private outside(dt: number, time: number) {
    const { lot, cart, hero, camera, goods } = this,
      since = this.rested - CUT;
    if (!lot || !cart || !hero || !goods) return;
    if (!this.isOutside) {
      this.isOutside = true;
      this.lamp.intensity = 0;
      this.store.visible = false;
      lot.open(true);
      this.held.push(...this.flying.map((one) => one.kind));
      this.flying = [];
      this.falling = [];
      this.back.set(NIGHT);
      this.sun.color.set("#b9c6ff");
      this.sun.intensity = 1.1;
      this.air.intensity = 1.1;
      this.sun.position.set(-3, 9, 6).add(LOT);
      this.sun.target.position.copy(LOT);
      hero.reset();
    }
    const left = 1 - since / FADE,
      cover = Math.max(0, left),
      { z, yaw, isPaid, isSliding } = lot.roll(since),
      nudge = -11 * dt;
    this.curtain.style.opacity = String(cover);
    lot.update(since, time);
    cart.position.set(0, 0, z).add(LOT);
    cart.rotation.set(0, yaw, 0);
    cart.updateMatrixWorld(true);
    // 계산대를 지나는 순간 폴짝
    if (isPaid && !this.isPaid) {
      this.isPaid = true;
      hero.cheer(false);
      this.sounds.play("zone");
      const at = LOT.z + z;
      this.bits.burst([LOT.x, 1.5, at], 24, SPARKS, 2.6);
    }
    if (isSliding) {
      if (!this.isSwung) this.sounds.play("skid", 0.7);
      this.isSwung = true;
      const soft = nudge * 0.6;
      hero.sway(soft, 0);
      if (Math.random() < dt * 22) this.bits.burst([LOT.x, 0.1, cart.position.z], 3, DUST, 1.1);
    }
    if (since >= PARKED && !this.isParked) {
      this.isParked = true;
      // 멈추는 힘에 몸이 앞으로 쏠린다
      hero.sway(2, 9);
      this.sounds.play("thud", 0.8);
    }
    // 달을 올려다보는 순간 가게 불이 꺼지고 색종이가 터진다
    if (since >= GAZE && !this.isGazing) {
      this.isGazing = true;
      const front = LOT.z + 0.6;
      this.sounds.play("perfect", 0.8);
      this.bits.burst([LOT.x, 2.1, front], 46, CONFETTI, 3.6);
    }
    this.feet.copy(cart.position);
    this.feet.y += DECK;
    const lifting = GAZE - 0.3,
      lifted = GAZE + 0.35,
      gaze = THREE.MathUtils.smoothstep(since, lifting, lifted);
    // 카메라를 본다
    hero.update({
      dt,
      time,
      feet: this.feet,
      way: 0.1,
      isRiding: since < PARKED,
      gaze,
      isLevel: true,
    });
    goods.begin();
    this.yaw = yaw;
    this.pile(goods, cart);
    goods.end();
    // 카메라는 카트 앞에서 뒷걸음질해 문을 나와 선다
    const isWide = camera.aspect > 1,
      near = isWide ? 8.2 : 10.4,
      eye = THREE.MathUtils.smoothstep(since, 0, PARKED),
      gone = -3.4 + (near + 3.4) * eye,
      look = (isWide ? 1.75 : 2.05) - (1 - eye) * 0.75,
      ahead = z * (1 - eye);
    camera.position.set(0.4, 1.9, gone).add(LOT);
    this.aside.set(0, look, ahead).add(LOT);
    camera.lookAt(this.aside);
  }

  private showCount() {
    this.setTally(`${this.run.count}/${SNACKS}`);
  }

  private showHand() {
    this.guide.style.display = "block";
    this.frame.showTip(true);
  }

  private hideHand() {
    this.guide.style.display = "none";
  }
}
