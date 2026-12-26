import * as THREE from "three";

import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import type { Bump } from "./blanket";
import { swing } from "./curve";
import type { Round, ThingKind } from "./round";
import { tellShare } from "./round";
import { SPOTS } from "./spots";

// 곧 솟을 자리의 들썩임: 솟기 조금 전부터 그 자리에서 작은 고리가 새어 나오고 이불이 볼록해진다.
// 빨리 끄는 손이 빈 화면을 기다리지 않고 다음 자리로 먼저 가 있게 한다

/** 한꺼번에 솟는 것(셋)마다 고리 둘 */
const RINGS = 6;
/** 방이 이만큼 밝아지면(0..1) 고리가 다 짙어진다 */
const DEEP_BY = 0.3;
/** 고리가 뜨는 높이(m) — 솟은 물건의 가운데 */
const MIDDLE = 0.27;

/** 고리의 색: 새벽에는 빛처럼 밝게, 방이 환해지면 밝은 이불에 묻히지 않게 짙게 */
const NIGHT = { alarm: new THREE.Color("#ffd98a"), phone: new THREE.Color("#8ff5ff") },
  DAY = { alarm: new THREE.Color("#e0420c"), phone: new THREE.Color("#0a7f96") };

/** 그 종류의 고리 색을 방의 밝기(day 0..1)에 맞춰 out 에 담는다 */
export function ringColor(kind: ThingKind, day: number, out: THREE.Color) {
  const key = kind === "phone" ? "phone" : "alarm";
  out.lerpColors(NIGHT[key], DAY[key], day);
}

/** 곧 솟을 자리의 들썩임 */
export class Tells {
  readonly root = new THREE.Group();
  private readonly rings: THREE.Sprite[] = [];

  /** wave: 고리 그림(굵은 것) */
  constructor(wave: THREE.Texture) {
    for (let i = 0; i < RINGS; i += 1) {
      const material = new THREE.SpriteMaterial({
        map: wave,
        transparent: true,
        depthWrite: false,
        depthTest: false,
      });
      const ring = new THREE.Sprite(material);
      ring.renderOrder = 7;
      ring.visible = false;
      this.rings.push(ring);
      this.root.add(ring);
    }
  }

  /** 곧 솟을 자리마다 고리를 둔다 */
  update(round: Round, time: number, day: number) {
    const near = tellShare(round);
    this.rings.forEach((ring, i) => {
      const order = (i - (i % 2)) / 2,
        coming = round.mode === "play" ? round.coming[order] : undefined;
      ring.visible = coming !== undefined && (i % 2 === 0 || !REDUCED_MOTION);
      if (!coming || !ring.visible) return;
      const [x, y, z] = SPOTS[coming.spot].at;
      const height = y + MIDDLE,
        front = z + 0.05;
      ring.position.set(x, height, front);
      // 솟을 때가 가까울수록 빨리, 또렷하게 뛴다
      const beat = (time * (2.4 + near * 2) + (i % 2) * 0.5) % 1,
        phase = REDUCED_MOTION ? 0.6 : beat,
        size = 0.21 + phase * 0.52;
      ring.scale.setScalar(size);
      ring.material.opacity = (1 - phase * 0.7) * (0.5 + near * 0.5);
      // 방이 밝아지기 시작하면 바로 짙게 — 밝은 이불 위에서 가장 먼저 묻히는 것이 이 고리다
      const early = day / DEEP_BY,
        shade = Math.min(1, early);
      ringColor(coming.kind, shade, ring.material.color);
    });
  }

  /** 이불 밑에서 올라오는 것은 이불을 볼록하게 민다 */
  addBumps(round: Round, time: number, bumps: Bump[]) {
    if (round.mode !== "play") return;
    const near = tellShare(round);
    for (const { spot } of round.coming) {
      if (SPOTS[spot].kind !== "blanket") continue;
      const [x, , z] = SPOTS[spot].at;
      const wiggle = REDUCED_MOTION ? 0 : swing(time, 34, 0.02, spot);
      const top = 0.79 + near * 0.13 + wiggle * near;
      bumps.push({ x, z, radius: 0.12, top });
    }
  }

  /** 치운다 */
  dispose() {
    for (const ring of this.rings) ring.material.dispose();
  }
}
