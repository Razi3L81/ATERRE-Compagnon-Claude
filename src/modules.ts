import { Api, AppModule } from './api';
import { lsGet, lsSet } from './util';

/** Menu de secours (site injoignable ou plugin App Bridge ancien). */
export const FALLBACK_MODULES: AppModule[] = [
  { id: 'ships', label: 'Prix des vaisseaux', type: 'native' },
  { id: 'loot', label: 'Loot', type: 'native' },
  { id: 'timers', label: 'Timers & HUD', type: 'native' },
  { id: 'versetime', label: 'Verse Time', type: 'native' },
  { id: 'wikelo', label: 'Wikelo’s Emporium', type: 'native' },
  { id: 'loaners', label: 'Loaners', type: 'native' },
  { id: 'agence', label: 'L’agence', type: 'native' },
];

const HIDDEN_KEY = 'aterre_hidden_modules';
export const hiddenModules = (): string[] => lsGet<string[]>(HIDDEN_KEY, []);
export const setHiddenModules = (ids: string[]) => lsSet(HIDDEN_KEY, ids);

/** Modules proposés par le site (réglage WordPress « ATERRE Compagnon »), avant masquage personnel. */
export async function loadOfferedModules(): Promise<AppModule[]> {
  try {
    const r = await Api.modules();
    const list = r.data.modules ?? [];
    if (list.length) return list;
  } catch {
    /* hors-ligne ou plugin ancien */
  }
  return FALLBACK_MODULES;
}

export async function loadVisibleModules(): Promise<AppModule[]> {
  const hidden = new Set(hiddenModules());
  return (await loadOfferedModules()).filter((m) => !hidden.has(m.id));
}
