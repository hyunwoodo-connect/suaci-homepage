import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

import { ease } from "@/lib/avatar/motion";

import { SCOOP_STEP } from "./tower";
import { HOVER, RIM } from "./towerView";

// 그리는 틀: 렌더러·빛·두 대의 카메라. 큰 카메라는 탑 꼭대기를 따라 오르다가 쏟아지거나 깨면 쭉 빠져 탑 전체를 보여 주고,
// 작은 카메라는 아바타가 화면 아래로 사라지면 구석의 동그란 창에 비춘다

/** 화각(좁아서 옆모습 그림처럼 납작하다) */
const FOV = 22;
/** 꼭 보여야 하는 너비와, 보이는 높이의 끝(m) */
const FRAME_WIDTH = 3.12,
  LOWEST_VIEW = 6,
  HIGHEST_VIEW = 6.7;
/** 꼭대기를 화면 가운데에서 이만큼 아래에 둔다(보이는 높이의 몫) */
const TOP_SINKS = 0.1;
/** 위의 판이 가리는 만큼(px) — 들린 스쿱은 이 아래에 있어야 보인다 */
const PILL = 60;
/** 스쿠퍼에 들린 스쿱의 머리가 꼭대기 스쿱보다 높은 만큼·깬 탑 위로 남길 만큼(m) */
const HELD_ABOVE = SCOOP_STEP + HOVER + 0.5,
  HEADROOM = 1;
/** 빈 콘일 때 꼭대기의 높이(m)와, 처음 몇 스쿱에서 카메라가 따라잡는 빠르기 */
const START_TOP = RIM - 0.32,
  CATCH_UP = 1.6;
/** 이보다 낮은 화면(px)은 안내가 아바타를 가려 작은 창을 늘 띄운다 */
const SHORT_SCREEN = 500;
/** 멀리 빠져도 이만큼까지만(m) */
const WIDEST = 21;
/** 아바타와 머리의 스쿱·리본까지의 높이(m) */
const HERO_TALL = 2.3;
/** 바닥 아래로 보이는 만큼(m) */
const FLOOR_MARGIN = 0.98;
/** 그림자가 드는 네모의 반 크기(m) */
const SHADOW_REACH = 4.2;
/** 동그란 창의 크기(px)·화면 끝에서 떨어진 만큼(px)·비추는 높이(m) */
const LENS_SIZE = 124,
  LENS_LEFT = 16,
  LENS_BOTTOM = 22,
  LENS_VIEW = 2.35;

/** 무엇을 보나 */
export interface Shot {
  /** 꼭대기 스쿱의 가운데(m) */
  topX: number;
  topY: number;
  /** 탑 전체를 보여 준다 */
  isWide: boolean;
  /** 두 자리 사이를 옮기는 빠르기(초당) */
  rate: number;
}

/** 그리는 틀 */
export class Stage {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(FOV, 1, 1, 130);
  readonly renderer: THREE.WebGLRenderer;
  private readonly reflection: THREE.Texture;
  private readonly sun = new THREE.DirectionalLight("#fff4e2", 2.15);
  private readonly lens: Lens;
  private center = 3;
  private view = 6;
  private side = 0;
  private shake = 0;
  private time = 0;
  private frame = 0;
  private readonly spot = new THREE.Vector3();

  constructor(private readonly canvas: HTMLCanvasElement) {
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(ratio);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.autoClear = false;
    this.renderer = renderer;
    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    this.reflection = pmrem.fromScene(room, 0.04).texture;
    pmrem.dispose();
    this.scene.environment = this.reflection;
    const sky = new THREE.HemisphereLight("#fff6f0", "#ffb9b0", 1.25);
    // 왼쪽 뒤에서 드는 분홍 빛 — 크림의 가장자리를 비춘다
    const back = new THREE.DirectionalLight("#ffc4d6", 0.7);
    back.position.set(-5, 3, -4);
    const { sun } = this;
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.bias = -0.0008;
    sun.shadow.normalBias = 0.025;
    sun.shadow.radius = 5;
    Object.assign(sun.shadow.camera, {
      left: -SHADOW_REACH,
      right: SHADOW_REACH,
      top: SHADOW_REACH,
      bottom: -SHADOW_REACH,
      near: 1,
      far: 30,
    });
    this.scene.add(sky, sun, sun.target, back);
    this.lens = new Lens(ratio);
    this.resize();
  }

