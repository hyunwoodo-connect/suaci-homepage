"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";

import { Link } from "@/i18n/navigation";
import InputField from "@/components/ui/InputField";
import { REFRESH_PATH } from "@/constants/site";
import { ApiClientError } from "@/lib/api/errors";
import { refreshApi } from "@/lib/api/refresh";
import { useAuth } from "@/lib/auth/auth-context";
import { acceptKeptChallenge, claimHeldOnce } from "@/lib/refresh-claim";
import { patchMe, reloadRefresh } from "@/lib/refresh-state";
import type { ClaimedPlays, MeRefresh } from "@/types";

import PlayIcon from "./PlayIcon";
import { useHasCleared } from "./useHasCleared";
import { TICKETS_EVENT } from "./useLucky";
import { useRefresh } from "./useRefresh";

/** 서버의 이름 규칙(한글·일본어·영문·숫자 2~10자)과 같다 — 보내기 전에 같은 까닭을 먼저 알린다 */
const NICKNAME_PATTERN = /^[가-힣ㄱ-ㅎㅏ-ㅣぁ-ゖァ-ヺー一-鿿々a-zA-Z0-9]{2,10}$/;

const LOGIN_HREF = { pathname: "/login", query: { next: REFRESH_PATH } } as const;

/**
 * refresh 의 내 것: 로그인했으면 가진 포인트(큰 숫자)와 랭킹에 보이는 이름, 손님이면 로그인하면 무엇이 달라지는지 한 줄과 로그인.
 * 로그인한 직후에는 손님일 때 이 기기가 받아 둔 포인트와 옷을 계정으로 옮기고 한 줄로 알린다
 */
export default function RefreshMine() {
  const t = useTranslations("refresh.mine");
  const { status, user } = useAuth();
  const { me, isMeLoading } = useRefresh();
  const [moved, setMoved] = useState<ClaimedPlays | null>(null);
  const [gift, setGift] = useState(0);
  const hasCleared = useHasCleared();
  const userId = user?.userId;

  useEffect(() => {
    if (status !== "authenticated" || !userId) return;
    let cancelled = false;
    const settle = async () => {
      const claimed = await claimHeldOnce(userId);
      if (claimed && !cancelled) {
        setMoved(claimed);
        // 옮겨 온 포인트와 옷이 보이게 다시 받는다(받는 중이던 것은 옮기기 전의 값일 수 있다)
        void reloadRefresh();
      }
      const tickets = await acceptKeptChallenge(userId);
      if (tickets === 0) return;
      const arrived = new Event(TICKETS_EVENT);
      window.dispatchEvent(arrived);
      if (!cancelled) setGift(tickets);
    };
    void settle();
    return () => {
      cancelled = true;
    };
  }, [status, userId]);

  // 손님에게 로그인은 첫 판을 깬 뒤에 권한다 — 놀기도 전에 가입 얘기부터 꺼내지 않는다
  if (status === "anonymous" && !hasCleared) return null;

  // 로그인 상태를 알기 전에도 같은 칸이 같은 높이로 서 있다 — 정해진 뒤에 아래 게임들이 밀려 내려가지 않게
  return (
    <section
      aria-label={t("label")}
      aria-busy={status === "loading" || isMeLoading}
      className="play-panel flex min-h-[104px] flex-col justify-center gap-[16px] px-[20px] py-[20px] md:px-[32px] md:py-[26px]"
    >
      {status === "authenticated" && me ? <Member me={me} /> : null}
      {status === "authenticated" && !me && !isMeLoading ? (
        <p className="m-0 text-[15px] leading-[1.4] text-grey">{t("failed")}</p>
      ) : null}
      {status === "anonymous" ? (
        <div className="flex items-center justify-between gap-[16px]">
          <p className="m-0 flex min-w-0 flex-col gap-[4px]">
            <span className="text-[24px] leading-none font-extrabold">{t("guestName")}</span>
            <span className="text-[14px] leading-[1.4] break-keep text-grey">{t("guest")}</span>
          </p>
          <Link href={LOGIN_HREF} data-size="sm" data-tone="sun" className="play-btn shrink-0">
            {t("login")}
          </Link>
        </div>
      ) : null}
      {moved ? (
        <p role="status" className="num m-0 text-[14px] leading-[1.4] text-grey">
          {t("moved", { points: moved.points, items: moved.items.length })}
        </p>
      ) : null}
      {gift > 0 ? (
        <p role="status" className="num m-0 text-[16px] leading-[1.4] font-extrabold">
          {t("gift", { n: gift })}
        </p>
      ) : null}
    </section>
  );
}

/* ─── 하위 컴포넌트 ─────────────────────────── */

interface MemberProps {
  me: MeRefresh;
}

