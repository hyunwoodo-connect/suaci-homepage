import * as THREE from "three";

import type { GameHost } from "@/activities/game";
import type { Actor } from "@/lib/game-kit/actor";
import { FLOPPED } from "@/lib/game-kit/flop";
import { buzz } from "@/lib/game-kit/haptic";
import { clamp, smooth, swing } from "@/lib/game-kit/maths";
import { Play } from "@/lib/game-kit/play";
import { onScreen } from "@/lib/game-kit/pops";
import { say, tallyLine } from "@/lib/game-words";

import { TURNS } from "../goal";
import type { SoundKey } from "./assets";
import { BUNDLE, MODELS, SOUNDS } from "./assets";
import { Hero } from "./hero";
import type { Arrow } from "./marks";
import { Marks } from "./marks";
import { Park } from "./park";
import { Rings } from "./rings";
import type { Happening, Hoop, Slot, Way } from "./rules";
import { BRINK, isSpinning, Round, spinRate } from "./rules";
import type { Flick, Spot } from "./stroke";
import { aimFlick, isUpright, Stroke } from "./stroke";

// 오늘부터 운동: 손가락의 쓸기(Stroke)를 규칙(Round)에 넣고, 일어난 일을 몸·후프·표시·소리로 옮긴다

const CONFETTI = ["#caf15e", "#ff8fb8", "#ffd23f", "#7fe0ff"];
/** 시연 한 바퀴(초): 처지다가 → 손이 쓸고 → 쌩쌩 돈다 */
const DEMO = 3,
  DEMO_SWEEP = 1.1,
  DEMO_SWEPT = 1.5;
/** 손 그림이 쓸고 가는 반 길이(px) */
const SWEEP = 62;
/** 고양이를 누른 것으로 보는 거리(px) */
const CAT_REACH = 66;
/** 이만큼(초) 손이 없으면 손 그림이 다시 나온다 */
const LOST = 5;

/** 게임 */
export class Game extends Play<SoundKey> {
  private round = new Round(Math.random);
  private hero: Hero | null = null;
  private park: Park | null = null;
  private readonly rings = new Rings();
  private readonly marks = new Marks(this.frame.root);
  private readonly guide = this.hand(50);
  private readonly strokes = new Map<number, Stroke>();
  /** 시작하기 전 시연의 후프와 시각 */
  private readonly demo: Hoop = {
    slot: "waist",
    way: 1,
    vigor: 0.3,
    angle: 0,
    flight: 0,
    jam: 0,
    tire: 1,
  };
  private demoFor = 0;
  /** 옆으로·위아래로 제대로 쓸어 본 수, 고양이에게 받아 본 수 */
  private learned = { across: 0, upright: 0, cat: 0 };
  /** 마지막으로 제대로 쓸거나 받은 뒤(초) */
  private idle = 0;
  private fell = false;
  private readonly spare = new THREE.Vector3();

  constructor(canvas: HTMLCanvasElement, host: GameHost) {
    const tip = say({
      ko: "처진 후프를 돌던 쪽으로 쓸어요",
      en: "Swipe a sagging hoop the way it spins",
      ja: "落ちそうな輪を回る向きにはらう",
    });
    super(canvas, host, {
      id: "hoop",
      bundle: BUNDLE,
      models: MODELS,
      sounds: SOUNDS,
      tip,
      showAt: 0.8 + FLOPPED + 2.6,
      skipAt: 1,
    });
    this.guide.style.pointerEvents = "none";
    if (process.env.NODE_ENV !== "production")
      Object.assign(window, {
        __hoop: () => ({
          round: this.round,
          rested: this.rested,
          spots: this.spots(),
          cat: this.catAt(),
        }),
      });
  }

  protected build(actor: Actor) {
    this.hero = new Hero(actor, this.toy);
    this.park = new Park(this.toy);
    this.scene.add(this.park.root, this.rings.root, this.hero.extras);
    this.sun.position.set(-3.5, 5.5, 5);
    this.sun.target.position.set(0, 0.5, -0.3);
    this.shade(5, 4.5, 24);
  }

