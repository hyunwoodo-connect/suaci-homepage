import { useEffect, useState } from "react";

import { togetherApi } from "@/lib/api/together";
import type { Challenge } from "@/types";

/** 링크에 실려 온 도전장. 코드가 없거나, 다른 게임의 것이거나, 받지 못하면 null — 게임은 보통처럼 간다 */
export function useChallenge(code: string | undefined, slug: string): Challenge | null {
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  useEffect(() => {
    if (!code) return;
    let cancelled = false;
    togetherApi
      .challenge(code)
      .then((got) => {
        if (!cancelled && got.slug === slug) setChallenge(got);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [code, slug]);
  return challenge;
}
