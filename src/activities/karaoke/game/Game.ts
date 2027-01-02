import { MathUtils } from "three";

import type { GameHost } from "@/activities/game";
import type { Actor } from "@/lib/game-kit/actor";
import { FLOPPED } from "@/lib/game-kit/flop";
import { isLyingPhone, isPcScreen, style } from "@/lib/game-kit/dom";
import { buzz } from "@/lib/game-kit/haptic";
import { Play } from "@/lib/game-kit/play";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";
import { say, tallyLine } from "@/lib/game-words";

import { HEARTS } from "../goal";
import type { SoundKey } from "./assets";
import { BUNDLE, MODELS, SOUNDS } from "./assets";
import { Hero } from "./hero";
import { LANE, Room } from "./room";
import type { Happening, Way } from "./rules";
import { FINALE, Song } from "./rules";

// 금요일 노래방: 박자(rules)를 돌리고, 일어난 일을 춤·방·소리로 옮긴다

/** 이만큼(px) 밀면 민 것이다 · 손을 댄 때로 되돌려 재는 가장 긴 시간(초) */
const SWIPE = 24,
  HELD = 0.11;
const KEYS: Record<string, Way> = {
  ArrowLeft: "left",
  ArrowRight: "right",
  ArrowUp: "up",
  ArrowDown: "down",
};
/** 반주: 네 화음을 돌며 반 박마다 한 음(반음) */
const ROOTS = [0, -3, 5, 7] as const,
  ROLL = [0, 7, 12, 7] as const;
/** 맞힐 때마다 이어지는 가락(반음) */
const TUNE = [0, 4, 7, 12, 9, 7, 4, 7, 5, 9, 12, 17, 16, 12, 7, 4] as const;
const PUSH: Record<Way, readonly [number, number]> = {
  left: [-70, 0],
  right: [70, 0],
  up: [0, -70],
  down: [0, 70],
};
const CONFETTI = ["#caf15e", "#ff8fb8", "#ffd23f", "#7fe0ff"];

/** 게임 */
export class Game extends Play<SoundKey> {
  private song = new Song(Math.random);
  private hero: Hero | null = null;
  private room: Room | null = null;
  private readonly guide = this.hand();
  private demo: Animation | null = null;
  private tune = 0;
  private touch: { id: number; x: number; y: number; at: number } | null = null;
  private fell = false;
  private beats = 0;

  constructor(canvas: HTMLCanvasElement, host: GameHost) {
    const tip = say({
      ko: "고리에 오면 화살표 쪽으로 밀어요",
      en: "Swipe the arrow in the ring",
      ja: "輪にきたら矢印の方へスワイプ",
    });
    super(canvas, host, {
      id: "karaoke",
      bundle: BUNDLE,
      models: MODELS,
      sounds: SOUNDS,
      tip,
      showAt: 0.9 + FLOPPED + 2.4,
      skipAt: 0.9 + FLOPPED + 0.5,
    });
    if (process.env.NODE_ENV !== "production")
      Object.assign(window, { __karaoke: () => ({ song: this.song, rested: this.rested }) });
  }

  protected build(actor: Actor) {
    this.hero = new Hero(actor);
    this.room = new Room(this.toy);
    this.scene.add(this.room.root);
    this.sun.position.set(2.4, 6, 5);
    this.sun.target.position.set(0, 0.6, 0);
    this.sun.intensity = 2;
    this.air.intensity = 1.7;
    this.air.groundColor.set("#d9b8ff");
    this.shade(3, 3.4, 18);
  }

  protected fit(aspect: number) {
    const far = 6.6,
      slope = 1.24 / far / aspect,
      wide = Math.atan(slope) * 2 * (180 / Math.PI);
    // PC 화면에서는 위는 그대로 두고 무대 아래를 더 보인다 — 아래 가운데의 큰 안내가 발을 덮지 않고, 손 그림은 몸 옆에 선다
    const isPc = isPcScreen(this.canvas),
      least = isPc ? 33.7 : 31;
    this.camera.fov = MathUtils.clamp(wide, least, 56);
    const isWide = aspect > 1,
      wideEye = isPc ? 1.23 : 1.4,
      eye = isWide ? wideEye : 1.42,
      isAside = isLyingPhone(this.canvas),
      besideBody = isPc ? "60%" : "50%",
      handAt = isAside ? "80%" : besideBody;
    this.camera.position.set(0, 1.85, far);
    this.camera.lookAt(0, eye, 0);
    // 눕힌 폰에서는 안내를 옆으로 비킨다
    style(this.frame.tip, {
      left: isAside ? "18%" : "50%",
      bottom: isAside ? "34%" : "calc(min(44px, 5dvh) + env(safe-area-inset-bottom))",
    });
    style(this.guide, { left: handAt });
  }

