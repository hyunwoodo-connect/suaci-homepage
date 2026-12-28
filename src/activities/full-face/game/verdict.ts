import type { Reading } from "./grade";
import type { ProductId } from "./products";

// 한 줄 평: 실제로 어떻게 발랐는지를 읽어서 고른다. 삐져나간 것·짝짝이를 먼저 짚고, 잘 됐으면 가장 공들인 곳을 짚는다.
// 손도 안 댄 제품은 말하지 않는다(사진에 없는 것을 평하지 않게)

/** 평을 고르는 데 쓰는 것 */
export interface Look {
  /** 제품마다 바른 모양(손댄 것만) */
  readings: Readonly<Partial<Record<ProductId, Reading>>>;
  /** 하지 말라는데 바른 것이 있나 */
  hasAvoided: boolean;
  /** 눈썹을 주문받았나(안 받았으면 눈썹 얘기를 하지 않는다) */
  isBrowAsked: boolean;
  /** 이 주문의 끝 한 줄: 잘 됐을 때와 무난했을 때 */
  ends: { good: string; fine: string };
  /** 이번 판의 점수(0~100) */
  score: number;
  /** 머리 모양(헤어밴드면 null) */
  hair: string | null;
  /** 렌즈를 꼈나 */
  hasLens: boolean;
}

const NONE = "그대로 나갔다. 아무도 못 알아본 게 아니라 그냥 그대로였다.";
const HAIR_LINES: Readonly<Record<string, string>> = {
  long: "머리 풀고 렌즈까지 꼈다. 민증 검사를 두 번 받았다.",
  bob: "앞머리까지 내렸다. 엄마가 현관에서 누구냐고 물었다.",
  wave: "웨이브에 렌즈. 오늘 약속이 하나에서 셋이 됐다.",
  pony: "묶었는데 꾸민 티가 난다. 운동 간다는 말은 아무도 안 믿는다.",
};
/** 이보다 높으면 잘한 판이다 */
const GOOD_SCORE = 85;
/** 이보다 높으면 무난한 판이다 */
const FINE_SCORE = 65;

/** 완성한 얼굴에 붙는 한 줄 */
export function verdictOf(look: Look): string {
  const of = (id: ProductId) => {
    const reading = look.readings[id];
    return reading?.isTouched ? reading : null;
  };
  const touched = Object.values(look.readings).filter((reading) => reading.isTouched);
  if (touched.length === 0) return NONE;
  if (look.hasAvoided) return "빼 달라는 걸 발랐다. 손님이 거울을 오래 봤다.";
  const cheek = of("cheek"),
    liner = of("liner"),
    eye = of("eye"),
    glitter = of("glitter"),
    contour = of("contour"),
    brow = of("brow");
  if (cheek && cheek.off > 0.35) return "블러셔가 볼을 넘었다. 열 있냐는 말을 세 번 들었다.";
  if (liner && isLopsided(liner)) return "아이라인 좌우가 다르다. 본인만 모른다.";
  if (eye && isLopsided(eye)) return "한쪽 눈만 출근했다. 나머지 한쪽은 아직 집이다.";
  if (glitter && fill(glitter) > 3) return "눈두덩이 미러볼이 됐다. 조명이 필요 없다.";
  if (contour && contour.off > 0.4) return "쉐딩이 수염이 됐다. 멀리서 보면 다른 사람이다.";
  if (look.isBrowAsked && !brow) return "눈썹이 아직 집에 있다.";
  if (look.hair && look.hasLens && look.score >= GOOD_SCORE) return HAIR_LINES[look.hair];
  if (look.score >= GOOD_SCORE) return look.ends.good;
  if (look.score >= FINE_SCORE) return look.ends.fine;
  const best = (...ids: ProductId[]) => {
    const fills = ids.map((id) => {
      const reading = of(id);
      return reading ? fill(reading) : 0;
    });
    return Math.max(...fills);
  };
  const lip = best("stick", "tint", "gloss"),
    eyes = best("eye", "liner", "lash"),
    cheeks = best("cheek"),
    top = Math.max(lip, eyes, cheeks);
  if (top <= 0) return "피부만 하고 나갔다. 그게 제일 어렵다.";
  if (top === lip) return "립이 다 했다. 컵에 자국을 남기고 다닌다.";
  if (top === eyes) return "눈으로 말하는 사람이 됐다. 말이 좀 많다.";
  return "혈색이 돌아왔다. 어제 잘 잤냐는 말을 들었다.";
}

/* ─── 내부 ─────────────────────────── */

function fill(reading: Reading): number {
  return (reading.sides[0] + reading.sides[1]) / 2;
}

// 한쪽만 한 것인가: 한쪽은 넉넉한데 다른 쪽이 그 절반에 못 미친다
function isLopsided(reading: Reading): boolean {
  const low = Math.min(...reading.sides),
    high = Math.max(...reading.sides);
  return high >= 0.8 && low / high < 0.5;
}
