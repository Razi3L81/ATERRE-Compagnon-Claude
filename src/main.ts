import './styles.css';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { invoke } from '@tauri-apps/api/core';
import { Api } from './api';
import { DEFAULT_REFERRAL_CODE, referralUrl } from './config';
import { getCloseBehavior, loadKeys, setCloseBehavior } from './prefs';
import { openSettings } from './settings';
import { checkSite } from './site';
import { renderAgence } from './views/agence';
import { renderLoaners } from './views/loaners';
import { renderLoot } from './views/loot';
import { renderShips } from './views/ships';
import { renderTimers, startAlertLoop } from './views/timers';
import { renderVerseTime } from './views/versetime';
import { renderWikelo } from './views/wikelo';
import { renderTrade } from './views/trade';
import { renderFrame } from './views/frame';
import { loadVisibleModules } from './modules';
import { AppModule } from './api';
import { startOverlay } from './overlay';
import { setHangarEpoch } from './timers/engine';
import { h, lsGet, lsSet, nav, openExternal, openModal, toast, ViewId } from './util';

const root = document.getElementById('app') as HTMLElement;
const label = getCurrentWindow().label;
const startedAt = performance.now();

let modules: AppModule[] = [];
const FLUSH = new Set(['versetime']);

let current: ViewId = lsGet<ViewId>('aterre_last_view', 'loot');

function referralBar(): HTMLElement {
  let code = lsGet<string>('aterre_ref_code', DEFAULT_REFERRAL_CODE);
  const codeEl = h('code', { class: 'ref-code', title: 'Cliquer pour copier' }, code);
  const btn = h('button', { class: 'btn primary small', type: 'button', onclick: () => void openExternal(referralUrl(code)) }, 'S’inscrire');
  codeEl.addEventListener('click', () => { void navigator.clipboard?.writeText(code); codeEl.textContent = 'Copié !'; window.setTimeout(() => { codeEl.textContent = code; }, 1200); });
  void Api.appConfig().then((cfg) => {
    if (cfg.referral?.[0] && /^STAR-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(cfg.referral[0])) {
      code = cfg.referral[0];
      lsSet('aterre_ref_code', code);
      codeEl.textContent = code;
    }
    if (cfg.hangar?.epoch) setHangarEpoch(cfg.hangar.epoch);
  }).catch(() => undefined);
  return h('div', { class: 'refbar' }, h('span', {}, 'Rejoins Star Citizen avec un code de parrainage :'), codeEl, btn);
}

async function show(view: ViewId, shell: { content: HTMLElement; nav: HTMLElement }) {
  const m = modules.find((x) => x.id === view);
  if (!m) return;
  if (m.type === 'link') { if (m.url) void openExternal(m.url); return; }
  current = view;
  lsSet('aterre_last_view', view);
  shell.nav.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b.dataset.view === view));
  const c = shell.content;
  c.className = `content${m.type === 'frame' || FLUSH.has(view) ? ' flush' : ''}`;
  if (m.type === 'frame') { renderFrame(c, m); return; }
  switch (view) {
    case 'loot': await renderLoot(c); break;
    case 'wikelo': await renderWikelo(c); break;
    case 'loaners': await renderLoaners(c); break;
    case 'versetime': renderVerseTime(c); break;
    case 'timers': await renderTimers(c); break;
    case 'ships': await renderShips(c); break;
    case 'trade': await renderTrade(c); break;
    case 'agence': renderAgence(c); break;
    default: c.replaceChildren(h('p', { class: 'muted' }, 'Ce module n’est pas encore disponible dans cette version de l’application. Mets l’app à jour.'));
  }
}

function buildNav(shell: { content: HTMLElement; nav: HTMLElement }) {
  shell.nav.replaceChildren();
  for (const m of modules) {
    shell.nav.append(h('button', { class: `navbtn${m.id === current ? ' active' : ''}`, type: 'button', 'data-view': m.id, onclick: () => void show(m.id, shell) }, m.label + (m.type === 'link' ? ' ↗' : '')));
  }
}

/* ---------- Fermeture : zone de notification ou quitter ---------- */
function askClose() {
  const remember = h('input', { type: 'checkbox' });
  const choose = (mode: 'tray' | 'quit') => {
    if (remember.checked) setCloseBehavior(mode);
    modal.close();
    void invoke(mode === 'tray' ? 'hide_main' : 'quit_app');
  };
  const body = h('div', { class: 'form-stack' },
    h('p', {}, 'Que veux-tu faire ?'),
    h('button', { class: 'btn primary', type: 'button', onclick: () => choose('tray') }, 'Réduire dans la zone de notification (reste actif en arrière-plan)'),
    h('button', { class: 'btn danger', type: 'button', onclick: () => choose('quit') }, 'Quitter complètement'),
    h('label', { class: 'check' }, remember, ' Se souvenir de mon choix (modifiable dans les Réglages)'),
  );
  const modal = openModal('Fermer ATERRE Compagnon', body);
}

function installCloseHandler() {
  void getCurrentWindow().onCloseRequested((event) => {
    event.preventDefault();
    const b = getCloseBehavior();
    if (b === 'quit') void invoke('quit_app');
    else if (b === 'tray') void invoke('hide_main');
    else askClose();
  });
}

async function startMain() {
  const navEl = h('nav', { class: 'mainnav' });
  const content = h('main', { class: 'content' });
  const shell = { content, nav: navEl };
  modules = await loadVisibleModules();
  if (!modules.some((m) => m.id === current && m.type !== 'link')) current = modules.find((m) => m.type !== 'link')?.id ?? 'loot';
  buildNav(shell);
  const hud = h('button', { class: 'btn small', type: 'button', title: 'Afficher / masquer le HUD', onclick: () => void invoke('toggle_overlay').catch(() => undefined) }, 'HUD');
  const cog = h('button', { class: 'btn small', type: 'button', title: 'Réglages', 'aria-label': 'Réglages', onclick: () => openSettings('general') }, '⚙ Réglages');
  root.append(
    referralBar(),
    h('header', { class: 'topbar' }, h('img', { class: 'logo', src: '/assets/logo.png', alt: 'ATERRE — Agence Tout Risque' }), navEl, hud, cog),
    content,
  );
  nav.addEventListener('go', (e) => void show((e as CustomEvent<ViewId>).detail, shell));
  nav.addEventListener('modules', () => {
    void loadVisibleModules().then((list) => {
      modules = list;
      if (!modules.some((m) => m.id === current && m.type !== 'link')) { current = modules.find((m) => m.type !== 'link')?.id ?? 'loot'; void show(current, shell); }
      buildNav(shell);
    });
  });

  installCloseHandler();
  startAlertLoop();

  // Raccourcis choisis par l'utilisateur
  const k = loadKeys();
  void invoke('set_shortcuts', { toggle: k.toggle, lock: k.lock, mv: k.mv }).catch((e) => toast(String(e), 8000));

  await show(current, shell);

  // Splashscreen : on le garde au moins ~1,8 s pour qu'il reste lisible
  const wait = Math.max(0, 1800 - (performance.now() - startedAt));
  window.setTimeout(() => void invoke('app_ready').catch(() => undefined), wait);

  // Synchronisation avec le site (plugins ATERRE actifs / mis à jour)
  void checkSite().then((r) => {
    if (r?.changed) {
      toast('Le site ATERRE a été mis à jour : les données ont été rafraîchies.', 7000);
      nav.dispatchEvent(new Event('modules'));
      void show(current, shell);
    }
  });
}

if (label === 'overlay') startOverlay(root);
else void startMain();
