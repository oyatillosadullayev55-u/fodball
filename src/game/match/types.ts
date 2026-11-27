import type { Vec3 } from '../../core/math';
import type { Rng } from '../../core/rng';
import type { Difficulty, FormationName, Player } from '../../state/types';

/** 0 — foydalanuvchi (+x ga hujum qiladi), 1 — raqib. */
export type TeamId = 0 | 1;

export type Phase = 'kickoff' | 'playing' | 'goal' | 'halftime' | 'fulltime';

export type RestartKind = 'throwIn' | 'corner' | 'goalKick' | 'freeKick' | 'penalty';

export interface MatchPlayer {
  team: TeamId;
  index: number;
  info: Player;
  isKeeper: boolean;
  /** Sxemadagi tayanch nuqtasi. */
  home: Vec3;
  pos: Vec3;
  vel: Vec3;
  /** Burchak (radian): atan2(x, z). */
  facing: number;
  /** Yugurish sikli fazasi. */
  stride: number;
  /** Animatsiya taymerlari (s). */
  kickTimer: number;
  tackleTimer: number;
  /** Darvozabon sakrashi: -1 / 0 / 1 (z o'qi bo'yicha) va qolgan vaqt. */
  diveDir: number;
  diveTimer: number;
}

export interface Ball {
  pos: Vec3;
  vel: Vec3;
}

export interface Shot {
  team: TeamId;
  age: number;
  /** Darvozabon allaqachon urinib ko'rgan (har zarbaga bitta imkon). */
  keeperTried: boolean;
}

export interface DeadBall {
  kind: RestartKind;
  taker: MatchPlayer;
  /** Restart boshlanganidan beri o'tgan vaqt. */
  age: number;
}

export interface MatchStats {
  shots: [number, number];
  onTarget: [number, number];
  saves: [number, number];
  tackles: [number, number];
  fouls: [number, number];
  corners: [number, number];
  possession: [number, number];
}

export interface Commentary {
  id: number;
  text: string;
  team: TeamId | -1;
  age: number;
}

export type MatchEvent =
  | { type: 'kick'; strength: number }
  | { type: 'goal'; team: TeamId; scorer: string; assist: string | null; ownGoal: boolean }
  | { type: 'save'; team: TeamId }
  | { type: 'post' }
  | { type: 'tackle'; success: boolean }
  | { type: 'whistle'; kind: 'start' | 'half' | 'full' | 'foul' };

export interface TeamSetup {
  /** Sxema tartibida aynan 11 o'yinchi (0 — darvozabon). */
  players: readonly Player[];
  formation: FormationName;
}

export interface MatchOptions {
  home: TeamSetup;
  away: TeamSetup;
  /** Real soniyalarda davomiylik. */
  matchLength: number;
  difficulty: Difficulty;
  rng?: Rng;
}

export interface MoveInput {
  x: number;
  z: number;
  sprint: boolean;
}

export const opponentOf = (team: TeamId): TeamId => (team === 0 ? 1 : 0);

/** Jamoa qaysi tomonga hujum qiladi: +1 yoki -1. */
export const attackDir = (team: TeamId): 1 | -1 => (team === 0 ? 1 : -1);
