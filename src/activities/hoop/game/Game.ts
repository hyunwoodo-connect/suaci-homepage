import * as THREE from "three";

import type { GameHost } from "@/activities/game";
import type { Actor } from "@/lib/game-kit/actor";
import { FLOPPED } from "@/lib/game-kit/flop";
import { buzz } from "@/lib/game-kit/haptic";
import { Play } from "@/lib/game-kit/play";
import { say, tallyLine } from "@/lib/game-words";

import { TURNS } from "../goal";
import type { SoundKey } from "./assets";
import { BUNDLE, MODELS, SOUNDS } from "./assets";
import { Dial } from "./dial";
import { Hero } from "./hero";
import { Park } from "./park";
import type { Happening } from "./rules";
import { Spin, Stirrer } from "./rules";

// 오늘부터 운동: 손이 그리는 원(Stirrer)을 규칙(Spin)에 넣고, 일어난 일을 몸·후프·소리로 옮긴다

/** 머리 위의 말 하나가 떠 있는 시간(초) */
const TALK = 0.9;
const CONFETTI = ["#caf15e", "#ff8fb8", "#ffd23f", "#7fe0ff"];
/** 방향키로 돌릴 때의 빠르기: 후프보다 이만큼 앞선다(바퀴/초) */
const KEY_LEAD = 0.6;

/** 게임 */
export class Game extends Play<SoundKey> {
  private spin = new Spin(Math.random);
  private stirrer = new Stirrer();
  private hero: Hero | null = null;
  private park: Park | null = null;
  private readonly guide = this.hand(44);
  private readonly dial = new Dial(this.frame.root, this.guide);
  private finger: number | null = null;
  private keyWay = 0;
  private hinted = 0;
  /** 머리 위의 말이 사라질 때까지(초) */
  private talking = 0;
  private demo = 0;
  private fell = false;
  private isHot = false;
  /** 판이 오를수록 다가간다(0~1) */
  private near = 0;

