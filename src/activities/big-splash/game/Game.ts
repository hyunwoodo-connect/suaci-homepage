import * as THREE from "three";

import type { GameHost } from "@/activities/game";
import { ease } from "@/lib/avatar/motion";
import type { Actor } from "@/lib/game-kit/actor";
import { add, style } from "@/lib/game-kit/dom";
import { buzz } from "@/lib/game-kit/haptic";
import { isOnTop } from "@/lib/game-kit/input";
import { clamp, smooth, swing } from "@/lib/game-kit/maths";
import { Play } from "@/lib/game-kit/play";
import { onScreen } from "@/lib/game-kit/pops";
import { INK, LIME, REDUCED_MOTION } from "@/lib/game-kit/theme";
import { say, tallyLine } from "@/lib/game-words";

import { TARGET } from "../goal";
import type { SoundKey } from "./assets";
import { BUNDLE, MODELS, SOUNDS } from "./assets";
import { hump, ramp } from "./beat";
import { City } from "./city";
import { Hero } from "./hero";
import { Props } from "./props";
import type { Happening, Jump } from "./rules";
import { Diver, TOUCH } from "./rules";
import type { Hand } from "./testing";
import { player } from "./testing";
import { Water } from "./water";
import { Whale } from "./whale";

// 퇴근하고 풍덩: 손가락을 규칙(rules)에 넘기고, 일어난 일을 몸·고래·물·소리로 옮긴다

/** 한 번에 셈하는 시간(초) */
const TICK = 1 / 120;
/** 카메라: 떨어진 거리 · 내려다보는 높이 · 세운 폰에서 위아래로 보이는 반(m) */
const FAR = 12,
  LIFT = 2.9,
  HALF = 3.15;
/** 끝: 튜브가 솟는 때 · 다 누운 때(초) */
const EMERGE = 0.45,
  LAID = 1.25;
const BED = new THREE.Vector3(0.14, 0.65, 0.6);
const CONFETTI = ["#caf15e", "#ff8fb8", "#ffd23f", "#7fe0ff"],
  FEATHERS = ["#ffffff", "#dfe6f2", "#a9b6ca"];
/** 이어 들어갈수록 높아지는 음(반음) */
const TUNE = [0, 2, 4, 7, 9, 12, 14, 16] as const;

const TIP = say({
  ko: "꾹 누르면 빙글빙글, 떼면 쭉 펴고 풍덩",
  en: "Hold to spin, let go to dive straight",
  ja: "押すとくるくる、はなすとまっすぐ",
});

/** 게임 */
export class Game extends Play<SoundKey> {
  private diver = new Diver(Math.random);
  private hero: Hero | null = null;
  private whale: Whale | null = null;
  private water: Water | null = null;
  private props: Props | null = null;
  private city: City | null = null;
  private readonly guide = this.hand();
  private readonly badge: HTMLElement;
  /** 시연하는 손. 손님이 잡으면 그만둔다 */
  private demo: Hand | null = null;
  private finger: number | null = null;
  private isKeyDown = false;
  private spare = 0;
  private half = HALF;
  private eye = 2;
  private wide = 1;
  private laid = -1;
  private hasEmerged = false;
  private dusk = 0;
  private probe: (() => object) | null = null;
  private readonly mark = new THREE.Vector3();
  private readonly seat = new THREE.Vector3();

  constructor(canvas: HTMLCanvasElement, host: GameHost) {
    super(canvas, host, {
      id: "big-splash",
      bundle: BUNDLE,
      models: MODELS,
      sounds: SOUNDS,
      tip: TIP,
      showAt: LAID + 2.9,
      skipAt: LAID + 0.3,
    });
    this.badge = add(this.frame.root, "div", {
      position: "absolute",
      left: "0",
      top: "0",
      minWidth: "38px",
      height: "38px",
      padding: "0 10px",
      display: "grid",
      placeItems: "center",
      borderRadius: "999px",
      background: INK,
      color: LIME,
      fontSize: "20px",
      fontWeight: "800",
      fontVariantNumeric: "tabular-nums",
      opacity: "0",
    });
    this.showIcon();
    this.openProbe();
  }

  override stop() {
    super.stop();
    this.closeProbe();
  }

  protected build(actor: Actor) {
    const { toy, scene } = this;
    this.hero = new Hero(actor);
    this.whale = new Whale(toy);
    this.water = new Water();
    this.props = new Props(toy);
    this.city = new City(toy, this.sun, this.air);
    scene.background = this.city.sky;
    scene.add(this.hero.pivot, this.whale.root, this.water.root, this.props.root, this.city.root);
    this.sun.position.set(-3.2, 9, 7);
    this.sun.intensity = 2.3;
    this.air.groundColor.set("#9fdcf0");
    this.shade(5, 6, 30);
  }

