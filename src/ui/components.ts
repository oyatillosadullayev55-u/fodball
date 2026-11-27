import { USER_CLUB } from '../state/data';
import type { Club, Player } from '../state/types';
import type { AppContext, Route, Screen } from './context';
import { h, icon, type Child, type IconName } from './dom';

export const formatNumber = (n: number): string => n.toLocaleString('en-US');

export function formatShort(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(n >= 100_000_000 ? 0 : 1)}M`;
  if (n >= 1000) return `${Math.round(n / 1000)}K`;
  return String(n);
}

export const initials = (name: string): string => {
  const parts = name.replace(/\./g, '').split(' ').filter(Boolean);
  if (parts.length < 2) return (parts[0] ?? '?').slice(0, 2).toUpperCase();
  return (parts[0]![0]! + parts[parts.length - 1]![0]!).toUpperCase();
};

export function button(
  label: Child,
  onClick: () => void,
  variant: 'primary' | 'gold' | 'ghost' | 'danger' = 'primary',
  disabled = false,
): HTMLButtonElement {
  return h('button', { type: 'button', class: `btn btn--${variant}`, disabled, onclick: onClick }, label);
}

export function crest(club: Club, size = 40): HTMLElement {
  return h(
    'span',
    {
      class: 'crest',
      style: `--a:${club.colors[0]};--b:${club.colors[1]};--size:${size}px`,
      title: club.name,
    },
    h('span', {}, club.short),
  );
}

export function currencies(ctx: AppContext): HTMLElement {
  const { coins, gems } = ctx.state.value;
  return h(
    'div',
    { class: 'currencies' },
    h('span', { class: 'pill pill--gold', title: `${formatNumber(coins)} coins` }, '● ', formatShort(coins)),
    h('span', { class: 'pill pill--blue', title: `${formatNumber(gems)} gems` }, '◆ ', formatNumber(gems)),
  );
}

export function playerCard(
  player: Player,
  options: { onClick?: () => void; selected?: boolean; footer?: Child; compact?: boolean } = {},
): HTMLElement {
  const { onClick, selected, footer, compact } = options;
  const content: Child[] = [
    h('span', { class: 'card__rating' }, player.rating),
    h('span', { class: 'card__avatar' }, initials(player.name)),
    h('span', { class: 'card__name' }, player.name),
    h('span', { class: 'card__meta' }, `${player.position} · #${player.number}`),
    !compact &&
      h(
        'span',
        { class: 'card__stats' },
        (['pace', 'shooting', 'passing', 'defending'] as const).map((key) =>
          h('span', {}, h('b', {}, player[key]), ` ${key.slice(0, 3).toUpperCase()}`),
        ),
      ),
    footer,
  ];
  const props = {
    class: `card${selected ? ' is-selected' : ''}${compact ? ' card--compact' : ''}`,
    style: `--accent:${player.color}`,
  };
  return onClick
    ? h('button', { ...props, type: 'button', 'aria-pressed': String(Boolean(selected)), onclick: onClick }, content)
    : h('div', props, content);
}

export function progressBar(ratio: number, label: string): HTMLElement {
  const percent = Math.round(Math.min(1, Math.max(0, ratio)) * 100);
  return h(
    'div',
    { class: 'bar', role: 'progressbar', 'aria-label': label, 'aria-valuenow': percent, 'aria-valuemin': 0, 'aria-valuemax': 100 },
    h('span', { style: `width:${percent}%` }),
  );
}

export function panel(title: string | null, ...children: Child[]): HTMLElement {
  return h('section', { class: 'panel' }, title && h('h2', { class: 'panel__title' }, title), children);
}

export function menuTile(
  ctx: AppContext,
  route: Route,
  iconName: IconName,
  title: string,
  subtitle: string,
  badge?: number,
): HTMLElement {
  return h(
    'button',
    { type: 'button', class: 'tile', onclick: () => ctx.navigate(route) },
    icon(iconName, 28),
    h('span', { class: 'tile__text' }, h('strong', {}, title), h('small', {}, subtitle)),
    badge ? h('span', { class: 'tile__badge' }, badge) : null,
  );
}

/**
 * Standart sahifa: sarlavha + valyuta + tarkib. Holat o'zgarsa tarkib qayta
 * chiziladi (aylantirish holati saqlanadi).
 */
export function page(
  ctx: AppContext,
  title: string,
  render: (refresh: () => void) => Child,
  options: { background?: 'stadium' | 'champions' } = {},
): Screen {
  const wallet = h('div', {});
  const body = h('main', { class: 'page__body' });
  const element = h(
    'div',
    { class: `page page--${options.background ?? 'stadium'}` },
    h(
      'header',
      { class: 'page__header' },
      h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Orqaga', onclick: () => ctx.navigate('home') }, icon('back')),
      h('h1', {}, title),
      wallet,
    ),
    body,
  );
  const refresh = () => {
    const scroll = element.scrollTop;
    wallet.replaceChildren(currencies(ctx));
    const content = h('div', { class: 'page__content' }, render(refresh));
    body.replaceChildren(content);
    element.scrollTop = scroll;
  };
  refresh();
  const unsubscribe = ctx.state.subscribe(refresh);
  return { element, dispose: unsubscribe };
}

export function modal(title: string, body: Child, actions: Child): HTMLElement {
  return h(
    'div',
    { class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
    h('div', { class: 'modal__box' }, h('h2', {}, title), body, h('div', { class: 'modal__actions' }, actions)),
  );
}

export const clubLabel = (club: Club): string =>
  club.id === USER_CLUB.id ? `${club.name} (siz)` : club.name;
