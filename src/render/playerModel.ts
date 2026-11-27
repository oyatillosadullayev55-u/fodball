import * as THREE from 'three';
import { shirtNumberTexture } from './textures';

export interface Kit {
  shirt: string;
  shorts: string;
  socks: string;
  number: string;
}

export const KITS = {
  home: { shirt: '#f4f6ff', shorts: '#e8ecfa', socks: '#f4f6ff', number: '#11204a' },
  homeKeeper: { shirt: '#c8ff4d', shorts: '#26331a', socks: '#c8ff4d', number: '#14210a' },
  away: { shirt: '#a51f3a', shorts: '#0b3f87', socks: '#0b3f87', number: '#ffd94d' },
  awayKeeper: { shirt: '#ffb020', shorts: '#2b2112', socks: '#ffb020', number: '#241a02' },
} satisfies Record<string, Kit>;

const SKIN = ['#f1c7a3', '#d9a273', '#a8704a', '#6f4630'];
const HAIR = ['#17100b', '#3a2616', '#0c0c0e', '#8a5a2b'];

export interface Pose {
  /** Yugurish fazasi. */
  stride: number;
  /** 0..1 — qadam kengligi (tezlikdan). */
  run: number;
  /** 0..1 — zarba harakati qoldig'i. */
  kick: number;
  /** 0..1 — sirpanib tackle qilish. */
  tackle: number;
  /** -1..1 — darvozabon sakrashi (o'ziga nisbatan yon tomon). */
  dive: number;
  /** Gol bayrami: qo'llar yuqorida. */
  cheer: number;
}

/** Barcha o'yinchilar baham ko'radigan geometriyalar. */
function createGeometries() {
  // Bo'g'im tepada bo'lishi uchun qo'l-oyoqlar pastga suriladi.
  const limb = (radius: number, length: number) => {
    const g = new THREE.CapsuleGeometry(radius, length, 3, 8);
    g.translate(0, -length / 2 - radius * 0.4, 0);
    return g;
  };
  return {
    torso: new THREE.CapsuleGeometry(0.23, 0.34, 4, 10),
    hips: new THREE.CylinderGeometry(0.2, 0.22, 0.24, 10),
    head: new THREE.SphereGeometry(0.155, 14, 10),
    hair: new THREE.SphereGeometry(0.163, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.52),
    thigh: limb(0.095, 0.26),
    shin: limb(0.072, 0.28),
    boot: new THREE.BoxGeometry(0.13, 0.09, 0.26),
    sleeve: limb(0.078, 0.14),
    arm: limb(0.055, 0.24),
    number: new THREE.PlaneGeometry(0.3, 0.3),
  };
}

export class PlayerFactory {
  private readonly geometry = createGeometries();
  private readonly materials = new Map<string, THREE.MeshLambertMaterial>();

  private material(color: string): THREE.MeshLambertMaterial {
    let material = this.materials.get(color);
    if (!material) {
      material = new THREE.MeshLambertMaterial({ color });
      this.materials.set(color, material);
    }
    return material;
  }

  create(kit: Kit, shirtNumber: number, variant: number): PlayerModel {
    const g = this.geometry;
    const root = new THREE.Group();
    const body = new THREE.Group();
    body.position.y = 0.88;
    root.add(body);

    const add = (
      parent: THREE.Object3D,
      geometry: THREE.BufferGeometry,
      color: string,
      x = 0,
      y = 0,
      z = 0,
    ) => {
      const mesh = new THREE.Mesh(geometry, this.material(color));
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      parent.add(mesh);
      return mesh;
    };
    const skin = SKIN[variant % SKIN.length]!;

    add(body, g.hips, kit.shorts, 0, 0.02);
    add(body, g.torso, kit.shirt, 0, 0.4).scale.set(1, 1, 0.72);
    add(body, g.head, skin, 0, 0.91);
    add(body, g.hair, HAIR[(variant * 3) % HAIR.length]!, 0, 0.925).rotation.x = -0.25;

    const number = new THREE.Mesh(
      g.number,
      new THREE.MeshBasicMaterial({
        map: shirtNumberTexture(shirtNumber, kit.number),
        transparent: true,
      }),
    );
    number.position.set(0, 0.46, -0.175);
    number.rotation.y = Math.PI;
    body.add(number);

    const legs = [-1, 1].map((side) => {
      const hip = new THREE.Group();
      hip.position.set(side * 0.115, 0, 0);
      add(hip, g.thigh, kit.shorts);
      const knee = new THREE.Group();
      knee.position.y = -0.38;
      add(knee, g.shin, kit.socks);
      add(knee, g.boot, '#14161f', 0, -0.42, 0.05);
      hip.add(knee);
      body.add(hip);
      return { hip, knee };
    });

    const arms = [-1, 1].map((side) => {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * 0.29, 0.6, 0);
      add(shoulder, g.sleeve, kit.shirt);
      add(shoulder, g.arm, skin, 0, -0.22);
      body.add(shoulder);
      return { shoulder, side };
    });

    return new PlayerModel(root, body, legs, arms);
  }
}

export class PlayerModel {
  readonly root: THREE.Group;
  private readonly body: THREE.Group;
  private readonly legs: { hip: THREE.Group; knee: THREE.Group }[];
  private readonly arms: { shoulder: THREE.Group; side: number }[];

  constructor(
    root: THREE.Group,
    body: THREE.Group,
    legs: { hip: THREE.Group; knee: THREE.Group }[],
    arms: { shoulder: THREE.Group; side: number }[],
  ) {
    this.root = root;
    this.body = body;
    this.legs = legs;
    this.arms = arms;
  }

  pose({ stride, run, kick, tackle, dive, cheer }: Pose): void {
    const swing = Math.sin(stride) * 0.95 * run;
    this.legs.forEach((leg, i) => {
      const s = i === 0 ? swing : -swing;
      leg.hip.rotation.x = -s;
      leg.knee.rotation.x = Math.max(0, -Math.cos(stride + i * Math.PI)) * 1.3 * run + 0.06;
    });
    this.arms.forEach(({ shoulder, side }, i) => {
      shoulder.rotation.x = (i === 0 ? -swing : swing) * 0.8;
      shoulder.rotation.z = side * (0.16 + cheer * 2.5);
    });
    // O'ng oyoq bilan zarba.
    if (kick > 0) {
      const t = 1 - kick;
      this.legs[1]!.hip.rotation.x = t < 0.35 ? 0.9 * (t / 0.35) : 0.9 - 2.3 * ((t - 0.35) / 0.65);
      this.legs[1]!.knee.rotation.x = 0.35 * kick;
    }
    this.body.rotation.set(run * 0.18 - tackle * 1.15, 0, 0);
    this.body.position.set(0, 0.88 - tackle * 0.5 + Math.abs(Math.cos(stride)) * 0.05 * run, 0);

    if (dive !== 0) {
      const amount = Math.abs(dive);
      const side = Math.sign(dive);
      this.body.rotation.z = -side * amount * 1.35;
      this.body.position.x = side * amount * 0.35;
      this.body.position.y = 0.88 - amount * 0.15;
      for (const { shoulder, side: s } of this.arms) shoulder.rotation.z = s * (0.16 + amount * 2.6);
    }
  }
}
