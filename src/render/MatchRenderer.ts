import * as THREE from 'three';
import { clamp, damp } from '../core/math';
import { PITCH } from '../game/match/constants';
import type { MatchEngine } from '../game/match/MatchEngine';
import { attackDir, type MatchPlayer } from '../game/match/types';
import type { Quality } from '../state/types';
import { createBall, createConfetti, createFireworks, createRing, createSparks } from './effects';
import { createGoal } from './goal';
import { KITS, PlayerFactory, type PlayerModel } from './playerModel';
import { SceneBase } from './SceneBase';
import { createPitch, createStadium } from './stadium';
import { labelTexture } from './textures';

/** Dvigatel holatini 3D sahnaga aks ettiradi. Holatni o'zgartirmaydi. */
export class MatchRenderer {
  private readonly base: SceneBase;
  private readonly engine: MatchEngine;
  private readonly models: { player: MatchPlayer; model: PlayerModel; heading: number }[];
  private readonly ball = createBall(1.9);
  private readonly confetti = createConfetti();
  private readonly fireworks = createFireworks();
  private readonly turf = createSparks({ count: 240, size: 0.09, gravity: 12, drag: 2.5, additive: false });
  private readonly stadium;
  private readonly goals = [createGoal(), createGoal()] as const;
  private readonly controlledRing = createRing('#c8ff4d', 0.58, 0.74, 1.8);
  private readonly targetRing = createRing('#4d9cff', 0.52, 0.62, 2);
  private readonly ballRing = createRing('#ffffff', 0.2, 0.28);
  private readonly arrow: THREE.Mesh;
  private readonly label: THREE.Sprite;
  private readonly labels = new Map<string, THREE.CanvasTexture>();
  private readonly focus = new THREE.Vector3();
  private readonly lookAt = new THREE.Vector3();
  private celebration = 0;
  private wasCelebrating = false;
  private excitement = 0;
  private shake = 0;
  private readonly unsubscribe: () => void;

  constructor(container: HTMLElement, engine: MatchEngine, quality: Quality) {
    this.engine = engine;
    this.base = new SceneBase(container, quality, { shadowExtent: 44 });
    // O‘yin boshida kamera yuqoridan pastga "uchib" keladi.
    this.base.camera.position.set(0, 62, 90);
    const { scene } = this.base;

    this.stadium = createStadium(quality, ['back', 'left', 'right']);
    scene.add(this.stadium.group, createPitch(quality));

    this.goals.forEach((goal, i) => {
      const side = i === 0 ? 1 : -1;
      goal.group.position.x = side * PITCH.halfLength;
      goal.group.rotation.y = side > 0 ? 0 : Math.PI;
      scene.add(goal.group);
    });

    const factory = new PlayerFactory();
    this.models = engine.players.map((player) => {
      const kit =
        player.team === 0
          ? player.isKeeper ? KITS.homeKeeper : KITS.home
          : player.isKeeper ? KITS.awayKeeper : KITS.away;
      const model = factory.create(kit, player.info.number, player.index + player.team * 5, player.info.name);
      // Uzoq kamerada yaxshi ko'rinishi uchun biroz kattaroq.
      model.root.scale.setScalar(1.34);
      scene.add(model.root);
      return { player, model, heading: player.facing };
    });

    this.arrow = new THREE.Mesh(
      new THREE.ConeGeometry(0.28, 0.55, 4),
      new THREE.MeshBasicMaterial({ color: '#c8ff4d' }),
    );
    this.arrow.rotation.x = Math.PI;
    this.label = new THREE.Sprite(new THREE.SpriteMaterial({ depthTest: false, transparent: true }));
    this.label.scale.set(5.4, 1.01, 1);
    this.label.renderOrder = 10;

    scene.add(
      this.ball.object, this.confetti.mesh, this.fireworks.object, this.turf.object, this.controlledRing,
      this.targetRing, this.ballRing, this.arrow, this.label,
    );

    this.unsubscribe = engine.on((event) => {
      if (event.type === 'kick' || (event.type === 'tackle' && event.success)) {
        const power = event.type === 'kick' ? event.strength : 0.6;
        this.turf.burst({ ...engine.ball.pos, y: 0.08 }, '#5fae45', Math.round(8 + power * 26), 2.4, 1, 3);
      }
      if (event.type !== 'goal') return;
      const { x, y, z } = engine.ball.pos;
      const side = x > 0 ? 0 : 1;
      this.goals[side].ripple(side === 0 ? z : -z, y);
      this.confetti.burst({ x: x - Math.sign(x) * 2, y: 2, z }, 1.3);
      this.fireworks.launch({ x: Math.sign(x) * 30, y: 14, z: -36 }, 46);
      this.excitement = 1;
      this.shake = 1;
    });
  }

