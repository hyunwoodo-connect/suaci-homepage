"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";

import Button from "@/components/ui/Button";
import { useBodyScrollLock } from "@/hooks/useBodyScrollLock";
import { useCloseOnBack } from "@/hooks/useCloseOnBack";
import { useFocusTrap } from "@/hooks/useFocusTrap";
import { loadAvatarManifest } from "@/lib/avatar/bundle";
import type { OpenRoom } from "@/lib/avatar/room";
import { LocalAvatarStore } from "@/lib/avatar/record";
import { refreshApi } from "@/lib/api/refresh";
import { tokenStore } from "@/lib/auth/token-store";
import { currentLocks, loadRefreshSoon } from "@/lib/refresh-state";

/** 아바타 칸의 상태: 받는 중 · 서 있음 · 받지 못함 */
type StageStatus = "loading" | "ready" | "failed";

/**
 * refresh 의 내 아바타: 옅은 채움 칸에 지금 차림의 아바타가 서 있고(밀어서 돌려 본다), '꾸미기'를 누르면 같은 칸이 화면 가득 커져 옷장이 열린다.
 * 완성을 누르면(또는 Esc·폰 뒤로가기) 제자리로 돌아온다 — 고른 차림은 이 기기의 아바타 기록에 남아 어느 놀이에서든 그대로 나오고, 로그인했으면 계정에도 올려 둔다(랭킹 판은 아직 차림을 그리지 않는다).
 * 아직 받지 못한 옷은 옷장에서 잠겨 있다(잠긴 옷은 서버가 정한다 — lib/refresh-state).
 * 3D 코드(three)는 이 칸이 뜬 뒤에 따로 받는다(목록은 먼저 보인다). 옷장 안의 글자는 꾸미기 씬이 이 화면의 언어로 그린다(lib/avatar/closet-labels)
 */
export default function AvatarStage() {
  const t = useTranslations("refresh.avatar");
  const locale = useLocale();
  const headingId = useId();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const roomRef = useRef<OpenRoom | null>(null);
  const [status, setStatus] = useState<StageStatus>("loading");
  const [isDressing, setIsDressing] = useState(false);
  const [hasTurned, setHasTurned] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let cancelled = false;
    const manifestJob = loadAvatarManifest();
    const roomJob = import("@/lib/avatar/room");
    // 잠긴 옷을 알고 나서 방을 연다 — 처음 꾸미는 사람에게 잠긴 옷이 입혀지지 않게(못 받으면 지난 목록으로 간다)
    const refreshJob = loadRefreshSoon();
    Promise.all([manifestJob, roomJob, refreshJob])
      .then(([manifest, room]) => {
        if (cancelled) return;
        const options = { locale, locks: currentLocks };
        roomRef.current = room.openAvatarRoom(canvas, manifest, options, {
          onReady: () => setStatus("ready"),
          onToggle(isOpen) {
            setIsDressing(isOpen);
            if (!isOpen) void pushLook();
          },
          onTurn: () => setHasTurned(true),
          onFail: () => setStatus("failed"),
        });
      })
      .catch(() => {
        if (!cancelled) setStatus("failed");
      });
    return () => {
      cancelled = true;
      roomRef.current?.stop();
      roomRef.current = null;
    };
  }, [locale]);

  useBodyScrollLock(isDressing);
  useFocusTrap(frameRef, isDressing);
  const finish = useCloseOnBack(isDressing, () => roomRef.current?.finish());
  useEffect(() => {
    if (!isDressing) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") finish();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [isDressing, finish]);

  // 꾸미는 동안에는 같은 틀이 화면을 덮는 대화상자가 된다(시트와 같은 높이 z-50 — 헤더 위)
  const frameProps = isDressing
    ? {
        className: "fixed inset-0 z-50 bg-studio outline-none select-none",
        role: "dialog",
        "aria-modal": true,
        "aria-label": t("dressing"),
      }
    : { className: "absolute inset-0 outline-none" };
  const isTipShown = status === "ready" && !hasTurned;
  return (
    <section aria-labelledby={headingId}>
      <figure className="m-0 border-b border-line">
        {/* 오른쪽 칸의 끝에서 끝까지(홈의 사진 컷처럼). 이 칸은 꾸미는 동안에도 자리를 지킨다 — 틀이 화면을 덮으러 나가도 아래가 밀려 올라오지 않는다 */}
        <div className="relative aspect-square bg-studio md:aspect-auto md:h-[calc((100dvh-var(--store-bar))*0.64)]">
          <div ref={frameRef} tabIndex={-1} {...frameProps}>
            <canvas
              ref={canvasRef}
              role="img"
              aria-label={t("title")}
              className="block h-full w-full cursor-grab active:cursor-grabbing"
              style={{ WebkitTouchCallout: "none" }}
            />
          </div>
          {/* 돌려 볼 수 있다는 안내는 한 번 돌리면 물러난다(읽어 주는 프로그램에는 알리지 않는다 — 끌어서만 돌릴 수 있다) */}
          <p
            aria-hidden="true"
            className={`pointer-events-none absolute inset-x-0 bottom-[14px] m-0 text-center text-[12px] text-grey transition-opacity duration-500 motion-reduce:transition-none ${isTipShown ? "opacity-100" : "opacity-0"}`}
          >
            {t("turnTip")}
          </p>
          {status === "loading" ? (
            <span
              role="status"
              aria-label={t("loading")}
              className="absolute inset-0 animate-pulse bg-ink/[0.06] motion-reduce:animate-none"
            />
          ) : null}
          {status === "failed" ? (
            <p
              role="alert"
              className="absolute inset-0 m-0 flex items-center justify-center bg-studio px-[24px] text-center text-[14px] text-ink-soft"
            >
              {t("failed")}
            </p>
          ) : null}
        </div>
        <figcaption className="flex items-center justify-between gap-[16px] px-[20px] py-[20px] md:px-[32px] md:py-[24px]">
          <div className="flex min-w-0 flex-col gap-[4px]">
            <h2
              id={headingId}
              className="m-0 text-[22px] leading-[1.1] font-medium tracking-[-0.03em] text-ink"
            >
              {t("title")}
            </h2>
            <p className="m-0 text-[14px] leading-[1.4] text-grey">{t("hint")}</p>
          </div>
          <Button
            variant="secondary"
            size="sm"
            disabled={status !== "ready"}
            onClick={() => roomRef.current?.dress()}
          >
            {t("dress")}
          </Button>
        </figcaption>
      </figure>
    </section>
  );
}

/* ─── 내부 ─────────────────────────── */

// 옷장을 닫으면 지금 차림을 계정에도 남긴다(로그인했을 때만). 실패해도 조용히 지나간다 — 이 기기의 차림은 이미 남았다
async function pushLook(): Promise<void> {
  if (tokenStore.getAccessToken() === null) return;
  try {
    const store = new LocalAvatarStore();
    const { look } = await store.load();
    if (!look) return;
    await refreshApi.saveLook(look);
    // 올리는 사이에 또 갈아입었으면 표시하지 않는다(다음에 닫을 때 다시 올린다)
    const now = await store.load();
    const isSame = JSON.stringify(now.look) === JSON.stringify(look);
    if (isSame) await store.save({ ...now, synced: true });
  } catch {
    // 다음에 옷장을 닫을 때 다시 보낸다
  }
}
