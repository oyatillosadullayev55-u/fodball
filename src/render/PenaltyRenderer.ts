import * as THREE from 'three';
import { clamp, damp } from '../core/math';
import { PITCH } from '../game/match/constants';
import type { PenaltyEngine } from '../game/penalty/PenaltyEngine';
import { MIN_POWER } from '../game/penalty/PenaltyEngine';
import type { Quality } from '../state/types';
import { createBall, createConfetti, createFireworks, createRing, createSparks } from './effects';
import { createGoal } from './goal';
import { createGrassBlades } from './grass';
import { KITS, PlayerFactory } from './playerModel';
import { SceneBase } from './SceneBase';
import { createPitch, createStadium } from './stadium';

const DOTS = 14;

export class PenaltyRenderer {
  private readonly base: SceneBase;
  private readonly game: PenaltyEngine;
  private readonly ball = createBall(1.25);
  private readonly goal = createGoal();
  private readonly confetti = createConfetti(220);
  private readonly fireworks = createFireworks();
  private readonly turf = createSparks({ count: 160, size: 0.035, gravity: 9, drag: 2.5, additive: false });
  private readonly stadium;
  private readonly keeper;
  private readonly shooter;
  private readonly reticle = new THREE.Group();
  private readonly path: THREE.Points;
  private readonly raycaster = new THREE.Raycaster();
  private readonly goalPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  private readonly unsubscribe: () => void;
  private excitement = 0;
  private shake = 0;
  private kickAnim = 0;
  private stride = 0;

  constructor(container: HTMLElement, game: PenaltyEngine, quality: Quality) {
    this.game = game;
    this.base = new SceneBase(container, quality, { fov: 48, minAspect: 1.35, shadowExtent: 13 });
    this.base.focusShadow(0, 4);
    const { scene } = this.base;

    // Maydon va stadion x o'qi bo'ylab qurilgan; darvoza z=0 ga buriladi.
    const world = new THREE.Group();
    this.stadium = createStadium(quality, ['left', 'back', 'front'], 0.4);
    world.add(this.stadium.group, createPitch(quality));
    world.rotation.y = -Math.PI / 2;
    world.position.z = PITCH.halfLength;
    scene.add(world);

    this.goal.group.rotation.y = Math.PI / 2; // lokal +x → dunyo -z
    scene.add(this.goal.group);

    const factory = new PlayerFactory();
    this.keeper = factory.create(KITS.awayKeeper, 1, 1, 'Ter Stegen');
    this.keeper.root.scale.setScalar(1.08);
    this.shooter = factory.create(KITS.home, 9, 2, 'Mbappé');
    this.shooter.root.position.set(-1.25, 0, 7.4);
    this.shooter.root.rotation.y = Math.PI - 0.55;
    scene.add(
      this.keeper.root, this.shooter.root, this.ball.object,
      this.confetti.mesh, this.fireworks.object, this.turf.object,
    );
    if (quality === 'high') {
      scene.add(createGrassBlades({ minX: -11, maxX: 11, minZ: -0.5, maxZ: 11 }, 26_000));
    }

    const inner = createRing('#c8ff4d', 0.17, 0.22, 1.8);
    const outer = createRing('#ffffff', 0.32, 0.345, 1.2);
    for (const ring of [inner, outer]) {
      ring.rotation.x = 0;
      ring.position.set(0, 0, 0);
      (ring.material as THREE.MeshBasicMaterial).depthTest = false;
      ring.renderOrder = 5;
      this.reticle.add(ring);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(DOTS * 3), 3));
    this.path = new THREE.Points(
      geometry,
      new THREE.PointsMaterial({
        color: new THREE.Color('#c8ff4d').multiplyScalar(1.8),
        size: 0.07,
        transparent: true,
        opacity: 0.85,
      }),
    );
    this.path.frustumCulled = false;
    scene.add(this.reticle, this.path);

    this.base.camera.position.set(0, 2.2, 11.2);

