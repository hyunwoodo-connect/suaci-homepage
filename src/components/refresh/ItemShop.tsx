"use client";

import { useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";

import BodyMark from "@/components/avatar/BodyMark";
import { usePrizePicture } from "@/components/game/usePrizePicture";
import { refreshApi } from "@/lib/api/refresh";
import { closetLabels } from "@/lib/avatar/closet-labels";
import { RARITY_BACKDROP, rarityOf, rarityRank } from "@/lib/avatar/rarity";
import { currentLocks, patchMe, reloadRefresh } from "@/lib/refresh-state";
import type { LockedItem, MeRefresh } from "@/types";

import { useRefresh } from "./useRefresh";

/** 이 안에 또 누른 것은 확인으로 치지 않는다(ms) */
const DOUBLE_TAP_MS = 400;

/**
 * 포인트로 받는 옷: 값이 붙은 옷을 모은 것과 못 모은 것 모두 한눈에(그림은 옷의 원래 색). 못 모은 옷은 포인트가 모자라면 얼마나 더 모아야 하는지를 적고, 손님에게는 값만 보인다(받기는 로그인한 뒤).
 * 받으면 그 자리에서 옷장이 풀린다 — 위의 '꾸미기'에서 바로 입는다. 값이 붙은 옷이 없으면 칸을 그리지 않는다
 */
export default function ItemShop() {
  const t = useTranslations("refresh.shop");
  const { locked, me } = useRefresh();
  const [bought, setBought] = useState<string | null>(null);
  const noticeRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (bought) noticeRef.current?.focus();
  }, [bought]);
  const locks = currentLocks();
  // 드문 옷이 먼저 보인다 — 갖고 싶은 것이 위에 있어야 포인트를 모은다
  const items = locked
    .filter((row) => row.price !== undefined)
    .sort((a, b) => rarityRank(b.item) - rarityRank(a.item));
  const ownedCount = items.filter((row) => !locks.has(row.item)).length;
  if (items.length === 0) return null;
  return (
    <section className="play-panel flex flex-col gap-[18px] px-[16px] py-[22px] md:px-[32px] md:py-[30px]">
      <div className="flex flex-wrap items-baseline justify-between gap-x-[16px] gap-y-[4px]">
        <h2 className="m-0 text-[26px] leading-[1.1] font-extrabold tracking-[-0.03em]">
          {t("title")}
        </h2>
        <p className="num m-0 text-[13px] text-grey">
          {t("count", { total: items.length, owned: ownedCount })}
        </p>
      </div>
      {/* 늘 서 있는 칸에 글만 바뀌어야 읽어 준다. 받기 단추가 사라지면 초점도 여기로 온다 */}
      <p
        ref={noticeRef}
        role="status"
        tabIndex={-1}
        className="m-0 text-[15px] leading-[1.4] outline-none empty:hidden"
      >
        {bought ? t("bought", { item: bought }) : null}
      </p>
      <ul className="m-0 grid list-none grid-cols-3 gap-x-[10px] gap-y-[20px] p-0 sm:grid-cols-4 md:grid-cols-5 md:gap-x-[16px]">
        {items.map((row) => (
          <li key={row.item}>
            <ShopItem row={row} me={me} isOwned={!locks.has(row.item)} onBought={setBought} />
          </li>
        ))}
      </ul>
    </section>
  );
}

/* ─── 하위 컴포넌트 ─────────────────────────── */

interface ShopItemProps {
  row: LockedItem;
  me: MeRefresh | null;
  /** 이미 가진 옷인가(계정의 것이거나, 손님이 이 기기에 받아 둔 것) */
  isOwned: boolean;
  /** 받았다(그 옷의 이름) */
  onBought(name: string): void;
}

