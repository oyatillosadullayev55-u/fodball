import { button } from '../components';
import type { AppContext, Screen } from '../context';
import { h } from '../dom';

/** WebGL ishlamasa (eski qurilma, o'chirilgan GPU) tushunarli xabar. */
export function webglFallback(ctx: AppContext, error: unknown): Screen {
  console.error(error);
  return {
    element: h('div', { class: 'page champions' },
      h('div', { class: 'champions__box' },
        h('h2', {}, '3D grafikani ishga tushirib bo‘lmadi'),
        h('p', { class: 'muted' }, 'Brauzeringizda WebGL yoqilganini tekshiring yoki boshqa brauzerda oching.'),
        button('Menyu', () => ctx.navigate('home')),
      ),
    ),
  };
}
