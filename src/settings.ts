import { invoke } from '@tauri-apps/api/core';
import { checkSite, knownPlugins, moduleFor, purgeCaches } from './site';
import {
  CloseBehavior, HUD_KEY, KEYS_DEFAULT, ShortcutSettings, getCloseBehavior, loadHud, loadKeys, saveHud, saveKeys, setCloseBehavior,
} from './prefs';
import { loadOfferedModules, hiddenModules, setHiddenModules } from './modules';
import { clear, extLinkSite, h, nav, openModal, toast } from './util';

export type SettingsTab = 'general' | 'hud' | 'site';

/** Transforme un appui de touches en chaîne « Ctrl+Alt+F9 » comprise par le système de raccourcis. */
function comboFromEvent(e: KeyboardEvent): string | null {
  if (['Control', 'Alt', 'Shift', 'Meta', 'AltGraph'].includes(e.key)) return null;
  let key = '';
  if (/^Key[A-Z]$/.test(e.code)) key = e.code.slice(3);
  else if (/^Digit\d$/.test(e.code)) key = e.code.slice(5);
  else if (/^F\d{1,2}$/.test(e.code)) key = e.code;
  else if (/^Numpad\d$/.test(e.code)) key = e.code;
  else if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'PageUp', 'PageDown', 'Insert'].includes(e.code)) key = e.code;
  else return null;
  const mods = [e.ctrlKey && 'Ctrl', e.altKey && 'Alt', e.shiftKey && 'Shift', e.metaKey && 'Super'].filter(Boolean) as string[];
  if (!mods.length) return null;
  return [...mods, key].join('+');
}

function keyField(label: string, value: string, onChange: (v: string) => void): HTMLElement {
  const input = h('input', { type: 'text', readonly: true, value, class: 'key-input', 'aria-label': label });
  input.addEventListener('keydown', (e) => {
    e.preventDefault();
    const c = comboFromEvent(e);
    if (c) { input.value = c; onChange(c); }
  });
  return h('label', { class: 'field' }, h('span', {}, label), input);
}

function generalTab(): HTMLElement {
  const wrap = h('div', { class: 'form-stack' });
  wrap.append(h('h4', {}, 'Quand je ferme la fenêtre'));
  const opts: [CloseBehavior, string, string][] = [
    ['ask', 'Me demander à chaque fois', ''],
    ['tray', 'Réduire dans la zone de notification', 'L’app reste active en arrière-plan (timers, alertes, HUD) avec une icône près de l’horloge.'],
    ['quit', 'Quitter complètement', 'Tout est fermé, y compris le HUD.'],
  ];
  const cur = getCloseBehavior();
  for (const [v, label, help] of opts) {
    const r = h('input', { type: 'radio', name: 'closeb', checked: v === cur });
    r.addEventListener('change', () => setCloseBehavior(v));
    wrap.append(h('label', { class: 'radio' }, r, h('span', {}, h('b', {}, label), help ? h('div', { class: 'muted small' }, help) : null)));
  }
  wrap.append(h('h4', {}, 'Modules affichés'));
  const modBox = h('div', { class: 'form-stack' }, h('p', { class: 'muted small' }, 'Chargement…'));
  wrap.append(modBox);
  void loadOfferedModules().then((list) => {
    clear(modBox);
    modBox.append(h('p', { class: 'muted small' }, 'Ces modules sont proposés par le site ATERRE. Décoche ceux que tu ne veux pas voir dans le menu.'));
    const hidden = new Set(hiddenModules());
    for (const m of list) {
      const c = h('input', { type: 'checkbox', checked: !hidden.has(m.id) });
      c.addEventListener('change', () => { if (c.checked) hidden.delete(m.id); else hidden.add(m.id); setHiddenModules([...hidden]); nav.dispatchEvent(new Event('modules')); });
      modBox.append(h('label', { class: 'check' }, c, ' ', m.label, m.type === 'native' ? '' : h('span', { class: 'muted small' }, m.type === 'frame' ? ' (page web)' : ' (lien)')));
    }
  });
  wrap.append(h('h4', {}, 'Données'));
  wrap.append(
    h('button', { class: 'btn', type: 'button', onclick: () => { purgeCaches(); toast('Copies locales effacées : les données seront rechargées depuis le site.'); } }, 'Actualiser les données du site'),
  );
  return wrap;
}

