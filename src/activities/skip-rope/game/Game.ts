import * as THREE from "three";

import type { GameHost } from "@/activities/game";
import type { Actor } from "@/lib/game-kit/actor";
import { style } from "@/lib/game-kit/dom";
import { FLOPPED } from "@/lib/game-kit/flop";
import { buzz } from "@/lib/game-kit/haptic";
import { Play } from "@/lib/game-kit/play";
import { onScreen } from "@/lib/game-kit/pops";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";
import { say, tallyLine } from "@/lib/game-words";

import { SKIPS } from "../goal";
import type { SoundKey } from "./assets";
import { BUNDLE, MODELS, SOUNDS } from "./assets";
import type { Keep, Spot } from "./bubble";
import { Bubble } from "./bubble";
import type { Friend } from "./crew";
import { crownOf, facesIn, pixelsOf } from "./faces";
import { OPENING } from "./bundles";
import { CHEER, Hero } from "./hero";
import { Marks } from "./marks";
import { MAT, Roof } from "./roof";
import { lookOn } from "./shot";
import type { Place } from "./verdict";
import { Verdict } from "./verdict";
import type { YardEvent } from "./yard";
import { Yard } from "./yard";
import type { Pass } from "./rope";
import type { Guest, Happening, Need, Slip } from "./rules";
import { Round } from "./rules";

// 점심시간 줄넘기: 줄(rules)을 돌리고, 일어난 일을 몸짓·옥상·소리로 옮긴다

/** 이만큼(px) 아래로 밀면 엎드린다 · 누른 지 이만큼(초) 지나면 밀려도 엎드리지 않는다(꾹 누르다 흐른 손) */
const SWIPE = 22,
  SWIPE_BY = 0.3;
/** 깬 뒤 이만큼(초)부터 누르면 넘어간다 · 누르지 않아도 끝 화면이 뜨는 때 — 상자까지 7초를 넘지 않는다 */
const SKIP_AT = 1.5,
  SHOW_AT = 4.5;
/** 판정 글이 뜨는 높이(m) — 뛰어오른 머리와 말풍선보다 위다 */
const OVERHEAD = 2.4,
  /** 가장 긴 판정 글의 반 너비(px) */
  VERDICT_HALF = 84;
const BITS = ["#caf15e", "#ffd23f", "#ff8fb0", "#7fd6ff"],
  DUST = ["#ffffff", "#ffe9cf"];
/** 이어 넘을 때마다 오르는 가락(반음) */
const TUNE = [0, 2, 4, 7, 9, 12, 14, 16] as const;
type Gesture = "tap" | "hold" | "down";

const TIPS = {
  tap: { ko: "줄이 발에 오면 톡! 뛰어요", en: "Tap to jump the rope", ja: "縄が足にきたらタップ" },
  hold: {
    ko: "두 줄은 꾹 눌러 오래 떠요",
    en: "Two ropes: press and hold",
    ja: "縄が2本なら長押し",
  },
  down: {
    ko: "높은 줄은 아래로 밀어 엎드려요",
    en: "High rope: swipe down to duck",
    ja: "高い縄は下にスワイプでふせる",
  },
} as const;
/** 새 판을 알리는 말이 걷힌 뒤에 인사한다(초) · 판정이 이어져도 이만큼 더 지나면 그냥 말한다 */
const HELLO_AFTER = 0.5,
  HELLO_BY = 0.7;
/** 말풍선은 이보다(px) 위로 가지 않는다 — 위 표시줄의 자리 */
const BUBBLE_TOP = 62;
const HELLO = {
  cat: { ko: "나도 할래!", en: "Me too!", ja: "わたしも！" },
  boss: { ko: "나도 좀 껴 줘!", en: "Room for one more?", ja: "私も入れて！" },
} as const;

/** 게임 */
export class Game extends Play<SoundKey> {
  private round = new Round(Math.random);
  private hero: Hero | null = null;
  private roof: Roof | null = null;
  private readonly marks = new Marks();
  private readonly yard: Yard;
  private readonly bubble: Bubble;
  /** 곧 할 말과 그때까지(초) */
  private hello: { words: string; wait: number } | null = null;
  private readonly verdict: Verdict;
  private readonly guide = this.hand();
  private demo: Animation | null = null;
  private touch: { id: number; y: number; at: number } | null = null;
  private fell = false;
  private look = 0;
  private aspect = 1;
  private readonly above = new THREE.Vector3();

