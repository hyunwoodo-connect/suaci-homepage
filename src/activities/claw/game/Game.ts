import * as THREE from "three";

import type { GameHost } from "@/activities/game";
import type { Actor } from "@/lib/game-kit/actor";
import { isLyingPhone, isPcScreen, style } from "@/lib/game-kit/dom";
import { buzz } from "@/lib/game-kit/haptic";
import { isOnTop } from "@/lib/game-kit/input";
import { Play } from "@/lib/game-kit/play";
import { onScreen } from "@/lib/game-kit/pops";
import { seeded } from "@/lib/game-kit/random";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";
import { say, tallyLine } from "@/lib/game-words";

import { TARGET } from "../goal";
import type { SoundKey } from "./assets";
import { BUNDLE, MODELS, SOUNDS } from "./assets";
import { Caption } from "./caption";
import { Hero, LAID, POPPED } from "./hero";
import { Machine, NIGHT } from "./machine";
import { Pile } from "./pile";
import { PlushShop } from "./plush";
import type { Happening, Toy } from "./rules";
import { CHUTE, Crane, FINALE, HIGH, RAIL, WORTH } from "./rules";

// 인형 뽑기: 손가락을 규칙(rules)에 넘기고, 일어난 일을 몸·기계·인형·소리로 옮긴다

/** 한 번에 셈하는 시간(초) · 손가락이 수레를 끄는 배수 · 방향키로 가는 빠르기(m/s) */
const TICK = 1 / 120,
  GAIN = 1.25,
  KEY_RUN = 1.7;
/** 줄이 다 감기기 조금 앞에 뗀 손은 이만큼(초) 기다려 준다 */
const EARLY = 0.3;
const CONFETTI = ["#caf15e", "#ff8fb8", "#ffd23f", "#7fe0ff"],
  FLUFF = ["#ffffff", "#ffe3ec", "#fff3c4"],
  SHREDS = ["#ffd23f", "#ffe58a", "#ff7d9c"],
  SPARKS = ["#ffd23f", "#fff6c9", "#ffffff"];
/** 이어 넣을수록 높아지는 음(반음) */
const TUNE = [0, 2, 4, 7, 9, 12, 14, 16] as const;
/** 끝에 눕는 자리(허리) */
const BED = { x: -0.46, y: 0.84, z: 0.06 } as const;
/** 시연: 처음 기다림 · 끄는 빠르기(m/s) · 놓기 전에 멈추는 시간 · 이보다 길어지면 그만둔다(초) */
const LESSON = { wait: 0.5, pace: 1.15, hold: 0.28, most: 11 } as const;
/** 판이 바뀔 때 뜨는 말 */
const CALLS = ["", "SPIN!", "DOOR!", "CAT!", "JACKPOT!"] as const;

/** 하는 법: 잡기 · 넣기 */
const GRAB = say({
    ko: "끌어서 옮기고, 놓으면 풍덩",
    en: "Drag to move, let go to dive",
    ja: "引いて動かして、はなすとダイブ",
  }),
  PUT = say({
    ko: "통 위로 가서 놓아요",
    en: "Let go over the chute",
    ja: "出口の上ではなす",
  });

/** 게임 */
export class Game extends Play<SoundKey> {
  private seed = 1;
  private crane = new Crane(Math.random);
  private caption: Caption | null = null;
  /** 시연이 흐른 시간(초). 하지 않으면 -1 */
  private lesson = -1;
  private hasTaught = false;
  private poise = 0;
  private hero: Hero | null = null;
  private machine: Machine | null = null;
  private pile: Pile | null = null;
  private shop: PlushShop | null = null;
  private readonly guide = this.hand();
  private demo: Animation | null = null;
  private aim = 0;
  private spare = 0;
  private finger: { id: number; x: number } | null = null;
  private keys = 0;
  private waiting = 0;
  private hasPut = false;
  private hasLaid = false;
  private hasPopped = false;
  private probe: (() => object) | null = null;
  private perPixel = 0.01;
  /** 노는 동안의 카메라: 바라보는 높이 · 떨어진 거리 */
  private isWide = false;
  private view = { eye: 1.6, far: 8.6 };
  private readonly bed = new THREE.Vector3();
  private readonly hub = new THREE.Vector3();
  private readonly mark = new THREE.Vector3();