  protected fit(aspect: number) {
    const across = 1.45 / aspect;
    const least = aspect > 1 ? 2.75 : HALF;
    this.half = Math.max(least, across);
    style(this.frame.tip, {
      left: aspect > 1 ? "17%" : "50%",
      // 세운 폰에서는 위에 둔다: 아래에는 겨눌 고리와 막대가 온다
      top: aspect > 1 ? "auto" : "calc(64px + env(safe-area-inset-top))",
      bottom: aspect > 1 ? "34%" : "auto",
      width: aspect > 1 ? "22%" : "auto",
      whiteSpace: aspect > 1 ? "normal" : "nowrap",
      textAlign: "center",
      wordBreak: "keep-all",
      borderRadius: aspect > 1 ? "22px" : "999px",
      fontSize: aspect > 1 ? "15px" : "16px",
    });
    style(this.guide, {
      left: aspect > 1 ? "17%" : "50%",
      bottom: aspect > 1 ? "10%" : "calc(min(92px, 11dvh) + env(safe-area-inset-bottom))",
      transformOrigin: "50% 15%",
    });
  }

  protected reset() {
    this.diver = new Diver(Math.random);
    this.finger = null;
    this.isKeyDown = false;
    this.spare = 0;
    this.laid = -1;
    this.hasEmerged = false;
    this.dusk = 0;
    this.eye = 2;
    this.wide = 1;
    this.hero?.reset();
    this.whale?.reset();
    this.water?.reset();
    this.props?.reset();
    this.badge.style.opacity = "0";
    this.showScore();
    this.guide.style.display = "block";
    this.startDemo();
  }

  protected override press(e: PointerEvent) {
    if (this.finger !== null) return;
    this.finger = e.pointerId;
    this.grab();
  }

  protected override release(e: PointerEvent) {
    if (this.finger === e.pointerId) this.finger = null;
  }

  protected override key(name: string, isDown: boolean, isRepeat: boolean): boolean {
    if (name !== " " && name !== "ArrowDown" && name !== "Enter") return false;
    this.isKeyDown = isDown;
    if (isDown && !isRepeat) this.grab();
    return true;
  }

  protected override blur() {
    this.finger = null;
    this.isKeyDown = false;
  }

  protected step(dt: number, time: number) {
    const { hero, whale, water, props, city } = this;
    if (!hero || !whale || !water || !props || !city) return;
    this.run(dt);
    const { diver } = this,
      { phase } = diver,
      share = diver.score / TARGET;
    this.dusk += (share - this.dusk) * ease(1.5, dt);
    city.mood(this.dusk);
    city.update(time);
    scenePaint(water, city);
    const wanted = (diver.jump.height - 3.4) / 4,
      swell = clamp(wanted, 0.35, 1.2);
    whale.update(diver, dt, time, hero, swell);
    if (phase === "done") this.rest(dt, time);
    else {
      hero.update(diver, dt, time, whale.perch);
      if (phase === "sit" || phase === "ready") hero.squat(whale.puffed);
      props.update(diver, hero.pivot, dt, time);
    }
    water.update(dt, time, hero.pivot.position.y, hero.lane);
    const isFalling = phase === "air" && diver.vy < 0,
      left = isFalling ? diver.left : null;
    water.aim(left, diver.landing, diver.isLined);
    // 안내 글은 오르는 동안 읽고, 떨어지기 시작하면 걷는다
    if (isFalling && !this.demo) this.frame.showTip(false);
    this.film(dt);
    this.showBadge();
  }

  /* ─── 내부 ─────────────────────────── */

  // 개발 빌드에서만: 자동 손이 판을 읽는다
  private openProbe() {
    if (process.env.NODE_ENV === "production") return;
    this.probe = () => ({
      diver: this.diver,
      rested: this.rested,
      hero: this.hero,
      isDemo: this.demo !== null,
    });
    Object.assign(window, { __big_splash: this.probe });
  }

  // 새 판이 이미 제 것을 열었으면 그것은 두고 간다
  private closeProbe() {
    if (process.env.NODE_ENV === "production") return;
    if (Reflect.get(window, "__big_splash") === this.probe)
      Reflect.deleteProperty(window, "__big_splash");
  }