/** 로그인한 사람: 포인트는 이 칸의 주인공이라 게임 이름만큼 크게, 그 아래 랭킹에 보이는 이름과 바꾸기 */
function Member({ me }: MemberProps) {
  const t = useTranslations("refresh.mine");
  const [isEditing, setIsEditing] = useState(false);
  const renameRef = useRef<HTMLButtonElement>(null);
  // 이름 칸을 닫으면 초점을 '바꾸기'로 돌려 준다(키보드로 온 사람이 길을 잃지 않게)
  const closeForm = () => {
    setIsEditing(false);
    requestAnimationFrame(() => renameRef.current?.focus());
  };
  const shown = useCountUp(me.points.balance);
  const balance = shown.toLocaleString("en-US");
  // 자릿수가 늘면 글자를 줄여 칸을 넘지 않게(다 오른 값의 길이로 정해 오르는 동안 크기가 흔들리지 않는다)
  const digits = me.points.balance.toLocaleString("en-US").length;
  const widest = 78 / (0.62 * digits + 1.4);
  const fontSize = `min(${widest}vw, clamp(56px, 6vw, 84px))`;
  return (
    <>
      <p className="m-0 flex flex-col gap-[6px]">
        <span className="sr-only">{t("points")}</span>
        {/* 오르는 동안의 숫자는 읽어 주지 않는다 — 읽어 주는 프로그램에는 다 오른 값만 */}
        <span
          aria-hidden="true"
          className="num flex items-center gap-[12px] leading-[0.94] font-extrabold tracking-[-0.04em]"
          style={{ fontSize }}
        >
          <span className="play-coin shrink-0" />
          {balance}
        </span>
        <span className="sr-only">{me.points.balance.toLocaleString("en-US")}</span>
      </p>
      {isEditing ? (
        <NameForm me={me} onDone={closeForm} />
      ) : (
        <p className="m-0 flex flex-wrap items-center gap-x-[12px] text-[15px] leading-[1.4]">
          <span className="sr-only">{t("nameLabel")}</span>
          <span className="text-[20px] font-extrabold">{me.name}</span>
          <button
            ref={renameRef}
            type="button"
            aria-label={t("rename")}
            data-size="sm"
            data-tone="white"
            className="play-btn"
            onClick={() => setIsEditing(true)}
          >
            <PlayIcon name="edit" size={18} />
          </button>
        </p>
      )}
    </>
  );
}

interface NameFormProps {
  me: MeRefresh;
  onDone(): void;
}

/** 랭킹에 보이는 이름 바꾸기: 저장하면 바로 닫힌다. 비우고 저장하면 기본 이름으로 돌아간다 */
function NameForm({ me, onDone }: NameFormProps) {
  const t = useTranslations("refresh.mine");
  const [value, setValue] = useState(me.nickname ?? "");
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  async function save() {
    const nickname = value.trim();
    if (nickname !== "" && !NICKNAME_PATTERN.test(nickname)) {
      const message = t("nameInvalid");
      setError(message);
      return;
    }
    setIsSaving(true);
    setError(null);
    try {
      const saved = await refreshApi.setNickname(nickname || null);
      patchMe({ nickname: saved.nickname, name: saved.name });
      onDone();
    } catch (err) {
      const key = nameErrorKey(err),
        message = t(key);
      setError(message);
      setIsSaving(false);
    }
  }

  return (
    <form
      className="flex max-w-[420px] flex-col gap-[12px]"
      onKeyDown={(e) => {
        if (e.key === "Escape" && !isSaving) onDone();
      }}
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <InputField
        label={t("nameLabel")}
        value={value}
        maxLength={10}
        autoFocus
        autoComplete="off"
        hint={t("nameHint")}
        error={error}
        onChange={(e) => setValue(e.target.value)}
      />
      <div className="flex gap-[8px]">
        <button type="submit" data-size="sm" className="play-btn" disabled={isSaving}>
          {t("save")}
        </button>
        <button
          type="button"
          data-size="sm"
          data-tone="white"
          className="play-btn"
          disabled={isSaving}
          onClick={onDone}
        >
          {t("cancel")}
        </button>
      </div>
    </form>
  );
}

/* ─── 내부 ─────────────────────────── */

/** 숫자가 오르는 데 걸리는 시간 */
const COUNT_MS = 900;

// 숫자가 지금 보이는 값에서 새 값까지 또르르 오른다(처음에는 0 에서). 움직임을 줄인 기기와 움직임을 물을 수 없는 곳에서는 바로 그 값이다
function useCountUp(value: number): number {
  // null = 움직이지 않는다(받은 값을 그대로 보인다)
  const [moving, setMoving] = useState<number | null>(startCount);
  const shownRef = useRef(0);
  useEffect(() => {
    const from = shownRef.current;
    if (from === value || !canAnimate()) return;
    let frame = 0;
    const startedAt = performance.now();
    const span = value - from;
    const tick = (now: number) => {
      const elapsed = now - startedAt;
      const ratio = elapsed / COUNT_MS;
      // 첫 프레임의 시각이 시작보다 이를 수 있다 — 0 아래로 내려가지 않게
      const capped = Math.min(ratio, 1);
      const progress = Math.max(capped, 0);
      // 끝으로 갈수록 느려진다
      const eased = 1 - (1 - progress) ** 4;
      const exact = from + span * eased;
      const next = Math.round(exact);
      shownRef.current = next;
      setMoving(next);
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return moving ?? value;
}

function startCount(): number | null {
  return canAnimate() ? 0 : null;
}

function canAnimate(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

// 서버가 이름을 받지 않은 까닭 → 문구 키
function nameErrorKey(err: unknown): "nameInvalid" | "nameNotAllowed" | "nameFailed" {
  const code = err instanceof ApiClientError ? err.code : "";
  if (code === "NICKNAME_INVALID") return "nameInvalid";
  if (code === "NICKNAME_NOT_ALLOWED") return "nameNotAllowed";
  return "nameFailed";
}