  protected fit(aspect: number) {
    const isWide = aspect > 1,
      slope = 0.9 / 5.4 / aspect,
      wide = Math.atan(slope) * 2 * THREE.MathUtils.RAD2DEG,
      least = isWide ? 26 : 29,
      fov = Math.max(least, wide);
    this.camera.fov = Math.min(54, fov);
    this.camera.position.set(0, 1.75, 5.4);
    this.camera.lookAt(0, this.aim, 0);
  }

  protected reset() {
    this.fit(this.camera.aspect);
    this.camera.updateProjectionMatrix();
    this.round = new Round(Math.random);
    this.hero?.reset();
    this.park?.reset();
    this.rings.reset();
    this.marks.clear();
    this.strokes.clear();
    this.demoFor = 0;
    this.learned = { across: 0, upright: 0, cat: 0 };
    this.idle = 0;
    this.fell = false;
    this.dusk(0);
    this.showTurns();
  }

  protected override press(e: PointerEvent) {
    const { x, y } = this.local(e);
    // 고양이를 누른 손가락은 쓸기가 아니다
    if (this.isStarted && this.round.isOffering && this.isOnCat(x, y)) {
      this.take();
      return;
    }
    const stroke = new Stroke(x, y, e.timeStamp);
    this.strokes.set(e.pointerId, stroke);
    this.nudge(x);
  }

  protected override move(e: PointerEvent) {
    const stroke = this.strokes.get(e.pointerId);
    if (!stroke) return;
    const { x, y } = this.local(e),
      flick = stroke.move(x, y, e.timeStamp);
    if (flick) this.brush(flick);
  }

  protected override release(e: PointerEvent) {
    this.strokes.delete(e.pointerId);
  }

  // 화살표는 그 줄로 도는 후프 가운데 가장 급한 것을 쓸고, 스페이스는 후프를 더 받는다
  protected override key(name: string, isDown: boolean, isRepeat: boolean): boolean {
    const isMore = name === " " || name === "Enter",
      isAcross = name === "ArrowRight" || name === "ArrowLeft",
      isAlong = name === "ArrowDown" || name === "ArrowUp";
    if (!isMore && !isAcross && !isAlong) return false;
    if (!isDown || isRepeat) return true;
    if (isMore) {
      this.take();
      return true;
    }
    const way = name === "ArrowRight" || name === "ArrowDown" ? 1 : -1;
    if (!this.isStarted) {
      if (isAcross) this.start(way);
      return true;
    }
    const [weakest] = this.round.hoops
      .filter((hoop) => hoop.flight <= 0 && isUpright(hoop.slot) === isAlong)
      .sort((a, b) => a.vigor - b.vigor);
    if (weakest) this.whirl(weakest.slot, way, 0.7);
    return true;
  }

  override stop() {
    super.stop();
    for (const sky of this.park?.skies ?? []) sky.dispose();
  }

  protected override blur() {
    this.strokes.clear();
  }

  protected step(dt: number, time: number) {
    const { round, rested, hero, park, rings } = this,
      isPlaying = this.isStarted && rested < 0;
    if (isPlaying) {
      this.idle += dt;
      for (const event of round.advance(dt)) this.react(event);
    } else if (rested < 0) this.rehearse(dt);
    if (!hero || !park) return;
    const hoops = this.isStarted ? round.hoops : [this.demo],
      away = isPlaying && round.next ? round.away : isPlaying ? 0 : 1;
    hero.update(dt, time, hoops, !this.isStarted, this.rested);
    park.update(dt, time, away, round.isOffering, this.rested);
    if (this.rested >= 0) {
      rings.settle(hoops, this.rested);
      this.closeIn(this.rested);
    } else {
      const slot = this.isStarted && round.misses + round.turns > 0 ? round.next : null;
      rings.update(dt, time, hoops, hero.anchors, { slot, lap: park.lap });
      this.camera.position.set(0, 1.75, 5.4);
      this.camera.lookAt(0, this.aim, 0);
    }
    this.camera.updateMatrixWorld();
    this.mark(time, hoops);
    if (this.rested > 0.8 + FLOPPED && !this.fell) {
      this.fell = true;
      this.sounds.play("plop", 0.6);
      this.shake(0.5);
      this.bits.burst([0, 0.15, -0.6], 20, ["#a6e07a", "#8fd46a", "#ffffff"], 2);
    }
  }

  /* ─── 내부 ─────────────────────────── */

