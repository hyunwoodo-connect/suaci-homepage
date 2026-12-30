import type { AvatarLook } from "@/lib/avatar/outfit";
import { getDeviceToken } from "@/lib/device-token";
import type {
  BoughtItem,
  ClaimedPlays,
  ClearedPlay,
  DigResult,
  FriendIsle,
  LockedItem,
  LuckyBoard,
  LuckyDraw,
  MeRefresh,
  MyLucky,
  MyRank,
  NicknameSet,
  Ranking,
} from "@/types";

import { ApiClientError } from "./errors";
import { createFetcher } from "./http/fetcher";
import type { Envelope } from "./http/fetcher";
import { createMockRefreshApi } from "./mock/refresh";
import { selectApi } from "./select";

/** 판을 여는 데 필요한 것: 놀거리 주소와 (미공개 놀거리면) 미리보기 토큰 */
export interface PlayTarget {
  slug: string;
  previewToken?: string;
  /** 판을 열 때만: 어느 게임 코드로 놀았나(activityId) — 서버가 판에 남겨, 게임을 고친 주의 기록을 나중에 가를 수 있다 */
  game?: string;
}

/**
 * refresh API 의 모양 — 놀이 기록·포인트·옷장·랭킹. 판은 회원이면 계정에, 손님이면 이 기기의 토큰(`X-Device-Token`)에 쌓인다(`asMember`).
 * 손님 것은 로그인한 뒤 `claim` 한 번으로 계정에 옮긴다
 */
export interface RefreshApi {
  /** 잠긴 옷 모두(공개) */
  locks(): Promise<LockedItem[]>;
  /** 내 포인트·옷·차림·이름(로그인) */
  me(): Promise<MeRefresh>;
  /** 판을 연다 → 판 id. 서버가 이때부터 시간을 잰다 */
  startPlay(target: PlayTarget, asMember: boolean): Promise<string>;
  /** 깼다고 알린다(게임이 잰 초와, 점수로 겨루는 게임이면 점수) → 오늘 첫 판이면 보상 */
  clearPlay(
    playId: string,
    seconds: number,
    asMember: boolean,
    score?: number,
    penalty?: number,
  ): Promise<ClearedPlay>;
  /** 이 기기가 손님으로 받아 둔 것을 내 계정으로 옮긴다(옮길 것이 없으면 0) */
  claim(): Promise<ClaimedPlays>;
  /** 지금 차림을 계정에 남긴다(랭킹에 이 차림으로 보인다) */
  saveLook(look: Readonly<AvatarLook>): Promise<void>;
  /** 랭킹에 보일 이름을 정한다. null 이면 기본 이름으로 */
  setNickname(nickname: string | null): Promise<NicknameSet>;
  /** 포인트로 옷을 산다 */
  buy(item: string): Promise<BoughtItem>;
  /** 이번 주 랭킹(공개) */
  ranking(target: PlayTarget): Promise<Ranking>;
  /** 이번 주 내 기록(로그인) */
  myRank(target: PlayTarget): Promise<MyRank>;
  /** 오늘의 세 판과 뽑기 확률(공개) */
  luckyBoard(): Promise<LuckyBoard>;
  /** 내 뽑기권·도장·상자(로그인) */
  lucky(): Promise<MyLucky>;
  /** 한 번 돌린다. key 는 누를 때마다 새로 — 답을 잃어 같은 키로 다시 부르면 처음 결과가 온다 */
  pull(key: string, pay: "points" | "ticket"): Promise<LuckyDraw>;
  /** 그날의 상자를 걸고 GO(goes: 지금까지 부른 수) */
  goChest(kstDay: string, goes: number): Promise<MyLucky>;
  /** 그날의 상자를 연다 */
  openChest(kstDay: string): Promise<LuckyDraw>;
  /** 내 섬의 코드(처음이면 만든다) */
  myIsland(): Promise<string>;
  /** 남의 섬(공개) */
  island(code: string): Promise<FriendIsle>;
  /** 친구 섬의 세 자리 가운데 하나를 판다(로그인) */
  dig(code: string, spot: number): Promise<DigResult>;
}

