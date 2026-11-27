import * as THREE from 'three';
import type { Vec3 } from '../core/math';
import { BALL } from '../game/match/constants';
import { OUTPUT_CHUNKS } from './shaders';
import { ballTexture, radialTexture } from './textures';

const TRAIL = 22;

/** To'p: aylanish, yerdagi soya va tez zarbadagi yorug' iz. */
export function createBall(scale: number) {
  const radius = BALL.radius * scale;
  const lift = BALL.radius * (scale - 1);
  const group = new THREE.Group();

  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(radius, 36, 24),
    new THREE.MeshStandardMaterial({ map: ballTexture(), roughness: 0.38, metalness: 0.05, emissive: '#151515' }),
  );
  mesh.castShadow = true;

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(radius * 4.6, radius * 4.6).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: radialTexture('rgba(0,0,0,0.7)'), transparent: true, depthWrite: false }),
  );
  shadow.renderOrder = 1;

  const history = Array.from({ length: TRAIL }, () => new THREE.Vector3());
  const positions = new Float32Array(TRAIL * 6);
  const colors = new Float32Array(TRAIL * 6);
  const index: number[] = [];
  for (let i = 0; i < TRAIL - 1; i++) {
    const a = i * 2;
    index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.setIndex(index);
  const trail = new THREE.Mesh(
    geometry,
    new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  trail.frustumCulled = false;
  group.add(mesh, shadow, trail);

  const axis = new THREE.Vector3();
  const along = new THREE.Vector3();
  const side = new THREE.Vector3();
  const toCamera = new THREE.Vector3();
  let glow = 0;
  let started = false;
  let clock = 0;

  return {
    object: group,
    update(pos: Vec3, vel: Vec3, dt: number, camera: THREE.Camera): void {
      mesh.position.set(pos.x, pos.y + lift, pos.z);
      const flat = Math.hypot(vel.x, vel.z);
      if (flat > 0.05) {
        axis.set(vel.z, 0, -vel.x).normalize();
        mesh.rotateOnWorldAxis(axis, (flat / radius) * dt * 0.6);
      }
      const height = Math.max(0, pos.y - BALL.radius);
      shadow.position.set(pos.x, 0.016, pos.z);
      shadow.scale.setScalar(1 + height * 0.35);
      shadow.material.opacity = 1 / (1 + height * 0.8);

      if (!started || history[0]!.distanceTo(mesh.position) > 6) {
        // Teleport (restart) paytida iz cho'zilib ketmasin.
        history.forEach((p) => p.copy(mesh.position));
        started = true;
      }
      clock += dt;
      if (clock > 1 / 75) {
        clock = 0;
        history.pop();
        history.unshift(mesh.position.clone());
      }
      history[0]!.copy(mesh.position);
      const speed = Math.hypot(vel.x, vel.y, vel.z);
      glow += ((speed > 15 ? Math.min(1, (speed - 15) / 10) : 0) - glow) * Math.min(1, dt * 10);
      trail.visible = glow > 0.02;
      if (!trail.visible) return;
      for (let i = 0; i < TRAIL; i++) {
        const p = history[i]!;
        along.subVectors(history[Math.max(0, i - 1)]!, history[Math.min(TRAIL - 1, i + 1)]!);
        toCamera.subVectors(camera.position, p);
        side.crossVectors(along, toCamera).normalize();
        const fade = 1 - i / (TRAIL - 1);
        const width = radius * 0.85 * fade;
        for (let k = 0; k < 2; k++) {
          const sign = k === 0 ? 1 : -1;
          const o = (i * 2 + k) * 3;
          positions[o] = p.x + side.x * width * sign;
          positions[o + 1] = p.y + side.y * width * sign;
          positions[o + 2] = p.z + side.z * width * sign;
          const power = fade * fade * glow;
          colors[o] = 0.9 * power;
          colors[o + 1] = 1.15 * power;
          colors[o + 2] = 0.75 * power;
        }
      }
      geometry.attributes['position']!.needsUpdate = true;
      geometry.attributes['color']!.needsUpdate = true;
    },
  };
}

const CONFETTI_COLORS = ['#c8ff4d', '#ffc542', '#4d7cff', '#ffffff', '#ff4d5e'];

export function createConfetti(count = 320) {
  const mesh = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(0.2, 0.11),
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
    mesh.setColorAt(i, color.set(CONFETTI_COLORS[i % CONFETTI_COLORS.length]!).multiplyScalar(1.15));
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

interface SparkOptions {
  count: number;
  size: number;
  gravity: number;
  drag: number;
  additive: boolean;
}

/** Umumiy zarrachalar: fireworks uchun porlovchi, zarbada maysa sachrashi uchun oddiy. */
export function createSparks({ count, size, gravity, drag, additive }: SparkOptions) {
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const lives = new Float32Array(count);
  const velocity = new Float32Array(count * 3);
  const tint = new Float32Array(count * 3);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute('aLife', new THREE.BufferAttribute(lives, 1));
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: { uSize: { value: size } },
    vertexShader: /* glsl */ `
      attribute vec3 color;
      attribute float aLife;
      uniform float uSize;
      varying vec3 vColor;
      varying float vLife;
      void main() {
        vColor = color;
        vLife = clamp(aLife, 0.0, 1.0);
        vec4 view = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = step(0.001, vLife) * clamp(uSize * 600.0 / -view.z, 1.0, 40.0);
        gl_Position = projectionMatrix * view;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying float vLife;
      void main() {
        float a = (1.0 - smoothstep(0.15, 0.5, length(gl_PointCoord - 0.5))) * vLife;
        if (a < 0.01) discard;
        gl_FragColor = vec4(vColor, a);
        ${OUTPUT_CHUNKS}
      }
    `,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.visible = false;
  let cursor = 0;
  const color = new THREE.Color();

  return {
    object: points,
    burst(at: Vec3, hex: string, amount: number, speed: number, brightness = 1, upward = 0): void {
      color.set(hex).multiplyScalar(brightness);
      for (let n = 0; n < amount; n++) {
        const i = cursor;
        cursor = (cursor + 1) % count;
        // Sferada tekis taqsimlangan yo'nalish.
        const y = Math.random() * 2 - 1;
        const a = Math.random() * Math.PI * 2;
        const r = Math.sqrt(1 - y * y);
        const s = speed * (0.55 + Math.random() * 0.45);
        positions.set([at.x, at.y, at.z], i * 3);
        velocity.set([Math.cos(a) * r * s, y * s + upward * Math.random(), Math.sin(a) * r * s], i * 3);
        color.toArray(tint, i * 3);
        lives[i] = 1 + Math.random() * 0.5;
      }
      points.visible = true;
    },
    update(dt: number): void {
      if (!points.visible) return;
      let alive = false;
      const damping = Math.exp(-drag * dt);
      for (let i = 0; i < count; i++) {
        if (lives[i]! <= 0) continue;
        alive = true;
        lives[i] = lives[i]! - dt * 0.75;
        const o = i * 3;
        velocity[o] = velocity[o]! * damping;
        velocity[o + 1] = velocity[o + 1]! * damping - gravity * dt;
        velocity[o + 2] = velocity[o + 2]! * damping;
        for (let k = 0; k < 3; k++) {
          positions[o + k] = positions[o + k]! + velocity[o + k]! * dt;
          colors[o + k] = tint[o + k]!;
        }
        positions[o + 1] = Math.max(0.02, positions[o + 1]!);
      }
      for (const name of ['position', 'color', 'aLife']) geometry.attributes[name]!.needsUpdate = true;
      points.visible = alive;
    },
  };
}

/** Gol ortidan stadion ustida ketma-ket otiladigan mushakbozlik. */
export function createFireworks() {
  const sparks = createSparks({ count: 1400, size: 0.55, gravity: 6, drag: 1.5, additive: true });
  const queue: { delay: number; at: Vec3; color: string }[] = [];
  return {
    object: sparks.object,
    launch(centre: Vec3, spread: number, shots = 7): void {
      for (let i = 0; i < shots; i++) {
        queue.push({
          delay: i * 0.32,
          at: {
            x: centre.x + (Math.random() - 0.5) * spread,
            y: centre.y + Math.random() * 6,
            z: centre.z + (Math.random() - 0.5) * spread * 0.3,
          },
          color: CONFETTI_COLORS[i % CONFETTI_COLORS.length]!,
        });
      }
    },
    update(dt: number): void {
      for (let i = queue.length - 1; i >= 0; i--) {
        const shot = queue[i]!;
        shot.delay -= dt;
        if (shot.delay > 0) continue;
        sparks.burst(shot.at, shot.color, 180, 13, 3);
        queue.splice(i, 1);
      }
      sparks.update(dt);
    },
  };
}

/** Yerga yotqizilgan halqa (tanlangan o'yinchi belgisi). `glow` > 1 — porlaydi. */
export function createRing(color: string, inner: number, outer: number, glow = 1): THREE.Mesh {
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(inner, outer, 48),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(color).multiplyScalar(glow),
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.03;
  ring.renderOrder = 2;
  return ring;
}
