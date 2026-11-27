import { startLoop } from '../../core/loop';
import { PITCH } from '../../game/match/constants';
import { MatchEngine } from '../../game/match/MatchEngine';
import { InputController, type Action } from '../../input/InputController';
import { createJoystick } from '../../input/joystick';
import { MatchRenderer } from '../../render/MatchRenderer';
import { RIVAL_CLUB, RIVAL_SQUAD, USER_CLUB } from '../../state/data';
import type { Reward } from '../../state/GameState';
import { button, crest, formatNumber, modal } from '../components';
import type { ScreenFactory } from '../context';
import { h, icon, setText } from '../dom';
import { webglFallback } from './fallback';

export const matchScreen: ScreenFactory = (ctx, params) => {
  const isFinal = params.get('final') === '1';
  const { settings, lineup, formation } = ctx.state.value;
  const engine = new MatchEngine({
    home: { players: lineup.map((p) => ({ ...p })), formation },
    away: { players: RIVAL_SQUAD, formation: '4-3-3' },
    matchLength: settings.matchLength,
    difficulty: settings.difficulty,
  });

  // ---- HUD elementlari ----
  const score = h('b', { class: 'scoreboard__score' });
  const clock = h('span', { class: 'scoreboard__clock' });
  const possHome = h('span', {});
  const possLabel = h('small', {});
  const banner = h('div', { class: 'banner', role: 'status', 'aria-live': 'assertive' });
  const feed = h('ul', { class: 'feed', 'aria-live': 'polite' });
  const stamina = h('span', {});
  const power = h('span', {});
  const powerBar = h('div', { class: 'power' }, power);
  const minimap = h('canvas', { class: 'minimap', width: 210, height: 136, 'aria-hidden': 'true' });
  const hint = h('div', { class: 'hint' },
    'WASD — yurish · Shift — sprint · J/Space — zarba/tackle · K — pas/almashtirish · L — uzun pas · I — skill · Esc — pauza');

  let paused = false;
  let finished = false;
  let overlay: HTMLElement | null = null;

  // ---- Kiritma ----
  /** Kontekstli tugmalar: to'p bizda — hujum, aks holda — himoya. */
  const handleDown = (action: Action) => {
    if (action === 'pause') {
      setPaused(!paused);
      return;
    }
    if (paused || finished) return;
    ctx.sound.unlock();
    const attacking = engine.userHasBall;
    switch (action) {
      case 'primary': if (attacking) engine.startCharge(); else engine.tackle(); break;
      case 'secondary': if (attacking) engine.pass(); else engine.switchPlayer(); break;
      case 'lob': engine.longPass(); break;
      case 'skill': engine.skillMove(); break;
      case 'switch': engine.switchPlayer(); break;
    }
  };
  const input = new InputController({
    down: handleDown,
    up: (action) => {
      if (action === 'primary' && !paused) engine.releaseShot();
    },
  });

  const touchButton = (action: Action, extra: string) => {
    const el = h('button', { type: 'button', class: `pad ${extra}` });
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      el.setPointerCapture(e.pointerId);
      handleDown(action);
    });
    const up = () => { if (action === 'primary') engine.releaseShot(); };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    return el;
  };
  const primary = touchButton('primary', 'pad--primary');
  const secondary = touchButton('secondary', 'pad--secondary');
  const lob = touchButton('lob', 'pad--lob');
  const skill = touchButton('skill', 'pad--skill');
  const sprint = h('button', { type: 'button', class: 'pad pad--sprint' }, 'SPRINT');
  sprint.addEventListener('pointerdown', (e) => {
    sprint.setPointerCapture(e.pointerId);
    input.setTouchSprint(true);
  });
  for (const type of ['pointerup', 'pointercancel'] as const) {
    sprint.addEventListener(type, () => input.setTouchSprint(false));
  }

  const element = h(
    'div',
    { class: 'game' },
    h('div', { class: 'hud' },
      h('div', { class: 'scoreboard' },
        crest(USER_CLUB, 26), h('span', {}, USER_CLUB.short), score,
        h('span', {}, RIVAL_CLUB.short), crest(RIVAL_CLUB, 26), clock,
      ),
      h('div', { class: 'possession' }, possHome),
      possLabel,
    ),
    h('button', { type: 'button', class: 'icon-btn game__pause', 'aria-label': 'Pauza', onclick: () => setPaused(true) }, icon('pause')),
    feed,
    banner,
    h('div', { class: 'hud__corner' }, minimap, h('div', { class: 'stamina', title: 'Chidamlilik' }, stamina)),
    hint,
    createJoystick((x, z) => input.setStick(x, z)),
    h('div', { class: 'pads' }, powerBar, skill, lob, secondary, primary, sprint),
  );

  let renderer: MatchRenderer;
  try {
    renderer = new MatchRenderer(element, engine, settings.quality);
  } catch (error) {
    input.dispose();
    return webglFallback(ctx, error);
  }

  // ---- Hodisalar: ovoz va vibratsiya ----
  engine.on((event) => {
    switch (event.type) {
      case 'kick': ctx.sound.kick(event.strength); break;
      case 'post': ctx.sound.post(); ctx.sound.cheer(0.5); break;
      case 'save': ctx.sound.cheer(0.45); break;
      case 'goal': ctx.sound.cheer(1); ctx.sound.whistle(); ctx.buzz([60, 40, 120]); break;
      case 'tackle': if (event.success) ctx.buzz(25); break;
      case 'whistle': ctx.sound.whistle(event.kind === 'full' ? 3 : event.kind === 'half' ? 2 : 1); break;
    }
  });
  ctx.sound.startCrowd();

  function setPaused(next: boolean): void {
    if (finished) return;
    paused = next;
    input.reset();
    engine.cancelCharge();
    overlay?.remove();
    overlay = null;
    if (!paused) return;
    overlay = modal('Pauza', statsTable(), [
      button('Davom etish', () => setPaused(false)),
      button('Chiqish', () => ctx.navigate('home'), 'danger'),
    ]);
    element.append(overlay);
    overlay.querySelector('button')?.focus();
  }

  function statsTable(): HTMLElement {
    const s = engine.stats;
    const rows: [string, number | string, number | string][] = [
      ['Egalik', `${engine.possessionPercent(0)}%`, `${engine.possessionPercent(1)}%`],
      ['Zarbalar', s.shots[0], s.shots[1]],
      ['Aniq zarbalar', s.onTarget[0], s.onTarget[1]],
      ['Seyvlar', s.saves[0], s.saves[1]],
      ['Burchak', s.corners[0], s.corners[1]],
      ['Tackle', s.tackles[0], s.tackles[1]],
      ['Faul', s.fouls[0], s.fouls[1]],
    ];
    return h('table', { class: 'table table--stats' },
      h('thead', {}, h('tr', {}, h('th', {}, USER_CLUB.short), h('th', {}, ''), h('th', {}, RIVAL_CLUB.short))),
      h('tbody', {}, rows.map(([label, a, b]) => h('tr', {}, h('td', {}, a), h('th', {}, label), h('td', {}, b)))),
    );
  }

  function finishMatch(): void {
    finished = true;
    input.reset();
    const [goalsFor, goalsAgainst] = engine.score;
    const reward: Reward = ctx.state.recordMatch({ goalsFor, goalsAgainst, assists: engine.assists, isFinal });
    const title = goalsFor > goalsAgainst ? 'G‘ALABA!' : goalsFor === goalsAgainst ? 'DURANG' : 'MAG‘LUBIYAT';
    overlay?.remove();
    overlay = modal(
      title,
      [
        h('div', { class: 'big-number' }, `${goalsFor} - ${goalsAgainst}`),
        statsTable(),
        h('p', {}, `+${formatNumber(reward.coins)} tanga · +${reward.xp} XP${reward.gems ? ` · +${reward.gems} gem` : ''}`),
      ],
      isFinal && goalsFor > goalsAgainst
        ? button('Kubokni ko‘tarish 🏆', () => ctx.navigate('champions'), 'gold')
        : [
            button('Yana o‘ynash', () => window.dispatchEvent(new Event('app:reload'))),
            button('Menyu', () => ctx.navigate('home'), 'ghost'),
          ],
    );
    element.append(overlay);
  }

  // ---- HUD yangilash ----
  const map = minimap.getContext('2d')!;
  let feedKey = '';
  function updateHud(): void {
    const { minute, second } = engine.clock;
    setText(score, `${engine.score[0]} - ${engine.score[1]}`);
    setText(clock, `${String(minute).padStart(2, '0')}:${String(second).padStart(2, '0')}`);
    const possession = engine.possessionPercent(0);
    possHome.style.width = `${possession}%`;
    setText(possLabel, `Egalik ${possession}% · ${100 - possession}%`);
    stamina.style.width = `${engine.stamina * 100}%`;
    powerBar.classList.toggle('is-visible', engine.charging);
    power.style.width = `${engine.charge * 100}%`;

    let headline = '';
    let sub = '';
    if (engine.phase === 'kickoff') headline = 'KICK OFF';
    else if (engine.phase === 'halftime') headline = 'HALF TIME';
    else if (engine.phase === 'goal' && engine.lastGoal) {
      headline = 'GOAL!';
      const { scorer, assist, ownGoal } = engine.lastGoal;
      sub = ownGoal ? `${scorer} (avtogol)` : assist ? `${scorer} · assist: ${assist}` : scorer;
    } else if (engine.deadBall && engine.deadBall.age < 1.4) {
      headline = { throwIn: 'THROW-IN', corner: 'CORNER', goalKick: 'GOAL KICK', freeKick: 'FREE KICK', penalty: 'PENALTY!' }[engine.deadBall.kind];
    }
    const key = headline + sub;
    if (banner.dataset['key'] !== key) {
      banner.dataset['key'] = key;
      banner.className = `banner${engine.phase === 'goal' ? ' banner--goal' : ''}${engine.lastGoal?.team === 1 && engine.phase === 'goal' ? ' banner--away' : ''}`;
      banner.replaceChildren(...(headline ? [h('strong', {}, headline), h('span', {}, sub)] : []));
    }

    const visible = engine.commentary.filter((c) => c.age < 5).slice(-3);
    const nextFeed = visible.map((c) => c.id).join();
    if (nextFeed !== feedKey) {
      feedKey = nextFeed;
      feed.replaceChildren(...visible.map((c) => h('li', { class: `feed--${c.team}` }, c.text)));
    }

    const attacking = engine.userHasBall;
    setText(primary, attacking ? 'SHOOT' : 'TACKLE');
    setText(secondary, attacking ? 'PASS' : 'SWITCH');
    setText(lob, 'LOB');
    setText(skill, 'SKILL');
    lob.disabled = skill.disabled = !attacking;
    drawMinimap();
  }

  function drawMinimap(): void {
    const { width: w, height: ht } = minimap;
    const px = (x: number) => ((x + PITCH.halfLength) / (PITCH.halfLength * 2)) * (w - 8) + 4;
    const py = (z: number) => ((z + PITCH.halfWidth) / (PITCH.halfWidth * 2)) * (ht - 8) + 4;
    map.clearRect(0, 0, w, ht);
    map.strokeStyle = 'rgba(255,255,255,0.45)';
    map.strokeRect(4, 4, w - 8, ht - 8);
    map.beginPath();
    map.moveTo(w / 2, 4);
    map.lineTo(w / 2, ht - 4);
    map.stroke();
    const dot = (x: number, z: number, r: number, color: string) => {
      map.fillStyle = color;
      map.beginPath();
      map.arc(px(x), py(z), r, 0, Math.PI * 2);
      map.fill();
    };
    for (const p of engine.players) {
      dot(p.pos.x, p.pos.z, 4, p === engine.controlled ? '#c8ff4d' : p.team === 0 ? '#ffffff' : '#ff4d5e');
    }
    dot(engine.ball.pos.x, engine.ball.pos.z, 3, '#ffc542');
  }

  const loop = startLoop(
    (dt) => {
      if (paused || finished) return;
      engine.setInput(input.move);
      engine.step(dt);
      if (engine.phase === 'fulltime') finishMatch();
    },
    (dt) => {
      input.pollGamepad();
      updateHud();
      renderer.render(paused ? 0 : dt);
    },
  );

  const abort = new AbortController();
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && !paused) setPaused(true);
  }, { signal: abort.signal });

  // Faqat ishlab chiqish rejimida: konsol va brauzer testlari uchun.
  if (import.meta.env.DEV) Object.assign(window, { __match: engine });

  return {
    element,
    dispose() {
      loop.stop();
      abort.abort();
      input.dispose();
      renderer.dispose();
      ctx.sound.stopCrowd();
    },
  };
};
