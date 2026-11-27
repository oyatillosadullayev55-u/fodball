import { describe, expect, it } from 'vitest';
import { seededRng } from '../src/core/rng';
import { BALL, PITCH } from '../src/game/match/constants';
import { MatchEngine } from '../src/game/match/MatchEngine';
import type { MatchEvent } from '../src/game/match/types';
import { RIVAL_SQUAD, STARTING_SQUAD } from '../src/state/data';

const DT = 1 / 120;

function createMatch(seed = 1, matchLength = 90): MatchEngine {
  return new MatchEngine({
    home: { players: STARTING_SQUAD, formation: '4-3-3' },
    away: { players: RIVAL_SQUAD, formation: '4-3-3' },
    matchLength,
    difficulty: 'normal',
    rng: seededRng(seed),
  });
}

function run(match: MatchEngine, seconds: number, each?: () => void): void {
  for (let i = 0; i < Math.ceil(seconds / DT); i++) {
    match.step(DT);
    each?.();
  }
}

/** To'pni egasiz qilib, berilgan joyga qo'yadi. */
function looseBall(match: MatchEngine, x: number, z: number, vx: number, vz: number): void {
  match.owner = null;
  match.deadBall = null;
  match.ball.pos = { x, y: BALL.radius, z };
  match.ball.vel = { x: vx, y: 0, z: vz };
  for (const p of match.players) p.pos = { x: p.team === 0 ? -20 : 20, y: 0, z: -25 + p.index * 2 };
}

describe('MatchEngine', () => {
  it('22 o‘yinchi bilan boshlanadi va hamma o‘z yarmida turadi', () => {
    const match = createMatch();
    expect(match.players).toHaveLength(22);
    expect(match.phase).toBe('kickoff');
    for (const p of match.players) {
      expect(p.pos.x * (p.team === 0 ? 1 : -1)).toBeLessThanOrEqual(0);
    }
  });

  it('kickoffdan keyin to‘p foydalanuvchida bo‘ladi', () => {
    const match = createMatch();
    run(match, 1.5);
    expect(match.phase).toBe('playing');
    expect(match.owner?.team).toBe(0);
    expect(match.controlled).toBe(match.owner);
  });

  it('darvoza chizig‘ini kesgan to‘p gol bo‘ladi', () => {
    const match = createMatch();
    const goals: MatchEvent[] = [];
    match.on((e) => e.type === 'goal' && goals.push(e));
    run(match, 1.5);
    looseBall(match, PITCH.halfLength - 1, 0, 20, 0);
    run(match, 0.3);
    expect(match.score).toEqual([1, 0]);
    expect(match.phase).toBe('goal');
    expect(goals).toHaveLength(1);
  });

  it('yon chiziqdan chiqqan to‘p aut bo‘ladi', () => {
    const match = createMatch();
    run(match, 1.5);
    looseBall(match, 0, PITCH.halfWidth - 0.5, 0, 15);
    run(match, 0.2);
    expect(match.deadBall?.kind).toBe('throwIn');
    expect(Math.abs(match.ball.pos.z)).toBeLessThan(PITCH.halfWidth);
  });

  it('hujumchidan keyin chiziqdan chiqsa — darvozadan zarba', () => {
    const match = createMatch();
    run(match, 1.5); // oxirgi tegish — 0-jamoa
    looseBall(match, PITCH.halfLength - 1, 15, 20, 0);
    // `looseBall` oxirgi tegishni o'zgartirmaydi.
    run(match, 0.2);
    expect(match.deadBall?.kind).toBe('goalKick');
    expect(match.deadBall?.taker.team).toBe(1);
  });

  it('pas to‘pni egadan chiqaradi va qabul qiluvchiga o‘tadi', () => {
    const match = createMatch();
    run(match, 1.5);
    const passer = match.owner;
    match.pass();
    expect(match.owner).toBeNull();
    expect(match.controlled).not.toBe(passer);
    run(match, 0.1);
    expect(match.owner).not.toBe(passer);
  });

  it('zaryadlangan zarba statistikaga yoziladi', () => {
    const match = createMatch();
    run(match, 1.5);
    match.startCharge();
    run(match, 0.4);
    expect(match.charge).toBeGreaterThan(0.3);
    match.releaseShot();
    expect(match.stats.shots[0]).toBe(1);
  });

  it('taym tanaffusi bo‘ladi va o‘yin yakunlanadi', () => {
    const match = createMatch(3, 30);
    const phases = new Set<string>();
    run(match, 80, () => phases.add(match.phase));
    expect(phases.has('halftime')).toBe(true);
    expect(match.phase).toBe('fulltime');
    expect(match.clock.minute).toBe(90);
  });

  it.each([1, 2, 3, 4, 5, 6])('to‘liq AI o‘yini barqaror (seed %i)', (seed) => {
    const match = createMatch(seed, 120);
    // Foydalanuvchi o'rniga oddiy "bot": oldinga yuradi, vaqti-vaqti bilan uradi/uzatadi.
    let frame = 0;
    let stuck = 0;
    let longestStuck = 0;
    let last = { x: 0, z: 0 };
    run(match, 200, () => {
      frame++;
      match.setInput({ x: 1, z: Math.sin(frame / 200) * 0.5, sprint: frame % 600 < 200 });
      if (frame % 300 === 0) match.pass();
      if (frame % 470 === 0) match.startCharge();
      if (frame % 470 === 40) match.releaseShot();
      if (frame % 150 === 0) match.tackle();
      const { x, z } = match.ball.pos;
      const moved = Math.hypot(x - last.x, z - last.z) > 0.5;
      if (moved || match.phase !== 'playing') {
        last = { x, z };
        stuck = 0;
      } else {
        longestStuck = Math.max(longestStuck, ++stuck);
      }
      expect(Number.isFinite(x + z + match.ball.pos.y)).toBe(true);
      expect(Math.abs(x)).toBeLessThan(PITCH.halfLength + 4);
      expect(Math.abs(z)).toBeLessThan(PITCH.halfWidth + 3);
    });
    expect(match.phase).toBe('fulltime');
    // To'p 10 soniyadan ko'p qotib qolmasligi kerak.
    expect(longestStuck * DT).toBeLessThan(10);
    expect(match.stats.shots[1]).toBeGreaterThan(0);
    expect(match.score[0] + match.score[1]).toBeLessThan(15);
  });
});