  render(dt: number): void {
    const { engine } = this;
    const cheering = engine.phase === 'goal' ? engine.lastGoal : null;

    for (const entry of this.models) {
      const { player, model } = entry;
      const speed = Math.hypot(player.vel.x, player.vel.z);
      model.root.position.set(player.pos.x, 0, player.pos.z);
      // Burilish silliq: eng qisqa yoy bo'yicha.
      const delta = Math.atan2(
        Math.sin(player.facing - entry.heading),
        Math.cos(player.facing - entry.heading),
      );
      entry.heading += delta * (1 - Math.exp(-16 * dt));
      model.root.rotation.y = entry.heading;

      const diving = player.diveTimer > 0 ? Math.sin((1 - player.diveTimer / 0.9) * Math.PI) : 0;
      // diveDir dunyo z o'qida; modelning lokal "yon" o'qiga o'tkaziladi.
      const localSide = -Math.sin(entry.heading) * player.diveDir;
      model.pose({
        stride: player.stride,
        run: clamp(speed / 6.5, 0, 1),
        kick: clamp(player.kickTimer / 0.35, 0, 1),
        tackle: clamp(player.tackleTimer / 0.25, 0, 1),
        dive: diving * (Math.sign(localSide) || 0),
        cheer: cheering && !cheering.ownGoal && cheering.team === player.team ? 1 : 0,
      });
    }

    this.ball.update(engine.ball.pos, engine.ball.vel, dt, this.base.camera);
    this.updateMarkers();
    this.updateCamera(dt);
    for (const goal of this.goals) goal.update(dt);
    this.confetti.update(dt);
    this.fireworks.update(dt);
    this.turf.update(dt);
    this.excitement = Math.max(0, this.excitement - dt * 0.3);
    this.stadium.update(engine.time, this.excitement);
    this.base.render(dt);
  }

  dispose(): void {
    this.unsubscribe();
    for (const texture of this.labels.values()) texture.dispose();
    this.base.dispose();
  }

  private updateMarkers(): void {
    const { engine } = this;
    const live = engine.phase === 'playing' || engine.phase === 'kickoff';
    const me = engine.controlled;
    this.controlledRing.visible = this.arrow.visible = this.label.visible = live;
    this.controlledRing.position.set(me.pos.x, 0.03, me.pos.z);
    this.controlledRing.scale.setScalar(1 + Math.sin(engine.time * 6) * 0.07);
    this.arrow.position.set(me.pos.x, 2.75 + Math.sin(engine.time * 5) * 0.12, me.pos.z);
    this.label.position.set(me.pos.x, 3.5, me.pos.z);

    let texture = this.labels.get(me.info.id);
    if (!texture) {
      texture = labelTexture(me.info.name);
      this.labels.set(me.info.id, texture);
    }
    const material = this.label.material;
    if (material.map !== texture) {
      material.map = texture;
      material.needsUpdate = true;
    }

    const target = engine.passTarget;
    this.targetRing.visible = live && target !== null;
    if (target) this.targetRing.position.set(target.pos.x, 0.035, target.pos.z);

    // Havodagi to'pning yerdagi soyasi — qayerga tushishini ko'rsatadi.
    this.ballRing.visible = engine.ball.pos.y > 0.8 && !engine.owner;
    this.ballRing.position.set(engine.ball.pos.x, 0.025, engine.ball.pos.z);
  }

  /** O‘yin paytida translyatsiya kamerasi, goldan keyin muallif atrofida aylanadi. */
  private updateCamera(dt: number): void {
    const { engine, focus, lookAt } = this;
    const { pos } = engine.ball;
    focus.x = damp(focus.x, clamp(pos.x, -40, 40), 3.2, dt);
    focus.z = damp(focus.z, clamp(pos.z * 0.6, -16, 18), 2.6, dt);
    this.shake = Math.max(0, this.shake - dt * 1.8);
    const jitter = Math.sin(engine.time * 70) * this.shake * 0.3;
    const camera = this.base.camera;
    const goal = engine.phase === 'goal' ? engine.lastGoal : null;
    this.celebration = goal ? this.celebration + dt : 0;

    // Avval to‘r silkinishi ko‘rsatiladi, keyin aylanuvchi bayram kamerasi.
    if (goal && this.celebration > 0.9) {
      const hero =
        engine.players.find((p) => p.info.name === goal.scorer && p.team === goal.team) ??
        engine.controlled;
      const angle = -attackDir(goal.team) * (0.95 - (this.celebration - 0.9) * 0.4);
      camera.position.x = damp(camera.position.x, hero.pos.x + Math.sin(angle) * 11, 3.5, dt);
      camera.position.y = damp(camera.position.y, 3.6, 3.5, dt);
      camera.position.z = damp(camera.position.z, hero.pos.z + Math.cos(angle) * 11, 3.5, dt);
      lookAt.x = damp(lookAt.x, hero.pos.x, 6, dt);
      lookAt.y = damp(lookAt.y, 1.5, 6, dt);
      lookAt.z = damp(lookAt.z, hero.pos.z, 6, dt);
      this.wasCelebrating = true;
    } else {
      const zoom = goal ? 0.72 : 1;
      const x = focus.x * 0.88 + jitter;
      const y = 21 * zoom;
      const z = focus.z + 37 * zoom;
      if (this.wasCelebrating) {
        // Bayramdan qaytishda uzun uchish o‘rniga montaj "kesish".
        this.wasCelebrating = false;
        focus.set(pos.x, 0, pos.z * 0.6);
        camera.position.set(pos.x * 0.88, y, focus.z + 37);
      } else {
        camera.position.x = damp(camera.position.x, x, 5, dt);
        camera.position.y = damp(camera.position.y, y, 2.4, dt);
        camera.position.z = damp(camera.position.z, z, 2.8, dt);
      }
      lookAt.set(focus.x + jitter, 0, focus.z - 5);
    }
    camera.lookAt(lookAt);
    this.base.focusShadow(lookAt.x, lookAt.z);
  }
}
