import type { Rng } from "@/lib/game-kit/random";
import { pick, shuffled } from "@/lib/game-kit/random";

import type { SockKind } from "./kinds";
import { GOAL } from "./kinds";
import type { Disc, Lie } from "./layout";
import { covers, depthsOf, findLie, openDots, openingLies } from "./layout";
import type { Prank } from "./plan";
import { lineUp, planPranks } from "./plan";

// 판의 규칙(화면을 모른다). 방바닥에 양말이 흩어져 있다. 한 짝을 누르면 들리고, 같은 무늬의 다른 한 짝을 누르면 켤레가 되어 서랍에 든다.
// 다른 무늬를 누르면 MISS — 둘 다 제자리에 남고 손이 잠깐 묶인다. 맞출수록 바구니에서 새 양말이 쏟아져 더미가 촘촘해진다.
// 고양이는 이따금 양말 위에 눌러앉거나 한 짝을 물고 달아나고(고양이를 누르면 비키고 뱉는다), 틀린 것이 쌓이면 서랍에서 한 켤레를 도로 꺼내 흩는다.
// 마지막 한 짝의 짝은 바닥에 없다 — 처음부터 내 발에 신겨 있다

/** 양말이 있는 곳: 바닥 · 고양이 입 · 내 발 · 서랍(맞췄다) */
export type Where = "floor" | "mouth" | "foot" | "gone";

/** 양말 한 짝 */
export interface Sock extends Lie {
  id: number;
  kind: SockKind;
  /** 놓인 차례 — 클수록 위에 얹혔다 */
  layer: number;
  where: Where;
}

/** 누를 수 있는 것: 양말(id)과 고양이 */
export type Target = number | "cat";

/** 고양이가 하는 짓: 서랍장 위에서 구경 · 양말 위에 눌러앉음 · 한 짝을 물고 달아남 */
export type CatState =
  { mode: "idle" } | { mode: "sit"; sock: number } | { mode: "run"; sock: number; until: number };

/** 판에서 일어난 일 */
export type RoundEvent =
  | { type: "pour"; socks: Sock[] }
  | { type: "pick"; id: number }
  | { type: "drop"; id: number }
  | { type: "pair"; ids: [number, number]; kind: SockKind; slot: number; combo: number }
  | { type: "miss"; ids: [number, number]; strikes: number }
  | { type: "sit"; id: number }
  | { type: "shoo" }
  | { type: "snatch"; id: number }
  | { type: "spit"; sock: Sock }
  | { type: "steal"; kind: SockKind; slot: number; socks: Sock[] }
  | { type: "blocked" }
  | { type: "clear" };

/** 틀린 뒤 손이 묶이는 시간 · 맞춘 두 짝이 만나 말리는 동안 손이 쉬는 시간 · 맞춘 뒤 새 양말이 쏟아지기까지 · 고양이가 움직이기까지(ms) */
export const MISS_MS = 700,
  PAIR_MS = 380,
  POUR_MS = 380,
  CAT_MS = 700;
/** 고양이가 한 짝을 물고 달아나는 시간(ms) */
export const RUN_MS = 4200;
/** 틀린 것이 이만큼 쌓이면 고양이가 서랍에서 한 켤레를 꺼낸다. 이어서 맞출 때마다(두 번째부터) 하나씩 풀린다 — 찍다가 어쩌다 맞은 한 번은 풀어 주지 않는다 */
export const STEAL_AT = 3;
/** 쌓이는 것의 한도 */
const STRIKE_CAP = 5;
/** 맞춘 켤레의 수마다 바닥에 깔아 두는 켤레의 수 — 처음 넷은 넓게, 세 켤레를 맞추면 여덟 켤레가 겹쳐 쌓인다 */
const FLOOR_PAIRS = [4, 5, 7, 8] as const;
/** 이만큼 맞추면 마지막 한 짝(짝은 내 발에 있다)이 혼자 쏟아진다 — 빈 바닥에 한 짝만 남는다 */
const FOOT_FROM = GOAL - 1;
/** 한 짝을 든 채 이만큼 못 찾으면 짝이 꼼지락거려 알려 준다(ms). 틀릴 때마다 당겨지고, 이보다 빨라지지는 않는다 — 안 틀리는 손은 볼 일이 없다 */
const HINT_MS = 7000,
  HINT_STEP_MS = 1000,
  HINT_LEAST_MS = 3000;