  private showIcon() {
    const icon = document.createElement("img");
    icon.src = "/events/big-splash/goal.svg";
    icon.alt = "";
    style(icon, { width: "22px", height: "22px" });
    this.frame.pill.prepend(icon);
  }

  // 시연: 손 그림이 누르면 돌고 떼면 펴져 들어간다. 손님이 누를 때까지 되풀이한다
  private startDemo() {
    this.demo = player({ brave: 0.5, jitter: 0, blur: 0, lag: 0.3 }, Math.random);
  }

  // 손이 게임을 잡았다: 첫 손짓이면 새 판을 바로 쏜다
  private grab() {
    if (this.demo) {
      this.demo = null;
      this.spare = 0;
      this.guide.style.display = "none";
      this.diver = new Diver(Math.random);
      this.hero?.reset();
      this.begin();
      this.diver.isHeld = true;
      for (const event of this.diver.begin()) this.react(event);
      return;
    }
    this.diver.isHeld = true;
  }

  private run(dt: number) {
    const { demo } = this;
    if (demo) {
      // 시작 화면이 덮고 있는 동안에는 기다린다
      if (!isOnTop(this.canvas)) return this.point(true);
      if (REDUCED_MOTION) return this.pose(dt);
      if (this.diver.phase === "ready" && dt > 0)
        for (const event of this.diver.begin()) this.react(event);
      // 배우는 한 번만 되풀이한다
      if (this.diver.score > 0 && this.diver.phase === "sit") {
        this.diver = new Diver(Math.random);
        return;
      }
    } else if (!this.isStarted || this.rested >= 0) {
      if (this.diver.phase === "done") this.diver.since += dt;
      return;
    }
    this.spare += dt;
    while (this.spare >= TICK) {
      this.spare -= TICK;
      const { diver } = this;
      diver.isHeld = demo ? demo(diver, TICK) : this.finger !== null || this.isKeyDown;
      for (const event of diver.advance(TICK)) this.react(event);
      if (demo) this.point(diver.isHeld);
    }
  }

  // 움직임 줄이기의 시연: 돌지 않고, 누른 몸과 뗀 몸 두 자세만 번갈아 보인다
  private pose(dt: number) {
    const { diver } = this;
    this.spare = (this.spare + dt) % 2.8;
    const isPressed = this.spare < 1.4;
    diver.phase = "air";
    diver.since = 2;
    diver.y = 2.3;
    diver.isHeld = isPressed;
    diver.tuck = isPressed ? 1 : 0;
    this.point(isPressed);
  }

  // 시연의 손: 누르면 작아지며 붙고, 떼면 떠오른다
  private point(isPressed: boolean) {
    style(this.guide, {
      transition: "scale .12s, translate .12s",
      translate: isPressed ? "0 0" : "14px 22px",
      scale: isPressed ? "0.92" : "1.25",
    });
  }

  private react(event: Happening) {
    const { sounds, hero, whale, water, props, diver } = this,
      isDemo = this.demo !== null,
      wobble = 0.94 + Math.random() * 0.12;
    const sound = (key: SoundKey, rate = 1) => {
      if (!isDemo) sounds.play(key, rate);
    };
    switch (event.type) {
      case "sit":
        this.greet(event.jump, sound);
        return;
      case "launch": {
        const power = powerOf(event.jump),
          rate = 1.25 - power * 0.3;
        sound("jet", rate);
        water?.blow(power);
        props?.shed();
        props?.rock(1.2);
        hero?.snap(4);
        if (event.jump.twist === "sky") this.shake(0.9);
        if (!isDemo) buzz(14);
        return;
      }
      case "open":
        sound("open", wobble);
        hero?.snap();
        return;
      case "flip": {
        const rate = 0.9 + Math.min(event.count, 9) * 0.07;
        sound("spin", rate);
        this.beat();
        return;
      }
      case "gull": {
        const x = event.side * 0.3,
          y = diver.y + 0.2;
        sound("bonk", wobble);
        sound("gull", 1.25);
        props?.bonk();
        this.shake(0.5);
        if (!isDemo) buzz(20);
        this.bits.burst([x, y, 0.4], 12, FEATHERS, 2.2);
        return;
      }
      case "hic":
        sound("hic");
        sound("jet", 1.2);
        whale?.hiccup();
        water?.blow(0.6);
        hero?.snap(4);
        return;
      case "clean":
        this.enter(event, sound);
        return;
      case "dry":
        sound("plip", 0.8);
        water?.drip();
        this.frame.showTip(true);
        return;
      case "flop": {
        const word = event.isClose ? "CLOSE!" : "MISS";
        sound("slap", wobble);
        hero?.smack();
        whale?.wince();
        water?.splat(1);
        props?.rock(6);
        this.shake(1.5);
        buzz([40, 30, 60]);
        this.call(word, 0, 3.1, 0);
        // 아직 한 번도 못 들어간 손에는 하는 법을 다시 보인다
        if (diver.score === 0) this.frame.showTip(true);
        return;
      }
      case "ball":
        sound("ball", wobble);
        whale?.wince();
        water?.splat(0.75);
        props?.rock(4);
        this.shake(0.9);
        buzz(40);
        this.call("MISS", 0, 3.1, 0);
        // 떼야 하는 것을 모르는 손에는 하는 법을 다시 보인다
        this.frame.showTip(true);
        return;
      case "act":
        sound("ring", 0.7);
        return;
      case "clear":
        this.finale();
    }
  }

