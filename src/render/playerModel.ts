/**
 * Futbolchi modeli. Har bo'g'im bitta birlashtirilgan, vertex rangli mesh —
 * 22 o'yinchi kam draw call bilan chiziladi.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { radialTexture, shirtBackTexture } from './textures';

export interface Kit {
  shirt: string;
  /** Yo'l-yo'l futbolka uchun ikkinchi rang. */
  stripe?: string;
  trim: string;
  shorts: string;
  socks: string;
  number: string;
  boots: string;
  /** Darvozabon: uzun yeng va qo'lqop. */
  keeper?: boolean;
}

export const KITS = {
  home: { shirt: '#f2f4fb', trim: '#d4af37', shorts: '#f2f4fb', socks: '#f2f4fb', number: '#14245a', boots: '#e8ff3d' },
  homeKeeper: { shirt: '#b8ee2f', trim: '#1d2b12', shorts: '#1d2b12', socks: '#b8ee2f', number: '#14210a', boots: '#14161f', keeper: true },
  away: { shirt: '#9d1b38', stripe: '#0f3d8c', trim: '#ffd23f', shorts: '#0f3d8c', socks: '#0f3d8c', number: '#ffd23f', boots: '#ff5a36' },
  awayKeeper: { shirt: '#ff9f12', trim: '#20170a', shorts: '#20170a', socks: '#ff9f12', number: '#20170a', boots: '#14161f', keeper: true },
} satisfies Record<string, Kit>;

const SKIN = ['#eebf9a', '#d39a6e', '#a46c47', '#6b432e'];
const HAIR = ['#171009', '#3b2615', '#0b0b0d', '#8a5a2b', '#c79a55'];
const HIP_HEIGHT = 0.9;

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

type Piece = [geometry: THREE.BufferGeometry, color: string];

/** Bo'laklarni uchburchak bo'yicha ranglab, bitta geometriyaga birlashtiradi. */
function weld(pieces: Piece[], paint?: (centre: THREE.Vector3, color: string) => string): THREE.BufferGeometry {
  const color = new THREE.Color();
  const centre = new THREE.Vector3();
  const parts = pieces.map(([geometry, base]) => {
    const flat = geometry.index ? geometry.toNonIndexed() : geometry;
    const position = flat.getAttribute('position');
    const colors = new Float32Array(position.count * 3);
    for (let i = 0; i < position.count; i += 3) {
      centre.set(0, 0, 0);
      for (let k = 0; k < 3; k++) {
        centre.x += position.getX(i + k) / 3;
        centre.y += position.getY(i + k) / 3;
        centre.z += position.getZ(i + k) / 3;
      }
      color.set(paint ? paint(centre, base) : base);
      for (let k = 0; k < 3; k++) color.toArray(colors, (i + k) * 3);
    }
    flat.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    flat.deleteAttribute('uv');
    return flat;
  });
  const merged = mergeGeometries(parts);
  parts.forEach((p) => p.dispose());
  return merged;
}

const tube = (top: number, bottom: number, from: number, to: number, segments = 12) =>
  new THREE.CylinderGeometry(top, bottom, from - to, segments, 1).translate(0, (from + to) / 2, 0);

const ball = (radius: number, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) =>
  new THREE.SphereGeometry(radius, 14, 10).scale(sx, sy, sz).translate(x, y, z);

function torsoGeometry(kit: Kit): THREE.BufferGeometry {
  const profile = [
    [0.001, -0.02], [0.17, 0], [0.165, 0.12], [0.2, 0.28], [0.235, 0.42],
    [0.225, 0.51], [0.15, 0.575], [0.065, 0.6],
  ].map(([r, y]) => new THREE.Vector2(r!, y!));
  const shirt = new THREE.LatheGeometry(profile, 32).scale(1.06, 1, 0.68);
  const collar = new THREE.TorusGeometry(0.068, 0.016, 8, 20).rotateX(Math.PI / 2).translate(0, 0.598, 0);
  return weld([[shirt, kit.shirt], [collar, kit.trim]], (c, base) => {
    if (base !== kit.shirt || !kit.stripe) return base;
    const turn = Math.atan2(c.x, c.z) / (Math.PI * 2) + 1;
    return Math.floor(turn * 16 + 0.5) % 2 === 0 ? kit.shirt : kit.stripe;
  });
}

