import { PACKS } from '../../state/data';
import type { Pack } from '../../state/types';
import { button, formatNumber, modal, page, panel, playerCard } from '../components';
import type { ScreenFactory } from '../context';
import { h, icon } from '../dom';

export const storeScreen: ScreenFactory = (ctx) => {
  let reveal: HTMLElement | null = null;

  const open = (pack: Pack) => {
    const result = ctx.state.openPack(pack.id);
    if (!result.ok) {
      ctx.toast('Mablag‘ yetarli emas');
      return;
    }
    ctx.sound.whistle();
    ctx.buzz([30, 40, 60]);
    reveal?.remove();
    reveal = modal(
      pack.name,
      h(
        'div',
        { class: 'cards reveal' },
        result.cards.map(({ player, duplicateCoins }, i) => {
          const card = playerCard(player, {
            footer: h(
              'span',
              { class: `pill ${duplicateCoins ? 'pill--gold' : 'pill--lime'}` },
              duplicateCoins ? `Takror · +${formatNumber(duplicateCoins)}` : 'YANGI',
            ),
          });
          card.style.animationDelay = `${i * 0.18}s`;
          return card;
        }),
      ),
      button('Davom etish', () => reveal?.remove()),
    );
    screen.element.append(reveal);
    reveal.querySelector('button')?.focus();
  };

  const screen = page(ctx, 'Store', () => {
    const data = ctx.state.value;
    const claimed = data.demoClaimedOn === new Date().toDateString();
    return [
      h(
        'div',
        { class: 'grid' },
        PACKS.map((pack) =>
          h(
            'article',
            { class: 'pack', style: `--accent:${pack.accent}` },
            h('span', { class: 'pill' }, pack.tag),
            h('div', { class: 'pack__art' }, icon('star', 56)),
            h('h2', {}, pack.name),
            button(
              `${pack.currency === 'coins' ? '●' : '◆'} ${formatNumber(pack.price)}`,
              () => open(pack),
              pack.currency === 'coins' ? 'primary' : 'gold',
              data[pack.currency] < pack.price,
            ),
          ),
        ),
      ),
      panel(
        'Kunlik bonus',
        h('p', { class: 'muted' }, 'Bu demo o‘yin: haqiqiy pul to‘lovi yo‘q. Kuniga bir marta 250,000 tanga va 100 gem oling.'),
        button(claimed ? 'Bugungi bonus olingan' : 'Bonusni olish', () => {
          if (ctx.state.claimDailyBonus()) ctx.toast('Bonus qo‘shildi!');
        }, 'gold', claimed),
      ),
    ];
  });
  return screen;
};
