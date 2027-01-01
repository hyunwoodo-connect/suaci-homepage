import type { AvatarLook } from "@/lib/avatar/outfit";
import { getDeviceToken } from "@/lib/device-token";
import type { Challenge, MyRank, Today } from "@/types";

import { ApiClientError } from "./errors";
import { createFetcher } from "./http/fetcher";
import type { Envelope } from "./http/fetcher";
import { createMockTogetherApi } from "./mock/together";
import { selectApi } from "./select";

/** 같이 노는 API — 오늘의 한 판(모두가 같은 게임으로 겨룬다)과 친구에게 보내는 도전장 */
export interface TogetherApi {
  /** 오늘의 한 판·그 순위·어제의 1등(공개) */
  today(): Promise<Today>;
  /** 오늘의 한 판에서 내 자리(로그인) */
  myToday(slug: string, kstDay: string): Promise<MyRank>;
  /** 깬 판으로 도전장을 만든다 → 코드(같은 판이면 같은 코드). 손님은 지금 차림을 같이 보낸다 */
  send(playId: string, asMember: boolean, look?: Readonly<AvatarLook>): Promise<string>;
  /** 받은 도전장(공개) */
  challenge(code: string): Promise<Challenge>;
  /** 도전장을 받고 온 새 회원이 깼다 → 받은 뽑기권 수(보낸 사람도 받는다) */
  accept(code: string): Promise<number>;
}

/** 실서버 구현 */
export function createTogetherApi(baseUrl: string): TogetherApi {
  const { request, authedRequest } = createFetcher(baseUrl);
  const post = { method: "POST" } as const;
  return {
    async today() {
      return (await request<Envelope<Today>>("/refresh/today")).data;
    },
    async myToday(slug, kstDay) {
      const query = { slug, day: kstDay };
      return (await authedRequest<Envelope<MyRank>>("/me/ranking", { query })).data;
    },
    async send(playId, asMember, look) {
      const body = asMember
        ? await authedRequest<Envelope<{ code: string }>>("/challenges", {
            ...post,
            body: { playId },
          })
        : await request<Envelope<{ code: string }>>("/guest/challenges", {
            ...post,
            body: { playId, look },
            headers: { "X-Device-Token": getDeviceToken() },
          });
      return body.data.code;
    },
    async challenge(code) {
      const path = `/challenges/${encodeURIComponent(code)}`;
      return (await request<Envelope<Challenge>>(path)).data;
    },
    async accept(code) {
      const path = `/challenges/${encodeURIComponent(code)}/accept`;
      return (await authedRequest<Envelope<{ tickets: number }>>(path, post)).data.tickets;
    },
  };
}

/** 운영에서 주소가 빠졌을 때: 모두 받지 못한다(가짜 순위를 보이지 않는다) */
function createEmptyTogetherApi(): TogetherApi {
  const refuse = async (): Promise<never> => {
    throw new ApiClientError("SERVER_ERROR", "refresh API 주소가 없습니다", 503);
  };
  return { today: refuse, myToday: refuse, send: refuse, challenge: refuse, accept: refuse };
}

/** 화면이 쓰는 것 — 고르는 법은 refreshApi 와 같다 */
export const togetherApi: TogetherApi = selectApi(
  { live: createTogetherApi, mock: createMockTogetherApi, empty: createEmptyTogetherApi },
  process.env.NEXT_PUBLIC_API_BASE_URL,
  process.env.NODE_ENV,
);
