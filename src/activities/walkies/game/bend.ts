import * as THREE from "three";

// 휘어지는 지평선: 멀리 있는 점을 화면에서 아래로(그리고 옆으로) 끌어내려 작은 별 위를 달리는 것처럼 보이게 한다.
// 판정과 자리는 곧은 길 그대로이고, 그리는 순간에만 휜다. 가까운 곳(사람·강아지)은 휘지 않는다

/** 이 거리부터 휜다(m)·아래로 휘는 정도 */
const BEND_FROM = 9,
  DROP = 0.0034;

/** 모든 재질이 같이 읽는 값: 옆으로 휘는 정도와 시각(초) */
export interface WorldUniforms {
  uSide: { value: number };
  uTime: { value: number };
}

/** 휘지 않은 처음 값 */
export function createWorldUniforms(): WorldUniforms {
  return { uSide: { value: 0 }, uTime: { value: 0 } };
}

/** 셰이더에 더 넣을 것: 점을 옮기는 줄(begin)과 색을 고치는 줄(color) */
export interface BendOptions {
  /** 셰이더를 나누는 이름 */
  key: string;
  vertexHead?: string;
  begin?: string;
  fragmentHead?: string;
  color?: string;
  uniforms?: Record<string, THREE.IUniform>;
}

const HEAD = `uniform float uSide; uniform float uTime;
`;
const PROJECT = `#include <project_vertex>
  { float far = max(0.0, -mvPosition.z - ${BEND_FROM.toFixed(1)});
    mvPosition.y -= far * far * ${DROP.toFixed(5)};
    mvPosition.x += far * far * uSide;
    gl_Position = projectionMatrix * mvPosition; }`;

/** 재질이 세계와 같이 휘게 한다(제자리에서 고친다) */
export function bend<M extends THREE.Material>(
  material: M,
  world: WorldUniforms,
  options: BendOptions,
): M {
  const { key, vertexHead = "", begin = "", fragmentHead = "", color = "", uniforms } = options;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, world, uniforms);
    shader.vertexShader =
      HEAD +
      vertexHead +
      shader.vertexShader
        .replace("#include <begin_vertex>", `#include <begin_vertex>\n${begin}`)
        .replace("#include <project_vertex>", PROJECT);
    shader.fragmentShader =
      HEAD +
      fragmentHead +
      shader.fragmentShader.replace(
        "#include <color_fragment>",
        `#include <color_fragment>\n${color}`,
      );
  };
  material.customProgramCacheKey = () => `walkies-${key}`;
  return material;
}
