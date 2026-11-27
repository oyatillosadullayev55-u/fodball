import * as THREE from 'three';
import { seededRng } from '../core/rng';
import { PITCH } from '../game/match/constants';
import type { Quality } from '../state/types';
import { adTexture, pitchTexture, PITCH_MARGIN } from './textures';

export interface Stadium {
  group: THREE.Group;
  /** `excitement` 0..1 — gol paytida tribuna sakraydi. */
  update(time: number, excitement: number): void;
}

export function createPitch(): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry((PITCH.halfLength + PITCH_MARGIN) * 2, (PITCH.halfWidth + PITCH_MARGIN) * 2),
    new THREE.MeshLambertMaterial({ map: pitchTexture() }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.receiveShadow = true;
  return mesh;
}

const FAN_COLORS = ['#f4f6ff', '#e23e57', '#2f6bff', '#ffc542', '#8794b4', '#1f2d52', '#c8ff4d'];

/**
 * Tribunalar. `sides` — qaysi tomonlar quriladi (kamera turgan tomon ochiq qoladi).
 * Tomoshabinlar bitta InstancedMesh: minglab odam — bitta draw call.
 */
export function createStadium(quality: Quality, sides: ('back' | 'left' | 'right')[]): Stadium {
  const group = new THREE.Group();
  const rng = seededRng(42);
  const innerX = PITCH.halfLength + PITCH_MARGIN + 1;
  const innerZ = PITCH.halfWidth + PITCH_MARGIN + 1;

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(500, 500),
    new THREE.MeshLambertMaterial({ color: '#0b1730' }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.05;
  group.add(ground);

  const rows = 14;
  const rowDepth = 1.25;
  const rowRise = 0.85;
  const spacing = quality === 'high' ? 0.72 : 1.6;
  const concrete = new THREE.MeshLambertMaterial({ color: '#1a2748' });
  const seats: { x: number; y: number; z: number; phase: number }[] = [];

  for (const side of sides) {
    const horizontal = side === 'back';
    const span = horizontal ? innerX * 2 : innerZ * 2 - 6;
    for (let row = 0; row < rows; row++) {
      const out = row * rowDepth;
      const height = 1.2 + row * rowRise;
      const step = new THREE.Mesh(
        new THREE.BoxGeometry(horizontal ? span : rowDepth, height, horizontal ? rowDepth : span),
        concrete,
      );
      const sign = side === 'left' ? -1 : 1;
      step.position.set(
        horizontal ? 0 : sign * (innerX + out),
        height / 2,
        horizontal ? -(innerZ + out) : 0,
      );
      group.add(step);
      for (let t = -span / 2 + 0.5; t < span / 2; t += spacing) {
        if (rng() < 0.12) continue;
        seats.push({
          x: horizontal ? t : step.position.x,
          y: height + 0.42,
          z: horizontal ? step.position.z : t,
          phase: rng() * Math.PI * 2,
        });
      }
    }
  }

  // Har bir muxlis: tana va bosh (ikkita instanced mesh).
  const crowd = new THREE.InstancedMesh(
    new THREE.CapsuleGeometry(0.2, 0.28, 2, 6),
    new THREE.MeshBasicMaterial(),
    seats.length,
  );
  const heads = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(0.14, 1),
    new THREE.MeshBasicMaterial(),
    seats.length,
  );
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const place = (i: number, x: number, y: number, z: number) => {
    dummy.position.set(x, y, z);
    dummy.updateMatrix();
    crowd.setMatrixAt(i, dummy.matrix);
    dummy.position.y = y + 0.46;
    dummy.updateMatrix();
    heads.setMatrixAt(i, dummy.matrix);
  };
  seats.forEach((seat, i) => {
    place(i, seat.x, seat.y, seat.z);
    color.set(FAN_COLORS[Math.floor(rng() * FAN_COLORS.length)]!).multiplyScalar(0.22 + rng() * 0.35);
    crowd.setColorAt(i, color);
    color.set(rng() < 0.5 ? '#c99b78' : '#7d5842').multiplyScalar(0.35 + rng() * 0.3);
    heads.setColorAt(i, color);
  });
  group.add(crowd, heads);

  // Reklama taxtalari.
  const ads = adTexture();
  const board = (length: number, x: number, z: number, rotation: number) => {
    const map = ads.clone();
    map.repeat.set(length / 40, 1);
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(length, 1.1),
      // Darvoza to'ri ko'rinishi uchun taxtalar biroz xiraroq.
      new THREE.MeshBasicMaterial({ map, color: '#8f98b5', side: THREE.DoubleSide }),
    );
    mesh.position.set(x, 0.55, z);
    mesh.rotation.y = rotation;
    group.add(mesh);
  };
  if (sides.includes('back')) board(PITCH.halfLength * 2 + 8, 0, -(PITCH.halfWidth + 4), 0);
  for (const sign of [-1, 1]) {
    if (!sides.includes(sign < 0 ? 'left' : 'right')) continue;
    for (const end of [-1, 0, 1]) {
      board(18, sign * (PITCH.halfLength + 4.5), end * 19, (-sign * Math.PI) / 2);
    }
  }

  // Projektorlar.
  const pole = new THREE.CylinderGeometry(0.35, 0.5, 30, 8);
  const poleMaterial = new THREE.MeshLambertMaterial({ color: '#31456f' });
  const lamp = new THREE.BoxGeometry(7, 3.4, 0.6);
  const lampMaterial = new THREE.MeshBasicMaterial({ color: '#eef6ff', fog: false });
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) {
      const px = x * (innerX + 20);
      const pz = z * (innerZ + 16);
      const mast = new THREE.Mesh(pole, poleMaterial);
      mast.position.set(px, 15, pz);
      const head = new THREE.Mesh(lamp, lampMaterial);
      head.position.set(px, 31, pz);
      head.lookAt(0, 0, 0);
      group.add(mast, head);
    }
  }

  let wasExcited = false;
  return {
    group,
    update(time, excitement) {
      // Tinch paytda matritsalarni qayta yozmaymiz (unumdorlik).
      if (excitement <= 0.01 && !wasExcited) return;
      wasExcited = excitement > 0.01;
      seats.forEach((seat, i) => {
        const jump = Math.max(0, Math.sin(time * 11 + seat.phase)) * 0.6 * excitement;
        place(i, seat.x, seat.y + jump, seat.z);
      });
      crowd.instanceMatrix.needsUpdate = true;
      heads.instanceMatrix.needsUpdate = true;
    },
  };
}
