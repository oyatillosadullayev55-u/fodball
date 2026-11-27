import { Sound } from './audio/Sound';
import { GameState } from './state/GameState';
import './styles/base.css';
import './styles/screens.css';
import './styles/game.css';
import type { AppContext } from './ui/context';
import { h } from './ui/dom';
import { createRouter } from './ui/router';
import { achievementsScreen, careerScreen, settingsScreen, transfersScreen } from './ui/screens/club';
import { championsScreen, tournamentsScreen, trainingScreen } from './ui/screens/events';
import { homeScreen } from './ui/screens/home';
import { matchScreen } from './ui/screens/match';
import { penaltyScreen } from './ui/screens/penalty';
import { storeScreen } from './ui/screens/store';
import { teamScreen } from './ui/screens/team';

/** `localStorage` taqiqlangan bo'lsa, murojaatning o'zi xato beradi. */
function safeStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

const state = new GameState(safeStorage());
const sound = new Sound(() => state.value.settings.sound);
state.subscribe(() => {
  if (!state.value.settings.sound) sound.stopCrowd();
});

const toasts = h('div', { class: 'toasts', role: 'status', 'aria-live': 'polite' });
document.body.append(toasts);

const context: AppContext = {
  state,
  sound,
  navigate: (route) => router.navigate(route),
  toast(message) {
    const toast = h('div', { class: 'toast' }, message);
    toasts.append(toast);
    window.setTimeout(() => toast.remove(), 2600);
  },
  buzz(pattern) {
    if (state.value.settings.haptics && navigator.userActivation?.hasBeenActive) {
      navigator.vibrate?.(pattern);
    }
  },
};

const router = createRouter(
  document.querySelector<HTMLElement>('#app')!,
  {
    home: homeScreen,
    match: matchScreen,
    penalty: penaltyScreen,
    training: trainingScreen,
    team: teamScreen,
    store: storeScreen,
    transfers: transfersScreen,
    career: careerScreen,
    achievements: achievementsScreen,
    tournaments: tournamentsScreen,
    champions: championsScreen,
    settings: settingsScreen,
  },
  () => context,
);

// Brauzer ovozni faqat foydalanuvchi harakatidan keyin yoqadi.
window.addEventListener('pointerdown', () => sound.unlock(), { once: true });
router.start();
