import type { EventDetail } from "@/types";

import type { EventsApi } from "../events";

const DAY = 24 * 60 * 60 * 1000;
const KST_OFFSET_MS = 9 * 60 * 60 * 1000;

/** 대역 이벤트마다 다른 것. 기간은 늘 '어제 열어 30일 뒤 닫는' live 다 */
type MockEvent = Pick<EventDetail, "eventId" | "slug" | "activityId" | "card" | "copy">;

/** 게임들의 보상 규칙(take four 는 게임이 아니라 규칙이 없다) */
const GAME_PLAY = { minSeconds: 30, rank: "seconds", points: 10, boxCount: 3 } as const;

const MOCK_EVENTS: MockEvent[] = [
  {
    eventId: "no01",
    slug: "take-four",
    activityId: "take-four",
    card: { title: "take four", summary: "네 컷으로 남기는 take suaci.", order: 1 },
    copy: {
      upcoming: "곧 문을 열어요.",
      live: "지금 네 컷을 찍어보세요.",
      ended: "이벤트가 끝났어요.",
    },
  },
  {
    eventId: "teum01",
    slug: "teum",
    activityId: "teum",
    card: { title: "틈", summary: "구 모양 세계를 떠다니며 만나는 것들.", order: 2 },
    copy: {
      upcoming: "곧 문을 열어요.",
      live: "정처 없이 떠다니세요.",
      ended: "이벤트가 끝났어요.",
    },
  },
  {
    eventId: "clockout01",
    slug: "clock-out",
    activityId: "clock-out",
    card: { title: "퇴근할게요", summary: "안 들키고 5층에서 1층까지.", order: 3 },
    copy: {
      upcoming: "곧 문을 열어요.",
      live: "누르면 걷고, 떼면 숨어요.",
      ended: "이벤트가 끝났어요.",
    },
  },
  {
    eventId: "skipmonday01",
    slug: "skip-monday",
    activityId: "skip-monday",
    card: { title: "월요일 건너뛰기", summary: "꾹 눌렀다 떼면, 주말까지 폴짝.", order: 4 },
    copy: {
      upcoming: "곧 문을 열어요.",
      live: "오래 누를수록 멀리 뛰어요.",
      ended: "이벤트가 끝났어요.",
    },
  },
  {
    eventId: "fivemore01",
    slug: "five-more",
    activityId: "five-more",
    card: { title: "5분만 더", summary: "울리기 전에 끄면 더 잘 수 있어요.", order: 5 },
    copy: {
      upcoming: "곧 문을 열어요.",
      live: "알람만 끄세요. 고양이는 말고.",
      ended: "이벤트가 끝났어요.",
    },
  },
  {
    eventId: "walkies01",
    slug: "walkies",
    activityId: "walkies",
    card: { title: "산책 갈 사람?", summary: "누가 누구를 산책시키는지는 비밀.", order: 6 },
    copy: {
      upcoming: "곧 문을 열어요.",
      live: "옆으로 밀면 피하고, 위로 밀면 뛰어요.",
      ended: "이벤트가 끝났어요.",
    },
  },
  {
    eventId: "onescoop01",
    slug: "one-scoop",
    activityId: "one-scoop",
    card: { title: "한 스쿱 더", summary: "무너지기 전까지는 1인분.", order: 7 },
    copy: {
      upcoming: "곧 문을 열어요.",
      live: "톡 누르면 한 스쿱 떨어져요.",
      ended: "이벤트가 끝났어요.",
    },
  },
  {
    eventId: "tilllime01",
    slug: "till-lime",
    activityId: "till-lime",
    card: { title: "라임이 될 때까지", summary: "합치고 합치면 결국 라임.", order: 8 },
    copy: {
      upcoming: "곧 문을 열어요.",
      live: "같은 과일끼리 붙이면 커져요.",
      ended: "이벤트가 끝났어요.",
    },
  },
  {
    eventId: "poppop01",
    slug: "pop-pop",
    activityId: "pop-pop",
    card: { title: "뽁뽁이", summary: "택배보다 이게 본품.", order: 9 },
    copy: {
      upcoming: "곧 문을 열어요.",
      live: "문지르면 터져요.",
      ended: "이벤트가 끝났어요.",
    },
  },
  {
    eventId: "dnd01",
    slug: "do-not-disturb",
    activityId: "do-not-disturb",
    card: { title: "방해 금지", summary: "알림은 쓱, 한 번에 조용히.", order: 10 },
    copy: {
      upcoming: "곧 문을 열어요.",
      live: "쓱 그으면 꺼져요.",
      ended: "이벤트가 끝났어요.",
    },
  },
  {
    eventId: "todo01",
    slug: "to-do",
    activityId: "to-do",
    card: { title: "할 일 다 부숴", summary: "미루지 말고 부수기.", order: 11 },
    copy: {
      upcoming: "곧 문을 열어요.",
      live: "밀어서 받아치세요.",
      ended: "이벤트가 끝났어요.",
    },
  },
  {
    eventId: "tossit01",
    slug: "toss-it",
    activityId: "toss-it",
    card: { title: "구겨서 던져", summary: "보고서는 휴지통에.", order: 12 },
    copy: {
      upcoming: "곧 문을 열어요.",
      live: "밀어서 겨누고 놓아요.",
      ended: "이벤트가 끝났어요.",
    },
  },
  {
    eventId: "payday01",
    slug: "payday",
    activityId: "payday",
    card: { title: "월급 사수", summary: "스쳐 가기 전에 받기.", order: 13 },
    copy: {
      upcoming: "곧 문을 열어요.",
      live: "끌어서 받고, 고지서는 피해요.",
      ended: "이벤트가 끝났어요.",
    },
  },
  {
    eventId: "sortit01",
    slug: "sort-it",
    activityId: "sort-it",
    card: { title: "버릴 건 버려", summary: "밀린 분리수거, 오늘은 한다.", order: 14 },
    copy: {
      upcoming: "곧 문을 열어요.",
      live: "맞는 통으로 휙 밀어요.",
      ended: "이벤트가 끝났어요.",
    },
  },
  {
    eventId: "dayoff01",
    slug: "day-off",
    activityId: "day-off",
    card: { title: "연차 냈어요", summary: "찾지 마세요, 날아가는 중.", order: 16 },
    copy: {
      upcoming: "곧 문을 열어요.",
      live: "누르면 오르고 떼면 내려가요.",
      ended: "이벤트가 끝났어요.",
    },
  },
  {
    eventId: "untangle01",
    slug: "untangle",
    activityId: "untangle",
    card: { title: "꼬인 하루", summary: "이어폰처럼 꼬인 날, 살살 풀기.", order: 17 },
    copy: {
      upcoming: "곧 문을 열어요.",
      live: "끌어서 줄을 풀어요.",
      ended: "이벤트가 끝났어요.",
    },
  },
  {
    eventId: "face01",
    slug: "full-face",
    activityId: "full-face",
    card: { title: "풀메 하고 갈게요", summary: "민낯으로 왔다가 풀메로 나가요.", order: 18 },
    copy: {
      upcoming: "곧 문을 열어요.",
      live: "주문받은 일곱 가지를 발라 줘요. 꼼꼼할수록 점수가 높아요.",
      ended: "이벤트가 끝났어요.",
    },
  },
  {
    eventId: "firstout01",
    slug: "first-out",
    activityId: "first-out",
    card: {
      title: "차 좀 뺄게요",
      summary: "퇴근길, 내 차 앞에 이중주차. 으쌰 밀어요.",
      order: 19,
    },
    copy: {
      upcoming: "곧 문을 열어요.",
      live: "퇴근길, 내 차 앞에 이중주차. 막은 차를 빈 칸까지 으쌰 밀고 내 차를 빼요.",
      ended: "이벤트가 끝났어요.",
    },
  },
  {
    eventId: "robovac01",
    slug: "robo-vac",
    activityId: "robo-vac",
    card: { title: "청소는 얘가 해요", summary: "나는 누워서 손가락만 까딱.", order: 21 },
    copy: {
      upcoming: "곧 문을 열어요.",
      live: "쓱 밀면 그쪽으로 가요. 가구는 피해서요.",
      ended: "이벤트가 끝났어요.",
    },
  },
  {
    eventId: "star01",
    slug: "star-line",
    activityId: "star-line",
    card: { title: "별 보러 갈래", summary: "잠 안 오는 밤, 옥상에서 별 잇기.", order: 22 },
    copy: {
      upcoming: "곧 문을 열어요.",
      live: "손 떼지 말고 한 번에 이어요.",
      ended: "이벤트가 끝났어요.",
    },
  },
  {
    eventId: "unbox01",
    slug: "unbox",
    activityId: "unbox",
    card: { title: "택배 왔다", summary: "문 앞에 쌓인 상자, 테이프 쭉 긋기.", order: 23 },
    copy: {
      upcoming: "곧 문을 열어요.",
      live: "테이프를 따라 그어 상자를 뜯어요.",
      ended: "이벤트가 끝났어요.",
    },
  },
  {
    eventId: "nolift01",
    slug: "no-lift",
    activityId: "no-lift",
    card: {
      title: "엘리베이터 고장",
      summary: "엘리베이터가 고장 났어요. 60층까지 튀어 올라가요.",
      order: 26,
    },
    copy: {
      upcoming: "곧 문을 열어요.",
      live: "이불을 밟고 튀어 올라요.",
      ended: "이벤트가 끝났어요.",
    },
  },
  {
    eventId: "karaoke01",
    slug: "karaoke",
    activityId: "karaoke",
    card: {
      title: "금요일 노래방",
      summary: "박자에 맞춰 밀고 춤춰요. 하트 200개면 끝.",
      order: 27,
    },
    copy: { upcoming: "곧 문을 열어요.", live: "고리에 오면 밀어요.", ended: "이벤트가 끝났어요." },
  },
  {
    eventId: "nextstop01",
    slug: "next-stop",
    activityId: "next-stop",
    card: {
      title: "저 내려요",
      summary: "만원 열차 아홉 대, 문이 닫히기 전에 비집고 내려요.",
      order: 28,
    },
    copy: {
      upcoming: "곧 문을 열어요.",
      live: "끌어서 비집고 나가요.",
      ended: "이벤트가 끝났어요.",
    },
  },
  {
    eventId: "hoop01",
    slug: "hoop",
    activityId: "hoop",
    card: { title: "오늘부터 운동", summary: "훌라후프, 몇 개까지 걸 수 있어요?", order: 29 },
    copy: {
      upcoming: "곧 문을 열어요.",
      live: "처진 후프를 돌던 쪽으로 쓸어 줘요.",
      ended: "이벤트가 끝났어요.",
    },
  },
  {
    eventId: "laundry01",
    slug: "laundry",
    activityId: "laundry",
    card: { title: "빨래 끝", summary: "갠 빨래 탑, 무너지기 전에 옷장까지.", order: 24 },
    copy: {
      upcoming: "곧 문을 열어요.",
      live: "기우는 반대로 밀어 줘요.",
      ended: "이벤트가 끝났어요.",
    },
  },
  {
    eventId: "ramyeon01",
    slug: "ramyeon",
    activityId: "ramyeon",
    card: { title: "라면 물 올렸어", summary: "넘치기 전에 불 줄이기. 세 그릇만.", order: 22 },
    copy: {
      upcoming: "곧 문을 열어요.",
      live: "누르면 센 불, 떼면 약한 불.",
      ended: "이벤트가 끝났어요.",
    },
  },
  {
    eventId: "socks01",
    slug: "sock-pairs",
    activityId: "sock-pairs",
    card: { title: "양말 한 짝 어디 갔어", summary: "분명 두 짝 넣고 돌렸는데.", order: 23 },
    copy: {
      upcoming: "곧 문을 열어요.",
      live: "같은 무늬 두 짝을 찾아 눌러요.",
      ended: "이벤트가 끝났어요.",
    },
  },
  {
    eventId: "cartrun01",
    slug: "cart-run",
    activityId: "cart-run",
    card: {
      title: "카트 타고 한 바퀴",
      summary: "톡 눌러 꺾으며 간식 서른 개를 담아요.",
      order: 31,
    },
    copy: {
      upcoming: "곧 문을 열어요.",
      live: "톡 누르면 꺾어요.",
      ended: "이벤트가 끝났어요.",
    },
  },
  {
    eventId: "snowball01",
    slug: "snowball",
    activityId: "snowball",
    card: { title: "눈 온 김에", summary: "눈덩이를 딱 맞게 키워 눈사람 셋을 쌓아요.", order: 33 },
    copy: {
      upcoming: "곧 문을 열어요.",
      live: "흰 눈 위로 끌면 커지고, 길에서는 녹아요.",
      ended: "이벤트가 끝났어요.",
    },
  },
  {
    eventId: "skiprope01",
    slug: "skip-rope",
    activityId: "skip-rope",
    card: {
      title: "점심시간 줄넘기",
      summary: "긴 줄을 박자에 맞춰 쉰 번 넘어요.",
      order: 34,
    },
    copy: {
      upcoming: "곧 문을 열어요.",
      live: "줄이 바닥을 칠 때 톡!",
      ended: "이벤트가 끝났어요.",
    },
  },
  {
    eventId: "claw01",
    slug: "claw",
    activityId: "claw",
    card: { title: "인형 뽑기", summary: "내가 집게가 되어 인형을 건져요.", order: 35 },
    copy: {
      upcoming: "곧 문을 열어요.",
      live: "끌어서 움직이고 놓아 내려가요.",
      ended: "이벤트가 끝났어요.",
    },
  },
  {
    eventId: "teeoff01",
    slug: "tee-off",
    activityId: "tee-off",
    card: { title: "오늘은 내가 공", summary: "당겼다 놓아 아홉 홀을 굴러가요.", order: 37 },
    copy: {
      upcoming: "곧 문을 열어요.",
      live: "뒤로 당겼다 놓아요.",
      ended: "이벤트가 끝났어요.",
    },
  },
  {
    eventId: "bigsplash01",
    slug: "big-splash",
    activityId: "big-splash",
    card: { title: "퇴근하고 풍덩", summary: "공중에서 돌고 똑바로 물에 들어가요.", order: 38 },
    copy: {
      upcoming: "곧 문을 열어요.",
      live: "꾹 눌러 돌고, 똑바로 설 때 떼요.",
      ended: "이벤트가 끝났어요.",
    },
  },
];

