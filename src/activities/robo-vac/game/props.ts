import * as THREE from "three";

// 받은 모델(힉스필드에서 만든 장난감들)을 무대에 놓기 좋게 다듬는다: 발이 바닥에, 가운데가 원점에, 크기는 칸에 맞게

/** 받은 모델들(이름 → 장면) */
export type Props = ReadonlyMap<string, THREE.Group>;

/** 모델을 맞출 크기: wide 는 가로·세로 중 긴 쪽, tall 은 키(둘 중 하나만) */
export interface Fit {
  wide?: number;
  tall?: number;
  /** 앞을 +z 로 돌리는 각(라디안) */
  yaw?: number;
}

/** name 의 모델을 한 벌 더 떠서 크기를 맞춘다(모양과 재질은 같이 쓴다). 없으면 빈 묶음 */
export function fitProp(props: Props, name: string, { wide, tall, yaw = 0 }: Fit): THREE.Group {
  const holder = new THREE.Group(),
    source = props.get(name);
  if (!source) return holder;
  const model = source.clone();
  model.rotation.y = yaw;
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model),
    size = new THREE.Vector3(),
    middle = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(middle);
  const longest = Math.max(size.x, size.z),
    scale = tall === undefined ? (wide ?? longest) / longest : tall / size.y;
  model.position.set(-middle.x, -box.min.y, -middle.z).multiplyScalar(scale);
  model.scale.setScalar(scale);
  model.traverse((part) => {
    part.castShadow = true;
    part.receiveShadow = true;
    const { material } = part as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
    // 방의 반사를 다 받으면 밝은 색이 하얗게 날아간다
    if (material) material.envMapIntensity = 0.45;
  });
  holder.add(model);
  return holder;
}

/** 받은 모델들의 모양·재질·그림을 치운다 */
export function disposeProps(props: Props) {
  for (const scene of props.values())
    scene.traverse((part) => {
      const { geometry, material } = part as THREE.Mesh<
        THREE.BufferGeometry,
        THREE.MeshStandardMaterial
      >;
      geometry?.dispose();
      material?.map?.dispose();
      material?.dispose();
    });
}