  /** 캔버스 크기에 맞춘다 */
  resize() {
    const width = this.canvas.clientWidth || innerWidth,
      height = this.canvas.clientHeight || innerHeight;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.lens.resize(width, height);
  }

  /** 지금 보이는 높이(m) */
  get viewHeight(): number {
    return this.view;
  }

  /** 낮은 화면인가(가로로 든 폰) */
  get isShort(): boolean {
    return this.canvas.clientHeight < SHORT_SCREEN;
  }

  /** 화면 맨 아래의 높이(m) */
  get bottom(): number {
    return this.center - this.view / 2;
  }

  /** 화면을 흔든다(0..1) */
  bump(power: number) {
    this.shake = Math.max(this.shake, power);
  }

  /** 카메라를 그 자리로 바로 옮긴다(한 번 더) */
  jump(shot: Shot) {
    const { center, view } = this.aim(shot);
    this.center = center;
    this.view = view;
    this.side = 0;
    this.shake = 0;
    this.placeCamera();
  }

  /** 탑을 따라간다 */
  follow(shot: Shot, dt: number) {
    this.time += dt;
    const { center, view } = this.aim(shot);
    const blend = ease(shot.rate, dt);
    this.center += (center - this.center) * blend;
    this.view += (view - this.view) * blend;
    const side = shot.isWide ? 0 : shot.topX * 0.35;
    this.side += (side - this.side) * ease(3, dt);
    this.shake *= 1 - ease(7, dt);
    this.placeCamera();
  }

  /** 세계의 자리 → 캔버스의 자리(px) */
  project(at: THREE.Vector3): { x: number; y: number } {
    this.spot.copy(at).project(this.camera);
    return {
      x: ((this.spot.x + 1) / 2) * this.canvas.clientWidth,
      y: ((1 - this.spot.y) / 2) * this.canvas.clientHeight,
    };
  }

  /** hero: 아바타. isLensOn: 작은 창을 띄우나 */
  render(hero: THREE.Object3D, isLensOn: boolean, dt: number) {
    const { renderer, scene, lens } = this;
    this.frame += 1;
    // 창과 그림자는 두 프레임에 한 번씩 번갈아 — 한 프레임에 세 번 그리지 않게
    const isLensTurn = this.frame % 2 === 0;
    lens.show(isLensOn, dt);
    if (lens.isShown && isLensTurn) lens.capture(renderer, scene, hero.position.x);
    renderer.shadowMap.needsUpdate = !lens.isShown || !isLensTurn;
    // 아바타는 뼈대 때문에 늘 그려지므로, 화면 아래로 사라졌으면 직접 뺀다
    hero.visible = this.bottom < HERO_TALL;
    renderer.setRenderTarget(null);
    renderer.clear();
    renderer.render(scene, this.camera);
    if (lens.isShown) lens.draw(renderer);
    hero.visible = true;
  }

  /** 치운다 */
  dispose() {
    this.lens.dispose();
    this.sun.shadow.map?.dispose();
    this.reflection.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }

  /* ─── 내부 ─────────────────────────── */

  private aim({ topY, isWide }: Shot): { center: number; view: number } {
    const fitted = FRAME_WIDTH / this.camera.aspect;
    const near = THREE.MathUtils.clamp(fitted, LOWEST_VIEW, HIGHEST_VIEW);
    const lowest = near / 2 - FLOOR_MARGIN;
    const covered = PILL / Math.max(1, this.canvas.clientHeight);
    if (!isWide) {
      const chasing = lowest + (topY - START_TOP) * CATCH_UP,
        raised = topY + near * TOP_SINKS,
        needed = topY + HELD_ABOVE + near * (covered - 0.5);
      const followed = Math.min(chasing, raised);
      return { center: Math.max(followed, needed), view: near };
    }
    const whole = (topY + HEADROOM + FLOOR_MARGIN) / (1 - covered);
    const roomy = near * 1.15;
    const view = Math.max(roomy, whole);
    // 계속 놀기로 끝없이 높아지면 전체는 점이 된다 — 위쪽만 보여 준다
    if (view > WIDEST) return { center: topY + HEADROOM - WIDEST * (0.5 - covered), view: WIDEST };
    return { center: view / 2 - FLOOR_MARGIN, view };
  }