function hudTab(): HTMLElement {
  const wrap = h('div', { class: 'form-stack' });
  const hud = loadHud();
  const status = h('p', { class: 'muted small' });
  const persist = () => saveHud(hud);

  wrap.append(
    h('h4', {}, 'Position et affichage'),
    h('div', { class: 'toolbar' },
      h('button', { class: 'btn primary small', type: 'button', onclick: () => void invoke('toggle_overlay').catch((e) => (status.textContent = String(e))) }, 'Afficher / masquer le HUD'),
      h('button', { class: 'btn small', type: 'button', onclick: () => void invoke('toggle_overlay_move').catch((e) => (status.textContent = String(e))) }, 'Déplacer le HUD librement'),
    ),
    h('p', { class: 'muted small' }, 'Mode « déplacer » : une barre apparaît en haut du HUD, glisse-la où tu veux, puis reclique sur le bouton (ou le raccourci) pour verrouiller. La position est mémorisée.'),
  );

  const corners: [string, string][] = [['tl', '↖ Haut gauche'], ['tr', '↗ Haut droite'], ['bl', '↙ Bas gauche'], ['br', '↘ Bas droite']];
  const cornerRow = h('div', { class: 'toolbar' });
  for (const [c, label] of corners) {
    cornerRow.append(h('button', { class: 'btn small', type: 'button', onclick: async () => {
      try { const [x, y] = await invoke<[number, number]>('place_overlay', { corner: c }); hud.x = x; hud.y = y; persist(); status.textContent = `HUD placé (${x}, ${y}).`; }
      catch (e) { status.textContent = String(e); }
    } }, label));
  }
  wrap.append(h('div', { class: 'muted small' }, 'Placer dans un coin :'), cornerRow);

  const size = h('select', {}, ...(['S', 'M', 'L'] as const).map((s) => h('option', { value: s, selected: hud.size === s }, s === 'S' ? 'Petit' : s === 'M' ? 'Moyen' : 'Grand')));
  size.addEventListener('change', () => { hud.size = size.value as 'S' | 'M' | 'L'; persist(); });
  const op = h('input', { type: 'range', min: '30', max: '100', value: String(Math.round(hud.opacity * 100)) });
  op.addEventListener('input', () => { hud.opacity = Number(op.value) / 100; persist(); });
  const ct = h('input', { type: 'checkbox', checked: hud.clickThrough });
  ct.addEventListener('change', () => { hud.clickThrough = ct.checked; persist(); });
  wrap.append(
    h('div', { class: 'toolbar' }, h('label', { class: 'field' }, h('span', {}, 'Taille'), size), h('label', { class: 'field' }, h('span', {}, 'Opacité'), op)),
    h('label', { class: 'check' }, ct, ' Les clics traversent le HUD (recommandé en jeu)'),
    h('button', { class: 'btn small', type: 'button', onclick: async () => {
      hud.x = null; hud.y = null; persist();
      try { await invoke('place_overlay', { corner: 'tl' }); status.textContent = 'Position réinitialisée.'; } catch (e) { status.textContent = String(e); }
    } }, 'Réinitialiser la position'),
  );

  /* Raccourcis */
  const keys: ShortcutSettings = loadKeys();
  const pending: ShortcutSettings = { ...keys };
  wrap.append(
    h('h4', {}, 'Raccourcis clavier'),
    h('p', { class: 'muted small' }, 'Clique dans un champ puis appuie sur ta combinaison (au moins une touche Ctrl, Alt, Maj ou Windows). Ils fonctionnent même quand Star Citizen a le focus.'),
    h('div', { class: 'toolbar' },
      keyField('Afficher / masquer le HUD', keys.toggle, (v) => (pending.toggle = v)),
      keyField('Clics traversants (on/off)', keys.lock, (v) => (pending.lock = v)),
      keyField('Déplacer le HUD', keys.mv, (v) => (pending.mv = v)),
    ),
    h('div', { class: 'toolbar' },
      h('button', { class: 'btn primary small', type: 'button', onclick: async () => {
        try { await invoke('set_shortcuts', { toggle: pending.toggle, lock: pending.lock, mv: pending.mv }); saveKeys({ ...pending }); status.textContent = 'Raccourcis enregistrés.'; }
        catch (e) { status.textContent = String(e); }
      } }, 'Enregistrer les raccourcis'),
      h('button', { class: 'btn small', type: 'button', onclick: async () => {
        try { await invoke('set_shortcuts', { toggle: KEYS_DEFAULT.toggle, lock: KEYS_DEFAULT.lock, mv: KEYS_DEFAULT.mv }); saveKeys({ ...KEYS_DEFAULT }); status.textContent = 'Raccourcis par défaut rétablis (rouvre cette fenêtre pour les voir).'; }
        catch (e) { status.textContent = String(e); }
      } }, 'Valeurs par défaut'),
    ),
    status,
  );
  void HUD_KEY;
  return wrap;
}

