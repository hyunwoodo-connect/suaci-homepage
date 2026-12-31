"use client";

import { useEffect, useId, useRef, useState } from "react";

import { useLocale, useTranslations } from "next-intl";

import PlayIcon from "@/components/refresh/PlayIcon";
import { useRefresh } from "@/components/refresh/useRefresh";
import { useBodyScrollLock } from "@/hooks/useBodyScrollLock";
import { useCloseOnBack } from "@/hooks/useCloseOnBack";
import { useFocusTrap } from "@/hooks/useFocusTrap";
import { avatarAssetUrl, loadAvatarManifest } from "@/lib/avatar/bundle";
import type { BodyId, Locks } from "@/lib/avatar/outfit";
import type { OpenRoom } from "@/lib/avatar/room";
import { pushLook } from "@/lib/avatar-sync";
import { currentLocks, loadRefreshSoon, subscribeRefresh } from "@/lib/refresh-state";

import BodyPick from "./BodyPick";
import { wearIsleMood } from "./isle-mood";
import PhotoIsle from "./PhotoIsle";
import ShareIsle from "./ShareIsle";

/** 아바타 칸의 상태: 받는 중 · 서 있음 · 받지 못함 */
type StageStatus = "loading" | "ready" | "failed";

/** 두 몸의 그림(받기 전에는 비어 있다) */
const NO_PICTURES: Readonly<Record<BodyId, string | null>> = { a: null, b: null };

interface AvatarStageProps {
  /** 게임의 기록 이름 → 이 언어의 이름(잠긴 옷이 어디서 나오는지 적을 때) */
  gameNames?: Readonly<Record<string, string>>;
}

/**
 * 내 섬: 떠 있는 섬에 지금 차림의 내 아바타가 산다(lib/refresh-world). 한 벌의 셋을 모아 이사하면 섬이 통째로 바뀐다. 처음 온 사람은 여기서 몸부터 고른다(놀이에서는 묻지 않는다). 춤추고, 톡 누르면 뛰고, 밀면 돈다. 게임은 아래 로비에 있다(오너 12/30).
 * CUSTOMIZE 를 누르면 같은 칸이 화면 가득 커져 옷장이 열린다.
 * 완성을 누르면(또는 Esc·폰 뒤로가기) 제자리로 돌아온다 — 고른 차림은 이 기기의 아바타 기록에 남아 어느 놀이에서든 그대로 나오고, 로그인했으면 계정에도 올려 둔다(랭킹 판은 아직 차림을 그리지 않는다).
 * 아직 받지 못한 옷은 옷장에서 잠겨 있다(잠긴 옷은 서버가 정한다 — lib/refresh-state).
 * 3D 코드(three)는 이 칸이 뜬 뒤에 따로 받는다(목록은 먼저 보인다). 옷장 안의 글자는 꾸미기 씬이 이 화면의 언어로 그린다(lib/avatar/closet-labels)
 */
