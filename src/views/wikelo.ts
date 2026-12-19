import { Api, WikeloContract, getJson, sendJson } from '../api';
import { authHeader, getUser, logout, saveLogin } from '../auth';
import { clear, debounce, h, lsGet, lsSet, norm, openModal, safeUrl } from '../util';
import { openLootItem } from './loot';

/* ----------------------------------------------------------------------
   WIKELO'S EMPORIUM : mêmes fonctions que le site
   (onglets, recherche, objet requis, quantités, contrats accomplis, SCDB,
   synchronisation avec le compte membre ATERRE)
   ---------------------------------------------------------------------- */

type TabId = 'ships' | 'armor' | 'weapons' | 'favors' | 'other';
interface Progress { done: Record<string, number>; items: Record<string, number> }

const STORE_KEY = 'aterre_wkt_state_v2';
const DIRTY_KEY = 'aterre_wkt_dirty';

const tabFor = (cat: string): TabId =>
  cat === 'Vaisseau' || cat === 'Véhicule' ? 'ships' : cat === 'Armure' ? 'armor' : cat === 'Arme' ? 'weapons' : cat === 'Favor' ? 'favors' : 'other';

const TABS: [TabId, string][] = [['ships', 'Vaisseaux'], ['armor', 'Armures'], ['weapons', 'Armes'], ['favors', 'Favors'], ['other', 'Autres']];

let progress: Progress = lsGet<Progress>(STORE_KEY, { done: {}, items: {} });
let activeTab: TabId = 'ships';
let query = '';
let itemFilter = '';
let onlyTodo = false;
let contracts: WikeloContract[] = [];
let syncStatus = '';

/* ---------- Synchronisation compte ATERRE ---------- */
async function push(): Promise<void> {
  const auth = await authHeader();
  if (!auth) return;
  try {
    await sendJson('/aterre/v2/wikelo/progress', { mode: 'replace', done: progress.done, items: progress.items }, auth);
    localStorage.removeItem(DIRTY_KEY);
    syncStatus = 'Synchronisé avec ton compte.';
  } catch (e) {
    lsSet(DIRTY_KEY, 1);
    syncStatus = `Hors-ligne : modifications gardées en local (${e instanceof Error ? e.message : String(e)}).`;
  }
}
const pushLater = debounce(() => void push().then(() => paintSync()), 700);

async function pull(): Promise<void> {
  const auth = await authHeader();
  if (!auth) return;
  if (localStorage.getItem(DIRTY_KEY)) {
    await push();
    return;
  }
  try {
    const r = await getJson<{ done: Record<string, number> | []; items: Record<string, number> | [] }>('/aterre/v2/wikelo/progress', undefined, auth);
    progress = {
      done: Array.isArray(r.done) ? {} : { ...r.done },
      items: Array.isArray(r.items) ? {} : { ...r.items },
    };
    lsSet(STORE_KEY, progress);
    syncStatus = 'Progression récupérée depuis ton compte.';
  } catch (e) {
    syncStatus = `Compte injoignable : ${e instanceof Error ? e.message : String(e)}`;
  }
}

function save() {
  lsSet(STORE_KEY, progress);
  if (getUser()) {
    lsSet(DIRTY_KEY, 1);
    pushLater();
  }
}

let paintSync: () => void = () => undefined;

function accountModal(onDone: () => void) {
  const user = h('input', { type: 'text', placeholder: 'Identifiant WordPress', autocomplete: 'username' });
  const pass = h('input', { type: 'password', placeholder: 'Mot de passe d’application', autocomplete: 'off' });
  const msg = h('p', { class: 'muted small' });
  const form = h(
    'div',
    { class: 'form-stack' },
    h('p', { class: 'muted' }, 'Pour synchroniser ta progression avec ton compte ATERRE, crée un « mot de passe d’application » dans ton profil WordPress (Utilisateurs → Profil → Mots de passe d’application), puis colle-le ici. Il est stocké dans le Gestionnaire d’identification de Windows, pas en clair.'),
    user, pass, msg,
    h('div', { class: 'toolbar' },
      h('button', { class: 'btn primary', type: 'button', onclick: async () => {
        const u = user.value.trim(); const p = pass.value.trim();
        if (!u || !p) { msg.textContent = 'Renseigne les deux champs.'; return; }
        try {
          await saveLogin(u, p);
          await pull();
          modal.close();
          onDone();
        } catch (e) { msg.textContent = `Échec : ${String(e)}`; }
      } }, 'Se connecter')),
  );
  const modal = openModal('Compte ATERRE', form);
}

