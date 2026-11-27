/** Turnir, mashg'ulot va chempionlik ekranlari. */
import { RIVAL_CLUB, USER_CLUB } from '../../state/data';
import { button, crest, page, panel } from '../components';
import type { ScreenFactory } from '../context';
import { h, icon, setText } from '../dom';

function countdown(until: number): string {
  const total = Math.max(0, Math.floor((until - Date.now()) / 1000));
  if (total === 0) return 'Final boshlandi!';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${Math.floor(total / 86400)}d ${pad(Math.floor(total / 3600) % 24)}h ${pad(Math.floor(total / 60) % 60)}m ${pad(total % 60)}s`;
}

export const tournamentsScreen: ScreenFactory = (ctx) => {
  const clock = h('div', { class: 'countdown', role: 'timer' }, countdown(ctx.state.value.finalAt));
  const timer = window.setInterval(() => setText(clock, countdown(ctx.state.value.finalAt)), 1000);
  const screen = page(
    ctx,
    'Tournaments',
    () =>
      panel(
        'CHAMPIONS LEAGUE · THE FINAL',
        h('div', { class: 'versus versus--big' },
          h('div', {}, crest(USER_CLUB, 84), h('b', {}, USER_CLUB.name)),
          h('span', {}, 'VS'),
          h('div', {}, crest(RIVAL_CLUB, 84), h('b', {}, RIVAL_CLUB.name)),
        ),
        clock,
        h('p', { class: 'muted center' }, 'G‘alaba mukofoti: +500,000 tanga, +250 gem va kubok'),
        button('PLAY FINAL NOW', () => { location.hash = '#/match?final=1'; }, 'gold'),
      ),
    { background: 'champions' },
  );
  return {
    element: screen.element,
    dispose: () => {
      window.clearInterval(timer);
      screen.dispose?.();
    },
  };
};

export const trainingScreen: ScreenFactory = (ctx) =>
  page(ctx, 'Training', () =>
    panel(
      'Penalty Practice',
      h('p', {}, '10 ta penalti. Zarba kuchini va aniqligini mashq qiling.'),
      h('ul', { class: 'muted' },
        h('li', {}, 'Nishonni sichqoncha yoki barmoq bilan tanlang.'),
        h('li', {}, 'Bosib turing — kuch to‘planadi, qo‘yib yuboring — zarba.'),
        h('li', {}, 'Juda kuchli zarba nishondan og‘adi.'),
      ),
      h('p', { class: 'muted' }, `Mukofot: har gol uchun 5,000 tanga · Rekord ${ctx.state.value.bestPenaltyGoals}/10`),
      button([icon('play', 18), ' START TRAINING'], () => ctx.navigate('penalty')),
    ),
  );

export const championsScreen: ScreenFactory = (ctx) => ({
  element: h(
    'div',
    { class: 'page page--champions champions' },
    h('div', { class: 'champions__box' },
      icon('trophy', 96),
      h('h1', {}, 'CHAMPIONS!'),
      h('p', {}, `${USER_CLUB.name} — Yevropa chempioni`),
      h('p', { class: 'muted' }, '+650,000 tanga · +250 gem'),
      button('Continue', () => ctx.navigate('home'), 'gold'),
    ),
  ),
});
