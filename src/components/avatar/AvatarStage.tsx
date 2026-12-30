"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { getImageProps } from "next/image";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";

import PlayIcon from "@/components/refresh/PlayIcon";
import { useRefresh } from "@/components/refresh/useRefresh";
import { REFRESH_PATH } from "@/constants/site";
import { useBodyScrollLock } from "@/hooks/useBodyScrollLock";
import { useCloseOnBack } from "@/hooks/useCloseOnBack";
import { useFocusTrap } from "@/hooks/useFocusTrap";
import { loadAvatarManifest } from "@/lib/avatar/bundle";
import type { OpenRoom } from "@/lib/avatar/room";
import { pushLook } from "@/lib/avatar-sync";
import { readClear } from "@/lib/play-record";
import { currentLocks, loadRefreshSoon, subscribeRefresh } from "@/lib/refresh-state";
import type { WorldRemote } from "@/lib/refresh-world/world";

/** 섬 둘레에 거는 게임 하나 */
export interface StageGame {
  id: string;
  slug: string;
  title: string;
  summary?: string;
  thumbnail?: string;
  /** 깨는 게임인가(깨는 것이 없는 놀거리도 있다) */
  canClear?: boolean;
}

interface AvatarStageProps {
  /** 지금 열린 게임들(없으면 섬에 아바타만 선다) */
  games?: readonly StageGame[];
}

const NO_GAMES: readonly StageGame[] = [];
/** 타일 그림의 크기(px) — next/image 가 내는 크기 가운데 하나 */
const TILE_PX = 384;

/** 아바타 칸의 상태: 받는 중 · 서 있음 · 받지 못함 */
type StageStatus = "loading" | "ready" | "failed";

/**
 * refresh 의 3D 로비: 떠 있는 섬에 내 아바타가 서고 게임들이 둘레를 돈다(lib/refresh-world). 앞에 온 게임의 이름과 시작이 아래에 뜬다.
 * 무대에 지금 차림의 아바타가 서 있고(밀어서 돌려 본다), 무대 위에 얹은 '꾸미기'를 누르면 같은 칸이 화면 가득 커져 옷장이 열린다.
 * 완성을 누르면(또는 Esc·폰 뒤로가기) 제자리로 돌아온다 — 고른 차림은 이 기기의 아바타 기록에 남아 어느 놀이에서든 그대로 나오고, 로그인했으면 계정에도 올려 둔다(랭킹 판은 아직 차림을 그리지 않는다).
 * 아직 받지 못한 옷은 옷장에서 잠겨 있다(잠긴 옷은 서버가 정한다 — lib/refresh-state).
 * 3D 코드(three)는 이 칸이 뜬 뒤에 따로 받는다(목록은 먼저 보인다). 옷장 안의 글자는 꾸미기 씬이 이 화면의 언어로 그린다(lib/avatar/closet-labels)
 */
