"use client";

import { useTranslations } from "next-intl";

import PageShell from "@/components/shell/PageShell";
import Skeleton from "@/components/ui/Skeleton";

import { ORDER_BOX, ORDER_ITEM_ROW } from "./orderLayout";
import WelcomeBand from "./WelcomeBand";

interface OrderDetailLoadingProps {
  welcome?: boolean;
}

/** 주문 상세 뼈대 — 상태 뱃지 / 품목 한 줄 / 결제 정보·배송지 두 상자가 실제와 같은 자리·높이 */
export default function OrderDetailLoading({ welcome = false }: OrderDetailLoadingProps) {
  const t = useTranslations("orders");
  const tc = useTranslations("common");
  return (
    <PageShell title={t("detailTitle")} meta={<Skeleton inline className="h-[12px] w-[132px]" />}>
      <div role="status" aria-label={tc("loading")} aria-busy="true" className="max-w-[860px]">
        {welcome && (
          // 띠 글은 정해져 있어 그대로 그리고, 아직 모르는 주문번호만 같은 길이로 비워 둔다
          <WelcomeBand
            orderNo={
              <span aria-hidden="true" className="invisible">
                {t("welcomeOrderNo", { orderNo: "00000000-000000" })}
              </span>
            }
          />
        )}

        <div className="mb-[24px] flex">
          <Skeleton shape="badge" className="h-[22px] w-[64px]" />
        </div>

        <ul className="m-0 mb-[24px] list-none border-y border-line p-0">
          <li className={ORDER_ITEM_ROW}>
            <div className="min-w-0 flex-1">
              <span className="flex h-[24px] items-center">
                <Skeleton className="h-[14px] w-[180px] max-w-full" />
              </span>
              <span className="flex h-[20px] items-center">
                <Skeleton className="h-[12px] w-[88px]" />
              </span>
            </div>
            <Skeleton className="h-[14px] w-[64px]" />
          </li>
        </ul>

        <div className="mb-[28px] grid grid-cols-2 gap-[20px] max-sm:grid-cols-1">
          <div className={ORDER_BOX}>
            <SkeletonLine height="h-[24px]" width="w-[56px]" className="mb-[12px]" />
            {["w-[48px]", "w-[40px]", "w-[32px]"].map((w) => (
              <div key={w} className="flex h-[32px] items-center justify-between">
                <Skeleton className={`h-[12px] ${w}`} />
                <Skeleton className="h-[12px] w-[56px]" />
              </div>
            ))}
            <div className="mt-[10px] flex h-[43px] items-center justify-between border-t border-line pt-[10px]">
              <Skeleton className="h-[14px] w-[72px]" />
              <Skeleton className="h-[18px] w-[96px]" />
            </div>
          </div>
          <div className={ORDER_BOX}>
            <SkeletonLine height="h-[24px]" width="w-[40px]" className="mb-[12px]" />
            <SkeletonLine height="h-[24px]" width="w-[56px]" />
            <SkeletonLine height="h-[24px]" width="w-[220px]" />
            <SkeletonLine height="h-[24px]" width="w-[104px]" />
          </div>
        </div>
      </div>
    </PageShell>
  );
}

/* ─── 하위 컴포넌트 ─────────────────────────── */

/** 글 한 줄 자리 — 줄 높이(height) 안에 막대(width) 하나 */
function SkeletonLine({
  height,
  width,
  className = "",
}: {
  height: string;
  width: string;
  className?: string;
}) {
  return (
    <span className={`flex items-center ${height} ${className}`}>
      <Skeleton className={`h-[12px] max-w-full ${width}`} />
    </span>
  );
}
