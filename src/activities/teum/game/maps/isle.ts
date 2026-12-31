import { cutToLand } from "./landCut";
import type { GameMap, MapLand, WaterBalloonSpot } from "./map";
import { V78_MAP } from "./v78";

// 세 마을 섬: 기본 지도(v78)에서 과자 언덕·꽃밭·구름 마을 쪽 반구만 뭍으로 남기고 나머지는 바다로 둔 지도.
// 뭍의 놀이기구 자리는 v78 과 같다 — 다음 놀이기구가 가까이 이어지는 배치를 그대로 쓰려는 것이다

/** 뭍: 세 마을(출발점·방향 180 도·270 도 마을)의 한가운데에서 반구 */
const LAND: MapLand = { dist: 225.8, bear: 225, reach: 90 };

/**
 * 먹으면 성공인 수: 뜬 것 가운데 어느 것이든 여덟 개. 한 판에는 마을마다 다섯만 뜨니(PER_TOWN) 한 마을로는 모자라
 * 다른 마을로 건너가야 한다. 어느 자리에 뜨는지는 판마다 다르다
 */
const WATER_BALLOON_GOAL = 8,
  PER_TOWN = 5;

/** 그냥 떠다니다 지나가며 먹는 낮은 물풍선의 높이(m) — 머리 바로 위. 땅에서도, 내려오는 길에도 닿는다 */
const LOW = 4;
/** 출발 자리 바로 앞 첫 물풍선의 높이(m) — 조금 더 낮아, 엄지가 옆으로 치우쳐도 스치며 먹는다 */
const FIRST = 2.5;
/**
 * 놀이기구 위 물풍선의 높이(m). 끌기를 쥔 채 타면 오르는 동안 몸이 앞으로 흘러간다 — 여덟 방향에서 타 보고 잰 길이
 * 아직 한데 모여 있는 높이에 둔다(구름 방석은 10m 까지 3m 안에 모였다가 40m 에서 16~34m 로 벌어지고, 기류는 5m 에서 1m 안이다가
 * 10m 에서 3~8m, 17m 쯤에서 기둥 밖으로 밀려 나온다. 열기구는 들어선 방향에 따라 5m 와 10m 에서 엇갈려 그 사이에 둔다).
 * 놀이기구 곁을 그냥 지나가서는 닿지 않는다 — 타야 먹는다
 */
const PAD = 9,
  THERMAL = 7,
  HOT_AIR = 7;
/** 상승 기류 기둥의 반경(m) — 위에서 기둥에 들어서 꼭대기로 실려 가도 그 속 물풍선은 먹는다 */
const THERMAL_WIDE = 5.5;

/**
 * 물풍선: 숨기지 않는다. 두 가지 자리에 둔다.
 * ① 놀이기구가 데려다주는 자리 — 놀이기구를 타면 그 궤적이 풍선을 지난다(자리와 높이는 하나씩 타 보고 잰 궤적 위).
 * ② 낮은 자리(LOW) — 마을마다 출발 자리 바로 앞에 하나(앞으로 끌기만 해도 첫 물풍선이 터진다),
 *    그리고 놀이기구 사이 빈 풀밭에 넷~다섯. 낮은 것끼리 55m 넘게 떨어뜨렸다. 놀이기구·큰 조형물 자리와는 12m 넘게 띄웠다.
 * 마을 사이 길목의 것은 다른 마을로 건너가는 사람의 몫이다
 */
