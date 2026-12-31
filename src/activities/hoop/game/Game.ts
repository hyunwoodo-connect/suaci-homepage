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

const CONFETTI = ["#caf15e", "#ff8fb8", "#ffd23f", "#7fe0ff"];
/** 방향키로 돌릴 때의 빠르기: 후프보다 이만큼 앞선다(바퀴/초) */
const KEY_LEAD = 0.6;

/** 게임 */
export class Game extends Play<SoundKey> {
  private spin = new Spin();
  private stirrer = new Stirrer();
  private hero: Hero | null = null;
  private park: Park | null = null;
  private readonly guide = this.hand(44);
  private readonly dial = new Dial(this.frame.root, this.guide);
  private finger: number | null = null;
  private keyWay = 0;
  private hinted = 0;
  private demo = 0;
  private fell = false;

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
      skipAt: 1.5,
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
    this.scene.background = this.park.sky;
    this.sun.position.set(-3.5, 5.5, 5);
    this.sun.target.position.set(0, 0.5, -0.3);
    this.shade(3, 3.2, 20);
  }

  protected fit(aspect: number) {
    const far = 5.6,
      isWide = aspect > 1,
      wide = Math.atan(1.3 / far / aspect) * 2 * THREE.MathUtils.RAD2DEG;
    this.camera.fov = Math.min(54, Math.max(26, wide));
    this.camera.position.set(0, 2.15, far);
    this.camera.lookAt(0, isWide ? 0.78 : 0.5, 0);
    this.dial.fit(isWide);
  }

  protected reset() {
    this.fit(this.camera.aspect);
    this.camera.updateProjectionMatrix();
    this.spin = new Spin();
    this.stirrer = new Stirrer();
    this.hero?.reset();
    this.park?.reset();
    this.finger = null;
    this.keyWay = 0;
    this.demo = 0;
    this.fell = false;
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
    this.hero?.update({
      dt,
      time,
      angle,
      speed,
      height: spin.height,
      isDown: spin.isDown,
      isSlipping: spin.isSlipping,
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
        },
        rested,
      );
    if (rested >= 0) this.closeIn(rested);
    if (rested > 0.8 + FLOPPED && !this.fell) {
      this.fell = true;
      this.sounds.play("plop", 0.6);
      this.shake(0.5);
      this.bits.burst([0, 0.15, -0.6], 20, ["#a6e07a", "#8fd46a", "#ffffff"], 2);
    }
  }

  /* ─── 내부 ─────────────────────────── */

  // 깬 뒤: 매트로 다가간다
  private closeIn(rested: number) {
    const gone = Math.min(1, rested / 2),
      eased = gone * gone * (3 - 2 * gone),
      isWide = this.camera.aspect > 1,
      from = isWide ? 0.78 : 0.5,
      to = isWide ? 0.7 : 0.62;
    this.camera.position.set(0, 2.15 - eased * 0.75, 5.6 - eased * 0.9);
    this.camera.lookAt(0, from + (to - from) * eased, -eased * 0.5);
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
      sounds.play("combo", 0.8 + lift * 0.06);
      buzz(12);
      this.call(`×${event.count}`, 0.75, 1.5, 0);
      this.bits.burst([0, 0.7, 0.5], 10, CONFETTI, 2.6);
    } else if (event.type === "warn") {
      sounds.play("meow");
      this.call("REVERSE!", 0, 1.95, 0, true);
      buzz([10, 30, 10]);
    } else if (event.type === "flip") {
      park?.tap();
      sounds.play("snap", 1.1);
      this.bits.burst([0.5, 0.6, 0.3], 9, CONFETTI, 2);
    } else if (event.type === "drop") {
      this.showTurns();
      sounds.play("drop");
      this.shake(0.7);
      this.call("MISS", 0, 1.8, 0, true);
    } else if (event.type === "up") sounds.play("snap", 0.9);
    else if (event.type === "stage") {
      const words = ["", "SPEED UP!", "+1 HOOP!", "+1 HOOP!"];
      sounds.play("combo", 1.3);
      this.call(words[event.stage], 0, 1.95, 0, true);
      this.bits.burst([0, 0.8, 0.5], 24, CONFETTI, 3.2);
    } else this.finale();
  }

  // 너무 빠르거나 느리면 한마디
  private hint(dt: number) {
    this.hinted = Math.max(0, this.hinted - dt);
    if (this.hinted > 0 || this.spin.isDown) return;
    const isSinking = this.spin.height < 0.75;
    if (!isSinking && !this.spin.isSlipping) return;
    this.hinted = 1.5;
    this.call(isSinking ? "FASTER!" : "TOO FAST!", 0, 1.75, 0);
  }

  private finale() {
    this.showTurns();
    this.frame.showTip(false);
    this.dial.show(false);
    this.sounds.play("win");
    buzz([20, 40, 30]);
    this.bits.burst([0, 1, 0.6], 46, CONFETTI, 4.2);
    this.clear(tallyLine({ misses: this.spin.misses }));
  }

  private showTurns() {
    const turns = Math.floor(this.spin.turns);
    this.setTally(`${turns}/${TURNS}`);
  }
}
