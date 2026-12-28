// 얼굴 그림 위의 자리를 적는 모양. 좌표는 모두 층 그림(1050×1400) 기준이다

/** 점 하나: [x, y] */
export type Point = readonly [number, number];

/** 눈 하나: 가운데, 너비, 눈 둘레 */
export interface EyeSpot {
  center: Point;
  width: number;
  ring: readonly Point[];
}

/** 얼굴에서 이름으로 찾는 자리(왼쪽·오른쪽이 있는 것은 그 순서) */
export interface FacePoints {
  nose0: Point;
  nose1: Point;
  tip: Point;
  cheek: readonly [Point, Point];
  bone: readonly [Point, Point];
  jaw: readonly [Point, Point];
  chin: Point;
  fore: Point;
  under: readonly [Point, Point];
  temple: readonly [Point, Point];
  philtrum: Point;
}

/** 얼굴 하나의 자리 */
export interface FaceData {
  /** 왼쪽 눈, 오른쪽 눈(보는 쪽에서) */
  eyes: readonly [EyeSpot, EyeSpot];
  brows: readonly (readonly Point[])[];
  /** 피부색(rgb) */
  skin: readonly [number, number, number];
  /** 입술 둘레(윗입술 → 아랫입술) */
  lip: readonly Point[];
  /** 입술을 두르는 상자: [왼쪽, 위, 오른쪽, 아래] */
  lipBox: readonly [number, number, number, number];
  /** 눈동자: [x, y, 반지름] */
  iris: readonly (readonly [number, number, number])[];
  points: FacePoints;
}
