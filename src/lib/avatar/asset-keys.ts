import { ITEMS } from "./items";
import type { BodyId } from "./parts";

// 아이템에서 에셋 키를 만드는 곳. 키는 저장되지 않는다 — 에셋 목록(manifest)의 이름이 바뀌면 여기를 고친다

/**
 * 그 아이템의 에셋 키. picture 는 옷장 칸에 보이는 그림(무늬는 몸에 칠하는 그림이 곧 칸 그림이다), model 은 뼈에 끼우는 모델.
 * 모델의 키는 id 그대로여야 한다 — 받은 모델의 키를 칠과 뼈대가 다시 id 로 읽는다(parts 의 isAvatarModel·isSkin·isPearl)
 */
export function assetKeyOf(id: string, use: "picture" | "model"): string {
  if (use === "model") return id;
  return ITEMS[id]?.kind === "print" ? `print_${id}` : `thumb_${id}`;
}

/** 그 몸의 얼굴 그림의 에셋 키 */
export function dollKey(body: BodyId): string {
  return `thumb_doll_${body}`;
}
