import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { seededRng } from '../core/rng';
import { PITCH } from '../game/match/constants';
import type { Quality } from '../state/types';
import { createCrowd, createFlag, createFlashes, type Animated, type Seat } from './crowd';
import { createFloodlights } from './floodlights';
import { adTexture, pitchTexture, PITCH_MARGIN } from './textures';

export interface Stadium {
  group: THREE.Group;
  /** `excitement` 0..1 — gol paytida tribuna sakraydi. */
  update(time: number, excitement: number): void;
}

/** Maydon tomonlari: back (−z), front (+z), left (−x), right (+x). */
export type Side = 'back' | 'front' | 'left' | 'right';

export function createPitch(quality: Quality): THREE.Group {
  const high = quality === 'high';
  const group = new THREE.Group();
  const grass = new THREE.Mesh(
    new THREE.PlaneGeometry((PITCH.halfLength + PITCH_MARGIN) * 2, (PITCH.halfWidth + PITCH_MARGIN) * 2),
    new THREE.MeshLambertMaterial({ map: pitchTexture(high) }),
  );
  grass.rotation.x = -Math.PI / 2;
  grass.receiveShadow = true;

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(600, 600),
    new THREE.MeshStandardMaterial({ color: '#12301f', roughness: 1 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.04;
  ground.receiveShadow = true;
  group.add(grass, ground, createCornerFlags());
  return group;
}

function createCornerFlags(): THREE.Group {
  const group = new THREE.Group();
  const pole = new THREE.CylinderGeometry(0.035, 0.035, 1.6, 8);
  const white = new THREE.MeshStandardMaterial({ color: '#f4f6ff' });
  const cloth = new THREE.MeshStandardMaterial({ color: '#c8ff4d', side: THREE.DoubleSide });
  const flag = new THREE.BufferGeometry();
  flag.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0.55, -0.17, 0, 0, -0.36, 0], 3));
  flag.computeVertexNormals();
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) {
      const mast = new THREE.Mesh(pole, white);
      mast.position.set(x * PITCH.halfLength, 0.8, z * PITCH.halfWidth);
      mast.castShadow = true;
      const banner = new THREE.Mesh(flag, cloth);
      banner.position.set(x * PITCH.halfLength, 1.6, z * PITCH.halfWidth);
      banner.rotation.y = x > 0 ? Math.PI : 0;
      group.add(mast, banner);
    }
  }
  return group;
}

interface Segment {
  centre: THREE.Vector3;
  /** Tribuna maydonga qaragan burchak. */
  yaw: number;
  length: number;
}

const INNER_X = PITCH.halfLength + PITCH_MARGIN + 1;
const INNER_Z = PITCH.halfWidth + PITCH_MARGIN + 1;
const CORNER = 13;

/** Ikki qavat: pastki va osma yuqori tribuna. */
const TIERS = [
  { out: 0, base: 1.3, rows: 11, depth: 1.2, rise: 0.72, floor: 0 },
  { out: 14.8, base: 11.6, rows: 8, depth: 1.2, rise: 0.98, floor: 9.9 },
] as const;

function segmentsFor(sides: readonly Side[]): Segment[] {
  const has = (side: Side) => sides.includes(side);
  const make = (x: number, z: number, yaw: number, length: number): Segment => ({
    centre: new THREE.Vector3(x, 0, z),
    yaw,
    length,
  });
  const result: Segment[] = [];
  if (has('back')) result.push(make(0, -INNER_Z, 0, (INNER_X - CORNER) * 2));
  if (has('front')) result.push(make(0, INNER_Z, Math.PI, (INNER_X - CORNER) * 2));
  if (has('left')) result.push(make(-INNER_X, 0, Math.PI / 2, (INNER_Z - CORNER) * 2));
  if (has('right')) result.push(make(INNER_X, 0, -Math.PI / 2, (INNER_Z - CORNER) * 2));

  const corners: [Side, Side, number, number, number][] = [
    ['back', 'left', -1, -1, Math.PI / 4],
    ['back', 'right', 1, -1, -Math.PI / 4],
    ['front', 'left', -1, 1, (Math.PI * 3) / 4],
    ['front', 'right', 1, 1, (-Math.PI * 3) / 4],
  ];
  for (const [a, b, x, z, yaw] of corners) {
    if (has(a) && has(b)) {
      result.push(make(x * (INNER_X - CORNER / 2), z * (INNER_Z - CORNER / 2), yaw, CORNER * Math.SQRT2));
    }
  }
  return result;
}

