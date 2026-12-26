import type { Sounds } from "@/lib/game-kit/sound";

import type { SOUNDS } from "./assets";
import type { Bits, Burst } from "./bits";
import type { Pest, Stamp } from "./course";
import * as FX from "./effects";
import type { Flight, FlightEvent } from "./flight";
import type { Glider } from "./glider";
import type { Hero } from "./hero";
import type { Hud } from "./hud";
import type { Pests } from "./pests";
import { chainPitch, vary } from "./pitch";
import { quipOf } from "./quips";
import { CEIL, FLOOR } from "./rules";
import type { Stage } from "./stage";

// 손맛: 판정이 알린 일마다 눈과 귀로 답한다 — 조각·소리·흔들림·짧은 말. 판정은 바꾸지 않는다

/** 꼬리에 김을 남기는 간격(m) */
const TRAIL_GAP = 0.55;
/** 이만큼 이어 모으다 끊기면 딱지가 털리고, 더 길었으면 말로도 알린다 — 놓칠 때마다 말하면 잔소리다 */
const BROKEN_FROM = 5,
  SAY_BROKEN_FROM = 12;
/** 이어 모은 수를 말해 주는 마디 */
const STREAKS: readonly number[] = [20, 40, 70, 100];

/** 이 게임의 소리 */
type Sound = Sounds<keyof (typeof SOUNDS)["volumes"]>;

/** 손맛이 쓰는 것들 */
export interface JuiceParts {
  stage: Stage;
  bits: Bits;
  sounds: Sound;
  hud: Hud;
  glider: Glider;
  pests: Pests;
}

/** 손맛 */
export class Juice {
  /** 비행기의 세계 자리와 기울기, 길의 자리를 세계로 옮기는 만큼(m) — 진행이 프레임마다 적어 준다 */
  x = 0;
  y = 0;
  slope = 0;
  shift = 0;
  /** 아바타(받은 뒤에 붙는다) */
  hero: Hero | null = null;
  private trail = 0;
  private quipTurn = 0;

  constructor(private readonly parts: JuiceParts) {}

  /** 새 판 */
  reset() {
    this.trail = 0;
  }

  /** 누르거나 뗀 순간: 코가 톡 들리고, 누르면 꼬리에서 김이 난다 */
  press(isHolding: boolean) {
    this.parts.glider.flickNose(isHolding);
    if (!isHolding) return;
    this.ring("whoosh", 1.05, 0.15);
    this.puff(FX.FLICK, -1.2, -0.1, -2);
  }

  /** 판정이 알린 일 하나(깬 것은 진행이 맡는다) */
  react(event: FlightEvent, flight: Flight) {
    const { sounds, stage, hud } = this.parts;
    switch (event.type) {
      case "stamp":
        this.gain(event.stamp, event.chain, flight);
        break;
      case "miss":
        if (event.broke >= BROKEN_FROM) this.breakChain(event.broke);
        break;
      case "hit":
        this.crash(event.pest, event.lost, flight);
        break;
      case "deflect":
        this.deflect(event.pest, flight);
        break;
      case "shield":
        sounds.play("beep");
        break;
      case "scrape":
        this.ring("land", 1.65, 0.15);
        this.scrapeBits(event.side);
        stage.bump(0.25);
        break;
      case "gust":
        sounds.play("gust");
        this.puff(FX.GUST, -1, 0, -4);
        this.say("바람 탔다", "good");
        hud.cheerWind();
        stage.nudge(1);
        break;
      default:
        break;
    }
  }

  /** 지나온 길에 김을 남긴다(moved: 이번에 나아간 m). 바람이 가득하면 반짝이도 섞인다 */
  leaveTrail(moved: number, wind: number) {
    this.trail += moved;
    if (this.trail < TRAIL_GAP) return;
    this.trail = 0;
    const tailX = this.x - 1.35,
      tailY = this.y - this.slope * 1.3;
    this.parts.bits.burst(tailX, tailY, 0, FX.VAPOR);
    if (wind > 0.98) this.parts.bits.burst(tailX, tailY, 0, FX.SPARK);
  }

  /** 바닥(-1)·천장(1)을 스치는 불티 */
  scrapeBits(side: number) {
    const edge = side < 0 ? FLOOR + 0.1 : CEIL - 0.1,
      rise = side < 0 ? 1.6 : -1.2;
    const sparks = { ...FX.SCRAPE, rise, along: -2 },
      behind = this.x - 0.4;
    this.parts.bits.burst(behind, edge, 0, sparks);
  }

