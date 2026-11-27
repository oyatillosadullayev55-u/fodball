import { h } from '../ui/dom';

const RADIUS = 56;

/** Suzuvchi joystick: ekranning chap qismida istalgan joydan boshlanadi. */
export function createJoystick(onMove: (x: number, z: number) => void): HTMLElement {
  const knob = h('div', { class: 'joystick__knob' });
  const base = h('div', { class: 'joystick__base' }, knob);
  const zone = h('div', { class: 'joystick', 'aria-hidden': 'true' }, base);
  let pointer: number | null = null;
  let origin = { x: 0, y: 0 };

  const release = (e: PointerEvent) => {
    if (e.pointerId !== pointer) return;
    pointer = null;
    base.classList.remove('is-active');
    base.removeAttribute('style');
    knob.removeAttribute('style');
    onMove(0, 0);
  };

  zone.addEventListener('pointerdown', (e) => {
    if (pointer !== null) return;
    pointer = e.pointerId;
    zone.setPointerCapture(e.pointerId);
    const rect = zone.getBoundingClientRect();
    origin = { x: e.clientX, y: e.clientY };
    base.classList.add('is-active');
    base.style.left = `${e.clientX - rect.left}px`;
    base.style.top = `${e.clientY - rect.top}px`;
  });
  zone.addEventListener('pointermove', (e) => {
    if (e.pointerId !== pointer) return;
    let dx = e.clientX - origin.x;
    let dy = e.clientY - origin.y;
    const d = Math.hypot(dx, dy);
    if (d > RADIUS) {
      dx *= RADIUS / d;
      dy *= RADIUS / d;
    }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    onMove(dx / RADIUS, dy / RADIUS);
  });
  zone.addEventListener('pointerup', release);
  zone.addEventListener('pointercancel', release);
  return zone;
}
