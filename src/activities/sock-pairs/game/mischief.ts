import * as THREE from "three";

import type { Sounds } from "@/lib/game-kit/sound";

import type { Cat } from "./cat";
import type { Dresser } from "./dresser";
import { CHEST_FOOT, CHEST_TOP } from "./dresser";
import type { Pile } from "./pile";
import type { Round, RoundEvent } from "./rules";
import { STEAL_AT } from "./rules";

// 고양이의 장난을 몸으로 옮긴다. 규칙(rules)이 정한 대로: 양말 위에 눌러앉고, 눌리면 비키고, 한 짝을 물고 러그를 돌다가 뱉고,
// 틀린 것이 쌓이면 서랍 앞으로 뛰어내려 한 켤레를 툭 쳐서 꺼낸다. 할 일이 없으면 서랍장 위에서 구경한다

/** 고양이가 뛰는 시간(초): 양말로 · 서랍 앞으로 · 서랍장 위로 */
const POUNCE = 0.42,
  RAID = 0.34,
  HOME_HOP = 0.5;
/** 서랍장 위에 앉은 고양이가 보는 쪽 */
const HOME_FACE = 0.35;
/** 다 맞춘 뒤 올라앉는 자리(소파 등받이 위 — 누운 나를 내려다본다)와 보는 쪽 */
const PERCH = new THREE.Vector3(-0.75, 1, -2.47),
  PERCH_FACE = 1.2;

/** 서랍을 뒤질 때 게임이 할 일 */
export interface RaidScript {
  /** 뛰어내리기 시작했다(내가 놀란다) */
  onLeap(): void;
  /** 한 켤레를 쳐서 꺼냈다(수가 줄어든다) */
  onSwat(): void;
}

/** 고양이의 장난 */
export class Mischief {
  private readonly spot = new THREE.Vector3();

  constructor(
    private readonly cat: Cat,
    private readonly pile: Pile,
    private readonly dresser: Dresser,
    private readonly sounds: Sounds<"mew" | "pat" | "plop" | "swipe">,
  ) {}

  /** 서랍장 위에 바로 앉힌다(새 판) */
  home() {
    this.cat.put(CHEST_TOP, HOME_FACE);
  }

  /** 구경하던 고양이를 눌렀다: 벌은 없다 — 꿈쩍하며 운다 */
  pat() {
    this.cat.nudge();
    this.sounds.play("mew", 1.2);
  }

  /** 쌓인 틀림만큼 약이 오른다(엉덩이를 씰룩인다) */
  fret(strikes: number) {
    const mood = strikes / STEAL_AT;
    this.cat.setMood(mood);
  }

  /** 다 맞췄다: 소파 등받이 위로 올라간다 */
  perch() {
    this.cat.hopTo(PERCH, HOME_HOP, PERCH_FACE);
  }

  /** 든 것의 짝을 깔고 앉았거나 물고 있다: 이따금 들썩여 눈에 띈다 */
  fidget(now: number) {
    const beat = now / 90;
    if (!this.cat.isBusy && Math.sin(beat) > 0.95) this.cat.nudge();
  }

  /** 규칙이 알린 고양이의 일을 보인다. round: 그 일이 일어난 판(그사이 새 판이 되면 그만둔다) */
  show(event: RoundEvent, round: Round, isStill: () => boolean, raid: RaidScript) {
    const { cat, pile, sounds } = this;
    if (event.type === "sit") {
      const seat = pile.at(event.id, this.spot) ?? CHEST_TOP;
      cat.hopTo(seat, POUNCE, 0.2);
      cat.then(() => sounds.play("plop", 0.9));
      sounds.play("mew", 0.9);
    }
    if (event.type === "shoo") {
      cat.nudge();
      sounds.play("pat");
      this.goHome();
    }
    if (event.type === "snatch") {
      const prey = pile.at(event.id, this.spot) ?? CHEST_TOP,
        { id } = event;
      cat.hopTo(prey, POUNCE, null);
      cat.then(() => {
        // 닿기 전에 뱉을 일이 생겼으면(눌렸다) 물지 않는다
        if (!isStill() || round.sockOf(id)?.where !== "mouth") return;
        pile.give(id, cat.jaw);
        cat.scamper(1.25);
        sounds.play("swipe");
      });
      sounds.play("mew", 1.3);
    }
    if (event.type === "spit") {
      cat.scamper(0);
      pile.throwIn(event.sock, cat.mouth);
      sounds.play("pat", 1.2);
      this.goHome();
    }
    if (event.type === "steal") this.steal(event, isStill, raid);
  }

  /* ─── 내부 ─────────────────────────── */

  private goHome() {
    this.cat.hopTo(CHEST_TOP, HOME_HOP, HOME_FACE);
  }

  // 서랍 앞으로 뛰어내려 한 켤레를 툭 쳐서 꺼낸다 — 두 짝이 도로 바닥에 흩어진다
  private steal(
    event: Extract<RoundEvent, { type: "steal" }>,
    isStill: () => boolean,
    raid: RaidScript,
  ) {
    const { cat } = this;
    raid.onLeap();
    this.sounds.play("mew");
    cat.setMood(0);
    cat.hopTo(CHEST_FOOT, RAID, Math.PI);
    cat.then(() => {
      if (!isStill()) return;
      cat.swat();
      const from = this.dresser.slotAt(event.slot, this.spot);
      this.dresser.take(event.slot);
      event.socks.forEach((sock, order) => this.pile.throwIn(sock, from, order));
      this.sounds.play("swipe");
      raid.onSwat();
    });
    this.goHome();
  }
}
