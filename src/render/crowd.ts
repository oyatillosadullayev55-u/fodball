/**
 * Tomoshabinlar, kamera chaqnashlari va bayroqlar. Animatsiya to'liq GPU'da:
 * CPU har kadrda faqat ikkita uniform yozadi.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Rng } from '../core/rng';
import { pick } from '../core/rng';
import { HORIZON_COLOR } from './sky';
import { HASH, OUTPUT_CHUNKS } from './shaders';

export interface Seat {
  position: THREE.Vector3;
  yaw: number;
}

export interface Animated {
  object: THREE.Object3D;
  update(time: number, excitement: number): void;
}

const SHIRTS = ['#f4f6ff', '#f4f6ff', '#e23e57', '#2f6bff', '#a51f3a', '#ffc542', '#8794b4', '#26345c', '#c8ff4d'];
const SKINS = ['#e2b48f', '#c08a63', '#8a5c40', '#5e3d2c'];

/** Bitta muxlis modeli. `aPart`: 0 — tana, 1 — bosh, 2 — qo'l. */
function personGeometry(): THREE.BufferGeometry {
  const part = (geometry: THREE.BufferGeometry, id: number) => {
    const flat = geometry.index ? geometry.toNonIndexed() : geometry;
    const count = flat.getAttribute('position').count;
    flat.setAttribute('aPart', new THREE.Float32BufferAttribute(new Float32Array(count).fill(id), 1));
    return flat;
  };
  return mergeGeometries([
    // Uzoqdan ko‘rinadi: har bir muxlisga atigi bir necha o‘n uchburchak.
    part(new THREE.CylinderGeometry(0.15, 0.21, 0.52, 6, 1, true).translate(0, 0.27, 0), 0),
    part(new THREE.IcosahedronGeometry(0.14, 0).translate(0, 0.66, 0), 1),
    part(new THREE.PlaneGeometry(0.08, 0.34).translate(-0.23, 0.34, 0.1), 2),
    part(new THREE.PlaneGeometry(0.08, 0.34).translate(0.23, 0.34, 0.1), 2),
  ]);
}

export function createCrowd(seats: readonly Seat[], rng: Rng): Animated {
  const geometry = personGeometry();
  const shirts = new Float32Array(seats.length * 3);
  const skins = new Float32Array(seats.length * 3);
  const phases = new Float32Array(seats.length);
  const color = new THREE.Color();
  const material = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uExcite: { value: 0 },
      uFog: { value: new THREE.Color(HORIZON_COLOR) },
    },
    vertexShader: /* glsl */ `
      attribute float aPart;
      attribute vec3 aShirt;
      attribute vec3 aSkin;
      attribute float aPhase;
      uniform float uTime;
      uniform float uExcite;
      varying vec3 vColor;
      varying float vDepth;
      void main() {
        vec3 p = position;
        // Gol paytida qo'llar ko'tariladi va tribuna sakraydi.
        float raise = uExcite * step(1.8, aPhase);
        if (aPart > 1.5) p.y = mix(p.y, 1.1 - p.y, raise);
        p.y += sin(uTime * 1.8 + aPhase * 3.0) * 0.025;
        p.y += max(0.0, sin(uTime * 10.0 + aPhase)) * 0.5 * uExcite;
        vec3 n = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
        float shade = 0.5 + 0.5 * max(0.0, dot(n, normalize(vec3(0.25, 0.8, 0.5))));
        vec3 base = (aPart > 0.5 && aPart < 1.5) ? aSkin : aShirt;
        // O'rindiq pastki qismi qorong'iroq — chuqurlik hissi.
        vColor = base * shade * mix(0.55, 1.0, smoothstep(0.0, 0.5, position.y));
        vec4 view = modelViewMatrix * instanceMatrix * vec4(p, 1.0);
        vDepth = -view.z;
        gl_Position = projectionMatrix * view;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uFog;
      uniform float uExcite;
      varying vec3 vColor;
      varying float vDepth;
      void main() {
        vec3 color = vColor * (1.0 + uExcite * 0.45);
        color = mix(color, uFog, smoothstep(150.0, 400.0, vDepth));
        gl_FragColor = vec4(color, 1.0);
        ${OUTPUT_CHUNKS}
      }
    `,
  });

  const mesh = new THREE.InstancedMesh(geometry, material, seats.length);
  const dummy = new THREE.Object3D();
  seats.forEach((seat, i) => {
    dummy.position.copy(seat.position);
    dummy.rotation.y = seat.yaw + (rng() - 0.5) * 0.4;
    dummy.scale.setScalar(0.92 + rng() * 0.22);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    color.set(pick(SHIRTS, rng)).multiplyScalar(0.35 + rng() * 0.4).toArray(shirts, i * 3);
    color.set(pick(SKINS, rng)).multiplyScalar(0.5 + rng() * 0.3).toArray(skins, i * 3);
    phases[i] = rng() * Math.PI * 2;
  });
  geometry.setAttribute('aShirt', new THREE.InstancedBufferAttribute(shirts, 3));
  geometry.setAttribute('aSkin', new THREE.InstancedBufferAttribute(skins, 3));
  geometry.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phases, 1));
  mesh.frustumCulled = false;

  return {
    object: mesh,
    update(time, excitement) {
      material.uniforms['uTime']!.value = time;
      material.uniforms['uExcite']!.value = excitement;
    },
  };
}

