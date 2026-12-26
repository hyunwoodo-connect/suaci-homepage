import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";

import ko from "@/messages/ko.json";
import { recordClear } from "@/lib/play-record";

const { state } = vi.hoisted(() => ({ state: { clearedToday: [] as string[] | null } }));
vi.mock("@/components/refresh/useRefresh", () => ({
  useRefresh: () => ({
    me: state.clearedToday === null ? null : { clearedToday: state.clearedToday },
  }),
}));

import CardStatus from "./CardStatus";

function show() {
  render(
    <NextIntlClientProvider locale="ko" messages={ko}>
      <CardStatus eventId="e1" reward="하루 첫 판 10포인트" />
    </NextIntlClientProvider>,
  );
}

describe("CardStatus", () => {
  beforeEach(() => {
    state.clearedToday = null;
  });

  it("손님·깬 적 없음 → 받을 것만", () => {
    show();
    expect(screen.getByText("하루 첫 판 10포인트")).toBeTruthy();
  });

  it("회원이 오늘 이미 받았으면 → 받았다는 말로 바뀐다", () => {
    state.clearedToday = ["e1"];
    show();
    expect(screen.getByText("오늘 받았어요 · 내일 또 받아요")).toBeTruthy();
  });

  it("이 기기에서 깬 기록이 있으면 → 내 기록을 붙인다", () => {
    recordClear({ eventId: "e1", activityId: "a1", at: Date.now(), seconds: 49.4 });
    show();
    expect(screen.getByText("하루 첫 판 10포인트 · 내 기록 49.4초")).toBeTruthy();
  });
});