  constructor(canvas: HTMLCanvasElement, host: GameHost) {
    super(canvas, host, {
      id: "claw",
      bundle: BUNDLE,
      models: MODELS,
      sounds: SOUNDS,
      tip: GRAB,
      showAt: LAID + 2.9,
      skipAt: LAID + 0.4,
    });
    this.showStar();
    this.openProbe();
  }

  override stop() {
    super.stop();
    this.closeProbe();
    this.pile?.dispose();
    this.shop?.dispose();
  }

  protected build(actor: Actor) {
    this.hero = new Hero(actor, this.toy);
    this.caption = new Caption(this.frame.root);
    this.machine = new Machine(this.toy);
    this.shop = new PlushShop(this.toy);
    this.pile = new Pile(this.shop, this.toy);
    this.scene.add(this.hero.pivot, this.machine.root, this.pile.root);
    this.scene.background = new THREE.Color("#57439e");
    this.sun.position.set(0.5, 8.4, 4.6);
    this.sun.target.position.set(0, 1, 0);
    this.sun.intensity = 1.9;
    this.air.intensity = 2.15;
    this.air.groundColor.set("#ffc7dc");
    this.shade(2.4, 3.4, 14);
  }

  protected fit(aspect: number) {
    const far = 9.4,
      near = far - 0.95,
      isWide = aspect > 1,
      across = 1.47 / near / aspect,
      isPc = isPcScreen(this.canvas),
      // 눕힌 폰은 수레부터 더미까지만 본다: 뽑은 인형은 옆 진열장으로 간다. PC 는 아래 안내가 더미를 덮지 않게 조작판까지 본다
      tall = isPc ? 2.45 : isWide ? 2.05 : 2.5,
      along = tall / near,
      slope = Math.max(across, along),
      half = Math.atan(slope),
      eye = isPc ? 2.1 : isWide ? 2.33 : 1.62;
    this.view = { eye, far };
    this.isWide = isWide;
    this.machine?.widen(isWide);
    if (this.pile) this.pile.isWide = isWide;
    const whole = half * 2;
    this.camera.fov = THREE.MathUtils.radToDeg(whole);
    this.look(0, eye, far);
    const height = Math.max(1, this.canvas.clientHeight);
    this.perPixel = (slope * far * 2) / height;
    // 눕힌 폰에서는 안내를 기계 옆으로 비킨다
    const isAside = isLyingPhone(this.canvas);
    style(this.frame.tip, {
      left: isAside ? "15%" : "50%",
      bottom: isAside ? "40%" : "calc(min(14px, 2dvh) + env(safe-area-inset-bottom))",
      whiteSpace: isAside ? "normal" : "nowrap",
      width: isAside ? "20%" : "auto",
      textAlign: "center",
      wordBreak: "keep-all",
      borderRadius: isAside ? "22px" : "999px",
    });
    // 시연하는 손은 몸을 가리지 않게 눕힌 폰에서는 기계 옆에서 끈다
    style(this.guide, {
      left: isAside ? "15%" : "50%",
      bottom: isAside ? "14%" : "calc(min(110px, 15dvh) + env(safe-area-inset-bottom))",
      transformOrigin: "50% 20%",
    });
  }

  protected reset() {
    this.fit(this.camera.aspect);
    this.camera.updateProjectionMatrix();
    const rolled = Math.random() * 2 ** 31;
    this.seed = Math.floor(rolled);
    this.lay();
    this.finger = null;
    this.keys = 0;
    this.waiting = 0;
    this.hasPut = false;
    this.hasLaid = false;
    this.hasPopped = false;
    this.caption?.reset();
    // 시연은 처음 한 번만 한다
    if (this.hasTaught || REDUCED_MOTION) this.showHand();
    else this.lesson = 0;
  }

  protected override press(e: PointerEvent) {
    if (this.finger) return;
    this.takeOver();
    this.finger = { id: e.pointerId, x: e.clientX };
    this.begin();
  }

  protected override move(e: PointerEvent) {
    const { finger } = this;
    if (!finger || finger.id !== e.pointerId) return;
    const moved = (e.clientX - finger.x) * this.perPixel * GAIN;
    finger.x = e.clientX;
    const pulled = moved * this.crane.flip;
    this.pull(pulled);
  }

  protected override release(e: PointerEvent) {
    if (this.finger?.id !== e.pointerId) return;
    this.finger = null;
    // 화면이 손가락을 빼앗은 것은 놓은 것이 아니다
    if (e.type === "pointercancel" || this.rested >= 0) return;
    this.letGo();
  }