export default function AvatarStage({ games = NO_GAMES }: AvatarStageProps) {
  const t = useTranslations("refresh.avatar");
  const tw = useTranslations("refresh.world");
  const tm = useTranslations("refresh.mine");
  const router = useRouter();
  const { me } = useRefresh();
  const locale = useLocale();
  const headingId = useId();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const roomRef = useRef<OpenRoom | null>(null);
  const [status, setStatus] = useState<StageStatus>("loading");
  const [isDressing, setIsDressing] = useState(false);
  const [hasTurned, setHasTurned] = useState(false);
  const [front, setFront] = useState(0);
  const remoteRef = useRef<WorldRemote | null>(null);
  // 화면이 새로 그려져도 같은 게임들이면 무대를 다시 차리지 않는다
  const gamesKey = JSON.stringify(games);
  const hung = useMemo(() => JSON.parse(gamesKey) as StageGame[], [gamesKey]);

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
        const tiles = hung.map((game) => ({
          picture: tilePicture(game.thumbnail),
          isDone: readClear(game.id) !== null,
        }));
        const { set, remote } = world.gameWorld(tiles, {
          onFront: setFront,
          onOpen: (index) => router.push(`${REFRESH_PATH}/${hung[index].slug}`),
          onTurn: () => setHasTurned(true),
        });
        remoteRef.current = remote;
        const options = { locale, locks: currentLocks, set };
        roomRef.current = room.openAvatarRoom(canvas, manifest, options, {
          onReady() {
            setStatus("ready");
            // 아직 안 깬 첫 게임이 돌아와 앞에 선다
            const next = hung.findIndex((one) => one.canClear && readClear(one.id) === null);
            if (next > 0) remote.show(next);
          },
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
    // 내 것이 늦게 오거나 로그인한 사람이 바뀌면 그 사람의 차림으로 갈아입는다
    const unsubscribe = subscribeRefresh(() => roomRef.current?.refit());
    return () => {
      cancelled = true;
      unsubscribe();
      roomRef.current?.stop();
      roomRef.current = null;
    };
  }, [locale, hung, router]);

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
  const game = hung[front] ?? hung[0];
  return (
    <section aria-labelledby={headingId}>
      <figure className="m-0">
        {/* 오른쪽 칸의 끝에서 끝까지(홈의 사진 컷처럼). 이 칸은 꾸미는 동안에도 자리를 지킨다 — 틀이 화면을 덮으러 나가도 아래가 밀려 올라오지 않는다 */}
        <div className="relative h-[max(600px,calc(100svh-var(--store-bar)))] bg-[var(--sky-low)]">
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
            <p className="num pointer-events-none absolute top-[70px] right-[16px] m-0 flex items-center gap-[8px] rounded-full border-[3px] border-ink bg-white px-[14px] py-[7px] text-[20px] leading-none font-extrabold md:top-[136px] md:right-[28px] md:text-[26px]">
              <span aria-hidden="true" className="play-coin" />
              <span className="sr-only">{tm("points")}</span>
              {me.points.balance.toLocaleString("en-US")}
            </p>
          ) : null}
          <p
            data-testid="swipe-tip"
            aria-hidden="true"
            className={`pointer-events-none absolute top-[114px] left-[20px] m-0 max-w-[9em] text-[13px] leading-[1.35] font-semibold break-keep text-ink md:top-[252px] md:left-[28px] md:max-w-none md:text-[15px] transition-opacity duration-500 motion-reduce:transition-none ${isTipShown ? "opacity-100" : "opacity-0"}`}
          >
            <PlayIcon name="swipe" size={40} />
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
          {/* 앞에 온 게임의 이름과 단추는 무대 위에 얹는다 — 고리와 아바타를 미는 손을 막지 않게 단추만 누를 수 있다 */}
          <figcaption className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col items-center gap-[12px] px-[16px] pb-[18px] md:pb-[28px]">
            <h2 id={headingId} className="sr-only">
              {t("title")}
            </h2>
            {game ? (
              <div className="flex w-full max-w-[460px] items-center justify-between gap-[8px]">
                <StepButton label={tw("previous")} onPress={() => remoteRef.current?.go(-1)}>
                  ‹
                </StepButton>
                <div aria-live="polite" className="flex min-w-0 flex-col items-center text-center">
                  <p className="m-0 play-title text-[28px] leading-[1.1] tracking-[-0.04em] break-keep md:text-[38px]">
                    {game.title}
                  </p>
                  {game.summary ? (
                    <p className="m-0 mt-[6px] text-[15px] leading-[1.35] font-semibold break-keep">
                      {game.summary}
                    </p>
                  ) : null}
                </div>
                <StepButton label={tw("next")} onPress={() => remoteRef.current?.go(1)}>
                  ›
                </StepButton>
              </div>
            ) : null}
            <div className="pointer-events-auto flex w-full max-w-[460px] gap-[10px]">
              {game ? (
                <Link href={`${REFRESH_PATH}/${game.slug}`} className="play-btn min-w-0 flex-1">
                  {tw("play")}
                </Link>
              ) : null}
              <button
                type="button"
                data-tone="white"
                className={`play-btn ${game ? "" : "flex-1"}`}
                disabled={status !== "ready"}
                aria-label={t("dress")}
                onClick={() => roomRef.current?.dress()}
              >
                <PlayIcon name="wear" size={30} />
              </button>
            </div>
          </figcaption>
        </div>
      </figure>
    </section>
  );
}

/* ─── 하위 컴포넌트 ─────────────────────────── */

interface StepButtonProps {
  label: string;
  onPress(): void;
  children: string;
}

/** 고리를 한 칸 돌리는 둥근 단추 */
function StepButton({ label, onPress, children }: StepButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onPress}
      data-tone="white"
      data-shape="round"
      className="play-btn pointer-events-auto"
    >
      {children}
    </button>
  );
}

/* ─── 내부 ─────────────────────────── */

// 타일에 붙일 그림 주소: 목록 그림을 타일 크기로 줄인 것(원본은 타일 스물몇 장에 무겁다)
function tilePicture(thumbnail: string | undefined): string | null {
  if (!thumbnail) return null;
  const { props } = getImageProps({
    src: thumbnail,
    alt: "",
    width: TILE_PX / 2,
    height: TILE_PX / 2,
  });
  return props.src;
}
