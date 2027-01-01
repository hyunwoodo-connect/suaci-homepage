import * as THREE from "three";

import type { GameHost } from "@/activities/game";
import type { Actor } from "@/lib/game-kit/actor";
import { style } from "@/lib/game-kit/dom";
import { buzz } from "@/lib/game-kit/haptic";
import { isOnTop } from "@/lib/game-kit/input";
import { clamp } from "@/lib/game-kit/maths";
import { Play } from "@/lib/game-kit/play";
import { seeded } from "@/lib/game-kit/random";
import { say, tallyLine } from "@/lib/game-words";

import { TARGET } from "../goal";
import { Aim } from "./aim";
import type { SoundKey } from "./assets";
import { BUNDLE, MODELS, SOUNDS } from "./assets";
import { Lens } from "./camera";
import { Den, LAID } from "./den";
import type { Sunk } from "./effects";
import { Effects } from "./effects";
import { Flight, PLUNGE } from "./flight";
import { BALL } from "./ground";
import { Guide } from "./guide";
import { Hero } from "./hero";
import { Holes } from "./holes";
import { PLOP } from "./island";
import { pace, QUARTER } from "./measure";
import { Pond } from "./pond";
import type { Shot } from "./pull";
import { Pull } from "./pull";
import { TICK } from "./roll";
import type { Happening } from "./rules";
import { Links, TIMES } from "./rules";
import { squeezeOf } from "./squeeze";

// 오늘은 내가 공: 당긴 손(pull)을 규칙(rules)에 넘기고, 일어난 일을 공·코스·소리로 옮긴다

/** 공 그림자의 반지름(m) */
const SHADE = BALL * 0.92;
/** 마지막 홀의 차례 */
const LAST = TARGET - 1;
/** 보는 자리에서 해까지 */
const SUN = new THREE.Vector3(-4, 13, 5);
/** 해의 빛깔: 한낮 · 노을 */
const NOON = new THREE.Color("#fff2de"),
  SUNSET = new THREE.Color("#ffb27a");
/** 구멍 속으로 들어가 굴이 열리는 때(초) */
const DIVE = 0.62;

const TIP = say({
  ko: "뒤로 당겼다 놓아요",
  en: "Pull back, then let go",
  ja: "うしろに引いて、はなす",
});

/** 게임 */
export class Game extends Play<SoundKey> {
  private links = new Links(Math.random);
  private seed = 1;
  private hero: Hero | null = null;
  private den: Den | null = null;
  private pond: Pond | null = null;
  private effects: Effects | null = null;
  private readonly holes = new Holes(this.scene, this.toy);
  private readonly lens = new Lens(this.camera, this.canvas);
  private readonly pull = new Pull(this.lens);
  private readonly guide: Guide;
  private readonly aim = new Aim();
  private readonly flight = new Flight();
  private readonly blob = new THREE.Mesh(
    new THREE.CircleGeometry(SHADE, 32).rotateX(-QUARTER),
    new THREE.MeshBasicMaterial({
      color: "#1f2d3a",
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    }),
  );
  /** 점선으로 보이는 샷: 시연·손·손 그림이 겨눈 것 */
  private shot: Shot | null = null;
  /** 규칙에 아직 안 넘긴 시간(초) */
  private spare = 0;
  /** 당긴 세기의 칸 */
  private notch = 0;
  /** 공의 자리: 지금 · 앞 장 */
  private readonly at = new THREE.Vector3();
  private readonly was = new THREE.Vector3();
  /** 물로 나간 공이 아직 물에 안 닿았나 */
  private isDry = false;
  /** 끝: 굴에 들어갔다 */
  private isSunk = false;
  /** 막판의 난간이 떨어졌나 · 노을이 든 정도(0..1) */
  private isDusk = false;
  private dusk = 0;
  /** 떨어진 난간이 물에 닿을 때까지 남은 시간(초, 없으면 -1) */
  private plop = -1;
  private probe: (() => object) | null = null;

  constructor(canvas: HTMLCanvasElement, host: GameHost) {
    super(canvas, host, {
      id: "tee-off",
      bundle: BUNDLE,
      models: MODELS,
      sounds: SOUNDS,
      tip: TIP,
      showAt: DIVE + LAID + 3,
      skipAt: DIVE + LAID + 0.3,
    });
    const hand = this.hand();
    this.guide = new Guide(hand, this.frame.tip, canvas, this.lens, this.pull);
    this.showFlag();
    this.openProbe();
  }

