import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

import { ease } from "@/lib/avatar/motion";

import { swing } from "./curve";
import type { Daylight } from "./daylight";
import { sunDirection } from "./daylight";
import { LAMP_AT } from "./furniture";

// 그리는 틀: 렌더러·장면·카메라·빛. 카메라는 침대 발치 위에서 비스듬히 내려다보고 제자리에 있다 — 숨쉬듯 조금 흔들리고, 볼 것이 생기면 다가간다

const FOV = 34;
/** 침대 둘레에서 늘 담아야 하는 너비와 높이(m)와 내려다보는 각(라디안) */
const FRAME_WIDTH = 3.02,
  FRAME_HEIGHT = 5.8,
  PITCH = 0.8;
/** 보는 자리: 세로 화면과, 다가갔을 때(사람과 일력 사이) */
const AIM = new THREE.Vector3(0, 1.05, -0.16),
  CLOSE_AIM = new THREE.Vector3(0.24, 1.62, -1.4);
/** 넓은 화면: 창과 일력까지 담으려고 조금 낮은 데서 더 멀리 본다 */
const WIDE_AIM = new THREE.Vector3(0, 1.08, -0.2),
  WIDE_HEIGHT = 5.5,
  WIDE_PITCH = 0.62;
/**
 * 길쭉한 폰일수록 방을 화면 아래로 내린다(보는 자리를 이만큼 올린다, m) — 맨 위 창틀의 알람이 엄지에 닿고
 * 나가기 단추에서 멀어진다. 짧은 폰(TALL.from)에서는 아래가 모자라 그대로 두고, 긴 폰(TALL.to)에서 다 내린다
 */
const TALL = { from: 0.5625, to: 0.47, lift: 0.39 } as const;
/** 그림자가 드는 네모의 반 크기(m) — 넓은 화면은 방의 양옆까지 */
const SHADOW_REACH = 3.9,
  WIDE_REACH = 8;

/** 갓의 가운데에서 전구까지 — 갓 앞으로 조금 나와야 벽과 베개가 같이 물든다 */
const BULB = new THREE.Vector3(0.12, 0.1, 0.35);
/** 알람에서 그 알람이 던지는 빛까지 */
const ABOVE = new THREE.Vector3(0, 0.45, 0.3);
/** 화각의 반이 1m 앞에서 벌어지는 길이 */
const HALF_FOV = THREE.MathUtils.degToRad(FOV) / 2,
  SLOPE = Math.tan(HALF_FOV);

/** 그리는 틀 */
export class Stage {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(FOV, 1, 0.5, 60);
  readonly renderer: THREE.WebGLRenderer;
  private readonly reflection: THREE.Texture;
  private readonly sky = new THREE.HemisphereLight();
  private readonly sun = new THREE.DirectionalLight();
  private readonly lamp = new THREE.PointLight("#ff9a45", 0, 5.5, 1.5);
  /** 울리는 알람이 이불에 던지는 빛 */
  private readonly alert = new THREE.PointLight("#ff7a5a", 0, 2.2, 1.6);
  private readonly backdrop = new THREE.Color();
  private closeUp = 0;
  private nudge = 0;
  private shake = 0;
  private time = 0;
  private readonly aim = new THREE.Vector3();
  private readonly spot = new THREE.Vector3();
  private readonly flow = new THREE.Vector3();

  constructor(private readonly canvas: HTMLCanvasElement) {
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    // 배율을 올리면 그릴 픽셀 수가 제곱으로 는다 — 고해상도 화면도 2 까지만
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(ratio);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer = renderer;
    this.scene.background = this.backdrop;
    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    this.reflection = pmrem.fromScene(room, 0.04).texture;
    pmrem.dispose();
    this.scene.environment = this.reflection;
    const { sun } = this;
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.bias = -0.0008;
    sun.shadow.normalBias = 0.025;
    sun.shadow.radius = 3;
    Object.assign(sun.shadow.camera, {
      top: SHADOW_REACH,
      bottom: -SHADOW_REACH,
      near: 1,
      far: 18,
    });
    sun.target.position.set(0, 1, -0.2);
    this.lamp.position.copy(LAMP_AT).add(BULB);
    this.scene.add(this.sky, sun, sun.target, this.lamp, this.alert);
    this.resize();
  }

  /** 캔버스 크기에 맞춘다 */
  resize() {
    const width = this.canvas.clientWidth || innerWidth,
      height = this.canvas.clientHeight || innerHeight;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    const side = this.camera.aspect > 1 ? WIDE_REACH : SHADOW_REACH,
      { camera } = this.sun.shadow;
    camera.left = -side;
    camera.right = side;
    camera.updateProjectionMatrix();
  }

