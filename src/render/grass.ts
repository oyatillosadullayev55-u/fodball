import * as THREE from 'three';
import { seededRng } from '../core/rng';

/** Yaqin kamera uchun haqiqiy 3D maysa tolalari (bitta draw call). */
export function createGrassBlades(
  area: { minX: number; maxX: number; minZ: number; maxZ: number },
  count: number,
): THREE.InstancedMesh {
  const blade = new THREE.BufferGeometry();
  const left = [-0.007, 0, 0];
  const right = [0.007, 0, 0];
  const tip = [0, 1, 0.012];
  // Old va orqa yuz alohida: DoubleSide orqa yuz normalini pastga burib, qoraytirardi.
  blade.setAttribute(
    'position',
    new THREE.Float32BufferAttribute([...left, ...right, ...tip, ...right, ...left, ...tip], 3),
  );
  // Normal tepaga qaratiladi, shunda tolalar maysa bilan bir xil yoritiladi.
  blade.setAttribute(
    'normal',
    new THREE.Float32BufferAttribute(Array.from({ length: 6 }, () => [0, 1, 0]).flat(), 3),
  );
  const material = new THREE.MeshLambertMaterial();
  const mesh = new THREE.InstancedMesh(blade, material, count);
  const rng = seededRng(23);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const tones = ['#418a3b', '#4f9a45', '#397d35', '#5ca24d'];
  for (let i = 0; i < count; i++) {
    dummy.position.set(
      area.minX + rng() * (area.maxX - area.minX),
      0,
      area.minZ + rng() * (area.maxZ - area.minZ),
    );
    dummy.rotation.set((rng() - 0.5) * 0.7, rng() * Math.PI, 0);
    dummy.scale.set(1, 0.03 + rng() * 0.045, 1);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    mesh.setColorAt(i, color.set(tones[Math.floor(rng() * tones.length)]!));
  }
  mesh.receiveShadow = true;
  return mesh;
}
