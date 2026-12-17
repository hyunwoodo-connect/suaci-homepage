import type { ReactNode } from "react";

import { useTranslations } from "next-intl";

/** 결제 직후 띠 — 뒤집은 조합(글씨색 바탕 + 바탕색 글씨)은 이 화면에서 이 띠 하나 */
export default function WelcomeBand({ orderNo }: { orderNo: ReactNode }) {
  const tp = useTranslations("pay.result");
  return (
    <div className="mb-[24px] flex flex-wrap items-baseline justify-between gap-[8px_16px] bg-ink px-[16px] py-[14px] text-paper">
      <b className="block text-[17px] font-medium">{tp("done")}</b>
      <span className="num text-[13px]">{orderNo}</span>
    </div>
  );
}
