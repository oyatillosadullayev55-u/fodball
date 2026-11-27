import type { Rng } from '../core/rng';
import { pick } from '../core/rng';
import {
  ACHIEVEMENTS,
  PACKS,
  PACK_POOL,
  STANDINGS,
  STARTING_RESERVES,
  STARTING_SQUAD,
  TRANSFER_MARKET,
  USER_CLUB,
} from './data';
import { FORMATIONS, fitness } from './formations';
import type { FormationName, Pack, Player, Settings, Standing } from './types';

export const SAVE_KEY = 'fodball.save';
export const SAVE_VERSION = 1;

export interface SaveData {
  version: number;
  level: number;
  xp: number;
  xpMax: number;
  coins: number;
  gems: number;
  formation: FormationName;
  /** Aynan 11 ta; indeks = sxemadagi o'rin (0 — darvozabon). */
  lineup: Player[];
  reserves: Player[];
  soldOrSigned: string[];
  table: Standing[];
  career: { matches: number; wins: number; goals: number; assists: number; trophies: number };
  uclChampion: boolean;
  progress: Record<string, number>;
  claimed: string[];
  bestPenaltyGoals: number;
  /** Final o'yinigacha sanash uchun (epoch ms). */
  finalAt: number;
  demoClaimedOn: string;
  settings: Settings;
}

export interface MatchReport {
  goalsFor: number;
  goalsAgainst: number;
  assists: number;
  isFinal: boolean;
}

export interface Reward {
  coins: number;
  gems: number;
  xp: number;
}

export type PackResult =
  | { ok: false; reason: 'funds' }
  | { ok: true; cards: { player: Player; duplicateCoins: number }[] };

export type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

const MAX_RATING = 99;

export function createInitialSave(now = Date.now()): SaveData {
  return {
    version: SAVE_VERSION,
    level: 12,
    xp: 2450,
    xpMax: 5000,
    coins: 3_250_000,
    gems: 8750,
    formation: '4-3-3',
    lineup: STARTING_SQUAD.map((x) => ({ ...x })),
    reserves: STARTING_RESERVES.map((x) => ({ ...x })),
    soldOrSigned: [],
    table: STANDINGS.map((x) => ({ ...x })),
    career: { matches: 128, wins: 92, goals: 86, assists: 52, trophies: 2 },
    uclChampion: false,
    progress: { first_win: 0, striker: 7, playmaker: 4, sniper: 0, champion: 0 },
    claimed: [],
    bestPenaltyGoals: 0,
    finalAt: now + ((6 * 24 + 12) * 60 + 37) * 60_000,
    demoClaimedOn: '',
    settings: { sound: true, haptics: true, matchLength: 180, difficulty: 'normal', quality: 'high' },
  };
}

/** Saqlangan JSON'ni tekshiradi; buzilgan yoki eski bo'lsa `null`. */
export function parseSave(raw: string | null, now = Date.now()): SaveData | null {
  if (!raw) return null;
  try {
    const data = JSON.parse(raw) as Partial<SaveData>;
    if (data.version !== SAVE_VERSION) return null;
    if (!Array.isArray(data.lineup) || data.lineup.length !== 11) return null;
    if (!Array.isArray(data.reserves) || !Array.isArray(data.table)) return null;
    if (!Number.isFinite(data.coins) || !Number.isFinite(data.gems)) return null;
    if (!data.formation || !(data.formation in FORMATIONS)) return null;
    const base = createInitialSave(now);
    return {
      ...base,
      ...data,
      career: { ...base.career, ...data.career },
      progress: { ...base.progress, ...data.progress },
      settings: { ...base.settings, ...data.settings },
    } as SaveData;
  } catch {
    return null;
  }
}

export const sellPrice = (player: Player): number => player.rating * 900_000;
export const upgradeCost = (player: Player): number => Math.max(1, player.rating - 84) * 40_000;

/** O'yinning yagona holat manbai. Har o'zgarishda saqlaydi va obunachilarga xabar beradi. */
export class GameState {
  private data: SaveData;
  private readonly listeners = new Set<() => void>();
  private readonly storage: StorageLike | null;
  private readonly rng: Rng;

  constructor(storage: StorageLike | null = null, rng: Rng = Math.random) {
    this.storage = storage;
    this.rng = rng;
    this.data = parseSave(this.safeRead()) ?? createInitialSave();
  }