export default function AvatarStage({ gameNames = {} }: AvatarStageProps) {
  const t = useTranslations("refresh.avatar");
  const { me } = useRefresh();
  const locale = useLocale();
  const headingId = useId();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const roomRef = useRef<OpenRoom | null>(null);
  const namesRef = useRef(gameNames);
  const [status, setStatus] = useState<StageStatus>("loading");
  const [isDressing, setIsDressing] = useState(false);
  const [hasTurned, setHasTurned] = useState(false);
  /** 처음 온 사람이 지금 하고 있는 몸(고를 것이 없으면 null) */
  const [newBody, setNewBody] = useState<BodyId | null>(null);
  const [pictures, setPictures] = useState(NO_PICTURES);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let cancelled = false;
    const manifestJob = loadAvatarManifest();
    const roomJob = import("@/lib/avatar/room");
    const worldJob = import("@/lib/refresh-world/world");
    // 잠긴 옷을 알고 나서 방을 연다 — 처음 꾸미는 사람에게 잠긴 옷이 입혀지지 않게(못 받으면 지난 목록으로 간다)
    const refreshJob = loadRefreshSoon();
    Promise.all([manifestJob, roomJob, worldJob, refreshJob])
      .then(([manifest, room, world]) => {
        if (cancelled) return;
        setPictures({
          a: avatarAssetUrl(manifest, "thumb_doll_a"),
          b: avatarAssetUrl(manifest, "thumb_doll_b"),
        });
        const locks = () => namedLocks(currentLocks(), namesRef.current);
        const options = { locale, locks, set: world.myIsland };
        roomRef.current = room.openAvatarRoom(canvas, manifest, options, {
          onReady: () => setStatus("ready"),
          onToggle(isOpen) {
            setIsDressing(isOpen);
            if (!isOpen) void pushLook();
          },
          onTurn: () => setHasTurned(true),
          onNewcomer: (isNew, body) => setNewBody(isNew ? body : null),
          onIsle: (mood) => wearIsleMood(canvas, mood),
          onFail: () => setStatus("failed"),
        });
      })
      .catch(() => {
        if (!cancelled) setStatus("failed");
      });
    // 내 것이 늦게 오거나 로그인한 사람이 바뀌면 그 사람의 차림으로 갈아입는다
    const unsubscribe = subscribeRefresh(() => roomRef.current?.refit());
    return () => {
      cancelled = true;
      unsubscribe();
      roomRef.current?.stop();
      roomRef.current = null;
      wearIsleMood(canvas, null);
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
  function settle() {
    roomRef.current?.settleBody();
    setNewBody(null);
    void pushLook();
  }

  const isTipShown = status === "ready" && !hasTurned;
  return (
    <section aria-labelledby={headingId}>
      <figure className="m-0">
        {/* 오른쪽 칸의 끝에서 끝까지(홈의 사진 컷처럼). 이 칸은 꾸미는 동안에도 자리를 지킨다 — 틀이 화면을 덮으러 나가도 아래가 밀려 올라오지 않는다 */}
        <div className="relative h-[max(330px,calc(100svh-var(--store-bar)))] bg-[var(--sky-low)]">
          <div ref={frameRef} tabIndex={-1} {...frameProps}>
            <canvas
              ref={canvasRef}
              role="img"
              aria-label={t("title")}
              className="block h-full w-full cursor-grab active:cursor-grabbing"
              style={{ WebkitTouchCallout: "none" }}
            />
          </div>
          {/* 돌려 볼 수 있다는 안내는 제목 아래에 — 한 번 돌리면 물러난다(읽어 주는 프로그램에는 알리지 않는다 — 끌어서만 돌릴 수 있다) */}
          {me ? (
            // 읽어 주는 프로그램에는 아래의 내 포인트 칸이 한 번만 알린다
            <p
              aria-hidden="true"
              className="num pointer-events-none absolute top-[70px] right-[16px] m-0 flex items-center gap-[8px] rounded-full border-[3px] border-ink bg-white px-[14px] py-[7px] text-[20px] leading-none font-extrabold md:top-[136px] md:right-[28px] md:text-[26px]"
            >
              <span className="play-coin" />
              {me.points.balance.toLocaleString("en-US")}
            </p>
          ) : null}
          <p
            data-testid="swipe-tip"
            aria-hidden="true"
            className={`play-hint pointer-events-none absolute top-[114px] left-[20px] m-0 max-w-[9em] text-[13px] leading-[1.35] font-semibold break-keep text-ink md:top-[252px] md:left-[28px] md:max-w-none md:text-[15px] transition-opacity duration-500 motion-reduce:transition-none ${isTipShown ? "opacity-100" : "opacity-0"}`}
          >
            <span className="inline-flex rounded-full bg-white/85 px-2.5 py-0.5 text-ink">
              <PlayIcon name="swipe" size={32} />
            </span>
          </p>
          {status === "loading" ? (
            <span
              role="status"
              aria-label={t("loading")}
              className="absolute inset-0 animate-pulse bg-ink/[0.06] motion-reduce:animate-none"
            />
          ) : null}
          {status === "failed" ? (
            <div
              role="alert"
              className="absolute inset-0 flex flex-col items-center justify-center gap-[14px] px-[24px] text-center text-[16px] font-semibold"
            >
              {t("failed")}
              <button
                type="button"
                data-size="sm"
                data-tone="white"
                className="play-btn"
                onClick={() => location.reload()}
              >
                {t("retry")}
              </button>
            </div>
          ) : null}
          {/* 아바타를 미는 손을 막지 않게 단추만 누를 수 있다 */}
          <figcaption className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col items-center gap-[12px] px-[16px] pb-[18px] md:pb-[28px]">
            <h2
              id={headingId}
              className="play-title m-0 text-[30px] leading-none md:text-[40px] [@media(max-height:430px)]:sr-only"
            >
              {t("island")}
            </h2>
            {newBody ? (
              <BodyPick
                initial={newBody}
                pictures={pictures}
                onChoose={(body) => roomRef.current?.chooseBody(body)}
                onDone={settle}
              />
            ) : (
              <div className="flex w-full max-w-[400px] items-center gap-[10px]">
                <button
                  type="button"
                  className="play-btn pointer-events-auto min-w-0 flex-1"
                  disabled={status !== "ready"}
                  aria-label={`${t("customize")} — ${t("dress")}`}
                  onClick={() => roomRef.current?.dress()}
                >
                  <PlayIcon name="wear" size={28} />
                  {t("customize")}
                </button>
                <PhotoIsle shoot={() => roomRef.current?.photo() ?? null} />
                <ShareIsle />
              </div>
            )}
          </figcaption>
        </div>
      </figure>
    </section>
  );
}

/* ─── 내부 ─────────────────────────── */

// 받는 곳 이름을 이 언어의 게임 이름으로 바꾼다(서버는 기록의 한국어 이름을 준다)
function namedLocks(locks: Locks, names: Readonly<Record<string, string>>): Locks {
  const entries = [...locks].map(([item, from]): [string, string] => [item, names[from] ?? from]);
  return new Map(entries);
}
