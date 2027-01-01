"use client";

import { useState } from "react";

import { useTranslations } from "next-intl";

import type { BodyId } from "@/lib/avatar/outfit";

interface BodyPickProps {
  /** 지금 섬에 선 몸 */
  initial: BodyId;
  /** 두 몸의 그림 주소(못 받았으면 null) */
  pictures: Readonly<Record<BodyId, string | null>>;
  /** 누른 몸 — 섬의 아바타가 바로 바뀐다 */
  onChoose: (body: BodyId) => void;
  /** 정했다 */
  onDone: () => void;
}

/** 몸마다의 이름(messages) */
const NAMES = { a: "bodyA", b: "bodyB" } as const;
const BODIES: readonly BodyId[] = ["a", "b"];

/** 처음 온 사람이 아바타의 몸을 고른다. 고르는 대로 섬의 아바타가 바뀌고, 옷장에서 언제든 다시 바꿀 수 있다 */
export default function BodyPick({ initial, pictures, onChoose, onDone }: BodyPickProps) {
  const t = useTranslations("refresh.avatar");
  const [picked, setPicked] = useState<BodyId>(initial);

  function choose(body: BodyId) {
    setPicked(body);
    onChoose(body);
  }

  return (
    <div
      role="group"
      aria-label={t("pickBody")}
      className="pointer-events-auto flex w-full max-w-[400px] items-stretch gap-[10px]"
    >
      {BODIES.map((body) => (
        <button
          key={body}
          type="button"
          aria-pressed={picked === body}
          aria-label={t(NAMES[body])}
          onClick={() => choose(body)}
          className={`h-[72px] min-w-0 md:h-[92px] flex-1 rounded-[24px] border-[3px] border-ink bg-white bg-cover bg-center transition-transform active:translate-y-[3px] ${
            picked === body ? "shadow-[0_0_0_4px_var(--paper),0_0_0_7px_var(--ink)]" : "opacity-70"
          }`}
          style={pictures[body] ? { backgroundImage: `url("${pictures[body]}")` } : undefined}
        />
      ))}
      <button type="button" className="play-btn min-w-0 flex-1" onClick={onDone}>
        {t("start")}
      </button>
    </div>
  );
}
