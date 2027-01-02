// 디렉터가 남긴 점수 파일을 계산한다. 합을 사람이나 에이전트가 암산하면 기준선 근처에서 틀린다.
// 사용: node score.mjs <점수.json> [<점수.json> ...]   — 모두 통과면 0, 하나라도 떨어지면 1 로 끝난다
import fs from "node:fs";

/** 통과선. 오너가 정했다(2027-01-01) */
const PASS = 7.5;
/** 어느 항목도 이 아래면 안 된다. 한 곳의 구멍을 다른 곳의 점수로 메우지 못하게 */
const FLOOR = 7;
/** rubric.md 의 표와 같아야 한다. 합은 10 */
const WEIGHTS = {
  first10: 1.25,
  input: 1.25,
  juice: 1,
  body: 1.25,
  fair: 1,
  arc: 1,
  humor: 1,
  ending: 0.75,
  touch: 0.5,
  solid: 0.5,
  screens: 0.5,
};

const files = process.argv.slice(2);
if (files.length === 0) {
  console.error("사용: node score.mjs <점수.json> ...");
  process.exit(2);
}
let hasFailed = false;
for (const file of files) {
  const { game, round, scores, fails, musts } = JSON.parse(fs.readFileSync(file, "utf8"));
  const wrong = Object.keys(WEIGHTS).filter(
    (key) => typeof scores?.[key] !== "number" || scores[key] < 0 || scores[key] > 10,
  );
  const unknown = Object.keys(scores ?? {}).filter((key) => !(key in WEIGHTS));
  if (wrong.length + unknown.length > 0 || !Array.isArray(fails) || !Array.isArray(musts)) {
    console.error(
      `${file}: 점수 파일이 잘못됐다 — 빠졌거나 0~10 이 아닌 항목 [${wrong}] · 모르는 항목 [${unknown}] · fails 와 musts 는 배열이어야 한다`,
    );
    hasFailed = true;
    continue;
  }
  const sum = Object.entries(WEIGHTS).reduce((all, [key, weight]) => all + scores[key] * weight, 0);
  const total = sum / 10;
  const low = Object.keys(WEIGHTS).filter((key) => scores[key] < FLOOR);
  const isPassed = total >= PASS && low.length === 0 && fails.length === 0 && musts.length === 0;
  if (!isPassed) hasFailed = true;
  // 잃은 점수가 큰 차례 — 다음에 어디를 고칠지
  const losses = Object.entries(WEIGHTS)
    .map(([key, weight]) => ({ key, lost: ((10 - scores[key]) * weight) / 10 }))
    .sort((a, b) => b.lost - a.lost)
    .slice(0, 3)
    .map(({ key, lost }) => `${key} ${scores[key]}점(-${lost.toFixed(2)})`);
  console.log(
    `${isPassed ? "통과" : "탈락"} ${game} ${round}회차 ${total.toFixed(2)} / 통과선 ${PASS}`,
  );
  console.log(`  많이 잃은 곳: ${losses.join(" · ")}`);
  for (const key of low) console.log(`  ${FLOOR}점 아래: ${key} ${scores[key]}점`);
  for (const fail of fails) console.log(`  바로 탈락: ${fail}`);
  for (const must of musts) console.log(`  꼭 고칠 것: ${must}`);
}
process.exit(hasFailed ? 1 : 0);
