import { h } from '../util';

let frame: HTMLElement | null = null;

/** VerseTime complet (fonctionne hors-ligne). On garde l'iframe vivante pour ne pas recharger la scène 3D. */
export function renderVerseTime(container: HTMLElement) {
  container.replaceChildren();
  if (!frame) {
    frame = h('div', { class: 'vt-wrap' }, h('iframe', { src: '/versetime/index.html', title: 'VerseTime', class: 'vt-frame', allow: 'fullscreen' }));
  }
  container.append(frame);
}