  constructor(canvas: HTMLCanvasElement, host: GameHost) {
    const tip = say({
      ko: "별을 따라 빙글빙글 돌려요",
      en: "Circle along with the star",
      ja: "星に合わせてぐるぐる回す",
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
    if (process.env.NODE_ENV !== "production")
      Object.assign(window, {
        __hoop: () => ({ spin: this.spin, rate: this.stirrer.rate, rested: this.rested }),
      });
  }

  protected build(actor: Actor) {
    this.hero = new Hero(actor);
    this.park = new Park(this.toy);
    this.scene.add(this.park.root);
    this.sun.position.set(-3.5, 5.5, 5);
    this.sun.target.position.set(0, 0.5, -0.3);
    this.shade(3, 3.2, 20);
  }

  // 머리 위에 띄운다. 눕힌 폰에서는 얼굴을 덮지 않게 옆으로 비킨다. 말은 한 번에 하나만 뜬다
  private over(text: string, y: number, isLoud = false, isUrgent = false) {
    const wait = isUrgent ? 0 : this.talking;
    if (wait > 0 && !isLoud) return;
    this.talking = wait + TALK;
    const isWide = this.camera.aspect > 1,
      x = isWide ? -1.35 : 0,
      top = isWide ? 1.45 : y,
      delay = wait * 1000;
    if (delay > 0) this.frame.after(delay, () => this.call(text, x, top, 0, isLoud));
    else this.call(text, x, top, 0, isLoud);
  }

  protected fit(aspect: number) {
    const far = 5.6,
      isWide = aspect > 1,
      slope = 1.3 / far / aspect,
      half = Math.atan(slope),
      wide = half * 2 * THREE.MathUtils.RAD2DEG;
    const fov = Math.max(26, wide);
    this.camera.fov = Math.min(54, fov);
    this.camera.position.set(0, 2.15, far);
    this.camera.lookAt(0, this.aim, 0);
    this.dial.fit(isWide);
  }

  protected reset() {
    this.fit(this.camera.aspect);
    this.camera.updateProjectionMatrix();
    this.spin = new Spin(Math.random);
    this.stirrer = new Stirrer();
    this.hero?.reset();
    this.park?.reset();
    this.finger = null;
    this.keyWay = 0;
    this.demo = 0;
    this.fell = false;
    this.isHot = false;
    this.near = 0;
    this.hinted = 0;
    this.talking = 0;
    this.dusk(0);
    this.guide.style.display = "block";
    this.dial.show(true);
    this.showTurns();
  }

  protected override press(e: PointerEvent) {
    if (this.finger !== null) return;
    this.finger = e.pointerId;
    this.stirrer.down(e.clientX, e.clientY);
  }

  protected override move(e: PointerEvent) {
    if (e.pointerId !== this.finger) return;
    const steps = e.getCoalescedEvents?.() ?? [];
    for (const each of steps.length > 0 ? steps : [e])
      this.stirrer.move(each.clientX, each.clientY);
  }

  protected override release(e: PointerEvent) {
    if (e.pointerId !== this.finger) return;
    this.finger = null;
    this.stirrer.up();
  }

  protected override key(name: string, isDown: boolean): boolean {
    const way = name === "ArrowRight" ? 1 : name === "ArrowLeft" ? -1 : 0;
    if (way === 0) return false;
    if (isDown) this.keyWay = way;
    else if (this.keyWay === way) this.keyWay = 0;
    return true;
  }

  override stop() {
    super.stop();
    for (const sky of this.park?.skies ?? []) sky.dispose();
  }

  protected override blur() {
    this.keyWay = 0;
    this.finger = null;
  }

  protected step(dt: number, time: number) {
    const { spin, rested, stirrer } = this,
      traced = stirrer.settle(dt),
      hand = this.keyWay === 0 ? traced : this.keyWay * (spin.speed + KEY_LEAD);
    if (rested < 0) {
      if (!this.isStarted && hand > 0.35) this.start();
      if (this.isStarted) for (const event of spin.advance(dt, hand)) this.react(event);
      else this.demo += dt * 4.2;
      this.hint(dt);
    }
    const angle = this.isStarted || rested >= 0 ? spin.angle : this.demo,
      speed = this.isStarted ? spin.speed : 0.7;
    this.dial.turn(angle);
    this.dial.point(spin.way, spin.isWarned, time);
    this.dial.warm(spin.groove, spin.isSlipping, time);
    const ahead = hand * spin.way - spin.speed,
      isShown = this.isStarted && rested < 0;
    this.dial.lead(ahead, spin.way, isShown);
    this.feelHot(spin.groove);
    this.hero?.update({
      dt,
      time,
      angle,
      speed,
      height: spin.height,
      isDown: spin.isDown,
      isSlipping: spin.isSlipping,
      groove: spin.groove,
      stage: spin.stage,
      rested,
    });
    if (this.hero)
      this.park?.update(
        dt,
        time,
        this.hero.waist,
        {
          angle,
          speed,
          height: spin.height,
          count: spin.plan.hoops,
          isSlipping: spin.isSlipping,
          isWarned: spin.isWarned,
        },
        rested,
      );
    if (rested >= 0) this.closeIn(rested);
    else this.lookOn(dt);
    if (rested > 0.8 + FLOPPED && !this.fell) {
      this.fell = true;
      this.sounds.play("plop", 0.6);
      this.shake(0.5);
      this.bits.burst([0, 0.15, -0.6], 20, ["#a6e07a", "#8fd46a", "#ffffff"], 2);
    }
  }

  /* ─── 내부 ─────────────────────────── */

  // 바라보는 높이. 짧은 폰에서는 더 아래를 봐서 발이 조작 고리에 가리지 않게 한다
  private get aim(): number {
    const { aspect } = this.camera;
    if (aspect > 1) return 0.78;
    return aspect > 0.52 ? 0.33 : 0.5;
  }

  // 판이 오를수록 카메라가 낮게 다가간다
  private lookOn(dt: number) {
    const fade = -1.6 * dt,
      wanted = this.spin.stage / 4;
    this.near += (wanted - this.near) * (1 - Math.exp(fade));
    const { aim } = this;
    const high = 2.15 - this.near * 0.75,
      back = 5.6 - this.near * 0.45;
    this.camera.position.set(0, high, back);
    const gaze = aim + this.near * 0.06;
    this.camera.lookAt(0, gaze, 0);
  }

  // 깬 뒤: 매트로 다가간다
  private closeIn(rested: number) {
    const along = rested / 2,
      gone = Math.min(1, along),
      eased = gone * gone * (3 - 2 * gone),
      isWide = this.camera.aspect > 1,
      { lerp } = THREE.MathUtils,
      aim = isWide ? 0.78 : 0.56;
    const high = lerp(1.4, 1.25, eased),
      back = lerp(5.15, 4.5, eased);
    this.camera.position.set(0, high, back);
    const settled = isWide ? 0.62 : 0.56,
      gaze = lerp(aim, settled, eased),
      deep = -eased * 0.5;
    this.camera.lookAt(0, gaze, deep);
  }

  // 하늘과 빛: 저녁에서 밤으로
  private dusk(stage: number) {
    const { park, sun, air } = this;
    if (!park) return;
    const last = park.skies.length - 1,
      at = Math.min(stage, last);
    this.scene.background = park.skies[at];
    sun.color.set(["#fff3e0", "#ffe3c8", "#ffd0c8", "#d8d4ff"][at]);
    sun.intensity = [2.6, 2.4, 2.2, 1.9][at];
    air.color.set(["#ffffff", "#fff0ea", "#f0e4ff", "#cfd4ff"][at]);
  }

  // 흥이 끝까지 오르면 한 번 알린다
  private feelHot(groove: number) {
    if (groove < 0.55) this.isHot = false;
    if (groove < 1 || this.isHot) return;
    this.isHot = true;
    this.over("FEVER!", 1.75, true);
    this.sounds.play("combo", 1.6);
    this.bits.burst([0, 0.8, 0.5], 26, CONFETTI, 3.4);
    buzz([12, 24, 12]);
  }

  private start() {
    this.begin();
    this.spin.angle = this.demo;
    this.spin.speed = 0.7;
    this.guide.style.display = "none";
    this.frame.after(2600, () => this.frame.showTip(false));
  }

  private react(event: Happening) {
    const { sounds, park } = this;
    if (event.type === "turn") {
      this.showTurns();
      const quick = 0.8 + this.spin.speed * 0.22;
      sounds.play("spin", quick);
      if (event.count % 10 !== 0) return;
      const lift = event.count / 10;
      const pitch = 0.8 + lift * 0.06;
      sounds.play("combo", pitch);
      buzz(12);
      this.call(`×${event.count}`, 0.75, 1.5, 0);
      this.bits.burst([0, 0.7, 0.5], 10, CONFETTI, 2.6);
    } else if (event.type === "warn") {
      sounds.play("meow");
      this.over("REVERSE!", 1.95, true, true);
      buzz([10, 30, 10]);
    } else if (event.type === "caught") {
      sounds.play("combo", 1.45);
      this.call("NICE!", 0.75, 1.5, 0);
    } else if (event.type === "flip") {
      park?.tap();
      sounds.play("snap", 1.1);
      this.bits.burst([0.5, 0.6, 0.3], 9, CONFETTI, 2);
    } else if (event.type === "tempo") {
      const isSlow = event.tempo === "slow";
      const tone = isSlow ? 0.7 : 1.5;
      sounds.play("combo", tone);
      const word = isSlow ? "SLOW ×2" : "FAST!";
      this.over(word, 1.95, true);
      const pulse = isSlow ? 30 : [8, 20, 8];
      buzz(pulse);
    } else if (event.type === "drop") {
      this.showTurns();
      sounds.play("drop");
      this.shake(0.7);
      this.over("MISS", 1.8, true);
      this.hinted = 2.4;
    } else if (event.type === "up") sounds.play("snap", 0.9);
    else if (event.type === "stage") {
      const words = ["", "SPEED UP!", "+1 HOOP!", "+1 HOOP!", "LAST 10!"];
      this.dusk(event.stage);
      sounds.play("combo", 1.3);
      this.over(words[event.stage], 1.95, true);
      this.bits.burst([0, 0.8, 0.5], 24, CONFETTI, 3.2);
    } else this.finale();
  }

  // 너무 빠르거나 느리면 한마디
  private hint(dt: number) {
    const hintLeft = this.hinted - dt;
    this.hinted = Math.max(0, hintLeft);
    const talkLeft = this.talking - dt;
    this.talking = Math.max(0, talkLeft);
    const { spin } = this;
    if (this.hinted > 0 || spin.isDown) return;
    // 원이 아니면 빠르기를 탓하지 않고, 손 그림이 도는 것을 다시 보여 준다
    if (this.isStarted && this.stirrer.isFlat) {
      this.hinted = 1.6;
      this.guide.style.display = "block";
      this.frame.showTip(true);
      this.frame.after(1600, () => {
        this.guide.style.display = "none";
        this.frame.showTip(false);
      });
      return;
    }
    const isSinking = spin.height < 0.75,
      isOver = spin.height > 1.15;
    if (!isSinking && !isOver && !spin.isSlipping) return;
    this.hinted = 1.5;
    const word = isSinking && !spin.isSlipping ? "FASTER!" : "TOO FAST!";
    this.over(word, 1.75);
  }

  private finale() {
    this.showTurns();
    this.frame.showTip(false);
    this.dial.show(false);
    this.sounds.play("win");
    buzz([20, 40, 30]);
    this.bits.burst([0, 1, 0.6], 46, CONFETTI, 4.2);
    const tally = tallyLine({ misses: this.spin.misses });
    this.clear(tally);
  }

  private showTurns() {
    const turns = Math.floor(this.spin.turns);
    this.setTally(`${turns}/${TURNS}`);
  }
}
