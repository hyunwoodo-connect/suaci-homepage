import * as THREE from "three";

import { createRenderer, roomReflection } from "./view";

// 게임의 무대가 모두 똑같이 하는 일: 캔버스에 그리기, 크기 맞추기, 그림자, 세계의 자리를 화면의 자리로, 치우기.
// 빛의 색과 카메라가 움직이는 법은 게임의 것이다 — 물려받은 무대가 정한다

/** 캔버스의 자리(px) */
export interface Px {
  x: number;
  y: number;
}

/** 그림자를 드리우는 법. 네모는 빛에서 본 것(m)이다 */
interface Shade {
  /** 빛의 가운데에서 사방으로 이만큼까지. near·far 는 빛에서 잰 거리 */
  reach?: number;
  near?: number;
  far?: number;
  /** 사방이 고르지 않을 때의 네모(reach 대신) */
  view?: Partial<Record<"left" | "right" | "top" | "bottom" | "near" | "far", number>>;
  bias?: number;
  normalBias?: number;
  /** 가장자리가 번지는 정도 */
  radius?: number;
}

/** 무대의 바탕 */
export class BaseStage<Camera extends THREE.Camera = THREE.PerspectiveCamera> {
  readonly scene = new THREE.Scene();
  readonly renderer: THREE.WebGLRenderer;
  /** 셈에 잠깐 쓰는 자리 */
  protected readonly spot = new THREE.Vector3();
  private reflection: THREE.Texture | null = null;
  private readonly shaded: THREE.Light[] = [];

  constructor(
    protected readonly canvas: HTMLCanvasElement,
    readonly camera: Camera,
  ) {
    this.renderer = createRenderer(canvas);
  }

  /** 세계의 자리 → 캔버스의 자리 */
  project(at: THREE.Vector3): Px {
    return this.projectAt(at.x, at.y, at.z);
  }

  /** 세계의 (x, y, z) → 캔버스의 자리 */
  projectAt(x: number, y: number, z = 0): Px {
    const { clientWidth, clientHeight } = this.canvas,
      seen = this.spot.set(x, y, z).project(this.camera);
    return { x: ((seen.x + 1) / 2) * clientWidth, y: ((1 - seen.y) / 2) * clientHeight };
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }

  /** 치운다. 게임이 따로 만든 것은 물려받은 무대가 먼저 치운다 */
  dispose() {
    for (const light of this.shaded) light.shadow?.map?.dispose();
    this.reflection?.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }

  /** 그리는 크기를 캔버스에 맞추고 그 크기(px)를 준다 */
  protected fitCanvas(): { width: number; height: number } {
    const width = this.canvas.clientWidth || innerWidth,
      height = this.canvas.clientHeight || innerHeight;
    this.renderer.setSize(width, height, false);
    return { width, height };
  }

  /** 장난감 같은 광택: 그림을 온 무대에 비춘다(따로 주지 않으면 방 안의 빛) */
  protected reflect(texture?: THREE.Texture) {
    this.reflection = texture ?? roomReflection(this.renderer);
    this.scene.environment = this.reflection;
  }

  /** 그 빛이 그림자를 드리우게 한다 */
  protected shade(light: THREE.DirectionalLight | THREE.SpotLight, how: Shade = {}) {
    const { reach, near = 1, far = 30, bias = -0.0006, normalBias = 0.03, radius = 1 } = how,
      { shadow } = light;
    light.castShadow = true;
    shadow.mapSize.set(1024, 1024);
    shadow.bias = bias;
    shadow.normalBias = normalBias;
    shadow.radius = radius;
    const view =
      reach === undefined
        ? how.view
        : { left: -reach, right: reach, top: reach, bottom: -reach, near, far };
    Object.assign(shadow.camera, view);
    this.shaded.push(light);
  }
}
