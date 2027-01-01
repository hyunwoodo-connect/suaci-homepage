import * as THREE from "three";

import { QUARTER, ROUND } from "./measure";
import { BALL } from "./ground";

// 투명한 골프공. 가장자리만 뿌옇고 속이 훤히 보인다. 올록볼록한 자국과 라임 띠가 같이 굴러 얼마나 빨리 구르는지 보인다

const VERTEX = `
varying vec3 vLocal; varying vec3 vNormal2; varying vec3 vView;
void main() {
  vLocal = normalize(position);
  vNormal2 = normalize(normalMatrix * normal);
  vec4 seen = modelViewMatrix * vec4(position, 1.0);
  vView = normalize(-seen.xyz);
  gl_Position = projectionMatrix * seen;
}`;
const FRAGMENT = `
varying vec3 vLocal; varying vec3 vNormal2; varying vec3 vView;
uniform vec3 tint; uniform float ghost;
void main() {
  float facing = abs(dot(normalize(vNormal2), normalize(vView)));
  float edge = pow(1.0 - facing, 2.2);
  vec3 p = vLocal * 15.0;
  float cell = sin(p.x) * sin(p.y) + sin(p.y) * sin(p.z) + sin(p.z) * sin(p.x);
  float dimple = smoothstep(0.75, 1.1, abs(cell)) * (0.10 + edge * 0.35);
  float seam = 1.0 - smoothstep(0.045, 0.06, abs(vLocal.x));
  float shine = smoothstep(0.965, 0.985, dot(normalize(vNormal2), normalize(vec3(-0.45, 0.72, 0.55))));
  float alpha = 0.05 + edge * 0.62 + dimple;
  vec3 color = mix(vec3(1.0), vec3(0.86, 0.95, 1.0), edge);
  color = mix(color, tint, seam);
  alpha = max(alpha, seam * (0.06 + edge * 0.75));
  alpha = max(alpha, shine * 0.9);
  color = mix(color, vec3(1.0), shine);
  gl_FragColor = vec4(color, alpha * ghost);
  #include <colorspace_fragment>
}`;

/** 공의 껍데기 두 쪽 */
export class Shell {
  readonly root = new THREE.Group();
  readonly halves: readonly [THREE.Mesh, THREE.Mesh];
  private readonly paint: THREE.ShaderMaterial;
  private readonly axis = new THREE.Vector3();
  private readonly step = new THREE.Quaternion();

  constructor() {
    this.paint = new THREE.ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms: { tint: { value: new THREE.Color("#a6e62a") }, ghost: { value: 1 } },
      transparent: true,
      depthWrite: false,
    });
    // 반으로 갈라지는 자리가 라임 띠다
    const dome = new THREE.SphereGeometry(BALL, 40, 20, 0, ROUND, 0, QUARTER).rotateZ(-QUARTER),
      turned = dome.clone().rotateY(Math.PI),
      right = new THREE.Mesh(dome, this.paint),
      left = new THREE.Mesh(turned, this.paint);
    this.halves = [right, left];
    // 속의 몸보다 나중에 그린다
    for (const each of this.halves) each.renderOrder = 5;
    this.root.add(right, left);
  }

  set ghost(value: number) {
    this.paint.uniforms.ghost.value = value;
  }

  /** 바닥을 (dx, dz) 만큼 굴렀다 */
  roll(dx: number, dz: number) {
    const far = Math.hypot(dx, dz);
    if (far < 1e-5) return;
    const ax = dz / far,
      az = -dx / far,
      turn = far / BALL;
    this.axis.set(ax, 0, az);
    this.step.setFromAxisAngle(this.axis, turn);
    this.root.quaternion.premultiply(this.step).normalize();
  }

  close() {
    this.ghost = 1;
    for (const each of this.halves) {
      each.position.set(0, 0, 0);
      each.rotation.set(0, 0, 0);
      each.visible = true;
    }
  }
}
