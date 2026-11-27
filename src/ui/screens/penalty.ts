import { startLoop } from '../../core/loop';
import { MIN_POWER, PenaltyEngine, TOTAL_SHOTS, type ShotResult } from '../../game/penalty/PenaltyEngine';
import { PenaltyRenderer } from '../../render/PenaltyRenderer';
import { button, formatNumber, modal } from '../components';
import type { ScreenFactory } from '../context';
import { h, icon, setText } from '../dom';
import { webglFallback } from './fallback';

const LABEL: Record<ShotResult, string> = { goal: 'GOAL!', saved: 'SAVED', post: 'POST!', miss: 'MISS' };

export const penaltyScreen: ScreenFactory = (ctx) => {
  const game = new PenaltyEngine(ctx.state.value.settings.difficulty);
  const goals = h('b', {});
  const shot = h('b', {});
  const streak = h('b', {});
  const dots = Array.from({ length: TOTAL_SHOTS }, () => h('i', {}));
  const power = h('span', {});
  const powerBar = h('div', { class: 'power power--wide' }, power);
  const banner = h('div', { class: 'banner', role: 'status', 'aria-live': 'assertive' });
  const stat = (label: string, value: HTMLElement) => h('div', {}, h('small', {}, label), value);

  const element = h(
    'div',
    { class: 'game game--penalty', tabindex: 0 },
    h('div', { class: 'hud' },
      h('div', { class: 'penalty-score' }, stat('GOALS', goals), stat('SHOT', shot), stat('STREAK', streak)),
      h('div', { class: 'dots', 'aria-hidden': 'true' }, dots),
    ),
    h('button', { type: 'button', class: 'icon-btn game__back', 'aria-label': 'Menyu', onclick: () => ctx.navigate('home') }, icon('back')),
    banner,
    h('div', { class: 'hint hint--center' }, 'Nishonga oling, bosib turing (kuch) va qo‘yib yuboring · Klaviatura: strelkalar + Space'),
    powerBar,
  );

  let renderer: PenaltyRenderer;
  try {
    renderer = new PenaltyRenderer(element, game, ctx.state.value.settings.quality);
  } catch (error) {
    return webglFallback(ctx, error);
  }

  const abort = new AbortController();
  const { signal } = abort;
  const aimAt = (e: PointerEvent) => {
    const point = renderer.screenToGoal(e.clientX, e.clientY);
    if (point) game.setAim(point.x, point.y);
  };
  const canvas = element.querySelector('canvas')!;
  canvas.addEventListener('pointerdown', (e) => {
    ctx.sound.unlock();
    ctx.sound.startCrowd();
    canvas.setPointerCapture(e.pointerId);
    aimAt(e);
    game.beginAim();
  }, { signal });
  canvas.addEventListener('pointermove', (e) => {
    // Sensorda faqat bosib turilganda, sichqonchada har doim.
    if (e.pointerType === 'mouse' || e.buttons) aimAt(e);
  }, { signal });
  canvas.addEventListener('pointerup', () => { if (game.phase === 'aiming') game.shoot(); }, { signal });
  canvas.addEventListener('pointercancel', () => game.cancelAim(), { signal });

  const held = new Set<string>();
  window.addEventListener('keydown', (e) => {
    if (e.code.startsWith('Arrow')) {
      e.preventDefault();
      held.add(e.code);
    } else if (e.code === 'Space' && !element.querySelector('.modal')) {
      e.preventDefault();
      if (!e.repeat) {
        ctx.sound.startCrowd();
        game.beginAim();
      }
    } else if (e.code === 'Escape') {
      ctx.navigate('home');
    }
  }, { signal });
  window.addEventListener('keyup', (e) => {
    held.delete(e.code);
    if (e.code === 'Space' && game.phase === 'aiming') game.shoot();
  }, { signal });
  window.addEventListener('blur', () => { held.clear(); game.cancelAim(); }, { signal });

  let overlay: HTMLElement | null = null;
  game.on((event) => {
    if (event.type === 'kick') ctx.sound.kick(event.power);
    if (event.type === 'result') {
      if (event.result === 'goal') {
        ctx.sound.cheer(1);
        ctx.buzz([50, 40, 90]);
      } else if (event.result === 'post') ctx.sound.post();
      else ctx.sound.cheer(0.3);
    }
    if (event.type === 'over') {
      ctx.sound.whistle(3);
      const reward = ctx.state.recordPenalties(game.goals, game.bestStreak);
      overlay = modal(
        'FULL TIME',
        [
          h('div', { class: 'big-number' }, `${game.goals}/${TOTAL_SHOTS}`),
          h('p', {}, `Aniqlik ${game.accuracy}% · Eng uzun seriya ${game.bestStreak}`),
          h('p', {}, `+${formatNumber(reward.coins)} tanga · +${reward.xp} XP`),
        ],
        [
          button('PLAY AGAIN', () => { overlay?.remove(); game.restart(); }),
          button('CLUB', () => ctx.navigate('home'), 'ghost'),
        ],
      );
      element.append(overlay);
      overlay.querySelector('button')?.focus();
    }
  });

  const loop = startLoop(
    (dt) => {
      const dx = Number(held.has('ArrowRight')) - Number(held.has('ArrowLeft'));
      const dy = Number(held.has('ArrowUp')) - Number(held.has('ArrowDown'));
      if (dx || dy) game.setAim(game.aim.x + dx * 4 * dt, game.aim.y + dy * 2.2 * dt);
      game.step(dt);
    },
    (dt) => {
      setText(goals, String(game.goals));
      setText(shot, `${Math.min(TOTAL_SHOTS, game.history.length + (game.phase === 'ready' || game.phase === 'aiming' || game.phase === 'flying' ? 1 : 0))}/${TOTAL_SHOTS}`);
      setText(streak, `×${game.streak}`);
      dots.forEach((dot, i) => { dot.className = game.history[i] ?? ''; });
      powerBar.classList.toggle('is-visible', game.phase === 'aiming');
      power.style.width = `${((game.power - MIN_POWER) / (1 - MIN_POWER)) * 100}%`;
      const result = game.phase === 'result' && game.lastResult ? LABEL[game.lastResult] : '';
      if (banner.dataset['key'] !== result) {
        banner.dataset['key'] = result;
        banner.className = `banner${game.lastResult === 'goal' ? ' banner--goal' : ' banner--away'}`;
        banner.replaceChildren(...(result ? [h('strong', {}, result)] : []));
      }
      renderer.render(dt);
    },
  );

  if (import.meta.env.DEV) Object.assign(window, { __penalty: game });

  return {
    element,
    dispose() {
      loop.stop();
      abort.abort();
      renderer.dispose();
      ctx.sound.stopCrowd();
    },
  };
};
