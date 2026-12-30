// 게임 안에 뜨는 말. 그 순간에 친구가 옆에서 할 법한 말만 둔다 — 칭찬 구호("좋아요!", "성공!")는 쓰지 않는다

/** 처음 한 줄 안내 */
export const TIP = "같은 무늬 발끝을 잡아 당겨";
/** 한 짝을 들고 처음 하는 말 */
export const OPENING_WORD = "건조기 다 돌았대. 이거 짝 어디 갔어";
/** 찾았을 때(돌려 가며) */
export const FOUND_WORDS = ["찾았다!", "여기 있었네", "너 왜 거기 있어"] as const;
/** 처음 버틸 때 한 번 */
export const HOLD_WORD = "버티네… 풀릴 때 확!";
/** 헛당겼을 때: 아직 한 번도 안 풀렸는데 당겼다 */
export const EARLY_WORD = "아직!";
/** 헛당겼을 때: 풀렸다가 막 다시 붙든 참에 당겼다 */
export const LATE_WORD = "늦었다!";
/** 놓쳐서 휘청일 때(돌려 가며) */
export const SLIP_WORDS = ["어어어!", "아 놓쳤다", "넘어질 뻔…"] as const;
/** 다른 무늬를 꺼냈을 때(돌려 가며) — 같이 딸려 나온 것을 두고 한마디 */
export const JUNK_WORDS = [
  "무늬가 다르잖아",
  "어, 리모컨 여기 있었네",
  "이건 지난주 과자…",
] as const;
/** 고양이가 서랍에서 한 켤레를 꺼낼 때 */
export const SWIPE_WORD = "야 그걸 왜 꺼내";
/** 고양이가 짝을 물고 버틸 때 */
export const CHASE_WORDS = ["야! 그거 내놔", "또 물었어? 내놔"] as const;
/** 고양이를 붙잡았을 때 */
export const CAUGHT_WORD = "잡았다 요놈";
/** 마지막 한 짝이 어디에도 없을 때(게임의 이름) */
export const LOST_WORD = "어? 한 짝 어디 갔어";
/** 내 발에 있었다(잡았을 때), 끝내 벗겼다 */
export const FOOT_WORD = "…내가 신고 있었네";
/** 끝내 벗겼다 */
export const OFF_WORD = "벗겨졌다!";
/** 절반을 찾아 해가 졌을 때 */
export const NIGHT_WORD = "벌써 해 졌네";
/** 끝 화면의 한 줄 */
export const ENDING_NOTE = "짝짝이 없음. 이제 눕자";

/** 끝 화면의 기록 아래 한 줄: 놓친 수와 고양이가 꺼내 간 켤레 */
export function tallyLine(slips: number, swipes: number): string {
  const fallen = slips === 0 ? "한 번도 안 놓침" : `놓침 ${slips}번`,
    taken = swipes === 0 ? "고양이한테 안 뺏김" : `고양이가 ${swipes}켤레 꺼냄`;
  return `${fallen} · ${taken}`;
}
