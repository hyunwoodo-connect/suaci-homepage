// 한 줄 평: 얼마나 발랐는지(제품마다의 도장 수)를 세어서 고른다. 과한 것·짝짝이를 먼저 짚고, 잘 됐으면 가장 공들인 곳을 짚는다

/** 평을 고르는 데 쓰는 것 */
export interface Look {
  /** 제품마다의 도장 수(눈·선은 eyeL·eyeR·linerL·linerR 도) */
  amounts: Readonly<Record<string, number>>;
  /** 머리 모양(헤어밴드면 null) */
  hair: string | null;
  /** 렌즈를 꼈나 */
  hasLens: boolean;
}

const NONE = "그대로 나갔다. 아무도 못 알아본 게 아니라 그냥 그대로였다.",
  GOOD = "친구가 누구냐고 물었다. 두 번 물었다.";
/** 가장 공들인 곳을 가릴 때 쓰는 무게(그 부위를 다 채우는 데 드는 도장 수) */
const LIP_FULL = 1300,
  EYE_FULL = 3600,
  CHEEK_FULL = 100;
const HAIR_LINES: Readonly<Record<string, string>> = {
  long: "머리 풀고 렌즈까지 꼈다. 민증 검사를 두 번 받았다.",
  bob: "앞머리까지 내렸다. 엄마가 현관에서 누구냐고 물었다.",
  wave: "웨이브에 렌즈. 오늘 약속이 하나에서 셋이 됐다.",
  pony: "묶었는데 꾸민 티가 난다. 운동 간다는 말은 아무도 안 믿는다.",
};

/** 완성한 얼굴에 붙는 한 줄 */
export function verdictOf(look: Look): string {
  const of = (...keys: string[]) => keys.reduce((sum, key) => sum + (look.amounts[key] ?? 0), 0);
  const total = Object.entries(look.amounts)
    .filter(([key]) => !/[LR]$/.test(key))
    .reduce((sum, [, value]) => sum + value, 0);
  if (total < 8) return NONE;
  if (of("cheek") > 200) return "블러셔 과다. 열 있냐는 말을 세 번 들었다.";
  if (isLopsided(of("linerL"), of("linerR"), 30, 0.45))
    return "아이라인 좌우가 다르다. 본인만 모른다.";
  if (isLopsided(of("eyeL"), of("eyeR"), 40, 0.25))
    return "한쪽 눈만 출근했다. 나머지 한쪽은 아직 집이다.";
  if (of("glitter") > 150) return "눈두덩이 미러볼이 됐다. 조명이 필요 없다.";
  if (of("contour") > 520) return "쉐딩이 수염이 됐다. 멀리서 보면 다른 사람이다.";
  if (of("brow") < 15) return "눈썹이 아직 집에 있다.";
  if (look.hair && look.hasLens) return HAIR_LINES[look.hair] ?? GOOD;
  const lip = of("stick", "tint") / LIP_FULL,
    eye = of("eye", "liner", "lash") / EYE_FULL,
    cheek = of("cheek") / CHEEK_FULL,
    top = Math.max(lip, eye, cheek);
  if (top <= 0) return GOOD;
  if (top === lip) return "립이 다 했다. 컵에 자국을 남기고 다닌다.";
  if (top === eye) return "눈으로 말하는 사람이 됐다. 말이 좀 많다.";
  return "혈색이 돌아왔다. 어제 잘 잤냐는 말을 들었다.";
}

/* ─── 내부 ─────────────────────────── */

// 한쪽만 한 것인가: 많은 쪽이 atLeast 를 넘는데 적은 쪽이 그 ratio 에 못 미친다
function isLopsided(left: number, right: number, atLeast: number, ratio: number): boolean {
  const low = Math.min(left, right),
    high = Math.max(left, right);
  return high > atLeast && low / high < ratio;
}
