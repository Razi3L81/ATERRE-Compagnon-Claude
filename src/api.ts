import { fetch as tauriFetch } from '@tauri-apps/plugin-http';
import { API } from './config';
import { lsGet, lsSet } from './util';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status = 0) {
    super(message);
    this.status = status;
  }
}

type Params = Record<string, string | number | undefined | null>;

async function request(path: string, init: { method?: string; params?: Params; headers?: Record<string, string>; body?: string } = {}) {
  const url = new URL(`${API}${path}`);
  for (const [k, v] of Object.entries(init.params ?? {})) {
    if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v));
  }
  const res = await tauriFetch(url.toString(), {
    method: init.method ?? 'GET',
    headers: { Accept: 'application/json', ...(init.headers ?? {}) },
    body: init.body,
  });
  return res;
}

export async function getJson<T>(path: string, params?: Params, headers?: Record<string, string>): Promise<T> {
  const res = await request(path, { params, headers });
  if (!res.ok) {
    let detail = '';
    try { const j = (await res.json()) as { message?: string }; if (j?.message) detail = ` — ${j.message}`; } catch { /* pas de JSON */ }
    throw new ApiError(`Erreur ${res.status} sur ${path}${detail}`, res.status);
  }
  return (await res.json()) as T;
}

export async function sendJson<T>(path: string, body: unknown, headers: Record<string, string>): Promise<T> {
  const res = await request(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new ApiError(`Erreur ${res.status} sur ${path}`, res.status);
  return (await res.json()) as T;
}

/** Réseau d'abord ; en cas d'échec, dernière copie locale (mode hors-ligne). */
export async function cached<T>(key: string, ttlMs: number, loader: () => Promise<T>): Promise<{ data: T; stale: boolean }> {
  const k = `aterre_cache_${key}`;
  const entry = lsGet<{ t: number; d: T } | null>(k, null);
  if (entry && Date.now() - entry.t < ttlMs) return { data: entry.d, stale: false };
  try {
    const d = await loader();
    lsSet(k, { t: Date.now(), d });
    return { data: d, stale: false };
  } catch (e) {
    if (entry) return { data: entry.d, stale: true };
    throw e;
  }
}

/* ======================= Types des API ATERRE ======================= */

export interface ItemSummary {
  name: string;
  category: string;
  sub_type: string;
  size: string;
  item_class: string;
  grade: string;
  rarity: string;
  manufacturer: string;
  image_url: string;
  groups: SpawnGroup[];
  location_count: number;
  shops: Shop[];
  shop_count: number;
}
export interface Container { name: string; chance: string }
export interface SpawnGroup {
  location: string;
  planet: string;
  system: string;
  path: string;
  respawn: string;
  best: number;
  containers: Container[];
}
export interface Shop { place?: string; terminal?: string; name?: string; price?: number | string; source?: string; item?: string }
export interface ItemRecord {
  category?: string; sub_type?: string; size?: string; item_class?: string; grade?: string;
  class_name?: string; classification?: string; specs?: unknown; manufacturer?: string;
  rarity?: string; image_url?: string; notes?: string; patch?: string;
}
export interface ItemDetail {
  name: string;
  record: ItemRecord;
  locations: SpawnGroup[];
  rows: number;
  patch: string;
  shops: Shop[];
  loot_url: string;
  style_url: string;
}
export interface ItemsPage { items: ItemSummary[]; page: number; per_page: number; total: number; has_more: boolean }

export interface TreeLocation { name: string; alias: string; items: number }
export interface TreeMoon { name: string; alias: string; kind: string; items: number; scope: string[]; locations: TreeLocation[] }
export interface TreeGroup { name: string; alias: string; kind: string; items: number; scope: string[]; locations: TreeLocation[]; moons: TreeMoon[] }
export interface TreeSystem { name: string; alias: string; items: number; groups: TreeGroup[] }
export interface LootTree { systems: TreeSystem[]; total: number }

export interface PlaceItem { name: string; category: string; rarity: string; image_url: string; best: number; containers: Container[]; where: string[] }
export interface PlaceResult {
  title: string; system: string; scope_kind: string;
  info: { type?: string; parent?: string; system?: string; description?: string; web_url?: string };
  items: PlaceItem[]; locations: { name: string; items: number }[]; total: number; shops: Shop[]; loot_url: string;
}

export interface LootMeta {
  categories: string[];
  stats: { fiches: number; lieux: number; spawns: number };
  locations: { name: string; type: string; system: string; parent: string }[];
}

export interface WikeloContract {
  id: number; reward: string; cat: string; contract: string; ingredients: { q: number; n: string }[];
  emporium: string; patch: string; note: string; status: string; rank: string; source: string; image: string;
}
export interface LoanersData { rows: { ship: string; loaners: string[] }[]; updated: string; issues: string[]; url: string; source?: string; fetched?: number }
export interface ShipsData {
  shops: Record<string, { n: string; p: string; d: number }>;
  ships: { m: string; mf: string; n: string; p: number; s: string[]; sp: boolean }[];
  updated: number; stale: boolean;
}
export interface AppConfig { referral: string[]; hangar: { epoch: number | null; cycle: number; cal_at: number | null; patch: string } }

export interface AppModule { id: string; label: string; type: 'native' | 'frame' | 'link'; url?: string; order?: number }
export interface TradeLeg { from: string; to: string; commodity: string; buy: number; sell: number; qty: number }
export interface TradeRoute {
  commodity: string; commodity_id: number; buy_term: string; buy_loc: string; sell_term: string; sell_loc: string; system: string;
  buy_price: number; sell_price: number; margin_scu: number; qty: number; cost: number; profit: number; roi: number;
  age_h: number; stale: boolean; stock: number; legal: boolean; hops: number; legs: TradeLeg[];
}
export interface TradeMeta { systems: string[]; commodities: { id: number; name: string; legal: boolean }[]; vehicles: { id: number; name: string; scu: number }[]; fetched_at: string }

export const Api = {
  modules: () => cached<{ modules: AppModule[] }>('modules', 10 * 60_000, () => getJson('/aterre/v1/app-modules')),
  tradeMeta: () => cached<TradeMeta>('trade_meta', 3600_000, () => getJson<TradeMeta>('/aterre/v1/trade/meta')),
  tradeSearch: (p: Record<string, string | number | undefined>) => getJson<{ routes: TradeRoute[]; fetched_at: string; count: number }>('/aterre/v1/trade/search', p),
  items: (page: number, q: string, category: string) => getJson<ItemsPage>('/atsc/v1/items', { page, per_page: 24, q, category }),
  item: (name: string) => getJson<ItemDetail>('/atsc/v1/item', { name }),
  tree: () => cached<LootTree>('loot_tree', 6 * 3600_000, () => getJson<LootTree>('/atsc/v1/loot-tree')),
  place: (p: { system?: string; planets?: string; location?: string; name?: string }) => getJson<PlaceResult>('/atsc/v1/place', p),
  lootMeta: () => cached<LootMeta>('loot_meta', 6 * 3600_000, () => getJson<LootMeta>('/aterre/v1/loot-meta')),
  wikelo: () => cached<{ contracts: WikeloContract[] }>('wikelo', 3600_000, () => getJson('/aterre/v2/wikelo')),
  loaners: () => cached<LoanersData>('loaners', 3600_000, () => getJson('/aterre/v1/loaners')),
  ships: () => cached<ShipsData>('ships', 3600_000, () => getJson('/aterre/v1/ships')),
  appConfig: () => getJson<AppConfig>('/aterre/v1/app-config'),
};