  protected override key(name: string, isDown: boolean, isRepeat: boolean): boolean {
    const side = name === "ArrowLeft" ? -1 : name === "ArrowRight" ? 1 : 0;
    const isDrop = name === " " || name === "ArrowDown",
      isMine = side !== 0 || isDrop;
    if (isMine && isDown && !isRepeat) this.takeOver();
    if (side !== 0) {
      if (isDown) this.keys = side;
      else if (this.keys === side) this.keys = 0;
      if (isDown) this.begin();
      return true;
    }
    if (!isDrop) return false;
    if (isDown && !isRepeat) {
      this.begin();
      this.letGo();
    }
    return true;
  }

  protected override blur() {
    this.keys = 0;
    this.finger = null;
  }

  protected step(dt: number, time: number) {
    const { hero, machine, pile, rested } = this;
    this.caption?.tick();
    if (this.lesson >= 0) {
      // 시작 화면이 덮고 있는 동안에는 기다린다
      if (dt > 0 && isOnTop(this.canvas)) this.teach(dt);
    } else if (this.isStarted && rested < 0) this.run(dt);
    if (!hero || !machine || !pile) return;
    const { crane } = this;
    if (rested < 0) hero.update(crane, dt, time);
    else this.lie(rested, time);
    const isPlaying = rested < 0;
    hero.pivot.updateWorldMatrix(true, true);
    pile.update(crane, hero, machine, { dt, time, rested });
    hero.hubAt(this.hub);
    machine.update(crane, this.hub, dt, time, isPlaying);
    if (isPlaying) return;
    machine.close(this.hub, rested);
    this.lean(rested);
  }

  /* ─── 내부 ─────────────────────────── */

  // 개발 빌드에서만: 자동 손이 판을 읽는다
  private openProbe() {
    if (process.env.NODE_ENV === "production") return;
    this.probe = () => ({
      crane: this.crane,
      aim: this.aim,
      perMeter: 1 / (this.perPixel * GAIN),
      rested: this.rested,
      hero: this.hero,
      pile: this.pile,
      machine: this.machine,
      lesson: this.lesson,
    });
    Object.assign(window, { __claw: this.probe });
  }

  // 새 판이 이미 제 것을 열었으면 그것은 두고 간다
  private closeProbe() {
    if (process.env.NODE_ENV === "production") return;
    if (Reflect.get(window, "__claw") === this.probe) Reflect.deleteProperty(window, "__claw");
  }

  // 위쪽 표시의 별: 시작 화면의 목표와 같은 그림이다
  private showStar() {
    const star = document.createElement("img");
    star.src = "/events/claw/goal.svg";
    star.alt = "";
    style(star, { width: "17px", height: "17px" });
    this.frame.pill.prepend(star);
  }

  // 규칙·인형·기계를 이 판의 첫 모습으로 놓는다(시연이 끝난 뒤에도 같은 판이다)
  private lay() {
    const rng = seeded(this.seed);
    this.crane = new Crane(rng);
    this.hero?.reset();
    this.machine?.reset(this.crane.flip);
    this.pile?.reset();
    this.aim = 0;
    this.spare = 0;
    this.showScore();
    this.frame.tip.textContent = GRAB;
  }

  private look(x: number, eye: number, far: number, lift = 0.95) {
    const up = eye + lift;
    this.camera.position.set(x, up, far);
    this.camera.lookAt(x, eye, 0);
  }

  // 끝: 누운 사람에게 다가가 위에서 내려다본다 — 얼굴이 보인다
  private lean(rested: number) {
    const near = THREE.MathUtils.smoothstep(rested, 0.7, 2.2),
      { eye, far } = this.view,
      x = near * this.crane.flip * BED.x * 0.85,
      isWide = this.camera.aspect > 1,
      closest = isWide ? 4.6 : 5.6,
      away = THREE.MathUtils.lerp(far, closest, near),
      low = THREE.MathUtils.lerp(eye, 1.02, near),
      above = closest * 0.72,
      lift = THREE.MathUtils.lerp(0.95, above, near);
    this.look(x, low, away, lift);
  }