  /** 다 모은 순간: 색종이와 큰 소리. speed: 날던 빠르기(m/초) */
  win(speed: number) {
    const carried = speed * 0.8;
    this.parts.sounds.play("win");
    this.puff(FX.CONFETTI, 1, 0.5, carried);
    this.parts.stage.nudge(1);
    navigator.vibrate?.([30, 40, 30]);
  }

  /* ─── 내부 ─────────────────────────── */

  private gain(stamp: Stamp, chain: number, flight: Flight) {
    const { bits, stage, glider, hud, sounds } = this.parts,
      at = stamp.x + this.shift;
    if (stamp.isGold) {
      this.ring("gold", 1, 0.05);
      bits.burst(at, stamp.y, 0, FX.GLITTER);
      this.say("+4", "good");
      stage.nudge(0.8);
      glider.swell(1);
      navigator.vibrate?.(18);
    } else {
      const pitch = chainPitch(chain);
      sounds.play("stamp", pitch);
      bits.burst(at, stamp.y, 0, FX.POP);
      glider.swell(0.45);
    }
    if (STREAKS.includes(chain)) this.say(`${chain}개째!`, "good");
    this.hero?.bounce(0.5);
    hud.setCount(flight.count, flight.goal, "up");
    hud.setChain(chain);
  }

  // 이어 모으던 줄이 끊겼다: 이은 수의 딱지가 털린다(길게 이었으면 낮은 소리와 작은 말도) — 벌은 바람이 조금 빠지는 것뿐이다
  private breakChain(broke: number) {
    if (broke >= SAY_BROKEN_FROM) {
      this.parts.sounds.play("boing", 0.55);
      this.say(`${broke}개에서 뚝`, "bad");
    }
    this.parts.hud.dropChain();
    this.parts.glider.shudder(0.35);
  }

  private crash(pest: Pest, lost: number, flight: Flight) {
    const { pests, sounds, stage, glider, bits, hud } = this.parts,
      at = pest.x + this.shift,
      away = pest.y > flight.y ? 6 : -4;
    pests.fling(pest, this.shift, 5, away);
    this.ring("hit", 1, 0.08);
    sounds.play("ping", 1.1);
    stage.bump(1);
    glider.shudder(1);
    bits.burst(at, pest.y, 0, FX.PAPERS);
    if (lost > 0) this.puff({ ...FX.DROPPED, count: lost }, -0.6, 0.3, -3);
    const quip = quipOf(pest.kind, this.quipTurn),
      cost = lost > 0 ? ` -${lost}` : "";
    this.quipTurn += 1;
    this.say(`${quip}${cost}`, "bad");
    hud.setCount(flight.count, flight.goal, "down");
    hud.dropChain();
    navigator.vibrate?.(60);
  }

  // 자동응답이 튕겨 냈다
  private deflect(pest: Pest, flight: Flight) {
    const away = pest.y > flight.y ? 7 : -5,
      at = pest.x + this.shift;
    this.parts.pests.fling(pest, this.shift, 9, away);
    this.ring("boing", 1, 0.12);
    this.parts.bits.burst(at, pest.y, 0, FX.BOUNCE);
    this.say("부재중", "good");
    this.parts.stage.nudge(0.6);
  }

  // 비행기에서 (dx, dy)만큼 떨어진 자리에 흩뿌린다. along: 앞뒤로 쏠리는 빠르기(m/초)
  private puff(burst: Burst, dx: number, dy: number, along: number) {
    const x = this.x + dx,
      y = this.y + dy;
    this.parts.bits.burst(x, y, 0, { ...burst, along });
  }

  // 소리를 낸다: centre 둘레로 조금씩 다른 높이로
  private ring(key: "whoosh" | "land" | "gold" | "hit" | "boing", centre: number, spread: number) {
    const rate = vary(centre, spread);
    this.parts.sounds.play(key, rate);
  }

  // 비행기 위에 짧은 말을 띄운다
  private say(text: string, tone: "good" | "bad") {
    const headX = this.x + 0.4,
      headY = this.y + 1.15,
      at = this.parts.stage.project(headX, headY);
    this.parts.hud.say(text, at.x, at.y, tone);
  }
}
