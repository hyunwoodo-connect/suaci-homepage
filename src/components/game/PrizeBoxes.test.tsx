import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { PlayRecord, Standing, Target } from "@/lib/compete";
import type { PlayOutcome } from "@/lib/play-session";
import type { BoxPrize, Challenge } from "@/types";

const { togetherApi } = vi.hoisted(() => ({ togetherApi: { send: vi.fn() } }));
vi.mock("@/lib/api/together", () => ({ togetherApi }));

vi.mock("@/lib/avatar/bundle", () => ({
  // 받는 중으로 둔다(그림이 오기 전의 칸 — 이름은 그대로 보인다)
  loadAvatarManifest: () => new Promise(() => {}),
  avatarAssetUrl: () => null,
}));

import PrizeBoxes, { SETTLE_MS, SHAKE_MS } from "./PrizeBoxes";

const ITEM: BoxPrize = { kind: "item", item: "board" };
const BONUS: BoxPrize = { kind: "points", points: 5 };

/** 하루 첫 판(10포인트)에 그 박스들을 받은 결과. 덮어써서 다른 결과를 만든다 */
function mount(
  prizes: BoxPrize[],
  over: Partial<PlayOutcome> = {},
  record?: PlayRecord,
  rivals: { standing?: Standing; target?: Target; challenge?: Challenge } = {},
) {
  const on = { onAgain: vi.fn(), onLeave: vi.fn(), onClose: vi.fn() };
  const outcome: PlayOutcome = { status: "rewarded", points: 10, prizes, isMember: true, ...over };
  const game = { title: "틈", slug: "teum" };
  render(<PrizeBoxes outcome={outcome} record={record} {...game} {...rivals} {...on} />);
  return on;
}

/** 박스가 흔들리고 펑 터질 때까지 */
function waitPop() {
  act(() => {
    vi.advanceTimersByTime(SHAKE_MS);
  });
}

