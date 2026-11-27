import * as THREE from 'three';
import type { Quality } from '../state/types';

export interface Lens {
  fov: number;
  /** Tor (portret) ekranda gorizontal ko'rish saqlanishi uchun chegara nisbat. */
  minAspect: number;
}

/** Renderer, kamera, yorug'lik, o'lcham va resurslarni tozalash — umumiy asos. */
export class SceneBase {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(40, 1, 0.1, 600);
  readonly renderer: THREE.WebGLRenderer;
  private readonly observer: ResizeObserver;
  private readonly container: HTMLElement;

  private readonly lens: Lens;

  constructor(
    container: HTMLElement,
    quality: Quality,
    shadowExtent: number,
    lens: Lens = { fov: 40, minAspect: 1.5 },
  ) {
    this.container = container;
    this.lens = lens;
    const high = quality === 'high';
    this.renderer = new THREE.WebGLRenderer({ antialias: high, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, high ? 2 : 1));
    this.renderer.shadowMap.enabled = high;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.domElement.className = 'game-canvas';
    this.renderer.domElement.setAttribute('aria-label', '3D futbol maydoni');
    container.prepend(this.renderer.domElement);

    this.scene.background = new THREE.Color('#071126');
    this.scene.fog = new THREE.Fog('#071126', 130, 320);

    this.scene.add(new THREE.HemisphereLight('#cfe2ff', '#1c3a24', 1.5));
    const sun = new THREE.DirectionalLight('#ffffff', 1.9);
    sun.position.set(-30, 60, 35);
    sun.castShadow = high;
    sun.shadow.mapSize.set(2048, 2048);
    const cam = sun.shadow.camera;
    cam.left = -shadowExtent;
    cam.right = shadowExtent;
    cam.top = shadowExtent;
    cam.bottom = -shadowExtent;
    cam.far = 200;
    sun.shadow.bias = -0.0004;
    this.scene.add(sun);

    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(container);
    this.resize();
  }

  resize(): void {
    const width = this.container.clientWidth || 1;
    const height = this.container.clientHeight || 1;
    this.renderer.setSize(width, height, false);
    const aspect = width / height;
    this.camera.aspect = aspect;
    const half = Math.tan(THREE.MathUtils.degToRad(this.lens.fov / 2));
    const widen = Math.max(1, this.lens.minAspect / aspect);
    this.camera.fov = Math.min(95, THREE.MathUtils.radToDeg(2 * Math.atan(half * widen)));
    this.camera.updateProjectionMatrix();
  }

  render(): void {
    this.renderer.render(this.scene, this.camera);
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
        material.dispose();
      }
    });
    for (const texture of textures) texture.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }
}