function headGeometry(skin: string, hair: string, style: number): THREE.BufferGeometry {
  const y = 0.79;
  const pieces: Piece[] = [
    [tube(0.055, 0.065, 0.69, 0.58), skin],
    [ball(0.128, 0, y, 0, 0.95, 1.12, 1), skin],
    [ball(0.028, -0.123, y, 0, 0.6, 1, 0.8), skin],
    [ball(0.028, 0.123, y, 0, 0.6, 1, 0.8), skin],
    [ball(0.022, 0, y - 0.012, 0.127, 0.8, 1, 0.9), skin],
    [ball(0.015, -0.044, y + 0.02, 0.116, 1.2, 0.8, 0.5), '#17120f'],
    [ball(0.015, 0.044, y + 0.02, 0.116, 1.2, 0.8, 0.5), '#17120f'],
    [new THREE.BoxGeometry(0.05, 0.01, 0.02).translate(-0.045, y + 0.047, 0.117), hair],
    [new THREE.BoxGeometry(0.05, 0.01, 0.02).translate(0.045, y + 0.047, 0.117), hair],
    [new THREE.BoxGeometry(0.045, 0.01, 0.012).translate(0, y - 0.058, 0.114), '#6d3330'],
  ];
  // Soch qalpog'i orqaga egilgan, yuzni yopmaydi.
  const cap = (radius: number, extent: number) =>
    new THREE.SphereGeometry(radius, 18, 10, 0, Math.PI * 2, 0, Math.PI * extent)
      .scale(0.97, 1.12, 1.02)
      .rotateX(-0.5)
      .translate(0, y + 0.004, -0.004);
  if (style === 0) pieces.push([cap(0.133, 0.46), hair]);
  else if (style === 1) pieces.push([cap(0.15, 0.5), hair]);
  else if (style === 2) {
    pieces.push([cap(0.132, 0.42), hair], [ball(0.06, 0, y + 0.135, 0.02, 0.55, 0.8, 1.8), hair]);
  } else {
    pieces.push([cap(0.138, 0.55), hair], [ball(0.062, 0, y + 0.07, -0.135), hair]);
  }
  return weld(pieces);
}

export class PlayerFactory {
  private readonly cache = new Map<string, THREE.BufferGeometry>();
  private readonly material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.7,
    metalness: 0,
    envMapIntensity: 0.6,
  });
  private readonly shadowGeometry = new THREE.PlaneGeometry(1.1, 1.1).rotateX(-Math.PI / 2);
  private readonly shadowMaterial = new THREE.MeshBasicMaterial({
    map: radialTexture('rgba(0,0,0,0.55)'),
    transparent: true,
    depthWrite: false,
  });
  private readonly numberGeometry = new THREE.PlaneGeometry(0.31, 0.31);

  create(kit: Kit, shirtNumber: number, variant: number, name = ''): PlayerModel {
    const skin = SKIN[variant % SKIN.length]!;
    const hair = HAIR[(variant * 3) % HAIR.length]!;
    const style = (variant * 5) % 4;
    const id = `${kit.shirt}${kit.stripe ?? ''}`;
    const geometry = (key: string, build: () => THREE.BufferGeometry) => {
      let found = this.cache.get(key);
      if (!found) {
        found = build();
        this.cache.set(key, found);
      }
      return found;
    };

    const root = new THREE.Group();
    const body = new THREE.Group();
    body.position.y = HIP_HEIGHT;
    root.add(body);
    const shadow = new THREE.Mesh(this.shadowGeometry, this.shadowMaterial);
    shadow.position.y = 0.012;
    shadow.renderOrder = 1;
    root.add(shadow);

    const add = (parent: THREE.Object3D, g: THREE.BufferGeometry) => {
      const mesh = new THREE.Mesh(g, this.material);
      mesh.castShadow = true;
      parent.add(mesh);
      return mesh;
    };

    add(body, geometry(`torso${id}`, () => torsoGeometry(kit)));
    add(body, geometry(`hips${id}`, () =>
      weld([
        [tube(0.172, 0.188, 0.06, -0.1, 16).scale(1.05, 1, 0.72), kit.shorts],
        [tube(0.175, 0.175, 0.065, 0.03, 16).scale(1.06, 1, 0.73), kit.trim],
      ]),
    ));
    add(body, geometry(`head${skin}${hair}${style}`, () => headGeometry(skin, hair, style)));

    const back = new THREE.Mesh(
      this.numberGeometry,
      new THREE.MeshStandardMaterial({
        map: shirtBackTexture(name.split(' ').pop() ?? '', shirtNumber, kit.number),
        transparent: true,
        depthWrite: false,
        roughness: 0.8,
      }),
    );
    back.position.set(0, 0.34, -0.168);
    back.rotation.y = Math.PI;
    body.add(back);

    const legs = [-1, 1].map((side) => {
      const hip = new THREE.Group();
      hip.position.set(side * 0.105, -0.02, 0);
      add(hip, geometry(`thigh${id}${skin}`, () =>
        weld([
          [tube(0.108, 0.092, 0.02, -0.25), kit.shorts],
          [tube(0.095, 0.095, -0.22, -0.25), kit.trim],
          [tube(0.076, 0.062, -0.24, -0.43), skin],
        ]),
      ));
      const knee = new THREE.Group();
      knee.position.y = -0.43;
      add(knee, geometry(`shin${id}${skin}`, () =>
        weld([
          [ball(0.064), skin],
          [tube(0.07, 0.048, -0.07, -0.4), kit.socks],
          [tube(0.074, 0.072, -0.08, -0.125), kit.trim],
          [ball(0.067, 0, -0.405, 0.05, 0.95, 0.72, 1.95), kit.boots],
          [new THREE.BoxGeometry(0.11, 0.022, 0.24).translate(0, -0.444, 0.05), '#10121a'],
        ]),
      ));
      hip.add(knee);
      body.add(hip);
      return { hip, knee };
    });

    const arms = [-1, 1].map((side) => {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * 0.265, 0.49, 0);
      add(shoulder, geometry(`upper${id}${skin}${kit.keeper ?? false}`, () =>
        weld([
          [ball(0.082), kit.shirt],
          [tube(0.078, 0.06, 0, -0.17), kit.shirt],
          [tube(0.063, 0.063, -0.15, -0.18), kit.trim],
          [tube(0.052, 0.043, -0.18, -0.29), kit.keeper ? kit.shirt : skin],
        ]),
      ));
      const elbow = new THREE.Group();
      elbow.position.y = -0.29;
      add(elbow, geometry(`fore${id}${skin}${kit.keeper ?? false}`, () =>
        weld([
          [ball(0.044), kit.keeper ? kit.shirt : skin],
          [tube(0.044, 0.032, 0, -0.23), kit.keeper ? kit.shirt : skin],
          kit.keeper
            ? [ball(0.07, 0, -0.275, 0, 0.9, 1.15, 0.65), '#f4f6ff']
            : [ball(0.04, 0, -0.26, 0, 0.9, 1.2, 0.7), skin],
        ]),
      ));
      shoulder.add(elbow);
      body.add(shoulder);
      return { shoulder, elbow, side };
    });

    return new PlayerModel(root, body, shadow, legs, arms);
  }
}