  override stop() {
    super.stop();
    this.closeProbe();
  }

  protected build(actor: Actor) {
    this.hero = new Hero(actor, this.toy);
    this.den = new Den(this.toy);
    this.pond = new Pond(this.toy);
    this.effects = new Effects({
      sounds: this.sounds,
      bits: this.bits,
      hero: this.hero,
      pond: this.pond,
      call: (text, x, y, z, isLoud) => this.call(text, x, y, z, isLoud),
      hush: () => this.hush(),
      shake: (power) => this.shake(power),
    });
    this.scene.add(this.hero.root, this.den.root, this.pond.root, this.aim.root, this.blob);
    this.air.groundColor.set("#ffe4d0");
    this.shade(7.5, 9, 30);
  }

  protected fit(aspect: number) {
    this.lens.fit(aspect);
    this.holes.face(this.lens.isWide);
    this.frameHole();
    this.lens.snap();
    style(this.frame.tip, { bottom: "calc(min(18px, 3dvh) + env(safe-area-inset-bottom))" });
  }

  protected reset() {
    const any = Math.random() * 2 ** 31;
    this.seed = Math.floor(any);
    const links = this.deal();
    this.holes.stage(links);
    this.lay();
    this.pull.drop();
    this.guide.reset();
  }

  protected override press(e: PointerEvent) {
    if (this.pull.isHeld) return;
    this.takeOver();
    this.pull.press(e);
    this.hero?.jolt(7);
    buzz(6);
  }

  protected override move(e: PointerEvent) {
    this.pull.move(e);
  }

  protected override release(e: PointerEvent) {
    const shot = this.pull.release(e, this.links);
    if (!shot || this.rested >= 0) return;
    if (shot === "tap") this.guide.onTap();
    else this.fire(shot);
  }

  protected override key(name: string, isDown: boolean, isRepeat: boolean): boolean {
    const turn = name === "ArrowLeft" ? -1 : name === "ArrowRight" ? 1 : 0,
      more = name === "ArrowUp" ? 1 : name === "ArrowDown" ? -1 : 0,
      isShot = name === " " || name === "Enter";
    if (!turn && !more && !isShot) return false;
    if (!isDown) return true;
    this.takeOver();
    this.pull.steer(turn, more);
    const shot = isShot && !isRepeat ? this.pull.fireKeyed() : null;
    if (shot) this.fire(shot);
    return true;
  }

  protected override blur() {
    this.pull.lose();
  }

  protected step(dt: number, time: number) {
    const { hero, pond, rested } = this;
    if (!hero || !pond) return;
    if (this.guide.isTeaching) {
      // 시작 화면이 덮고 있는 동안에는 기다린다
      if (isOnTop(this.canvas)) this.teach(dt);
    } else {
      if (this.isStarted && rested < 0) this.run(dt);
      this.shot = this.aimed(dt);
    }
    this.showAim(time);
    this.holes.update(this.links, hero.root.position, this.flight.small, dt, time);
    if (this.plop >= 0) this.awaitPlop(dt);
    this.darken(dt);
    pond.update(time, this.lens.eye.z);
    if (rested >= 0) this.close(rested, time);
    else this.ride(dt, time);
    this.look(dt);
  }

  /* ─── 내부 ─────────────────────────── */

  // 개발 빌드에서만: 자동 손이 판을 읽는다
  private openProbe() {
    if (process.env.NODE_ENV === "production") return;
    this.probe = () => ({
      links: this.links,
      hero: this.hero,
      rested: this.rested,
      isTeaching: this.guide.isTeaching,
      /** 그 샷을 하려면 손가락을 어디로 끌어야 하나(px) */
      drag: (angle: number, power: number) => this.pull.dragFor({ angle, power }, this.links),
      /** 평면의 자리 → 화면 px */
      screen: (x: number, y: number) => this.lens.onPage(x, y),
    });
    Object.assign(window, { __tee_off: this.probe });
  }

  // 새 판이 이미 제 것을 열었으면 그것은 두고 간다
  private closeProbe() {
    if (process.env.NODE_ENV === "production") return;
    if (Reflect.get(window, "__tee_off") === this.probe)
      Reflect.deleteProperty(window, "__tee_off");
  }