/* ---------- Rendu ---------- */
function filtered(): WikeloContract[] {
  const v = norm(query);
  return contracts.filter((c) => {
    if (tabFor(c.cat) !== activeTab) return false;
    if (onlyTodo && progress.done[c.id]) return false;
    if (itemFilter && !c.ingredients.some((i) => i.n === itemFilter)) return false;
    return !v || norm(c.reward).includes(v) || norm(c.contract).includes(v) || c.ingredients.some((i) => norm(i.n).includes(v)) || norm(c.note).includes(v);
  });
}

function card(c: WikeloContract, redraw: () => void): HTMLElement {
  const isDone = !!progress.done[c.id];
  const img = safeUrl(c.image);
  const status = c.status || 'Actif';
  const sCls = status === 'Actif' ? 'is-active' : status === 'Retiré' ? 'is-retired' : 'is-check';
  const ing = h('ul', { class: 'wk-ing' });
  if (!c.ingredients.length) ing.append(h('li', {}, 'Liste à confirmer en jeu'));
  for (const i of c.ingredients) {
    const have = Math.max(0, Number(progress.items[i.n] || 0));
    const adjust = (d: number) => {
      const cur = Math.max(0, have + d);
      if (cur > 0) progress.items[i.n] = cur; else delete progress.items[i.n];
      save();
      redraw();
    };
    ing.append(
      h('li', { class: have >= i.q ? 'is-ready' : '' },
        h('div', { class: 'wk-ing-line' }, h('span', {}, h('b', {}, `${i.q}× `), i.n),
          h('button', { class: 'chip-btn', type: 'button', title: 'Voir la fiche Loot (lieux, boutiques)', onclick: () => openLootItem(i.n) }, 'SCDB')),
        h('div', { class: 'wk-qty' },
          h('button', { type: 'button', 'aria-label': 'Moins', onclick: () => adjust(-1) }, '−'),
          h('span', {}, `${have} / ${i.q}`),
          h('button', { type: 'button', 'aria-label': 'Plus', onclick: () => adjust(1) }, '+'))),
    );
  }
  const chk = h('input', { type: 'checkbox', checked: isDone, onchange: () => {
    if (chk.checked) progress.done[c.id] = 1; else delete progress.done[c.id];
    save(); redraw();
  } });
  return h('article', { class: `wk-card${isDone ? ' is-done' : ''}` },
    img ? h('div', { class: 'wk-thumb' }, h('img', { src: img, alt: c.reward, loading: 'lazy' })) : h('div', { class: 'wk-thumb ph' }, 'Image non disponible'),
    h('div', { class: 'wk-body' },
      h('div', { class: 'wk-top' }, h('span', { class: 'wk-cat' }, c.cat), h('span', { class: `wk-status ${sCls}` }, status)),
      h('h3', {}, c.reward),
      c.contract ? h('small', { class: 'muted' }, `Contrat : ${c.contract}`) : null,
      h('div', { class: 'wk-req' }, h('b', {}, 'Objets à apporter'), ing),
      h('label', { class: 'wk-done' }, chk, ' ', h('span', {}, isDone ? 'Contrat accompli' : 'Marquer comme accompli')),
      c.rank ? h('p', { class: 'small' }, h('b', {}, 'Réputation : '), c.rank) : null,
      h('footer', { class: 'wk-foot muted small' }, c.emporium ? h('span', {}, c.emporium) : null, c.patch ? h('span', {}, `Version : ${c.patch}`) : null),
      c.note ? h('p', { class: 'wk-note small' }, c.note) : null,
      c.source ? h('details', {}, h('summary', { class: 'small' }, 'Source et fiabilité'), h('p', { class: 'small muted' }, c.source)) : null,
    ));
}

