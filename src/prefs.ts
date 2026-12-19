import { lsGet, lsSet } from './util';

/* Réglages partagés entre la fenêtre principale et le HUD (même localStorage). */

export type CloseBehavior = 'ask' | 'tray' | 'quit';
export const getCloseBehavior = (): CloseBehavior => lsGet<CloseBehavior>('aterre_close', 'ask');
export const setCloseBehavior = (v: CloseBehavior) => lsSet('aterre_close', v);

export interface HudSettings {
  size: 'S' | 'M' | 'L';
  opacity: number;
  clickThrough: boolean;
  x: number | null;
  y: number | null;
}
export const HUD_SIZES: Record<HudSettings['size'], [number, number]> = { S: [300, 210], M: [360, 260], L: [440, 330] };
const HUD_DEFAULT: HudSettings = { size: 'M', opacity: 0.85, clickThrough: true, x: null, y: null };
export const HUD_KEY = 'aterre_hud_v1';
export const loadHud = (): HudSettings => ({ ...HUD_DEFAULT, ...lsGet<Partial<HudSettings>>(HUD_KEY, {}) });
export const saveHud = (s: HudSettings) => lsSet(HUD_KEY, s);

export interface ShortcutSettings { toggle: string; lock: string; mv: string }
export const KEYS_DEFAULT: ShortcutSettings = { toggle: 'Alt+Shift+A', lock: 'Alt+Shift+L', mv: 'Alt+Shift+M' };
export const loadKeys = (): ShortcutSettings => ({ ...KEYS_DEFAULT, ...lsGet<Partial<ShortcutSettings>>('aterre_keys_v1', {}) });
export const saveKeys = (k: ShortcutSettings) => lsSet('aterre_keys_v1', k);
