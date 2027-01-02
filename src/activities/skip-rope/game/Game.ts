import * as THREE from "three";

import type { GameHost } from "@/activities/game";
import { ease } from "@/lib/avatar/motion";
import type { Actor } from "@/lib/game-kit/actor";
import { add, isLyingPhone, isPcScreen, style } from "@/lib/game-kit/dom";
import { FLOPPED } from "@/lib/game-kit/flop";
import { buzz } from "@/lib/game-kit/haptic";
import { Play } from "@/lib/game-kit/play";
import { onScreen } from "@/lib/game-kit/pops";
import { LIME, REDUCED_MOTION } from "@/lib/game-kit/theme";
import { say, tallyLine } from "@/lib/game-words";

import { SKIPS } from "../goal";
import type { SoundKey } from "./assets";
import { BUNDLE, MODELS, SOUNDS } from "./assets";
import type { Keep, Spot } from "./bubble";
import { Bubble } from "./bubble";
import type { Call } from "./chart";
import { bearCrown, crownOf, facesIn, pixelsOf } from "./faces";
import { CHEER, Hero } from "./hero";
import { Marks } from "./marks";
import { MAT, Roof } from "./roof";
import { lookOn } from "./shot";
import type { Place } from "./verdict";
import { Verdict } from "./verdict";
import type { YardEvent } from "./yard";
import { Yard } from "./yard";
import type { Guest, Happening, Slip } from "./rules";
import { Round } from "./rules";

// 점심시간 줄넘기: 박자(rules)를 돌리고, 일어난 일을 몸짓·옥상·소리로 옮긴다

/** 깬 뒤 이만큼(초)부터 누르면 넘어간다 · 누르지 않아도 끝 화면이 뜨는 때 — 상자까지 7초를 넘지 않는다 */
const SKIP_AT = 1.5,
  SHOW_AT = 4.5;
/** 판정 글이 뜨는 높이(m) — 뛰어오른 머리와 말풍선보다 위다 */
const OVERHEAD = 2.4,
  /** 가장 긴 판정 글의 반 너비(px) */
  VERDICT_HALF = 84,
  PC_VERDICT_HALF = 118;
const BITS = ["#caf15e", "#ffd23f", "#ff8fb0", "#7fd6ff"],
  DUST = ["#ffffff", "#ffe9cf"];
/** 이어 넘을 때마다 오르는 가락(반음) */
const TUNE = [0, 2, 4, 7, 9, 12, 14, 16] as const;
/** 줄이 바닥을 칠 때 깔리는 낮은 음(반음): 네 박마다 바뀐다 */
const ROOTS = [0, -3, -7, -5] as const;
/** 손 그림의 크기(px)와 눌려 있는 때: 딱 맞는 때의 앞뒤(초) */
const HAND = 64,
  PRESSED = 0.09;
/** 줄이 다가오면 무릎을 굽히기 시작하는 때(초) */
const READY = 0.3;
// 딱 맞지 않은 뜀마다 기록에 붙는 시간(ms) — 안 걸린 판끼리도 정확한 쪽이 앞선다
const GOOD_FINE_MS = 150;
/** 곰이 빈 손을 들어 알리는 시간(초) */
const WAVE = 1.5;

const TIP = {
  ko: "줄이 바닥을 칠 때 톡!",
  en: "Tap when the rope hits the ground",
  ja: "縄が地面を打つときタップ！",
} as const;
const CALLS: Record<Call, string> = {
  speed: "SPEED UP!",
  slow: "SLOW DOWN",
  finale: "FINALE!",
};
const WHY: Record<Slip, string> = { early: "EARLY", late: "LATE", miss: "MISS" };
/** 곰이 세는 말 */
const COUNTS = [
  { ko: "하나!", en: "One!", ja: "いち！" },
  { ko: "둘!", en: "Two!", ja: "に！" },
] as const;
/** 새 구간을 알리는 말이 걷힌 뒤에 인사한다(초) · 판정이 이어져도 이만큼 더 지나면 그냥 말한다 */
const HELLO_AFTER = 0.5,
  HELLO_BY = 0.7;
