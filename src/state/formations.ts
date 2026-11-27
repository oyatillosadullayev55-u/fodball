import type { FormationName, Role } from './types';

/** x: -1 (chap) .. 1 (o'ng); y: 1 (o'z darvozamiz) .. -1 (hujum). */
export interface Slot {
  role: Role;
  x: number;
  y: number;
}

const slot = (role: Role, x: number, y: number): Slot => ({ role, x, y });

/** Har bir sxemada aynan 11 ta o'rin; 0-o'rin har doim darvozabon. */
export const FORMATIONS: Record<FormationName, readonly Slot[]> = {
  '4-3-3': [
    slot('GK', 0, 0.94),
    slot('LB', -0.78, 0.6),
    slot('CB', -0.28, 0.68),
    slot('CB', 0.28, 0.68),
    slot('RB', 0.78, 0.6),
    slot('CM', -0.55, 0.14),
    slot('CM', 0, 0.28),
    slot('CM', 0.55, 0.14),
    slot('LW', -0.76, -0.56),
    slot('ST', 0, -0.78),
    slot('RW', 0.76, -0.56),
  ],
  '4-4-2': [
    slot('GK', 0, 0.94),
    slot('LB', -0.78, 0.6),
    slot('CB', -0.28, 0.68),
    slot('CB', 0.28, 0.68),
    slot('RB', 0.78, 0.6),
    slot('LM', -0.78, 0.04),
    slot('CM', -0.28, 0.18),
    slot('CM', 0.28, 0.18),
    slot('RM', 0.78, 0.04),
    slot('ST', -0.28, -0.68),
    slot('ST', 0.28, -0.68),
  ],
  '3-5-2': [
    slot('GK', 0, 0.94),
    slot('CB', -0.52, 0.64),
    slot('CB', 0, 0.7),
    slot('CB', 0.52, 0.64),
    slot('LM', -0.8, 0.08),
    slot('CM', -0.4, 0.14),
    slot('CM', 0, 0.34),
    slot('CM', 0.4, 0.14),
    slot('RM', 0.8, 0.08),
    slot('ST', -0.28, -0.68),
    slot('ST', 0.28, -0.68),
  ],
};

export const FORMATION_NAMES = Object.keys(FORMATIONS) as FormationName[];

const LINE: Record<Role, number> = {
  GK: 0,
  LB: 1,
  CB: 1,
  RB: 1,
  LM: 2,
  CM: 2,
  RM: 2,
  LW: 3,
  ST: 3,
  RW: 3,
};

/** O'yinchi shu o'ringa qanchalik mos (katta = yaxshi). */
export function fitness(position: Role, role: Role): number {
  if (position === role) return 100;
  if (position === 'GK' || role === 'GK') return -1000;
  return 60 - Math.abs(LINE[position] - LINE[role]) * 25;
}