  constructor(canvas: HTMLCanvasElement, host: GameHost) {
    const tip = say(TIPS.tap);
    super(canvas, host, {
      id: "skip-rope",
      bundle: BUNDLE,
      models: MODELS,
      sounds: SOUNDS,
      tip,
      showAt: SHOW_AT,
      skipAt: SKIP_AT,
    });
    this.bubble = new Bubble(this.frame.root);
    this.verdict = new Verdict(this.frame.root);
    this.yard = new Yard(this.toy);
    openProbe(() => ({ round: this.round, rested: this.rested, yard: this.yard }));
  }

  protected build(actor: Actor) {
    const { scene, toy } = this;
    this.hero = new Hero(actor);
    this.roof = new Roof(toy);
    this.scene.background = this.roof.sky;
    for (const each of [this.roof.root, this.marks.root, ...this.yard.roots]) scene.add(each);
    this.sun.position.set(2.2, 9, 3.2);
    this.sun.target.position.set(0, 0, -0.6);
    this.sun.intensity = 2.1;
    this.air.intensity = 1.6;
    this.air.groundColor.set("#ffd9b0");
    this.shade(5, 5, 20);
  }

  protected fit(aspect: number) {
    this.aspect = aspect;
    const isWide = aspect > 1;
    // 눕힌 폰에서는 안내를 옆으로 비킨다
    style(this.frame.tip, {
      left: isWide ? "20%" : "50%",
      bottom: isWide ? "8%" : "calc(min(44px, 5dvh) + env(safe-area-inset-bottom))",
    });
    // 손 그림은 발밑의 표시를 가리지 않게 안내의 왼쪽 위에 둔다
    const handAt = isWide ? "95%" : "20%",
      above = isWide ? "8%" : "calc(min(118px, 14.5dvh) + env(safe-area-inset-bottom))";
    style(this.guide, { left: handAt, bottom: above });
  }

  protected reset() {
    this.round = new Round(Math.random);
    this.hero?.reset();
    this.roof?.reset();
    this.yard.reset();
    this.marks.show();
    this.bubble.clear();
    this.hello = null;
    this.verdict.clear();
    this.touch = null;
    this.fell = false;
    this.look = 0;
    this.showCount();
    this.teach("tap");
  }

  protected override press(e: PointerEvent) {
    // 두 번째 손가락은 셈하지 않는다
    if (this.touch) return;
    this.touch = { id: e.pointerId, y: e.clientY, at: performance.now() };
    this.jump();
  }

  protected override move(e: PointerEvent) {
    const { touch } = this;
    if (!touch || touch.id !== e.pointerId) return;
    const held = (performance.now() - touch.at) / 1000;
    if (e.clientY - touch.y < SWIPE || held > SWIPE_BY) return;
    // 한 번 민 손은 뗄 때까지 다시 엎드리지 않는다
    touch.at = -Infinity;
    this.duck();
  }

  protected override release(e: PointerEvent) {
    if (this.touch?.id !== e.pointerId) return;
    this.touch = null;
    this.round.release();
  }

  protected override blur() {
    this.touch = null;
    this.round.release();
  }

  protected override key(name: string, isDown: boolean, isRepeat: boolean): boolean {
    if (name === "ArrowDown") {
      if (isDown && !isRepeat) this.duck();
      return true;
    }
    if (name !== " " && name !== "ArrowUp") return false;
    if (isDown && !isRepeat) this.jump();
    if (!isDown) this.round.release();
    return true;
  }