  // 위쪽 표시의 깃발: 시작 화면의 목표와 같은 그림이다
  private showFlag() {
    const flag = document.createElement("img");
    flag.src = "/events/tee-off/goal.svg";
    flag.alt = "";
    style(flag, { width: "22px", height: "22px" });
    this.frame.pill.prepend(flag);
  }

  /* ---- 판을 깔기 ---- */

  // 같은 씨앗은 늘 같은 판이다
  private deal(): Links {
    const rng = seeded(this.seed);
    this.links = new Links(rng);
    return this.links;
  }

  // 이 판의 첫 모습. 시연이 끝난 뒤에도 같은 판이라 섬은 그대로 두고 공과 시계만 되돌린다
  private lay() {
    const links = this.deal();
    this.holes.calm(links);
    this.hero?.reset();
    this.den?.close();
    this.isSunk = false;
    this.isDusk = false;
    this.dusk = 0;
    this.plop = -1;
    this.spare = 0;
    this.shot = null;
    this.notch = 0;
    this.light(false);
    this.setTally(`0/${TARGET}`);
    this.flight.place(links, this.offset, this.rested, this.was);
    this.frameHole();
    this.lens.snap();
  }

  // 연못의 한낮과, 등 하나 켜진 굴 속
  private light(isInside: boolean) {
    const sky = isInside ? "#3b2a55" : "#62c6e6";
    this.scene.background = new THREE.Color(sky);
    this.sun.intensity = isInside ? 1.1 : 2;
    this.sun.color.copy(NOON);
    this.air.intensity = isInside ? 1.25 : 2;
  }

  // 난간이 떨어진 막판에는 노을이 진다
  private darken(dt: number) {
    const wanted = this.isDusk ? 1 : 0,
      step = pace(2.2, dt);
    this.dusk += (wanted - this.dusk) * step;
    this.pond?.tint(this.dusk);
    if (this.rested < DIVE) this.sun.color.copy(NOON).lerp(SUNSET, this.dusk);
  }

  /* ---- 겨누고 치기 ---- */

  // 손이 닿으면 시연을 그만두고 첫 모습으로 돌아간다
  private takeOver() {
    if (this.guide.finish()) this.lay();
  }

  // 시연: 손이 아래로 끌고, 놓으면 공이 굴러 들어간다. 한 번 보여 주고 첫 모습으로 돌아간다
  private teach(dt: number) {
    const { links } = this,
      { shot, isFired } = this.guide.teach(dt, links);
    this.shot = isFired ? null : shot;
    if (shot && isFired)
      for (const event of links.shoot(shot.angle, shot.power)) this.react(event, true);
    if (links.strokes === 0) return;
    this.spare += dt;
    while (this.spare >= TICK) {
      this.spare -= TICK;
      for (const event of links.advance(TICK)) this.react(event, true);
      if (links.phase === "sink" && links.since > TIMES.sink - TICK * 2) return this.takeOver();
    }
  }

  private run(dt: number) {
    this.spare += dt;
    while (this.spare >= TICK && this.rested < 0) {
      this.spare -= TICK;
      for (const event of this.links.advance(TICK)) this.react(event);
    }
  }

  private fire({ angle, power }: Shot) {
    // 시계는 첫 샷부터 흐른다: 톡 눌러 보고 안내를 다시 보는 동안은 세지 않는다
    this.begin();
    this.guide.onShot();
    this.frame.showTip(false);
    for (const event of this.links.shoot(angle, power)) this.react(event);
  }

  // 지금 겨눈 샷. 쉬고 있으면 손 그림이 겨눈다
  private aimed(dt: number): Shot | null {
    const { links, rested } = this,
      isResting =
        links.phase === "rest" && !this.pull.isAiming && rested < 0 && isOnTop(this.canvas),
      hinted = this.guide.hint(dt, links, isResting);
    return rested < 0 ? (this.pull.pulled(links) ?? hinted) : null;
  }

  private showAim(time: number) {
    const { shot, links } = this,
      spot = shot ? links.restSpot() : null;
    if (!shot || !spot) return this.aim.hide();
    const dots = links.preview(shot.angle, shot.power);
    this.aim.show(dots, spot, shot.angle, shot.power, this.offset, time);
    // 늘어나는 느낌: 세기의 칸을 넘을 때마다 손끝에 톡
    const steps = shot.power * 6,
      notch = Math.floor(steps);
    if (notch > this.notch) buzz(5);
    this.notch = notch;
  }

