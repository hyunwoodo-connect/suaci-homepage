"use client";

import { useTranslations } from "next-intl";

import StoreView from "@/components/store/StoreView";

/**
 * refresh 로 넘어가는 동안 — 내 섬이 설 자리만큼 하늘을 비워 둔다(아래 링크가 위로 올라왔다 밀려나지 않게).
 * [locale] 전체가 아니라 여기에만 둔다: 전체에 두면 없는 주소(404)까지 이 Suspense 안에서 그려져 응답 코드가 200 이 된다.
 */
export default function RefreshLoading() {
  const t = useTranslations("common");
  return (
    <StoreView mid={null}>
      <div
        role="status"
        aria-label={t("loading")}
        aria-busy="true"
        className="min-h-[200vh] bg-[var(--sky-low)]"
      />
    </StoreView>
  );
}