  protected step(dt: number, time: number) {
    const { round, rested } = this;
    if (rested < 0) for (const event of this.advance(dt)) this.react(event);
    const isWide = this.aspect > 1,
      isTalking = this.hello !== null || this.bubble.isFresh,
      happened = this.yard.update({ dt, time, round, rested, isTalking, isWide });
    for (const event of happened) this.answer(event);
    this.stand(dt, time);
    this.aim(dt);
    this.speak(dt);
    this.roof?.update(dt, time, this.yard.turns[0], rested);
    if (rested > CHEER + FLOPPED && !this.fell) {
      this.fell = true;
      this.sounds.play("plop", 0.6);
      this.shake(0.5);
      this.bits.burst([MAT.x, 0.4, MAT.z], 24, DUST, 2.4);
    }
  }

  /* ─── 내부 ─────────────────────────── */

  // 긴 한 장을 나눠 셈한다 — 느린 폰에서 줄이 발을 건너뛰지 않게
  private advance(dt: number): Happening[] {
    const pieces = dt / 0.012,
      count = Math.ceil(pieces),
      each = dt / Math.max(1, count),
      out: Happening[] = [];
    for (let i = 0; i < count; i += 1) {
      const events = this.round.advance(each);
      out.push(...events);
    }
    return out;
  }

  private jump() {
    this.begin();
    for (const event of this.round.press()) this.react(event);
  }

  private duck() {
    if (!this.isStarted) return;
    for (const event of this.round.duck()) this.react(event);
  }

  private answer(event: YardEvent) {
    if (event.type === "held") {
      this.sounds.play("whoosh", 0.6);
      return;
    }
    // 동료가 내려앉으며 옆으로 툭 민다
    this.hero?.bump();
    this.shake(0.4);
    this.bits.burst([event.x, 0.05, 0.1], 12, DUST, 1.8);
  }

  private react(event: Happening) {
    const { sounds, hero, round } = this;
    if (event.type === "jump") {
      hero?.leap();
      const pitch = 0.95 + Math.random() * 0.12;
      sounds.play("jump", pitch);
      this.bits.burst([this.yard.x, 0.05, 0.05], 5, DUST, 1.1);
    } else if (event.type === "land") {
      hero?.land(event.isHard);
      const pitch = 1.1 + Math.random() * 0.15;
      sounds.play("land", pitch);
    } else if (event.type === "duck") {
      hero?.land(true);
      sounds.play("whoosh", 1.35);
      this.bits.burst([this.yard.x, 0.05, 0.1], 8, DUST, 1.5);
    } else if (event.type === "over") this.praise(event.pass, event.isPerfect, event.combo);
    else if (event.type === "caught") this.trip(event.pass, event.lost, event.slip);
    else if (event.type === "wait") {
      // 첫 줄들의 안내는 세 번 넘을 때까지 그대로 떠 있다
      if (round.count < OPENING) return;
      const gesture = event.pass.kind === "high" ? "down" : "hold";
      this.teach(gesture);
    } else if (event.type === "learned") {
      if (round.count >= OPENING) this.endLesson();
    } else if (event.type === "last") {
      sounds.play("whoosh", 0.6);
      this.shout("FINALE!");
      buzz([20, 40, 20]);
    } else if (event.type === "stage") {
      this.roof?.mood(event.stage);
      sounds.play("whoosh", 0.8);
      this.shout("SPEED UP!");
      buzz([20, 40, 20]);
      if (event.guest) this.welcome(event.guest);
    } else if (event.type === "clear") {
      this.showCount();
      this.marks.hide();
      this.endLesson();
      hero?.twirl();
      sounds.play("win");
      buzz([20, 40, 30]);
      this.bits.burst([this.yard.x, 1.1, 0.4], 50, BITS, 4);
      const tally = tallyLine({ misses: round.misses, combo: round.bestCombo });
      this.clear(tally);
    }
  }

  // 판이 바뀌는 말. 눕힌 폰에서는 머리 위가 좁다: 판정과 겹치지 않게 옆에 띄운다
  private shout(word: string) {
    const isWide = this.aspect > 1,
      at = isWide ? { x: 2, y: 2.2 } : { x: 0, y: 3.6 };
    this.call(word, at.x, at.y, 0, true);
  }

