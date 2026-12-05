"use client";

import { useEffect, useState } from "react";

import { api } from "@/lib/api";
import type { ReturnAddress } from "@/types";

/**
 * 반품·교환 상품을 보낼 곳 — 상품을 기다리는 반품·교환이 있을 때만 받는다.
 * 못 받으면 null: 그 줄의 '보내는 방법은 메일로' 안내는 그대로 남고, 접수 메일에도 같은 주소가 있다
 */
export function useReturnAddress(isNeeded: boolean): ReturnAddress | null {
  const [address, setAddress] = useState<ReturnAddress | null>(null);

  useEffect(() => {
    if (!isNeeded) return;
    let isLive = true;
    api
      .getReturnAddress()
      .then((found) => {
        if (isLive) setAddress(found);
      })
      .catch(() => {});
    return () => {
      isLive = false;
    };
  }, [isNeeded]);

  return address;
}
