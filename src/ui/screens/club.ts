/** Klub menejmenti ekranlari: transferlar, karyera, yutuqlar, sozlamalar. */
import { ACHIEVEMENTS, PROFILE, USER_CLUB } from '../../state/data';
import { sellPrice } from '../../state/GameState';
import type { Difficulty, Quality } from '../../state/types';
import { button, formatNumber, formatShort, page, panel, playerCard, progressBar } from '../components';
import type { ScreenFactory } from '../context';
import { h, type Child } from '../dom';

export const transfersScreen: ScreenFactory = (ctx) =>
  page(ctx, 'Transfers', () => {
    const { coins, reserves } = ctx.state.value;
    const market = ctx.state.market();
    return [
      panel(
        'Transfer bozori',
        market.length === 0
          ? h('p', { class: 'muted' }, 'Bozor bo‘sh — barcha yulduzlar jamoangizda!')
          : h('div', { class: 'cards' },
              market.map((t) =>
                playerCard(t.player, {
                  footer: [
                    h('span', { class: 'muted' }, t.sellingClub),
                    button(`SIGN · ${formatShort(t.price)}`, () => {
                      if (ctx.state.buyPlayer(t.player.id)) ctx.toast(`${t.player.name} jamoaga qo‘shildi!`);
                    }, 'primary', coins < t.price),
                  ],
                }),
              ),
            ),
      ),
      panel(
        'Zaxiradan sotish',
        reserves.length === 0
          ? h('p', { class: 'muted' }, 'Sotiladigan zaxira o‘yinchi yo‘q.')
          : h('div', { class: 'cards' },
              reserves.map((p) =>
                playerCard(p, {
                  footer: button(`SELL · ${formatShort(sellPrice(p))}`, () => {
                    if (window.confirm(`${p.name} ${formatNumber(sellPrice(p))} tangaga sotilsinmi?`)) {
                      ctx.state.sellPlayer(p.id);
                    }
                  }, 'danger'),
                }),
              ),
            ),
      ),
    ];
  });

export const careerScreen: ScreenFactory = (ctx) =>
  page(ctx, 'Career', () => {
    const d = ctx.state.value;
    const stat = (label: string, value: Child) =>
      h('div', { class: 'stat' }, h('b', {}, value), h('small', {}, label));
    const winRate = d.career.matches ? Math.round((d.career.wins / d.career.matches) * 100) : 0;
    return [
      panel(
        PROFILE.name,
        h('p', { class: 'muted' }, `Level ${d.level} · ${USER_CLUB.name} Manager`),
        progressBar(d.xp / d.xpMax, 'Tajriba'),
        h('p', { class: 'muted' }, `XP ${formatNumber(d.xp)} / ${formatNumber(d.xpMax)}`),
      ),
      h('div', { class: 'stats' },
        stat('O‘yinlar', d.career.matches),
        stat('G‘alabalar', d.career.wins),
        stat('G‘alaba foizi', `${winRate}%`),
        stat('Gollar', d.career.goals),
        stat('Assistlar', d.career.assists),
        stat('Kuboklar', d.career.trophies),
        stat('Penalti rekordi', `${d.bestPenaltyGoals}/10`),
      ),
      panel(
        'Mavsum maqsadi',
        h('p', {}, 'Champions League finalida g‘alaba qozonish'),
        progressBar(d.uclChampion ? 1 : 0.85, 'Mavsum maqsadi'),
        h('p', { class: 'muted' }, d.uclChampion ? 'BAJARILDI 🏆' : 'Final sizni kutmoqda'),
      ),
    ];
  });

export const achievementsScreen: ScreenFactory = (ctx) =>
  page(ctx, 'Achievements', () =>
    h('div', { class: 'stack' },
      ACHIEVEMENTS.map((a) => {
        const progress = ctx.state.progressOf(a.id);
        const claimed = ctx.state.value.claimed.includes(a.id);
        return panel(
          a.title,
          h('p', { class: 'muted' }, a.description),
          progressBar(progress / a.target, a.title),
          h('div', { class: 'row row--between' },
            h('span', {}, `${progress} / ${a.target}`),
            button(
              claimed ? 'Olingan ✓' : `Olish · ● ${formatShort(a.rewardCoins)}`,
              () => {
                if (ctx.state.claimAchievement(a.id)) ctx.toast('Mukofot olindi!');
              },
              'gold',
              claimed || progress < a.target,
            ),
          ),
        );
      }),
    ),
  );

export const settingsScreen: ScreenFactory = (ctx) =>
  page(ctx, 'Settings', () => {
    const s = ctx.state.value.settings;
    const toggle = (label: string, hint: string, key: 'sound' | 'haptics') =>
      h('label', { class: 'setting' },
        h('span', {}, h('strong', {}, label), h('small', {}, hint)),
        h('input', {
          type: 'checkbox', checked: s[key],
          onchange: (e) => ctx.state.updateSettings({ [key]: (e.target as HTMLInputElement).checked }),
        }),
      );
    const choice = <T extends string | number>(
      label: string,
      options: [T, string][],
      current: T,
      apply: (value: T) => void,
    ) =>
      h('div', { class: 'setting' },
        h('strong', {}, label),
        h('div', { class: 'segmented', role: 'group', 'aria-label': label },
          options.map(([value, text]) =>
            h('button', {
              type: 'button', class: value === current ? 'is-active' : '',
              'aria-pressed': String(value === current),
              onclick: () => apply(value),
            }, text),
          ),
        ),
      );
    return [
      panel(
        'O‘yin',
        choice<Difficulty>('Qiyinlik', [['easy', 'Oson'], ['normal', 'O‘rta'], ['hard', 'Qiyin']], s.difficulty,
          (difficulty) => ctx.state.updateSettings({ difficulty })),
        choice<number>('O‘yin davomiyligi', [[90, '1.5 daq'], [180, '3 daq'], [300, '5 daq']], s.matchLength,
          (matchLength) => ctx.state.updateSettings({ matchLength })),
        choice<Quality>('Grafika', [['low', 'Tejamkor'], ['high', 'Yuqori']], s.quality,
          (quality) => ctx.state.updateSettings({ quality })),
        toggle('Ovoz', 'Tribuna va effektlar', 'sound'),
        toggle('Vibratsiya', 'Qo‘llab-quvvatlaydigan qurilmalarda', 'haptics'),
      ),
      panel(
        'Ma’lumotlar',
        h('p', { class: 'muted' }, 'Progress shu brauzerda saqlanadi.'),
        button('Progressni o‘chirish', () => {
          if (window.confirm('Barcha progress o‘chiriladi. Davom etasizmi?')) ctx.state.reset();
        }, 'danger'),
      ),
    ];
  });
