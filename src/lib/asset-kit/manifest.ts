// 에셋 묶음: 모델·그림·소리가 놓인 한 주소와, 무엇이 어디 있는지 적은 목록(manifest).
// 아바타·세상 묶음은 CDN 에 있고 목록을 받아 온다(avatar/bundle). 다른 게임의 묶음은 사이트와 같이 실리고 목록을 코드에 적는다

/** 에셋 묶음 하나가 있는 곳 */
export interface BundleAddress {
  /** 파일들이 놓인 폴더의 주소(끝에 / 없이) */
  root: string;
}

/** 원본 모델의 크기 상자 [minX, minY, minZ, maxX, maxY, maxZ] — `tools/assets/bounds.mjs` 가 three Box3 와 같은 셈으로 만든다 */
type AssetBox = readonly [number, number, number, number, number, number];

/** 목록의 에셋 한 줄 */
interface AssetEntry {
  /** 묶음 안 경로 (`world/creatures/common/teapot.1a2b3c4d.glb`) */
  file: string;
  category: string;
  bytes: number;
  tris?: number;
  skinned?: boolean;
  /** 모델이면 있다(하늘 그림은 없음). 모델을 받기 전에 배치를 끝내는 데 쓴다 */
  box?: AssetBox;
}

/** 에셋 목록 — 키는 코드가 쓰는 이름 그대로 */
export interface Manifest {
  assets: Record<string, AssetEntry>;
}

/** 묶음 안 파일 → 받을 주소 */
export function assetUrl(bundle: BundleAddress, file: string): string {
  return `${bundle.root}/${file}`;
}

/** 그 묶음의 목록(file)을 받는다. 앱 데이터가 아니라 CDN 의 정적 파일이라 `@/lib/api` 를 거치지 않는다. 모양이 다르면 던진다 */
export async function fetchManifest(bundle: BundleAddress, file: string): Promise<Manifest> {
  const url = assetUrl(bundle, file);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`manifest ${res.status}`);
  const body: unknown = await res.json();
  return parseManifest(body);
}

/** 받은 JSON 이 목록의 모양인지 본다 */
export function parseManifest(body: unknown): Manifest {
  if (!isRecord(body) || !isRecord(body.assets)) {
    throw new Error("manifest 모양이 다르다");
  }
  const assets: Record<string, AssetEntry> = {};
  for (const [key, value] of Object.entries(body.assets)) {
    if (!isRecord(value) || typeof value.file !== "string" || typeof value.bytes !== "number") {
      throw new Error(`manifest 의 ${key} 모양이 다르다`);
    }
    assets[key] = value as unknown as AssetEntry;
  }
  return { assets };
}

/* ─── 내부 ─────────────────────────── */

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}