  protected reset() {
    this.song = new Song(Math.random);
    this.hero?.reset();
    this.room?.reset();
    this.tune = 0;
    this.beats = 0;
    this.touch = null;
    this.fell = false;
    this.showHearts();
    this.showHand();
  }

  protected override press(e: PointerEvent) {
    this.touch = { id: e.pointerId, x: e.clientX, y: e.clientY, at: performance.now() };
  }

  protected override move(e: PointerEvent) {
    const { touch } = this;
    if (!touch || touch.id !== e.pointerId) return;
    const dx = e.clientX - touch.x,
      dy = e.clientY - touch.y,
      across = Math.abs(dx),
      along = Math.abs(dy);
    if (Math.max(across, along) < SWIPE) return;
    this.touch = null;
    const side: Way = dx < 0 ? "left" : "right",
      height: Way = dy < 0 ? "up" : "down",
      way = across > along ? side : height,
      passed = (performance.now() - touch.at) / 1000,
      held = Math.min(HELD, passed);
    this.swipe(way, held);
  }

  protected override release(e: PointerEvent) {
    if (this.touch?.id === e.pointerId) this.touch = null;
  }

  protected override key(name: string, isDown: boolean, isRepeat: boolean): boolean {
    const way = KEYS[name];
    if (!way) return false;
    if (isDown && !isRepeat) this.swipe(way, 0);
    return true;
  }

  protected step(dt: number, time: number) {
    const { song, rested } = this;
    if (this.isStarted && rested < 0) for (const event of song.advance(dt)) this.react(event);
    const pace = this.isStarted || rested >= 0 ? 1 / song.beat : 0.9;
    this.beats += dt * pace;
    const { notes, time: at } = song;
    this.hero?.update(dt, this.beats, rested);
    this.room?.update(
      dt,
      time,
      { notes, time: at, sung: song.hearts / HEARTS },
      this.beats,
      rested,
    );
    if (rested > 0.9 + FLOPPED && !this.fell) {
      this.fell = true;
      this.sounds.play("plop", 0.6);
      this.shake(0.5);
      this.bits.burst([0, 0.5, -0.9], 26, CONFETTI, 2.6);
    }
  }

  /* ─── 내부 ─────────────────────────── */

  // 첫 음표는 고리에서 기다린다: 맞는 쪽으로 밀어야 곡이 시작된다
  private swipe(way: Way, held: number) {
    const { song } = this;
    if (!this.isStarted) {
      if (song.notes[0].way !== way) {
        this.room?.flash(false);
        this.point(song.notes[0].way);
        return;
      }
      this.begin();
      this.demo?.cancel();
      this.guide.style.display = "none";
      this.frame.showTip(false);
      for (const event of song.swipe(way)) this.react(event);
      return;
    }
    for (const event of song.swipe(way, held)) this.react(event);
  }

