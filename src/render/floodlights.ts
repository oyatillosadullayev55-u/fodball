import * as THREE from 'three';
import { OUTPUT_CHUNKS } from './shaders';
import { radialTexture } from './textures';

const COLUMNS = 7;
const ROWS = 4;

/** Ustun, lampalar paneli, yog'du va tumandagi yorug'lik konusi. */
export function createFloodlights(positions: readonly THREE.Vector3[], beams: boolean): THREE.Group {
  const group = new THREE.Group();
  const steel = new THREE.MeshStandardMaterial({ color: '#34476e', roughness: 0.6, metalness: 0.6 });
  const bulb = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 5.4, 6.4), fog: false });
  const glow = new THREE.SpriteMaterial({
    map: radialTexture('rgba(190,215,255,0.85)'),
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    transparent: true,
    opacity: 0.55,
    fog: false,
  });
  const mastGeometry = new THREE.CylinderGeometry(0.35, 0.75, 1, 8);
  const frameGeometry = new THREE.BoxGeometry(COLUMNS * 1.15 + 0.6, ROWS * 1.05 + 0.6, 0.5);
  const bulbGeometry = new THREE.CircleGeometry(0.4, 12);
  const beamMaterial = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: { uColor: { value: new THREE.Color('#8fb4ff') } },
    vertexShader: /* glsl */ `
      varying float vAlong;
      varying vec3 vNormalView;
      varying vec3 vView;
      void main() {
        vAlong = uv.y;
        vec4 view = modelViewMatrix * vec4(position, 1.0);
        vView = -view.xyz;
        vNormalView = normalMatrix * normal;
        gl_Position = projectionMatrix * view;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      varying float vAlong;
      varying vec3 vNormalView;
      varying vec3 vView;
      void main() {
        float facing = min(1.0, abs(dot(normalize(vNormalView), normalize(vView))));
        // MSAA uv'ni chetda manfiy qilishi mumkin; pow(manfiy) = NaN bloom'da butun ekranni qoraytiradi.
        float alpha = pow(clamp(vAlong, 0.0, 1.0), 2.2) * facing * facing * 0.11;
        gl_FragColor = vec4(uColor, alpha);
        ${OUTPUT_CHUNKS}
      }
    `,
  });
  // Konus uchi lampada, kengaygan tomoni +z (lookAt yo'nalishi) bo'ylab.
  const beamGeometry = new THREE.CylinderGeometry(2.4, 13, 46, 24, 1, true)
    .translate(0, -23, 0)
    .rotateX(-Math.PI / 2);

  for (const position of positions) {
    const mast = new THREE.Mesh(mastGeometry, steel);
    mast.scale.y = position.y;
    mast.position.set(position.x, position.y / 2, position.z);

    const head = new THREE.Group();
    head.position.copy(position);
    head.add(new THREE.Mesh(frameGeometry, steel));
    const bulbs = new THREE.InstancedMesh(bulbGeometry, bulb, COLUMNS * ROWS);
    const matrix = new THREE.Matrix4();
    for (let i = 0; i < COLUMNS * ROWS; i++) {
      matrix.setPosition(
        ((i % COLUMNS) - (COLUMNS - 1) / 2) * 1.15,
        (Math.floor(i / COLUMNS) - (ROWS - 1) / 2) * 1.05,
        0.27,
      );
      bulbs.setMatrixAt(i, matrix);
    }
    const halo = new THREE.Sprite(glow);
    halo.scale.set(26, 18, 1);
    halo.position.z = 1.2;
    head.add(bulbs, halo);
    if (beams) head.add(new THREE.Mesh(beamGeometry, beamMaterial));
    head.lookAt(position.x * 0.2, 0, position.z * 0.2);
    group.add(mast, head);
  }
  return group;
}
