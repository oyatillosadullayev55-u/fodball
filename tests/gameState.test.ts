import { describe, expect, it } from 'vitest';
import { seededRng } from '../src/core/rng';
import { FORMATIONS, FORMATION_NAMES } from '../src/state/formations';
import { GameState, SAVE_KEY, type StorageLike } from '../src/state/GameState';

function memoryStorage(initial: Record<string, string> = {}): StorageLike {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, v),
    removeItem: (k) => void map.delete(k),
  };
}

const create = (storage = memoryStorage()) => new GameState(storage, seededRng(7));

describe('GameState', () => {
  it('g‘alaba mukofot, jadval va karyerani yangilaydi', () => {
    const state = create();
    const before = structuredClone(state.value);
    const reward = state.recordMatch({ goalsFor: 3, goalsAgainst: 1, assists: 2, isFinal: false });
    expect(reward.coins).toBe(150_000);
    expect(state.value.coins).toBe(before.coins + 150_000);
    expect(state.value.career.wins).toBe(before.career.wins + 1);
    expect(state.value.table.find((r) => r.clubId === 'rma')!.played).toBe(13);
    expect(state.progressOf('striker')).toBe(10);
  });

  it('yutuq faqat bir marta olinadi', () => {
    const state = create();
    expect(state.claimAchievement('first_win')).toBe(false);
    state.recordMatch({ goalsFor: 1, goalsAgainst: 0, assists: 0, isFinal: false });
    expect(state.claimAchievement('first_win')).toBe(true);
    expect(state.claimAchievement('first_win')).toBe(false);
  });

  it('holat saqlanadi va qayta yuklanadi', () => {
    const storage = memoryStorage();
    create(storage).updateSettings({ matchLength: 240 });
    expect(create(storage).value.settings.matchLength).toBe(240);
  });

  it('buzilgan saqlov boshlang‘ich holatga qaytaradi', () => {
    for (const raw of ['{oops', '{"version":99}', '{"version":1,"lineup":[]}']) {
      const state = create(memoryStorage({ [SAVE_KEY]: raw }));
      expect(state.value.lineup).toHaveLength(11);
    }
  });

  it('asosiy tarkib o‘yinchisini sotib bo‘lmaydi', () => {
    const state = create();
    expect(state.sellPlayer(state.value.lineup[9]!.id)).toBe(false);
    expect(state.sellPlayer('rodrygo')).toBe(true);
    expect(state.value.lineup).toHaveLength(11);
  });

  it('har bir sxema 11 o‘rinli va darvozabon 0-o‘rinda qoladi', () => {
    const state = create();
    for (const name of FORMATION_NAMES) {
      expect(FORMATIONS[name]).toHaveLength(11);
      state.setFormation(name);
      expect(state.value.lineup).toHaveLength(11);
      expect(new Set(state.value.lineup.map((p) => p.id)).size).toBe(11);
      expect(state.value.lineup[0]!.position).toBe('GK');
    }
  });

  it('darvozabonni maydonga almashtirib bo‘lmaydi', () => {
    const state = create();
    const [gk, defender] = state.value.lineup;
    expect(state.swapPlayers(gk!.id, defender!.id)).toBe(false);
    expect(state.swapPlayers(gk!.id, 'courtois')).toBe(true);
    expect(state.value.lineup[0]!.id).toBe('courtois');
  });

  it('paket: mablag‘ yetmasa ochilmaydi, takror karta tangaga aylanadi', () => {
    const state = create();
    const result = state.openPack('premium');
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.cards).toHaveLength(5);
    const ids = state.allPlayers().map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    while (state.openPack('legendary').ok);
    expect(state.openPack('legendary')).toEqual({ ok: false, reason: 'funds' });
    expect(state.value.gems).toBeGreaterThanOrEqual(0);
  });

  it('kunlik bonus bir kunda bir marta', () => {
    const state = create();
    expect(state.claimDailyBonus('A')).toBe(true);
    expect(state.claimDailyBonus('A')).toBe(false);
    expect(state.claimDailyBonus('B')).toBe(true);
  });
});
