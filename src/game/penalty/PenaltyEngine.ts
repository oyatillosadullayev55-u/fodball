/**
 * Penalti rejimi dvigateli. Darvoza z = 0 tekisligida, to'p z = +6 dan uchadi.
 */
import { clamp, dist3, vec3, type Vec3 } from '../../core/math';
import type { Rng } from '../../core/rng';
import type { Difficulty } from '../../state/types';
import { BALL, PITCH } from '../match/constants';
import { ballisticVelocity } from '../match/physics';

export type PenaltyPhase = 'ready' | 'aiming' | 'flying' | 'result' | 'over';
export type ShotResult = 'goal' | 'saved' | 'post' | 'miss';

export type PenaltyEvent =
  | { type: 'kick'; power: number }
  | { type: 'result'; result: ShotResult }
  | { type: 'over' };

export const TOTAL_SHOTS = 10;
export const BALL_HOME: Readonly<Vec3> = { x: 0, y: BALL.radius, z: 6 };

/** Nishon chegaralari (darvoza tekisligida). */
export const AIM_LIMIT = { x: 5.2, minY: BALL.radius, maxY: 3.3 } as const;
export const MIN_POWER = 0.45;
/** Shundan yuqori kuch aniqlikni kamaytiradi. */
export const SAFE_POWER = 0.82;

/** Darvozabon imkoniyatlari (balans testi: tests/penalty.test.ts). */
const KEEPER = { speed: 8.8, stretch: 0.9, reachX: 0.65, reachY: 0.7 } as const;

/** `grip` — qo'li yetgan to'pni qaytara olish ehtimoli. */
const SKILL: Record<Difficulty, { base: number; step: number; grip: number }> = {
  easy: { base: 0.28, step: 0.03, grip: 0.55 },
  normal: { base: 0.42, step: 0.045, grip: 0.68 },
  hard: { base: 0.56, step: 0.05, grip: 0.82 },
};

export interface Keeper {
  x: number;
  /** 0..1 sakrash darajasi. */
  dive: number;
  dir: -1 | 1;
  high: boolean;
}

export class PenaltyEngine {
  phase: PenaltyPhase = 'ready';
  time = 0;
  goals = 0;
  streak = 0;
  bestStreak = 0;
  readonly history: ShotResult[] = [];

  readonly ball: { pos: Vec3; vel: Vec3 } = { pos: { ...BALL_HOME }, vel: vec3() };
  readonly keeper: Keeper = { x: 0, dive: 0, dir: 1, high: false };
  aim: Vec3 = vec3(0, 1.15, 0);
  power = 0.75;
  lastResult: ShotResult | null = null;

  private curve = 0;
  private resultTimer = 0;
  private flightTime = 0;
  private keeperTargetX = 0;
  private keeperDelay = 0;
  private resolved = false;
  private readonly listeners = new Set<(e: PenaltyEvent) => void>();
  private readonly rng: Rng;
  private readonly difficulty: Difficulty;

  constructor(difficulty: Difficulty = 'normal', rng: Rng = Math.random) {
    this.difficulty = difficulty;
    this.rng = rng;
  }

