import * as THREE from "three";

import type { GameHost } from "@/activities/game";
import type { Actor } from "@/lib/game-kit/actor";
import { style } from "@/lib/game-kit/dom";
import { buzz } from "@/lib/game-kit/haptic";
import { Play } from "@/lib/game-kit/play";
import { say, tallyLine } from "@/lib/game-words";

import { SNOWMEN } from "../goal";
import { SnowAngel } from "./angel";
import type { SoundKey } from "./assets";
import { BUNDLE, MODELS, SOUNDS } from "./assets";
import { Chase } from "./camera";
import { Ending, ENDING } from "./ending";
import { Ground } from "./ground";
import { Flight } from "./flight";
import { showDemo } from "./guide";
import { Hero } from "./hero";
import { Stick } from "./hud";
import { distance } from "./math";
import { DogView, SweeperView } from "./movers";
import { Pull } from "./pull";
import type { Happening } from "./rules";
import { Round } from "./rules";
import { Scenery } from "./scenery";
import { Sky } from "./sky";
import { Snowball, snowMaterial, SUNK } from "./snowball";
import { Snowmen } from "./snowmen";
import { Marks } from "./target";
import { Trail } from "./trail";
import { wearShape } from "./wears";

// 눈 온 김에: 판정(rules)을 돌리고, 일어난 일을 눈덩이·사람·마당·소리로 옮긴다

/** 발에서 판정 글자까지의 높이(m) */
const HEAD = 2.5;
const LONGEST_STEP = 1 / 50;
const WHITE = ["#ffffff", "#dfeaff", "#ffffff"],
  PARTY = ["#caf15e", "#ffffff", "#ff8fb8", "#7fe0ff"];
/** 게임 */
export class Game extends Play<SoundKey> {
  private round = new Round(Math.random);
  private hero: Hero | null = null;
  private readonly snow = snowMaterial();
  private readonly ground = new Ground();
  private readonly scenery = new Scenery(this.toy);
  private readonly men = new Snowmen(this.toy, this.snow);
  private readonly dog = new DogView(this.toy);
  private readonly sweeper = new SweeperView(this.toy);
  private ball = new Snowball(this.toy, this.snow);
  private readonly flight = new Flight();
  private readonly marks = new Marks();
  private readonly trail = new Trail(this.bits, (pitch) => this.sounds.play("rustle", pitch));
  private readonly angel = new SnowAngel();
  private readonly sky = new Sky(this.sun, this.air);
  private readonly chase = new Chase(this.camera);
  private readonly ending = new Ending();
  private readonly stick: Stick;
  private readonly pull: Pull;
  private readonly guide = this.hand();

  constructor(canvas: HTMLCanvasElement, host: GameHost) {
    super(canvas, host, {
      id: "snowball",
      bundle: BUNDLE,
      models: MODELS,
      sounds: SOUNDS,
      tip: rollTip(),
      showAt: ENDING,
      skipAt: 1.2,
    });
    this.stick = new Stick(this.frame.root);
    this.pull = new Pull(canvas, this.stick);
    const { guide } = this;
    style(guide, { left: "0", top: "0", bottom: "auto", marginLeft: "0" });
    // 손은 늘 고리 위에 온다
    this.frame.root.append(guide);
    const icon = document.createElement("img");
    icon.src = "/events/snowball/goal.svg";
    icon.alt = "";
    style(icon, { width: "26px", height: "26px" });
    this.frame.pill.prepend(icon);
    this.openProbe();
  }

  override stop() {
    super.stop();
    this.scenery.dispose();
    this.men.dispose();
    this.snow.dispose();
    this.angel.dispose();
    this.marks.dispose();
  }

  protected build(actor: Actor) {
    this.hero = new Hero(actor);
    this.scene.background = this.sky.color;
    this.scene.fog = new THREE.Fog("#ffffff", 18, 34);
    this.scene.add(
      this.ground.mesh,
      this.scenery.root,
      this.men.root,
      this.dog.root,
      this.sweeper.root,
      this.ball.root,
      this.angel.mesh,
      this.marks.root,
      this.sky.flakes,
    );
    this.shade(9, 10, 34);
  }

  protected fit(aspect: number) {
    this.camera.fov = aspect > 1 ? 40 : 50;
  }

  protected reset() {
    this.round = new Round(Math.random);
    const { town, field } = this.round;
    this.flight.land()?.root.removeFromParent();
    // 끝 장면이 감추고 줄여 놓은 눈덩이를 되살린다
    this.ball.bare();
    this.ball.root.visible = true;
    this.settle(this.round.ball.r);
    this.scene.add(this.ball.root);
    this.ground.lay(town, field);
    this.scenery.lay(town);
    this.men.lay(town);
    this.hero?.reset();
    this.pull.drop();
    this.trail.reset();
    this.marks.reset(this.round.wish.r);
    this.angel.wipe();
    this.frame.tip.textContent = rollTip();
    this.showCount();
    this.sky.update(1, 0, 0, town.start.x, town.start.z);
    this.chase.snap(this.round);
    this.guide.style.display = "block";
  }