  // 머리에 얹고 볼을 부풀린다: 이번에 생길 일을 미리 알린다
  private greet(jump: Jump, sound: (key: SoundKey, rate?: number) => void) {
    const rate = 1.35 - powerOf(jump) * 0.4;
    sound("puff", rate);
    if (jump.twist === "hic") sound("hic", 1.2);
    if (jump.twist === "gull") sound("gull");
  }

  private enter(
    event: Extract<Happening, { type: "clean" }>,
    sound: (key: SoundKey, rate?: number) => void,
  ) {
    const { gain, combo, isPerfect, tube } = event,
      note = Math.min(combo, TUNE.length) - 1,
      pitch = 2 ** (TUNE[note] / 12) * 0.85,
      plipRate = isPerfect ? 1.15 : 0.9,
      wave = isPerfect ? 0.8 : 1.6,
      paper = tube === "through" ? 26 : 12;
    sound("plip", plipRate);
    sound("ring", pitch);
    this.props?.rock(wave);
    if (tube === "stuck") {
      this.props?.wear();
      this.hero?.jam();
      sound("hic", 0.7);
    }
    // 색종이도 기둥과 같이, 몸이 잠긴 뒤에 양옆에서 터진다
    const half = paper / 2,
      shower = () => {
        for (const x of [-1.15, 1.15]) this.bits.burst([x, 0.4, -0.2], half, CONFETTI, 2);
      };
    this.water?.plip(isPerfect, shower);
    if (this.demo) return;
    if (isPerfect) buzz([10, 30, 10]);
    else buzz(10);
    this.frame.showTip(false);
    // 얼마나 똑바른지는 물이 말한다. 수는 물줄기와 다음에 쏘아 올려질 몸을 덮지 않게 옆에 띄운다
    this.call(`+${gain}`, 1.05, 0.9, 0.3, isPerfect);
    this.showScore();
  }

  private finale() {
    if (this.demo) return;
    this.sounds.play("win");
    buzz([20, 40, 30]);
    this.water?.burst();
    this.props?.rock(4);
    this.shake(1);
    for (const x of [-1.3, 1.3]) this.bits.burst([x, 1.6, -0.5], 24, CONFETTI, 3);
    this.frame.showTip(false);
    this.laid = 0;
    const { misses, bestCombo } = this.diver,
      line = tallyLine({ misses, combo: bestCombo });
    this.clear(line);
  }

  // 끝: 튜브에 벌렁 누운 채 쏙 솟아 둥둥 뜨고, 고래가 비를 뿌린다
  private rest(dt: number, time: number) {
    const { hero, props, water, whale, diver } = this;
    if (!hero || !props || !water || !whale) return;
    this.laid += dt;
    const t = this.laid;
    props.update(diver, hero.pivot, dt, time);
    if (t < EMERGE) {
      hero.pivot.position.y = TOUCH - t * 9;
      return;
    }
    if (!this.hasEmerged) {
      this.hasEmerged = true;
      water.surge(0.55);
      props.rock(3);
      this.sounds.play("ball", 1.3);
    }
    const up = (t - EMERGE) / 0.8,
      hop = hump(up) * 0.75,
      climbed = up * 2.2,
      rise = smooth(climbed),
      bob = REDUCED_MOTION ? 0 : swing(time, 1.6) * 0.04,
      tip = 0.16 + bob * 0.5;
    this.seat.copy(BED);
    this.seat.y += (rise - 1) * 1.6 + hop + bob;
    const tubeY = this.seat.y - 0.59,
      tubeX = BED.x + 0.15;
    this.mark.set(tubeX, tubeY, BED.z);
    props.float(this.mark, tip);
    hero.lounge(this.seat, rise, time);
    if (t < LAID) return;
    // 물줄기가 분수처럼 떨어진다
    const spoutZ = whale.root.position.z - 0.1,
      spout = this.mark.set(0, 1.05, spoutZ);
    const many = REDUCED_MOTION ? 1 : 2;
    for (let i = 0; i < many; i += 1) {
      const aside = (Math.random() - 0.5) * 3.4,
        high = 5.2 + Math.random() * 1.6;
      water.rain(spout, aside, high);
    }
  }

