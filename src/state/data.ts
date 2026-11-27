/** Flutter versiyasidagi `mock_data.dart` ning veb nusxasi. */
import type { AchievementDef, Club, Pack, Player, Role, Standing, TransferTarget } from './types';

export const playerId = (name: string): string =>
  name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');

function p(
  name: string,
  position: Role,
  rating: number,
  number: number,
  color: string,
  stats: [pace: number, shooting: number, passing: number, defending: number] = [80, 80, 80, 80],
): Player {
  const [pace, shooting, passing, defending] = stats;
  return { id: playerId(name), name, position, rating, number, color, pace, shooting, passing, defending };
}

export const CLUBS: Record<string, Club> = {
  rma: { id: 'rma', name: 'Real Madrid', short: 'RMA', colors: ['#fee48b', '#8a6d1d'] },
  bar: { id: 'bar', name: 'Barcelona', short: 'BAR', colors: ['#9c1f2e', '#004d98'] },
  atm: { id: 'atm', name: 'Atlético Madrid', short: 'ATM', colors: ['#cb3524', '#26437a'] },
  vil: { id: 'vil', name: 'Villarreal', short: 'VIL', colors: ['#fff36e', '#235b4e'] },
  sev: { id: 'sev', name: 'Sevilla', short: 'SEV', colors: ['#ffffff', '#c1272d'] },
};

export const USER_CLUB = CLUBS['rma']!;
export const RIVAL_CLUB = CLUBS['bar']!;

export const PROFILE = { name: 'Oyatillo FC', handle: 'Oyatillo_4349' } as const;

/** Tartib 4-3-3 o'rinlariga mos. */
export const STARTING_SQUAD: readonly Player[] = [
  p('Alisson', 'GK', 96, 1, '#f5b301', [55, 45, 88, 96]),
  p('Hernández', 'LB', 93, 6, '#e23e57', [88, 70, 84, 92]),
  p('van Dijk', 'CB', 94, 4, '#e23e57', [82, 68, 86, 95]),
  p('Rüdiger', 'CB', 95, 2, '#e23e57', [85, 62, 82, 94]),
  p('Hakimi', 'RB', 93, 3, '#2f6bff', [94, 74, 83, 86]),
  p('Pedri', 'CM', 95, 8, '#2f6bff', [84, 82, 95, 80]),
  p('Bellingham', 'CM', 96, 5, '#e23e57', [83, 90, 92, 84]),
  p('De Bruyne', 'CM', 96, 17, '#6cabdd', [79, 91, 97, 72]),
  p('Vinicius Jr.', 'LW', 97, 7, '#e23e57', [96, 88, 87, 45]),
  p('Mbappé', 'ST', 99, 9, '#e23e57', [99, 97, 86, 42]),
  p('Salah', 'RW', 98, 11, '#c8102e', [95, 93, 88, 48]),
];

export const STARTING_RESERVES: readonly Player[] = [
  p('Courtois', 'GK', 94, 13, '#6cabdd', [50, 40, 80, 94]),
  p('Camavinga', 'CM', 90, 22, '#2f6bff', [85, 74, 86, 84]),
  p('Valverde', 'CM', 94, 15, '#2f6bff', [89, 85, 88, 84]),
  p('Rodrygo', 'RW', 93, 21, '#e23e57', [91, 86, 84, 42]),
  p('Gakpo', 'LW', 91, 19, '#6cabdd', [87, 85, 82, 45]),
];

export const PACK_POOL: readonly Player[] = [
  p('Haaland', 'ST', 97, 9, '#6cabdd', [93, 96, 78, 45]),
  p('Kane', 'ST', 95, 10, '#ffffff', [74, 95, 84, 48]),
  p('Saka', 'RW', 94, 7, '#edbb00', [90, 87, 88, 52]),
  p('Foden', 'CM', 94, 47, '#6cabdd', [87, 88, 92, 60]),
  p('Musiala', 'CM', 93, 42, '#dc052d', [89, 86, 90, 58]),
  p('Wirtz', 'CM', 92, 10, '#e32221', [85, 85, 91, 55]),
  p('Leão', 'LW', 92, 10, '#fb090b', [94, 85, 84, 40]),
  p('Osimhen', 'ST', 92, 9, '#12a0d7', [91, 89, 72, 42]),
  p('Kvaratskhelia', 'LW', 91, 77, '#0064aa', [92, 84, 86, 38]),
  p('Barella', 'CM', 91, 23, '#0064aa', [84, 82, 89, 76]),
  p('TAA', 'RB', 92, 66, '#c8102e', [86, 85, 93, 80]),
  p('Koundé', 'RB', 90, 23, '#9c1f2e', [89, 70, 84, 89]),
  p('Saliba', 'CB', 91, 2, '#ef0107', [87, 62, 82, 91]),
  p('Gabriel', 'CB', 90, 6, '#ef0107', [84, 65, 80, 90]),
  p('Ter Stegen', 'GK', 92, 1, '#9c1f2e', [52, 40, 86, 92]),
  p('Donnarumma', 'GK', 93, 99, '#004170', [50, 38, 84, 93]),
];