/** 말풍선은 이보다(px) 위로 가지 않는다 — 위 표시줄의 자리 */
const BUBBLE_TOP = 62,
  PC_BUBBLE_TOP = 84;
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
  /** 끼어든 동료의 인사와 곰이 세는 말 */
  private readonly bubble: Bubble;
  private readonly counting: Bubble;
  /** 곧 할 말과 그때까지(초) */
  private hello: { words: string; wait: number } | null = null;
  private readonly verdict: Verdict;
  private readonly guide = this.hand(HAND);
  /** 손끝에서 퍼지는 고리 — 손 그림이 누르는 때가 보인다 */
  private readonly ripple: HTMLElement;
  private isCoaching = false;
  /** 줄이 바닥을 친 수 — 낮은 음의 차례 */
  private beats = 0;
  private fell = false;
  private look = 0;
  private aspect = 1;
  private readonly above = new THREE.Vector3();

  constructor(canvas: HTMLCanvasElement, host: GameHost) {
    const tip = say(TIP);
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
    this.counting = new Bubble(this.frame.root);
    this.verdict = new Verdict(this.frame.root);
    this.yard = new Yard(this.toy);
    style(this.guide, { transition: "transform .06s", transformOrigin: "50% 80%" });
    this.ripple = add(this.guide, "div", {
      position: "absolute",
      left: "47%",
      top: "14%",
      width: "44px",
      height: "44px",
      margin: "-22px 0 0 -22px",
      borderRadius: "50%",
      border: `4px solid ${LIME}`,
      boxSizing: "border-box",
      transition: "transform .12s ease-out, opacity .12s",
    });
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
    const isAside = isLyingPhone(this.canvas);
    // 눕힌 폰에서는 안내를 옆으로 비킨다
    style(this.frame.tip, {
      left: isAside ? "20%" : "50%",
      bottom: isAside ? "8%" : "calc(min(44px, 5dvh) + env(safe-area-inset-bottom))",
    });
    // 손 그림은 발밑을 가리지 않게 안내의 왼쪽 위에 둔다
    const handAt = isAside ? "92%" : aspect > 1 ? "40%" : "24%",
      above = isAside ? "8%" : "calc(min(112px, 14dvh) + env(safe-area-inset-bottom))";
    style(this.guide, { left: handAt, bottom: above });
  }

  protected reset() {
    this.round = new Round(Math.random);
    this.hero?.reset();
    this.roof?.reset();
    this.yard.reset();
    this.marks.show();
    this.bubble.clear();
    this.counting.clear();
    this.hello = null;
    this.verdict.clear();
    this.beats = 0;
    this.fell = false;
    this.look = 0;
    this.isCoaching = false;
    this.showCount();
  }

  protected override press() {
    this.tap();
  }

  protected override key(name: string, isDown: boolean, isRepeat: boolean): boolean {
    if (name !== " " && name !== "ArrowUp") return false;
    if (isDown && !isRepeat) this.tap();
    return true;
  }

  protected step(dt: number, time: number) {
    const { round, rested } = this;
    if (rested < 0) for (const event of this.advance(dt)) this.react(event);
    const isWide = this.aspect > 1,
      isTalking = this.hello !== null || this.bubble.isFresh,
      before = this.yard.turn,
      happened = this.yard.update({ dt, time, round, rested, isTalking, isWide });
    for (const event of happened) this.answer(event);
    this.swish(before);
    this.stand(dt, time);
    this.coach();
    this.aim(dt);
    this.speak(dt);
    this.roof?.update(dt, time, this.yard.turn, rested);
    if (rested > CHEER + FLOPPED && !this.fell) {
      this.fell = true;
      this.sounds.play("plop", 0.6);
      this.shake(0.5);
      this.bits.burst([MAT.x, 0.4, MAT.z], 24, DUST, 2.4);
    }
  }

  /* ─── 내부 ─────────────────────────── */

  // 긴 한 장을 나눠 셈한다 — 느린 폰에서도 박자가 밀리지 않게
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

  // 첫 손짓은 시작이다: 시계가 켜지고 곰이 센다. 그다음부터 톡은 뛰기다
  private tap() {
    const { round } = this;
    if (round.isDemo) this.begin();
    const events = round.isDemo ? round.start() : round.tap();
    for (const event of events) this.react(event);
  }

  private answer(event: YardEvent) {
    // 동료가 내려앉으며 옆으로 툭 민다
    this.hero?.bump();
    this.shake(0.4);
    this.bits.burst([event.x, 0.05, 0.1], 12, DUST, 1.8);
  }

  private react(event: Happening) {
    const { sounds, hero } = this;
    if (event.type === "jump") {
      hero?.leap();
      const pitch = 0.95 + Math.random() * 0.12;
      sounds.play("jump", pitch);
      this.bits.burst([this.yard.x, 0.05, 0.05], 5, DUST, 1.1);
    } else if (event.type === "land") {
      hero?.land();
      const pitch = 1.1 + Math.random() * 0.15;
      sounds.play("land", pitch);
    } else if (event.type === "beat") this.strike();
    else if (event.type === "count") this.countOut(event.n);
    else if (event.type === "over") this.praise(event.isPerfect, event.combo);
    else if (event.type === "caught") this.trip();
    else if (event.type === "why") this.judge(WHY[event.slip], true);
    else if (event.type === "stage") {
      this.roof?.mood(event.mood);
      if (event.call) this.announce(event.call);
      if (event.guest) this.welcome(event.guest);
    } else if (event.type === "clear") {
      this.showCount();
      this.marks.hide();
      hero?.twirl();
      sounds.play("win");
      buzz([20, 40, 30]);
      this.bits.burst([this.yard.x, 1.1, 0.4], 50, BITS, 4);
      const { misses, bestCombo } = this.round,
        tally = tallyLine({ misses, combo: bestCombo });
      this.clear(tally);
    }
  }

  // 줄이 바닥을 친다: 이 소리가 박자다
  private strike() {
    const { sounds } = this,
      bars = this.beats / 4,
      bar = Math.floor(bars) % ROOTS.length,
      low = 2 ** (ROOTS[bar] / 12);
    this.beats += 1;
    sounds.play("slap", 1);
    sounds.play("bass", low);
    this.marks.flash("beat");
    this.bits.burst([this.yard.x, 0.04, 0.12], 4, DUST, 1.3);
  }

  // 줄이 머리 위를 넘어갈 때 쉭 — 박자의 가운데
  private swish(before: number) {
    const { round, yard } = this,
      now = yard.turn - 0.5,
      was = before - 0.5;
    if (this.rested >= 0 || round.down > 0 || round.isHolding) return;
    if (Math.floor(now) > Math.floor(was)) this.sounds.play("hat", 1);
  }

  // 곰이 "하나 둘"을 센다: 이 박자대로 줄이 내려온다
  private countOut(n: number) {
    const pitch = n === 1 ? 1 : 1.19,
      word = COUNTS[n - 1],
      words = say(word);
    this.sounds.play("tick", pitch);
    buzz(8);
    this.counting.say(words, 0.5);
  }

  // 빠르기가 바뀐다고 알린다. 가로 화면에서는 머리 위가 좁다: 판정과 겹치지 않게 옆에 띄운다
  // (눕힌 폰은 오른쪽, PC 는 오른쪽 끝에 토끼가 있어 왼쪽)
  private announce(call: Call) {
    const aside = isPcScreen(this.canvas) ? -1.6 : 2,
      isWide = this.aspect > 1,
      at = isWide ? { x: aside, y: 2.2 } : { x: 0, y: 3.6 },
      pitch = call === "slow" ? 0.6 : 0.8;
    this.sounds.play("whoosh", pitch);
    this.call(CALLS[call], at.x, at.y, 0, true);
    this.yard.wave(WAVE);
    buzz([20, 40, 20]);
  }

  private praise(isPerfect: boolean, combo: number) {
    const { sounds } = this;
    this.showCount();
    this.bump();
    const step = (combo - 1) % (TUNE.length * 2),
      last = TUNE.length * 2 - 1,
      // 가락이 끝까지 오르면 거꾸로 내려온다
      up = step < TUNE.length ? step : last - step,
      pitch = 2 ** (TUNE[up] / 12),
      word = isPerfect ? "PERFECT" : "GOOD",
      text = combo >= 5 ? `${word} ×${combo}` : word;
    if (isPerfect) {
      const lower = pitch * 0.8;
      sounds.play("perfect", lower);
      buzz(12);
      this.marks.flash("perfect");
      this.bits.burst([this.yard.x, 0.3, 0.3], 10, BITS, 2.2);
    } else {
      sounds.play("note", pitch);
      buzz(6);
      this.fine(GOOD_FINE_MS);
    }
    this.judge(text);
    if (combo % 10 === 0) this.hero?.twirl();
  }

  private trip() {
    this.sounds.play("fall");
    this.hero?.land(true);
    this.roof?.gasp();
    this.shake(0.8);
    buzz([40, 30, 40]);
    this.bits.burst([this.yard.x, 0.2, 0.4], 14, DUST, 2.2);
  }

  // 판정은 늘 머리 위 한 자리에 하나만 뜬다
  private judge(word: string, isLoud = false) {
    const at = this.overhead();
    this.verdict.say(word, at, isLoud);
  }

  private overhead(): Place {
    // 말풍선이 떠 있으면 세로 화면은 그 위로, 낮은 가로 화면은 옆으로 비킨다
    const { isOpen } = this.bubble,
      isTall = this.aspect < 1;
    this.above.set(this.yard.x, OVERHEAD, 0);
    const at = onScreen(this.above, this.camera, this.canvas);
    if (!isOpen) return { ...at, floor: Infinity };
    if (isTall) return { ...at, floor: this.bubble.top - 8 };
    const half = isPcScreen(this.canvas) ? PC_VERDICT_HALF : VERDICT_HALF,
      x = this.bubble.besides(at.x, half);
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

  // 넘을 때마다 위의 수가 통 튄다 — 무엇이 점수인지 보인다
  private bump() {
    if (REDUCED_MOTION) return;
    const frames = [{ transform: "scale(1.35)" }, { transform: "scale(1)" }];
    this.tally.style.display = "inline-block";
    this.tally.animate(frames, { duration: 220, easing: "ease-out" });
  }

  // 나와 발밑의 자리
  private stand(dt: number, time: number) {
    const { round, rested, yard } = this,
      { until } = round,
      near = until === null ? 0 : 1 - until / READY,
      ready = rested < 0 ? THREE.MathUtils.clamp(near, 0, 1) : 0,
      { x } = yard;
    this.marks.update(dt, x);
    this.hero?.update({
      dt,
      time,
      x,
      y: round.y,
      vy: round.vy,
      isBeside: yard.taker !== undefined,
      ready,
      down: round.down,
      rested,
    });
  }

  // 손 그림이 줄이 바닥을 칠 때마다 톡 누른다: 배우는 처음과 거푸 걸린 뒤에만 보인다
  private coach() {
    const { round, guide, frame } = this,
      isOn = this.rested < 0 && round.isCoached;
    if (isOn !== this.isCoaching) {
      this.isCoaching = isOn;
      frame.showTip(isOn);
      guide.style.display = isOn ? "block" : "none";
    }
    if (!isOn) return;
    const { until } = round,
      isPressed = until !== null && Math.abs(until) < PRESSED;
    guide.style.transform = isPressed ? "scale(.8)" : "scale(1)";
    style(this.ripple, {
      transform: isPressed ? "scale(1.5)" : "scale(.3)",
      opacity: isPressed ? "1" : "0",
    });
  }

  // 놀 때는 비스듬한 앞에서 줄 전체를 보고, 끝나면 돗자리 위로 올라간다
  private aim(dt: number) {
    const { rested, aspect, camera } = this,
      isResting = rested > CHEER * 0.6,
      wanted = isResting ? 1 : 0;
    this.look += (wanted - this.look) * ease(2.6, dt);
    lookOn(camera, { aspect, look: this.look, room: this.yard.room });
  }

  // 말풍선 둘: 곰이 세는 말, 그리고 새 동료의 인사(기다리는 자리에 서서, 곰이 다 세고 판정이 걷힌 다음에)
  private speak(dt: number) {
    const { yard, hello, bubble, counting, round } = this,
      top = isPcScreen(this.canvas) ? PC_BUBBLE_TOP : BUBBLE_TOP;
    if (counting.isOpen) {
      const crown = bearCrown(yard),
        { at, keep } = this.facesFrom(crown);
      counting.update(dt, at, keep, top);
    }
    const { friend } = yard;
    if (!friend) return;
    if (hello) {
      hello.wait -= dt;
      const isQuiet = !this.verdict.isShowing || hello.wait < -HELLO_BY,
        isFree = !round.isHolding && !counting.isOpen;
      if (hello.wait < 0 && isQuiet && isFree && yard.canGreet) {
        bubble.say(hello.words);
        this.hello = null;
      }
    }
    if (!bubble.isOpen) return;
    // 말을 마치면 뛰어든다: 뛰는 얼굴 위에 말풍선이 떠다니지 않게 거둔다
    if (!friend.isWaiting) {
      bubble.clear();
      return;
    }
    const crown = crownOf(friend),
      { at, keep } = this.facesFrom(crown);
    bubble.update(dt, at, keep, top);
  }

  // 말하는 이의 머리 꼭대기와, 말풍선이 덮으면 안 되는 얼굴·손의 화면 자리
  private facesFrom(crown: THREE.Vector3): { at: Spot; keep: Keep[] } {
    const { camera, canvas, yard } = this,
      seen = facesIn(yard);
    camera.updateMatrixWorld();
    const at = onScreen(crown, camera, canvas),
      keep = seen.map(({ spot, r }) => {
        const middle = onScreen(spot, camera, canvas),
          size = pixelsOf(r, spot, camera, canvas.clientHeight);
        return { x: middle.x, y: middle.y, r: size };
      });
    return { at, keep };
  }
}

/* ─── 내부 ─────────────────────────── */

/** 시험 도구가 들여다보는 창구. 운영에는 없다 */
function openProbe(look: () => object) {
  if (process.env.NODE_ENV === "production") return;
  Object.assign(window, { __skip_rope: look });
}