/** 눌러앉은 고양이가 가리는 둘레(m) */
const CAT_REACH = 0.3;

/** 한 판 */
export class Round {
  readonly socks: Sock[] = [];
  /** 서랍에 든 켤레(칸 차례대로) */
  readonly drawer: SockKind[] = [];
  /** 들고 있는 한 짝(id) */
  picked: number | null = null;
  cat: CatState = { mode: "idle" };
  /** 쌓인 틀림(고양이가 센다) */
  strikes = 0;
  /** 끝 화면에 적을 것: 틀린 수 · 가장 길게 이어 맞춘 수 */
  missCount = 0;
  bestCombo = 0;
  isCleared = false;
  /** 내 발에 신긴 한 짝(id) */
  readonly footId: number;
  private combo = 0;
  private pickedAt = 0;
  private readonly deck: SockKind[];
  private readonly footKind: SockKind;
  private isFootDealt = false;
  private readonly pranks: Prank[];
  private blockedUntil = 0;
  private pourAt: number | null = null;
  private catAt: number | null = null;
  private stealAt = 0;
  private nextLayer = 0;

  constructor(private readonly rng: Rng) {
    const { openers, deck, foot } = lineUp(rng);
    this.deck = deck;
    this.footKind = foot;
    this.pranks = planPranks(rng);
    // 처음 네 켤레는 넓게 놓는다 — 보자마자 같은 것 둘이 보인다
    const spots = openingLies(rng),
      lies = shuffled(spots, rng);
    openers.forEach((kind, order) => {
      const first = order * 2;
      this.add(kind, lies[first]);
      const second = first + 1;
      this.add(kind, lies[second]);
    });
    const worn = this.add(foot, { x: 0, z: 0, turn: 0, isMirrored: false });
    worn.where = "foot";
    this.footId = worn.id;
  }

  /** 내 발의 것만 남았나(바닥에는 그 짝 하나뿐이다) */
  get isFootLeft(): boolean {
    return this.isFootDealt && !this.isCleared && this.livePairs() === 0;
  }

  /** 서랍에 넣은 켤레의 수 */
  get count(): number {
    return this.drawer.length;
  }

  /** 틀려서 손이 묶였나 */
  isBlocked(now: number): boolean {
    return now < this.blockedUntil;
  }

  /** 그 양말 */
  sockOf(id: number): Sock | undefined {
    return this.socks.find((sock) => sock.id === id);
  }

  /** 바닥에 있는 양말들(밑에서부터) */
  get floor(): Sock[] {
    return this.socks
      .filter((sock) => sock.where === "floor")
      .sort((one, other) => one.layer - other.layer);
  }

  /** 시연에 쓸 첫 켤레의 두 짝 */
  get firstPair(): [Sock, Sock] {
    return [this.socks[0], this.socks[1]];
  }

  /** 그 양말의 안 가린 점들(바닥의 자리) — 위에 얹힌 양말과 눌러앉은 고양이가 가린다 */
  openOf(sock: Sock): [number, number][] {
    const uppers = this.floor.filter((other) => other.layer > sock.layer),
      blocks = this.catBlocks();
    return openDots(sock, uppers, blocks);
  }

  /** 바닥에 놓인 양말마다 몇 겹 위에 얹혔나(id → 겹) */
  depths(): Map<number, number> {
    const laid = this.floor,
      depths = depthsOf(laid);
    return new Map(laid.map((sock, order) => [sock.id, depths[order]]));
  }

  /** 바닥의 그 점을 누르면 닿는 것: 눌러앉은 고양이, 아니면 맨 위의 양말 */
  targetAt(x: number, z: number): Target | null {
    if (this.catBlocks().some((disc) => Math.hypot(disc.x - x, disc.z - z) < disc.reach))
      return "cat";
    const top = this.floor.reverse().find((sock) => covers(sock, x, z));
    return top?.id ?? null;
  }

