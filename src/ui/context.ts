import type { Sound } from '../audio/Sound';
import type { GameState } from '../state/GameState';

export interface AppContext {
  state: GameState;
  sound: Sound;
  navigate(route: Route): void;
  toast(message: string): void;
  buzz(pattern: number | number[]): void;
}

export type Route =
  | 'home' | 'match' | 'training' | 'penalty' | 'team' | 'store' | 'transfers'
  | 'career' | 'achievements' | 'tournaments' | 'champions' | 'settings';

export interface Screen {
  element: HTMLElement;
  /** Ekran yopilganda resurslarni bo'shatadi. */
  dispose?(): void;
}

export interface ScreenFactory {
  (ctx: AppContext, params: URLSearchParams): Screen;
}
