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
      <CardStatus eventId="e1" />
    </NextIntlClientProvider>,
  );
}

describe("CardStatus", () => {
  beforeEach(() => {
    state.clearedToday = null;
  });

  it("손님·깬 적 없음 → 아무것도 그리지 않는다", () => {
    show();
    expect(screen.queryByText(/./)).toBeNull();
  });

  it("회원이 오늘 이미 받았으면 → 받았다고 적는다", () => {
    state.clearedToday = ["e1"];
    show();
    expect(screen.getByText("오늘 받음")).toBeTruthy();
  });

  it("이 기기에서 깬 기록이 있으면 → 내 기록을 붙인다", () => {
    recordClear({ eventId: "e1", activityId: "a1", at: Date.now(), seconds: 49.4 });
    show();
    expect(screen.getByText("내 기록 49.4초")).toBeTruthy();
  });
});
