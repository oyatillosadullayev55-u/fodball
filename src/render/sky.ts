import * as THREE from 'three';
import { HASH, OUTPUT_CHUNKS } from './shaders';

export const HORIZON_COLOR = '#152a57';

/** Tungi osmon: gradient, ufqdagi shahar yog'dusi va yulduzlar. */
export function createSky(): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(420, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uHorizon: { value: new THREE.Color(HORIZON_COLOR) },
        uZenith: { value: new THREE.Color('#02040f') },
        uGlow: { value: new THREE.Color('#3b5fb0') },
      },
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uHorizon;
        uniform vec3 uZenith;
        uniform vec3 uGlow;
        varying vec3 vDir;
        ${HASH}
        void main() {
          vec3 d = normalize(vDir);
          float h = clamp(d.y, 0.0, 1.0);
          vec3 color = mix(uHorizon, uZenith, pow(h, 0.45));
          color += uGlow * pow(1.0 - h, 9.0) * 0.55;
          vec3 cell = floor(d * 260.0);
          float star = step(0.9965, hash(cell)) * smoothstep(0.08, 0.4, d.y);
          color += vec3(star * (0.35 + hash(cell + 7.0)));
          gl_FragColor = vec4(color, 1.0);
          ${OUTPUT_CHUNKS}
        }
      `,
    }),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;
  return mesh;
}

/** PBR materiallar uchun muhit aksi: tungi stadion va to'rtta projektor. */
export function createEnvironment(renderer: THREE.WebGLRenderer): THREE.WebGLRenderTarget {
  const scene = new THREE.Scene();
  const shell = new THREE.Mesh(
    new THREE.SphereGeometry(50, 16, 8),
    new THREE.MeshBasicMaterial({ color: '#1b2f5c', side: THREE.BackSide }),
  );
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(45, 24),
    new THREE.MeshBasicMaterial({ color: '#1f5a2c' }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -6;
  scene.add(shell, ground);
  const lamp = new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 9.5, 11) });
  const geometry = new THREE.PlaneGeometry(9, 5);
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) {
      const panel = new THREE.Mesh(geometry, lamp);
      panel.position.set(x * 26, 20, z * 26);
      panel.lookAt(0, 0, 0);
      scene.add(panel);
    }
  }
  const generator = new THREE.PMREMGenerator(renderer);
  const target = generator.fromScene(scene, 0.04);
  generator.dispose();
  scene.traverse((object) => {
    const mesh = object as Partial<THREE.Mesh>;
    mesh.geometry?.dispose();
    if (mesh.material) [mesh.material].flat().forEach((m) => m.dispose());
  });
  return target;
}