  /** 그것을 눌렀다 */
  tap(target: Target, now: number): RoundEvent[] {
    if (this.isCleared) return [];
    if (now < this.blockedUntil) return [{ type: "blocked" }];
    if (target === "cat") return this.shoo();
    const sock = this.sockOf(target);
    if (!sock || sock.where === "gone" || sock.where === "mouth") return [];
    // 내 발의 한 짝은 짝이 바닥에 나온 뒤에야 벗는다
    if (sock.where === "foot" && !this.isFootDealt) return [];
    if (this.cat.mode === "sit" && this.cat.sock === sock.id) return this.shoo();
    if (this.picked === null) {
      this.picked = sock.id;
      this.pickedAt = now;
      return [{ type: "pick", id: sock.id }];
    }
    if (this.picked === sock.id) {
      this.picked = null;
      return [{ type: "drop", id: sock.id }];
    }
    const held = this.sockOf(this.picked);
    if (!held) return [];
    this.picked = null;
    return held.kind === sock.kind ? this.pair(held, sock, now) : this.miss(held, sock, now);
  }

  /** 든 것의 짝을 오래 못 찾고 있으면 알려 줄 것: 짝(바닥·내 발)이나, 짝을 깔고 앉았거나 문 고양이 */
  hintAt(now: number): Target | null {
    const held = this.picked === null ? undefined : this.sockOf(this.picked),
      sooner = this.missCount * HINT_STEP_MS,
      early = HINT_MS - sooner,
      wait = early > HINT_LEAST_MS ? early : HINT_LEAST_MS;
    if (!held || now - this.pickedAt < wait) return null;
    const mate = this.socks.find(
      (sock) => sock.kind === held.kind && sock.id !== held.id && sock.where !== "gone",
    );
    if (!mate) return null;
    const isCatOn = this.cat.mode !== "idle" && this.cat.sock === mate.id;
    return isCatOn ? "cat" : mate.id;
  }

  /** 시간이 흘러 생긴 일: 새 양말이 쏟아지고, 고양이가 끼어들고, 물고 간 것을 뱉는다 */
  step(now: number): RoundEvent[] {
    if (this.isCleared) return [];
    let poured: RoundEvent[] = [],
      stolen: RoundEvent[] = [],
      spat: RoundEvent[] = [],
      pranked: RoundEvent[] = [];
    if (this.pourAt !== null && now >= this.pourAt) {
      this.pourAt = null;
      poured = this.pour();
    }
    if (this.strikes >= STEAL_AT && this.drawer.length > 0 && now >= this.stealAt)
      stolen = this.steal();
    if (this.cat.mode === "run" && now >= this.cat.until) spat = this.spit();
    if (this.catAt !== null && now >= this.catAt) {
      this.catAt = null;
      pranked = this.prank(now);
    }
    return [...poured, ...stolen, ...spat, ...pranked];
  }

  /* ─── 내부 ─────────────────────────── */

  private add(kind: SockKind, lie: Lie): Sock {
    const sock: Sock = {
      ...lie,
      id: this.socks.length,
      kind,
      layer: this.nextLayer,
      where: "floor",
    };
    this.nextLayer += 1;
    this.socks.push(sock);
    return sock;
  }

  // 바닥의 빈 데나 더미 위에 새로 놓는다. 맞출수록 밑의 것이 더 묻혀도 된다
  private drop(kind: SockKind): Sock {
    const least = this.count < 2 ? 5 : this.count < 4 ? 4 : 3,
      lie = findLie(this.rng, this.floor, least);
    return this.add(kind, lie);
  }

  private catBlocks(): Disc[] {
    if (this.cat.mode !== "sit") return [];
    const under = this.sockOf(this.cat.sock);
    return under ? [{ x: under.x, z: under.z, reach: CAT_REACH }] : [];
  }

  private pair(held: Sock, sock: Sock, now: number): RoundEvent[] {
    held.where = "gone";
    sock.where = "gone";
    const slot = this.drawer.length;
    this.drawer.push(sock.kind);
    this.combo += 1;
    this.bestCombo = Math.max(this.bestCombo, this.combo);
    this.blockedUntil = now + PAIR_MS;
    if (this.combo > 1 && this.strikes > 0) this.strikes -= 1;
    const events: RoundEvent[] = [
      { type: "pair", ids: [held.id, sock.id], kind: sock.kind, slot, combo: this.combo },
    ];
    if (this.drawer.length >= GOAL) {
      this.isCleared = true;
      events.push({ type: "clear" });
      return events;
    }
    this.pourAt = now + POUR_MS;
    this.stealAt = now + POUR_MS;
    const next = this.pranks[0];
    if (next && this.count >= next.at && this.cat.mode === "idle") this.catAt = now + CAT_MS;
    return events;
  }

