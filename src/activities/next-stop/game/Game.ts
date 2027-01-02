import * as THREE from "three";

import type { GameHost } from "@/activities/game";
import type { Actor } from "@/lib/game-kit/actor";
import { add, isLyingPhone, isPcScreen, style } from "@/lib/game-kit/dom";
import { buzz } from "@/lib/game-kit/haptic";
import { Play } from "@/lib/game-kit/play";
import { drawTexture } from "@/lib/game-kit/solid";
import { LIME, REDUCED_MOTION } from "@/lib/game-kit/theme";
import { say, tallyLine } from "@/lib/game-words";

import { TRAINS } from "../goal";
import type { SoundKey } from "./assets";
import { BUNDLE, MODELS, SOUNDS } from "./assets";
import { Car, HOME_Z } from "./car";
import { Hero } from "./hero";
import { Riders } from "./riders";
import type { Happening } from "./rules";
import { Commute, ROOM } from "./rules";

// 저 내려요: 만원 열차(rules)를 돌리고, 내리면 다음 열차로 갈아탄다. 아홉 번째에서 내리면 우리 동네다

const TICK = 1 / 120;
/** 손가락이 이만큼(px) 가면 가장 빨리 걷는다 */
const REACH = 46;
/** 내려서 다음 열차에 서기까지: 뛰어내리기 · 화면이 덮이는 때 · 끝(초) */
const HOP_OFF = 0.5,
  COVERED = 0.58,
  ABOARD = 0.85,
  WIPE_AT = 0.26;
