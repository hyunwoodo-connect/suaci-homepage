"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";

import { Link } from "@/i18n/navigation";
import InputField from "@/components/ui/InputField";
import { ApiClientError } from "@/lib/api/errors";
import { refreshApi } from "@/lib/api/refresh";
import { useAuth } from "@/lib/auth/auth-context";
import { acceptKeptChallenge, claimHeldOnce } from "@/lib/refresh-claim";
import { patchMe, reloadRefresh } from "@/lib/refresh-state";
import type { ClaimedPlays, MeRefresh } from "@/types";

import PlayIcon from "./PlayIcon";
import { Ticket } from "./PrizeReveal";
import { loginHref } from "./tabs";
import { useHasCleared } from "./useHasCleared";
import { TICKETS_EVENT } from "./useLucky";
import { useRefresh } from "./useRefresh";

/** 서버의 이름 규칙(한글·일본어·영문·숫자 2~10자)과 같다 — 보내기 전에 같은 까닭을 먼저 알린다 */
const NICKNAME_PATTERN = /^[가-힣ㄱ-ㅎㅏ-ㅣぁ-ゖァ-ヺー一-鿿々a-zA-Z0-9]{2,10}$/;

/** 옮겨 온 것과 받은 선물을 알리는 시간(ms) */
const NOTE_MS = 8000;

const LOGIN_HREF = loginHref("play");

interface RefreshMineProps {
  /** 가진 뽑기권. 아직 모르면 없다 */
  tickets?: number;
}

/**
 * 내 섬의 위 모서리에 뜨는 내 것 한 줄: 포인트(또르르 오른다) · 뽑기권 · 랭킹에 보이는 이름(누르면 바꾼다). 손님이면 첫 판을 깬 뒤에 로그인 단추 하나.
 * 로그인한 직후에는 손님일 때 이 기기가 받아 둔 포인트와 옷을 계정으로 옮기고 한 줄로 알린다
 */
export default function RefreshMine({ tickets }: RefreshMineProps) {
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
      const gained = await acceptKeptChallenge(userId);
      if (gained === 0) return;
      const arrived = new Event(TICKETS_EVENT);
      window.dispatchEvent(arrived);
      if (!cancelled) setGift(gained);
    };
    void settle();
    return () => {
      cancelled = true;
    };
  }, [status, userId]);

  // 알림은 아바타 위에 뜬다 — 읽을 만큼만 있다가 비킨다
  useEffect(() => {
    if (!moved && gift === 0) return;
    const timer = setTimeout(() => {
      setMoved(null);
      setGift(0);
    }, NOTE_MS);
    return () => clearTimeout(timer);
  }, [moved, gift]);

  const isMember = status === "authenticated";
  return (
    <section
      aria-label={t("label")}
      aria-busy={status === "loading" || isMeLoading}
      className="pointer-events-none flex flex-col items-end gap-[8px]"
    >
      {isMember && me ? <Member me={me} tickets={tickets} /> : null}
      {isMember && !me && !isMeLoading ? <p className="play-tag m-0">{t("failed")}</p> : null}
      {/* 손님에게 로그인은 첫 판을 깬 뒤에 권한다 — 놀기도 전에 가입 얘기부터 꺼내지 않는다 */}
      {status === "anonymous" && hasCleared ? (
        <Link
          href={LOGIN_HREF}
          data-size="sm"
          data-tone="sun"
          aria-label={`${t("login")} — ${t("guest")}`}
          className="play-btn pointer-events-auto"
        >
          {t("login")}
        </Link>
      ) : null}
      {moved ? (
        <p role="status" className="play-tag num m-0">
          {t("moved", { points: moved.points, items: moved.items.length })}
        </p>
      ) : null}
      {gift > 0 ? (
        <p role="status" className="play-tag num m-0">
          {t("gift", { n: gift })}
        </p>
      ) : null}
    </section>
  );
}

/* ─── 하위 컴포넌트 ─────────────────────────── */

interface MemberProps {
  me: MeRefresh;
  tickets?: number;
}

/** 로그인한 사람의 칩 셋. 이름을 누르면 바로 아래에 바꾸는 판이 열린다 */
function Member({ me, tickets }: MemberProps) {
  const t = useTranslations("refresh.mine");
  const [isEditing, setIsEditing] = useState(false);
  const renameRef = useRef<HTMLButtonElement>(null);
  // 이름 칸을 닫으면 초점을 이름 칩으로 돌려 준다(키보드로 온 사람이 길을 잃지 않게)
  const closeForm = () => {
    setIsEditing(false);
    requestAnimationFrame(() => renameRef.current?.focus());
  };
  const balance = me.points.balance.toLocaleString("en-US");
  const counted = useCountUp(me.points.balance);
  const shown = counted.toLocaleString("en-US");
  return (
    <div className="pointer-events-auto relative flex w-full items-center justify-between gap-[6px] md:justify-end md:gap-[10px] split:flex-col split:items-end">
      {/* 폰에서는 양 끝으로 갈라 서고, 섬이 왼쪽 반에 서는 화면에서는 오른쪽에 두 줄로 쌓인다 — 가운데에 아바타의 얼굴이 있다 */}
      <div className="flex shrink-0 gap-[6px] md:gap-[10px]">
        <p className="play-chip num m-0">
          <span className="sr-only">{t("points")}</span>
          <span className="play-coin shrink-0" />
          {/* 오르는 동안의 숫자는 읽어 주지 않는다 — 읽어 주는 프로그램에는 다 오른 값만 */}
          <span aria-hidden="true">{shown}</span>
          <span className="sr-only">{balance}</span>
        </p>
        {tickets === undefined ? null : (
          <p className="play-chip num m-0">
            <Ticket size={22} />
            <span className="sr-only">{t("tickets")}</span>
            {tickets}
          </p>
        )}
      </div>
      <button
        ref={renameRef}
        type="button"
        aria-label={`${t("rename")} — ${me.name}`}
        aria-expanded={isEditing}
        className="play-chip min-w-0 cursor-pointer split:max-w-[36%]"
        onClick={() => setIsEditing((was) => !was)}
      >
        <span className="truncate">{me.name}</span>
        <PlayIcon name="edit" size={16} />
      </button>
      {isEditing ? (
        <div className="play-panel absolute top-[calc(100%+10px)] right-0 z-20 w-[min(340px,calc(100vw-32px))] px-[18px] py-[18px]">
          <NameForm me={me} onDone={closeForm} />
        </div>
      ) : null}
    </div>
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
      className="flex flex-col gap-[12px]"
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
