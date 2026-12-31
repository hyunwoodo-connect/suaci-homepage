import * as THREE from "three";

import type { GameHost, RunningGame } from "@/activities/game";
import { Bits } from "@/lib/game-kit/bits";
import { buzz } from "@/lib/game-kit/haptic";
import type { Actor } from "@/lib/game-kit/actor";
import { fetchCast } from "@/lib/game-kit/fetch";
import { recordSeconds } from "@/lib/game-kit/frame";
import { isForButton, isOnTop } from "@/lib/game-kit/input";
import { Sounds } from "@/lib/game-kit/sound";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";
import { recordLine, recordText } from "@/lib/game-labels";
import { tallyLine } from "@/lib/game-words";

import { FLOORS } from "../goal";
import { BUNDLE, MODELS, SOUNDS } from "./assets";
import { Drag } from "./drag";
import { Hero, LAID } from "./hero";
import { Hud } from "./hud";
import type { Happening, StepKind } from "./rules";
import { BODY, Climb, floorOf, HALF, HANG, HOME_Y, stepX } from "./rules";
import { Stage } from "./stage";
import { Steps } from "./steps";

// 엘리베이터 고장: 규칙(rules)을 돌리고 무대·몸·소리로 보여 준다

/** 한 번에 셈하는 시간(초) — 화면이 밀려도 디딜 것을 지나치지 않는다 */
const TICK = 1 / 120;
/** 손가락 1px 이 몸을 움직이는 정도(화면의 1px 에 대한 배수) · 방향키로 가는 빠르기(m/s) */
const GAIN = 1.35,
  KEY_RUN = 3.4;
/** 벽에서 떨어진 거리(m): 디딜 때 · 떠 있을 때. 앞으로 나와서 위의 것을 지나친다 */
const NEAR = 0.6,
  FAR = 1.06,
  /** 앞뒤로 옮기는 빠르기(m/s) · 디딜 것 위 이만큼(m)부터 안으로 든다 */
  SHIFT = 10,
  REACH_IN = 0.7;
/** 끝: 누운 뒤 끝 화면까지 · 끝 화면에서 틀에 넘기기까지(초) */
const SHOW_AT = LAID + 3.2,
  FINISH_AT = SHOW_AT + 2.2;
/** 고양이: 기다리는 자리 · 다가와 앉는 자리 · 앉는 높이 · 크기(m) */
const CAT = { from: -1.05, to: -0.5, z: 0.42, size: 0.8 } as const;
/** 판이 바뀔 때 뜨는 말 */
const CALLS: Record<number, string> = { 2: "WIND!", 3: "LAST 10F!" };
/** 콤보가 이어질수록 높아지는 음 */
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16];
const FLUFF: Record<StepKind, readonly string[]> = {
  quilt: ["#ffffff", "#ffe3ec"],
  unit: ["#dfe6ec", "#ffffff"],
  towel: ["#ffffff", "#ffe9b8"],
  lift: ["#bfe6ff", "#ffffff"],
  spring: ["#ffffff", "#ffb7cd"],
  ledge: ["#ffe9c9", "#ffffff"],
  home: ["#ffffff", "#caf15e"],
};

