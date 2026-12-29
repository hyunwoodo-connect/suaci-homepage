import type { BundleAddress, Manifest } from "@/lib/asset-kit/manifest";

/** 이 게임의 파일이 놓인 곳 */
export const BUNDLE: BundleAddress = { base: "/events", version: "stay-in" };

/** 받을 소품 모델은 없다(내 아바타만 받는다) */
export const MODELS: Manifest = { version: BUNDLE.version, assets: {} };