  on(listener: (e: PenaltyEvent) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  get shotsTaken(): number {
    // Natijasi hali aniqlanmagan zarba ham hisobga olinadi.
    return this.history.length + (this.phase === 'flying' ? 1 : 0);
  }

  get accuracy(): number {
    return this.history.length ? Math.round((this.goals / this.history.length) * 100) : 0;
  }

  /** Darvozabon qo'li yopadigan nuqta. */
  get keeperCover(): { x: number; y: number } {
    const { x, dive, dir, high } = this.keeper;
    return { x: x + dir * KEEPER.stretch * dive, y: dive > 0 ? (high ? 1.6 : 0.6) : 0.9 };
  }

  setAim(x: number, y: number): void {
    if (this.phase !== 'ready' && this.phase !== 'aiming') return;
    this.aim = vec3(clamp(x, -AIM_LIMIT.x, AIM_LIMIT.x), clamp(y, AIM_LIMIT.minY, AIM_LIMIT.maxY), 0);
  }

  beginAim(): void {
    if (this.phase !== 'ready') return;
    this.phase = 'aiming';
    this.power = MIN_POWER;
  }

  cancelAim(): void {
    if (this.phase === 'aiming') this.phase = 'ready';
  }

  shoot(power = this.power): void {
    if (this.phase !== 'ready' && this.phase !== 'aiming') return;
    this.power = clamp(power, MIN_POWER, 1);

    // Ortiqcha kuch — nishondan og'ish.
    const scatter = Math.max(0, this.power - SAFE_POWER) * 5;
    const target = vec3(
      this.aim.x + (this.rng() * 2 - 1) * scatter,
      Math.max(BALL.radius, this.aim.y + (this.rng() * 2 - 1) * scatter * 0.7),
      0,
    );

    const flight = 6 / (13 + 15 * this.power);
    // Banan effekti: yon tezlanish hisobga olingan, shuning uchun to'p nishonga tegadi.
    this.curve = -target.x * 1.1;
    this.ball.pos = { ...BALL_HOME };
    this.ball.vel = ballisticVelocity(this.ball.pos, target, flight);
    this.ball.vel.x -= 0.5 * this.curve * flight;

    this.resolved = false;
    this.flightTime = 0;
    this.phase = 'flying';
    this.planKeeper(target);
    this.emit({ type: 'kick', power: this.power });
  }

  restart(): void {
    this.goals = 0;
    this.streak = 0;
    this.bestStreak = 0;
    this.history.length = 0;
    this.resetShot();
  }

  step(dt: number): void {
    dt = clamp(dt, 0, 0.05);
    if (dt === 0) return;
    this.time += dt;

    if (this.phase === 'ready' || this.phase === 'aiming') {
      this.keeper.x = Math.sin(this.time * 1.6) * 0.25;
      if (this.phase === 'aiming') this.power = Math.min(1, this.power + dt * 0.6);
      return;
    }
    if (this.phase === 'over') return;

    this.stepKeeper(dt);
    // Aniqlik uchun mayda qadamlar.
    let remaining = dt;
    while (remaining > 1e-6) {
      const h = Math.min(1 / 240, remaining);
      remaining -= h;
      this.integrate(h);
    }

    if (this.phase === 'result') {
      this.resultTimer -= dt;
      if (this.resultTimer <= 0) {
        if (this.history.length >= TOTAL_SHOTS) {
          this.phase = 'over';
          this.emit({ type: 'over' });
        } else {
          this.resetShot();
        }
      }
    }
  }

  private resetShot(): void {
    this.phase = 'ready';
    this.ball.pos = { ...BALL_HOME };
    this.ball.vel = vec3();
    this.keeper.x = 0;
    this.keeper.dive = 0;
    this.keeper.high = false;
    this.aim = vec3(0, 1.15, 0);
    this.power = 0.75;
    this.lastResult = null;
    this.resolved = false;
  }

  private integrate(h: number): void {
    const { pos, vel } = this.ball;
    this.flightTime += h;
    if (this.flightTime > 3) return;
    const prev = { ...pos };

    if (!this.resolved) vel.x += this.curve * h;
    vel.y -= BALL.gravity * h;
    pos.x += vel.x * h;
    pos.y += vel.y * h;
    pos.z += vel.z * h;

    if (pos.y < BALL.radius) {
      pos.y = BALL.radius;
      vel.y = vel.y < -0.8 ? -vel.y * 0.45 : 0;
      vel.x *= 0.97;
      vel.z *= 0.97;
    }

    if (!this.resolved && prev.z > 0 && pos.z <= 0) {
      const t = prev.z / (prev.z - pos.z);
      this.resolve(vec3(prev.x + (pos.x - prev.x) * t, prev.y + (pos.y - prev.y) * t, 0));
    }

    // To'r ichida to'xtaydi.
    if (this.lastResult === 'goal' && pos.z < -PITCH.goalDepth + 0.1) {
      pos.z = -PITCH.goalDepth + 0.1;
      vel.z = Math.abs(vel.z) * 0.08;
      vel.x *= 0.3;
    }
    // Yon to'r va tom ham to'pni ushlab qoladi.
    if (this.lastResult === 'goal' && pos.z < 0) {
      const side = PITCH.goalHalfWidth - BALL.radius;
      const roof = PITCH.goalHeight - BALL.radius;
      if (Math.abs(pos.x) > side) {
        pos.x = Math.sign(pos.x) * side;
        vel.x *= -0.15;
      }
      if (pos.y > roof) {
        pos.y = roof;
        vel.y = Math.min(0, vel.y);
      }
    }
  }

  private resolve(cross: Vec3): void {
    this.resolved = true;
    const result = this.judge(cross);
    const { vel } = this.ball;

    if (result === 'goal') {
      this.goals++;
      this.streak++;
      this.bestStreak = Math.max(this.bestStreak, this.streak);
      vel.x *= 0.35;
      vel.y *= 0.25;
      vel.z *= 0.35;
    } else {
      this.streak = 0;
      if (result === 'saved' || result === 'post') {
        this.ball.pos.z = BALL.radius;
        vel.x *= -0.4;
        vel.y = Math.abs(vel.y) * 0.4 + 1.5;
        vel.z = Math.abs(vel.z) * 0.35;
      }
    }

    this.lastResult = result;
    this.history.push(result);
    this.phase = 'result';
    this.resultTimer = 1.8;
    this.emit({ type: 'result', result });
  }

  private judge(cross: Vec3): ShotResult {
    if (this.keeperReaches(cross) && this.rng() < SKILL[this.difficulty].grip) return 'saved';

    const reach = BALL.radius + BALL.postRadius * 0.7;
    const postDistance = Math.min(
      Math.hypot(Math.abs(cross.x) - PITCH.goalHalfWidth, Math.max(0, cross.y - PITCH.goalHeight)),
      Math.abs(cross.x) <= PITCH.goalHalfWidth
        ? dist3(cross, vec3(cross.x, PITCH.goalHeight, 0))
        : Infinity,
    );
    if (postDistance < reach) return 'post';

    const inside = Math.abs(cross.x) < PITCH.goalHalfWidth && cross.y < PITCH.goalHeight;
    return inside ? 'goal' : 'miss';
  }

  /** Qo'l uchi yoki sakrayotgan tananing o'zi to'pga yetadimi. */
  private keeperReaches(cross: Vec3): boolean {
    const cover = this.keeperCover;
    const hands =
      Math.abs(cross.x - cover.x) < KEEPER.reachX && Math.abs(cross.y - cover.y) < KEEPER.reachY;
    const from = Math.min(this.keeper.x, cover.x) - 0.35;
    const to = Math.max(this.keeper.x, cover.x) + 0.35;
    const torsoY = this.keeper.dive > 0 ? (this.keeper.high ? 1.3 : 0.7) : 0.9;
    const body = cross.x > from && cross.x < to && Math.abs(cross.y - torsoY) < 0.65;
    return hands || body;
  }

  private planKeeper(target: Vec3): void {
    const { base, step } = SKILL[this.difficulty];
    const skill = clamp(base + step * this.history.length, 0, 0.88);
    const reads = this.rng() < skill;
    const guess = reads
      ? target.x * (0.62 + this.rng() * 0.45)
      : (this.rng() * 2 - 1) * PITCH.goalHalfWidth * 0.85;
    this.keeperTargetX = clamp(guess, -PITCH.goalHalfWidth + 0.5, PITCH.goalHalfWidth - 0.5);
    // Markazga yaqin taxmin — joyida qoladi.
    this.keeper.dir = this.keeperTargetX >= this.keeper.x ? 1 : -1;
    this.keeper.high = this.rng() < (target.y > 1.35 ? 0.72 : 0.22);
    this.keeper.dive = 0;
    this.keeperDelay = 0.01 + this.rng() * 0.05;
  }

  private stepKeeper(dt: number): void {
    if (this.keeperDelay > 0) {
      this.keeperDelay -= dt;
      return;
    }
    const speed = this.keeper.high ? KEEPER.speed * 0.9 : KEEPER.speed;
    const delta = this.keeperTargetX - this.keeper.x;
    this.keeper.x += Math.sign(delta) * Math.min(Math.abs(delta), speed * dt);
    if (Math.abs(this.keeperTargetX) > 0.7) {
      this.keeper.dive = Math.min(1, this.keeper.dive + dt * 6.5);
    }
  }

  private emit(event: PenaltyEvent): void {
    for (const listener of this.listeners) listener(event);
  }
}
