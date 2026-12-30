import { buzz } from "@/lib/game-kit/haptic";
import type { Sounds } from "@/lib/game-kit/sound";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";
import { say } from "@/lib/game-words";

import type { SOUNDS } from "./assets";
import type { Flock } from "./flock";
import { SHARD_COLORS } from "./flock";
import type { Fx } from "./fx";
import type { Hero } from "./hero";
import type { Hud, Spot } from "./hud";
import type { NiceKind } from "./kinds";
import { BLADE_EDGE, HALO, MISSED } from "./palette";
import type { Item, RoundEvent } from "./round";
import { EXIT_Y } from "./round";
import type { Stage } from "./stage";

// 판에서 일어난 일을 눈과 귀로 돌려준다. 껐을 때는 갈라짐·조각·고리·빛줄기·소리·잠깐 멈춤·화면 밀림이 같이 오고,
// 한 획에 이어 끌수록 소리가 한 음씩 오르고 더 세게 터진다. 반가운 것을 그으면 전혀 다른 반응이 온다

/** 깎인 수가 아바타의 말풍선 위로 비켜 뜨는 높이(px) */
const OVER_BUBBLE = 58;
/** 놓친 알림의 물결이 번지는 높이(m) */
const MISS_Y = EXIT_Y + 0.12;
/** 소리판의 열쇠 */
type SoundKey = keyof (typeof SOUNDS)["volumes"];

/** 반응에 쓰는 것들 */
export interface ReactParts {
  stage: Stage;
  flock: Flock;
  fx: Fx;
  hero: Hero;
  hud: Hud;
  sounds: Sounds<SoundKey>;
  /** 판 위의 자리(m) → 화면의 자리(px) */
  toScreen(x: number, y: number): Spot;
}

/** 반가운 것을 그었을 때의 한마디 */
const WAILS: Readonly<Record<NiceKind, string>> = {
  chicken: say({ ko: "내 치킨!", en: "My chicken!", ja: "チキンが！" }),
  parcel: say({ ko: "내 택배!", en: "My package!", ja: "荷物が！" }),
  heart: say({ ko: "앗, 그건!", en: "Not that one!", ja: "あっ、それは！" }),
};
/** 이어 끌 때 한 번에 오르는 음(반음)과 가장 높은 데 */
const PITCH_STEP = 2,
  PITCH_TOP = 14;
/** 껐을 때 판이 멈추는 시간(초): 처음과, 이어 끌 때마다 더하는 만큼 */
const HITSTOP = 0.03,
  HITSTOP_MORE = 0.012;

/** 판의 일에 대한 반응 */
export class Reactions {
  /** 판을 멈춰 둘 남은 시간(초) — Game 이 줄인다 */
  freeze = 0;
  /** 반가운 것을 그어 놀라 있는 남은 시간(초) */
  shock = 0;
  private wail = "";

  constructor(private readonly parts: ReactParts) {}

  /** 일 하나에 반응한다 */
  handle(event: RoundEvent) {
    if (event.type === "spawn") this.onSpawn(event.item);
    if (event.type === "cut") this.onCut(event);
    if (event.type === "oops") this.onOops(event);
    if (event.type === "miss") this.onMiss(event.item);
    if (event.type === "safe") this.parts.flock.drop(event.item.id);
  }

  /** 한 프레임: 놀란 동안 머리 위에 말풍선을 띄운다 */
  update(dt: number) {
    const { hud, hero, stage } = this.parts;
    if (this.shock <= 0) return;
    this.shock -= dt;
    const at = this.shock > 0 ? stage.project(hero.headSpot) : null;
    hud.say(this.wail, at);
  }

  /** 반응을 처음으로(판을 새로 시작할 때) */
  reset() {
    this.freeze = 0;
    this.shock = 0;
    this.parts.hud.say("", null);
  }

  /* ─── 내부 ─────────────────────────── */

