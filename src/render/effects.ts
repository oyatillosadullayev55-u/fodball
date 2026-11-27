import * as THREE from 'three';
import { ballTexture } from './textures';
import { BALL } from '../game/match/constants';
import type { Vec3 } from '../core/math';

/** To'p: tezlikka qarab aylanadi; ko'rinishi uchun radius biroz kattalashtiriladi. */
export function createBall(scale: number) {
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(BALL.radius * scale, 24, 18),
    new THREE.MeshLambertMaterial({ map: ballTexture(), emissive: '#222222' }),
  );
  mesh.castShadow = true;
  const axis = new THREE.Vector3();
  const lift = BALL.radius * (scale - 1);
  return {
    mesh,
    update(pos: Vec3, vel: Vec3, dt: number): void {
      mesh.position.set(pos.x, pos.y + lift, pos.z);
      const speed = Math.hypot(vel.x, vel.z);
      if (speed < 0.05) return;
      axis.set(vel.z, 0, -vel.x).normalize();
      mesh.rotateOnWorldAxis(axis, (speed / (BALL.radius * scale)) * dt * 0.6);
    },
  };
}

const CONFETTI_COLORS = ['#c8ff4d', '#ffc542', '#4d7cff', '#ffffff', '#ff4d5e'];

export function createConfetti(count = 220) {
  const mesh = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(0.22, 0.12),
    new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }),
    count,
  );
  mesh.frustumCulled = false;
  const parts = Array.from({ length: count }, () => ({
    pos: new THREE.Vector3(),
    vel: new THREE.Vector3(),
    spin: Math.random() * 10,
    life: 0,
  }));
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  for (let i = 0; i < count; i++) {
    mesh.setColorAt(i, color.set(CONFETTI_COLORS[i % CONFETTI_COLORS.length]!));
  }
  mesh.visible = false;

  return {
    mesh,
    burst(at: Vec3, spread = 1): void {
      for (const p of parts) {
        const angle = Math.random() * Math.PI * 2;
        const speed = (1 + Math.random() * 5) * spread;
        p.pos.set(at.x, at.y, at.z);
        p.vel.set(Math.cos(angle) * speed, (3 + Math.random() * 6) * spread, Math.sin(angle) * speed);
        p.life = 1.2 + Math.random();
      }
      mesh.visible = true;
    },
    update(dt: number): void {
      if (!mesh.visible) return;
      let alive = false;
      parts.forEach((p, i) => {
        p.life -= dt * 0.7;
        if (p.life > 0) {
          alive = true;
          p.vel.multiplyScalar(Math.exp(-1.1 * dt));
          p.vel.y -= 5.5 * dt;
          p.pos.addScaledVector(p.vel, dt);
          p.pos.y = Math.max(0.05, p.pos.y);
          p.spin += dt * 9;
        }
        dummy.position.copy(p.pos);
        dummy.rotation.set(p.spin, p.spin * 0.7, 0);
        dummy.scale.setScalar(Math.max(0, Math.min(1, p.life)));
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
      mesh.visible = alive;
    },
  };
}

/** Yerga yotqizilgan halqa (tanlangan o'yinchi belgisi). */
export function createRing(color: string, inner: number, outer: number): THREE.Mesh {
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(inner, outer, 32),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, side: THREE.DoubleSide }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.03;
  return ring;
}
