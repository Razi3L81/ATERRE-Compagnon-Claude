import { Api } from './api';
import { lsGet, lsSet } from './util';

export interface SitePlugin { slug: string; name: string; version: string }

/** Modules de l'application correspondant aux plugins du site (reconnus par un mot du nom de dossier). */
const MODULES: [string, string][] = [
  ['star-citizen-database', 'Loot'], ['scdb', 'Loot'],
  ['wikelo', 'Wikelo’s Emporium'], ['loaner', 'Loaners'], ['verse-time', 'Verse Time (embarqué dans l’app)'],
  ['timer', 'Timers & HUD'], ['hangar', 'Hangar exécutif'], ['vaisseaux', 'Prix des vaisseaux'],
  ['parrainage', 'Parrainage'], ['trade-route', 'Trade Route'], ['sc-miner', 'SC Miner (page scminer.rocks)'], ['app-bridge', 'Passerelle de l’app'],
];
export const moduleFor = (slug: string): string | null => MODULES.find(([k]) => slug.toLowerCase().includes(k))?.[1] ?? null;

const SIG_KEY = 'aterre_site_sig';
const PLUGINS_KEY = 'aterre_site_plugins';

export const knownPlugins = (): SitePlugin[] => lsGet<SitePlugin[]>(PLUGINS_KEY, []);

export function purgeCaches() {
  for (const k of Object.keys(localStorage)) if (k.startsWith('aterre_cache_')) localStorage.removeItem(k);
}

/** Interroge le site : liste des plugins ATERRE actifs. Si quelque chose a changé, les données en cache sont rafraîchies. */
export async function checkSite(): Promise<{ plugins: SitePlugin[]; changed: boolean } | null> {
  try {
    const cfg = (await Api.appConfig()) as unknown as { plugins?: SitePlugin[]; hangar?: { cal_at?: number | null } };
    const plugins = cfg.plugins ?? [];
    if (!plugins.length) return null;
    const sig = plugins.map((p) => `${p.slug}@${p.version}`).sort().join('|') + `#${cfg.hangar?.cal_at ?? ''}`;
    const prev = localStorage.getItem(SIG_KEY);
    const changed = prev !== null && prev !== sig;
    if (changed) purgeCaches();
    localStorage.setItem(SIG_KEY, sig);
    lsSet(PLUGINS_KEY, plugins);
    return { plugins, changed };
  } catch {
    return null;
  }
}