  // 튀어나올 때: 폰이 부르르 떨며 번쩍하고 알림음이 난다. 반가운 것은 다른 소리(초인종)로 미리 알린다
  private onSpawn(item: Item) {
    const { sounds, hero } = this.parts;
    const name = item.isNice ? "bell" : "ping",
      rate = item.isNice ? 0.95 + Math.random() * 0.15 : 0.85 + Math.random() * 0.5,
      jolt = item.isNice ? 0.2 : 0.55;
    sounds.play(name, rate);
    hero.startle(jolt);
  }

  private onCut(event: Extract<RoundEvent, { type: "cut" }>) {
    const { stage, flock, fx, hero, hud, sounds } = this.parts;
    const { item, hits, bonus, dx, dy } = event;
    flock.split(item, dx, dy);
    const chained = Math.min(hits, 6);
    fx.burst({
      x: item.x,
      y: item.y,
      colors: SHARD_COLORS[item.kind],
      count: 7 + chained * 2,
      speed: 1.5 + chained * 0.22,
      dx,
      dy,
    });
    fx.ring(item.x, item.y, BLADE_EDGE);
    fx.streak(item.x, item.y, dx, dy);
    // 한 획에 이어 끌수록 두 반음씩 오른다
    const climbed = (hits - 1) * PITCH_STEP,
      steps = climbed < PITCH_TOP ? climbed : PITCH_TOP,
      rate = 2 ** (steps / 12) * (0.97 + Math.random() * 0.06),
      swishRate = 0.9 + Math.random() * 0.3,
      nod = 0.5 + chained * 0.1;
    sounds.play("pop", rate);
    if (hits === 1) sounds.play("swish", swishRate);
    hero.cheer(nod);
    buzz(8);
    if (bonus > 0) {
      const comboRate = hits >= 5 ? 1.26 : 1;
      sounds.play("combo", comboRate);
      const at = this.parts.toScreen(item.x, item.y);
      hud.popChip(`COMBO ×${hits} +${bonus}`, at);
    }
    if (REDUCED_MOTION) return;
    const stop = HITSTOP + HITSTOP_MORE * (chained - 1),
      kick = 0.16 + chained * 0.09;
    this.freeze = Math.max(this.freeze, stop);
    stage.bump(kick, dx, dy);
    if (bonus > 0) stage.zoom(0.7);
  }

  private onOops(event: Extract<RoundEvent, { type: "oops" }>) {
    const { stage, flock, fx, hud, sounds } = this.parts;
    const { item, lost, dx, dy } = event;
    flock.split(item, dx, dy);
    fx.burst({
      x: item.x,
      y: item.y,
      colors: SHARD_COLORS[item.kind],
      count: 22,
      speed: 2.2,
      dx: 0,
      dy: 0,
    });
    fx.ring(item.x, item.y, HALO);
    const rate = 0.95 + Math.random() * 0.1;
    sounds.play("oops", rate);
    buzz([30, 40, 30]);
    this.wail = WAILS[item.kind as NiceKind] ?? WAILS.heart;
    this.shock = 1.15;
    if (lost > 0) {
      // 아바타의 말풍선을 덮지 않게 그 위에서 뜬다
      const at = this.parts.toScreen(item.x, item.y),
        above = { x: at.x, y: at.y - OVER_BUBBLE };
      hud.popChip(`-${lost}`, above);
    }
    if (REDUCED_MOTION) return;
    this.freeze = Math.max(this.freeze, 0.09);
    stage.bump(1, dx, dy);
  }

  private onMiss(item: Item) {
    const { flock, hero, sounds } = this.parts;
    flock.drop(item.id);
    const rate = 0.9 + Math.random() * 0.25;
    sounds.play("buzz", rate);
    hero.startle(0.9);
    // 떨어진 자리에 물결 한 번 — 놓친 것이 눈에도 보이게
    this.parts.fx.ring(item.x, MISS_Y, MISSED, 0.55);
  }
}