/** Tribunadagi telefon/kamera chaqnashlari (bloom bilan porlaydi). */
export function createFlashes(seats: readonly Seat[], count: number, rng: Rng): Animated {
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const seat = pick(seats, rng);
    positions.set([seat.position.x, seat.position.y + 0.75, seat.position.z], i * 3);
    seeds[i] = rng() * 100;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uExcite: { value: 0 } },
    vertexShader: /* glsl */ `
      attribute float aSeed;
      uniform float uTime;
      uniform float uExcite;
      varying float vOn;
      ${HASH}
      void main() {
        float tick = floor(uTime * 9.0 + aSeed);
        vOn = step(0.992 - uExcite * 0.08, hash(vec3(tick, aSeed, 1.0)));
        vec4 view = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = vOn * clamp(520.0 / -view.z, 3.0, 22.0);
        gl_Position = projectionMatrix * view;
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vOn;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float a = (1.0 - smoothstep(0.0, 0.5, d)) * vOn;
        gl_FragColor = vec4(vec3(3.2, 3.4, 4.0) * a, a);
        ${OUTPUT_CHUNKS}
      }
    `,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  return {
    object: points,
    update(time, excitement) {
      material.uniforms['uTime']!.value = time;
      material.uniforms['uExcite']!.value = excitement;
    },
  };
}

/** Shamolda hilpiraydigan ikki rangli bayroq. */
export function createFlag(
  width: number,
  height: number,
  first: string,
  second: string,
  phase: number,
): Animated {
  const geometry = new THREE.PlaneGeometry(width, height, 18, 6).translate(width / 2, 0, 0);
  const material = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uA: { value: new THREE.Color(first) },
      uB: { value: new THREE.Color(second) },
      uPhase: { value: phase },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uPhase;
      varying vec2 vUv;
      varying float vWave;
      void main() {
        vUv = uv;
        vec3 p = position;
        float wave = sin(uv.x * 8.0 - uTime * 6.0 + uPhase);
        p.z += wave * 0.16 * uv.x * ${width.toFixed(2)} * 0.5;
        p.y += sin(uv.x * 4.0 - uTime * 4.0 + uPhase) * 0.06 * uv.x;
        vWave = wave * uv.x;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uA;
      uniform vec3 uB;
      varying vec2 vUv;
      varying float vWave;
      void main() {
        vec3 color = mod(floor(vUv.x * 4.0), 2.0) < 0.5 ? uA : uB;
        gl_FragColor = vec4(color * (0.72 + vWave * 0.25), 1.0);
        ${OUTPUT_CHUNKS}
      }
    `,
  });
  const mesh = new THREE.Mesh(geometry, material);
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.04, 0.04, height + 1.6, 6).translate(0, -0.8, 0),
    new THREE.MeshBasicMaterial({ color: '#9aa6c4' }),
  );
  mesh.add(pole);
  return {
    object: mesh,
    update(time) {
      material.uniforms['uTime']!.value = time;
    },
  };
}