  protected override press(e: PointerEvent) {
    this.pull.press(e);
  }

  protected override move(e: PointerEvent) {
    if (this.pull.move(e)) this.first();
  }

  protected override release(e: PointerEvent) {
    this.pull.release(e);
  }

  protected override key(name: string, isDown: boolean): boolean {
    const isMine = this.pull.key(name, isDown);
    if (isMine && isDown) this.first();
    return isMine;
  }

  protected override blur() {
    this.pull.drop();
  }

  protected step(dt: number, time: number) {
    const { round, rested, hero } = this,
      { ball } = round,
      oldX = ball.x,
      oldZ = ball.z,
      isOver = rested >= 0;
    if (this.isStarted && !isOver) this.advance(dt);
    if (isOver) this.rest(rested, dt);
    else if (round.leap) this.flight.update(round, this.men, this.ball, hero);
    else {
      const { x, z, r, vx, vz } = ball,
        movedX = x - oldX,
        movedZ = z - oldZ,
        y = r * 2 - SUNK;
      this.ball.roll(movedX, movedZ);
      this.settle(r);
      hero?.ride(dt, time, { x, y, z, r, vx, vz });
      this.trail.update(dt, round);
      this.chase.follow(dt, round, this.isStarted);
    }
    const near = isOver ? this.ending.to.z : ball.z,
      isShown = !isOver && !round.leap,
      { look } = this.chase;
    this.ground.update(dt, near);
    this.scenery.update(dt, time, isOver);
    this.men.update(dt, time, round, isOver, this.camera);
    this.dog.update(dt, time, round.dog);
    this.sweeper.update(time, round.sweeper);
    // 끝 장면에는 강아지도 눈 치우는 사람도 끼어들지 않는다
    this.dog.root.visible = !isOver && round.stage >= SNOWMEN - 1;
    if (isOver) this.sweeper.root.visible = false;
    if (this.marks.update(dt, time, round, isShown, this.camera)) this.fits();
    this.sky.update(dt, time, round.stage, look.x, look.z);
    if (this.scene.fog) this.scene.fog.color.copy(this.sky.color);
    if (!this.isStarted) this.demo(time);
  }

  /* ─── 내부 ─────────────────────────── */

  // 첫 손짓: 시계를 켜고 안내를 거둔다
  private first() {
    if (this.isStarted) return;
    this.begin();
    this.guide.style.display = "none";
    this.frame.showTip(false);
  }

  // 판정을 잘게 나눠 돌린다(느린 장에도 눈덩이가 자리를 건너뛰지 않게)
  private advance(dt: number) {
    const { want } = this.pull;
    let left = dt;
    while (left > 1e-4 && this.rested < 0) {
      const slice = Math.min(LONGEST_STEP, left);
      left -= slice;
      for (const event of this.round.step(slice, want.x, want.z)) this.react(event);
    }
  }

  // 지금 굴리는 눈덩이를 판정의 자리에, 반지름 r 로 땅에 얹는다
  private settle(r: number) {
    const { x, z } = this.round.ball,
      y = r - SUNK;
    this.ball.put(x, y, z, r);
  }

  private react(event: Happening) {
    const { sounds, hero, round } = this,
      { ball, dog, sweeper, site } = round;
    if (event.type === "take") {
      const { wear } = event,
        mesh = wearShape(wear.kind, this.toy),
        dx = wear.x - ball.x,
        dz = wear.z - ball.z;
      this.ball.stick(mesh, dx, dz);
      sounds.play("snap", 1.15);
      buzz(10);
      hero?.hop(0.16);
      this.bits.burst([wear.x, 0.3, wear.z], 14, PARTY, 2.2);
    } else if (event.type === "bump") {
      const pitch = 1.3 - event.power * 0.3;
      sounds.play("bonk", pitch);
      this.lean(event.x, event.z, 0.4);
      this.bits.burst([event.x, 0.4, event.z], 5, WHITE, 1.2);
    } else if (event.type === "over") {
      sounds.play("oops");
      buzz([24, 30, 24]);
      hero?.knock(0, 1, 0.5);
      this.callBeside("TOO BIG");
    } else if (event.type === "wrong") {
      const word = event.isBig ? "TOO BIG" : "TOO SMALL";
      sounds.play("bonk", 0.8);
      sounds.play("oops", 1.2);
      buzz([24, 30, 24]);
      this.shake(0.8);
      this.lean(site.x, site.z, 1);
      this.callBeside(word);
    } else if (event.type === "dig") {
      sounds.play("bark", 1.1);
      this.call("!", dog.x, 1.2, dog.z);
    } else if (event.type === "yelp") {
      sounds.play("bark", 1.5);
      this.bits.burst([dog.x, 0.4, dog.z], 6, WHITE, 1.4);
    } else if (event.type === "sweep") {
      sounds.play("whoosh", 0.7);
      this.call("!", sweeper.x, 1.9, sweeper.z);
    } else if (event.type === "place") this.launch(event.isExact);
    else if (event.type === "land") this.land(event.site, event.isDone);
    else this.finale();
  }

