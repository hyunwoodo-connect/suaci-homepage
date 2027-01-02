import type { BundleAddress, Manifest } from "@/lib/asset-kit/manifest";
import { assetUrl, fetchManifest } from "@/lib/asset-kit/manifest";
// 목록 파일의 이름. 에셋을 바꾸면 tools/assets 의 build 가 고쳐 쓴다
import NAMES from "@/lib/asset-kit/live/names.json";

/**
 * 아바타와 세상(틈·내 섬) 에셋이 있는 CDN 주소. 파일 이름에 내용 해시가 붙어 있어 판 번호가 없다 — 무엇을 받을지는 목록이 안다.
 * 목록은 둘이다: avatar(몸·부품·무늬·칸 그림 — 모든 화면이 쓴다), world(세상의 모델·하늘·소리 — 틈과 내 섬).
 * 로컬 미리보기는 `NEXT_PUBLIC_TEUM_ASSET_BASE`(예: `tools/assets/serve.mjs` 주소)로 바꾼다 — 빈 값으로 둔 env 가 상대 주소를 만들지 않게 `||` 로 고른다
 */
export const REFRESH_BUNDLE: BundleAddress = {
  root:
    process.env.NEXT_PUBLIC_TEUM_ASSET_BASE ||
    "https://d1s7tfjxu4yefe.cloudfront.net/events/refresh",
};

/**
 * 아바타의 목록. 한 번만 받아 같이 쓴다(이벤트 페이지의 아바타 칸과 카드의 옷 그림이 같은 목록을 본다).
 * 받지 못했으면 다음에 부를 때 다시 받는다
 */
export const loadAvatarManifest = once(NAMES.avatar);

/** 세상의 목록(틈과 내 섬의 둘레). 아바타의 목록과 같은 식으로 한 번만 받는다 */
export const loadWorldManifest = once(NAMES.world);

/** 아바타의 목록에서 그 키(부품·무늬·옷장 칸 그림)를 받을 주소. 목록에 없는 키면 null */
export function avatarAssetUrl(manifest: Manifest, key: string): string | null {
  const entry = manifest.assets[key];
  return entry ? assetUrl(REFRESH_BUNDLE, entry.file) : null;
}

/* ─── 내부 ─────────────────────────── */

// 그 목록을 한 번만 받는 함수. 실패한 것은 기억하지 않는다
function once(file: string): () => Promise<Manifest> {
  let kept: Promise<Manifest> | null = null;
  return () => {
    if (kept) return kept;
    const job = fetchManifest(REFRESH_BUNDLE, file);
    kept = job;
    job.catch(() => {
      if (kept === job) kept = null;
    });
    return job;
  };
}
