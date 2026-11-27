import { CLUBS, PROFILE, RIVAL_CLUB, USER_CLUB } from '../../state/data';
import { points } from '../../state/GameState';
import { button, crest, currencies, menuTile, panel, progressBar } from '../components';
import type { ScreenFactory } from '../context';
import { h, icon } from '../dom';

export const homeScreen: ScreenFactory = (ctx) => {
  const element = h('div', { class: 'page home' });

  const refresh = () => {
    const data = ctx.state.value;
    const claimable = ctx.state.claimableCount();
    element.replaceChildren(
      h(
        'header',
        { class: 'home__top' },
        h(
          'div',
          { class: 'profile' },
          crest(USER_CLUB, 52),
          h(
            'div',
            {},
            h('strong', {}, PROFILE.name),
            h('small', {}, `${PROFILE.handle} · Level ${data.level}`),
            progressBar(data.xp / data.xpMax, 'Tajriba'),
          ),
        ),
        h('span', { class: 'brand' }, 'FODBALL', h('em', {}, '3D')),
        h(
          'div',
          { class: 'home__wallet' },
          currencies(ctx),
          h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Sozlamalar', onclick: () => ctx.navigate('settings') }, icon('gear')),
        ),
      ),
      h(
        'main',
        { class: 'home__grid' },
        h(
          'nav',
          { class: 'home__menu', 'aria-label': 'Asosiy menyu' },
          menuTile(ctx, 'team', 'shield', 'My Club', 'Tarkib va taktika'),
          menuTile(ctx, 'career', 'chart', 'Career', 'Statistika'),
          menuTile(ctx, 'tournaments', 'trophy', 'Tournaments', 'UCL finali'),
          menuTile(ctx, 'training', 'target', 'Training', 'Penalti 3D'),
          menuTile(ctx, 'store', 'bag', 'Store', 'Paketlar va bonus'),
          menuTile(ctx, 'transfers', 'swap', 'Transfers', 'Yulduzlar bozori'),
          menuTile(ctx, 'achievements', 'star', 'Achievements', 'Mukofotlar', claimable),
        ),
        h(
          'section',
          { class: 'hero' },
          h('div', { class: 'hero__copy' },
            h('span', { class: 'pill pill--lime' }, '11 × 11 · LIVE 3D'),
            h('h1', {}, 'Maydon', h('br'), 'seniki'),
            h('p', {}, `Jamoa kuchi ${ctx.state.teamPower.toFixed(1)} · Sxema ${data.formation}`),
            h('div', { class: 'row' },
              button([icon('play', 18), ' PLAY MATCH'], () => ctx.navigate('match')),
              button('PENALTI', () => ctx.navigate('penalty'), 'ghost'),
            ),
          ),
        ),
        h(
          'aside',
          { class: 'home__side' },
          panel(
            data.uclChampion ? 'CHEMPION' : 'NEXT MATCH · UCL FINAL',
            h('div', { class: 'versus' }, crest(USER_CLUB, 58), h('b', {}, 'VS'), crest(RIVAL_CLUB, 58)),
            button(data.uclChampion ? 'Qayta o‘ynash' : 'Finalni o‘ynash', () => ctx.navigate('tournaments'), 'gold'),
          ),
          panel(
            'LALIGA',
            h(
              'table',
              { class: 'table' },
              h('thead', {}, h('tr', {}, ['#', 'Klub', 'O', 'G', 'D', 'M', 'Ochko'].map((t) => h('th', {}, t)))),
              h(
                'tbody',
                {},
                data.table.map((row, i) =>
                  h(
                    'tr',
                    { class: row.clubId === USER_CLUB.id ? 'is-user' : '' },
                    [i + 1, CLUBS[row.clubId]!.short, row.played, row.won, row.drawn, row.lost, points(row)].map(
                      (value) => h('td', {}, value),
                    ),
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  };

  refresh();
  return { element, dispose: ctx.state.subscribe(refresh) };
};