beforeEach(() => {
  togetherApi.send.mockResolvedValue("abcde12345");
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

const DARE: Challenge = {
  code: "abcde12345",
  slug: "teum",
  title: "틈",
  name: "라임",
  kind: "seconds",
  value: 43.2,
};

describe("PrizeBoxes", () => {
  it.each([
    [40, "WIN!"],
    [50, "LOSE"],
    [43.2, "DRAW"],
  ])("도전장을 받고 %s초에 깼다 → %s, 두 사람의 기록", (value, verdict) => {
    mount([], { status: "repeat" }, { kind: "seconds", value }, { challenge: DARE });
    expect([!!screen.getByText(verdict), !!screen.getByText("라임")]).toEqual([true, true]);
  });

  it("도전장을 받고 깬 손님 → 가입하면 받는 것과 가는 길, 회원에게는 없다", () => {
    const record: PlayRecord = { kind: "seconds", value: 40 };
    mount([], { status: "repeat", isMember: false }, record, { challenge: DARE });
    expect(screen.getByRole("link", { name: "가입하면 둘 다 뽑기권 1장" })).toBeTruthy();
  });

  it("서버에 남은 기록 → 도전장을 보내는 단추, 누르면 글과 링크가 복사된다", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("matchMedia", () => ({ matches: false }));
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    mount([], { status: "repeat", playId: "p1" }, { kind: "seconds", value: 40 });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "친구에게 도전장" }));
    });
    const text = `틈 40.0초, 이겨 봐! ${location.origin}/refresh/teum?vs=abcde12345`;
    expect(writeText).toHaveBeenCalledWith(text);
    vi.unstubAllGlobals();
  });

  it("서버에 남지 않은 기록 → 도전장을 보낼 수 없다", () => {
    mount([], { status: "failed" }, { kind: "seconds", value: 40 });
    expect(screen.queryByRole("button", { name: "친구에게 도전장" })).toBeNull();
  });

  it("장면이 뜬 직후에 시작된 누름 → 버린다, 잠깐 뒤의 누름은 받는다", () => {
    mount([ITEM]);
    const box = screen.getByRole("button", { name: "랜덤박스 1 열기" });
    fireEvent.pointerDown(box);
    fireEvent.click(box);
    const early = screen.queryByRole("button", { name: "NEXT" });
    act(() => {
      vi.advanceTimersByTime(SETTLE_MS);
    });
    fireEvent.pointerDown(box);
    fireEvent.click(box);
    expect([early, !!screen.getByRole("button", { name: "NEXT" })]).toEqual([null, true]);
  });

  it("처음 → clear! 와 박스 수만큼의 박스", () => {
    mount([ITEM, BONUS]);
    expect([
      !!screen.getByText("CLEAR!"),
      screen.getAllByRole("button", { name: /랜덤박스 \d 열기/ }).length,
    ]).toEqual([true, 2]);
  });

  it("박스를 누르면 → 흔드는 동안은 아직 이름이 없고, 펑 뒤에 나온 것의 이름", () => {
    mount([ITEM]);
    fireEvent.click(screen.getByRole("button", { name: "랜덤박스 1 열기" }));
    const during = screen.queryByText("스케이트보드");
    waitPop();
    expect([during, !!screen.getByText("스케이트보드")]).toEqual([null, true]);
  });

  it("덤 포인트가 나오면 → 그림 자리에 숫자, 이름은 5포인트", () => {
    mount([BONUS]);
    fireEvent.click(screen.getByRole("button", { name: "랜덤박스 1 열기" }));
    waitPop();
    expect([!!screen.getByText("+5"), !!screen.getByRole("heading", { name: "5P" })]).toEqual([
      true,
      true,
    ]);
  });

  it("다음 → 다음 박스를 열고, 마지막 뒤에는 오늘 받은 포인트(늘 주는 것 + 덤)·잔액·받은 옷과 다시 하기", () => {
    mount([ITEM, BONUS], { balance: 135 });
    fireEvent.click(screen.getByRole("button", { name: "랜덤박스 1 열기" }));
    waitPop();
    fireEvent.click(screen.getByRole("button", { name: "NEXT" }));
    waitPop();
    const second = !!screen.getByRole("heading", { name: "5P" });
    fireEvent.click(screen.getByRole("button", { name: "NEXT" }));
    const won = screen.getByRole("list", { name: "받은 보상" }).textContent;
    expect([
      second,
      !!screen.getByText("+15P"),
      !!screen.getByText("TOTAL 135P"),
      won,
      !!screen.getByRole("button", { name: "RETRY" }),
    ]).toEqual([true, true, true, "스케이트보드", true]);
  });

  it.each([
    ["repeat", "오늘 보상은 받았어요"],
    ["rejected", "기록 무효"],
    ["failed", "연결이 끊겨 기록을 저장하지 못했어요"],
  ] as const)("보상이 없는 판(%s) → 박스 없이 그 까닭 한 줄", (status, note) => {
    mount([], { status, points: 0 });
    expect([
      screen.queryByRole("button", { name: /랜덤박스/ }),
      screen.getByRole("status").textContent,
    ]).toEqual([null, note]);
  });

  it("손님이 받으면 → 로그인하면 계정에 쌓인다고 알리고 로그인으로 가는 길, 회원에게는 없다", () => {
    mount([], { isMember: false });
    const link = screen.getByRole("link", { name: "LOGIN" });
    expect(link.getAttribute("href")).toBe("/login?next=/refresh");
  });

  it("회원이 받으면 → 로그인 안내가 없다", () => {
    mount([]);
    expect(screen.queryByRole("link", { name: "LOGIN" })).toBeNull();
  });

  it("다 연 뒤 다시 하기 · 나가기 · 닫기 → 누른 것을 알린다", () => {
    const on = mount([]);
    fireEvent.click(screen.getByRole("button", { name: "RETRY" }));
    fireEvent.click(screen.getByRole("button", { name: "EXIT" }));
    fireEvent.click(screen.getByRole("button", { name: "닫기" }));
    expect([on.onAgain, on.onLeave, on.onClose].map((f) => f.mock.calls.length)).toEqual([1, 1, 1]);
  });

  it("게임이 그 판의 한 줄을 실었다 → 마지막 화면의 기록 아래에 그대로", () => {
    mount([], {}, { kind: "seconds", value: 42.3, note: "박음 5번 · 양말 2짝" });
    expect(!!screen.getByText("박음 5번 · 양말 2짝")).toBe(true);
  });

  it("처음 깬 판 → 걸린 시간을 크게, 첫 기록이라고", () => {
    mount([], {}, { kind: "seconds", value: 49.4 });
    expect(screen.getByText("49.4초")).toBeTruthy();
    expect(screen.getByText("FIRST CLEAR!")).toBeTruthy();
    expect(screen.queryByText(/BEST/)).toBeNull();
  });

  it("전보다 빨리 깼다 → NEW RECORD! 도장과 얼마나 줄였는지", () => {
    mount([], {}, { kind: "seconds", value: 72.3, before: 80 });
    expect(screen.getByText("1분 12.3초")).toBeTruthy();
    expect(screen.getByText("NEW RECORD!")).toBeTruthy();
    expect(screen.getByText("-7.7초")).toBeTruthy();
  });

  it("전보다 느리다 → 내 최고까지 얼마 남았는지(도장은 없다)", () => {
    mount([], {}, { kind: "seconds", value: 61, before: 49.4 });
    expect(screen.getByText("1분 1.0초")).toBeTruthy();
    expect(screen.getByText("BEST 49.4초 (+11.6초)")).toBeTruthy();
    expect(screen.queryByText("NEW RECORD!")).toBeNull();
  });

  it("점수로 겨루는 판 → 초 대신 점수로 견준다", () => {
    mount([], {}, { kind: "score", value: 1350, before: 1200 });
    expect(screen.getByText("1,350점")).toBeTruthy();
    expect(screen.getByText("+150점")).toBeTruthy();
  });

  const above = { rank: 4, name: "쉬는중", value: 28.5 };
  const below = { rank: 6, name: "라임23", value: 31 };
  const fifth: Standing = { kind: "seconds", value: 30, rank: 5, above, below, gap: 1.5 };

  it("WEEKLY RANKING → 바로 위 · 나 · 바로 아래 세 줄과 위 사람까지의 차이", () => {
    mount([], {}, { kind: "seconds", value: 30, before: 32 }, { standing: fifth });
    const ladder = within(screen.getByRole("region", { name: "WEEKLY RANKING" }));
    const rows = ladder.getAllByRole("listitem").map((row) => row.textContent);
    expect(rows).toEqual(["#4쉬는중28.5초", "#5YOU30.0초", "#6라임2331.0초"]);
    expect(ladder.getByText("▲ 쉬는중 1.5초")).toBeTruthy();
  });

  it("이번 판으로 넘은 사람이 있으면 → 그 사람을 넘었다고", () => {
    const standing = { ...fifth, passed: below };
    mount([], {}, { kind: "seconds", value: 30, before: 32 }, { standing });
    expect(screen.getByText("라임23 추월!")).toBeTruthy();
  });

  it("1,000위 밖 → 줄 없이 그 말만", () => {
    mount([], {}, undefined, { standing: { kind: "seconds", value: 300 } });
    const ladder = within(screen.getByRole("region", { name: "WEEKLY RANKING" }));
    expect(ladder.queryAllByRole("listitem")).toEqual([]);
    expect(ladder.getByText("#1,000+")).toBeTruthy();
  });

  const top: Target = { is: "top", kind: "seconds", rival: { rank: 1, name: "일등", value: 20 } };

  it("손님 → 이번 주 1위를 보이고, 순위는 로그인하면 오른다고(순위 줄은 없다)", () => {
    mount([], { isMember: false, status: "repeat", points: 0 }, undefined, { target: top });
    expect(screen.getByText("NO.1 · 일등 20.0초")).toBeTruthy();
    expect(screen.getByText("로그인하면 랭킹에 등록돼요")).toBeTruthy();
    expect(screen.getByRole("link", { name: "LOGIN" })).toBeTruthy();
    expect(screen.queryByRole("region", { name: "WEEKLY RANKING" })).toBeNull();
  });

  it("손님이 보상도 받았으면 → 로그인 안내는 한 번만", () => {
    mount([], { isMember: false }, undefined, { target: top });
    expect(screen.getByText("로그인하면 보상과 랭킹이 저장돼요")).toBeTruthy();
    expect(screen.getAllByRole("link", { name: "LOGIN" })).toHaveLength(1);
  });

  it("손님인데 보상도 랭킹도 없으면 → 로그인 안내가 없다", () => {
    mount([], { isMember: false, status: "repeat", points: 0 });
    expect(screen.queryByRole("link", { name: "LOGIN" })).toBeNull();
  });
});