  // 바라보는 높이: 몸이 화면 가운데보다 조금 위에 서고, 아래에 고양이와 엄지의 자리가 남는다
  private get aim(): number {
    return this.camera.aspect > 1 ? 0.85 : 0.84;
  }

  private local(e: PointerEvent) {
    const { left, top } = this.canvas.getBoundingClientRect();
    return { x: e.clientX - left, y: e.clientY - top };
  }

  // 시작하기 전: 후프가 처지면 손이 쓸어 살리는 것을 되풀이해 보인다
  private rehearse(dt: number) {
    this.demoFor += dt;
    const { demo } = this,
      t = this.demoFor % DEMO,
      saved = (t - 1.25) / 0.25,
      tired = (t - 2.4) / 0.6;
    if (t < DEMO_SWEEP) demo.vigor = 0.36 - (t / DEMO_SWEEP) * 0.28;
    else if (t < DEMO_SWEPT) demo.vigor = 0.08 + smooth(saved) * 0.92;
    else demo.vigor = 1 - smooth(tired) * 0.64;
    demo.angle += spinRate(demo) * dt;
  }

  // 누르기만 해도 몸이 움찔한다. 시작 전이면 쓸어 주는 시연을 곧바로 다시 보인다
  private nudge(x: number) {
    const side = x < this.canvas.clientWidth / 2 ? 1 : -1;
    this.hero?.push("waist", side, 0.4);
    const t = this.demoFor % DEMO;
    if (!this.isStarted && t > DEMO_SWEPT + 0.25) this.demoFor = DEMO_SWEEP - 0.25;
  }

  private start(way: Way) {
    this.begin();
    this.round.begin(way);
    const [hoop] = this.round.hoops;
    hoop.angle = this.demo.angle;
    this.cheer("waist", way);
    this.learned.across = 1;
  }

  private brush(flick: Flick) {
    if (!this.isStarted) {
      // 첫 쓸기는 어느 쪽이든 통한다 — 쓴 쪽으로 돈다
      const way = flick.dx < 0 ? -1 : 1;
      this.start(way);
      return;
    }
    const spots = this.spots(),
      hit = aimFlick(flick, spots);
    if (hit) this.whirl(hit.slot, hit.way, flick.quick);
  }

  private whirl(slot: Slot, way: Way, quick: number) {
    const { round, rings } = this,
      verdict = round.flick(slot, way, quick);
    if (verdict === null || verdict === "jammed") return;
    const { x, y, z } = rings.at(slot),
      above = y + 0.24;
    if (verdict === "wrong") {
      const right = -way as Way,
        sign = isUpright(slot) ? (right === 1 ? "↓" : "↑") : right === 1 ? "→" : "←";
      this.call(`${sign} MISS`, x, above, z);
      this.sounds.play("drop", 1.7);
      this.shake(0.25);
      buzz([8, 24, 8]);
      return;
    }
    this.cheer(slot, way);
    if (isUpright(slot)) this.learned.upright += 1;
    else this.learned.across += 1;
    if (verdict === "save") {
      this.call("SAVE!", x, above, z, true);
      this.burstAt(slot, 14, CONFETTI, 2.6);
      buzz([10, 20, 20]);
    } else if (round.combo > 0 && round.combo % 5 === 0)
      this.call(`COMBO ×${round.combo}`, x, above, z);
  }

  // 제대로 쓸었다: 고리가 번쩍이고 몸이 튕기고 조각이 도는 쪽으로 난다
  private cheer(slot: Slot, way: Way) {
    const pitch = 1 + Math.min(12, this.round.combo) * 0.045;
    this.idle = 0;
    this.rings.flash(slot);
    this.hero?.push(slot, way);
    this.sounds.play("spin", pitch);
    this.burstAt(slot, 7, CONFETTI, 1.8);
    buzz(10);
  }

  // 그 후프의 앞에서 조각이 튄다
  private burstAt(slot: Slot, many: number, colors: readonly string[], power: number) {
    const { x, y, z } = this.rings.at(slot),
      front = z + 0.35;
    this.bits.burst([x, y, front], many, colors, power);
  }

  private take() {
    if (!this.round.toss()) return;
    this.learned.cat += 1;
    this.idle = 0;
    this.thrown();
  }

  private thrown() {
    this.park?.press();
    this.sounds.play("meow", 1.15);
    buzz(12);
  }

