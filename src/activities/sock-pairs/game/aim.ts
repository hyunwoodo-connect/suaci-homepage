import * as THREE from "three";

import type { Cat } from "./cat";
import type { Probe } from "./debug";
import type { Hero } from "./hero";
import type { Point } from "./hud";
import type { Pile } from "./pile";
import type { Round, Sock, Target } from "./rules";
import type { Stage } from "./stage";

// 손가락이 누른 자리에 무엇이 있나. 눈에 보이는 대로 잡힌다: 양말 그림에 닿으면 그 양말(겹쳤으면 맨 위의 것)이고,
// 살짝 빗나가도 가까운 양말의 보이는 데를 잡아 준다. 끼어든 고양이와 내 발은 둘레를 넉넉히 준다

/** 누른 자리에서 이만큼 안에 있으면 닿은 것으로 친다(px): 고양이 · 내 발 · 양말의 보이는 데 */
const CAT_REACH = 46,
  FOOT_REACH = 44,
  SOCK_REACH = 26;
/** 화면의 자리를 잴 때: 고양이의 몸 가운데 · 바닥에 놓인 양말의 윗면(m) */
const CAT_HIGH = 0.18,
  SOCK_HIGH = 0.1;

/** 누른 자리를 읽는 눈 */
export class Aim {
  private readonly spot = new THREE.Vector3();

  constructor(
    private readonly stage: Stage,
    private readonly pile: Pile,
  ) {}

  /** 캔버스의 그 자리(px)에 있는 것: 끼어든 고양이가 먼저, 그다음 눈에 보이는 양말, 내 발, 손가락이 살짝 빗나간 양말, 구경하는 고양이 */
  targetAt(at: Point, round: Round, cat: Cat, hero: Hero): Target | null {
    const { stage } = this,
      catAt = this.catPoint(cat),
      isCatNear = gap(catAt, at) < CAT_REACH;
    if (isCatNear && round.cat.mode !== "idle") return "cat";
    const hit = stage.hit(at.x, at.y, this.pile.meshes),
      id = hit ? this.pile.idOf(hit) : null;
    if (id !== null) return id;
    const isOnFoot = round.sockOf(round.footId)?.where === "foot",
      footAt = stage.project(hero.foot);
    if (isOnFoot && gap(footAt, at) < FOOT_REACH) return round.footId;
    let best: Target | null = isCatNear ? "cat" : null,
      nearest = SOCK_REACH;
    for (const sock of round.floor)
      for (const [x, z] of round.openOf(sock)) {
        const dot = stage.projectAt(x, SOCK_HIGH, z),
          far = gap(dot, at);
        if (far >= nearest) continue;
        nearest = far;
        best = sock.id;
      }
    return best;
  }

  /** 그 양말이 지금 있는 자리(화면). 더미에 없으면 내 발 */
  pointOf(id: number, hero: Hero): Point {
    const at = this.pile.at(id, this.spot);
    return this.stage.project(at ?? hero.foot);
  }

  /** 시험 창구가 읽는 판: 양말마다 실제로 눌리는 자리를 준다 */
  probe(round: Round, cat: Cat, hero: Hero, now: number): Probe {
    const socks = round.socks
      .filter((sock) => sock.where !== "gone")
      .map((sock) => {
        const at = sock.where === "floor" ? this.openPoint(sock, round, hero) : null;
        return {
          id: sock.id,
          kind: sock.kind,
          where: sock.where,
          ...(at ?? this.pointOf(sock.id, hero)),
        };
      });
    return {
      count: round.count,
      misses: round.missCount,
      isCleared: round.isCleared,
      isBlocked: round.isBlocked(now),
      picked: round.picked,
      socks,
      cat: { mode: round.cat.mode, ...this.catPoint(cat) },
    };
  }

  /* ─── 내부 ─────────────────────────── */

  private catPoint(cat: Cat): Point {
    const { x, y, z } = cat.root.position,
      middle = y + CAT_HIGH;
    return this.stage.projectAt(x, middle, z);
  }

  // 그 양말의 보이는 데 가운데 실제로 눌리는 자리(화면) — 위에 얹힌 것에 가린 점은 거른다
  private openPoint(sock: Sock, round: Round, hero: Hero): Point {
    const points = round.openOf(sock).map(([x, z]) => this.stage.projectAt(x, SOCK_HIGH, z)),
      open = points.find((point) => {
        const hit = this.stage.hit(point.x, point.y, this.pile.meshes);
        return hit !== null && this.pile.idOf(hit) === sock.id;
      });
    return open ?? this.pointOf(sock.id, hero);
  }
}

/* ─── 내부 ─────────────────────────── */

// 화면의 두 점 사이(px)
function gap(one: Point, other: Point): number {
  const across = one.x - other.x,
    down = one.y - other.y;
  return Math.hypot(across, down);
}
