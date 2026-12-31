import type { GameHost } from "@/activities/game";
import type { Actor } from "@/lib/game-kit/actor";
import { FLOPPED } from "@/lib/game-kit/flop";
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
import { Song } from "./rules";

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
      skipAt: 1.6,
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
      wide = Math.atan(1.24 / far / aspect) * 2 * (180 / Math.PI);
    this.camera.fov = Math.min(56, Math.max(28, wide));
    const isWide = aspect > 1;
    this.camera.position.set(0, 1.85, far);
    this.camera.lookAt(0, isWide ? 1.36 : 1.42, 0);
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
      held = (performance.now() - touch.at) / 1000;
    this.swipe(across > along ? side : height, Math.min(HELD, held));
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
    this.hero?.update(dt, this.beats, rested);
    this.room?.update(dt, time, song.notes, song.time, this.beats, rested);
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
      if (song.notes[0].way !== way) return;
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
      const isKick = event.beat % 2 === 0;
      sounds.play(isKick ? "kick" : "clap", isKick ? 0.7 : 1.3);
      return;
    }
    if (event.type === "stage") {
      room?.mood(event.stage);
      sounds.play("whoosh");
      const words = ["", "SPEED UP!", "REVERSE!", "LAST DANCE!"];
      this.call(words[event.stage], 0, 2.75, 0, true);
      this.bits.burst([0, 1.6, 0.4], 26, CONFETTI, 3);
      if (event.stage === 2) this.teachReverse();
      return;
    }
    if (event.type === "clear") return this.finale();
    const { verdict, note, combo } = event;
    this.showHearts();
    room?.flash(verdict !== "miss");
    if (verdict === "miss") {
      sounds.play("miss", 1.1);
      hero?.trip();
      this.call("MISS", LANE.ring, 1.8, LANE.z);
      return;
    }
    const isPerfect = verdict === "perfect";
    // 고개 숙인 음표도 민 쪽으로 춘다. 열 번을 이을 때마다 한 바퀴 돈다
    hero?.dance(note.way, isPerfect, combo % 10 === 0);
    const tone = TUNE[this.tune % TUNE.length];
    this.tune += 1;
    sounds.play("note", 2 ** (tone / 12) * 0.75);
    buzz(isPerfect ? 12 : 6);
    const word = isPerfect ? "PERFECT" : "GOOD",
      text = combo >= 5 ? `${word} ×${combo}` : word;
    this.call(text, LANE.ring + 0.1, 1.8, LANE.z);
    if (isPerfect) this.bits.burst([LANE.ring, LANE.y, LANE.z + 0.1], 7, CONFETTI, 1.8);
  }

  // 보라색은 반대로: 새 손짓이라 한 줄만 알려 준다
  private teachReverse() {
    this.frame.tip.textContent = say({
      ko: "뿔 달린 화살표는 반대로 밀어요",
      en: "Horned arrows: swipe the other way",
      ja: "角つきの矢印は反対へスワイプ",
    });
    this.frame.showTip(true);
    this.frame.after(4200, () => this.frame.showTip(false));
  }

  private finale() {
    this.showHearts();
    this.frame.showTip(false);
    this.sounds.play("win");
    buzz([20, 40, 30]);
    this.hero?.dance("up", true, true);
    this.bits.burst([0, 1.4, 0.5], 50, CONFETTI, 4.4);
    const { misses, bestCombo } = this.song;
    this.clear(tallyLine({ misses, combo: bestCombo }));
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
    this.guide.style.display = "block";
    this.demo?.cancel();
    const [x, y] = PUSH[this.song.notes[0].way],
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
