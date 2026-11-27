/**
 * Jamoa sun'iy intellekti: sof funksiyalar. Dunyo holatini o'qiydi va
 * "qayerga yugurish kerak" / "qaysi sherikka pas" savollariga javob beradi.
 */
import { clamp, flatDist, minBy, vec3, type Vec3 } from '../../core/math';
import { PITCH } from './constants';
import { attackDir, opponentOf, type Ball, type MatchPlayer, type TeamId } from './types';

export interface AiView {
  players: readonly MatchPlayer[];
  ball: Ball;
  owner: MatchPlayer | null;
  /** Pas yo'llangan o'yinchi. */
  receiver: MatchPlayer | null;
  time: number;
}

export interface Steering {
  target: Vec3;
  speed: number;
}

export function nearestOpponentDistance(view: AiView, player: MatchPlayer): number {
  let best = Infinity;
  for (const q of view.players) {
    if (q.team !== player.team) best = Math.min(best, flatDist(q.pos, player.pos));
  }
  return best;
}

/** Pas chizig'i raqibdan qanchalik toza (metr; katta = xavfsiz). */
export function laneClearance(view: AiView, from: Vec3, to: Vec3, team: TeamId): number {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const len2 = dx * dx + dz * dz || 1;
  let best = 8;
  for (const q of view.players) {
    if (q.team === team) continue;
    const t = clamp(((q.pos.x - from.x) * dx + (q.pos.z - from.z) * dz) / len2, 0.1, 1);
    best = Math.min(best, Math.hypot(q.pos.x - from.x - dx * t, q.pos.z - from.z - dz * t));
  }
  return best;
}

/** Eng yaxshi pas varianti. `aim` — foydalanuvchi joystigi yo'nalishi. */
export function bestPassTarget(
  view: AiView,
  me: MatchPlayer,
  aim: { x: number; z: number } = { x: 0, z: 0 },
  long = false,
): MatchPlayer | null {
  let best: MatchPlayer | null = null;
  let bestScore = -Infinity;
  const dir = attackDir(me.team);
  for (const p of view.players) {
    if (p.team !== me.team || p === me || p.isKeeper) continue;
    const dx = p.pos.x - me.pos.x;
    const dz = p.pos.z - me.pos.z;
    const dist = Math.hypot(dx, dz);
    if (dist < (long ? 14 : 3)) continue;
    const aimed = (dx * aim.x + dz * aim.z) / dist;
    const forward = dx * dir;
    const open = Math.min(10, nearestOpponentDistance(view, p));
    const lane = long ? 4 : laneClearance(view, me.pos, p.pos, me.team);
    const score = long
      ? aimed * 26 + forward * 1.1 + open * 1.6 - dist * 0.2
      : aimed * 22 + forward * 0.45 + open * 0.9 + lane * 2.4 - dist * 0.55;
    if (score > bestScore) {
      bestScore = score;
      best = p;
    }
  }
  return best;
}

/** Jamoaning maydon o'yinchilari to'pga yaqinlik bo'yicha tartiblangan. */
export function chaseOrder(view: AiView, team: TeamId): MatchPlayer[] {
  return view.players
    .filter((p) => p.team === team && !p.isKeeper)
    .sort((a, b) => flatDist(a.pos, view.ball.pos) - flatDist(b.pos, view.ball.pos));
}

function shapePosition(view: AiView, p: MatchPlayer, attacking: boolean): Vec3 {
  const dir = attackDir(p.team);
  const { ball } = view;
  const push = attacking ? 12 * dir : -3 * dir;
  const x = p.home.x + push + ball.pos.x * 0.42;
  const z = p.home.z + (ball.pos.z - p.home.z) * (attacking ? 0.16 : 0.32);
  // Hujumda oldinga yugurishlar jonli ko'rinishi uchun mayda tebranish.
  const run = attacking ? Math.sin(view.time * 0.9 + p.index * 1.7) * 3 : 0;
  return vec3(
    clamp(x + run * dir, -PITCH.halfLength + 6, PITCH.halfLength - 7),
    0,
    clamp(z + run, -PITCH.halfWidth + 2, PITCH.halfWidth - 2),
  );
}