  /** 방의 빛을 그때로 */
  light(light: Daylight) {
    this.sky.color.copy(light.sky);
    this.sky.groundColor.copy(light.ground);
    this.sky.intensity = light.ambient;
    this.sun.color.copy(light.sun);
    this.sun.intensity = light.sunPower;
    sunDirection(light, this.flow);
    this.sun.position.copy(this.sun.target.position).addScaledVector(this.flow, -9);
    this.lamp.intensity = light.lamp * 5;
    this.backdrop.copy(light.ground).multiplyScalar(0.4);
  }

  /** 방의 반사를 줄인다: 그대로 두면 새벽에도 온 방이 허옇게 뜬다 */
  static dimReflection(root: THREE.Object3D, power: number) {
    root.traverse((each) => {
      if (!(each instanceof THREE.Mesh)) return;
      const material = each.material as THREE.MeshStandardMaterial;
      material.envMapIntensity = power;
    });
  }

  /** 울리는 알람의 빛(power 0 이면 끈다) */
  alarmLight(at: THREE.Vector3, power: number) {
    this.alert.position.copy(at).add(ABOVE);
    this.alert.intensity = power;
  }

  /** 화면을 흔든다(0..1) */
  bump(power: number) {
    this.shake = Math.max(this.shake, power);
  }

  /** 화면이 살짝 다가온다(알람을 껐다) */
  punch(power: number) {
    const nudged = this.nudge + power;
    this.nudge = Math.min(0.06, nudged);
  }

  /** 카메라. closeness 는 사람에게 다가가는 정도(0..1) */
  follow(closeness: number, dt: number) {
    this.time += dt;
    this.closeUp += (closeness - this.closeUp) * ease(3.4, dt);
    this.shake *= 1 - ease(8, dt);
    this.nudge *= 1 - ease(9, dt);
    const forWidth = FRAME_WIDTH / 2 / (SLOPE * this.camera.aspect),
      isWide = this.camera.aspect > 1,
      height = isWide ? WIDE_HEIGHT : FRAME_HEIGHT,
      forHeight = height / 2 / SLOPE;
    const distance = Math.max(forWidth, forHeight) * (1 - 0.27 * this.closeUp - this.nudge);
    const level = isWide ? WIDE_PITCH : PITCH,
      pitch = level - (level - 0.46) * this.closeUp;
    const jitter = swing(this.time, 62, 0.07) * this.shake,
      drift = swing(this.time, 0.35, 0.06);
    const farAim = isWide ? WIDE_AIM : AIM;
    this.aim.lerpVectors(farAim, CLOSE_AIM, this.closeUp);
    const tall = (TALL.from - this.camera.aspect) / (TALL.from - TALL.to),
      lift = THREE.MathUtils.clamp(tall, 0, 1) * TALL.lift;
    this.aim.y += lift * (1 - this.closeUp);
    const x = this.aim.x + jitter + drift,
      y = this.aim.y + Math.sin(pitch) * distance,
      z = this.aim.z + Math.cos(pitch) * distance;
    this.camera.position.set(x, y, z);
    const lookX = this.aim.x + jitter * 0.5;
    this.camera.lookAt(lookX, this.aim.y, this.aim.z);
    this.camera.updateMatrixWorld();
  }

  /** 세계의 자리 → 캔버스의 자리(px) */
  project(at: THREE.Vector3): { x: number; y: number } {
    this.spot.copy(at).project(this.camera);
    return {
      x: ((this.spot.x + 1) / 2) * this.canvas.clientWidth,
      y: ((1 - this.spot.y) / 2) * this.canvas.clientHeight,
    };
  }

  /** 캔버스의 자리(px) → 침대 높이의 세계 자리 */
  touch(x: number, y: number): THREE.Vector3 {
    const at = new THREE.Vector3(
      (x / this.canvas.clientWidth) * 2 - 1,
      1 - (y / this.canvas.clientHeight) * 2,
      0.5,
    ).unproject(this.camera);
    const from = this.camera.position;
    const way = at.sub(from).normalize();
    const reach = (from.y - 0.85) / Math.max(0.05, -way.y);
    return way.multiplyScalar(reach).add(from);
  }

  /** 그 자리에서 1m 가 몇 px 로 보이나 */
  pixelsPerMeter(at: THREE.Vector3): number {
    const away = this.camera.position.distanceTo(at);
    return this.canvas.clientHeight / (2 * SLOPE * away);
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }

  /** 장면에 남은 것까지 모두 치운다 */
  dispose() {
    this.scene.traverse((each) => {
      if (each instanceof THREE.InstancedMesh) each.dispose();
      if (!(each instanceof THREE.Mesh || each instanceof THREE.Points)) {
        if (each instanceof THREE.Sprite) disposeMaterial(each.material);
        return;
      }
      each.geometry.dispose();
      const materials: THREE.Material[] = [each.material].flat();
      for (const material of materials) disposeMaterial(material);
    });
    this.sun.shadow.map?.dispose();
    this.reflection.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}

/* ─── 내부 ─────────────────────────── */

function disposeMaterial(material: THREE.Material) {
  const { map } = material as THREE.MeshStandardMaterial;
  map?.dispose();
  material.dispose();
}