  /* ---- 일어난 일 ---- */

  private react(event: Happening, isDemo = false) {
    const { hero, effects, links } = this;
    if (!hero || !effects) return;
    const { x, y } = links.ball,
      z = this.offset - y;
    if (event.type === "shot") return effects.putt(event.power, x, z, isDemo);
    if (isDemo) return;
    if (event.type === "bump") {
      const hitZ = this.offset - event.y;
      effects.bump(event.what, event.speed, event.x, hitZ);
    } else if (event.type === "paper") effects.rustle(x, z);
    else if (event.type === "lip") this.miss();
    else if (event.type === "back") effects.back();
    else if (event.type === "stamped") effects.stamp(x, z);
    else if (event.type === "drop") this.drop();
    else if (event.type === "arrive") this.arrive(event.hole);
    else if (event.type === "sink") this.sunk(event);
    else if (event.type === "clear") this.finale();
    else if (event.type === "stop" && event.isMiss) hero.reel(0.9);
    else if (event.type === "splash") {
      // 소리와 물방울은 물에 닿을 때(ride)
      this.flight.fall(links, this.offset);
      this.isDry = true;
    }
  }

  // 구멍을 넘었다. 글자는 공이 온 쪽에 띄운다: 앞으로 날아가는 몸을 덮지 않는다
  private miss() {
    const { vx, vy } = this.links.ball,
      fast = Math.hypot(vx, vy) || 1,
      [cupX, , cupZ] = this.holes.cupOf(this.links.hole),
      aside = cupX - (vx / fast) * 2.3,
      behind = cupZ + (vy / fast) * 2.3,
      inner = this.inward(aside, 0.5);
    this.effects?.close(inner, behind);
  }

  private sunk(sunk: Sunk) {
    const { hole } = this.links,
      [x, , z] = this.holes.cupOf(hole),
      inner = this.inward(x, 0.6);
    this.holes.at(hole).flag.celebrate(hole === LAST);
    this.effects?.sink(sunk, x, z, inner);
    this.setTally(`${hole + 1}/${TARGET}`);
  }

  // 구멍에서 튀어나와 다음 홀로 날아간다
  private arrive(hole: number) {
    const last = hole - 1,
      cup = this.holes.cupOf(last),
      [x, , z] = cup;
    this.flight.leave(cup);
    this.effects?.leap(hole, x, z);
    this.holes.arrive(hole);
    this.frameHole();
  }

  // 막판: 구멍 둘레의 난간이 물로 떨어지고 노을이 진다
  private drop() {
    const { ball, course, hole } = this.links,
      [cupX, cupY] = course.cup,
      // 글자는 공이 선 데를 비켜서 띄운다
      usual = cupY - 2.7,
      apart = ball.y - usual,
      shown = Math.abs(apart) < 2.4 ? ball.y - 3 : usual,
      middle = this.inward(cupX, 1),
      wordZ = this.offset - shown;
    this.holes.at(hole).drop();
    this.isDusk = true;
    this.plop = PLOP;
    this.effects?.rattle(middle, wordZ);
  }

  // 떨어진 난간이 물에 닿는 순간을 기다린다
  private awaitPlop(dt: number) {
    this.plop -= dt;
    if (this.plop >= 0) return;
    const { links, offset } = this,
      { floor, drops = [] } = links.courses[links.hole];
    const spots = drops.map((i): [number, number] => {
      const a = floor[i],
        b = floor[(i + 1) % floor.length],
        dx = b[0] - a[0],
        dy = b[1] - a[1],
        long = Math.hypot(dx, dy),
        x = (a[0] + b[0]) / 2 + (dy / long) * 0.8,
        y = (a[1] + b[1]) / 2 - (dx / long) * 0.8;
      return [x, offset - y];
    });
    this.effects?.plop(spots);
  }

  private finale() {
    const { misses, bestCombo } = this.links,
      tally = tallyLine({ misses, combo: bestCombo });
    this.effects?.win();
    this.frame.showTip(false);
    this.clear(tally);
  }

  /* ---- 장마다 ---- */