    this.unsubscribe = game.on((event) => {
      if (event.type === 'kick') {
        this.kickAnim = 1;
        this.turf.burst({ x: 0, y: 0.05, z: 6.05 }, '#63b548', 40, 1.5, 1, 2.2);
      }
      if (event.type === 'result' && event.result === 'goal') {
        const { x, y } = game.ball.pos;
        // Lokal z darvoza burilishida dunyo x ga teng.
        this.goal.ripple(x, y);
        this.confetti.burst({ x, y: Math.max(1, y), z: 0.4 }, 0.7);
        this.fireworks.launch({ x: 0, y: 13, z: -22 }, 34, 5);
        this.excitement = 1;
        this.shake = 1;
      }
    });
  }

  /** Ekran nuqtasini darvoza tekisligidagi (z = 0) koordinataga aylantiradi. */
  screenToGoal(clientX: number, clientY: number): { x: number; y: number } | null {
    const rect = this.base.renderer.domElement.getBoundingClientRect();
    const pointer = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(pointer, this.base.camera);
    const hit = this.raycaster.ray.intersectPlane(this.goalPlane, new THREE.Vector3());
    return hit ? { x: hit.x, y: hit.y } : null;
  }

  render(dt: number): void {
    const { game } = this;
    this.ball.update(game.ball.pos, game.ball.vel, dt, this.base.camera);

    const { x, dive, dir, high } = game.keeper;
    this.keeper.root.position.set(x, high ? dive * 0.55 : 0, 0.15);
    this.stride += dt * 7;
    const idle = game.phase === 'ready' || game.phase === 'aiming';
    this.keeper.pose({
      stride: this.stride,
      run: idle ? 0.12 : 0,
      kick: 0,
      tackle: 0,
      dive: dive * dir,
      cheer: idle ? 0.3 : 0,
    });

    this.kickAnim = Math.max(0, this.kickAnim - dt * 2.5);
    this.shooter.pose({
      stride: 0, run: 0, kick: this.kickAnim, tackle: 0, dive: 0,
      cheer: game.lastResult === 'goal' ? 1 : 0,
    });

    this.updateAimGuides();

    this.shake = Math.max(0, this.shake - dt * 2);
    const camera = this.base.camera;
    const follow = game.phase === 'flying' || game.phase === 'result';
    const jitter = Math.sin(game.time * 80) * this.shake * 0.08;
    camera.position.x = damp(camera.position.x, follow ? clamp(game.ball.pos.x * 0.18, -1, 1) : 0, 4, dt);
    camera.position.z = damp(camera.position.z, follow ? 10 : 11.2, 3, dt);
    camera.lookAt(camera.position.x * 0.5 + jitter, 1.15, 0);

    this.goal.update(dt);
    this.confetti.update(dt);
    this.fireworks.update(dt);
    this.turf.update(dt);
    this.excitement = Math.max(0, this.excitement - dt * 0.5);
    this.stadium.update(game.time, this.excitement);
    this.base.render(dt);
  }

  dispose(): void {
    this.unsubscribe();
    this.base.dispose();
  }

  private updateAimGuides(): void {
    const { game } = this;
    const aiming = game.phase === 'ready' || game.phase === 'aiming';
    this.reticle.visible = aiming;
    this.path.visible = game.phase === 'aiming';
    if (!aiming) return;
    this.reticle.position.set(game.aim.x, game.aim.y, 0.05);
    const charge = game.phase === 'aiming' ? (game.power - MIN_POWER) / (1 - MIN_POWER) : 0;
    this.reticle.scale.setScalar(1 + charge * 0.35 + Math.sin(game.time * 6) * 0.04);

    // Taxminiy yoy (banan effektisiz).
    const attribute = this.path.geometry.getAttribute('position') as THREE.BufferAttribute;
    const from = game.ball.pos;
    for (let i = 0; i < DOTS; i++) {
      const t = (i + 1) / (DOTS + 1);
      attribute.setXYZ(
        i,
        from.x + (game.aim.x - from.x) * t,
        from.y + (game.aim.y - from.y) * t + Math.sin(t * Math.PI) * 0.35,
        from.z * (1 - t),
      );
    }
    attribute.needsUpdate = true;
  }
}