const WATER_BALLOONS: readonly WaterBalloonSpot[] = [
  // ---- 과자 언덕(마을 0) ----
  // 출발 자리 바로 앞(15m) — 소원 나무 앞
  { dist: 2.3, bear: 200, alt: FIRST },
  // 광장 곁 구름 방석이 튕겨 올리는 길
  { dist: 21.8, bear: 123.2, alt: PAD },
  // 상승 기류 기둥 속 낮은 곳 — 멈추지 않고 가로질러 날아도 떠오르는 높이
  { dist: 52.2, bear: 66.8, alt: THERMAL, column: THERMAL_WIDE },
  // 대포 곁 구름 방석이 튕겨 올리는 길
  { dist: 80.2, bear: 141.6, alt: PAD },
  // 로켓이 쏘아 올리는 길 — 이 위에 suaci 높은 풍선(138m)이 있다. 로켓이 놓기 전(곧게 오르는 동안)의 높이라 어느 쪽에서 타도 지난다
  { dist: 44.6, bear: 261.8, alt: 115 },
  // 낮은 자리 넷: 기류로 가는 길의 풀밭(구름 구멍을 비켜서 — 다음 물풍선으로 곧장 가도 구멍에 빠지지 않는다) · 우체통 앞 · 씨앗밭 앞 · 종 놀이 앞
  { dist: 22, bear: 76, alt: LOW },
  { dist: 27, bear: 335.1, alt: LOW },
  { dist: 57, bear: 351.5, alt: LOW },
  { dist: 60.6, bear: 32.9, alt: LOW },
  // ---- 꽃밭(마을 3) ----
  // 출발 자리 바로 앞(15m) — 과일 더미를 왼쪽에 두고 트인 쪽
  { dist: 374.6, bear: 181.8, alt: FIRST },
  // 열기구에 매달려 떠오르는 길
  { dist: 326, bear: 170.6, alt: HOT_AIR },
  // 대포 곁 구름 방석이 튕겨 올리는 길
  { dist: 366.7, bear: 194.9, alt: PAD },
  // 낮은 자리 다섯: 마을 오른쪽 풀밭을 따라 셋 · 로켓 너머 · 바람길 앞
  { dist: 363.4, bear: 188.5, alt: LOW },
  { dist: 336.4, bear: 190.4, alt: LOW },
  { dist: 341.6, bear: 182.1, alt: LOW },
  { dist: 312.5, bear: 178.9, alt: LOW },
  { dist: 395.4, bear: 188, alt: LOW },
  // 과자 언덕에서 오는 길목의 회오리 한가운데(회오리는 가운데를 3m 쯤 돌며 오른다)
  { dist: 240.15, bear: 169.51, alt: 30 },
  // ---- 구름 마을(마을 4) ----
  // 출발 자리 바로 앞(15m) — 케이크를 왼쪽에 두고 트인 쪽
  { dist: 381.4, bear: 272.1, alt: FIRST },
  // 마을 곁 구름 방석이 튕겨 올리는 길
  { dist: 334.6, bear: 269.5, alt: PAD },
  // 로켓이 쏘아 올리는 길의 높은 곳(놓인 뒤 2m 넘게 흘러가기 전)
  { dist: 363.3, bear: 281, alt: 140 },
  // 낮은 자리 넷: 날개 곁 · 구름다리 앞 · 기류 앞 · 바람길 앞
  { dist: 398.8, bear: 267.1, alt: LOW },
  { dist: 366.1, bear: 263.1, alt: LOW },
  { dist: 327.9, bear: 259.6, alt: LOW },
  { dist: 348, bear: 275.2, alt: LOW },
  // 과자 언덕에서 오는 길목의 대포 곁 구름 방석이 튕겨 올리는 길
  { dist: 246.7, bear: 259.4, alt: PAD },
];

/** 구름 마을(마을 4)은 한가운데 케이크가 커서(반지름 18m) 20m 곁에 서면 첫 화면을 다 가린다 — 그 밖에 선다 */
const START_AWAY: Readonly<Record<number, number>> = { 4: 38 };

/** 세 마을 섬 */
export const ISLE_MAP: GameMap = {
  ...cutToLand(V78_MAP, LAND),
  name: "isle",
  waterBalloons: WATER_BALLOONS,
  waterBalloonGoal: WATER_BALLOON_GOAL,
  waterBalloonsPerTown: PER_TOWN,
  startAway: START_AWAY,
};
