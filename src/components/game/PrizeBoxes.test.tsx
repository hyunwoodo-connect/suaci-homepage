import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { PlayOutcome } from "@/lib/play-session";
import type { BoxPrize } from "@/types";

vi.mock("@/lib/avatar/bundle", () => ({
  // 받는 중으로 둔다(그림이 오기 전의 칸 — 이름은 그대로 보인다)
  loadAvatarManifest: () => new Promise(() => {}),
  avatarAssetUrl: () => null,
}));

import PrizeBoxes, { SHAKE_MS } from "./PrizeBoxes";
import type { PlayRecord } from "./PrizeBoxes";

const ITEM: BoxPrize = { kind: "item", item: "board" };
const BONUS: BoxPrize = { kind: "points", points: 5 };

/** 하루 첫 판(10포인트)에 그 박스들을 받은 결과. 덮어써서 다른 결과를 만든다 */
function mount(prizes: BoxPrize[], over: Partial<PlayOutcome> = {}, record?: PlayRecord) {
  const on = { onAgain: vi.fn(), onLeave: vi.fn(), onClose: vi.fn() };
  const outcome: PlayOutcome = { status: "rewarded", points: 10, prizes, isMember: true, ...over };
  render(<PrizeBoxes outcome={outcome} record={record} {...on} />);
  return on;
}

/** 박스가 흔들리고 펑 터질 때까지 */
function waitPop() {
  act(() => {
    vi.advanceTimersByTime(SHAKE_MS);
  });
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("PrizeBoxes", () => {
  it("처음 → clear! 와 박스 수만큼의 박스", () => {
    mount([ITEM, BONUS]);
    expect([
      !!screen.getByText("clear!"),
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
    expect([!!screen.getByText("+5"), !!screen.getByRole("heading", { name: "5포인트" })]).toEqual([
      true,
      true,
    ]);
  });

  it("다음 → 다음 박스를 열고, 마지막 뒤에는 오늘 받은 포인트(늘 주는 것 + 덤)·잔액·받은 옷과 다시 하기", () => {
    mount([ITEM, BONUS], { balance: 135 });
    fireEvent.click(screen.getByRole("button", { name: "랜덤박스 1 열기" }));
    waitPop();
    fireEvent.click(screen.getByRole("button", { name: "다음" }));
    waitPop();
    const second = !!screen.getByRole("heading", { name: "5포인트" });
    fireEvent.click(screen.getByRole("button", { name: "다음" }));
    const won = screen.getByRole("list", { name: "받은 것" }).textContent;
    expect([
      second,
      !!screen.getByText("+15포인트"),
      !!screen.getByText("지금 135포인트"),
      won,
      !!screen.getByRole("button", { name: "다시 하기" }),
    ]).toEqual([true, true, true, "스케이트보드", true]);
  });

  it.each([
    ["repeat", "오늘 보상은 이미 받았어요. 내일 또 받아요."],
    ["rejected", "이번 기록은 받지 못했어요."],
    ["failed", "연결이 끊겨 기록을 남기지 못했어요."],
  ] as const)("보상이 없는 판(%s) → 박스 없이 그 까닭 한 줄", (status, note) => {
    mount([], { status, points: 0 });
    expect([
      screen.queryByRole("button", { name: /랜덤박스/ }),
      screen.getByRole("status").textContent,
    ]).toEqual([null, note]);
  });

  it("손님이 받으면 → 로그인하면 계정에 쌓인다고 알리고 로그인으로 가는 길, 회원에게는 없다", () => {
    mount([], { isMember: false });
    const link = screen.getByRole("link", { name: "로그인" });
    expect(link.getAttribute("href")).toBe("/login?next=/refresh");
  });

  it("회원이 받으면 → 로그인 안내가 없다", () => {
    mount([]);
    expect(screen.queryByRole("link", { name: "로그인" })).toBeNull();
  });

  it("다 연 뒤 다시 하기 · 나가기 · 닫기 → 누른 것을 알린다", () => {
    const on = mount([]);
    fireEvent.click(screen.getByRole("button", { name: "다시 하기" }));
    fireEvent.click(screen.getByRole("button", { name: "나가기" }));
    fireEvent.click(screen.getByRole("button", { name: "닫기" }));
    expect([on.onAgain, on.onLeave, on.onClose].map((f) => f.mock.calls.length)).toEqual([1, 1, 1]);
  });

  it("처음 깬 판 → 걸린 시간만 크게, 견줄 최고는 없다", () => {
    mount([], {}, { seconds: 49.4 });
    expect(screen.getByText("49.4초")).toBeTruthy();
    expect(screen.queryByText(/내 최고/)).toBeNull();
  });

  it("전보다 빨리 깼다 → 내 최고 기록!", () => {
    mount([], {}, { seconds: 72.3, before: 80 });
    expect(screen.getByText("1분 12.3초")).toBeTruthy();
    expect(screen.getByText("내 최고 기록!")).toBeTruthy();
  });

  it("전보다 느리다 → 내 최고를 같이 보인다", () => {
    mount([], {}, { seconds: 61, before: 49.4 });
    expect(screen.getByText("1분 1.0초")).toBeTruthy();
    expect(screen.getByText("내 최고 49.4초")).toBeTruthy();
  });
});