  private react(event: Happening) {
    const { sounds, round, rings } = this;
    if (event.type === "turn") {
      this.showTurns();
      if (event.count % 10 === 0) {
        const pitch = 0.8 + event.count * 0.006;
        sounds.play("combo", pitch);
      }
    } else if (event.type === "toss") this.thrown();
    else if (event.type === "ready") sounds.play("snap", 1.4);
    else if (event.type === "land") {
      sounds.play("plop", 1.4);
      this.burstAt(event.slot, 6, ["#ffffff"], 1.4);
    } else if (event.type === "droop") sounds.play("snap", 0.7);
    else if (event.type === "drop") {
      const { x, y, z } = rings.at(event.slot);
      rings.lose(event.slot);
      sounds.play("drop");
      this.shake(0.7);
      this.call("MISS", x, y, z);
      buzz([20, 30, 30]);
    } else if (event.type === "stage") {
      this.dusk(event.stage);
      sounds.play("combo", 1.3);
      this.call("SPEED UP!", 0, 2.25, 0, true);
      this.bits.burst([0, 1.7, 0.3], 14, CONFETTI, 2.6);
    } else if (event.type === "clear") this.finale();
    if (event.type === "drop" && round.hoops.length === 0) sounds.play("meow", 0.75);
  }

  private finale() {
    const { slips, bestCombo } = this.round,
      misses = this.round.misses + slips;
    this.hush();
    this.showTurns();
    this.marks.clear();
    this.guide.style.display = "none";
    this.frame.showTip(false);
    this.sounds.play("win");
    buzz([20, 40, 30]);
    this.bits.burst([0, 1.75, 0], 40, CONFETTI, 4.2);
    const tally = tallyLine({ misses, combo: bestCombo });
    this.clear(tally);
  }

  /* ─── 화면 위의 표시 ─────────────────── */

  private seen(x: number, y: number, z: number) {
    this.spare.set(x, y, z);
    return onScreen(this.spare, this.camera, this.canvas);
  }

  // 걸린 후프들이 화면에서 차지하는 자리
  private spots(): Spot[] {
    return this.round.hoops
      .filter((hoop) => hoop.flight <= 0)
      .map(({ slot, vigor }) => {
        const { x, y, z } = this.rings.at(slot),
          radius = this.rings.radius(slot),
          center = this.seen(x, y, z),
          right = x + radius,
          edge = this.seen(right, y, z),
          wide = edge.x - center.x,
          isTall = isUpright(slot),
          halfX = isTall ? wide * 0.5 : wide,
          halfY = isTall ? wide : wide * 0.25;
        return { slot, x: center.x, y: center.y, halfX, halfY, vigor };
      });
  }

  private catAt() {
    const { x, y, z } = this.park?.lap ?? this.spare,
      chest = y + 0.3;
    return this.seen(x, chest, z);
  }

  private isOnCat(x: number, y: number): boolean {
    const cat = this.catAt(),
      dx = x - cat.x,
      dy = y - cat.y;
    return Math.hypot(dx, dy) < CAT_REACH;
  }

  private mark(time: number, hoops: readonly Hoop[]) {
    const { marks, round, hero } = this;
    if (this.rested >= 0 || !hero) return;
    const { x, y, z } = hero.crown,
      // 눕힌 화면에서는 위쪽 판과 겹치지 않게 머리 옆에 둔다
      isWide = this.camera.aspect > 1,
      aside = isWide ? x - 0.75 : x,
      above = isWide ? y - 0.3 : y + 0.2,
      head = this.seen(aside, above, z),
      spinning = this.isStarted ? round.spinning : null;
    marks.count(spinning, head);
    const cat = this.catAt(),
      isOffered = this.isStarted && round.isOffering,
      bubble = isOffered ? { x: cat.x, y: cat.y - 66 } : null;
    marks.offer(bubble, time);
    const sagging = hoops.filter((hoop) => hoop.flight <= 0 && !isSpinning(hoop)),
      arrows = sagging.map((hoop) => this.arrowOn(hoop));
    marks.point(arrows, time);
    this.teach(time, arrows, isOffered);
  }