  // 시연: 손이 끌고, 떼면 몸이 빠지고, 붙여 올라와 통 위에서 뗀다. 한 번 보여 주고 첫 모습으로 돌아간다
  private teach(dt: number) {
    const { crane } = this;
    this.lesson += dt;
    if (this.lesson > LESSON.most) return this.endLesson(true);
    const isHeld = crane.held.length > 0,
      isUp = crane.phase === "hang",
      isIdle = this.lesson < LESSON.wait || crane.score > 0,
      goal = isHeld ? CHUTE.x : -0.4,
      left = goal - this.aim,
      step = LESSON.pace * dt,
      capped = Math.min(step, left);
    if (!isUp) this.aim = crane.phase === "rise" ? this.aim : crane.cart;
    else if (!isIdle) this.aim += Math.max(-step, capped);
    const isThere = Math.abs(left) < 0.02 && Math.abs(crane.swing) < 0.5,
      isReady = isUp && !isIdle && isThere && (isHeld ? crane.isLinedUp : true);
    this.poise = isReady ? this.poise + dt : 0;
    if (this.poise > LESSON.hold) {
      this.poise = 0;
      for (const event of crane.release()) this.mime(event);
    }
    this.spare += dt;
    while (this.spare >= TICK) {
      this.spare -= TICK;
      for (const event of crane.advance(TICK, this.aim)) this.mime(event);
    }
    this.guideAt(isUp && !isIdle && crane.falling.length === 0);
    // 넣고 나서 잠깐 두었다가 첫 모습으로
    if (crane.score > 0 && crane.falling.length === 0) {
      const closing = LESSON.most - 0.9;
      this.lesson = Math.max(this.lesson, closing);
    }
  }

  // 시연에서 일어난 일: 소리와 셈 없이 몸과 인형만 움직인다
  private mime(event: Happening) {
    if (event.type === "splash") {
      this.hero?.splash();
      this.pile?.startle(this.crane, event.x, 2.2);
      this.burst(event.x, 14, FLUFF, 2.2);
      this.frame.tip.textContent = PUT;
    }
    if (event.type === "throw") this.hero?.fling();
    if (event.type === "in") {
      this.pile?.win(event.toy);
      const x = this.crane.flip * CHUTE.x;
      this.bits.burst([x, HIGH.mouth, 0.3], 10, CONFETTI, 2.2);
    }
  }

  // 시연의 손: 누르면 작아지며 붙고, 떼면 떠오른다
  private guideAt(isPressed: boolean) {
    const across = (this.crane.flip * this.aim) / this.perPixel / GAIN,
      up = isPressed ? 0 : -22,
      size = isPressed ? 1 : 1.25,
      opacity = isPressed ? "1" : "0.75";
    style(this.guide, {
      display: "block",
      transition: "opacity .15s, scale .15s, translate .15s",
      transform: `translateX(${across}px)`,
      translate: `0 ${up}px`,
      scale: `${size}`,
      opacity,
    });
  }

  // 손이 게임을 잡았다: 시연과 손 그림을 거두고, 미뤄 둔 놓기도 없던 일로 한다
  private takeOver() {
    this.endLesson();
    this.demo?.cancel();
    this.guide.style.display = "none";
    this.waiting = 0;
  }

  private endLesson(isDone = false) {
    if (this.lesson < 0) return;
    this.lesson = -1;
    this.poise = 0;
    this.hasTaught = true;
    style(this.guide, { transform: "", translate: "", scale: "", transition: "", opacity: "" });
    this.lay();
    if (isDone) this.showHand();
  }

  private run(dt: number) {
    const { crane } = this;
    this.spare += dt;
    while (this.spare >= TICK && this.rested < 0) {
      this.spare -= TICK;
      // 떨어지고 파묻힌 동안 수레는 제 갈 데로 간다: 손은 거기서부터 다시 끈다
      if (crane.phase === "fall" || crane.phase === "dip") this.aim = crane.cart;
      if (this.keys !== 0) {
        const stepped = this.keys * crane.flip * KEY_RUN * TICK;
        this.pull(stepped);
      }
      const events = crane.advance(TICK, this.aim);
      for (const event of events) this.react(event);
      if (this.waiting <= 0) continue;
      this.waiting -= TICK;
      if (crane.phase === "hang") this.letGo();
    }
  }

  private pull(far: number) {
    const wanted = this.aim + far;
    this.aim = THREE.MathUtils.clamp(wanted, RAIL.left, RAIL.right);
  }

  private letGo() {
    const { crane } = this;
    this.waiting = 0;
    if (crane.phase === "rise") {
      this.waiting = EARLY;
      return;
    }
    for (const event of crane.release()) this.react(event);
  }