  // 자리에 닿았다: 굴려 온 눈덩이는 올라가고 사람은 새 눈덩이로 뛴다
  private launch(isExact: boolean) {
    this.flight.start(this.round, this.ball, isExact);
    this.ball = new Snowball(this.toy, this.snow);
    this.settle(0.01);
    this.scene.add(this.ball.root);
    this.sounds.play("whoosh");
  }

  // 쿵 하고 얹혔다. 머리까지 얹혔으면 눈사람이 주워 온 것을 걸치고 선다
  private land(at: number, isDone: boolean) {
    const { round } = this,
      landed = this.flight.land();
    if (!landed) return;
    const sizes = round.built[at],
      r = sizes[sizes.length - 1],
      site = round.town.sites[at],
      high = this.men.seat(at, r),
      front = site.z + r,
      { ball } = round,
      // 새 눈덩이에 내려선 사람의 머리 위에
      over = ball.r * 2 + HEAD,
      word = this.flight.isExact ? "PERFECT" : "NICE";
    this.men.put(at, landed, r, round.worn[at]);
    this.sounds.play("plop", 0.8);
    buzz([14, 24, 14]);
    this.shake(0.7);
    this.bits.burst([site.x, high, front], 22, WHITE, 2.6);
    this.hero?.hop(0.12);
    this.hero?.knock(0.3, 0.2, 0.3);
    this.showCount();
    this.marks.reset(round.wish.r);
    this.call(word, ball.x, over, ball.z, true);
    if (!isDone) return;
    const top = high + r;
    this.sounds.play("ding");
    this.bits.burst([site.x, top, site.z], 26, PARTY, 3.6);
  }

  // 까닭을 눈덩이 옆에 띄운다: 자리의 반대쪽에
  private callBeside(word: string) {
    const { ball, site } = this.round,
      side = site.x > ball.x ? -1 : 1,
      x = ball.x + side * (ball.r + 0.85);
    this.call(word, x, ball.r, ball.z);
  }

  // 크기가 맞았다: 이제 자리로 간다
  private fits() {
    const { ball } = this.round,
      over = ball.r * 2 + HEAD;
    this.sounds.play("combo");
    buzz(12);
    this.call("GO!", ball.x, over, ball.z);
  }

  private lean(x: number, z: number, power: number) {
    const { ball } = this.round,
      far = distance(ball, { x, z }) || 1,
      wayX = (x - ball.x) / far,
      wayZ = (z - ball.z) / far;
    this.hero?.knock(wayX, wayZ, power);
  }

  private finale() {
    const { misses } = this.round,
      note = tallyLine({ misses });
    this.sounds.play("win");
    buzz([20, 40, 30]);
    this.pull.drop();
    this.frame.showTip(false);
    this.ending.plan(this.round);
    this.clear(note);
  }

  private rest(rested: number, dt: number) {
    const { round, ending, hero, ball, men, angel, bits } = this,
      onFlop = () => {
        this.sounds.play("plop", 0.6);
        this.shake(0.6);
      },
      cast = { hero, ball, men, angel, bits, onFlop },
      focus = ending.focus(rested);
    ending.play(cast, round, rested, dt);
    // 누울 자리에 새 눈이 덮여 자국이 또렷하다
    round.field.cover(ending.to, 2.6, dt);
    if (ending.isOn(rested)) this.chase.rest(dt, focus);
  }

  private showCount() {
    const count = Math.min(SNOWMEN, this.round.stage);
    this.setTally(`${count}/${SNOWMEN}`);
  }

  // 첫 시범: 손을 대면 거둔다
  private demo(time: number) {
    const { guide, round, canvas, camera } = this,
      { isDown } = this.pull;
    guide.style.display = isDown ? "none" : "block";
    if (!isDown) showDemo({ hand: guide, stick: this.stick, canvas, camera }, time, round);
  }

  // 개발 빌드의 시험 창구: 지금 판을 읽고, 손 모형이 끌 쪽을 알려 준다(판을 바꾸지 않는다)
  private openProbe() {
    // 운영 묶음에는 손 모형이 실리지 않는다
    if (process.env.NODE_ENV === "production") return;
    void import("./testing").then(({ Hand, SKILLS }) => {
      const hand = new Hand(SKILLS.good, Math.random),
        steer = (dt: number) => hand.steer(this.round, dt),
        read = () => ({ round: this.round, rested: this.rested, steer });
      Object.assign(window, { __snowball: read });
    });
  }
}

/* ─── 내부 ─────────────────────────── */

function rollTip(): string {
  return say({
    ko: "흰 눈 위로 끌어 굴려 테만큼 키워요",
    en: "Drag over white snow to grow into the ring",
    ja: "白い雪の上を転がして輪の大きさに",
  });
}