/** 옷 한 벌: 옷장에 보이는 그 그림(원래 색), 이름, 값, 받기. 가진 옷에는 값 대신 도장이 찍힌다 */
function ShopItem({ row, me, isOwned, onBought }: ShopItemProps) {
  const t = useTranslations("refresh.shop");
  const locale = useLocale();
  const picture = usePrizePicture({ kind: "item", item: row.item });
  const [isBuying, setIsBuying] = useState(false);
  const [hasFailed, setHasFailed] = useState(false);
  /** 받기를 한 번 누른 때와 그때의 값 — 포인트는 되돌릴 수 없어 한 번 더 눌러야 나간다 */
  const [asked, setAsked] = useState<{ at: number; price: number } | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const labels = closetLabels(locale);
  const name = labels.options[row.item] ?? row.item;
  const rarity = rarityOf(row.item);
  const price = row.price ?? 0;
  const priceText = price.toLocaleString("en-US");
  const short = me ? price - me.points.balance : 0;
  const shortText = short.toLocaleString("en-US");
  const ratio = me && price > 0 ? me.points.balance / price : 0;
  const saved = Math.min(1, ratio) * 100;

  const isAsking = asked !== null;
  // 묻는 동안 값이 바뀌었거나 모자라졌으면 처음부터 다시 묻는다
  if (asked && (asked.price !== price || short > 0)) setAsked(null);

  function press(now: number) {
    if (!asked) setAsked({ at: now, price });
    // 두 번 톡 친 손이 묻는 것을 못 보고 지나가지 않게
    else if (now - asked.at > DOUBLE_TAP_MS) void buy();
  }

  async function buy() {
    setIsBuying(true);
    setHasFailed(false);
    try {
      const result = await refreshApi.buy(row.item);
      if (me) patchMe({ owned: result.owned, points: { ...me.points, balance: result.balance } });
      onBought(name);
    } catch {
      setHasFailed(true);
      setIsBuying(false);
      setAsked(null);
      // 포인트가 모자라거나 이미 가진 옷일 수 있다 — 지금 값을 다시 받아 화면을 맞춘다
      void reloadRefresh();
    }
  }

  return (
    <figure className="m-0 flex flex-col gap-[10px]">
      <span
        className="relative flex aspect-square w-full items-center justify-center overflow-hidden rounded-[18px] border-[3px] border-ink"
        style={{ background: RARITY_BACKDROP[rarity] }}
      >
        <BodyMark item={row.item} className="absolute right-[4px] bottom-[4px] z-[1] size-[30px]" />
        {rarity === "basic" ? null : (
          <span
            className={`absolute bottom-[5px] left-[5px] z-[1] rounded-full px-[7px] py-[3px] text-[11px] leading-none font-extrabold ${rarity === "legend" ? "bg-ink text-paper" : "bg-white"}`}
          >
            {labels.rarity[rarity]}
          </span>
        )}
        {picture ? (
          // eslint-disable-next-line @next/next/no-img-element -- 옷장 칸 그림은 아바타 에셋 CDN(버전마다 주소가 바뀐다)이라 next/image 최적화를 못 탄다
          <img
            src={picture}
            alt=""
            className="size-[84%] rounded-[8px] object-contain mix-blend-multiply"
          />
        ) : null}
        {isOwned ? (
          <span className="absolute top-[6px] right-[6px] -rotate-[8deg] rounded-full border-[1.5px] border-ink bg-paper px-[8px] py-[4px] text-[11px] leading-none font-medium">
            {t("owned")}
          </span>
        ) : null}
      </span>
      <figcaption className="flex flex-col gap-[2px]">
        <span className="text-[15px] leading-[1.3] font-bold">{name}</span>
        {isOwned ? null : (
          <span className="num flex items-center gap-[5px] text-[14px] font-bold">
            <span aria-hidden="true" className="play-coin" />
            {t("price", { price: priceText })}
          </span>
        )}
      </figcaption>
      {me && !isOwned && short <= 0 ? (
        <span className="flex gap-[6px]">
          <button
            ref={buttonRef}
            type="button"
            data-size="sm"
            data-tone={isAsking ? "sun" : undefined}
            className="play-btn min-w-0 flex-1 px-0!"
            aria-label={isAsking ? t("confirm", { item: name, price: priceText }) : undefined}
            disabled={isBuying}
            onKeyDown={(e) => {
              // 누르고 있는 Enter 가 묻는 것을 지나치지 않게
              if (e.repeat) e.preventDefault();
            }}
            onClick={(e) => press(e.timeStamp)}
          >
            {isAsking ? "OK" : t("buy")}
          </button>
          {isAsking ? (
            <button
              type="button"
              data-size="sm"
              data-tone="white"
              className="play-btn w-[34px] shrink-0 px-0!"
              aria-label={t("cancel")}
              disabled={isBuying}
              onClick={() => {
                setAsked(null);
                buttonRef.current?.focus();
              }}
            >
              ✕
            </button>
          ) : null}
        </span>
      ) : null}
      {me && !isOwned && short > 0 ? (
        <span className="num flex flex-col gap-[4px] text-[12px] leading-[1.2] font-semibold text-grey">
          {t("short", { more: shortText })}
          <span
            aria-hidden="true"
            className="block h-[12px] overflow-hidden rounded-full border-2 border-ink bg-white"
          >
            <span className="block h-full bg-paper" style={{ width: `${saved}%` }} />
          </span>
        </span>
      ) : null}
      {hasFailed && !isOwned && short <= 0 ? (
        <p role="alert" className="m-0 text-[13px] leading-[1.4] text-alert">
          {t("failed")}
        </p>
      ) : null}
    </figure>
  );
}