  private react(event: Happening) {
    const { crane, sounds, hero, pile, machine } = this,
      side = crane.flip,
      wobble = 0.92 + Math.random() * 0.16;
    if (event.type === "drop") {
      sounds.play("whoosh", wobble);
      this.frame.showTip(false);
      return;
    }
    if (event.type === "splash") return this.splash(event.x, event.toys.length);
    if (event.type === "miss") {
      sounds.play("plop", 0.8);
      hero?.splash();
      pile?.startle(crane, event.x, 1.4);
      this.burst(event.x, 8, FLUFF, 1.6);
      if (crane.held.length < 3) this.over("MISS");
      return;
    }
    if (event.type === "ouch") {
      sounds.play("oops");
      hero?.sting();
      pile?.startle(crane, event.x, 1.8);
      this.shake(0.8);
      buzz([30, 40, 30]);
      this.burst(event.x, 14, ["#ff6f7f", "#ffffff", "#3fae5a"], 2.6);
      this.over("OUCH!", true);
      return;
    }
    if (event.type === "throw") {
      sounds.play("whoosh", 1.4);
      hero?.fling();
      this.hasPut = true;
      this.frame.showTip(false);
      return;
    }
    if (event.type === "empty") {
      sounds.play("slip", 1.4);
      return;
    }
    if (event.type === "slip") {
      sounds.play("slip", wobble);
      buzz(14);
      this.over("SLIP!");
      return;
    }
    if (event.type === "out") {
      sounds.play("slip", 0.8);
      const word = event.isShut ? "SHUT!" : "MISS",
        at = THREE.MathUtils.clamp(event.x, -1.1, 1.1);
      const across = side * at,
        above = HIGH.mouth + 0.5;
      this.note(word, across, above, 0.3);
      return;
    }
    if (event.type === "in") return this.collect(event.toy, event.combo);
    if (event.type === "wall") {
      sounds.play("plop", 1.5);
      this.shake(0.35);
      return;
    }
    if (event.type === "stage") {
      machine?.light(event.stage);
      sounds.play("snap", 0.7);
      const isLast = event.stage === FINALE,
        many = isLast ? 30 : 13;
      // 눕힌 폰에서는 기계 옆에 띄운다
      // 세운 폰에서는 조작판 가운데에 띄운다: 수레도 고양이도 얼굴도 오지 않는 자리다
      if (this.isWide) this.mark.set(-2.9, 2.9, 0);
      else this.mark.set(0, 0.3, 1);
      const { x, y } = onScreen(this.mark, this.camera, this.canvas);
      this.caption?.stage(CALLS[event.stage], x, y);
      // 양옆에서 터진다: 매달린 얼굴을 덮지 않는다
      for (const x of [-1.25, 1.25]) this.bits.burst([x, 2.2, 0.5], many, CONFETTI, 2.4);
      if (isLast) {
        sounds.play("squeak", 0.7);
        this.shake(0.6);
      }
      return;
    }
    if (event.type === "cat") {
      sounds.play("meow", wobble);
      return;
    }
    if (event.type === "steal") {
      pile?.steal(event.toy);
      const x = side * crane.xOf(event.toy);
      sounds.play("meow", 1.25);
      this.bits.burst([x, 0.7, -0.4], 8, FLUFF, 1.6);
      // 앞에 매달린 얼굴을 비켜서 띄운다
      const body = side * crane.x,
        away = x - body,
        isBehind = Math.abs(away) < 0.9,
        clear = body > 0 ? body - 1 : body + 1,
        at = isBehind ? clear : x;
      this.note("MEOW!", at, 1.9, -0.4);
      return;
    }
    this.finale();
  }

  private splash(x: number, count: number) {
    const { crane, sounds } = this,
      isGold = crane.held.some((toy) => toy.kind === "gold");
    const deep = 1.1 - count * 0.1;
    sounds.play("plop", deep);
    this.hero?.splash();
    this.pile?.startle(crane, x, 2.2);
    const bits = 10 + count * 6,
      colors = isGold ? SPARKS : FLUFF,
      power = 2 + count * 0.4;
    this.burst(x, bits, colors, power);
    const tap = 8 + count * 8;
    buzz(tap);
    // 척, 척, 척 붙는다
    for (let i = 0; i < count; i += 1) {
      const pitch = 1 + i * 0.22;
      this.frame.after(70 + i * 80, () => sounds.play("snap", pitch));
    }
    const words = ["", "GOOD", "GREAT!", "PERFECT!"];
    this.over(words[count], count === 3);
    if (count === 3) this.shake(0.3);
    if (this.hasPut) return;
    this.frame.tip.textContent = PUT;
    this.frame.showTip(true);
  }