  // 오를 때는 몸을, 떨어질 때는 몸과 그 아래의 물을 같이 담는다
  private film(dt: number) {
    const { diver, camera } = this,
      { phase, vy, jump } = diver,
      isAir = phase === "air",
      isSky = jump.twist === "sky" && isAir,
      // 오르는 동안은 몸이 가운데, 떨어지면 몸이 위쪽
      rising = ramp(vy, -4, 9),
      lead = THREE.MathUtils.lerp(-1.75, 0.1, rising),
      // 높이 오른 번에는 먼저 내려다본다: 빨리 떨어져도 막대가 일찍 보인다
      early = ramp(jump.height, 6.2, 1.6) * (1 - rising) * 0.7,
      most = this.half * 0.66,
      followed = diver.y + (lead - early) * (this.half / HALF),
      wanted = isAir ? Math.max(most, followed) : most,
      rate = isAir ? 9 : 7,
      quick = ease(rate, dt),
      wideWanted = isSky ? 1.22 : 1;
    this.eye += (wanted - this.eye) * quick;
    this.wide += (wideWanted - this.wide) * ease(3, dt);
    let eye = this.eye,
      lift = LIFT,
      far = FAR,
      half = this.half * this.wide;
    if (this.laid > 0) {
      const near = ramp(this.laid, 0.5, 1.5),
        close = this.half * 0.95;
      eye = THREE.MathUtils.lerp(eye, 1.7, near);
      lift = THREE.MathUtils.lerp(LIFT, 4.1, near);
      far = THREE.MathUtils.lerp(FAR, 11, near);
      half = THREE.MathUtils.lerp(half, close, near);
    }
    const away = Math.hypot(far, lift),
      slope = half / away,
      turned = Math.atan(slope) * 2,
      height = eye + lift,
      sunY = eye + 8,
      shadowY = eye - 1;
    camera.fov = THREE.MathUtils.radToDeg(turned);
    camera.position.set(0, height, far);
    camera.lookAt(0, eye, 0);
    camera.updateProjectionMatrix();
    // 그림자는 몸을 따라다닌다
    this.sun.position.set(-3.2, sunY, 7);
    this.sun.target.position.set(0, shadowY, -0.5);
  }

  // 몸 옆에 붙어 다니는 수: 이번에 걸린 바퀴
  private showBadge() {
    const { diver, badge, demo } = this,
      { flips, phase } = diver,
      isShown = phase === "air" && flips > 0 && !demo;
    badge.style.opacity = isShown ? "1" : "0";
    if (!isShown) return;
    const text = `×${flips}`;
    if (badge.textContent !== text) badge.textContent = text;
    const badgeY = diver.y + 0.55,
      // 갈매기가 오른쪽에서 오는 번에는 왼쪽에 둔다
      { twist, side } = diver.jump,
      isLeft = twist === "gull" && side > 0;
    const badgeX = isLeft ? -0.95 : 0.95;
    this.mark.set(badgeX, badgeY, 0);
    const { x, y } = onScreen(this.mark, this.camera, this.canvas),
      rightmost = this.canvas.clientWidth - 62,
      centered = y - 19,
      pulled = isLeft ? x - 54 : x,
      left = clamp(pulled, 8, rightmost),
      top = Math.max(70, centered);
    badge.style.translate = `${left}px ${top}px`;
  }

  private beat() {
    if (REDUCED_MOTION) return;
    this.badge.animate([{ scale: "1.45" }, { scale: "1" }], { duration: 180, easing: "ease-out" });
  }

  private showScore() {
    this.setTally(`${this.demo ? 0 : this.diver.score}/${TARGET}`);
  }
}

/* ─── 내부 ─────────────────────────── */

/** 쏘아 올리는 세기: 높을수록 크다 */
function powerOf(jump: Jump): number {
  const power = jump.height / 7;
  return Math.min(1.6, power);
}

function scenePaint(water: Water, city: City) {
  water.paint(city.water, city.glow);
}