export function createStadium(
  quality: Quality,
  sides: readonly Side[],
  /** Maydon chetidagi LED taxtalar yorqinligi. */
  boardBrightness = 0.82,
): Stadium {
  const high = quality === 'high';
  const group = new THREE.Group();
  const rng = seededRng(42);
  const spacing = high ? 0.7 : 1.5;
  const seats: Seat[] = [];
  const concrete: THREE.BufferGeometry[] = [];
  const roof: THREE.BufferGeometry[] = [];
  const strips: THREE.BufferGeometry[] = [];
  const animated: Animated[] = [];

  const ads = adTexture();
  const scrolling: { map: THREE.Texture; speed: number }[] = [];
  const led = (length: number, height: number, brightness: number, speed: number) => {
    const map = ads.clone();
    map.repeat.set(length / (height * 32), 1);
    scrolling.push({ map, speed });
    return new THREE.Mesh(
      new THREE.PlaneGeometry(length, height),
      new THREE.MeshBasicMaterial({ map, color: new THREE.Color().setScalar(brightness), side: THREE.DoubleSide }),
    );
  };

  for (const segment of segmentsFor(sides)) {
    const transform = new THREE.Matrix4()
      .makeRotationY(segment.yaw)
      .setPosition(segment.centre);
    /** Lokal: x — tribuna bo'ylab, z manfiy — maydondan uzoqlashish. */
    const box = (list: THREE.BufferGeometry[], w: number, h: number, d: number, y: number, out: number) => {
      list.push(new THREE.BoxGeometry(w, h, d).translate(0, y, -out).applyMatrix4(transform));
    };
    // Qo'shni bo'laklar orasida tirqish qolmasligi uchun qator tashqariga kengayadi.
    const widthAt = (out: number) => segment.length + out * 2 * Math.tan(Math.PI / 8);

    for (const tier of TIERS) {
      for (let row = 0; row < tier.rows; row++) {
        const out = tier.out + row * tier.depth;
        const top = tier.base + row * tier.rise;
        const width = widthAt(out);
        box(concrete, width, top - tier.floor, tier.depth, (top + tier.floor) / 2, out + tier.depth / 2);
        for (let t = -width / 2 + 0.5; t < width / 2 - 0.3; t += spacing) {
          // Zinapoya yo'laklari bo'sh qoladi.
          if (Math.abs(((t + 400) % 11) - 5.5) < 0.55 || rng() < 0.07) continue;
          seats.push({
            position: new THREE.Vector3(t, top, -(out + tier.depth / 2)).applyMatrix4(transform),
            yaw: segment.yaw,
          });
        }
      }
    }

    const upper = TIERS[1];
    const backOut = upper.out + upper.rows * upper.depth;
    const backTop = upper.base + upper.rows * upper.rise;
    box(concrete, widthAt(backOut), backTop + 4, 1, (backTop + 4) / 2, backOut + 0.5);

    // Soyabon va uning old chetidagi yoritqich chiziq.
    const roofFront = upper.out + 3;
    box(roof, widthAt(backOut), 0.5, backOut - roofFront + 2, backTop + 5.2, (roofFront + backOut + 2) / 2);
    box(strips, widthAt(roofFront), 0.22, 0.3, backTop + 4.85, roofFront);

    // Qavatlar orasidagi LED lenta.
    const ribbon = led(widthAt(upper.out), 1.25, 0.9, 0.035);
    ribbon.position.set(0, upper.floor + 0.7, -(upper.out - 0.06)).applyMatrix4(transform);
    ribbon.rotation.y = segment.yaw;
    group.add(ribbon);
  }

  const mesh = (list: THREE.BufferGeometry[], material: THREE.Material) => {
    if (list.length === 0) return;
    group.add(new THREE.Mesh(mergeGeometries(list), material));
    list.forEach((g) => g.dispose());
  };
  mesh(concrete, new THREE.MeshStandardMaterial({ color: '#1b2a4d', roughness: 0.95 }));
  mesh(roof, new THREE.MeshStandardMaterial({ color: '#0d1730', roughness: 0.5, metalness: 0.5 }));
  mesh(strips, new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 2.6, 3.4) }));

  if (seats.length > 0) {
    animated.push(createCrowd(seats, rng));
    if (high) animated.push(createFlashes(seats, 420, rng));
    const colors: [string, string][] = [
      ['#f4f6ff', '#d9b84a'],
      ['#a51f3a', '#0b3f87'],
      ['#c8ff4d', '#0b1426'],
    ];
    for (let i = 0; i < (high ? 22 : 8); i++) {
      const seat = seats[Math.floor(rng() * seats.length)]!;
      const [a, b] = colors[i % colors.length]!;
      const flag = createFlag(2.6, 1.6, a, b, rng() * 6);
      flag.object.position.copy(seat.position).y += 2;
      flag.object.rotation.y = seat.yaw;
      animated.push(flag);
    }
    for (const item of animated) group.add(item.object);
  }

  // Maydon atrofidagi LED reklama taxtalari.
  const board = (length: number, x: number, z: number, yaw: number) => {
    const panel = led(length, 1.1, boardBrightness, 0.02);
    panel.position.set(x, 0.56, z);
    panel.rotation.y = yaw;
    group.add(panel);
  };
  if (sides.includes('back')) board(PITCH.halfLength * 2, 0, -(PITCH.halfWidth + 4.2), 0);
  for (const sign of [-1, 1]) {
    if (!sides.includes(sign < 0 ? 'left' : 'right')) continue;
    board(57, sign * (PITCH.halfLength + 4.5), 0, (-sign * Math.PI) / 2);
  }

  const masts: THREE.Vector3[] = [];
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) {
      masts.push(new THREE.Vector3(x * (INNER_X + 22), 40, z * (INNER_Z + 20)));
    }
  }
  group.add(createFloodlights(masts, high));

  return {
    group,
    update(time, excitement) {
      for (const item of animated) item.update(time, excitement);
      for (const { map, speed } of scrolling) map.offset.x = (time * speed) % 1;
    },
  };
}