function siteTab(): HTMLElement {
  const wrap = h('div', { class: 'form-stack' });
  const list = h('div', { class: 'loc-list' });
  const info = h('p', { class: 'muted small' }, 'Vérification du site…');
  const draw = (plugins: ReturnType<typeof knownPlugins>) => {
    clear(list);
    if (!plugins.length) { list.append(h('p', { class: 'muted' }, 'Liste indisponible : installe la version 1.2 du plugin « ATERRE – App Bridge » sur le site.')); return; }
    for (const p of plugins) {
      const mod = moduleFor(p.slug);
      list.append(h('div', { class: 'row-line' }, h('span', {}, h('b', {}, p.name), ' ', h('span', { class: 'muted small' }, `v${p.version}`)),
        mod ? h('span', { class: 'chip ok' }, `Intégré : ${mod}`) : h('span', { class: 'chip' }, 'Pas encore dans l’app')));
    }
  };
  draw(knownPlugins());
  wrap.append(
    h('h4', {}, 'Plugins ATERRE actifs sur le site'),
    h('p', { class: 'muted small' }, 'À chaque lancement, l’app interroge le site. Si un plugin est installé ou mis à jour, les copies locales (Loot, Wikelo, Loaners, prix…) sont rafraîchies automatiquement.'),
    info, list,
    h('div', { class: 'toolbar' },
      h('button', { class: 'btn small', type: 'button', onclick: async () => {
        info.textContent = 'Vérification du site…';
        const r = await checkSite();
        if (!r) { info.textContent = 'Site injoignable ou plugin App Bridge trop ancien.'; return; }
        draw(r.plugins);
        info.textContent = r.changed ? 'Le site a changé : données rafraîchies.' : 'Tout est à jour.';
      } }, 'Vérifier maintenant'),
      extLinkSite('Ouvrir le site ↗'),
    ),
  );
  void checkSite().then((r) => { if (r) { draw(r.plugins); info.textContent = r.changed ? 'Le site a changé : données rafraîchies.' : 'Tout est à jour.'; } else info.textContent = 'Site injoignable ou plugin App Bridge trop ancien.'; });
  return wrap;
}

export function openSettings(tab: SettingsTab = 'general') {
  const body = h('div', {});
  const tabs = h('nav', { class: 'subtabs' });
  const content = h('div', {});
  body.append(tabs, content);
  let current = tab;
  const draw = () => {
    clear(tabs); clear(content);
    const defs: [SettingsTab, string][] = [['general', 'Général'], ['hud', 'HUD & raccourcis'], ['site', 'Site ATERRE']];
    for (const [id, label] of defs) tabs.append(h('button', { class: `subtab${current === id ? ' active' : ''}`, type: 'button', onclick: () => { current = id; draw(); } }, label));
    content.append(current === 'general' ? generalTab() : current === 'hud' ? hudTab() : siteTab());
  };
  draw();
  openModal('Réglages', body);
}