  private get offset(): number {
    return this.holes.offsetOf(this.links.hole);
  }

  // 글자가 화면 끝에 안 걸리게 x 를 홀의 가운데로 by 만큼 당긴다
  private inward(x: number, by: number): number {
    const { isWide, goal } = this.lens;
    return isWide ? x : x + (goal.x - x) * by;
  }

  private ride(dt: number, time: number) {
    const { hero, links, flight, at, was, shot } = this;
    if (!hero) return;
    const { phase, since } = links;
    flight.place(links, this.offset, this.rested, at);
    if (this.isDry && phase === "splash" && since >= PLUNGE) {
      const { x, z } = flight.sea,
        inner = this.inward(x, 0.5);
      this.isDry = false;
      this.effects?.splash(x, z, inner);
    }
    // 돌아오는 얼굴을 글자가 덮지 않는다
    if (phase === "splash" && since >= flight.leaving) this.hush();
    const isRolling = phase === "roll" || phase === "rest",
      dx = at.x - was.x,
      dz = at.z - was.z;
    hero.root.position.copy(at);
    hero.root.scale.setScalar(flight.small);
    if (isRolling || phase === "fly") hero.roll(dx, dz);
    was.copy(at);
    // 닿기만 해도 움츠린다
    const isBraced = phase === "rest" && (this.pull.isHeld || shot !== null),
      pull = isBraced ? (shot?.power ?? 0.05) + 0.05 : 0;
    hero.update(
      {
        speed: phase === "roll" ? links.speed : 0,
        pull,
        angle: shot?.angle ?? 0,
        front: this.front,
        isFlying: phase === "fly" || phase === "sink",
        ...squeezeOf(links),
      },
      dt,
      time,
    );
    this.blob.visible = isRolling || phase === "flat";
    this.blob.position.set(at.x, 0.02, at.z);
  }

  // 카메라가 있는 쪽
  private get front(): number {
    return this.lens.isWide ? QUARTER : 0;
  }

  // 끝: 구멍으로 빨려 들어가면 그 속이 쿠션 굴이다
  private close(rested: number, time: number) {
    const { hero, den } = this;
    if (!hero || !den) return;
    this.aim.hide();
    this.blob.visible = false;
    if (rested < DIVE) {
      this.flight.place(this.links, this.offset, rested, this.at);
      hero.root.position.copy(this.at);
      hero.root.scale.setScalar(this.flight.small);
      const dt = 1 / 60,
        roof = BALL * 2,
        { front } = this;
      return hero.update({ speed: 0, pull: 0, angle: 0, front, isFlying: true, roof }, dt, time);
    }
    if (!this.isSunk) this.enter(hero, den);
    this.holes.hide();
    if (this.pond) this.pond.root.visible = false;
    const inside = rested - DIVE,
      happened = den.update(hero, inside, time),
      { x, y, z } = den.root.position;
    if (happened === "land") this.effects?.land(x, y, z);
    if (happened === "open") this.effects?.open(x, y, z);
  }

  // 굴에 들어간다: 마지막 홀의 깃발이 이불이 된다
  private enter(hero: Hero, den: Den) {
    this.isSunk = true;
    hero.reset();
    const [x, , z] = this.holes.cupOf(LAST),
      { cloth } = this.holes.at(LAST).flag;
    den.root.position.set(x, -40, z);
    den.open(cloth);
    this.light(true);
  }

  private frameHole() {
    this.lens.frame(this.links.course, this.offset);
  }

  private look(dt: number) {
    const { lens, rested, links, den } = this,
      // 옆 물에 빠진 공을 돌아올 때까지 따라간다
      home = links.phase === "splash" ? links.restSpot() : null,
      strayed = home ? this.at.x - home.x : 0,
      aside = clamp(strayed, -1.6, 1.6);
    lens.follow(aside, dt);
    if (rested < 0) lens.keep(this.at, this.flight.small);
    const cup = this.holes.cupOf(LAST),
      dived = rested / DIVE,
      inside = rested - DIVE;
    let seen: THREE.Vector3;
    if (rested < 0) seen = lens.watch();
    else if (inside < 0 || !den) seen = lens.dive(cup, dived);
    else seen = lens.nest(den.root.position, inside);
    this.sun.target.position.copy(seen);
    this.sun.position.copy(seen).add(SUN);
  }
}
