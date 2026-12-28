// 게임 안에 뜨는 말. 그 순간에 친구가 옆에서 할 법한 말만 둔다 — 칭찬 구호("좋아요!", "성공!")는 쓰지 않는다

/** 처음 한 줄 안내 */
export const TIP = "톡톡 뒤집어서 짝 찾기";
/** 둘째·셋째·넷째 빨래가 쏟아질 때 */
export const LOAD_WORDS = ["건조기 다 돌았대", "어, 한 통 더 있네", "이게 진짜 마지막 통"] as const;
/** 아까 본 것을 두고 틀렸을 때(돌려 가며) */
export const MISSED_WORDS = ["아까 봤는데", "거기 아닌데", "아 헷갈려"] as const;
/** 고양이가 서랍장 위에 올라앉을 때(규칙을 일러 준다) */
export const CAT_WORD = "쟤, 세 번 틀리면 한 켤레 꺼내 가";
/** 고양이가 서랍에서 한 켤레를 꺼낼 때 */
export const SWIPE_WORD = "야 그걸 왜 꺼내";
/** 고양이가 양말 두 장의 자리를 바꿀 때 */
export const SWAP_WORD = "어, 쟤 자리 바꿨다";
/** 아홉 켤레에서 고양이가 더미로 뛰어들 때 */
export const STIR_WORD = "야야야 섞지 마!";
/** 마지막 한 짝이 없어졌을 때(게임의 이름) */
export const LOST_WORD = "어? 한 짝 어디 갔어";
/** 뒤진 곳에 없을 때(돌려 가며) */
export const EMPTY_WORDS = ["여긴 없네", "여기도 아니야"] as const;
/** 고양이 밑에 있는 것 같을 때 */
export const NUDGE_WORD = "너 좀 비켜 봐";
/** 찾았을 때 */
export const FOUND_WORD = "찾았다!";
/** 끝 화면의 한 줄 */
export const ENDING_NOTE = "짝짝이 없음. 이제 눕자";

/** 끝 화면의 기록 아래 한 줄: 헛짚은 수와 고양이가 꺼내 간 켤레 */
export function tallyLine(misses: number, swipes: number): string {
  const missed = misses === 0 ? "한 번도 안 헷갈림" : `헛짚음 ${misses}번`,
    taken = swipes === 0 ? "고양이한테 안 뺏김" : `고양이가 ${swipes}켤레 꺼냄`;
  return `${missed} · ${taken}`;
}
