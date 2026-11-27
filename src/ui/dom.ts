/**
 * Kichik DOM yordamchisi. Matn har doim `textContent` sifatida qo'yiladi,
 * shuning uchun `innerHTML` (va XSS xavfi) ishlatilmaydi.
 */
export type Child = Node | string | number | false | null | undefined | Child[];

type Props = Record<string, string | number | boolean | undefined | null | ((event: Event) => void)>;

export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Props = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (typeof value === 'function') {
      element.addEventListener(key.replace(/^on/, '').toLowerCase(), value);
    } else if (key === 'style') {
      element.style.cssText = String(value);
    } else {
      element.setAttribute(key, value === true ? '' : String(value));
    }
  }
  append(element, children);
  return element;
}

export function append(parent: Node, children: Child[]): void {
  for (const child of children) {
    if (child === null || child === undefined || child === false) continue;
    if (Array.isArray(child)) append(parent, child);
    else parent.appendChild(child instanceof Node ? child : document.createTextNode(String(child)));
  }
}

/** Faqat o'zgarganda yozadi — har kadrda yangilanadigan HUD uchun. */
export function setText(element: HTMLElement, text: string): void {
  if (element.textContent !== text) element.textContent = text;
}

const ICONS = {
  play: 'M8 5v14l11-7z',
  back: 'M15 5l-7 7 7 7',
  pause: 'M7 5h4v14H7zM13 5h4v14h-4z',
  trophy: 'M7 3h10v2h3v3a4 4 0 01-4 4 5 5 0 01-3 3v3h3v3H8v-3h3v-3a5 5 0 01-3-3 4 4 0 01-4-4V5h3zm0 4H6v1a2 2 0 001 1.700zm10 0v2.700A2 2 0 0018 8V7z',
  shield: 'M12 2l8 3v6c0 5-3.4 9.3-8 11-4.6-1.7-8-6-8-11V5z',
  bag: 'M7 7a5 5 0 0110 0h3l-1 14H5L4 7zm2 0h6a3 3 0 00-6 0z',
  swap: 'M7 3L2 8l5 5V9h12V7H7zm10 8v4H5v2h12v4l5-5z',
  target: 'M12 2a10 10 0 100 20 10 10 0 000-20zm0 3a7 7 0 110 14 7 7 0 010-14zm0 3a4 4 0 100 8 4 4 0 000-8z',
  chart: 'M4 20V10h4v10zm6 0V4h4v16zm6 0v-7h4v7z',
  star: 'M12 2l3 6.5 7 .8-5.2 4.8 1.4 7L12 17.600 5.8 21l1.4-7L2 9.3l7-.8z',
  gear: 'M10 2h4l.5 3 2 1.1 2.8-1.1 2 3.5-2.3 1.9v3.2l2.3 1.9-2 3.500-2.8-1.1-2 1.1-.5 3h-4l-.5-3-2-1.100-2.8 1.1-2-3.500 2.3-1.9v-3.2L2.700 8.500l2-3.500 2.800 1.100 2-1.1zm2 7a3 3 0 100 6 3 3 0 000-6z',
} as const;

export type IconName = keyof typeof ICONS;

export function icon(name: IconName, size = 22): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', ICONS[name]);
  if (name === 'back') {
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', 'currentColor');
    path.setAttribute('stroke-width', '2.6');
    path.setAttribute('stroke-linecap', 'round');
  } else {
    path.setAttribute('fill', 'currentColor');
    path.setAttribute('fill-rule', 'evenodd');
  }
  svg.appendChild(path);
  return svg;
}
