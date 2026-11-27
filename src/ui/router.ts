import type { AppContext, Route, Screen, ScreenFactory } from './context';

/** Hash router: statik hostingda server sozlamasisiz ishlaydi. */
export function createRouter(
  outlet: HTMLElement,
  routes: Record<Route, ScreenFactory>,
  getContext: () => AppContext,
) {
  let current: Screen | null = null;

  const render = () => {
    const [path = '', query = ''] = location.hash.replace(/^#\/?/, '').split('?');
    const name: Route = Object.hasOwn(routes, path) ? (path as Route) : 'home';
    current?.dispose?.();
    current = routes[name](getContext(), new URLSearchParams(query));
    outlet.replaceChildren(current.element);
    document.title = name === 'home' ? 'Fodball 3D' : `${name[0]!.toUpperCase()}${name.slice(1)} · Fodball 3D`;
  };

  window.addEventListener('hashchange', render);
  window.addEventListener('app:reload', render);

  return {
    start: render,
    navigate(route: Route): void {
      location.hash = `#/${route}`;
    },
  };
}
