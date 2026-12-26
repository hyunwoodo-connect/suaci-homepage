// 소파에 앉은 자세들. 값은 뼈를 돌리는 각(라디안)이고, 자세 사이는 천천히 섞는다.
// 몸통·머리는 +가 뒤로 젖힘, 팔다리는 +가 앞으로 들기, 팔 내림은 1 이 차렷·0 이 옆으로·음수가 만세

/** 앉은 자세 하나. 왼쪽·오른쪽은 앉은 사람의 것 */
export interface SitPose {
  /** 허리와 고개 */
  lean: number;
  head: number;
  /** 고개를 옆으로 돌린 각 */
  look: number;
  /** 허벅지를 앞으로 든 각·벌린 각·무릎 */
  thighL: number;
  thighR: number;
  spread: number;
  kneeL: number;
  kneeR: number;
  /** 팔: 앞으로 든 각·내린 정도·팔꿈치·팔꿈치를 안으로 돌린 각 */
  armL: number;
  armR: number;
  dropL: number;
  dropR: number;
  elbowL: number;
  elbowR: number;
  inL: number;
  inR: number;
  /** 엉덩이가 앞으로 미끄러진 길이와 몸이 뒤로 누운 각 */
  slide: number;
  recline: number;
}

/** 시달리는 중: 폰을 두 손으로 붙들고 웅크린다 */
export const TENSE: SitPose = {
  lean: -0.34,
  head: -0.16,
  look: 0,
  thighL: 1.45,
  thighR: 1.45,
  spread: 0.1,
  kneeL: -1.5,
  kneeR: -1.5,
  armL: 0.85,
  armR: 0.85,
  dropL: 0.75,
  dropR: 0.75,
  elbowL: 1.35,
  elbowR: 1.35,
  inL: 0.85,
  inR: 0.85,
  slide: 0,
  recline: 0,
};

/** 살 만해졌다: 등받이에 기대고 다리를 뻗는다 */
export const CALM: SitPose = {
  lean: 0.12,
  head: 0.05,
  look: 0,
  thighL: 1.2,
  thighR: 1.32,
  spread: 0.22,
  kneeL: -0.55,
  kneeR: -0.95,
  armL: 0.45,
  armR: 0.75,
  dropL: 0.9,
  dropR: 0.8,
  elbowL: 0.7,
  elbowR: 1.25,
  inL: 0.2,
  inR: 0.45,
  slide: 0.1,
  recline: 0.22,
};

/** 반가운 것을 그어 버렸다: 두 팔을 번쩍 들고 앞으로 쏠린다 */
export const SHOCK: SitPose = {
  ...TENSE,
  lean: -0.2,
  head: 0.35,
  armL: 0.3,
  armR: 0.3,
  dropL: -1.2,
  dropR: -1.2,
  elbowL: 0.5,
  elbowR: 0.5,
  inL: 0,
  inR: 0,
  kneeL: -1.1,
  kneeR: -1.3,
};

/** 다 껐다: 만세 하며 기지개 */
export const STRETCH: SitPose = {
  ...CALM,
  lean: 0.3,
  head: 0.35,
  armL: 0.1,
  armR: 0.1,
  dropL: -1.35,
  dropR: -1.35,
  elbowL: 0.25,
  elbowR: 0.25,
  inL: 0,
  inR: 0,
  kneeL: -1.25,
  kneeR: -1.05,
  thighL: 1.35,
  thighR: 1.3,
  slide: 0.12,
  recline: 0.2,
};

/** 방해 금지: 소파에 늘어져 두 팔을 등받이에 걸친다 */
export const LOUNGE: SitPose = {
  ...CALM,
  lean: 0.1,
  head: 0.3,
  look: 0.3,
  armL: -0.2,
  armR: -0.2,
  dropL: 0.1,
  dropR: 0.1,
  elbowL: 0.3,
  elbowR: 0.3,
  inL: 0,
  inR: 0,
  thighL: 1.2,
  thighR: 1.4,
  kneeL: -1.0,
  kneeR: -1.3,
  spread: 0.4,
  slide: 0.12,
  recline: 0.25,
};

/** 자세의 값 이름들 */
export const POSE_KEYS = Object.keys(TENSE) as (keyof SitPose)[];
