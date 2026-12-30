"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";

import PlayIcon from "@/components/refresh/PlayIcon";
import { ISLAND_PATH, REFRESH_PATH } from "@/constants/site";
import { getPathname, useRouter } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { refreshApi } from "@/lib/api/refresh";
import { useAuth } from "@/lib/auth/auth-context";

/** 알림이 떠 있는 시간(ms) */
const NOTE_MS = 2600;

/** 내 섬의 링크를 보낸다: 폰은 공유 창, 없으면 복사. 손님은 로그인부터(섬은 계정의 것이다) */
export default function ShareIsle() {
  const t = useTranslations("refresh.lucky");
  const locale = useLocale() as Locale;
  const router = useRouter();
  const { status } = useAuth();
  const [note, setNote] = useState<string | null>(null);
  const [code, setCode] = useState<string | null>(null);
  const isMember = status === "authenticated";

  // 코드는 미리 받아 둔다 — 누른 뒤에 기다리면 사파리가 공유 창과 복사를 막는다
  useEffect(() => {
    if (!isMember) return;
    let cancelled = false;
    refreshApi
      .myIsland()
      .then((mine) => {
        if (!cancelled) setCode(mine);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isMember]);

  function tell(key: "copied" | "failed") {
    const text = t(key);
    setNote(text);
    setTimeout(() => setNote(null), NOTE_MS);
  }

  async function share() {
    if (!isMember) {
      router.push({ pathname: "/login", query: { next: REFRESH_PATH } });
      return;
    }
    try {
      const mine = code ?? (await refreshApi.myIsland());
      const path = getPathname({ href: `${ISLAND_PATH}/${mine}`, locale });
      const url = `${location.origin}${path}`;
      const isPhone = matchMedia("(pointer: coarse)").matches;
      if (isPhone && "share" in navigator) {
        await navigator.share({ url });
        return;
      }
      await navigator.clipboard.writeText(url);
      tell("copied");
    } catch (err) {
      // 공유 창을 그냥 닫은 것은 실패가 아니다
      if (err instanceof DOMException && err.name === "AbortError") return;
      tell("failed");
    }
  }

  return (
    <span className="pointer-events-auto relative shrink-0">
      <button
        type="button"
        data-tone="white"
        data-shape="round"
        className="play-btn"
        aria-label={t("share")}
        onClick={() => void share()}
      >
        <PlayIcon name="share" size={26} />
      </button>
      <span role="status">
        {note ? (
          <span className="play-tag absolute right-0 bottom-[calc(100%+10px)] whitespace-nowrap">
            {note}
          </span>
        ) : null}
      </span>
    </span>
  );
}
