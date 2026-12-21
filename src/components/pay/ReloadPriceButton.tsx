"use client";

import { useTranslations } from "next-intl";

import Button from "@/components/ui/Button";

/** 가격이 바뀌어 주문이 막혔을 때의 새로고침 — 열어 둔 화면은 옛 가격을 들고 있어 다시 눌러도 또 막힌다 */
export default function ReloadPriceButton() {
  const t = useTranslations("checkout");
  return (
    <Button
      type="button"
      variant="secondary"
      size="sm"
      onClick={() => {
        window.location.reload();
      }}
      className="w-full"
    >
      {t("reloadPrice")}
    </Button>
  );
}
