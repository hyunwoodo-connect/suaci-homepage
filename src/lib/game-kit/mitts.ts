import * as THREE from "three";

import { handSkinPoints, palmCenter } from "@/lib/avatar/rig-hand";
import type { Rig } from "@/lib/avatar/rig-body";

/** 장갑의 반지름(몸 모델 기준 — 손 전체를 덮는다) */
const MITT = 0.05;

/**
 * 두 손에 끼우는 벙어리장갑(고무장갑·냄비 장갑). 이 아바타의 손은 손가락을 오므리지 못해 무엇을 쥐면 얹은 것처럼
 * 보인다 — 장갑이 손을 통째로 덮으면 쥔 것으로 읽힌다. 몸짓을 다 잡은 뒤 프레임마다 follow 를 부른다
 */
export class Mitts {
  private readonly balls: THREE.Mesh[] = [];
  private readonly points;
  private readonly geometry = new THREE.SphereGeometry(MITT, 20, 14);

  private readonly material: THREE.MeshStandardMaterial;

  constructor(
    private readonly rig: Rig,
    color: string,
  ) {
    this.material = new THREE.MeshStandardMaterial({ color, roughness: 0.5 });
    this.material.envMapIntensity = 0.45;
    this.points = [-1, 1].map((side) => handSkinPoints(rig, side));
    for (const points of this.points) {
      const ball = new THREE.Mesh(this.geometry, this.material);
      ball.castShadow = true;
      ball.visible = points.length > 0;
      // 손목 쪽으로 조금 길게 — 소매 끝과 이어진다
      ball.scale.set(1, 1, 1.25);
      rig.av.add(ball);
      this.balls.push(ball);
    }
  }

  /** 이번 프레임 자세의 손 자리로 옮긴다 */
  follow() {
    this.points.forEach((points, index) => {
      if (points.length > 0) palmCenter(this.rig, points, this.balls[index].position);
    });
  }

  dispose() {
    for (const ball of this.balls) ball.removeFromParent();
    this.geometry.dispose();
    this.material.dispose();
  }
}
