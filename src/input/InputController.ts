/**
 * Klaviatura, sensor (joystick/tugmalar) va gamepad'ni yagona "harakat + buyruq"
 * ko'rinishiga keltiradi. O'yin ekrani qaysi qurilma ishlatilganini bilmaydi.
 */
export type Action = 'primary' | 'secondary' | 'lob' | 'skill' | 'switch' | 'pause';

export interface ActionHandler {
  down(action: Action): void;
  up(action: Action): void;
}

const MOVE_KEYS: Record<string, [x: number, z: number]> = {
  KeyW: [0, -1], ArrowUp: [0, -1],
  KeyS: [0, 1], ArrowDown: [0, 1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0],
  KeyD: [1, 0], ArrowRight: [1, 0],
};

const ACTION_KEYS: Record<string, Action> = {
  KeyJ: 'primary', Space: 'primary',
  KeyK: 'secondary',
  KeyL: 'lob',
  KeyI: 'skill',
  KeyQ: 'switch',
  Escape: 'pause', KeyP: 'pause',
};

const PAD_BUTTONS: [index: number, action: Action][] = [
  [1, 'primary'], [0, 'secondary'], [2, 'lob'], [3, 'skill'], [4, 'switch'], [9, 'pause'],
];

export class InputController {
  private readonly keys = new Set<string>();
  private readonly padDown = new Set<Action>();
  private readonly abort = new AbortController();
  private readonly handler: ActionHandler;
  private stick = { x: 0, z: 0 };
  private touchSprint = false;
  private pad = { x: 0, z: 0, sprint: false };

  constructor(handler: ActionHandler) {
    this.handler = handler;
    const options = { signal: this.abort.signal };
    window.addEventListener('keydown', (e) => this.onKey(e, true), options);
    window.addEventListener('keyup', (e) => this.onKey(e, false), options);
    // Oyna fokusni yo'qotsa tugmalar "yopishib" qolmasin.
    window.addEventListener('blur', () => this.reset(), options);
  }

  get move(): { x: number; z: number; sprint: boolean } {
    let x = this.stick.x + this.pad.x;
    let z = this.stick.z + this.pad.z;
    for (const code of this.keys) {
      const dir = MOVE_KEYS[code];
      if (dir) {
        x += dir[0];
        z += dir[1];
      }
    }
    const sprint =
      this.touchSprint || this.pad.sprint ||
      this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    return { x, z, sprint };
  }

  setStick(x: number, z: number): void {
    this.stick = { x, z };
  }

  setTouchSprint(on: boolean): void {
    this.touchSprint = on;
  }

  /** Har kadrda chaqiriladi: Gamepad API hodisa bermaydi. */
  pollGamepad(): void {
    const device = navigator.getGamepads?.().find((p) => p?.connected);
    if (!device) {
      this.pad = { x: 0, z: 0, sprint: false };
      return;
    }
    const dead = (v: number) => (Math.abs(v) < 0.18 ? 0 : v);
    this.pad = {
      x: dead(device.axes[0] ?? 0),
      z: dead(device.axes[1] ?? 0),
      sprint: Boolean(device.buttons[7]?.pressed || device.buttons[5]?.pressed),
    };
    for (const [index, action] of PAD_BUTTONS) {
      const pressed = Boolean(device.buttons[index]?.pressed);
      if (pressed === this.padDown.has(action)) continue;
      if (pressed) {
        this.padDown.add(action);
        this.handler.down(action);
      } else {
        this.padDown.delete(action);
        this.handler.up(action);
      }
    }
  }

  reset(): void {
    this.keys.clear();
    this.stick = { x: 0, z: 0 };
    this.touchSprint = false;
  }

  dispose(): void {
    this.abort.abort();
  }

  private onKey(event: KeyboardEvent, down: boolean): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const action = ACTION_KEYS[event.code];
    const movement = event.code in MOVE_KEYS || event.code.startsWith('Shift');
    if (!action && !movement) return;
    // Dialog ochiq bo'lsa Space/Enter tugmalarni bosishi kerak.
    if (event.code === 'Space' && document.querySelector('.modal')) return;
    event.preventDefault();
    if (movement) {
      if (down) this.keys.add(event.code);
      else this.keys.delete(event.code);
      return;
    }
    if (event.repeat) return;
    if (down) this.handler.down(action!);
    else this.handler.up(action!);
  }
}
