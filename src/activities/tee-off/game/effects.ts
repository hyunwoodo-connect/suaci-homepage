import type { Bits } from "@/lib/game-kit/bits";
import { buzz } from "@/lib/game-kit/haptic";
import type { Sounds } from "@/lib/game-kit/sound";

import type { SoundKey } from "./assets";
import type { What } from "./ground";
import type { Hero } from "./hero";
import { share } from "./measure";
import type { Pond } from "./pond";

// 일어난 일 하나마다의 소리·조각·손끝의 떨림·글자. 자리는 모두 세계의 (x, z) 다

const CONFETTI = ["#caf15e", "#ff8fb8", "#ffd23f", "#7fe0ff"],
  DROPS = ["#ffffff", "#bfeeff", "#8fdcf7"],
  SNIPS = ["#ffffff", "#fff1d6", "#ffd9e2"],
  CHIPS = ["#ffffff", "#ffe9a8"],
  INKS = ["#e5484d", "#ffffff"];
/** 이어 넣을수록 높아지는 음(반음) */
const TUNE = [0, 2, 4, 5, 7, 9, 11, 12, 14] as const;
/** 이보다 세게(m/s) 박으면 얼굴이 유리에 붙는다 · 이보다 약하면 소리도 없다 */
const SPLAT = 4.6,
  FAINT = 0.8;

/** 게임이 빌려주는 도구 */
export interface Booth {
  sounds: Sounds<SoundKey>;
  bits: Bits;
  hero: Hero;
  pond: Pond;
  /** 세계의 자리 위에 판정을 띄운다 */
  call(text: string, x: number, y: number, z: number, isLoud?: boolean): void;
  /** 떠 있는 글자를 모두 거둔다 */
  hush(): void;
  shake(power: number): void;
}

/** 구멍에 들어간 샷: 친 수 · 이어 넣은 수 · 파 안에 넣었나 */
export interface Sunk {
  strokes: number;
  combo: number;
  isGood: boolean;
}

/** 소리와 조각과 글자 */
export class Effects {
  constructor(private readonly booth: Booth) {}

  /** 쳤다. 시연이면 소리는 없다 */
  putt(power: number, x: number, z: number, isDemo: boolean) {
    const { sounds, bits, hero } = this.booth,
      pitch = 0.85 + power * 0.35,
      kick = 1.5 + power * 3,
      many = 5 + power * 8,
      chips = Math.round(many),
      spread = 1.4 + power,
      hum = 10 + power * 14;
    if (!isDemo) sounds.play("putt", pitch);
    hero.jolt(kick);
    bits.burst([x, 0.15, z], chips, CHIPS, spread);
    buzz(hum);
  }

  /** 부딪혔다: 셀수록 크게, 아주 세면 얼굴이 유리에 붙는다 */
  bump(what: What, speed: number, x: number, z: number) {
    if (speed < FAINT) return;
    const { sounds, bits, hero, shake } = this.booth,
      hard = share(speed, 0, 10),
      pitch = 1.25 - hard * 0.35 + Math.random() * 0.08,
      isSprung = what === "chair" || what === "drawer",
      sound = what === "mug" ? "clink" : isSprung ? "boing" : "bump",
      kick = 1 + speed * 0.5,
      many = 3 + hard * 9,
      chips = Math.round(many),
      spread = 1 + hard * 2,
      hum = 6 + hard * 12;
    sounds.play(sound, pitch);
    hero.jolt(kick);
    bits.burst([x, 0.35, z], chips, CHIPS, spread);
    if (speed > SPLAT) {
      const stuck = 0.55 + hard * 0.45,
        tone = 0.9 + Math.random() * 0.2,
        quake = 0.25 + hard * 0.5;
      hero.smoosh(stuck);
      sounds.play("squish", tone);
      shake(quake);
    }
    buzz(hum);
  }

  /** 종이 더미에 들어갔다 */
  rustle(x: number, z: number) {
    const { sounds, bits } = this.booth,
      pitch = wobble();
    sounds.play("paper", pitch);
    bits.burst([x, 0.3, z], 16, SNIPS, 2.2);
  }

  /** 너무 빨라 구멍을 넘었다. 구멍을 거푸 넘으면 앞의 글자는 거둔다: 둘이 포개지지 않는다 */
  close(x: number, z: number) {
    const { sounds, hero, hush, call } = this.booth,
      pitch = wobble();
    sounds.play("lip", pitch);
    hero.jolt(-2.2);
    hush();
    call("CLOSE!", x, 0.4, z);
  }

