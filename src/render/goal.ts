import * as THREE from 'three';
import { BALL, PITCH } from '../game/match/constants';

export interface GoalModel {
  group: THREE.Group;
  /** To'p urilgan joyda to'rni tebratadi (lokal koordinatalar). */
  ripple(z: number, y: number): void;
  update(dt: number): void;
}

/**
 * Darvoza lokal o'qlarda quriladi: og'zi x = 0 da, to'r +x tomonga,
 * ustunlar z = ±3.66 da.
 */
export function createGoal(): GoalModel {
  const group = new THREE.Group();
  const white = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    emissive: '#6a6a6a',
    roughness: 0.3,
    metalness: 0.2,
  });
  const radius = BALL.postRadius * 0.65;
  const { goalHalfWidth: hw, goalHeight: h, goalDepth: depth } = PITCH;

  const bar = (a: THREE.Vector3, b: THREE.Vector3, r = radius) => {
    const direction = b.clone().sub(a);
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, direction.length(), 16), white);
    mesh.position.copy(a).addScaledVector(direction, 0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
    mesh.castShadow = true;
    group.add(mesh);
  };
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  for (const z of [-hw, hw]) {
    bar(v(0, 0, z), v(0, h, z));
    bar(v(0, h, z), v(depth * 0.6, h, z), radius * 0.5);
    bar(v(depth * 0.6, h, z), v(depth, 0, z), radius * 0.5);
  }
  bar(v(0, h, -hw), v(0, h, hw));
  bar(v(depth * 0.6, h, -hw), v(depth * 0.6, h, hw), radius * 0.5);

  // To'r: chiziqlar to'plami.
  const points: number[] = [];
  const cell = 0.28;
  const quad = (
    a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3,
  ) => {
    const nu = Math.max(1, Math.round(a.distanceTo(b) / cell));
    const nv = Math.max(1, Math.round(a.distanceTo(d) / cell));
    const at = (u: number, w: number) =>
      a.clone().lerp(b, u).lerp(d.clone().lerp(c, u), w);
    for (let i = 0; i <= nu; i++) {
      for (let j = 0; j <= nv; j++) {
        const p = at(i / nu, j / nv);
        if (i < nu) points.push(...p.toArray(), ...at((i + 1) / nu, j / nv).toArray());
        if (j < nv) points.push(...p.toArray(), ...at(i / nu, (j + 1) / nv).toArray());
      }
    }
  };
  const backTop = (z: number) => v(depth * 0.6, h, z);
  const backBottom = (z: number) => v(depth, 0, z);
  quad(v(0, h, -hw), v(0, h, hw), backTop(hw), backTop(-hw)); // tom
  quad(backTop(-hw), backTop(hw), backBottom(hw), backBottom(-hw)); // orqa
  for (const z of [-hw, hw]) quad(v(0, h, z), backTop(z), backBottom(z), v(0, 0, z));

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  const net = new THREE.LineSegments(
    geometry,
    new THREE.LineBasicMaterial({ color: '#eef3ff', transparent: true, opacity: 0.55 }),
  );
  group.add(net);

  const base = Float32Array.from(points);
  const attribute = geometry.getAttribute('position') as THREE.BufferAttribute;
  let strength = 0;
  let age = 0;
  let hit = { z: 0, y: 1 };

  return {
    group,
    ripple(z, y) {
      strength = 1;
      age = 0;
      hit = { z, y };
    },
    update(dt) {
      if (strength <= 0) return;
      age += dt;
      strength = Math.max(0, strength - dt * 0.7);
      for (let i = 0; i < attribute.count; i++) {
        const x = base[i * 3]!;
        const y = base[i * 3 + 1]!;
        const z = base[i * 3 + 2]!;
        const d = Math.hypot(z - hit.z, y - hit.y);
        // Old ramka qimirlamaydi, orqa qism esa to'lqinlanadi.
        const push = (x / depth) * Math.exp(-d * 0.9) * Math.cos(age * 18 - d * 3) * strength * 0.55;
        attribute.setX(i, x + push);
      }
      attribute.needsUpdate = true;
    },
  };
}
