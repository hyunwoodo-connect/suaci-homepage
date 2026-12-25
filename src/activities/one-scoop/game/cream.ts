import * as THREE from "three";

import { tileNoise } from "./noise";

// 아이스크림의 재질: 스쿠퍼로 긁힌 결(법선 그림), 살짝 비치는 빛, 촉촉한 하이라이트.
// 점마다 칠한 색(color)과 촉촉함(aGloss)을 읽어서 맛·토핑·시럽을 재질 하나로 그린다

/** 결 그림의 크기(px) */
const GRAIN = 256;

/** 아이스크림 재질 */
export function creamMaterial(): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.46,
    normalMap: grainTexture(),
  });
  material.normalScale.set(0.75, 0.75);
  material.envMapIntensity = 0.5;
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nattribute float aGloss; varying float vGloss;",
      )
      .replace("#include <begin_vertex>", "#include <begin_vertex>\n  vGloss = aGloss;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vGloss;")
      .replace(
        "#include <roughnessmap_fragment>",
        "#include <roughnessmap_fragment>\n  roughnessFactor = mix(roughnessFactor, 0.13, vGloss);",
      )
      // 시럽과 체리는 결이 없다
      .replace(
        "#include <normal_fragment_maps>",
        "#include <normal_fragment_maps>\n  normal = normalize(mix(normal, nonPerturbedNormal, vGloss));",
      )
      .replace("#include <opaque_fragment>", GLOW);
  };
  return material;
}

/* ─── 내부 ─────────────────────────── */

// 크림은 빛을 머금는다: 그늘이 잿빛으로 죽지 않고 제 색으로 물들고, 가장자리는 빛이 비쳐 환하다
const GLOW = `{
    vec3 own = diffuseColor.rgb;
    float lit = dot(outgoingLight, vec3(0.3, 0.59, 0.11)) / max(0.06, dot(own, vec3(0.3, 0.59, 0.11)));
    float shade = 1.0 - smoothstep(0.25, 0.95, lit);
    vec3 rich = own * own * 1.15;
    outgoingLight += rich * shade * 0.34 * (1.0 - vGloss * 0.6);
    float rim = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 2.6);
    outgoingLight += mix(own, vec3(1.0), 0.35) * rim * 0.2;
  }
  #include <opaque_fragment>`;

// 긁힌 결: 옆으로 길게 찢긴 골 + 자잘한 얼음 알갱이
function grainTexture(): THREE.DataTexture {
  const dots = GRAIN * GRAIN;
  const height = new Float32Array(dots);
  for (let y = 0; y < GRAIN; y += 1)
    for (let x = 0; x < GRAIN; x += 1) {
      const u = x / GRAIN,
        v = y / GRAIN;
      const tear = tileNoise(u, v, 7, 26, 3),
        strand = tileNoise(u, v, 16, 64, 5),
        ice = tileNoise(u, v, 90, 90, 9);
      const deep = tear - 0.62;
      const groove = Math.max(0, deep) * 2.2;
      height[y * GRAIN + x] = strand * 0.5 + ice * 0.28 - groove;
    }
  const room = dots * 4;
  const data = new Uint8Array(room);
  const at = (x: number, y: number) =>
    height[((y + GRAIN) % GRAIN) * GRAIN + ((x + GRAIN) % GRAIN)];
  for (let y = 0; y < GRAIN; y += 1)
    for (let x = 0; x < GRAIN; x += 1) {
      const left = x - 1,
        right = x + 1,
        below = y - 1,
        above = y + 1;
      const dx = (at(left, y) - at(right, y)) * 2.2,
        dy = (at(x, below) - at(x, above)) * 2.2,
        long = Math.hypot(dx, dy, 1);
      const i = (y * GRAIN + x) * 4;
      data[i] = (dx / long / 2 + 0.5) * 255;
      data[i + 1] = (dy / long / 2 + 0.5) * 255;
      data[i + 2] = (1 / long / 2 + 0.5) * 255;
      data[i + 3] = 255;
    }
  const texture = new THREE.DataTexture(data, GRAIN, GRAIN);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}