  /** 물 위로 튀어 나간 공이 물에 닿았다. wordX: 글자의 자리 */
  splash(x: number, z: number, wordX: number) {
    const { sounds, bits, hero, pond, hush, call } = this.booth,
      pitch = wobble();
    // 구멍을 넘으며 뜬 CLOSE! 는 거둔다
    hush();
    sounds.play("splash", pitch);
    bits.burst([x, -0.3, z], 34, DROPS, 3.6);
    pond.ripple(x, z);
    hero.reel();
    hero.smoosh(0.6);
    call("SPLASH!", wordX, 2, z);
    buzz([20, 30, 20]);
  }

  /** 물에서 돌아왔다 */
  back() {
    const { sounds, hero } = this.booth;
    hero.jolt(3);
    sounds.play("bump", 1.3);
  }

  /** 도장에 찍혔다 */
  stamp(x: number, z: number) {
    const { sounds, bits, hero, shake, call } = this.booth,
      pitch = wobble();
    sounds.play("stamp", pitch);
    hero.press();
    hero.reel();
    shake(1);
    bits.burst([x, 0.2, z], 14, INKS, 2.6);
    call("OK!", x, 2.8, z, true);
    buzz(40);
  }

  /** 구멍에 들어갔다. wordX: 글자의 자리 */
  sink(sunk: Sunk, x: number, z: number, wordX: number) {
    const { sounds, bits, call } = this.booth,
      { combo, isGood } = sunk,
      note = TUNE[Math.min(combo, TUNE.length) - 1] ?? 0,
      pitch = 2 ** (note / 12) * 0.9,
      confetti = isGood ? 26 : 14,
      spread = isGood ? 3.2 : 2.2,
      hum = isGood ? [12, 30, 18] : 12,
      word = wordFor(sunk);
    sounds.play("cup", pitch);
    bits.burst([x, 0.3, z], confetti, CONFETTI, spread);
    call(word, wordX, 2.6, z, isGood);
    buzz(hum);
  }

  /** 구멍에서 튀어나와 hole 번째 홀로 날아간다 */
  leap(hole: number, x: number, z: number) {
    const { sounds, bits, hero } = this.booth,
      pitch = 0.9 + hole * 0.04;
    sounds.play("pop", pitch);
    bits.burst([x, 0.3, z], 14, CONFETTI, 2.6);
    hero.jolt(-3);
  }

  /** 막판: 난간이 덜컹 떨어진다 */
  rattle(x: number, z: number) {
    const { sounds, shake, call } = this.booth;
    sounds.play("boing", 0.7);
    shake(0.5);
    call("LAST!", x, 1, z, true);
    buzz(12);
  }

  /** 떨어진 난간들이 물에 닿았다 */
  plop(spots: readonly (readonly [number, number])[]) {
    const { sounds, bits, pond, shake } = this.booth;
    for (const [x, z] of spots) {
      bits.burst([x, -0.35, z], 18, DROPS, 3);
      pond.ripple(x, z);
    }
    sounds.play("splash", 0.8);
    shake(0.5);
    buzz([20, 24]);
  }

  /** 아홉 홀을 다 돌았다 */
  win() {
    const { sounds, shake } = this.booth;
    sounds.play("win");
    shake(0.6);
    buzz([20, 40, 30]);
  }

  /** 쿠션 굴의 바닥에 떨어졌다 */
  land(x: number, y: number, z: number) {
    const { sounds, bits, shake } = this.booth,
      low = y + 0.5,
      front = z + 0.6;
    sounds.play("cup", 0.7);
    shake(0.5);
    bits.burst([x, low, front], 20, SNIPS, 2.4);
  }

  /** 공이 반으로 열렸다 */
  open(x: number, y: number, z: number) {
    const { sounds, bits } = this.booth,
      high = y + 1.5;
    sounds.play("pop", 0.8);
    bits.burst([x, high, z], 30, CONFETTI, 3.2);
  }
}

/* ─── 내부 ─────────────────────────── */

function wordFor({ strokes, combo, isGood }: Sunk): string {
  if (strokes === 1) return combo > 1 ? `HOLE IN ONE ×${combo}` : "HOLE IN ONE!";
  return isGood ? "NICE!" : "IN!";
}

// 같은 소리도 조금씩 다른 높이로
function wobble(): number {
  return 0.94 + Math.random() * 0.12;
}