  private praise(pass: Pass, isPerfect: boolean, combo: number) {
    const { sounds } = this;
    this.showCount();
    if (this.round.count === OPENING) this.endLesson();
    if (pass.kind === "low") {
      const pitch = 0.94 + Math.random() * 0.12;
      sounds.play("slap", pitch);
      this.bits.burst([this.yard.x, 0.04, -0.1], 6, DUST, 1.5);
    } else sounds.play("whoosh", 1.2);
    const step = (combo - 1) % (TUNE.length * 2),
      last = TUNE.length * 2 - 1,
      // 가락이 끝까지 오르면 거꾸로 내려온다
      up = step < TUNE.length ? step : last - step,
      pitch = 2 ** (TUNE[up] / 12);
    // 두 줄의 둘째 줄은 첫 줄의 판정에 이어 센다
    if (pass.double === "second") {
      sounds.play("note", pitch);
      this.judge("DOUBLE!");
      return;
    }
    if (isPerfect) {
      const lower = pitch * 0.8;
      sounds.play("perfect", lower);
      buzz(12);
      this.bits.burst([this.yard.x, 0.3, 0.3], 10, BITS, 2.2);
      const word = combo >= 5 ? `PERFECT ×${combo}` : "PERFECT";
      this.judge(word);
    } else {
      sounds.play("note", pitch);
      buzz(6);
      const word = combo >= 5 ? `GOOD ×${combo}` : "GOOD";
      this.judge(word);
    }
    if (combo % 10 === 0) this.hero?.twirl();
  }

  private trip(pass: Pass, lost: number, slip: Slip) {
    this.showCount();
    this.endLesson();
    const isHigh = pass.kind === "high",
      key = isHigh ? "bonk" : "fall";
    this.sounds.play(key);
    this.hero?.land(true);
    this.roof?.gasp();
    this.shake(0.8);
    buzz([40, 30, 40]);
    const high = isHigh ? 1.1 : 0.2,
      colors = isHigh ? BITS : DUST;
    this.bits.burst([this.yard.x, high, 0.4], 14, colors, 2.2);
    if (slip !== "early" && slip !== "late") {
      this.showNeed(slip);
      return;
    }
    const why = slip === "early" ? "EARLY" : "LATE",
      word = lost > 0 ? `${why} −${lost}` : why;
    this.judge(word, true);
  }

  // 판정은 늘 머리 위 한 자리에 하나만 뜬다
  private judge(word: string, isLoud = false) {
    const at = this.overhead();
    this.verdict.say(word, at, isLoud);
  }

  private showNeed(need: Need) {
    const at = this.overhead();
    this.verdict.sign(need, at);
  }

  private overhead(): Place {
    // 말풍선이 떠 있으면 세로 화면은 그 위로, 낮은 가로 화면은 옆으로 비킨다
    const { isOpen } = this.bubble,
      isTall = this.aspect < 1;
    this.above.set(this.yard.x, OVERHEAD, 0);
    const at = onScreen(this.above, this.camera, this.canvas);
    if (!isOpen) return { ...at, floor: Infinity };
    if (isTall) return { ...at, floor: this.bubble.top - 8 };
    const x = this.bubble.besides(at.x, VERDICT_HALF);
    return { x, y: at.y, floor: Infinity };
  }

  private welcome(guest: Guest) {
    this.yard.welcome(guest);
    if (guest.who === "cat") this.sounds.play("meow");
    const words = say(HELLO[guest.who]);
    this.hello = { words, wait: HELLO_AFTER };
  }

  private showCount() {
    this.setTally(`${this.round.count}/${SKIPS}`);
  }

  // 나와 발밑의 표시
  private stand(dt: number, time: number) {
    const { round, rested, yard } = this,
      { body } = round;
    const cue = rested < 0 ? round.cue() : null,
      left = cue ? THREE.MathUtils.clamp(cue.left, 0, 1) : 1,
      { x } = yard;
    this.marks.update(dt, time, x, cue, this.aspect > 1);
    this.hero?.update({
      dt,
      time,
      x,
      y: body.y,
      vy: body.vy,
      isFloating: body.aired > 0.16 && body.y > 0.2 && (body.isLatched || this.touch !== null),
      isDucked: body.ducked >= 0,
      isBeside: yard.taker !== undefined,
      ready: 1 - left,
      down: round.down,
      caughtBy: round.caughtBy,
      rested,
    });
  }