export class PlayerModel {
  readonly root: THREE.Group;
  private readonly body: THREE.Group;
  private readonly shadow: THREE.Mesh;
  private readonly legs: { hip: THREE.Group; knee: THREE.Group }[];
  private readonly arms: { shoulder: THREE.Group; elbow: THREE.Group; side: number }[];

  constructor(
    root: THREE.Group,
    body: THREE.Group,
    shadow: THREE.Mesh,
    legs: { hip: THREE.Group; knee: THREE.Group }[],
    arms: { shoulder: THREE.Group; elbow: THREE.Group; side: number }[],
  ) {
    this.root = root;
    this.body = body;
    this.shadow = shadow;
    this.legs = legs;
    this.arms = arms;
  }

  pose({ stride, run, kick, tackle, dive, cheer }: Pose): void {
    const swing = Math.sin(stride) * 0.95 * run;
    this.legs.forEach((leg, i) => {
      const s = i === 0 ? swing : -swing;
      leg.hip.rotation.set(-s, 0, 0);
      leg.knee.rotation.x = Math.max(0, -Math.cos(stride + i * Math.PI)) * 1.45 * run + 0.05;
    });
    this.arms.forEach(({ shoulder, elbow, side }, i) => {
      shoulder.rotation.x = (i === 0 ? swing : -swing) * 0.9;
      shoulder.rotation.z = side * (0.12 + cheer * 2.6);
      elbow.rotation.x = -(0.25 + run * 1.05) * (1 - cheer);
    });
    // O'ng oyoq bilan zarba.
    if (kick > 0) {
      const t = 1 - kick;
      this.legs[1]!.hip.rotation.x = t < 0.35 ? 0.9 * (t / 0.35) : 0.9 - 2.3 * ((t - 0.35) / 0.65);
      this.legs[1]!.knee.rotation.x = 0.4 * kick;
      this.arms[0]!.shoulder.rotation.z = -(0.12 + kick);
    }
    this.body.rotation.set(run * 0.2 - tackle * 1.15, Math.sin(stride) * 0.08 * run, 0);
    this.body.position.set(0, HIP_HEIGHT - tackle * 0.5 + Math.abs(Math.cos(stride)) * 0.055 * run, 0);
    this.shadow.position.x = 0;

    if (dive !== 0) {
      const amount = Math.abs(dive);
      const side = Math.sign(dive);
      this.body.rotation.z = -side * amount * 1.35;
      this.body.position.x = side * amount * 0.35;
      this.body.position.y = HIP_HEIGHT - amount * 0.15;
      this.shadow.position.x = side * amount * 0.7;
      for (const { shoulder, elbow, side: s } of this.arms) {
        shoulder.rotation.z = s * (0.12 + amount * 2.7);
        elbow.rotation.x *= 1 - amount;
      }
    }
  }
}
