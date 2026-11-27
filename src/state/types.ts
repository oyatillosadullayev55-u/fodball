export type Role = 'GK' | 'LB' | 'CB' | 'RB' | 'LM' | 'CM' | 'RM' | 'LW' | 'ST' | 'RW';

export type FormationName = '4-3-3' | '4-4-2' | '3-5-2';

export interface Player {
  /** Noyob identifikator (ism asosida). */
  id: string;
  name: string;
  position: Role;
  rating: number;
  number: number;
  color: string;
  pace: number;
  shooting: number;
  passing: number;
  defending: number;
}

export interface Club {
  id: string;
  name: string;
  short: string;
  colors: [string, string];
}

export interface Standing {
  clubId: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
}

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
  rewardCoins: number;
  target: number;
}

export interface TransferTarget {
  player: Player;
  price: number;
  sellingClub: string;
}

export interface Pack {
  id: 'standard' | 'premium' | 'legendary';
  name: string;
  price: number;
  currency: 'coins' | 'gems';
  count: number;
  /** Paketdan tushadigan kartalarning minimal reytingi. */
  minRating: number;
  accent: string;
  tag: string;
}

export type Difficulty = 'easy' | 'normal' | 'hard';
export type Quality = 'low' | 'high';

export interface Settings {
  sound: boolean;
  haptics: boolean;
  /** O'yin davomiyligi (real soniya). */
  matchLength: number;
  difficulty: Difficulty;
  quality: Quality;
}