/** 게임 하나 */
export class Game implements RunningGame {
  private readonly stage: Stage;
  private readonly steps = new Steps();
  private readonly bits = new Bits();
  private readonly sounds = new Sounds(SOUNDS);
  private readonly hud: Hud;
  private readonly sizer: ResizeObserver;
  private climb = new Climb(Math.random);
  private hero: Hero | null = null;
  private cast: Actor | null = null;
  private cat: THREE.Group | null = null;
  /** 고양이의 원점에서 엉덩이까지(m) */
  private catSeat = 0;
  private raf = 0;
  private last = 0;
  private spare = 0;
  private stopped = false;
  private isGoalOn = true;
  private startedAt: number | null = null;
  private readonly drag = new Drag(HALF);
  private aim = 0;
  private keys = 0;
  private z = NEAR;
  private rested = -1;
  private standing = 0;
  private gust = 0;
  private result: { note: string; title: string; extra: string } | null = null;
  private isEndingShown = false;
  private isFinished = false;
  private readonly spot = new THREE.Vector3();

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly host: GameHost,
  ) {
    this.stage = new Stage(canvas);
    this.stage.scene.add(this.steps.root, this.bits.mesh);
    const parent = canvas.parentElement ?? document.body;
    this.hud = new Hud(parent, this.sounds.isMuted, {
      onLeave: () => host.onLeave(),
      onMute: (isMuted) => this.sounds.setMuted(isMuted),
    });
    canvas.addEventListener("pointerdown", this.onDown);
    window.addEventListener("pointermove", this.onMove);
    window.addEventListener("pointerup", this.onUp);
    window.addEventListener("pointercancel", this.onUp);
    window.addEventListener("keydown", this.onKey);
    window.addEventListener("keyup", this.onKey);
    window.addEventListener("blur", this.dropKeys);
    this.sizer = new ResizeObserver(() => this.stage.resize());
    this.sizer.observe(canvas);
    // 개발 빌드에서만: 자동 손이 판을 읽는다
    if (process.env.NODE_ENV !== "production")
      Object.assign(window, {
        __noLift: () => ({
          climb: this.climb,
          aim: this.aim,
          perMeter: this.pxPerMeter,
          z: this.z,
        }),
      });
  }

  /** 아바타를 받아 첫 화면을 세운다 */
  async open() {
    try {
      const actor = await fetchCast({
        bundle: BUNDLE,
        models: MODELS,
        locks: () => this.host.locks(),
        onProp: (_key, scene) => this.seatCat(scene),
        onProgress: (ratio) => this.host.onProgress(ratio),
        isStopped: () => this.stopped,
      });
      if (!actor) return;
      this.cast = actor;
      this.hero = new Hero(actor);
      this.stage.scene.add(actor.root);
      this.restart();
      this.last = performance.now();
      this.raf = requestAnimationFrame(this.tick);
      this.host.onProgress(1);
    } catch (err) {
      console.error("no-lift", err);
      if (!this.stopped) this.host.onFail();
    }
  }

  playAgain() {
    this.isGoalOn = true;
    this.restart();
  }

  keepPlaying() {
    this.isGoalOn = false;
    this.restart();
  }

  stop() {
    this.stopped = true;
    cancelAnimationFrame(this.raf);
    this.sizer.disconnect();
    this.canvas.removeEventListener("pointerdown", this.onDown);
    window.removeEventListener("pointermove", this.onMove);
    window.removeEventListener("pointerup", this.onUp);
    window.removeEventListener("pointercancel", this.onUp);
    window.removeEventListener("keydown", this.onKey);
    window.removeEventListener("keyup", this.onKey);
    window.removeEventListener("blur", this.dropKeys);
    this.sounds.dispose();
    this.cast?.dispose();
    this.hud.frame.dispose();
    this.steps.dispose();
    this.bits.dispose();
    this.stage.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  private get pxPerMeter(): number {
    return 1 / (this.stage.metersPerPixel * GAIN);
  }

  private seatCat(scene: THREE.Group) {
    if (this.stopped) return;
    this.cat = scene;
    scene.scale.setScalar(CAT.size);
    const { min } = new THREE.Box3().setFromObject(scene);
    this.catSeat = -min.y;
    scene.position.z = CAT.z;
    scene.rotation.y = 0.3;
    this.stage.adopt(scene);
  }

  private restart() {
    this.hud.frame.clear();
    this.climb = new Climb(Math.random);
    this.steps.lay(this.climb.steps);
    this.hero?.reset();
    this.stage.jumpTo(0);
    this.startedAt = null;
    this.drag.reset();
    this.dropKeys();
    this.aim = 0;
    this.z = NEAR;
    this.rested = -1;
    this.standing = 0;
    this.spare = 0;
    this.result = null;
    this.isEndingShown = false;
    this.isFinished = false;
    const start = this.isGoalOn ? 0 : null;
    this.hud.frame.setClock(start);
    this.hud.setFloor(start);
    this.hud.showGuide(true);
  }

  private readonly onDown = (e: PointerEvent) => {
    if (!isOnTop(this.canvas)) return;
    if (this.rested >= 0) return this.skip();
    this.drag.down(e.pointerId, e.clientX, this.climb.x);
  };

  private readonly onMove = (e: PointerEvent) => {
    const aim = this.drag.move(e.pointerId, e.clientX, this.pxPerMeter);
    if (aim === null) return;
    this.aim = aim;
    this.begin();
  };

  private readonly onUp = (e: PointerEvent) => {
    this.drag.up(e.pointerId);
  };

  private readonly dropKeys = () => {
    this.keys = 0;
  };

  private readonly onKey = (e: KeyboardEvent) => {
    const side = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
    if (side === 0) return;
    if (e.type === "keyup") {
      if (this.keys !== side) return;
      this.keys = 0;
      this.aim = this.climb.x;
      return;
    }
    if (!isOnTop(this.canvas) || isForButton(e)) return;
    e.preventDefault();
    this.keys = side;
    this.drag.isOn = true;
    this.begin();
  };

  // 첫 손짓: 시계를 켠다
  private begin() {
    if (this.startedAt !== null || this.rested >= 0) return;
    this.startedAt = performance.now();
    this.hud.showGuide(false);
    if (this.isGoalOn) this.host.onRound();
  }

  private readonly tick = (now: number) => {
    this.raf = requestAnimationFrame(this.tick);
    const passed = (now - this.last) / 1000,
      dt = Math.min(0.1, passed);
    this.last = now;
    const { climb } = this;
    const before = climb.x;
    // 화면이 오래 멈췄으면 그만큼은 셈하지 않는다(시계는 벽시계라 이득이 없다)
    this.spare += dt;
    while (this.spare >= TICK) {
      this.spare -= TICK;
      if (this.keys !== 0) {
        const pushed = climb.x + this.keys * KEY_RUN * 0.1;
        this.aim = THREE.MathUtils.clamp(pushed, -HALF, HALF);
      }
      const push = climb.wind * TICK;
      this.blow(push);
      const events = climb.advance(TICK, this.aim);
      for (const event of events) this.react(event);
    }
    if (this.rested >= 0) this.finish(dt);
    const run = (climb.x - before) / Math.max(dt, 0.001),
      time = now / 1000;
    this.draw(dt, time, run);
  };

  // 바람이 가려는 자리를 민다 — 가만히 있으면 흘러가고, 맞서 끌면 버틴다
  private blow(push: number) {
    if (push === 0) return;
    const wanted = this.aim + push,
      aim = THREE.MathUtils.clamp(wanted, -HALF, HALF),
      moved = aim - this.aim;
    this.drag.push(moved);
    this.aim = aim;
  }

  private react(event: Happening) {
    const { climb, sounds, stage } = this;
    if (event.type === "miss") {
      sounds.play("slip");
      stage.bump(0.8);
      this.hero?.slip();
      this.popOver("MISS", true);
      return;
    }
    if (event.type === "stage") {
      const word = CALLS[event.stage];
      if (!word) return;
      sounds.play("wind");
      this.popOver(word, true);
      return;
    }
    if (event.type === "home") return this.arrive();
    const step = climb.steps[event.step];
    this.standing = event.step;
    this.steps.press(event.step, event.drop);
    const isHigh = step.kind === "spring";
    this.hero?.land(event.drop, isHigh, event.isPerfect);
    const spot = [climb.x, climb.y + 0.05, NEAR + 0.3] as const;
    this.bits.burst(spot, 7, FLUFF[step.kind], 1.7);
    if (step.kind === "spring") sounds.play("whoosh");
    if (step.kind === "towel") sounds.play("rustle");
    if (!event.isPerfect) {
      const pitch = 0.9 + Math.random() * 0.2;
      sounds.play("plop", pitch);
      return;
    }
    const at = Math.min(event.combo, SCALE.length) - 1,
      rate = 2 ** (SCALE[at] / 12) * 0.8;
    sounds.play("snap", rate);
    this.bits.burst(spot, 12, ["#caf15e", "#ffffff", "#ffd23f"], 3);
    buzz(12);
    const word = event.combo > 1 ? `PERFECT ×${event.combo}` : "PERFECT!";
    this.popOver(word);
  }

  // 몸 옆에 판정을 띄운다: 보통은 발밑에서 몸을 따라 오르고, 큰 것은 머리 높이의 넓은 쪽
  private popOver(text: string, isLoud = false) {
    const { x, y } = this.climb,
      side = x > 0 ? x - 1.1 : x + 1.1,
      high = isLoud ? y + 1 : y + 0.1;
    const across = isLoud ? side : x;
    this.spot.set(across, high, NEAR);
    const at = this.stage.project(this.spot);
    this.hud.pop(text, at, isLoud);
  }

  // 우리 집: 시계를 멈추고 기록을 알린다
  private arrive() {
    const { climb, host, sounds } = this;
    this.rested = 0;
    this.hero?.arrive(climb.x);
    const top = climb.steps.length - 1;
    this.standing = top;
    this.steps.press(top, 3);
    this.hero?.land(3, false, false);
    sounds.play("win");
    const spot = [climb.x, climb.y + 0.2, 1] as const;
    this.bits.burst(spot, 40, ["#caf15e", "#ffffff", "#ffd23f", "#ff8fa8"], 4);
    buzz([20, 40, 30]);
    if (!this.isGoalOn) return;
    const started = this.startedAt ?? performance.now(),
      passed = performance.now() - started,
      seconds = recordSeconds(passed),
      before = host.best(),
      note = tallyLine({ misses: climb.misses, combo: climb.bestCombo });
    this.result = { note, title: recordText(seconds), extra: recordLine(seconds, before) ?? "" };
    this.hud.frame.setClock(seconds);
    this.hud.setFloor(FLOORS);
    host.onClear({ seconds, note });
  }

  // 침대에 벌렁: 매트리스가 출렁이고 솜이 날린다
  private flop() {
    const top = this.climb.steps.length - 1,
      spot = [0.3, HOME_Y + 0.15, 0.6] as const;
    this.steps.press(top, 5);
    this.bits.burst(spot, 22, FLUFF.home, 2.4);
    this.stage.bump(0.5);
    this.sounds.play("plop", 0.6);
  }

  // 누워 쉬다가 끝 화면을 띄우고 틀에 넘긴다
  private finish(dt: number) {
    const before = this.rested;
    this.rested += dt;
    if (before < LAID && this.rested >= LAID) this.flop();
    if (!this.result) {
      // 목표 없이 놀 때는 쉬었다가 다시 아래에서 시작한다
      if (this.rested > SHOW_AT + 1) this.restart();
      return;
    }
    if (this.rested >= SHOW_AT && !this.isEndingShown) {
      this.isEndingShown = true;
      const { note, title, extra } = this.result;
      this.hud.frame.showEnding(note, title, 52, extra);
    }
    if (this.rested >= FINISH_AT && !this.isFinished) {
      this.isFinished = true;
      this.host.onFinished();
    }
  }

  // 급한 손은 끝 장면을 넘긴다 — 깬 직후의 손에는 넘어가지 않는다
  private skip() {
    if (!this.result || this.rested < LAID + 0.3 || this.isEndingShown) return;
    this.rested = SHOW_AT;
  }

  private draw(dt: number, time: number, run: number) {
    const { climb, stage } = this,
      isResting = this.rested >= 0;
    this.slide(dt);
    const isDown = climb.y - climb.steps[this.standing].y < 0.05,
      sag = isDown ? this.steps.sagOf(this.standing) : 0;
    this.hero?.update({
      x: climb.x,
      y: climb.y + sag,
      z: this.z,
      vy: climb.vy,
      run,
      dt,
      time,
      wind: climb.wind,
      rested: this.rested,
    });
    this.steps.update(climb, dt);
    this.wind(dt);
    this.bits.update(dt);
    this.snuggle(time);
    stage.follow(climb.y, dt, time, this.rested > 0.4);
    if (this.isGoalOn && !isResting) {
      const floor = floorOf(climb.y);
      this.hud.setFloor(floor);
      if (this.startedAt !== null) {
        const passed = performance.now() - this.startedAt;
        const seconds = recordSeconds(passed);
        this.hud.frame.setClock(seconds);
      }
    }
    stage.render();
  }

  // 떠 있을 때는 앞으로 나와 위의 것을 지나치고, 디딜 것 위로 내려올 때 안으로 든다
  private slide(dt: number) {
    const { climb } = this,
      isLanding =
        climb.isHome ||
        (climb.vy < 0 &&
          climb.steps.some((step, i) => {
            const above = climb.y - step.y,
              middle = stepX(step, climb.time),
              away = climb.x - middle,
              off = Math.abs(away);
            return above >= -0.02 && above < REACH_IN && off < step.half + 0.1 && climb.isThere(i);
          })),
      wanted = isLanding && !this.isUnder() ? NEAR : FAR,
      // 솟을 때는 머리가 위의 것에 닿기 전에 얼른 나온다
      reach = (wanted === FAR ? SHIFT * 2 : SHIFT) * dt,
      left = wanted - this.z,
      moved = THREE.MathUtils.clamp(left, -reach, reach);
    this.z += moved;
  }

  // 몸의 키 안에 걸치는 것이 있나 — 있으면 안으로 들지 않고 그 앞을 지난다
  private isUnder(): boolean {
    const { climb } = this;
    return climb.steps.some((step, i) => {
      const up = step.y - climb.y,
        middle = stepX(step, climb.time),
        away = climb.x - middle,
        off = Math.abs(away);
      return up > 0.06 && up - HANG < BODY && off < step.half + 0.3 && climb.isThere(i);
    });
  }

  // 고양이: 침대 발치에서 기다리다, 누우면 옆구리로 두 번 폴짝 다가와 숨을 쉰다
  private snuggle(time: number) {
    const { cat, rested } = this,
      top = this.climb.steps.length - 1;
    if (!cat) return;
    const along = (rested - LAID - 0.1) / 0.9,
      share = THREE.MathUtils.clamp(along, 0, 1),
      hopPhase = share * Math.PI * 2,
      hops = Math.sin(hopPhase),
      breathPhase = time * 2.6,
      breath = Math.sin(breathPhase) * 0.025;
    cat.position.x = THREE.MathUtils.lerp(CAT.from, CAT.to, share);
    const sag = this.steps.sagOf(top);
    cat.position.y = HOME_Y + sag + this.catSeat + Math.abs(hops) * 0.2;
    cat.scale.y = CAT.size * (1 + breath);
  }

  private wind(dt: number) {
    const { wind } = this.climb;
    if (REDUCED_MOTION || Math.abs(wind) < 0.05) return;
    this.gust += dt * Math.abs(wind) * 60;
    while (this.gust >= 1) {
      this.gust -= 1;
      this.bits.blow(this.climb.y, wind);
    }
  }
}