export async function renderWikelo(container: HTMLElement) {
  clear(container);
  const page = h('div', { class: 'view' });
  const syncLine = h('span', { class: 'muted small' });
  const accountBtn = h('button', { class: 'btn small', type: 'button' });
  const out = h('div', { class: 'wk-grid' });
  const info = h('p', { class: 'info-bar', 'aria-live': 'polite' }, 'Chargement du catalogue…');
  const tabsBar = h('nav', { class: 'subtabs' });
  const qInput = h('input', { type: 'search', placeholder: 'Récompense, contrat ou objet requis…', value: query, autocomplete: 'off' });
  const sel = h('select', { 'aria-label': 'Objet requis' });
  const todo = h('input', { type: 'checkbox', checked: onlyTodo });

  const paintAccount = () => {
    const u = getUser();
    accountBtn.textContent = u ? `Compte : ${u} (déconnecter)` : 'Se connecter au compte ATERRE';
    syncLine.textContent = u ? syncStatus || 'Synchronisé avec ton compte membre ATERRE.' : 'Sauvegarde locale active (connecte ton compte pour synchroniser avec le site).';
  };
  paintSync = paintAccount;
  accountBtn.addEventListener('click', async () => {
    if (getUser()) { await logout(); syncStatus = ''; paintAccount(); } else accountModal(() => { paintAccount(); void renderWikelo(container); });
  });

  const fillItems = () => {
    const names = new Set<string>();
    for (const c of contracts) if (tabFor(c.cat) === activeTab) for (const i of c.ingredients) names.add(i.n);
    sel.replaceChildren(h('option', { value: '' }, 'Tous les objets'));
    for (const n of [...names].sort((a, b) => a.localeCompare(b, 'fr'))) sel.append(h('option', { value: n, selected: n === itemFilter }, n));
  };
  const draw = () => {
    const f = filtered();
    const total = contracts.filter((c) => tabFor(c.cat) === activeTab).length;
    info.textContent = `${f.length} fiche${f.length > 1 ? 's' : ''} affichée${f.length > 1 ? 's' : ''} sur ${total}`;
    clear(out);
    if (!f.length) out.append(h('p', { class: 'muted' }, 'Aucun contrat ne correspond à ta recherche.'));
    for (const c of f) out.append(card(c, draw));
    drawTabs();
  };
  const drawTabs = () => {
    clear(tabsBar);
    for (const [id, label] of TABS) {
      const n = contracts.filter((c) => tabFor(c.cat) === id).length;
      tabsBar.append(h('button', { class: `subtab${activeTab === id ? ' active' : ''}`, type: 'button', onclick: () => { activeTab = id; itemFilter = ''; fillItems(); draw(); } }, label, ' ', h('span', { class: 'badge' }, n)));
    }
  };

  qInput.addEventListener('input', debounce(() => { query = qInput.value; draw(); }, 150));
  sel.addEventListener('change', () => { itemFilter = sel.value; draw(); });
  todo.addEventListener('change', () => { onlyTodo = todo.checked; draw(); });

  const reset = h('button', { class: 'btn danger small', type: 'button', onclick: () => {
    if (!window.confirm('Réinitialiser toute ta progression (contrats accomplis et inventaire) ?')) return;
    progress = { done: {}, items: {} };
    save(); draw();
  } }, 'Réinitialiser ma progression');

  page.append(
    h('header', { class: 'view-head' },
      h('div', {}, h('div', { class: 'eyebrow' }, 'ATERRE · Star Citizen'), h('h1', {}, 'Wikelo’s Emporium'), syncLine),
      h('div', { class: 'head-actions' }, accountBtn, h('label', { class: 'check' }, todo, ' Masquer accomplis'), reset)),
    tabsBar,
    h('div', { class: 'toolbar' }, h('label', { class: 'field grow' }, h('span', {}, 'Recherche'), qInput), h('label', { class: 'field' }, h('span', {}, 'Objet requis'), sel)),
    info, out,
  );
  container.append(page);
  paintAccount();

  try {
    const r = await Api.wikelo();
    contracts = r.data.contracts ?? [];
    if (r.stale) info.textContent = 'Catalogue hors-ligne (dernière copie).';
    if (getUser()) { await pull(); paintAccount(); }
    fillItems();
    draw();
  } catch (e) {
    info.replaceChildren(h('span', { class: 'error' }, `Le catalogue n’a pas pu être chargé : ${e instanceof Error ? e.message : String(e)}`));
  }
}