  private collect(toy: Toy, combo: number) {
    const { crane, sounds } = this,
      note = Math.min(combo, TUNE.length) - 1,
      pitch = 2 ** (TUNE[note] / 12) * 0.85,
      x = crane.flip * CHUTE.x,
      worth = WORTH[toy.kind],
      isRich = worth > 1;
    sounds.play("in", pitch);
    if (isRich) sounds.play("squeak", pitch);
    this.pile?.win(toy);
    const above = HIGH.mouth + 0.1,
      many = 8 + worth * 3;
    this.bits.burst([x, above, 0.3], many, CONFETTI, 2.2);
    this.mark.set(x, 1.35, 0.3);
    const at = onScreen(this.mark, this.camera, this.canvas);
    this.caption?.score(worth, combo, at.x, at.y);
    buzz(12);
    this.showScore();
  }

  private finale() {
    this.showScore();
    this.sounds.play("win");
    buzz([20, 40, 30]);
    this.machine?.light(NIGHT);
    this.frame.showTip(false);
    for (const x of [-1.25, 1.25]) this.bits.burst([x, 2.2, 0.5], 25, CONFETTI, 3);
    this.guide.style.display = "none";
    const bed = this.bedAt();
    this.pile?.celebrate(this.crane, bed);
    const { misses, bestCombo } = this.crane,
      tally = tallyLine({ misses, combo: bestCombo });
    this.clear(tally);
  }

  // 줄이 더미 위에 내려 주고, 벌렁 눕는다
  private lie(rested: number, time: number) {
    const { flip } = this.crane,
      middle = flip * BED.x,
      bed = this.bedAt();
    this.hero?.rest(rested, bed, flip, this.scene, time);
    if (rested >= POPPED && !this.hasPopped) {
      // 튜브가 펑: 그 바람에 뒤로 넘어간다
      this.hasPopped = true;
      this.sounds.play("snap", 0.6);
      this.bits.burst([middle, 1.3, 0.3], 26, SHREDS, 2.6);
    }
    if (rested < LAID || this.hasLaid) return;
    this.hasLaid = true;
    this.sounds.play("plop", 0.6);
    this.shake(0.5);
    this.pile?.startle(this.crane, BED.x, 1.6);
    this.bits.burst([middle, 0.9, 0.4], 26, FLUFF, 2.6);
  }

  private bedAt(): THREE.Vector3 {
    const x = this.crane.flip * BED.x;
    return this.bed.set(x, BED.y, BED.z);
  }

  private burst(x: number, count: number, colors: readonly string[], power: number) {
    const at = this.crane.flip * x;
    this.bits.burst([at, 0.75, 0.35], count, colors, power);
  }

  // 판정은 몸 옆의 넓은 쪽에 띄운다: 올라오는 얼굴을 덮지 않는다
  private over(text: string, isLoud = false) {
    const { crane } = this,
      x = crane.flip * crane.x,
      far = isLoud ? 1.05 : 0.9,
      aside = x > 0 ? x - far : x + far,
      high = crane.y + 0.35;
    this.note(text, aside, high, 0, isLoud);
  }

  private note(text: string, x: number, y: number, z: number, isLoud = false) {
    this.mark.set(x, y, z);
    const at = onScreen(this.mark, this.camera, this.canvas);
    this.caption?.note(text, at.x, at.y, isLoud);
  }

  private showScore() {
    this.setTally(`${this.crane.score}/${TARGET}`);
  }

  // 손 그림이 좌우로 끌다가 놓는 시범
  private showHand() {
    this.guide.style.display = "block";
    this.demo?.cancel();
    if (REDUCED_MOTION) return;
    this.demo = this.guide.animate(
      [
        { transform: "translate(0,0) scale(1.15)", opacity: 0 },
        { transform: "translate(0,0) scale(1)", opacity: 1, offset: 0.1 },
        { transform: "translate(-64px,0) scale(1)", opacity: 1, offset: 0.34 },
        { transform: "translate(58px,0) scale(1)", opacity: 1, offset: 0.62 },
        { transform: "translate(58px,-26px) scale(1.25)", opacity: 1, offset: 0.76 },
        { transform: "translate(58px,-34px) scale(1.25)", opacity: 0, offset: 0.9 },
        { transform: "translate(58px,-34px) scale(1.25)", opacity: 0 },
      ],
      { duration: 2200, iterations: Infinity, easing: "ease-in-out" },
    );
  }
}
