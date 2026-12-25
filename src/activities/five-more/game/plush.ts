import * as THREE from "three";

// 천의 폭신함: 가장자리로 갈수록 보송한 빛이 돈다. 빛의 색은 때(daylight)마다 바뀌어 값 하나를 모든 천이 같이 읽는다

/** 천이 같이 읽는 값 */
export interface PlushUniforms {
  uRim: { value: THREE.Color };
  /** 창에서 드는 빛이 천을 비쳐 나오는 정도(커튼) */
  uThrough: { value: number };
}

/** 빈 값 */
export function blankPlush(): PlushUniforms {
  return { uRim: { value: new THREE.Color() }, uThrough: { value: 0 } };
}

/** 천 재질을 만든다. isSheer 면 뒤의 햇빛이 비친다(커튼) */
export function plushMaterial(
  uniforms: PlushUniforms,
  options: THREE.MeshStandardMaterialParameters,
  isSheer = false,
): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0, ...options });
  if (isSheer) material.defines = { ...material.defines, IS_SHEER: "" };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    const head = "uniform vec3 uRim; uniform float uThrough;\n";
    const body = `
    { float edge = 1.0 - saturate(dot(normal, normalize(vViewPosition)));
      outgoingLight += diffuseColor.rgb * uRim * (0.05 + 0.5 * edge * edge * edge);
      #ifdef IS_SHEER
        outgoingLight += diffuseColor.rgb * uRim * uThrough;
      #endif
    }
    #include <opaque_fragment>`;
    const painted = shader.fragmentShader.replace("#include <opaque_fragment>", body);
    shader.fragmentShader = head + painted;
  };
  material.customProgramCacheKey = () => (isSheer ? "plush-sheer" : "plush");
  return material;
}