function buildMockDetail(base: MockEvent): EventDetail {
  const now = Date.now();
  const startAt = now - DAY;
  const endAt = now + 30 * DAY;
  const startKstMs = startAt + KST_OFFSET_MS;
  const endKstMs = endAt + KST_OFFSET_MS;
  return {
    ...base,
    phase: "live",
    startAt,
    startDtm: new Date(startKstMs).toISOString().replace("Z", "+09:00"),
    endAt,
    endDtm: new Date(endKstMs).toISOString().replace("Z", "+09:00"),
    switches: {},
    locales: ["ko"],
    play: base.activityId === "take-four" ? undefined : GAME_PLAY,
  };
}

/** 백엔드 주소가 없을 때(로컬 개발·테스트)의 대역. */
export function createMockEventsApi(): EventsApi {
  return {
    async list() {
      return MOCK_EVENTS.map((base) => {
        const { eventId, slug, activityId, phase, startAt, startDtm, endAt, endDtm, card, play } =
          buildMockDetail(base);
        return { eventId, slug, activityId, phase, startAt, startDtm, endAt, endDtm, card, play };
      });
    },
    async get(slug) {
      const base = MOCK_EVENTS.find((e) => e.slug === slug);
      return base ? buildMockDetail(base) : null;
    },
  };
}