  private arrowOn({ slot, way, vigor }: Hoop): Arrow {
    const at = this.rings.at(slot),
      radius = this.rings.radius(slot),
      isTall = isUpright(slot),
      beside = slot === "left" ? -0.2 : 0.2,
      // 팔의 것은 고리 바깥 옆에, 몸통의 것은 고리의 앞쪽에
      spotX = at.x + (isTall ? beside : 0),
      spotZ = at.z + (isTall ? 0 : radius),
      { x, y } = this.seen(spotX, at.y, spotZ),
      most = this.canvas.clientWidth - 22;
    return { slot, way, x: clamp(x, 22, most), y, isUrgent: vigor < BRINK };
  }

  // 손 그림: 시연, 처음 쓸 때, 처음 위아래로 쓸 때, 처음 고양이를 누를 때, 오래 손이 없을 때
  private teach(time: number, arrows: readonly Arrow[], isOffered: boolean) {
    const { guide, learned } = this,
      swept = this.demoFor % DEMO,
      isLost = this.idle > LOST,
      arrow = arrows.find(({ slot }) =>
        isUpright(slot) ? learned.upright < 1 || isLost : learned.across < 3 || isLost,
      );
    const isCat = this.isStarted && !arrow && isOffered && (learned.cat < 1 || isLost);
    guide.style.display = arrow || isCat ? "block" : "none";
    this.frame.showTip(!this.isStarted || arrow !== undefined);
    if (arrow) {
      const clock = this.isStarted ? (time * 1.1) % 1 : (swept - DEMO_SWEEP + 0.2) / 0.7,
        along = (smooth(clock) * 2 - 1) * SWEEP * arrow.way,
        isTall = isUpright(arrow.slot),
        x = arrow.x + (isTall ? 0 : along),
        y = arrow.y + (isTall ? along : 0);
      this.putGuide(x, y, 1);
    } else if (isCat) {
      const cat = this.catAt(),
        tapped = (swing(time, 6) + 1) / 2,
        size = 1 - tapped * 0.2;
      this.putGuide(cat.x, cat.y, size);
    } else if (!this.isStarted) {
      // 시연에서 쓸고 난 손은 잠깐 머물렀다 사라진다
      if (swept > DEMO_SWEPT + 0.25) return;
      const at = this.arrowOn(this.demo),
        x = at.x + SWEEP;
      guide.style.display = "block";
      this.putGuide(x, at.y, 1);
    }
  }

  // 손끝이 그 자리에 닿게 놓는다
  private putGuide(x: number, y: number, size: number) {
    Object.assign(this.guide.style, {
      left: "0",
      top: "0",
      bottom: "auto",
      marginLeft: "0",
      transformOrigin: "50% 15%",
      transform: `translate(${x - 24}px, ${y - 8}px) scale(${size})`,
    });
  }

  private showTurns() {
    const whole = Math.floor(this.round.turns),
      turns = Math.min(TURNS, whole);
    this.setTally(`${turns}/${TURNS}`);
  }

  // 깬 뒤: 쌓인 후프 너머로 매트가 보이게 올라간다
  private closeIn(rested: number) {
    const along = rested / 2,
      eased = smooth(along),
      isWide = this.camera.aspect > 1,
      { lerp, smoothstep } = THREE.MathUtils,
      // 폴짝 뛰는 몸이 화면 가장자리와 위쪽 판에 잘리지 않게 잠깐 물러서서 올려다본다
      hop = smoothstep(rested, 0, 0.2) * (1 - smoothstep(rested, 1.2, 2.1)),
      high = lerp(1.75, 2.1, eased),
      back = lerp(5.4, 5.2, eased) + hop * 0.9,
      aside = -hop * 0.22,
      settled = isWide ? 0.5 : 0.52,
      gaze = lerp(this.aim, settled, eased) + hop * 0.2,
      deep = -eased * 0.5;
    this.camera.position.set(aside, high, back);
    this.camera.lookAt(aside, gaze, deep);
  }

  // 하늘과 빛: 저녁에서 밤으로
  private dusk(stage: number) {
    const { park, sun, air } = this;
    if (!park) return;
    this.scene.background = park.skies[stage];
    sun.color.set(["#fff3e0", "#ffe3c8", "#ffd0c8", "#d8d4ff"][stage]);
    sun.intensity = [2.6, 2.4, 2.2, 1.9][stage];
    air.color.set(["#ffffff", "#fff0ea", "#f0e4ff", "#cfd4ff"][stage]);
  }
}
