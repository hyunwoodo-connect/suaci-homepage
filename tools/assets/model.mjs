// 모델 하나를 배포본으로: 안 쓰는 그림 빼기 → 폴리곤 줄이기 → 그림 크기·webp → meshopt 압축
import { Logger, NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS, EXTMeshoptCompression, EXTTextureWebP } from "@gltf-transform/extensions";
import {
  compressTexture,
  meshopt,
  prune,
  quantize,
  reorder,
  simplify,
  weld,
} from "@gltf-transform/functions";
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";
import sharp from "sharp";

/** 목표보다 이만큼 넘게 많을 때만 줄인다 */
const SLACK = 1.15;
/** 줄이면서 어긋나도 되는 크기(모델 크기에 대한 몫) */
const SIMPLIFY_ERROR = 0.01;
const WEBP_QUALITY = 82;

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO()
  .setLogger(new Logger(Logger.Verbosity.WARN))
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ "meshopt.decoder": MeshoptDecoder, "meshopt.encoder": MeshoptEncoder });

/** 원본 .glb 의 바이트 → { bytes, tris, skinned } */
export async function buildModel(source, { tris, tex, maps }) {
  const doc = await io.readBinary(source);
  const root = doc.getRoot();
  const skinned = root.listSkins().length > 0;
  if (!maps) dropUnusedMaps(root);
  const before = trianglesOf(root);
  if (!skinned && tris && before > tris * SLACK) {
    const ratio = Math.max(0.002, tris / before);
    await doc.transform(
      weld(),
      simplify({ simplifier: MeshoptSimplifier, ratio, error: SIMPLIFY_ERROR }),
    );
  }
  for (const clip of root.listAnimations()) clip.dispose();
  // 쓰이지 않게 된 그림과 접선이 여기서 빠진다. 뼈는 끝 마디까지 그대로 둔다(옷이 몸의 뼈 차례와 맞춰 본다)
  await doc.transform(prune({ keepLeaves: true, keepSolidTextures: true }));
  await shrinkTextures(doc, tex);
  await doc.transform(
    skinned ? packSkinned : meshopt({ encoder: MeshoptEncoder, level: "medium" }),
  );
  const bytes = Buffer.from(await io.writeBinary(doc));
  return { bytes, tris: Math.round(trianglesOf(root)), skinned };
}

/* ─── 내부 ─────────────────────────── */

// 금속·거칠기·요철 그림을 뺀다(어느 모델에서 왜 빼는지는 recipe.mjs)
function dropUnusedMaps(root) {
  for (const material of root.listMaterials()) {
    material.setMetallicRoughnessTexture(null);
    material.setNormalTexture(null);
  }
}

function trianglesOf(root) {
  let count = 0;
  for (const mesh of root.listMeshes())
    for (const prim of mesh.listPrimitives())
      count += (prim.getIndices() ?? prim.getAttribute("POSITION")).getCount() / 3;
  return count;
}

// 이미 알맞은 webp 는 다시 누르지 않는다(누를 때마다 그림이 상한다)
async function shrinkTextures(doc, size) {
  for (const texture of doc.getRoot().listTextures()) {
    const isSmall = Math.max(...texture.getSize()) <= size;
    if (isSmall && texture.getMimeType() === "image/webp") continue;
    await compressTexture(texture, {
      encoder: sharp,
      targetFormat: "webp",
      resize: [size, size],
      quality: WEBP_QUALITY,
    });
  }
  doc.createExtension(EXTTextureWebP).setRequired(true);
}

// 뼈대가 있는 것: 옷의 살을 몸의 뼈대에 그대로 묶고(rig-suit) 손·소매의 점 자리를 읽어 주먹을 만든다(rig-grip).
// 위치를 정수로 줄이면 되푸는 값이 뼈대 쪽에 들어가 그 셈이 모두 어긋난다 — 위치와 뼈 무게는 값 그대로 두고 법선과 그림 자리만 줄인다
async function packSkinned(doc) {
  await doc.transform(
    reorder({ encoder: MeshoptEncoder, target: "size" }),
    quantize({ pattern: /^(NORMAL|TEXCOORD_\d+)$/ }),
  );
  doc
    .createExtension(EXTMeshoptCompression)
    .setRequired(true)
    .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
}
