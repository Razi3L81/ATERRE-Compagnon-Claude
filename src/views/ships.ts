import { Api, ShipsData } from '../api';
import { clear, debounce, extLink, fmtInt, h, norm } from '../util';

export async function renderShips(container: HTMLElement) {
  clear(container);
  const page = h('div', { class: 'view' });
  const info = h('p', { class: 'info-bar' }, 'Chargement…');
  const list = h('div', { class: 'ln-list' });
  const input = h('input', { type: 'search', placeholder: 'Rechercher un vaisseau ou un constructeur…', autocomplete: 'off' });
  page.append(h('header', { class: 'view-head' }, h('div', {}, h('div', { class: 'eyebrow' }, 'Boutiques en jeu'), h('h1', {}, 'Prix des vaisseaux'), h('p', { class: 'muted' }, 'Prix d’achat en aUEC et magasins qui les vendent.'))), h('div', { class: 'toolbar' }, input), info, list);
  container.append(page);
  let data: ShipsData;
  try {
    const r = await Api.ships();
    data = r.data;
    if (r.stale) info.textContent = 'Données hors-ligne (dernière copie).';
  } catch (e) {
    info.replaceChildren(h('span', { class: 'error' }, `Prix indisponibles : ${e instanceof Error ? e.message : String(e)}`));
    return;
  }
  const shopName = (k: string) => data.shops[k]?.n ?? k;
  const draw = () => {
    clear(list);
    const f = norm(input.value);
    const rows = data.ships.filter((s) => !f || norm(`${s.n} ${s.mf} ${s.m}`).includes(f)).slice(0, 200);
    info.textContent = `${rows.length} vaisseau${rows.length > 1 ? 'x' : ''} affiché${rows.length > 1 ? 's' : ''}`;
    for (const s of rows) {
      list.append(h('div', { class: 'ln-row' }, h('div', { class: 'ln-ship' }, s.n, h('span', { class: 'muted small' }, ` ${s.mf || s.m}`)),
        h('div', { class: 'chips' }, h('span', { class: 'chip ok' }, `${fmtInt(s.p)} aUEC`), ...s.s.map((k) => h('span', { class: 'chip' }, shopName(k))))));
    }
  };
  input.addEventListener('input', debounce(draw, 150));
  draw();
  page.append(h('div', { class: 'toolbar' }, extLink('Source : Star Citizen Wiki ↗', 'https://starcitizen.tools/Purchasing_ships')));
}
