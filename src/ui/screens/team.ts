import { upgradeCost } from '../../state/GameState';
import { FORMATIONS, FORMATION_NAMES } from '../../state/formations';
import { button, formatShort, initials, page, panel, playerCard } from '../components';
import type { ScreenFactory } from '../context';
import { h, type Child } from '../dom';

type Tab = 'squad' | 'upgrades';

export const teamScreen: ScreenFactory = (ctx) => {
  let tab: Tab = 'squad';
  let selected: string | null = null;

  return page(ctx, 'My Club', (refresh) => {
    const { lineup, reserves, formation, coins } = ctx.state.value;

    const choose = (id: string) => {
      ctx.sound.click();
      if (selected === null || selected === id) {
        selected = selected === id ? null : id;
        refresh();
        return;
      }
      const other = selected;
      selected = null;
      if (!ctx.state.swapPlayers(other, id)) {
        ctx.toast('Darvozabon faqat darvoza o‘rnida o‘ynaydi');
        refresh();
      }
    };

    const tabs = h(
      'div',
      { class: 'tabs', role: 'tablist' },
      ([['squad', 'Tarkib'], ['upgrades', 'Upgrades']] as const).map(([id, label]) =>
        h('button', {
          type: 'button', role: 'tab', 'aria-selected': String(tab === id),
          class: tab === id ? 'is-active' : '',
          onclick: () => { tab = id; refresh(); },
        }, label),
      ),
    );

    let content: Child;
    if (tab === 'squad') {
      const pitch = h(
        'div',
        { class: 'pitch' },
        lineup.map((player, i) => {
          const slot = FORMATIONS[formation][i]!;
          return h(
            'button',
            {
              type: 'button',
              class: `chip${selected === player.id ? ' is-selected' : ''}`,
              style: `left:${50 + slot.x * 42}%;top:${50 + slot.y * 43}%;--accent:${player.color}`,
              'aria-label': `${player.name}, ${slot.role}, reyting ${player.rating}`,
              onclick: () => choose(player.id),
            },
            h('span', { class: 'chip__avatar' }, initials(player.name), h('b', {}, player.rating)),
            h('span', { class: 'chip__role' }, slot.role),
            h('span', { class: 'chip__name' }, player.name),
          );
        }),
      );
      content = h(
        'div',
        { class: 'team' },
        pitch,
        h(
          'div',
          { class: 'stack' },
          panel(
            'Team Power',
            h('div', { class: 'big-number' }, ctx.state.teamPower.toFixed(1)),
            h(
              'div',
              { class: 'segmented', role: 'group', 'aria-label': 'Sxema' },
              FORMATION_NAMES.map((name) =>
                h('button', {
                  type: 'button', class: name === formation ? 'is-active' : '',
                  'aria-pressed': String(name === formation),
                  onclick: () => { selected = null; ctx.state.setFormation(name); },
                }, name),
              ),
            ),
            button('Auto lineup', () => { selected = null; ctx.state.autoLineup(); ctx.toast('Eng kuchli tarkib tanlandi'); }),
            h('p', { class: 'muted' }, 'Almashtirish: avval bir o‘yinchini, keyin ikkinchisini bosing.'),
          ),
          panel(
            `Zaxira (${reserves.length})`,
            h('div', { class: 'cards cards--small' },
              reserves.map((p) => playerCard(p, { compact: true, selected: selected === p.id, onClick: () => choose(p.id) })),
            ),
          ),
        ),
      );
    } else {
      content = h(
        'div',
        { class: 'cards' },
        ctx.state.allPlayers().map((player) => {
          const cost = upgradeCost(player);
          return playerCard(player, {
            footer:
              player.rating >= 99
                ? h('span', { class: 'pill pill--gold' }, 'MAX')
                : button(`+1 · ${formatShort(cost)}`, () => {
                    if (ctx.state.upgradePlayer(player.id)) ctx.sound.click();
                  }, 'primary', coins < cost),
          });
        }),
      );
    }
    return [tabs, content];
  });
};