/** To'p egasi (AI) darvozaga boradi va raqibni aylanib o'tadi. */
export function carrierSteering(view: AiView, p: MatchPlayer): Steering {
  const dir = attackDir(p.team);
  const goalX = dir * PITCH.halfLength;
  const weave = Math.sin(view.time * 0.8 + p.index) * 5;
  const target = vec3(goalX - dir * 8, 0, clamp(p.pos.z * 0.6 + weave, -22, 22));
  const threat = minBy(
    view.players.filter((q) => q.team !== p.team && (q.pos.x - p.pos.x) * dir > -0.5),
    (q) => flatDist(q.pos, p.pos),
  );
  if (threat && flatDist(threat.pos, p.pos) < 5) {
    const away = Math.sign(p.pos.z - threat.pos.z) || 1;
    target.x = p.pos.x + dir * 4;
    target.z = clamp(p.pos.z + away * 5, -PITCH.halfWidth + 2, PITCH.halfWidth - 2);
  }
  return { target, speed: 0.98 };
}

export function keeperSteering(view: AiView, p: MatchPlayer): Steering {
  const dir = attackDir(p.team);
  const goalX = -dir * PITCH.halfLength;
  const { ball, owner } = view;
  const inBox =
    Math.abs(ball.pos.x - goalX) < PITCH.boxDepth - 4 && Math.abs(ball.pos.z) < 12;
  // Jarima maydonidagi egasiz to'pga chiqadi.
  if (!owner && inBox && chaseDistanceAdvantage(view, p)) {
    return { target: vec3(ball.pos.x, 0, ball.pos.z), speed: 1 };
  }
  // Raqib yakkama-yakka chiqsa, burchakni toraytiradi.
  const oneOnOne = owner && owner.team !== p.team && inBox;
  const depth = oneOnOne ? 3.6 : 1.3;
  return {
    target: vec3(goalX + dir * depth, 0, clamp(ball.pos.z * 0.2, -2.8, 2.8)),
    speed: 0.85,
  };
}

function chaseDistanceAdvantage(view: AiView, keeper: MatchPlayer): boolean {
  const mine = flatDist(keeper.pos, view.ball.pos);
  return view.players.every((q) => q === keeper || flatDist(q.pos, view.ball.pos) >= mine - 0.5);
}

/** To'pga ega bo'lmagan maydon o'yinchisi uchun nishon. */
export function outfieldSteering(
  view: AiView,
  p: MatchPlayer,
  order: readonly MatchPlayer[],
): Steering {
  const { owner, ball, receiver } = view;
  const rank = order.indexOf(p);

  if (!owner) {
    if (p === receiver || rank === 0) {
      // To'pning bir oz oldinroqdagi nuqtasini mo'ljallaydi (kesib chiqish).
      const lead = clamp(flatDist(p.pos, ball.pos) / 18, 0, 0.8);
      return {
        target: vec3(ball.pos.x + ball.vel.x * lead, 0, ball.pos.z + ball.vel.z * lead),
        speed: 1,
      };
    }
    return { target: shapePosition(view, p, false), speed: 0.75 };
  }

  if (owner.team === p.team) return { target: shapePosition(view, p, true), speed: 0.82 };

  const ownGoalX = -attackDir(p.team) * PITCH.halfLength;
  if (rank === 0) {
    return { target: vec3(owner.pos.x + owner.vel.x * 0.25, 0, owner.pos.z + owner.vel.z * 0.25), speed: 0.96 };
  }
  if (rank === 1) {
    // Ikkinchi himoyachi to'p egasi va darvoza orasini yopadi.
    const dx = ownGoalX - owner.pos.x;
    const dz = -owner.pos.z;
    const d = Math.hypot(dx, dz) || 1;
    return { target: vec3(owner.pos.x + (dx / d) * 6, 0, owner.pos.z + (dz / d) * 6), speed: 0.9 };
  }

  const shape = shapePosition(view, p, false);
  const mark = minBy(
    view.players.filter((q) => q.team === opponentOf(p.team) && q !== owner && !q.isKeeper),
    (q) => flatDist(q.pos, shape),
  );
  if (mark && flatDist(mark.pos, shape) < 11) {
    shape.x = (shape.x + mark.pos.x + Math.sign(ownGoalX - mark.pos.x) * 1.6) / 2;
    shape.z = (shape.z + mark.pos.z) / 2;
  }
  return { target: shape, speed: 0.8 };
}
