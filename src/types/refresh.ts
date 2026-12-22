import type * as Api from "./api.gen";

/** 박스에서 나오는 것 하나: 덤 포인트 또는 아바타 옷장의 한 칸 */
export type BoxPrize = Api.BoxPrize;
/** 잠긴 옷 한 벌: 옷 id, 받는 곳 이름, (살 수 있으면) 포인트 값 */
export type LockedItem = Api.LockedItem;
/** 내 refresh: 포인트, 가진 옷, 차림, 이름, 오늘 보상을 받은 놀거리 */
export type MeRefresh = Api.MeRefreshView;
/** 깼다고 알린 답: 오늘 첫 판이면 보상이 온다 */
export type ClearedPlay = Api.ClearedPlayView;
/** 손님 때 맡아 둔 것을 계정으로 옮긴 결과 */
export type ClaimedPlays = Api.ClaimedPlaysView;
/** 주간 랭킹(위에서부터) */
export type Ranking = Api.RankingView;
/** 랭킹 한 줄 */
export type RankRow = Api.RankRowView;
/** 이번 주 내 기록과 등수 */
export type MyRank = Api.MyRankView;
/** 옷을 산 결과 */
export type BoughtItem = Api.BoughtItemView;
/** 놀거리의 보상 규칙(공개분): 포인트, 박스 수, 랭킹 방식 */
export type EventPlay = Api.EventPlayView;
/** 이름을 정한 결과: 정한 이름(지웠으면 없다)과 랭킹에 보이는 이름 */
export type NicknameSet = Api.NicknameView;