  private react(event: Happening) {
    const { sounds, room, hero } = this;
    if (event.type === "beat") {
      if (event.beat % 2 === 0) sounds.play("kick", 0.7);
      else sounds.play("clap", 1.3);
      const eighths = event.beat / 8,
        bar = Math.floor(eighths) % ROOTS.length,
        semitone = ROOTS[bar] + ROLL[event.beat % ROLL.length],
        pitch = 2 ** (semitone / 12) * 0.5;
      sounds.play("chord", pitch);
      return;
    }
    if (event.type === "stage") {
      room?.mood(event.stage);
      sounds.play("whoosh");
      const words = ["", "SPEED UP!", "REVERSE!", "SPEED UP!", "FINALE!"];
      this.call(words[event.stage], 0, 1.75, 0.6, true);
      this.bits.burst([0, 1.6, 0.4], 26, CONFETTI, 3);
      if (event.stage === FINALE) buzz([20, 40, 20]);
      return;
    }
    if (event.type === "clear") return this.finale();
    if (event.type === "lesson") return this.teachReverse(event.note.way);
    if (event.type === "stray") {
      // 박자 사이의 헛손질: 고리가 살짝 붉어진다
      room?.flash(false);
      this.showHearts();
      // 연습하던 손이 틀렸으면 시범을 다시 보여 준다
      const { waiting } = this.song;
      if (waiting) this.teachReverse(waiting.way);
      else this.say("EARLY");
      return;
    }
    const { verdict, note, combo } = event;
    if (note.isLesson) this.endLesson();
    this.showHearts();
    room?.flash(verdict !== "miss");
    if (verdict === "miss") {
      sounds.play("miss", 1.1);
      hero?.trip();
      const why = event.early !== 0 ? "WRONG WAY" : "LATE";
      this.say(why);
      return;
    }
    const isPerfect = verdict === "perfect",
      isTenth = combo % 10 === 0;
    // 고개 숙인 음표도 민 쪽으로 춘다. 열 번을 이을 때마다 한 바퀴 돈다
    hero?.dance(note.way, isPerfect, isTenth);
    const tone = TUNE[this.tune % TUNE.length],
      pitch = 2 ** (tone / 12) * 0.75,
      tap = isPerfect ? 12 : 6;
    this.tune += 1;
    sounds.play("note", pitch);
    buzz(tap);
    const word = isPerfect ? "PERFECT" : "GOOD",
      text = combo >= 5 ? `${word} ×${combo}` : word;
    this.say(text);
    const front = LANE.z + 0.1;
    if (isPerfect) this.bits.burst([LANE.ring, LANE.y, front], 7, CONFETTI, 1.8);
  }

  // 판정은 화면 위에 띄운다 — 고리도 얼굴도 가리지 않는다
  private say(text: string) {
    const isWide = this.camera.aspect > 1,
      x = isWide ? 1.95 : 0.62,
      y = isWide ? LANE.y - 0.1 : LANE.y + 0.5;
    this.call(text, x, y, LANE.z);
  }

  // 처음 나온 뿔 화살표는 고리에서 기다린다: 손이 반대로 미는 것을 보여 준다
  private teachReverse(way: Way) {
    this.frame.tip.textContent = say({
      ko: "뿔 달린 화살표는 반대로 밀어요",
      en: "Horned arrows: swipe the other way",
      ja: "角つきの矢印は反対へスワイプ",
    });
    this.frame.showTip(true);
    this.point(way);
  }

  private endLesson() {
    this.frame.showTip(false);
    this.demo?.cancel();
    this.guide.style.display = "none";
  }

  private finale() {
    this.showHearts();
    this.frame.showTip(false);
    this.sounds.play("win");
    buzz([20, 40, 30]);
    this.hero?.dance("up", true, true);
    this.bits.burst([0, 1.4, 0.5], 50, CONFETTI, 4.4);
    const { misses, bestCombo } = this.song;
    const tally = tallyLine({ misses, combo: bestCombo });
    this.clear(tally);
  }

  private showHearts() {
    this.setTally(`♥ ${this.song.hearts}/${HEARTS}`);
  }

  private showHand() {
    this.frame.tip.textContent = say({
      ko: "고리에 오면 화살표 쪽으로 밀어요",
      en: "Swipe the arrow in the ring",
      ja: "輪にきたら矢印の方へスワイプ",
    });
    this.point(this.song.notes[0].way);
  }

  // 손 그림이 그쪽으로 미는 시범
  private point(way: Way) {
    this.guide.style.display = "block";
    this.demo?.cancel();
    const [x, y] = PUSH[way],
      far = `translate(${x}px, ${y}px)`;
    if (REDUCED_MOTION) {
      this.guide.style.transform = far;
      return;
    }
    this.demo = this.guide.animate(
      [
        { transform: "translate(0, 0)", opacity: 0 },
        { transform: "translate(0, 0)", opacity: 1, offset: 0.2 },
        { transform: far, opacity: 1, offset: 0.55 },
        { transform: far, opacity: 0, offset: 0.8 },
        { transform: far, opacity: 0 },
      ],
      { duration: 1500, iterations: Infinity, easing: "ease-in-out" },
    );
  }
}
