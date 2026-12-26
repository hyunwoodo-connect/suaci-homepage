import { describe, it, expect, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import EventCard from "./EventCard";
import en from "@/messages/en.json";
import ja from "@/messages/ja.json";
import type { EventPhase, EventSummary } from "@/types";

// 칸 아래의 내 상태 줄(CardStatus)이 로그인 상태를 읽는다 — 여기서는 손님
vi.mock("@/lib/auth/auth-context", () => ({ useAuth: () => ({ status: "guest" }) }));
vi.mock("@/lib/api/refresh", () => ({
  refreshApi: { locks: () => Promise.resolve([]), me: () => Promise.resolve(null) },
}));

function summary(phase: EventPhase): EventSummary {
  return {
    eventId: "e1",
    slug: "take-four",
    activityId: "a1",
    phase,
    startAt: 0,
    startDtm: "",
    endAt: 0,
    endDtm: "",
    card: { title: "take four", summary: "네 컷 이벤트", order: 1 },
  };
}

function render(phase: EventPhase) {
  return renderToStaticMarkup(
    <NextIntlClientProvider locale="en" messages={en}>
      <EventCard event={summary(phase)} />
    </NextIntlClientProvider>,
  );
}

describe("EventCard", () => {
  it("제목과 /refresh/take-four 링크를 그린다", () => {
    const html = render("live");
    expect(html).toContain("take four");
    expect(html).toContain('href="/refresh/take-four"');
  });

  it("ja에서도 언어 접두사 없는 /refresh/take-four 링크", () => {
    const html = renderToStaticMarkup(
      <NextIntlClientProvider locale="ja" messages={ja}>
        <EventCard event={summary("live")} />
      </NextIntlClientProvider>,
    );
    expect(html).toContain('href="/refresh/take-four"');
    expect(html).not.toContain("/ja/");
  });

  it.each([
    ["upcoming", "coming soon"],
    ["ended", "ended"],
  ] as const)("phase %s → 섬네일 위 태그 %s", (phase, label) => {
    expect(render(phase)).toContain(`>${label}<`);
  });

  it("진행 중 → 태그를 달지 않는다(섬네일만)", () => {
    expect(render("live")).not.toContain(">live<");
  });

  it.each([
    [{ points: 10, boxCount: 3 }, "10 points and 3 random boxes on your first clear of the day"],
    [{ points: 10, boxCount: 0 }, "10 points on your first clear of the day"],
    [{ points: 0, boxCount: 3 }, "3 random boxes"],
  ])("보상 규칙 %o → 하루 첫 판에 받는 것 한 줄", (reward, line) => {
    const play = { minSeconds: 20, rank: "seconds" as const, ...reward };
    const html = renderToStaticMarkup(
      <NextIntlClientProvider locale="en" messages={en}>
        <EventCard event={{ ...summary("live"), play }} />
      </NextIntlClientProvider>,
    );
    expect(html).toContain(`>${line}<`);
  });

  it("규칙이 없는 놀거리 → 받는 것을 적지 않는다", () => {
    const html = renderToStaticMarkup(
      <NextIntlClientProvider locale="en" messages={en}>
        <EventCard event={summary("live")} />
      </NextIntlClientProvider>,
    );
    expect(html).not.toContain("random boxes");
  });

  it("끝난 이벤트 → 박스를 적지 않는다(더는 받을 수 없다)", () => {
    const html = renderToStaticMarkup(
      <NextIntlClientProvider locale="en" messages={en}>
        <EventCard
          event={{
            ...summary("ended"),
            play: { minSeconds: 20, rank: "seconds", points: 10, boxCount: 3 },
          }}
        />
      </NextIntlClientProvider>,
    );
    expect(html).not.toContain("random boxes");
  });

  it("기간이 있으면 → 시작과 끝 날짜, 끝이 없으면 → 늘 열려 있다고 적는다", () => {
    expect(render("live")).not.toContain("always open");
    const openEnded = summary("live");
    delete openEnded.endAt;
    delete openEnded.endDtm;
    const html = renderToStaticMarkup(
      <NextIntlClientProvider locale="en" messages={en}>
        <EventCard event={openEnded} />
      </NextIntlClientProvider>,
    );
    expect(html).toContain(">always open<");
  });

  it("끝나는 날이 없고 아직 열리지 않았으면 → 언제 여는지를 적는다", () => {
    const upcoming = summary("upcoming");
    delete upcoming.endAt;
    delete upcoming.endDtm;
    const html = renderToStaticMarkup(
      <NextIntlClientProvider locale="en" messages={en}>
        <EventCard event={upcoming} />
      </NextIntlClientProvider>,
    );
    expect(html).not.toContain("always open");
    expect(html).toMatch(/>from \d{4}\.\d{2}\.\d{2}</);
  });

  it("박스가 없는 이벤트 → 박스 줄이 없다", () => {
    expect(render("live")).not.toContain("random boxes");
  });

  it("모듈에 섬네일이 있는 게임 → 섬네일 그림", () => {
    const html = renderToStaticMarkup(
      <NextIntlClientProvider locale="en" messages={en}>
        <EventCard event={{ ...summary("live"), activityId: "teum" }} />
      </NextIntlClientProvider>,
    );
    expect(html).toContain("teum%2Fthumb.webp");
  });
});
