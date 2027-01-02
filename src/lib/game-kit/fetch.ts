import type * as THREE from "three";

import { createAssetLoader } from "@/lib/asset-kit/load";
import type { LoadedAsset } from "@/lib/asset-kit/load";
import type { BundleAddress, Manifest } from "@/lib/asset-kit/manifest";
import { REFRESH_BUNDLE, loadAvatarManifest } from "@/lib/avatar/bundle";
import type { Locks } from "@/lib/avatar/outfit";

import { Actor } from "./actor";

/** 게임이 받을 것 */
export interface CastRequest {
  /** 게임의 소품이 있는 곳과 그 목록(없으면 빈 목록) */
  bundle: BundleAddress;
  models: Manifest;
  locks: () => Locks;
  /** 소품 하나를 받을 때마다 */
  onProp(key: string, scene: THREE.Group): void;
  /** 받은 만큼(0..0.98) — 1 은 첫 프레임을 그릴 준비가 됐을 때 게임이 알린다 */
  onProgress(ratio: number): void;
  isStopped(): boolean;
}

/** 내 아바타와 게임의 소품을 같이 받는다. 받는 사이에 게임이 멈췄으면 null, 하나라도 못 받으면 던진다 */
export async function fetchCast(request: CastRequest): Promise<Actor | null> {
  const { bundle, models, isStopped } = request;
  const manifest = await loadAvatarManifest();
  if (isStopped()) return null;
  const avatarLoader = createAssetLoader(REFRESH_BUNDLE, manifest);
  const actor = new Actor(manifest, avatarLoader, request.locks);
  await actor.ready;
  const actorKeys = actor.assetKeys(),
    propKeys = Object.keys(models.assets);
  const total = sumBytes(manifest, actorKeys) + sumBytes(models, propKeys);
  const share = { props: 0, actor: 0 };
  const report = () => {
    const ratio = (share.props + share.actor) / total,
      shown = Math.min(0.98, ratio);
    if (!isStopped()) request.onProgress(shown);
  };
  let propsLeft = propKeys.length;
  const onProp = (key: string, asset: LoadedAsset) => {
    if (asset.kind !== "model") return;
    propsLeft -= 1;
    if (!isStopped()) request.onProp(key, asset.scene);
  };
  const onPart = (key: string, asset: LoadedAsset) => {
    if (asset.kind === "model") actor.deliver(key, asset.scene);
  };
  await Promise.all([
    createAssetLoader(bundle, models).loadMany(propKeys, onProp, (loaded) => {
      share.props = loaded;
      report();
    }),
    avatarLoader.loadMany(actorKeys, onPart, (loaded) => {
      share.actor = loaded;
      report();
    }),
  ]);
  if (isStopped() || !actor.rig || propsLeft > 0) {
    actor.dispose();
    if (isStopped()) return null;
    throw new Error("아바타나 소품을 받지 못했다");
  }
  return actor;
}

/* ─── 내부 ─────────────────────────── */

function sumBytes(manifest: Manifest, keys: readonly string[]): number {
  return keys.reduce((sum, key) => sum + (manifest.assets[key]?.bytes ?? 0), 0);
}
