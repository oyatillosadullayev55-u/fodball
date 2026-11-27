import { vec3, type Vec3 } from '../../core/math';
import { BALL, PITCH } from './constants';
import type { Ball } from './types';

/** Erkin to'pni bir qadam oldinga suradi. Ustunga tegsa `true` qaytaradi. */
export function stepFreeBall(ball: Ball, dt: number): boolean {
  const { pos, vel } = ball;
  vel.y -= BALL.gravity * dt;
  pos.x += vel.x * dt;
  pos.y += vel.y * dt;
  pos.z += vel.z * dt;

  if (pos.y <= BALL.radius) {
    pos.y = BALL.radius;
    if (vel.y < -1) {
      vel.y = -vel.y * 0.45;
      vel.x *= 0.86;
      vel.z *= 0.86;
    } else {
      vel.y = 0;
      const k = Math.exp(-BALL.rollingDrag * dt);
      vel.x *= k;
      vel.z *= k;
    }
  }
  return collideWithFrame(ball);
}

/** Ikki ustun va to'sin bilan to'qnashuv. */
function collideWithFrame(ball: Ball): boolean {
  const { pos, vel } = ball;
  const reach = BALL.radius + BALL.postRadius;
  for (const side of [-1, 1]) {
    const goalX = side * PITCH.halfLength;
    if (Math.abs(pos.x - goalX) > reach) continue;

    // Ustunlar: (x, z) tekisligida aylana.
    for (const postZ of [-PITCH.goalHalfWidth, PITCH.goalHalfWidth]) {
      if (pos.y > PITCH.goalHeight + reach) continue;
      if (reflect(ball, pos.x - goalX, 0, pos.z - postZ, reach)) return true;
    }
    // To'sin: (x, y) tekisligida aylana.
    if (Math.abs(pos.z) < PITCH.goalHalfWidth) {
      if (reflect(ball, pos.x - goalX, pos.y - PITCH.goalHeight, 0, reach)) return true;
    }
  }
  return false;

  function reflect(b: Ball, nx: number, ny: number, nz: number, r: number): boolean {
    const d = Math.hypot(nx, ny, nz);
    if (d >= r || d === 0) return false;
    const ux = nx / d;
    const uy = ny / d;
    const uz = nz / d;
    const approach = vel.x * ux + vel.y * uy + vel.z * uz;
    if (approach >= 0) return false;
    const bounce = 1.65;
    b.vel.x -= bounce * approach * ux;
    b.vel.y -= bounce * approach * uy;
    b.vel.z -= bounce * approach * uz;
    b.pos.x += ux * (r - d);
    b.pos.y += uy * (r - d);
    b.pos.z += uz * (r - d);
    return true;
  }
}

/** Darvozaga kirgan to'p to'r ichida qoladi. */
export function containInNet(ball: Ball): void {
  const { pos, vel } = ball;
  const side = Math.sign(pos.x) || 1;
  const back = PITCH.halfLength + PITCH.goalDepth - BALL.radius;
  if (Math.abs(pos.x) > back) {
    pos.x = side * back;
    vel.x *= -0.1;
    vel.z *= 0.4;
  }
  const limit = PITCH.goalHalfWidth - BALL.radius;
  if (Math.abs(pos.z) > limit) {
    pos.z = Math.sign(pos.z) * limit;
    vel.z *= -0.2;
  }
}

/** Yer bo'ylab pas: nishonga ~`arrive` m/s tezlikda yetib boradigan boshlang'ich tezlik. */
export function groundPassVelocity(from: Vec3, to: Vec3, arrive = 9): Vec3 {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const d = Math.hypot(dx, dz) || 1;
  const speed = Math.min(30, arrive + BALL.rollingDrag * d);
  return vec3((dx / d) * speed, 0, (dz / d) * speed);
}

/** Berilgan vaqtda nishonga tushadigan ballistik traektoriya. */
export function ballisticVelocity(from: Vec3, to: Vec3, time: number): Vec3 {
  return vec3(
    (to.x - from.x) / time,
    (to.y - from.y + 0.5 * BALL.gravity * time * time) / time,
    (to.z - from.z) / time,
  );
}