const CONFETTI = ["#caf15e", "#ff8fb8", "#ffd23f", "#7fe0ff"];
const KEYS: Record<string, readonly [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

/** 게임 */
export class Game extends Play<SoundKey> {
  private ride = new Commute(Math.random);
  private hero: Hero | null = null;
  private car: Car | null = null;
  private readonly riders = new Riders(this.toy);
  /** 손이 지나간 자국 */
  private readonly trail = add(this.frame.root, "div", {
    position: "absolute",
    left: "50%",
    bottom: "calc(min(150px, 26dvh) + 34px + env(safe-area-inset-bottom))",
    width: "10px",
    height: "130px",
    marginLeft: "-5px",
    borderRadius: "5px",
    background: "linear-gradient(to top, transparent, #08341E)",
    transformOrigin: "50% 100%",
    pointerEvents: "none",
  });
  private readonly guide = this.hand();
  private readonly cover = add(this.frame.root, "div", {
    position: "absolute",
    inset: "0",
    background: LIME,
    transform: "translateX(-101%)",
  });
  private demo: Animation | null = null;
  private streak: Animation | null = null;
  private pan = 0;
  private spare = 0;
  private finger: { id: number; x: number; y: number } | null = null;
  private readonly pull = new THREE.Vector2();
  private readonly held = new Set<string>();
  /** 내린 뒤 지난 시간(초). 타고 있으면 -1 */
  private off = -1;
  private readonly from = new THREE.Vector2();
  private look = 0;
  private bumped = 0;
  private readonly day = new THREE.Color("#7f8bd0");
  private readonly dusk = drawTexture(8, 256, (pen) => {
    const blend = pen.createLinearGradient(0, 0, 0, 256);
    blend.addColorStop(0, "#6f6fd0");
    blend.addColorStop(0.5, "#ff9fae");
    blend.addColorStop(0.75, "#ffd9a0");
    pen.fillStyle = blend;
    pen.fillRect(0, 0, 8, 256);
  });

  constructor(canvas: HTMLCanvasElement, host: GameHost) {
    const tip = say({
      ko: "끌어서 비집고 나가 초록 문으로 내려요",
      en: "Drag to squeeze out the green door",
      ja: "ドラッグで緑のドアから降りる",
    });
    super(canvas, host, {
      id: "next-stop",
      bundle: BUNDLE,
      models: MODELS,
      sounds: SOUNDS,
      tip,
      showAt: 3.1,
      skipAt: 1.2,
    });
    if (process.env.NODE_ENV !== "production")
      Object.assign(window, {
        __nextStop: () => ({ ride: this.ride, off: this.off, rested: this.rested }),
      });
  }

  protected build(actor: Actor) {
    this.hero = new Hero(actor);
    this.car = new Car(this.toy);
    const isPc = isPcScreen(this.canvas);
    this.car.widen(isPc);
    this.scene.add(this.car.root, this.riders.root);
    this.shade(4.2, 4.6, 24);
  }

  protected fit(aspect: number) {
    const far = 7.1,
      slope = 2.25 / far / aspect,
      wide = Math.atan(slope) * 2 * THREE.MathUtils.RAD2DEG;
    this.camera.fov = THREE.MathUtils.clamp(wide, 33, 56);
    const isPc = isPcScreen(this.canvas);
    this.car?.widen(isPc);
    const isAside = isLyingPhone(this.canvas);
    // 눕힌 폰에서는 안내가 주인공을 덮지 않게 옆으로 비킨다
    style(this.frame.tip, {
      left: isAside ? "20%" : "50%",
      bottom: isAside ? "40%" : "calc(min(44px, 5dvh) + env(safe-area-inset-bottom))",
    });
  }

  protected reset() {
    this.ride = new Commute(Math.random);
    this.hero?.reset();
    this.finger = null;
    this.held.clear();
    this.pull.set(0, 0);
    this.off = -1;
    this.spare = 0;
    this.pan = 0;
    this.bumped = 0;
    this.cover.getAnimations().forEach((each) => each.cancel());
    this.enter();
    this.look = this.ride.z;
    this.showTrain();
    this.showHand();
  }

  protected override press(e: PointerEvent) {
    if (this.finger) return;
    this.finger = { id: e.pointerId, x: e.clientX, y: e.clientY };
  }

  protected override move(e: PointerEvent) {
    const { finger, pull } = this;
    if (finger?.id !== e.pointerId) return;
    const dx = e.clientX - finger.x,
      dy = e.clientY - finger.y;
    pull.set(dx, dy);
    const long = pull.length();
    if (long < 6) return void pull.set(0, 0);
    // 멀리 끌면 손의 가운데가 따라온다 — 방향을 바로 바꿀 수 있다
    if (long > REACH) {
      const over = 1 - REACH / long;
      finger.x += pull.x * over;
      finger.y += pull.y * over;
    }
    const span = Math.max(REACH, long);
    pull.divideScalar(span);
    this.go();
  }

  protected override release(e: PointerEvent) {
    if (this.finger?.id !== e.pointerId) return;
    this.finger = null;
    this.pull.set(0, 0);
  }

  protected override key(name: string, isDown: boolean): boolean {
    if (!KEYS[name]) return false;
    if (isDown) this.held.add(name);
    else this.held.delete(name);
    this.pull.set(0, 0);
    for (const each of this.held) {
      const [x, y] = KEYS[each];
      this.pull.x += x;
      this.pull.y += y;
    }
    if (this.pull.lengthSq() > 1) this.pull.normalize();
    if (isDown) this.go();
    return true;
  }

  override stop() {
    super.stop();
    this.dusk.dispose();
  }

  protected override blur() {
    this.held.clear();
    this.finger = null;
    this.pull.set(0, 0);
  }

  protected step(dt: number, time: number) {
    const { ride, rested } = this;
    if (rested >= 0) return this.homecoming(dt, time);
    const left = this.bumped - dt;
    this.bumped = Math.max(0, left);
    if (this.off >= 0) this.getOff(dt);
    else if (this.isStarted) {
      this.spare += dt;
      while (this.spare >= TICK && this.off < 0 && this.rested < 0) {
        this.spare -= TICK;
        const events = ride.advance(TICK, this.pull.x, this.pull.y);
        for (const event of events) this.react(event);
      }
    }
    if (this.off < 0)
      this.hero?.update(
        dt,
        { ...this.mine(), lift: 0 },
        ride.squeeze,
        ride.sway,
        ride.daze,
        ride.slip,
      );
    this.riders.update(ride.riders, ride, ride.sway, dt, time);
    this.car?.update(ride, ride, time, this.off < 0);
    this.watch(dt, ride.z);
  }

  /* ─── 내부 ─────────────────────────── */

  private mine() {
    const { x, z, vx, vz } = this.ride;
    return { x, z, vx, vz };
  }

  private go() {
    if (this.isStarted) return;
    this.begin();
    this.demo?.cancel();
    this.guide.style.display = "none";
    this.streak?.cancel();
    this.trail.style.display = "none";
    this.frame.after(1600, () => this.frame.showTip(false));
  }

  // 새 칸에 선다
  private enter() {
    this.riders.seat(this.ride.riders);
    this.car?.board(this.ride.train);
    this.riders.root.visible = true;
    this.scene.background = this.day;
    this.hero?.reset();
  }

  private react(event: Happening) {
    const { sounds, ride } = this;
    if (event.type === "bump") {
      if (this.bumped > 0) return;
      this.bumped = 0.09;
      const pitch = 0.85 + Math.random() * 0.5;
      sounds.play("bump", pitch);
      buzz(5);
      const rider = ride.riders[event.rider];
      if (event.force > 0.5) {
        const midX = (rider.x + ride.x) / 2,
          midZ = (rider.z + ride.z) / 2;
        this.bits.burst([midX, 0.7, midZ], 3, ["#ffffff"], 1.3);
      }
    } else if (event.type === "bonk") {
      const rider = ride.riders[event.rider],
        isAwake = rider.bonks >= 2;
      sounds.play("miss", 1.4);
      this.shake(0.7);
      buzz(24);
      const word = isAwake ? "!" : "z z z";
      this.call(word, rider.x, 1.45, rider.z, isAwake);
      this.bits.burst(
        [(rider.x + ride.x) / 2, 0.8, (rider.z + ride.z) / 2],
        9,
        ["#ffd23f", "#ffffff"],
        2.4,
      );
    } else if (event.type === "dash") {
      sounds.play("whoosh", 1.5);
      const beside = ride.x + (ride.x > 0 ? -0.95 : 0.95);
      this.call("DASH!", beside, 0.9, ride.z);
    } else if (event.type === "closing") {
      sounds.play("closing");
      this.over("HURRY!", true);
    } else if (event.type === "miss") {
      sounds.play("miss");
      this.shake(0.8);
      this.over("MISS", true);
    } else if (event.type === "opened") sounds.play("chime");
    else if (event.type === "swap") {
      sounds.play("chime", 0.8);
      this.over("OTHER SIDE!", true);
      buzz([10, 30, 10]);
    } else if (event.type === "off") this.leave(event.train, event.isSmooth);
    else this.arrive();
  }

  // 머리 위에 띄운다
  private over(text: string, isLoud = false) {
    this.call(text, this.ride.x, 1.6, this.ride.z, isLoud);
  }

  private leave(train: number, isSmooth: boolean) {
    this.off = 0;
    this.from.set(this.ride.x, this.ride.z);
    this.showTrain();
    const key = isSmooth ? "snap" : "chime",
      pitch = 0.85 + train * 0.07;
    this.sounds.play(key, pitch);
    buzz(16);
    const { combo } = this.ride;
    const word = combo > 1 ? `NICE ×${combo}` : "NICE!";
    this.over(word, true);
    this.bits.burst([this.ride.x, 0.6, this.ride.z], 20, CONFETTI, 3);
  }

  // 문밖으로 폴짝 → 라임이 화면을 덮고 → 다음 열차
  private getOff(dt: number) {
    const before = this.off;
    this.off += dt;
    const { ride } = this;
    if (this.off < COVERED) {
      const passed = this.off / HOP_OFF,
        along = Math.min(1, passed),
        z = this.from.y + ride.side * along * 1.35;
      const vz = ride.side * 2.4;
      this.hero?.update(dt, { x: this.from.x, z, vx: 0, vz, lift: 0 }, 0, 0);
    }
    if (before < WIPE_AT && this.off >= WIPE_AT) this.wipe();
    if (before < COVERED && this.off >= COVERED) {
      ride.next();
      this.enter();
      this.look = ride.z;
      this.sounds.play("whoosh");
    }
    if (this.off >= COVERED) {
      const mine = this.mine(),
        spot = { ...mine, lift: 0 };
      this.hero?.update(dt, spot, 0, 0);
    }
    if (this.off >= ABOARD) this.off = -1;
  }

  private wipe() {
    if (REDUCED_MOTION) {
      this.cover.animate(
        [
          { transform: "none", opacity: 0 },
          { transform: "none", opacity: 1, offset: 0.5 },
          { transform: "none", opacity: 0 },
        ],
        { duration: 640 },
      );
      return;
    }
    this.cover.animate(
      [
        { transform: "translateX(-101%)" },
        { transform: "translateX(0)", offset: 0.45 },
        { transform: "translateX(0)", offset: 0.55 },
        { transform: "translateX(101%)" },
      ],
      { duration: 660, easing: "ease-in-out" },
    );
  }

  private arrive() {
    this.off = -1;
    this.from.set(this.ride.x, this.ride.z);
    this.frame.showTip(false);
    this.sounds.play("win");
    buzz([20, 40, 30]);
    this.bits.burst([this.ride.x, 0.8, this.ride.z], 46, CONFETTI, 4);
    const { misses, bestCombo } = this.ride;
    const tally = tallyLine({ misses, combo: bestCombo });
    this.clear(tally);
  }

  // 문밖으로 폴짝 → 라임이 덮고 → 우리 동네 골목. 걸어 들어와 고양이와 춤춘다
  private homecoming(dt: number, time: number) {
    const { ride, rested, from, car } = this,
      before = rested - dt;
    if (before < WIPE_AT && rested >= WIPE_AT) this.wipe();
    if (rested < COVERED) {
      const passed = rested / HOP_OFF,
        along = Math.min(1, passed),
        z = from.y + ride.side * along * 1.35;
      const vz = ride.side * 2.4;
      this.hero?.update(dt, { x: from.x, z, vx: 0, vz, lift: 0 }, 0, 0);
      this.riders.update(ride.riders, { x: 9, z: 9 }, 0, dt, time);
      car?.update(ride, ride, time, false);
      this.watch(dt, ride.z);
      return;
    }
    if (before < COVERED) {
      car?.arriveHome(true);
      this.riders.root.visible = false;
      this.scene.background = this.dusk;
    }
    const since = rested - COVERED,
      paced = since / 0.85,
      walked = Math.min(1, paced),
      x = THREE.MathUtils.lerp(-1.4, -0.22, walked),
      still = since - 0.85;
    if (walked < 1) this.hero?.update(dt, { x, z: HOME_Z, vx: 1.6, vz: 0.3, lift: 0 }, 0, 0);
    else this.hero?.rest(dt, x, HOME_Z, still);
    if (car) this.greet(car.cat, since, time);
    const settled = still / 1.2,
      near = THREE.MathUtils.clamp(settled, 0, 1);
    const high = 1.5 - near * 0.35,
      back = HOME_Z + 4.2 - near * 1.15;
    this.camera.position.set(0, high, back);
    const gaze = this.camera.aspect > 1 ? 0.6 : 0.72;
    this.camera.lookAt(0, gaze, HOME_Z);
    const sunZ = HOME_Z + 5;
    this.sun.position.set(-3, 5, sunZ);
    this.sun.target.position.set(0, 0.5, HOME_Z);
  }

  // 고양이: 달려와 손 밑에 머리를 비빈다
  private greet(cat: THREE.Object3D, since: number, time: number) {
    const ran = THREE.MathUtils.smoothstep(since, 0.35, 1.15),
      runPhase = since * 22,
      bounce = Math.sin(runPhase),
      hop = ran < 1 ? Math.abs(bounce) * 0.07 : 0,
      rubPhase = time * 7,
      rub = ran === 1 && !REDUCED_MOTION ? Math.sin(rubPhase) : 0;
    const catX = 1.5 - ran * 1.24 + rub * 0.02,
      catZ = HOME_Z + 0.42 - ran * 0.1;
    cat.position.set(catX, hop, catZ);
    const catTurn = -1.35 + ran * 0.25 + rub * 0.1,
      catTilt = rub * 0.06;
    cat.rotation.set(0, catTurn, catTilt, "YXZ");
  }

  // 카메라는 뒤 위에서 따라간다
  private watch(dt: number, z: number) {
    const isWide = this.camera.aspect > 1,
      reach = ROOM.z - (isWide ? 2.7 : 2.6),
      ahead = isWide ? -1.6 : -1.1,
      // 반대쪽 문이 열리면 그 문이 화면에 들어오게 내려다본다
      isBack = this.ride.side === 1 && this.rested < 0,
      // PC 화면의 큰 안내가 맨 뒤에 선 몸을 덮지 않게 조금 더 내려다본다
      under = isPcScreen(this.canvas) ? 0.6 : 0,
      end = reach + (isBack ? 1.9 : under),
      lead = isBack ? 1.5 : ahead,
      aim = z + lead,
      wanted = THREE.MathUtils.clamp(aim, -reach, end),
      fade = -6 * dt,
      rate = 1 - Math.exp(fade);
    this.look += (wanted - this.look) * rate;
    // 벽에 붙어도 몸이 잘리지 않게 옆으로도 따라간다
    const { x } = this.mine(),
      off = Math.abs(x) - 0.45,
      over = Math.max(0, off),
      pan = isWide ? 0 : Math.sign(x) * over * 1.1;
    this.pan += (pan - this.pan) * rate;
    const high = isWide ? 8.6 : 5.7,
      back = this.look + (isWide ? 7 : 4.8);
    this.camera.position.set(this.pan, high, back);
    const gaze = this.look - (isWide ? 0.6 : 0.45);
    this.camera.lookAt(this.pan, 0.2, gaze);
    const sunZ = this.look + 3.5;
    this.sun.position.set(3.2, 8, sunZ);
    this.sun.target.position.set(0, 0, this.look);
  }

  private showTrain() {
    this.setTally(`${this.ride.train}/${TRAINS}`);
  }

  // 손 그림이 자국을 남기며 문 쪽으로 끄는 시범
  private showHand() {
    this.guide.style.display = "block";
    this.trail.style.display = "block";
    // 밝은 바닥에서도 손이 또렷하게
    this.guide.style.filter =
      "drop-shadow(0 0 1.5px #08341E) drop-shadow(0 3px 4px rgba(8, 52, 30, 0.45))";
    this.demo?.cancel();
    this.streak?.cancel();
    const { doorX, x } = this.ride,
      toDoor = (doorX - x) * 34,
      aside = THREE.MathUtils.clamp(toDoor, -70, 70),
      long = 130,
      far = `translate(${aside}px, ${20 - long}px)`,
      tilt = `rotate(${Math.atan2(aside, long)}rad)`;
    style(this.trail, { transform: `${tilt} scaleY(1)`, opacity: "0.7" });
    if (REDUCED_MOTION) {
      this.guide.style.transform = far;
      return;
    }
    const pace = { duration: 1700, iterations: Infinity, easing: "ease-in-out" } as const;
    this.demo = this.guide.animate(
      [
        { transform: "translate(0, 20px)", opacity: 0 },
        { transform: "translate(0, 20px)", opacity: 1, offset: 0.15 },
        { transform: far, opacity: 1, offset: 0.7 },
        { transform: far, opacity: 1, offset: 0.88 },
        { transform: far, opacity: 0 },
      ],
      pace,
    );
    this.streak = this.trail.animate(
      [
        { transform: `${tilt} scaleY(0)`, opacity: 0.75 },
        { transform: `${tilt} scaleY(0)`, opacity: 0.75, offset: 0.15 },
        { transform: `${tilt} scaleY(1)`, opacity: 0.75, offset: 0.7 },
        { transform: `${tilt} scaleY(1)`, opacity: 0.75, offset: 0.88 },
        { transform: `${tilt} scaleY(1)`, opacity: 0 },
      ],
      pace,
    );
  }
}
