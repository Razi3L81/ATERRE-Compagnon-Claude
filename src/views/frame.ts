import { AppModule } from '../api';
import { extLink, h, safeUrl } from '../util';

const cache = new Map<string, HTMLElement>();

/** Page web affichée dans l'app (ex. scminer.rocks). La page reste chargée quand on change d'onglet. */
export function renderFrame(container: HTMLElement, m: AppModule) {
  container.replaceChildren();
  let wrap = cache.get(m.id);
  if (!wrap) {
    const url = safeUrl(m.url);
    if (!url || !url.startsWith('https://')) {
      container.append(h('p', { class: 'error' }, 'Adresse du module invalide (https obligatoire).'));
      return;
    }
    const host = new URL(url).hostname;
    wrap = h(
      'div',
      { class: 'frame-wrap' },
      h('div', { class: 'frame-bar' }, h('span', { class: 'muted small' }, `${m.label} · ${host}`), extLink('Ouvrir dans le navigateur ↗', url)),
      h('iframe', { src: url, title: m.label, class: 'frame', sandbox: 'allow-scripts allow-same-origin allow-forms allow-popups allow-downloads', allow: 'fullscreen' }),
    );
    cache.set(m.id, wrap);
  }
  container.append(wrap);
}
