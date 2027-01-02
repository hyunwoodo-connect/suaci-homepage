import type { Manifest } from "@/lib/asset-kit/manifest";
import { loadAvatarManifest, loadWorldManifest } from "@/lib/avatar/bundle";

/** 틈이 받는 에셋의 목록: 세상의 것과 아바타의 것을 한 목록으로. 둘은 같은 주소(REFRESH_BUNDLE) 아래에 있다 */
export async function loadTeumManifest(): Promise<Manifest> {
  const worldJob = loadWorldManifest();
  const avatarJob = loadAvatarManifest();
  const [world, avatar] = await Promise.all([worldJob, avatarJob]);
  return { assets: { ...world.assets, ...avatar.assets } };
}
