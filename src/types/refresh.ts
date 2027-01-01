import type * as Api from "./api.gen";

/** 박스에서 나오는 것 하나: 덤 포인트 또는 아바타 옷장의 한 칸 */
export type BoxPrize = Api.BoxPrize;
/** 잠긴 옷 한 벌: 옷 id, 받는 곳 이름, (살 수 있으면) 포인트 값 */
export type LockedItem = Api.LockedItem;
/** 잠긴 옷 모두와 서버가 모두 초기화한 때 */
export type WardrobeLocks = Api.WardrobeLockView;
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
/** 뽑기·상자·섬에서 나온 것 하나(등급과 함께) */
export type LuckyPrize = Api.LuckyPrize;
/** 나오는 것의 등급 */
export type LuckyTier = Api.LuckyTier;
/** 오늘의 세 판과 적어 두는 확률(누구에게나 같다) */
export type LuckyBoard = Api.LuckyBoardView;
/** 내 뽑기권·도장·오늘의 상자 */
export type MyLucky = Api.MyLuckyView;
/** 나온 것과 그 뒤의 내 것 */
export type LuckyDraw = Api.LuckyDrawView;
/** 남이 보는 섬 */
export type FriendIsle = Api.IslandView;
/** 섬을 판 결과 */
export type DigResult = Api.DigView;
/** 오늘의 한 판과 그 순위, 어제의 1등 */
export type Today = Api.TodayView;
/** 어제의 1등 */
export type Champion = Api.ChampionView;
/** 친구가 보낸 도전장 */
export type Challenge = Api.ChallengeView;
