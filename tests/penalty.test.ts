import { describe, expect, it } from 'vitest';
import { seededRng } from '../src/core/rng';
import { PITCH } from '../src/game/match/constants';
import { PenaltyEngine, TOTAL_SHOTS } from '../src/game/penalty/PenaltyEngine';

function run(game: PenaltyEngine, seconds: number, each?: () => void): void {
  for (let i = 0; i < Math.ceil(seconds * 120); i++) {
    game.step(1 / 120);
    each?.();
  }
}

describe('PenaltyEngine', () => {
  it('to‘p banan effekti bilan ham nishonga tegadi', () => {
    const game = new PenaltyEngine('normal', seededRng(1));
    game.setAim(3, 1.8);
    game.shoot(0.7);
    let closest = Infinity;
    run(game, 0.6, () => {
      const { x, y, z } = game.ball.pos;
      if (Math.abs(z) < 0.2) closest = Math.min(closest, Math.hypot(x - 3, y - 1.8));
    });
    expect(closest).toBeLessThan(0.35);
  });

  it('darvozadan tashqariga urilsa — MISS', () => {
    const game = new PenaltyEngine('normal', seededRng(2));
    game.setAim(5, 3.2);
    game.shoot(0.7);
    run(game, 0.8);
    expect(game.lastResult).toBe('miss');
    expect(game.goals).toBe(0);
  });

  it('goldan keyin to‘p to‘r ichida qoladi', () => {
    let checked = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const game = new PenaltyEngine('easy', seededRng(seed));
      game.setAim(seed % 2 ? 3.4 : -3.4, 2.2);
      game.shoot(0.8);
      run(game, 1.6, () => {
        if (game.lastResult !== 'goal' || game.ball.pos.z >= 0) return;
        expect(Math.abs(game.ball.pos.x)).toBeLessThan(PITCH.goalHalfWidth);
        expect(game.ball.pos.y).toBeLessThan(PITCH.goalHeight);
        checked++;
      });
    }
    expect(checked).toBeGreaterThan(0);
  });

  it('10 zarbadan keyin o‘yin tugaydi', () => {
    const game = new PenaltyEngine('easy', seededRng(3));
    for (let i = 0; i < TOTAL_SHOTS; i++) {
      expect(game.phase).toBe('ready');
      game.setAim(i % 2 ? 3 : -3, 0.5);
      game.shoot(0.75);
      run(game, 2.6);
    }
    expect(game.phase).toBe('over');
    expect(game.history).toHaveLength(TOTAL_SHOTS);
    expect(game.goals).toBeGreaterThan(0);
    game.restart();
    expect(game.history).toHaveLength(0);
    expect(game.phase).toBe('ready');
  });

  it('ushlab turilganda kuch ortadi', () => {
    const game = new PenaltyEngine();
    game.beginAim();
    const start = game.power;
    run(game, 0.5);
    expect(game.power).toBeGreaterThan(start);
    game.shoot();
    expect(game.phase).toBe('flying');
  });

  it.each(['easy', 'normal', 'hard'] as const)('balans (%s): burchak ham, markaz ham kafolat emas', (level) => {
    const rate = (x: number, y: number) => {
      const rng = seededRng(11);
      let goals = 0;
      let total = 0;
      for (let round = 0; round < 60; round++) {
        const game = new PenaltyEngine(level, rng);
        for (let i = 0; i < TOTAL_SHOTS; i++) {
          game.setAim(i % 2 ? x : -x, y);
          game.shoot(0.75);
          run(game, 2.2);
          total++;
        }
        goals += game.goals;
      }
      return goals / total;
    };
    const corner = rate(3.1, 0.5);
    const middle = rate(1.4, 1);
    expect(corner).toBeGreaterThan(0.45);
    expect(corner).toBeLessThan(0.9);
    expect(middle).toBeLessThan(corner + 0.05);
  });
});
