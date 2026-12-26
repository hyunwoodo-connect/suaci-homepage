// 베란다에 쌓인 것들과 그것이 갈 곳. 통은 손앞의 물건을 미는 네 방향에 하나씩 있다

/** 미는 쪽 = 통의 자리: 왼쪽 페트 · 오른쪽 캔 · 위 종이 · 아래 일반쓰레기 */
export type Dir = "left" | "right" | "up" | "down";

/** 통이 열리는 차례 */
export const DIRS: readonly Dir[] = ["left", "right", "up", "down"];

/**
 * 물건: 페트병 · 라벨 안 뗀 페트병 · 캔 · 택배 상자 · 기름 묻은 피자 상자 · 국물 밴 컵라면 용기 ·
 * 고양이가 자는 상자 · 마지막의 큰 상자
 */
export type Kind = "pet" | "petLabel" | "can" | "box" | "pizza" | "cup" | "catBox" | "bigBox";

/** 물건이 들어갈 통 */
export const HOME: Readonly<Record<Kind, Dir>> = {
  pet: "left",
  petLabel: "left",
  can: "right",
  box: "up",
  catBox: "up",
  bigBox: "up",
  pizza: "down",
  cup: "down",
};

/** 밀기 전에 톡 눌러 손봐야 하는 것 → 손본 뒤의 모습(라벨을 떼면 페트병, 고양이를 보내면 빈 상자) */
export const TENDED: Readonly<Partial<Record<Kind, Kind>>> = {
  petLabel: "pet",
  catBox: "box",
};
