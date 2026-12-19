import { Api, LoanersData } from '../api';
import { clear, debounce, extLink, h, norm } from '../util';

export async function renderLoaners(container: HTMLElement) {
  clear(container);
  const page = h('div', { class: 'view' });
  const info = h('p', { class: 'info-bar' }, 'Chargement…');
  const list = h('div', { class: 'ln-list' });
  const input = h('input', { type: 'search', placeholder: 'Ton vaisseau ou un vaisseau de prêt (ex. Idris, Hammerhead)…', autocomplete: 'off' });
  page.append(
    h('header', { class: 'view-head' }, h('div', {}, h('div', { class: 'eyebrow' }, 'Support RSI'), h('h1', {}, 'Loaners'), h('p', { class: 'muted' }, 'Quel vaisseau de prêt reçoit-on pour un vaisseau acheté pas encore jouable ?'))),
    h('div', { class: 'toolbar' }, input), info, list,
  );
  container.append(page);

  let data: LoanersData;
  try {
    const r = await Api.loaners();
    data = r.data;
    if (r.stale) info.textContent = 'Données hors-ligne (dernière copie).';
  } catch (e) {
    info.replaceChildren(h('span', { class: 'error' }, `Loaners indisponibles : ${e instanceof Error ? e.message : String(e)}`));
    return;
  }

  const draw = () => {
    clear(list);
    const f = norm(input.value);
    const rows = data.rows.filter((r) => !f || norm(r.ship).includes(f) || r.loaners.some((l) => norm(l).includes(f)));
    info.replaceChildren(
      `${rows.length} vaisseau${rows.length > 1 ? 'x' : ''} sur ${data.rows.length}`,
      data.updated ? ` · Dernière mise à jour RSI : ${data.updated}` : '',
      data.source === 'snapshot' ? ' · copie de secours' : '',
    );
    if (!rows.length) list.append(h('p', { class: 'muted' }, 'Aucun vaisseau ne correspond.'));
    for (const r of rows) {
      list.append(h('div', { class: 'ln-row' }, h('div', { class: 'ln-ship' }, r.ship), h('div', { class: 'chips' }, ...r.loaners.map((l) => h('span', { class: 'chip' }, l)))));
    }
  };
  input.addEventListener('input', debounce(draw, 150));
  draw();

  const foot = h('div', { class: 'toolbar' });
  if (data.url) foot.append(extLink('Voir la Loaner Ship Matrix officielle ↗', data.url));
  page.append(foot);
  if (data.issues?.length) {
    page.append(h('details', { class: 'issues' }, h('summary', {}, `Problèmes connus (${data.issues.length})`), h('ul', {}, ...data.issues.map((i) => h('li', {}, i)))));
  }
}
