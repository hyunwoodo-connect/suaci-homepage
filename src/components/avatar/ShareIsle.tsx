"use client";

import { useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";

import PlayIcon from "@/components/refresh/PlayIcon";
import { ISLAND_PATH, REFRESH_PATH } from "@/constants/site";
import { getPathname, useRouter } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { refreshApi } from "@/lib/api/refresh";
import { useAuth } from "@/lib/auth/auth-context";

/** 알림이 떠 있는 시간(ms) */
const NOTE_MS = 2600;

interface ShareIsleProps {
  /** 단추가 화면 가운데에 있다 — 알림을 그 아래 가운데에 띄운다(오른쪽 끝에 맞추면 왼쪽이 잘린다) */
  isCentered?: boolean;
}

/** 내 섬의 링크를 보낸다: 폰은 공유 창, 없으면 복사. 손님은 로그인부터(섬은 계정의 것이다) */
export default function ShareIsle({ isCentered = false }: ShareIsleProps) {
  const t = useTranslations("refresh.lucky");
  const locale = useLocale() as Locale;
  const router = useRouter();
  const { status } = useAuth();
  const [note, setNote] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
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

  useEffect(() => () => clearTimeout(timer.current), []);

  function tell(text: string, isKept = false) {
    clearTimeout(timer.current);
    setNote(text);
    if (!isKept) timer.current = setTimeout(() => setNote(null), NOTE_MS);
  }

  async function share() {
    if (!isMember) {
      router.push({ pathname: "/login", query: { next: REFRESH_PATH } });
      return;
    }
    const mine = code ?? (await refreshApi.myIsland().catch(() => null));
    if (!mine) {
      const failed = t("failed");
      tell(failed);
      return;
    }
    const path = getPathname({ href: `${ISLAND_PATH}/${mine}`, locale });
    const url = `${location.origin}${path}`;
    try {
      const isPhone = matchMedia("(pointer: coarse)").matches;
      if (isPhone && "share" in navigator) {
        await navigator.share({ url });
        return;
      }
      await navigator.clipboard.writeText(url);
      const copied = t("copied");
      tell(copied);
    } catch (err) {
      // 공유 창을 그냥 닫은 것은 실패가 아니다
      if (err instanceof DOMException && err.name === "AbortError") return;
      // 브라우저가 공유와 복사를 막았다 — 손으로 복사할 수 있게 주소를 남겨 둔다
      tell(url, true);
    }
  }

  const place = isCentered
    ? "top-[calc(100%+12px)] left-1/2 z-10 -translate-x-1/2"
    : "right-0 bottom-[calc(100%+64px)]";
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
          <span
            className={`play-tag absolute w-max max-w-[min(340px,86vw)] text-center leading-[1.3] break-all select-all ${place}`}
          >
            {note}
          </span>
        ) : null}
      </span>
    </span>
  );
}
