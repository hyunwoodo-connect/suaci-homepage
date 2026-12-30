import type { Rng } from "@/lib/game-kit/random";

/** 목록에서 하나 */
export function pick<T>(list: readonly T[], rng: Rng): T {
  const scaled = rng() * list.length,
    index = Math.floor(scaled);
  return list[index];
}
