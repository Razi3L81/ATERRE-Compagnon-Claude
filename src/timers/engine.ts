import { isPermissionGranted, requestPermission, sendNotification } from '@tauri-apps/plugin-notification';
import { HANGAR_CYCLE_MS } from '../config';
import { lsGet, lsSet } from '../util';

/* ---------- Hangar exécutif PYAM-EXHANG-0-1 (reprend aterre-hangar.php) ---------- */
export const HANGAR_EVENTS: { offsetMin: number; label: string }[] = [
  { offsetMin: 24, label: 'Le voyant 1 passe au vert' },
  { offsetMin: 48, label: 'Le voyant 2 passe au vert' },
  { offsetMin: 72, label: 'Le voyant 3 passe au vert' },
  { offsetMin: 96, label: 'Le voyant 4 passe au vert' },
  { offsetMin: 120, label: 'Le voyant 5 passe au vert (hangar ouvert)' },
  { offsetMin: 132, label: 'Le voyant 5 s’éteint' },
  { offsetMin: 144, label: 'Le voyant 4 s’éteint' },
  { offsetMin: 156, label: 'Le voyant 3 s’éteint' },
  { offsetMin: 168, label: 'Le voyant 2 s’éteint' },
  { offsetMin: 180, label: 'Le voyant 1 s’éteint (hangar fermé, réinitialisation de 5 min)' },
  { offsetMin: -1, label: 'Fin de la réinitialisation (nouveau cycle)' },
];

export interface HangarState {
  calibrated: boolean;
  phase: 'charge' | 'open' | 'reset';
  greenLights: number;
  nextLabel: string;
  remainingMs: number;
  cycleIndex: number;
}

const EPOCH_KEY = 'aterre_hangar_epoch';
export const getHangarEpoch = (): number | null => lsGet<number | null>(EPOCH_KEY, null);
export const setHangarEpoch = (v: number | null) => lsSet(EPOCH_KEY, v);

export function hangarState(epoch: number | null, now = Date.now()): HangarState {
  if (!epoch) return { calibrated: false, phase: 'charge', greenLights: 0, nextLabel: 'Calibrage requis', remainingMs: 0, cycleIndex: 0 };
  const diff = now - epoch;
  const elapsed = ((diff % HANGAR_CYCLE_MS) + HANGAR_CYCLE_MS) % HANGAR_CYCLE_MS;
  const min = elapsed / 60_000;
  let phase: HangarState['phase'] = 'charge';
  let green = 0;
  if (min < 120) { phase = 'charge'; green = Math.floor(min / 24); }
  else if (min < 180) { phase = 'open'; green = 5 - Math.floor((min - 120) / 12); }
  else { phase = 'reset'; green = 0; }
  const targets = HANGAR_EVENTS.map((e) => ({ label: e.label, t: e.offsetMin < 0 ? HANGAR_CYCLE_MS : e.offsetMin * 60_000 }));
  const next = targets.find((e) => e.t > elapsed) ?? targets[targets.length - 1];
  return { calibrated: true, phase, greenLights: green, nextLabel: next.label, remainingMs: Math.max(0, next.t - elapsed), cycleIndex: Math.floor(diff / HANGAR_CYCLE_MS) };
}

/* ---------- Timers Pyro (reprend aterre-timers.php) ---------- */
export const TIMER_DEFAULTS = { vaultPeriodMin: 20, vaultOpenSec: 60, vaultWarnSec: 30, printerMin: 30, boardMin: 30, caveMin: 120 };

export interface TimerPreset { id: string; label: string; min: number }
export interface TimerGroup { title: string; items: TimerPreset[] }
const p = (group: string, key: string | number, label: string, min: number): TimerPreset => ({ id: `${group}:${key}`, label, min });
const D = TIMER_DEFAULTS;

export const TIMER_TABS: { id: string; label: string; note?: string; groups: TimerGroup[] }[] = [
  {
    id: 'printers', label: 'Imprimantes de cartes',
    note: `Délai de réutilisation de chaque imprimante : ${D.printerMin} min. Les compteurs en jeu restent parfois bloqués à 00:00 (problème connu) : lance le timer au moment où tu imprimes.`,
    groups: [
      { title: 'Bases Supervisor (cartes rouges)', items: [p('prt-red', '3-4', 'Rouge · PYAM-SUPVISR-3-4', D.printerMin), p('prt-red', '3-5', 'Rouge · PYAM-SUPVISR-3-5', D.printerMin)] },
      { title: 'Checkmate (cartes bleues)', items: [1, 2, 3, 4].map((n) => p('prt-chk', n, `Bleue ${n}`, D.printerMin)) },
      { title: 'Orbituary (cartes bleues)', items: [1, 2].map((n) => p('prt-orb', n, `Bleue ${n}`, D.printerMin)) },
      { title: 'Ruin Station · Ghost Arena', items: [p('prt-ruin', 'crypt', 'Crypt (verte)', D.printerMin), p('prt-ruin', 'wasteland', 'Wasteland (jaune)', D.printerMin), p('prt-ruin', 'lastresort', 'Last Resort', D.printerMin)] },
    ],
  },
  {
    id: 'boards', label: 'Compboards',
    note: `Lance le timer quand tu prends un compboard sur son support. Délai de réapparition : ${D.boardMin} min (valeur indicative : les sources vont de 15 à 30 min).`,
    groups: [
      { title: 'Checkmate', items: [1, 2, 3].map((n) => p('board', n, `Compboard ${n}`, D.boardMin)) },
      { title: 'Orbituary', items: [4, 7].map((n) => p('board', n, `Compboard ${n}`, D.boardMin)) },
      { title: 'Ruin Station', items: [5, 6].map((n) => p('board', n, `Compboard ${n}`, D.boardMin)) },
    ],
  },
  { id: 'other', label: 'Autres', groups: [{ title: 'Align & Mine', items: [{ id: 'cave', label: 'Grotte de Carinite (fermeture de la mine)', min: D.caveMin }] }] },
];

export interface TimersState {
  vault: { anchor: number; period: number } | null;
  cd: Record<string, { label: string; end: number }>;
}
const TIMERS_KEY = 'aterre_timers_v2';
export const loadTimers = (): TimersState => lsGet<TimersState>(TIMERS_KEY, { vault: null, cd: {} });
export const saveTimers = (s: TimersState) => lsSet(TIMERS_KEY, s);

export interface VaultInfo { state: 'open' | 'warn' | 'wait'; ms: number }
export function vaultInfo(anchor: number, periodMs: number, now = Date.now()): VaultInfo {
  const open = D.vaultOpenSec * 1000;
  const warn = D.vaultWarnSec * 1000;
  const d = Math.max(0, now - anchor);
  const w = d - Math.floor(d / periodMs) * periodMs;
  if (w < open) return { state: 'open', ms: open - w };
  const until = periodMs - w;
  return { state: until <= warn ? 'warn' : 'wait', ms: until };
}

/* ---------- Notifications Windows (fenêtre principale uniquement) ---------- */
const sent = new Set<string>();
export async function notify(title: string, body: string, key?: string) {
  if (key) {
    if (sent.has(key)) return;
    sent.add(key);
  }
  try {
    let ok = await isPermissionGranted();
    if (!ok) ok = (await requestPermission()) === 'granted';
    if (ok) sendNotification({ title, body });
  } catch {
    /* notifications indisponibles */
  }
}
