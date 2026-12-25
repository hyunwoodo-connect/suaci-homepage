// 자는 자세 다섯: 알람을 끌수록 점점 흐트러진다. 값은 뼈를 돌리는 각(라디안)이고, 자세 사이는 천천히 섞는다

/** 누운 자세 하나. 왼쪽·오른쪽은 자는 사람의 것 */
export interface SleepPose {
  /** 몸통을 축으로 구른 각(0 = 천장 보기) */
  roll: number;
  /** 몸이 옆으로 밀려난 거리와, 몸 가운데의 높이(m) */
  x: number;
  rise: number;
  /** 이불 윗자락이 올라간 길이(m). 음수면 걷어찼다 */
  pull: number;
  /** 팔: 앞으로 든 각, 내린 정도(1 = 차렷, 0 = 옆으로, -1 = 만세), 팔꿈치 */
  armL: number;
  armR: number;
  downL: number;
  downR: number;
  elbowL: number;
  elbowR: number;
  /** 다리: 앞으로 든 각, 벌린 각, 무릎 */
  legL: number;
  legR: number;
  spreadL: number;
  spreadR: number;
  kneeL: number;
  kneeR: number;
  /** 고개를 돌린 각 */
  face: number;
  /** 다리가 이불 밖에 나와 있나(0..1) */
  outL: number;
  outR: number;
}

const STILL: SleepPose = {
  roll: 0,
  x: 0,
  rise: 0,
  pull: 0,
  armL: 0.45,
  armR: 0.45,
  downL: 0.75,
  downR: 0.75,
  elbowL: 0.9,
  elbowR: 0.9,
  legL: 0,
  legR: 0,
  spreadL: 0.08,
  spreadR: 0.08,
  kneeL: 0,
  kneeR: 0,
  face: 0,
  outL: 0,
  outR: 0,
};

/** 차례대로 바뀌는 자세 */
export const SLEEP_POSES: readonly SleepPose[] = [
  // 얌전히 천장 보기
  STILL,
  // 큰대자에 한 다리 내놓기
  {
    ...STILL,
    pull: -0.28,
    armL: 0.1,
    armR: 0.1,
    downL: -0.75,
    downR: -0.25,
    elbowL: 0.4,
    elbowR: 0.7,
    legR: 1.05,
    spreadR: 0.5,
    kneeR: -0.7,
    spreadL: 0.3,
    face: 0.35,
    outR: 1,
  },
  // 옆으로 웅크려 이불 끌어안기
  {
    ...STILL,
    roll: 1.05,
    x: 0.1,
    rise: 0.08,
    pull: 0.1,
    armL: 1.2,
    armR: 1.3,
    downL: 0.35,
    downR: 0.35,
    elbowL: 1,
    elbowR: 1,
    legL: 0.9,
    legR: 1.1,
    kneeL: -1.1,
    kneeR: -1.2,
  },
  // 반대로 뒹굴어 다리로 이불 감기
  {
    ...STILL,
    roll: -0.95,
    x: -0.1,
    rise: 0.1,
    pull: -0.15,
    armL: 1.1,
    armR: 0.5,
    downL: 0.2,
    downR: -0.7,
    elbowL: 0.7,
    elbowR: 0.6,
    legL: 1.25,
    kneeL: -0.9,
    spreadL: 0.25,
    legR: 0.1,
    outL: 1,
  },
  // 만세 부르며 두 다리 다 내놓기
  {
    ...STILL,
    roll: 0.12,
    pull: -0.42,
    armL: 0.15,
    armR: 0.15,
    downL: -0.95,
    downR: -0.95,
    elbowL: 0.7,
    elbowR: 0.7,
    legL: 0.42,
    legR: 0.6,
    spreadL: 0.7,
    spreadR: 0.65,
    kneeL: -0.5,
    kneeR: -0.6,
    face: -0.3,
    outL: 1,
    outR: 1,
  },
];

/** 이만큼 끌 때마다 뒤척인다 */
const ALARMS_PER_POSE = 6;

/** 끈 알람의 수에 맞는 자세의 차례 */
export function poseAt(count: number): number {
  const steps = count / ALARMS_PER_POSE,
    step = Math.floor(steps);
  return step % SLEEP_POSES.length;
}
