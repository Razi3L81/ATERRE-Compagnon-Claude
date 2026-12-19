import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { HUD_KEY, HUD_SIZES, loadHud, saveHud } from './prefs';
import { clear, debounce, fmtCountdown, h } from './util';
import { getHangarEpoch, hangarState, loadTimers, vaultInfo } from './timers/engine';

/** HUD léger affiché par-dessus Star Citizen. Lit les mêmes données que la fenêtre principale. */
export function startOverlay(root: HTMLElement) {
  document.body.classList.add('is-overlay');
  let moveMode = false;

  const dragBar = h('div', { class: 'hud-drag', 'data-tauri-drag-region': true }, '⠿ Glisse pour déplacer le HUD');
  const lockBtn = h('button', { class: 'hud-lock', type: 'button', onclick: () => setMove(false) }, 'Verrouiller');
  const dragWrap = h('div', { class: 'hud-dragwrap' }, dragBar, lockBtn);
  dragWrap.hidden = true;
  const content = h('div', { class: 'hud-content' });
  const box = h('div', { class: 'hud' }, dragWrap, content);
  root.append(box);

  const apply = () => {
    const s = loadHud();
    const [w, hh] = HUD_SIZES[s.size];
    box.style.setProperty('--hud-opacity', String(s.opacity));
    void invoke('set_overlay_geometry', { x: s.x, y: s.y, width: w, height: hh }).catch(() => undefined);
    void invoke('set_overlay_click_through', { enabled: moveMode ? false : s.clickThrough }).catch(() => undefined);
  };

  const setMove = (on: boolean) => {
    moveMode = on;
    dragWrap.hidden = !on;
    box.classList.toggle('moving', on);
    apply();
  };

  void listen('hud-move-toggle', () => setMove(!moveMode));
  window.addEventListener('storage', (e) => { if (e.key === HUD_KEY) apply(); });

  // Mémorise la position quand l'utilisateur déplace le HUD
  const savePos = debounce((x: number, y: number) => { const s = loadHud(); s.x = x; s.y = y; saveHud(s); }, 300);
  void getCurrentWindow().onMoved(({ payload }) => { if (moveMode) savePos(payload.x, payload.y); });

  const paint = () => {
    const now = Date.now();
    clear(content);
    const hs = hangarState(getHangarEpoch(), now);
    const lights = h('div', { class: 'voyants' }, ...[0, 1, 2, 3, 4].map((i) => h('span', { class: `voyant${i < hs.greenLights ? ' is-green' : ''}` })));
    content.append(
      h('div', { class: 'hud-block' }, h('div', { class: 'hud-title' }, 'HANGAR EXÉCUTIF'), lights,
        h('div', { class: 'hud-time' }, hs.calibrated ? fmtCountdown(hs.remainingMs) : 'NON CALÉ'), h('div', { class: 'hud-sub' }, hs.calibrated ? hs.nextLabel : 'Calibrage requis')),
    );
    const t = loadTimers();
    if (t.vault) {
      const v = vaultInfo(t.vault.anchor, t.vault.period * 1000, now);
      content.append(h('div', { class: `hud-line vault-${v.state}` }, h('span', {}, v.state === 'open' ? 'Vault OUVERT' : 'Vault'), h('b', {}, fmtCountdown(v.ms))));
    }
    for (const c of Object.values(t.cd).sort((a, b) => a.end - b.end).slice(0, 5)) {
      content.append(h('div', { class: 'hud-line' }, h('span', {}, c.label), h('b', {}, fmtCountdown(c.end - now))));
    }
  };
  paint();
  window.setInterval(paint, 1000);
  window.setTimeout(apply, 400);
}