  private miss(held: Sock, sock: Sock, now: number): RoundEvent[] {
    this.missCount += 1;
    this.combo = 0;
    if (this.strikes < STRIKE_CAP) this.strikes += 1;
    this.blockedUntil = now + MISS_MS;
    this.stealAt = now + MISS_MS;
    return [{ type: "miss", ids: [held.id, sock.id], strikes: this.strikes }];
  }

  // 바닥의 켤레가 모자라면 바구니에서 더 쏟는다. 끝이 가까우면 짝 없는 마지막 한 짝도 나온다
  private pour(): RoundEvent[] {
    const last = FLOOR_PAIRS.length - 1,
      wanted = FLOOR_PAIRS[Math.min(this.count, last)],
      poured: Sock[] = [];
    let lying = this.livePairs();
    while (lying < wanted && this.deck.length > 0) {
      const kind = this.deck.shift();
      if (!kind) break;
      const one = this.drop(kind),
        other = this.drop(kind);
      poured.push(one, other);
      lying += 1;
    }
    if (this.count >= FOOT_FROM && !this.isFootDealt) {
      this.isFootDealt = true;
      const last = this.drop(this.footKind);
      poured.push(last);
    }
    return poured.length > 0 ? [{ type: "pour", socks: poured }] : [];
  }

  // 아직 못 맞춘 켤레의 수(내 발의 것은 빼고)
  private livePairs(): number {
    const live = this.socks.filter((sock) => sock.where !== "gone" && sock.kind !== this.footKind);
    return live.length / 2;
  }

  // 틀린 것이 찼다: 고양이가 서랍에서 맨 뒤 켤레를 꺼내 바닥에 도로 흩는다
  private steal(): RoundEvent[] {
    const kind = this.drawer.pop();
    if (!kind) return [];
    this.strikes -= STEAL_AT;
    this.combo = 0;
    // 하던 짓은 그만둔다: 물고 있던 것은 뱉고, 앉아 있던 데서는 일어난다
    const events: RoundEvent[] = this.spit();
    this.cat = { mode: "idle" };
    const socks = [this.drop(kind), this.drop(kind)];
    events.push({ type: "steal", kind, slot: this.drawer.length, socks });
    return events;
  }

  // 고양이가 끼어든다: 잘 보이는 한 짝 위에 눌러앉거나, 한 짝을 물고 달아난다
  private prank(now: number): RoundEvent[] {
    const next = this.pranks[0];
    if (!next || this.cat.mode !== "idle") return [];
    const free = this.floor.filter((sock) => sock.id !== this.picked);
    if (free.length < 2) return [];
    this.pranks.shift();
    if (next.act === "sit") {
      // 가장 덜 가린 것에 앉는다 — 앉은 것이 잘 보인다
      const open = free.map((sock) => this.openOf(sock).length),
        most = Math.max(...open),
        seat = free[open.indexOf(most)];
      this.cat = { mode: "sit", sock: seat.id };
      return [{ type: "sit", id: seat.id }];
    }
    const prey = pick(free, this.rng);
    prey.where = "mouth";
    this.cat = { mode: "run", sock: prey.id, until: now + RUN_MS };
    return [{ type: "snatch", id: prey.id }];
  }

  // 고양이를 눌렀다: 앉아 있었으면 비키고, 물고 있었으면 뱉는다
  private shoo(): RoundEvent[] {
    if (this.cat.mode === "run") return this.spit();
    if (this.cat.mode !== "sit") return [];
    this.cat = { mode: "idle" };
    return [{ type: "shoo" }];
  }

  private spit(): RoundEvent[] {
    if (this.cat.mode !== "run") return [];
    const sock = this.sockOf(this.cat.sock);
    this.cat = { mode: "idle" };
    if (!sock) return [];
    const lie = findLie(this.rng, this.floor, 4);
    Object.assign(sock, lie, { where: "floor", layer: this.nextLayer });
    this.nextLayer += 1;
    return [{ type: "spit", sock }];
  }
}
