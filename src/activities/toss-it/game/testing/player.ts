import type { Throw } from "../flick";
import { HAND, FAR_REACH, NEAR_REACH } from "../flick";
import { rimHeight } from "../flight";
import type { Round } from "../round";
import { beginRound, catAct, stepRound } from "../round";

// 테스트용 선수: 판정을 그대로 돌려 보며 겨누는 봇과, 거기에 사람의 떨림·느림·바람 오판을 섞은 모형

const TICK = 1 / 60;

/** 0..1 을 내는 씨앗 있는 주사위 */
export function dice(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

/** 그 던지기가 테두리 높이를 지날 때 통에서 얼마나 벗어나나(m) — 판을 복사해 돌려 본다. windSeen: 바람을 얼마나 믿나(0..1) */
function missOf(round: Round, input: Throw, windSeen: number) {
  const copy = structuredClone(round);
  copy.spot = { ...copy.spot, wind: copy.spot.wind * windSeen };
  copy.phase = "aim";
  copy.queued = null;
  let pending: Throw | null = input;
  for (let i = 0; i < 600; i += 1) {
    const ball = copy.ball;
    const before = ball ? { x: ball.x, z: ball.z, y: ball.y } : null;
    const events = stepRound(copy, TICK, pending);
    pending = null;
    const top = rimHeight(copy.target);
    if (events.some((e) => e.type === "goal")) return { right: 0, far: 0, isGoal: true };
    if (before && ball && ball.vy < 0 && ball.y <= top + 0.05) {
      const dx = ball.x - copy.target.x,
        dz = ball.z - copy.target.z;
      return { right: dx, far: -dz, isGoal: false };
    }
    if (events.some((e) => e.type === "miss")) break;
  }
  return { right: 9, far: 9, isGoal: false };
}

/** 지금 던지면 들어가는 던지기를 찾는다(몇 번 고쳐 겨눈다). 못 찾으면 가장 가까운 것 */
export function solve(round: Round, windSeen = 1): Throw {
  const { target } = round;
  const dx = target.x - HAND.x,
    dz = HAND.z - target.z,
    reach = Math.hypot(dx, dz);
  let yaw = Math.atan2(dx, dz),
    power = (reach - NEAR_REACH) / (FAR_REACH - NEAR_REACH);
  for (let i = 0; i < 7; i += 1) {
    const off = missOf(round, { yaw, power }, windSeen);
    if (off.isGoal && i >= 2) break;
    yaw -= (off.right / reach) * 0.8;
    power -= (off.far / (FAR_REACH - NEAR_REACH)) * 0.8;
    power = Math.min(1, Math.max(0, power));
  }
  return { yaw, power };
}

/** 선수의 솜씨 */
export interface Skill {
  /** 겨누는 데 드는 시간(초)과 새 보고서를 읽는 시간 */
  aimSeconds: number;
  readSeconds: number;
  /** 손 떨림: 각(라디안)과 세기의 표준편차 */
  yawShake: number;
  powerShake: number;
  /** 그 보고서에서 n 번째 던질 때 바람을 얼마나 읽나(0..1) — 점선이 휘어 보이므로 처음부터 대강은 읽는다 */
  windRead: readonly number[];
  /** 고양이를 얼마나 보나: 안 본다 · 통 안에 앉아 있으면 기다린다 · 예고까지 읽는다 */
  catSense: "none" | "sitting" | "beat";
}

/** 게임이 처음인 사람: 느리고 손이 많이 떨린다(겨누는 시간은 진짜 터치로 잰 손에 맞췄다: 생각 + 끄는 동작) */
export const NOVICE: Skill = {
  aimSeconds: 2.2,
  readSeconds: 0.8,
  yawShake: 0.04,
  powerShake: 0.048,
  windRead: [0.6, 0.85, 1],
  catSense: "none",
};

/** 처음 해 보는 보통 사람 */
export const CASUAL: Skill = {
  aimSeconds: 1.5,
  readSeconds: 0.5,
  yawShake: 0.028,
  powerShake: 0.034,
  windRead: [0.7, 1],
  catSense: "sitting",
};

/** 여러 판 해 본 사람 */
export const EXPERT: Skill = {
  aimSeconds: 0.5,
  readSeconds: 0.1,
  yawShake: 0.017,
  powerShake: 0.019,
  windRead: [0.95, 1],
  catSense: "beat",
};

/** 그 솜씨로 한 판을 끝까지 논다. 걸린 시간(초)과 던진 수를 돌려준다 */
export function play(round: Round, skill: Skill, roll: () => number) {
  let time = 0,
    wait = skill.aimSeconds,
    triesHere = 0,
    spotWas = round.at,
    stageWas = round.spot.stage;
  const bell = () => {
    const a = roll() + roll() + roll() + roll() - 2;
    return a * 1.73;
  };
  beginRound(round);
  while (round.phase !== "done" && time < 400) {
    let input: Throw | null = null;
    if (round.at !== spotWas) {
      const isNewReport = round.spot.stage !== stageWas;
      spotWas = round.at;
      if (isNewReport) triesHere = 0;
      wait += isNewReport ? skill.readSeconds : 0;
      stageWas = round.spot.stage;
    }
    if (round.phase === "aim") {
      wait -= TICK;
      if (wait <= 0 && isCatClear(round, skill)) {
        const seen = skill.windRead[Math.min(triesHere, skill.windRead.length - 1)];
        const aimed = solve(round, seen);
        input = {
          yaw: aimed.yaw + bell() * skill.yawShake,
          power: Math.min(1, Math.max(0, aimed.power + bell() * skill.powerShake)),
        };
        triesHere += 1;
        wait = skill.aimSeconds;
      }
    }
    stepRound(round, TICK, input);
    time += TICK;
  }
  return { seconds: time, throws: round.throws, catHits: round.catHits };
}

function isCatClear(round: Round, skill: Skill): boolean {
  if (!round.spot.hasCat || skill.catSense === "none") return true;
  const { act } = catAct(round);
  if (skill.catSense === "sitting") return act !== "in";
  return act === "away";
}
