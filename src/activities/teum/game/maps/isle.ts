import { cutToLand } from "./landCut";
import type { GameMap, MapLand, WaterBalloonSpot } from "./map";
import { V78_MAP } from "./v78";

// 세 마을 섬: 기본 지도(v78)에서 과자 언덕·꽃밭·구름 마을 쪽 반구만 뭍으로 남기고 나머지는 바다로 둔 지도.
// 뭍의 놀이기구 자리는 v78 과 같다 — 다음 놀이기구가 가까이 이어지는 배치를 그대로 쓰려는 것이다

/** 뭍: 세 마을(출발점·방향 180 도·270 도 마을)의 한가운데에서 반구 */
const LAND: MapLand = { dist: 225.8, bear: 225, reach: 90 };

/**
 * 먹으면 성공인 수: 뜬 열 개 가운데 어느 것이든 여섯 개. 열 개를 다 찾아 먹는 것은 힘들다 —
 * 마을을 다 돌지 않아도, 높은 로켓 길 같은 어려운 자리를 건너뛰어도 채워진다
 */
const WATER_BALLOON_GOAL = 6;

/**
 * 물풍선 열 개: 숨기지 않고 놀이기구가 데려다주는 자리에 둔다 — 놀이기구를 타면 그 궤적이 풍선을 지난다
 * (자리와 높이는 놀이기구를 하나씩 타 보고 잰 궤적 위). 마을마다 두셋, 마을 사이 길목에 둘.
 * 가만히 머물러야 닿는 자리(상승 기류 높은 곳)는 쓰지 않는다 — 날던 그대로 지나가며 먹는다
 */
const WATER_BALLOONS: readonly WaterBalloonSpot[] = [
  // ---- 과자 언덕 ----
  // 광장 곁 구름 방석이 튕겨 올리는 꼭대기(45m)
  { dist: 21.8, bear: 123.2, alt: 40 },
  // 상승 기류 기둥 속 낮은 곳 — 멈추지 않고 가로질러 날아도 떠오르는 높이(기둥 안에서 2초면 20m)
  { dist: 52.2, bear: 66.8, alt: 20 },
  // 대포가 쏘아 올린 꼭대기
  { dist: 80.2, bear: 141.6, alt: 39 },
  // 로켓이 쏘아 올리는 길 — 이 위에 suaci 높은 풍선(138m)이 있다. 로켓이 놓기 전(곧게 오르는 동안)의 높이라 어느 쪽에서 타도 지난다
  { dist: 44.6, bear: 261.8, alt: 115 },
  // ---- 꽃밭 ----
  // 열기구에 매달려 올라간 곳
  { dist: 326, bear: 170.6, alt: 19 },
  // 대포가 쏘아 올린 꼭대기
  { dist: 366.7, bear: 194.9, alt: 39 },
  // 과자 언덕에서 오는 길목의 회오리 한가운데(회오리는 가운데를 3m 쯤 돌며 오른다)
  { dist: 240.15, bear: 169.51, alt: 30 },
  // ---- 구름 마을 ----
  // 마을 곁 구름 방석이 튕겨 올리는 꼭대기
  { dist: 334.6, bear: 269.5, alt: 40 },
  // 로켓이 쏘아 올리는 길의 높은 곳(놓인 뒤 2m 넘게 흘러가기 전)
  { dist: 363.3, bear: 281, alt: 140 },
  // 과자 언덕에서 오는 길목의 대포 꼭대기
  { dist: 246.7, bear: 259.4, alt: 39 },
];

/** 세 마을 섬 */
export const ISLE_MAP: GameMap = {
  ...cutToLand(V78_MAP, LAND),
  name: "isle",
  waterBalloons: WATER_BALLOONS,
  waterBalloonGoal: WATER_BALLOON_GOAL,
};
