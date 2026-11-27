import type { Difficulty } from '../../state/types';

/** Maydon o'lchamlari (metr). x — hujum o'qi, z — en, y — balandlik. */
export const PITCH = {
  halfLength: 52.5,
  halfWidth: 34,
  goalHalfWidth: 3.66,
  goalHeight: 2.44,
  goalDepth: 2,
  boxDepth: 16.5,
  boxHalfWidth: 20.16,
  smallBoxDepth: 5.5,
  smallBoxHalfWidth: 9.16,
  penaltySpot: 11,
  centreRadius: 9.15,
} as const;

export const BALL = {
  radius: 0.11,
  postRadius: 0.1,
  gravity: 9.8,
  /** Yerda dumalash ishqalanishi (eksponensial so'nish koeffitsienti). */
  rollingDrag: 0.55,
} as const;

export interface DifficultyProfile {
  /** AI tezligiga ko'paytuvchi. */
  speed: number;
  /** AI to'p olib qo'yish chastotasi. */
  steal: number;
  /** AI zarbasining sochilishi (metr). */
  shotError: number;
  /** AI darvozabonining reaksiya vaqti (s). */
  keeperReaction: number;
  keeperSkill: number;
}

export const DIFFICULTY: Record<Difficulty, DifficultyProfile> = {
  easy: { speed: 0.88, steal: 0.7, shotError: 2.2, keeperReaction: 0.32, keeperSkill: -0.14 },
  normal: { speed: 0.96, steal: 1, shotError: 1.3, keeperReaction: 0.22, keeperSkill: 0 },
  hard: { speed: 1.03, steal: 1.3, shotError: 0.6, keeperReaction: 0.13, keeperSkill: 0.1 },
};

/** Foydalanuvchi jamoasining darvozaboni qiyinlikka bog'liq emas. */
export const USER_KEEPER = { reaction: 0.2, skill: 0.02 } as const;
