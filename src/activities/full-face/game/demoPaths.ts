import type { FaceData } from "./faceData";
import type { ProductId } from "./products";

// 제품마다 손이 보여 줄 길(층 좌표). 실제로 그렇게 바르면 발리는 길이어야 한다

type Point = readonly [number, number];

/** 그 제품을 바르는 손짓의 길 */
export function demoPath(id: ProductId, face: FaceData): Point[] {
  const { points, eyes, brows } = face,
    width = eyes[0].width,
    [lipLeft, lipTop, lipRight, lipBottom] = face.lipBox,
    lipY = (lipTop + lipBottom) / 2;
  const sweep = (at: Point, reach: number): Point[] => [
    [at[0] - reach, at[1]],
    [at[0] + reach, at[1]],
    [at[0] - reach, at[1]],
    [at[0] + reach, at[1]],
  ];
  const overEyes = (lift: number): Point[] =>
    eyes.flatMap((eye) => sweep([eye.center[0], eye.center[1] - width * lift], width * 0.45));
  const lips: Point[] = [
    [lipLeft, lipY],
    [lipRight, lipY],
    [lipLeft, lipY],
    [lipRight, lipY],
  ];
  const paths: Record<ProductId, Point[]> = {
    base: [
      points.bone[0],
      points.bone[1],
      points.cheek[0],
      points.cheek[1],
      points.jaw[0],
      points.jaw[1],
    ],
    conceal: points.under.flatMap((at) => sweep(at, width * 0.4)),
    brow: brows.flatMap((brow) => brow.slice(0, 5)),
    eye: overEyes(0.28),
    glitter: overEyes(0.28),
    liner: overEyes(0.15),
    lash: overEyes(0.2),
    cheek: points.cheek.flatMap((at) => sweep(at, width * 0.5)),
    contour: [
      points.bone[0],
      points.jaw[0],
      points.bone[0],
      points.bone[1],
      points.jaw[1],
      points.bone[1],
    ],
    high: [points.nose0, points.nose1, points.nose0, points.nose1],
    tint: lips,
    stick: lips,
    gloss: lips,
  };
  return paths[id];
}
