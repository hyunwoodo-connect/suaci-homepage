import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";
import { clamp } from "@/lib/game-kit/maths";
import { Solid } from "@/lib/game-kit/solid";

import type { Dog } from "./dog";
import { AIM } from "./dog";
import { LIVELY } from "./math";
import type { Plow } from "./plow";

// 돌아다니는 것 둘의 그림: 겨누고 달려드는 강아지, 길을 치우는 제설차

const FUR = "#e8a765",
  CREAM = "#fff3df",
  DARK = "#3b2f2f";
const DANGER = "#ff7a3d",
  FLAT = -Math.PI / 2;

/** 강아지 */
export class DogView {
  readonly root = new THREE.Group();
  private readonly body: THREE.Mesh;
  private readonly tail: THREE.Mesh;
  private readonly legs: THREE.Mesh[] = [];
  private readonly lane: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private yaw = 0;

  constructor(toy: THREE.Material) {
    const ear = new THREE.ConeGeometry(0.075, 0.16, 10),
      otherEar = ear.clone();
    this.body = new Solid()
      .ball(0.2, FUR, { at: [0, 0.36, -0.02], size: [0.95, 0.92, 1.4] })
      .ball(0.15, CREAM, { at: [0, 0.33, 0.13], size: [0.95, 1, 0.9] })
      .ball(0.2, FUR, { at: [0, 0.6, 0.24] })
      .ball(0.105, CREAM, { at: [0, 0.54, 0.38], size: [1.1, 0.8, 1] })
      .ball(0.036, DARK, { at: [0, 0.58, 0.475] })
      .ball(0.028, DARK, { at: [0.08, 0.65, 0.405] })
      .ball(0.028, DARK, { at: [-0.08, 0.65, 0.405] })
      .add(ear, FUR, { at: [0.12, 0.8, 0.2], turn: [0, 0, -0.25] })
      .add(otherEar, FUR, { at: [-0.12, 0.8, 0.2], turn: [0, 0, 0.25] })
      .ring(0.145, 0.034, "#caf15e", { at: [0, 0.47, 0.17], turn: [1.1, 0, 0] })
      .mesh(toy);
    this.tail = new Solid()
      .ball(0.075, FUR, { at: [0, 0.07, 0] })
      .ball(0.08, FUR, { at: [0, 0.15, -0.02] })
      .ball(0.065, CREAM, { at: [0, 0.23, 0.01] })
      .mesh(toy);
    this.tail.position.set(0, 0.44, -0.26);
    this.root.add(this.body, this.tail);
    for (const x of [0.1, -0.1])
      for (const z of [0.14, -0.17]) {
        const leg = new Solid()
          .ball(0.062, FUR, { at: [0, -0.09, 0], size: [1, 1.9, 1] })
          .ball(0.06, CREAM, { at: [0, -0.2, 0.015], size: [1, 0.7, 1.2] })
          .mesh(toy);
        leg.position.set(x, 0.24, z);
        this.legs.push(leg);
        this.root.add(leg);
      }
    // 겨눈 줄: 이쪽으로 달려든다
    const strip = new THREE.PlaneGeometry(0.62, 6);
    strip.rotateX(FLAT);
    strip.translate(0, 0.045, 3.4);
    const warn = new THREE.MeshBasicMaterial({
      color: DANGER,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this.lane = new THREE.Mesh(strip, warn);
    this.root.add(this.lane);
  }

  update(dt: number, time: number, dog: Dog) {
    const { root, body, tail, legs, lane } = this,
      { mood, since } = dog,
      wanted = Math.atan2(dog.wayX, dog.wayZ),
      gap = wanted - this.yaw,
      gapSin = Math.sin(gap),
      gapCos = Math.cos(gap),
      off = Math.atan2(gapSin, gapCos);
    this.yaw += off * ease(14, dt);
    const isAiming = mood === "aim",
      isShaking = mood === "shake",
      quick = Math.min(4, dog.speed),
      run = time * (6 + quick * 5),
      stride = Math.sin(run),
      hop = Math.abs(stride) * 0.05 * LIVELY * Math.min(2, quick),
      y = (dog.speed > 0.1 ? hop : 0) - 0.02,
      shake = time * 42,
      shiver = isAiming || isShaking ? Math.sin(shake) * 0.09 * LIVELY : 0;
    root.position.set(dog.x, y, dog.z);
    root.rotation.y = this.yaw;
    // 겨눌 때는 앞으로 낮춘다
    const crouch = isAiming ? 0.2 : 0,
      roll = isShaking ? shiver * 2.4 : 0;
    body.rotation.set(crouch, 0, roll);
    body.position.y = isAiming ? -0.02 : 0;
    const reach = quick * 0.24;
    const wagPhase = time * 15,
      wag = Math.sin(wagPhase) * 0.5 * LIVELY;
    tail.rotation.set(-0.5, 0, wag);
    tail.position.x = isAiming ? shiver * 0.5 : 0;
    const swing = clamp(reach, 0, 0.8);
    for (const [i, leg] of legs.entries()) {
      const phase = run + (i % 3 === 0 ? 0 : Math.PI);
      leg.rotation.x = Math.sin(phase) * swing;
    }
    const waited = since / AIM,
      share = Math.min(1, waited),
      long = 0.3 + share * 0.7;
    lane.visible = isAiming;
    lane.material.opacity = 0.22 + share * 0.4;
    lane.scale.set(1, 1, long);
  }
}

/** 제설차 */
export class PlowView {
  readonly root = new THREE.Group();
  private readonly truck: THREE.Mesh;
  private readonly lamp: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly marks: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[] = [];

  constructor(toy: THREE.Material) {
    const quarter = Math.PI / 2,
      solid = new Solid()
        .box([1.7, 0.7, 1.5], "#ffb52e", { at: [-0.45, 0.72, 0] }, 0.16)
        .box([0.95, 1.15, 1.5], "#ffcb52", { at: [0.62, 0.98, 0] }, 0.18)
        .box([0.9, 0.44, 1.2], "#cfeaff", { at: [0.7, 1.2, 0] }, 0.08)
        .box([0.6, 0.44, 1.56], "#cfeaff", { at: [0.66, 1.2, 0] }, 0.08)
        .box([0.3, 0.72, 1.86], "#5b6478", { at: [1.33, 0.36, 0], turn: [0, 0, 0.16] }, 0.06)
        .box([0.12, 0.12, 1.9], "#ffffff", { at: [1.42, 0.08, 0] }, 0.04)
        .ball(0.42, "#ffffff", { at: [-0.8, 1.1, 0.2], size: [1.1, 0.6, 1.2] })
        .ball(0.36, "#ffffff", { at: [-0.3, 1.08, -0.2], size: [1.1, 0.6, 1.2] })
        .ball(0.1, "#fff3a8", { at: [1.08, 0.72, 0.5] })
        .ball(0.1, "#fff3a8", { at: [1.08, 0.72, -0.5] });
    for (const x of [0.65, -0.75])
      for (const z of [0.68, -0.68])
        solid
          .tube(0.32, 0.32, 0.24, "#3a4152", { at: [x, 0.2, z], turn: [quarter, 0, 0] })
          .tube(0.14, 0.14, 0.26, "#ffffff", { at: [x, 0.2, z], turn: [quarter, 0, 0] });
    this.truck = solid.mesh(toy);
    const bulb = new THREE.SphereGeometry(0.13, 14, 10),
      glow = new THREE.MeshBasicMaterial({ color: DANGER });
    this.lamp = new THREE.Mesh(bulb, glow);
    this.lamp.position.set(0.55, 1.64, 0);
    this.truck.add(this.lamp);
    this.root.add(this.truck);
    // 오기 전에 길 위에 뜨는 화살표
    for (let i = 0; i < 9; i += 1) {
      const arrow = new THREE.Shape();
      arrow.moveTo(0.4, 0);
      arrow.lineTo(-0.15, 0.62);
      arrow.lineTo(-0.5, 0.62);
      arrow.lineTo(0.05, 0);
      arrow.lineTo(-0.5, -0.62);
      arrow.lineTo(-0.15, -0.62);
      const flat = new THREE.ShapeGeometry(arrow);
      flat.rotateX(-quarter);
      const paint = new THREE.MeshBasicMaterial({
          color: DANGER,
          transparent: true,
          depthWrite: false,
        }),
        mark = new THREE.Mesh(flat, paint);
      this.marks.push(mark);
      this.root.add(mark);
    }
  }

  update(time: number, plow: Plow) {
    const { truck, marks } = this,
      { way, state, z } = plow,
      hum = time * 40,
      y = Math.sin(hum) * 0.012 * LIVELY - 0.02;
    truck.visible = state === "run";
    truck.position.set(plow.x, y, z);
    truck.rotation.y = way > 0 ? 0 : Math.PI;
    const blink = time * 12,
      isLit = Math.sin(blink) * LIVELY >= 0,
      glow = isLit ? "#ff5a2a" : "#ffd08a";
    this.lamp.material.color.set(glow);
    for (const [i, mark] of marks.entries()) {
      const x = (i - 4) * 2 * way,
        wave = time * 9 - i * 0.9,
        shine = 0.35 + Math.sin(wave) * 0.35 * LIVELY,
        isPassed = state === "run" && (x - plow.x) * way < 1.6;
      mark.visible = state !== "away" && !isPassed;
      mark.position.set(x, 0.05, z);
      mark.scale.x = way;
      mark.material.side = THREE.DoubleSide;
      mark.material.opacity = Math.max(0.15, shine);
    }
  }
}