/** 실서버 refresh API */
export function createRefreshApi(baseUrl: string): RefreshApi {
  const { request, authedRequest } = createFetcher(baseUrl);
  const deviceHeaders = () => ({ "X-Device-Token": getDeviceToken() });
  const post = { method: "POST" } as const;

  return {
    async locks() {
      const body = await request<Envelope<{ items: LockedItem[] }>>("/refresh/wardrobe");
      return body.data.items;
    },
    async me() {
      return (await authedRequest<Envelope<MeRefresh>>("/me/refresh")).data;
    },
    async startPlay({ slug, previewToken, game }, asMember) {
      const client = clientOf(game);
      const opts = { ...post, body: { slug, previewToken, client } };
      const body = asMember
        ? await authedRequest<Envelope<{ playId: string }>>("/plays", opts)
        : await request<Envelope<{ playId: string }>>("/guest/plays", {
            ...opts,
            headers: deviceHeaders(),
          });
      return body.data.playId;
    },
    async clearPlay(playId, seconds, asMember, score, penalty) {
      const id = encodeURIComponent(playId);
      const opts = { ...post, body: { seconds, score, penalty } };
      const body = asMember
        ? await authedRequest<Envelope<ClearedPlay>>(`/plays/${id}/clear`, opts)
        : await request<Envelope<ClearedPlay>>(`/guest/plays/${id}/clear`, {
            ...opts,
            headers: deviceHeaders(),
          });
      return body.data;
    },
    async claim() {
      const opts = { ...post, headers: deviceHeaders() };
      return (await authedRequest<Envelope<ClaimedPlays>>("/plays/claim", opts)).data;
    },
    async saveLook(look) {
      await authedRequest("/me/wardrobe/look", { method: "PUT", body: { look } });
    },
    async setNickname(nickname) {
      const opts = { method: "PUT", body: { nickname } } as const;
      return (await authedRequest<Envelope<NicknameSet>>("/me/nickname", opts)).data;
    },
    async buy(item) {
      const opts = { ...post, body: { item } };
      return (await authedRequest<Envelope<BoughtItem>>("/me/wardrobe/buy", opts)).data;
    },
    async ranking({ slug, previewToken }) {
      const path = `/events/${encodeURIComponent(slug)}/ranking`;
      return (await request<Envelope<Ranking>>(path, { query: { preview: previewToken } })).data;
    },
    async myRank({ slug, previewToken }) {
      const query = { slug, preview: previewToken };
      return (await authedRequest<Envelope<MyRank>>("/me/ranking", { query })).data;
    },
    async luckyBoard() {
      return (await request<Envelope<LuckyBoard>>("/refresh/lucky")).data;
    },
    async lucky() {
      return (await authedRequest<Envelope<MyLucky>>("/me/lucky")).data;
    },
    async pull(key, pay) {
      const opts = { ...post, body: { idempotencyKey: key, pay } };
      return (await authedRequest<Envelope<LuckyDraw>>("/me/lucky/pull", opts)).data;
    },
    async goChest(kstDay, goes) {
      const opts = { ...post, body: { kstDay, goes } };
      return (await authedRequest<Envelope<MyLucky>>("/me/lucky/go", opts)).data;
    },
    async openChest(kstDay) {
      const opts = { ...post, body: { kstDay } };
      return (await authedRequest<Envelope<LuckyDraw>>("/me/lucky/open", opts)).data;
    },
    async myIsland() {
      return (await authedRequest<Envelope<{ code: string }>>("/me/island")).data.code;
    },
    async island(code) {
      const path = `/islands/${encodeURIComponent(code)}`;
      return (await request<Envelope<FriendIsle>>(path)).data;
    },
    async dig(code, spot) {
      const path = `/islands/${encodeURIComponent(code)}/dig`;
      return (await authedRequest<Envelope<DigResult>>(path, { ...post, body: { spot } })).data;
    },
  };
}

/** 운영에서 주소가 빠졌을 때: 잠긴 옷은 없고, 나머지는 받지 못한다(가짜 보상을 주지 않는다) */
function createEmptyRefreshApi(): RefreshApi {
  const refuse = async (): Promise<never> => {
    throw new ApiClientError("SERVER_ERROR", "refresh API 주소가 없습니다", 503);
  };
  return {
    locks: async () => [],
    me: refuse,
    startPlay: refuse,
    clearPlay: refuse,
    claim: refuse,
    saveLook: refuse,
    setNickname: refuse,
    buy: refuse,
    ranking: refuse,
    myRank: refuse,
    luckyBoard: refuse,
    lucky: refuse,
    pull: refuse,
    goChest: refuse,
    openChest: refuse,
    myIsland: refuse,
    island: refuse,
    dig: refuse,
  };
}

/** 화면이 쓰는 refresh API — 주소가 있으면 실서버, 없으면 개발·테스트는 목업이고 운영은 빈 응답 */
export const refreshApi: RefreshApi = selectApi(
  { live: createRefreshApi, mock: createMockRefreshApi, empty: createEmptyRefreshApi },
  process.env.NEXT_PUBLIC_API_BASE_URL,
  process.env.NODE_ENV,
);

// 판에 남길 놀이 환경: 게임 코드·입력 방식·화면 크기·언어(사람을 가리는 값은 없다)
function clientOf(game: string | undefined) {
  const isTouch = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
  return {
    game,
    input: isTouch ? "touch" : "mouse",
    screen: `${innerWidth}x${innerHeight}`,
    locale: navigator.language,
  };
}