  get value(): Readonly<SaveData> {
    return this.data;
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  get teamPower(): number {
    const sum = this.data.lineup.reduce((acc, x) => acc + x.rating, 0);
    return sum / this.data.lineup.length;
  }

  allPlayers(): Player[] {
    return [...this.data.lineup, ...this.data.reserves];
  }

  owns(id: string): boolean {
    return this.allPlayers().some((x) => x.id === id);
  }

  market() {
    return TRANSFER_MARKET.filter(
      (t) => !this.owns(t.player.id) && !this.data.soldOrSigned.includes(t.player.id),
    );
  }

  progressOf(id: string): number {
    const def = ACHIEVEMENTS.find((a) => a.id === id);
    return Math.min(def?.target ?? 0, this.data.progress[id] ?? 0);
  }

  claimableCount(): number {
    return ACHIEVEMENTS.filter(
      (a) => this.progressOf(a.id) >= a.target && !this.data.claimed.includes(a.id),
    ).length;
  }

  // ---- Match va mashg'ulot ----

  recordMatch(report: MatchReport): Reward {
    const d = this.data;
    const won = report.goalsFor > report.goalsAgainst;
    const draw = report.goalsFor === report.goalsAgainst;

    d.career.matches++;
    d.career.goals += report.goalsFor;
    d.career.assists += report.assists;
    if (won) d.career.wins++;

    for (const row of d.table) {
      let gf = report.goalsFor;
      let ga = report.goalsAgainst;
      if (row.clubId !== USER_CLUB.id) {
        // Qolgan klublar natijasi simulyatsiya qilinadi.
        gf = Math.floor(this.rng() * 4);
        ga = Math.floor(this.rng() * 3);
      }
      row.played++;
      row.goalsFor += gf;
      row.goalsAgainst += ga;
      if (gf > ga) row.won++;
      else if (gf === ga) row.drawn++;
      else row.lost++;
    }
    d.table.sort(compareStandings);

    this.bump('playmaker', 1);
    this.bump('striker', report.goalsFor);
    if (won) this.bump('first_win', 1);

    const reward: Reward = {
      coins: won ? 150_000 : draw ? 60_000 : 25_000,
      gems: 0,
      xp: won ? 400 : draw ? 200 : 100,
    };
    if (report.isFinal && won) {
      d.uclChampion = true;
      d.career.trophies++;
      this.bump('champion', 1);
      reward.coins += 500_000;
      reward.gems += 250;
    }
    d.coins += reward.coins;
    d.gems += reward.gems;
    this.gainXp(reward.xp);
    this.commit();
    return reward;
  }

  recordPenalties(goals: number, bestStreak: number): Reward {
    const reward: Reward = { coins: goals * 5000, gems: 0, xp: goals * 20 };
    const d = this.data;
    d.coins += reward.coins;
    d.bestPenaltyGoals = Math.max(d.bestPenaltyGoals, goals);
    d.progress['sniper'] = Math.max(d.progress['sniper'] ?? 0, bestStreak);
    this.gainXp(reward.xp);
    this.commit();
    return reward;
  }

  claimAchievement(id: string): boolean {
    const def = ACHIEVEMENTS.find((a) => a.id === id);
    if (!def || this.data.claimed.includes(id) || this.progressOf(id) < def.target) return false;
    this.data.claimed.push(id);
    this.data.coins += def.rewardCoins;
    this.commit();
    return true;
  }

  // ---- Do'kon va transfer ----

  openPack(packId: Pack['id']): PackResult {
    const pack = PACKS.find((x) => x.id === packId)!;
    const d = this.data;
    if (d[pack.currency] < pack.price) return { ok: false, reason: 'funds' };
    d[pack.currency] -= pack.price;

    const pool = PACK_POOL.filter((x) => x.rating >= pack.minRating);
    const cards = Array.from({ length: pack.count }, () => {
      const player = { ...pick(pool, this.rng) };
      // Takroriy karta tangaga aylanadi.
      const duplicateCoins = this.owns(player.id) ? player.rating * 500 : 0;
      if (duplicateCoins) d.coins += duplicateCoins;
      else d.reserves.push(player);
      return { player, duplicateCoins };
    });
    this.commit();
    return { ok: true, cards };
  }

  /** Demo bonus: haqiqiy to'lov yo'q, kuniga bir marta. */
  claimDailyBonus(today = new Date().toDateString()): boolean {
    if (this.data.demoClaimedOn === today) return false;
    this.data.demoClaimedOn = today;
    this.data.coins += 250_000;
    this.data.gems += 100;
    this.commit();
    return true;
  }

  buyPlayer(id: string): boolean {
    const target = this.market().find((t) => t.player.id === id);
    if (!target || this.data.coins < target.price) return false;
    this.data.coins -= target.price;
    this.data.reserves.push({ ...target.player });
    this.data.soldOrSigned.push(id);
    this.commit();
    return true;
  }

  /** Faqat zaxiradagi o'yinchi sotiladi — asosiy 11 talik hech qachon buzilmaydi. */
  sellPlayer(id: string): boolean {
    const i = this.data.reserves.findIndex((x) => x.id === id);
    const player = this.data.reserves[i];
    if (!player) return false;
    // Kamida bitta zaxira darvozabon shart emas, chunki asosiy tarkib saqlanadi.
    this.data.reserves.splice(i, 1);
    this.data.coins += sellPrice(player);
    this.commit();
    return true;
  }

  upgradePlayer(id: string): boolean {
    const player = this.allPlayers().find((x) => x.id === id);
    if (!player || player.rating >= MAX_RATING) return false;
    const cost = upgradeCost(player);
    if (this.data.coins < cost) return false;
    this.data.coins -= cost;
    player.rating++;
    for (const stat of ['pace', 'shooting', 'passing', 'defending'] as const) {
      player[stat] = Math.min(MAX_RATING, player[stat] + 1);
    }
    this.commit();
    return true;
  }

  // ---- Tarkib ----

  swapPlayers(aId: string, bId: string): boolean {
    if (aId === bId) return false;
    const { lineup, reserves } = this.data;
    const locate = (id: string) => {
      const i = lineup.findIndex((x) => x.id === id);
      if (i >= 0) return { list: lineup, i };
      const j = reserves.findIndex((x) => x.id === id);
      return j >= 0 ? { list: reserves, i: j } : null;
    };
    const a = locate(aId);
    const b = locate(bId);
    if (!a || !b) return false;
    const pa = a.list[a.i]!;
    const pb = b.list[b.i]!;
    // Darvoza o'rniga faqat darvozabon, maydonga faqat maydon o'yinchisi.
    const allowed = (list: Player[], i: number, incoming: Player) =>
      list !== lineup || (i === 0) === (incoming.position === 'GK');
    if (!allowed(a.list, a.i, pb) || !allowed(b.list, b.i, pa)) return false;
    a.list[a.i] = pb;
    b.list[b.i] = pa;
    this.commit();
    return true;
  }

  setFormation(formation: FormationName): void {
    this.data.lineup = arrange(this.data.lineup, formation);
    this.data.formation = formation;
    this.commit();
  }

  /** Eng kuchli va pozitsiyasiga mos 11 talikni tanlaydi. */
  autoLineup(): void {
    const all = this.allPlayers();
    const lineup = arrange(all, this.data.formation);
    const used = new Set(lineup.map((x) => x.id));
    this.data.lineup = lineup;
    this.data.reserves = all.filter((x) => !used.has(x.id)).sort((a, b) => b.rating - a.rating);
    this.commit();
  }

  updateSettings(patch: Partial<Settings>): void {
    Object.assign(this.data.settings, patch);
    this.commit();
  }

  reset(): void {
    this.data = createInitialSave();
    this.commit();
  }

  // ---- Ichki ----

  private bump(id: string, delta: number): void {
    this.data.progress[id] = (this.data.progress[id] ?? 0) + delta;
  }

  private gainXp(amount: number): void {
    const d = this.data;
    d.xp += amount;
    while (d.xp >= d.xpMax) {
      d.xp -= d.xpMax;
      d.level++;
      d.xpMax = Math.round(d.xpMax * 1.25);
    }
  }

  private safeRead(): string | null {
    try {
      return this.storage?.getItem(SAVE_KEY) ?? null;
    } catch {
      return null;
    }
  }

  private commit(): void {
    try {
      this.storage?.setItem(SAVE_KEY, JSON.stringify(this.data));
    } catch {
      // Xususiy rejim yoki to'lgan xotira — o'yin saqlashsiz davom etadi.
    }
    for (const listener of this.listeners) listener();
  }
}

export const points = (s: Standing): number => s.won * 3 + s.drawn;

function compareStandings(a: Standing, b: Standing): number {
  return (
    points(b) - points(a) ||
    b.goalsFor - b.goalsAgainst - (a.goalsFor - a.goalsAgainst) ||
    b.goalsFor - a.goalsFor
  );
}

/** Nomzodlardan sxema o'rinlariga eng mos 11 tasini joylaydi. */
export function arrange(candidates: readonly Player[], formation: FormationName): Player[] {
  const free = [...candidates];
  const slots = FORMATIONS[formation];
  const result: (Player | undefined)[] = new Array(slots.length).fill(undefined);

  const take = (index: number): void => {
    const role = slots[index]!.role;
    let best = 0;
    for (let i = 1; i < free.length; i++) {
      const score = (x: Player) => fitness(x.position, role) + x.rating * 2;
      if (score(free[i]!) > score(free[best]!)) best = i;
    }
    result[index] = free.splice(best, 1)[0];
  };

  // Avval aniq mos pozitsiyalar to'ldiriladi (eng yuqori reyting bo'yicha).
  slots.forEach((slot, index) => {
    const exact = free
      .filter((x) => x.position === slot.role)
      .sort((a, b) => b.rating - a.rating)[0];
    if (exact) result[index] = free.splice(free.indexOf(exact), 1)[0];
  });
  slots.forEach((_, index) => {
    if (!result[index]) take(index);
  });
  return result as Player[];
}