  private placeCamera() {
    const half = THREE.MathUtils.degToRad(FOV) / 2,
      distance = this.view / 2 / Math.tan(half);
    const jitterPhase = this.time * 66,
      jitter = Math.sin(jitterPhase) * 0.07 * this.shake;
    const eyeY = this.center + distance * 0.055;
    const eyeX = this.side + jitter,
      gazeX = this.side + jitter * 0.4,
      sunY = this.center + 11;
    this.camera.position.set(eyeX, eyeY, distance);
    this.camera.lookAt(gazeX, this.center, 0);
    this.sun.position.set(2.4, sunY, 5.2);
    this.sun.target.position.set(0, this.center, 0);
    // 멀리 빠지면 그림자도 넓게(칸은 성겨진다)
    const { camera } = this.sun.shadow;
    const wanted = this.view * 0.56;
    const reach = Math.max(SHADOW_REACH, wanted);
    const change = camera.right - reach;
    if (Math.abs(change) < 0.05) return;
    Object.assign(camera, { left: -reach, right: reach, top: reach, bottom: -reach });
    camera.updateProjectionMatrix();
  }
}

/** 아바타를 비추는 구석의 동그란 창 */
class Lens {
  private readonly camera = new THREE.PerspectiveCamera(FOV, 1, 1, 60);
  private readonly target: THREE.WebGLRenderTarget;
  private readonly overlay = new THREE.Scene();
  private readonly screen = new THREE.OrthographicCamera(0, 1, 1, 0, -1, 1);
  private readonly glass: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private open = 0;

  constructor(ratio: number) {
    const size = LENS_SIZE * ratio;
    this.target = new THREE.WebGLRenderTarget(size, size, { samples: 4 });
    this.target.texture.colorSpace = THREE.NoColorSpace;
    const material = new THREE.ShaderMaterial({
      transparent: true,
      depthTest: false,
      uniforms: {
        uView: { value: this.target.texture },
        uRing: { value: new THREE.Color("#fffaf0") },
      },
      vertexShader: `varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `varying vec2 vUv; uniform sampler2D uView; uniform vec3 uRing;
      void main() {
        float away = length(vUv - 0.5) * 2.0, soft = fwidth(away);
        float ring = smoothstep(0.93 - soft, 0.93, away);
        vec3 color = mix(texture2D(uView, vUv).rgb, uRing, ring);
        gl_FragColor = vec4(color, 1.0 - smoothstep(1.0 - soft, 1.0, away));
        #include <colorspace_fragment>
      }`,
    });
    const pane = new THREE.PlaneGeometry(LENS_SIZE, LENS_SIZE);
    this.glass = new THREE.Mesh(pane, material);
    this.overlay.add(this.glass);
  }

  get isShown(): boolean {
    return this.open > 0.02;
  }

  resize(width: number, height: number) {
    this.screen.right = width;
    this.screen.top = height;
    this.screen.updateProjectionMatrix();
    const middle = LENS_SIZE / 2;
    const x = LENS_LEFT + middle,
      y = LENS_BOTTOM + middle;
    this.glass.position.set(x, y, 0);
  }

  show(isOn: boolean, dt: number) {
    this.open += (Number(isOn) - this.open) * ease(10, dt);
    this.glass.scale.setScalar(this.open);
  }

  capture(renderer: THREE.WebGLRenderer, scene: THREE.Scene, heroX: number) {
    const half = THREE.MathUtils.degToRad(FOV) / 2,
      distance = LENS_VIEW / 2 / Math.tan(half);
    const x = heroX * 0.6;
    this.camera.position.set(x, 1.4, distance);
    this.camera.lookAt(x, 1.1, 0);
    renderer.shadowMap.needsUpdate = false;
    renderer.setRenderTarget(this.target);
    renderer.clear();
    renderer.render(scene, this.camera);
  }

  draw(renderer: THREE.WebGLRenderer) {
    renderer.clearDepth();
    renderer.render(this.overlay, this.screen);
  }

  dispose() {
    this.target.dispose();
    this.glass.geometry.dispose();
    this.glass.material.dispose();
  }
}