  // 놀 때는 비스듬한 앞에서 줄 전체를 보고, 끝나면 돗자리 위로 올라간다
  private aim(dt: number) {
    const { rested, aspect, camera } = this,
      isResting = rested > CHEER * 0.6,
      wanted = isResting ? 1 : 0;
    this.look += (wanted - this.look) * ease(dt, 2.6);
    lookOn(camera, { aspect, look: this.look, room: this.yard.room });
  }

  // 새 동료의 인사: 기다리는 자리에 서서, 떠 있는 판정이 걷힌 다음에 한다
  private speak(dt: number) {
    const { yard, hello, bubble } = this,
      { friend } = yard;
    if (!friend) return;
    if (hello) {
      hello.wait -= dt;
      const isClear = !this.verdict.isShowing || hello.wait < -HELLO_BY;
      if (hello.wait < 0 && isClear && yard.canGreet) {
        const isWide = this.aspect > 1;
        bubble.say(hello.words, isWide);
        this.hello = null;
      }
    }
    if (!bubble.isOpen) return;
    // 말을 마치면 뛰어든다: 뛰는 얼굴 위에 말풍선이 떠다니지 않게 거둔다
    if (!friend.isWaiting) {
      bubble.clear();
      return;
    }
    const { at, keep } = this.facesOf(friend);
    bubble.update(dt, at, keep, BUBBLE_TOP);
  }

  // 말하는 이의 머리 꼭대기와, 말풍선이 덮으면 안 되는 얼굴·손의 화면 자리
  private facesOf(friend: Friend): { at: Spot; keep: Keep[] } {
    const { camera, canvas, yard } = this,
      seen = facesIn(yard),
      mouth = crownOf(friend);
    camera.updateMatrixWorld();
    const at = onScreen(mouth, camera, canvas),
      keep = seen.map(({ spot, r }) => {
        const middle = onScreen(spot, camera, canvas),
          size = pixelsOf(r, spot, camera, canvas.clientHeight);
        return { x: middle.x, y: middle.y, r: size };
      });
    return { at, keep };
  }

  private teach(gesture: Gesture) {
    this.frame.tip.textContent = say(TIPS[gesture]);
    this.frame.showTip(true);
    this.guide.style.display = "block";
    this.demo?.cancel();
    if (REDUCED_MOTION) return;
    const up = "translateY(0) scale(1)",
      pressed = "translateY(0) scale(.8)",
      swiped = "translateY(0) scale(.9)",
      // 아래로 미는 손은 위에서 내려온다 — 눕힌 폰에서 화면 밖으로 나가지 않게
      raised = "translateY(-64px) scale(1)",
      gripped = "translateY(-64px) scale(.8)";
    const moves: Record<Gesture, Keyframe[]> = {
      tap: [
        { transform: up },
        { transform: pressed, offset: 0.25 },
        { transform: up, offset: 0.45 },
        { transform: up },
      ],
      hold: [
        { transform: up },
        { transform: pressed, offset: 0.15 },
        { transform: pressed, offset: 0.75 },
        { transform: up },
      ],
      down: [
        { transform: raised },
        { transform: gripped, offset: 0.2 },
        { transform: swiped, offset: 0.6 },
        { transform: swiped, opacity: 1, offset: 0.8 },
        { transform: swiped, opacity: 0, offset: 0.92 },
        { transform: raised, opacity: 0 },
      ],
    };
    const duration = gesture === "tap" ? 900 : 1500;
    this.demo = this.guide.animate(moves[gesture], {
      duration,
      iterations: Infinity,
      easing: "ease-in-out",
    });
  }

  private endLesson() {
    this.frame.showTip(false);
    this.demo?.cancel();
    this.guide.style.display = "none";
  }
}

/* ─── 내부 ─────────────────────────── */

function ease(dt: number, speed: number): number {
  const fade = -speed * dt;
  return 1 - Math.exp(fade);
}

/** 시험 도구가 들여다보는 창구. 운영에는 없다 */
function openProbe(look: () => object) {
  if (process.env.NODE_ENV === "production") return;
  Object.assign(window, { __skipRope: look });
}