/** Raqib tarkibi (4-3-3 tartibida). */
export const RIVAL_SQUAD: readonly Player[] = [
  'ter-stegen', 'kounde', 'saliba', 'gabriel', 'taa',
  'barella', 'musiala', 'wirtz', 'leao', 'haaland', 'saka',
].map((id) => {
  const found = PACK_POOL.find((x) => x.id === id);
  if (!found) throw new Error(`Raqib o‘yinchisi topilmadi: ${id}`);
  return found;
});

const fromPool = (name: string): Player => PACK_POOL.find((x) => x.name === name)!;

export const TRANSFER_MARKET: readonly TransferTarget[] = [
  { player: fromPool('Haaland'), price: 185_000_000, sellingClub: 'Man City' },
  { player: fromPool('Kane'), price: 95_000_000, sellingClub: 'Bayern' },
  { player: fromPool('Foden'), price: 110_000_000, sellingClub: 'Man City' },
  { player: fromPool('Saka'), price: 120_000_000, sellingClub: 'Arsenal' },
  { player: fromPool('Musiala'), price: 130_000_000, sellingClub: 'Bayern' },
  { player: fromPool('Saliba'), price: 85_000_000, sellingClub: 'Arsenal' },
  { player: fromPool('Wirtz'), price: 140_000_000, sellingClub: 'Leverkusen' },
  { player: fromPool('Donnarumma'), price: 75_000_000, sellingClub: 'PSG' },
];

export const STANDINGS: readonly Standing[] = [
  { clubId: 'rma', played: 12, won: 11, drawn: 1, lost: 0, goalsFor: 34, goalsAgainst: 9 },
  { clubId: 'bar', played: 12, won: 10, drawn: 1, lost: 1, goalsFor: 37, goalsAgainst: 12 },
  { clubId: 'atm', played: 12, won: 9, drawn: 1, lost: 2, goalsFor: 26, goalsAgainst: 11 },
  { clubId: 'vil', played: 12, won: 8, drawn: 2, lost: 2, goalsFor: 24, goalsAgainst: 14 },
  { clubId: 'sev', played: 12, won: 7, drawn: 3, lost: 2, goalsFor: 19, goalsAgainst: 13 },
];

export const PACKS: readonly Pack[] = [
  { id: 'standard', name: 'Standard Pack', price: 100_000, currency: 'coins', count: 3, minRating: 90, accent: '#4d7cff', tag: '3 KARTA' },
  { id: 'premium', name: 'Premium Pack', price: 500, currency: 'gems', count: 5, minRating: 91, accent: '#8b5cf6', tag: '5 KARTA · 91+' },
  { id: 'legendary', name: 'Legendary Pack', price: 1000, currency: 'gems', count: 1, minRating: 94, accent: '#ffc542', tag: '94+ KAFOLAT' },
];

export const ACHIEVEMENTS: readonly AchievementDef[] = [
  { id: 'first_win', title: 'First Victory', description: 'Birinchi o‘yinda g‘alaba qozoning', rewardCoins: 50_000, target: 1 },
  { id: 'striker', title: 'Striker', description: '10 ta gol uring', rewardCoins: 100_000, target: 10 },
  { id: 'playmaker', title: 'Playmaker', description: '5 ta o‘yin o‘ynang', rewardCoins: 75_000, target: 5 },
  { id: 'sniper', title: 'Sniper', description: 'Penaltida bir seriyada 8 gol uring', rewardCoins: 80_000, target: 8 },
  { id: 'champion', title: 'Champion of Europe', description: 'UCL finalida g‘alaba qozoning', rewardCoins: 500_000, target: 1 },
];
