import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import type { Quality } from '../state/types';
import { createEnvironment, createSky, HORIZON_COLOR } from './sky';

export interface SceneOptions {
  fov?: number;
  /** Tor (portret) ekranda gorizontal ko'rish saqlanishi uchun chegara nisbat. */
  minAspect?: number;
  /** Soya xaritasi qamrab oladigan yarim kenglik (metr). */
  shadowExtent: number;
}

/** Yakuniy rang ishlovi: yengil to'yinganlik, kontrast va vinyetka. */
const GradeShader = {
  uniforms: { tDiffuse: { value: null } },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    varying vec2 vUv;
    void main() {
      vec3 color = texture2D(tDiffuse, vUv).rgb;
      float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));
      color = mix(vec3(luma), color, 1.03);
      color = (color - 0.5) * 1.05 + 0.5;
      vec2 d = vUv - 0.5;
      color *= 1.0 - smoothstep(0.18, 0.62, dot(d, d)) * 0.42;
      gl_FragColor = vec4(color, 1.0);
    }
  `,
};

const SUN_OFFSET = new THREE.Vector3(-26, 52, 30);

/** Renderer, kamera, yorug'lik, post-processing va resurslarni tozalash — umumiy asos. */
export class SceneBase {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(40, 1, 0.1, 900);
  readonly renderer: THREE.WebGLRenderer;
  private readonly observer: ResizeObserver;
  private readonly container: HTMLElement;
  private readonly sun = new THREE.DirectionalLight('#fff6e8', 2.3);
  private readonly environment: THREE.WebGLRenderTarget;
  private readonly composer: EffectComposer | null = null;
  private readonly bloom: UnrealBloomPass | null = null;
  private readonly fov: number;
  private readonly minAspect: number;
  private readonly shadowExtent: number;
  private pixelRatio: number;
  private frameAverage = 1 / 60;
  private adaptTimer = 0;

  constructor(container: HTMLElement, quality: Quality, options: SceneOptions) {
    this.container = container;
    this.fov = options.fov ?? 40;
    this.minAspect = options.minAspect ?? 1.5;
    this.shadowExtent = options.shadowExtent;
    const high = quality === 'high';

    // Post-processing yoqilganda silliqlash (MSAA) render target'da bajariladi.
    this.renderer = new THREE.WebGLRenderer({ antialias: !high, powerPreference: 'high-performance' });
    this.pixelRatio = Math.min(window.devicePixelRatio, high ? 1.75 : 1);
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = high;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.domElement.className = 'game-canvas';
    this.renderer.domElement.setAttribute('aria-label', '3D futbol maydoni');
    container.prepend(this.renderer.domElement);

    this.scene.fog = new THREE.Fog(HORIZON_COLOR, 150, 400);
    this.scene.add(createSky());
    this.environment = createEnvironment(this.renderer);
    this.scene.environment = this.environment.texture;
    this.scene.environmentIntensity = 0.45;
    this.addLights(high);

    if (high) {
      const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 2 });
      this.composer = new EffectComposer(this.renderer, target);
      this.bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.5, 0.55, 1.05);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.composer.addPass(this.bloom);
      this.composer.addPass(new OutputPass());
      this.composer.addPass(new ShaderPass(GradeShader));
    }

    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(container);
    this.resize();
  }

  resize(): void {
    const width = this.container.clientWidth || 1;
    const height = this.container.clientHeight || 1;
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(width, height, false);
    this.composer?.setPixelRatio(this.pixelRatio);
    this.composer?.setSize(width, height);
    // Bloom xira effekt — past aniqlikda hisoblash yetarli va ancha arzon.
    this.bloom?.setSize(width * this.pixelRatio * 0.6, height * this.pixelRatio * 0.6);
    const aspect = width / height;
    this.camera.aspect = aspect;
    const half = Math.tan(THREE.MathUtils.degToRad(this.fov / 2));
    const widen = Math.max(1, this.minAspect / aspect);
    this.camera.fov = Math.min(95, THREE.MathUtils.radToDeg(2 * Math.atan(half * widen)));
    this.camera.updateProjectionMatrix();
  }

  /** Soya xaritasini harakat markaziga ko'chiradi (tiniqroq soyalar). */
  focusShadow(x: number, z: number): void {
    // Tekselga yaxlitlash soyalarning "qaynashi"ni kamaytiradi.
    const texel = (this.shadowExtent * 2) / this.sun.shadow.mapSize.x;
    const sx = Math.round(x / texel) * texel;
    const sz = Math.round(z / texel) * texel;
    this.sun.target.position.set(sx, 0, sz);
    this.sun.position.set(sx, 0, sz).add(SUN_OFFSET);
  }

  render(dt: number): void {
    this.adapt(dt);
    if (this.composer) this.composer.render(dt);
    else this.renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    this.observer.disconnect();
    const textures = new Set<THREE.Texture>();
    this.scene.traverse((object) => {
      const mesh = object as Partial<THREE.Mesh>;
      mesh.geometry?.dispose();
      const materials = mesh.material ? [mesh.material].flat() : [];
      for (const material of materials) {
        const map = (material as THREE.MeshBasicMaterial).map;
        if (map) textures.add(map);
        const bump = (material as THREE.MeshStandardMaterial).bumpMap;
        if (bump) textures.add(bump);
        material.dispose();
      }
      if (object instanceof THREE.InstancedMesh) object.dispose();
    });
    for (const texture of textures) texture.dispose();
    this.sun.shadow.dispose();
    this.environment.dispose();
    for (const pass of this.composer?.passes ?? []) pass.dispose();
    this.composer?.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }

  private addLights(shadows: boolean): void {
    this.scene.add(new THREE.HemisphereLight('#b9d2ff', '#1d4a26', 0.95));

    const { sun } = this;
    sun.castShadow = shadows;
    sun.shadow.mapSize.set(1536, 1536);
    const cam = sun.shadow.camera;
    cam.left = cam.bottom = -this.shadowExtent;
    cam.right = cam.top = this.shadowExtent;
    cam.near = 10;
    cam.far = 140;
    sun.shadow.bias = -0.0003;
    sun.shadow.normalBias = 0.02;
    sun.shadow.radius = 2;
    this.scene.add(sun, sun.target);
    this.focusShadow(0, 0);

    // Qarama-qarshi projektorlar: to'ldiruvchi va kontur (rim) yorug'lik.
    const fill = new THREE.DirectionalLight('#a9c4ff', 0.9);
    fill.position.set(40, 30, 20);
    const rim = new THREE.DirectionalLight('#dbe8ff', 1.3);
    rim.position.set(10, 28, -45);
    this.scene.add(fill, rim);
  }

  /** Kadrlar sekinlashsa, avval tiniqlik, keyin bloom kamaytiriladi. */
  private adapt(dt: number): void {
    if (dt <= 0 || dt > 0.2) return;
    this.frameAverage += (dt - this.frameAverage) * 0.04;
    this.adaptTimer += dt;
    if (this.adaptTimer < 4 || this.frameAverage < 1 / 45) return;
    this.adaptTimer = 0;
    if (this.pixelRatio > 1) {
      this.pixelRatio = Math.max(1, this.pixelRatio - 0.25);
      this.resize();
    } else if (this.bloom) {
      this.bloom.enabled = false;
    }
  }
}
