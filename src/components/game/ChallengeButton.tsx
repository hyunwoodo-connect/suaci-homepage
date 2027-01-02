"use client";

import { useEffect, useRef, useState } from "react";

import { togetherApi } from "@/lib/api/together";
import { LocalAvatarStore } from "@/lib/avatar/record";
import { challengeUrl } from "@/lib/challenge";
import { gameLabel } from "@/lib/game-labels";

/** 알림이 떠 있는 시간(ms) */
const NOTE_MS = 2600;

interface ChallengeButtonProps {
  slug: string;
  /** 서버에 남은 판 — 이 기록으로 겨루자고 한다 */
  playId: string;
  isMember: boolean;
  /** 링크와 함께 보내는 글("월급 사수 43.2초, 이겨 봐!") */
  text: string;
}

/** 방금 깬 기록을 친구에게 보낸다: 폰은 공유 창, 없으면 글과 링크를 복사. 손님도 된다 */
export default function ChallengeButton({ slug, playId, isMember, text }: ChallengeButtonProps) {
  const [note, setNote] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const codeRef = useRef<Promise<string> | null>(null);

  // 코드는 미리 받아 둔다 — 누른 뒤에 기다리면 사파리가 공유 창과 복사를 막는다
  useEffect(() => {
    const job = makeCode(playId, isMember);
    job.catch(() => {});
    codeRef.current = job;
  }, [playId, isMember]);

  useEffect(() => () => clearTimeout(timer.current), []);

  function tell(said: string, isKept = false) {
    clearTimeout(timer.current);
    setNote(said);
    if (!isKept) timer.current = setTimeout(() => setNote(null), NOTE_MS);
  }

  async function send() {
    const early = await codeRef.current?.catch(() => null);
    const code = early ?? (await makeCode(playId, isMember).catch(() => null));
    if (!code) {
      const failed = gameLabel("sendFailed");
      tell(failed);
      return;
    }
    const url = challengeUrl(location.origin, slug, code);
    try {
      const isPhone = matchMedia("(pointer: coarse)").matches;
      if (isPhone && "share" in navigator) {
        await navigator.share({ text, url });
        return;
      }
      await navigator.clipboard.writeText(`${text} ${url}`);
      const copied = gameLabel("copied");
      tell(copied);
    } catch (err) {
      // 공유 창을 그냥 닫은 것은 실패가 아니다
      if (err instanceof DOMException && err.name === "AbortError") return;
      // 브라우저가 공유와 복사를 막았다 — 손으로 복사할 수 있게 주소를 남겨 둔다
      tell(url, true);
    }
  }

  return (
    <span className="relative mx-auto flex w-full max-w-[420px] pc:min-w-0 pc:max-w-none pc:flex-1 [@media(max-height:480px)]:min-w-0 [@media(max-height:480px)]:flex-1">
      <button
        type="button"
        data-tone="sun"
        className="play-btn w-full pc:px-[12px]! pc:text-[min(20px,1.7vw)]! [@media(max-height:480px)]:px-[10px] [@media(max-height:480px)]:text-[15px]"
        onClick={() => void send()}
      >
        {gameLabel("challenge")}
      </button>
      <span role="status">
        {note ? (
          <span className="play-tag absolute bottom-[calc(100%+6px)] left-1/2 z-10 w-max max-w-[86vw] -translate-x-1/2 text-center leading-[1.3] break-all select-all">
            {note}
          </span>
        ) : null}
      </span>
    </span>
  );
}

/* ─── 내부 ─────────────────────────── */

// 손님의 차림은 이 기기에만 있어 같이 보낸다(회원의 것은 서버가 안다)
async function makeCode(playId: string, isMember: boolean): Promise<string> {
  if (isMember) return togetherApi.send(playId, true);
  const store = new LocalAvatarStore();
  const { look } = await store.load();
  return togetherApi.send(playId, false, look ?? undefined);
}
