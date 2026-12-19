import { Api, ItemDetail, ItemSummary, LootMeta, LootTree, PlaceResult, Shop, SpawnGroup } from '../api';
import { clear, debounce, extLink, fmtInt, h, norm, openModal, safeUrl, ViewId, navigate } from '../util';

/* ----------------------------------------------------------------------
   LOOT : recherche d'objets, catégories, fiches, localisations
   ---------------------------------------------------------------------- */

type Tab = 'items' | 'places' | 'wiki';

const state = {
  tab: 'items' as Tab,
  q: '',
  category: '',
  page: 1,
  items: [] as ItemSummary[],
  total: 0,
  hasMore: false,
  loading: false,
  reqId: 0,
  categories: [] as string[],
  meta: null as LootMeta | null,
  placeFilter: '',
  wikiFilter: '',
};

/** Utilisé par Wikelo (bouton SCDB) : ouvre la fiche Loot d'un objet. */
export function openLootItem(name: string) {
  void showItem(name);
}
/** Ouvre l'onglet Loot avec une recherche préremplie. */
export function searchInLoot(q: string) {
  state.tab = 'items';
  state.q = q;
  state.category = '';
  navigate('loot' as ViewId);
}

const chanceText = (c: string | number) => {
  const n = Number(c);
  return Number.isFinite(n) && String(c).trim() !== '' ? `${n}%` : String(c);
};

function shopLabel(s: Shop): string {
  return [s.terminal, s.place, s.name].filter(Boolean).join(' — ') || 'Boutique';
}
function shopRow(s: Shop): HTMLElement {
  const price = s.price !== undefined && s.price !== '' ? `${fmtInt(Number(s.price))} aUEC` : '';
  return h('div', { class: 'row-line' }, h('span', {}, '🛒 ', h('b', {}, shopLabel(s))), h('span', { class: 'muted' }, price));
}

/* ---------- Spécifications : rendu tolérant à la forme des données ---------- */
interface Section { title: string; rows: [string, string][] }
function valueText(v: unknown): string {
  if (v === null || v === undefined) return '';
  if (Array.isArray(v)) return v.map(valueText).filter(Boolean).join(', ');
  if (typeof v === 'object') {
    const o = v as Record<string, unknown>;
    if ('value' in o) return `${valueText(o.value)}${o.unit ? ' ' + String(o.unit) : ''}`.trim();
    return Object.entries(o).map(([k, x]) => `${k}: ${valueText(x)}`).join(' · ');
  }
  return String(v);
}
function rowsFrom(v: unknown): [string, string][] {
  if (Array.isArray(v)) {
    const out: [string, string][] = [];
    for (const x of v) {
      if (x && typeof x === 'object' && ('label' in (x as object) || 'name' in (x as object))) {
        const o = x as Record<string, unknown>;
        out.push([String(o.label ?? o.name), valueText(o.value ?? o.val ?? '')]);
      } else out.push(['', valueText(x)]);
    }
    return out;
  }
  if (v && typeof v === 'object') return Object.entries(v as Record<string, unknown>).map(([k, x]) => [k, valueText(x)] as [string, string]);
  return [['', valueText(v)]];
}
function specSections(specs: unknown): Section[] {
  if (!specs) return [];
  const sections: Section[] = [];
  const loose: [string, string][] = [];
  if (Array.isArray(specs)) {
    for (const s of specs) {
      if (s && typeof s === 'object' && ('rows' in (s as object) || 'items' in (s as object))) {
        const o = s as Record<string, unknown>;
        sections.push({ title: String(o.title ?? o.section ?? o.label ?? 'Caractéristiques'), rows: rowsFrom(o.rows ?? o.items) });
      } else loose.push(...rowsFrom([s]));
    }
  } else if (typeof specs === 'object') {
    for (const [k, v] of Object.entries(specs as Record<string, unknown>)) {
      if (v && typeof v === 'object') sections.push({ title: k, rows: rowsFrom(v) });
      else loose.push([k, valueText(v)]);
    }
  }
  if (loose.length) sections.unshift({ title: 'Caractéristiques', rows: loose });
  return sections.filter((s) => s.rows.some((r) => r[1] !== ''));
}

function sectionBox(title: string, rows: [string, string][]): HTMLElement {
  const grid = h('div', { class: 'kv-grid' });
  for (const [k, v] of rows) {
    if (v === '') continue;
    grid.append(h('div', { class: 'kv' }, k ? h('span', { class: 'k' }, k) : null, h('b', { class: 'v' }, v)));
  }
  return h('section', { class: 'spec-box' }, h('h4', {}, title), grid);
}

function groupRow(g: SpawnGroup): HTMLElement {
  const where = [g.location, g.planet, g.system].filter(Boolean).join(' · ');
  const conts = g.containers.slice(0, 4).map((c) => `${c.name || 'Conteneur'}${c.chance ? ' ' + chanceText(c.chance) : ''}`).join(' · ');
  return h(
    'div',
    { class: 'loc-row' },
    h('div', {}, h('b', {}, where), g.path ? h('div', { class: 'muted small' }, g.path) : null, conts ? h('div', { class: 'muted small' }, conts) : null),
    g.best ? h('span', { class: 'chip ok' }, chanceText(g.best)) : null,
  );
}

async function showItem(name: string) {
  const modal = openModal(name, h('p', { class: 'muted' }, 'Chargement de la fiche…'));
  try {
    const d = await Api.item(name);
    modal.setBody(itemDetail(d));
  } catch (e) {
    modal.setBody(h('p', { class: 'error' }, `Fiche indisponible (${e instanceof Error ? e.message : String(e)}).`));
  }
}

function itemDetail(d: ItemDetail): HTMLElement {
  const r = d.record ?? {};
  const img = safeUrl(r.image_url);
  const wrap = h('div', { class: 'item-detail' });
  wrap.append(
    h(
      'div',
      { class: 'item-head' },
      img ? h('img', { class: 'item-img', src: img, alt: d.name, loading: 'lazy' }) : h('div', { class: 'item-img ph' }, '∅'),
      h(
        'div',
        {},
        h('div', { class: 'eyebrow' }, [r.category, r.sub_type].filter(Boolean).join(' · ')),
        h('h2', {}, d.name),
        r.manufacturer ? h('div', { class: 'muted' }, r.manufacturer) : null,
        h(
          'div',
          { class: 'chips' },
          r.size ? h('span', { class: 'chip' }, `Taille ${r.size}`) : null,
          r.grade ? h('span', { class: 'chip' }, `Grade ${r.grade}`) : null,
          r.rarity ? h('span', { class: 'chip' }, r.rarity) : null,
        ),
      ),
    ),
  );
  wrap.append(sectionBox('Général', [['Type', r.sub_type ?? ''], ['Taille (Size)', r.size ?? ''], ['Grade', r.grade ?? ''], ['Classe', r.item_class ?? '']]));
  for (const s of specSections(r.specs)) wrap.append(sectionBox(s.title, s.rows));
  wrap.append(sectionBox('Métadonnées', [['Class name', r.class_name ?? ''], ['Classification', r.classification ?? ''], ['Version', d.patch || r.patch || '']]));

  wrap.append(h('h4', { class: 'sec-title' }, 'Où le trouver ', h('span', { class: 'muted' }, `(${d.locations.length} lieu${d.locations.length > 1 ? 'x' : ''})`)));
  if (d.locations.length) {
    const list = h('div', { class: 'loc-list' });
    for (const g of d.locations.slice(0, 60)) list.append(groupRow(g));
    wrap.append(list);
  } else {
    wrap.append(h('p', { class: 'muted' }, 'Aucun point de loot dans l’export importé : l’objet est peut-être vendu en boutique, obtenu par contrat, ou absent des données.'));
  }

  wrap.append(h('h4', { class: 'sec-title' }, 'Où l’acheter'));
  if (d.shops.length) {
    const list = h('div', { class: 'loc-list' });
    for (const s of d.shops) list.append(shopRow(s));
    wrap.append(list);
  } else wrap.append(h('p', { class: 'muted' }, 'Aucune boutique connue pour cet objet.'));

  const links = h('div', { class: 'toolbar' });
  if (safeUrl(d.loot_url)) links.append(extLink('Voir sur Loot Verse ↗', d.loot_url, 'btn primary small'));
  if (safeUrl(d.style_url)) links.append(extLink('Style Citizen ↗', d.style_url));
  wrap.append(links);
  return wrap;
}

/* ============================ Objets & loot ============================ */

function itemCard(it: ItemSummary): HTMLElement {
  const img = safeUrl(it.image_url);
  const shop = it.shops[0] ? `Vendu : ${shopLabel(it.shops[0])}` : '';
  const loc = it.location_count ? `${it.location_count} lieu${it.location_count > 1 ? 'x' : ''} de loot` : '';
  return h(
    'article',
    { class: 'loot-card', tabindex: '0', role: 'button', onclick: () => void showItem(it.name), onkeydown: (e: Event) => { if ((e as KeyboardEvent).key === 'Enter') void showItem(it.name); } },
    img ? h('div', { class: 'loot-thumb' }, h('img', { src: img, alt: it.name, loading: 'lazy' })) : h('div', { class: 'loot-thumb ph' }, '∅'),
    h(
      'div',
      { class: 'loot-info' },
      h('div', { class: 'eyebrow' }, [it.category, it.sub_type, it.rarity].filter(Boolean).join(' · ')),
      h('h3', {}, it.name),
      h('div', { class: 'muted small' }, it.manufacturer || ''),
      h('div', { class: 'chips' }, it.size ? h('span', { class: 'chip' }, it.size) : null, it.grade ? h('span', { class: 'chip' }, `Grade ${it.grade}`) : null),
      loc ? h('div', { class: 'small ok-text' }, loc) : null,
      shop ? h('div', { class: 'small muted' }, shop) : null,
    ),
  );
}

async function renderItems(root: HTMLElement) {
  const info = h('div', { class: 'info-bar' });
  const grid = h('div', { class: 'loot-grid' });
  const more = h('button', { class: 'btn', type: 'button' }, 'Charger plus');
  more.hidden = true;

  const catSel = h('select', { 'aria-label': 'Catégorie' }, h('option', { value: '' }, 'Toutes les catégories'));
  const fillCats = () => {
    const cur = state.category;
    catSel.replaceChildren(h('option', { value: '' }, 'Toutes les catégories'));
    for (const c of state.categories) catSel.append(h('option', { value: c, selected: c === cur }, c));
  };
  fillCats();

  const input = h('input', { type: 'search', placeholder: 'Rechercher un objet, fabricant, rareté…', value: state.q, autocomplete: 'off' });

  const load = async (reset: boolean) => {
    if (reset) {
      state.page = 1;
      state.items = [];
      grid.replaceChildren();
    }
    const id = ++state.reqId;
    state.loading = true;
    info.textContent = 'Chargement…';
    try {
      const res = await Api.items(state.page, state.q, state.category);
      if (id !== state.reqId) return;
      state.total = res.total;
      state.hasMore = res.has_more;
      for (const it of res.items) {
        state.items.push(it);
        grid.append(itemCard(it));
        if (it.category && !state.categories.includes(it.category) && !state.meta?.categories?.length) {
          state.categories.push(it.category);
          state.categories.sort((a, b) => a.localeCompare(b, 'fr'));
          fillCats();
        }
      }
      info.textContent = state.total ? `${fmtInt(state.total)} objet${state.total > 1 ? 's' : ''} trouvé${state.total > 1 ? 's' : ''}` : 'Aucun objet ne correspond.';
      more.hidden = !state.hasMore;
    } catch (e) {
      if (id !== state.reqId) return;
      info.replaceChildren(h('span', { class: 'error' }, `Impossible de charger les objets : ${e instanceof Error ? e.message : String(e)}`));
    } finally {
      if (id === state.reqId) state.loading = false;
    }
  };

  input.addEventListener('input', debounce(() => { state.q = input.value; void load(true); }, 300));
  catSel.addEventListener('change', () => { state.category = catSel.value; void load(true); });
  more.addEventListener('click', () => { state.page += 1; void load(false); });

  root.append(h('div', { class: 'toolbar' }, input, catSel), info, grid, h('div', { class: 'center' }, more));
  await load(true);
}

/* ============================ Localisations ============================ */

async function showPlace(p: { system?: string; planets?: string; location?: string; name?: string }, title: string) {
  const modal = openModal(title, h('p', { class: 'muted' }, 'Chargement du loot…'));
  try {
    const res = await Api.place(p);
    modal.setBody(placeDetail(res));
  } catch (e) {
    modal.setBody(h('p', { class: 'error' }, `Lieu indisponible (${e instanceof Error ? e.message : String(e)}).`));
  }
}

function placeDetail(r: PlaceResult): HTMLElement {
  const wrap = h('div', { class: 'item-detail' });
  const infoLine = [r.info.type, r.info.parent, r.info.system || r.system].filter(Boolean).join(' · ');
  wrap.append(h('div', { class: 'eyebrow' }, infoLine || 'Localisation'), h('h2', {}, r.title));
  if (r.info.description) wrap.append(h('p', { class: 'muted' }, r.info.description));
  const links = h('div', { class: 'toolbar' });
  if (safeUrl(r.loot_url)) links.append(extLink('Voir sur Loot Verse ↗', r.loot_url, 'btn primary small'));
  if (safeUrl(r.info.web_url)) links.append(extLink('Fiche Star Citizen Wiki ↗', r.info.web_url as string));
  wrap.append(links);

  wrap.append(h('h4', { class: 'sec-title' }, `Loot disponible `, h('span', { class: 'muted' }, `(${fmtInt(r.total)} objet${r.total > 1 ? 's' : ''})`)));
  if (!r.items.length) wrap.append(h('p', { class: 'muted' }, 'Aucun point de loot connu pour ce périmètre.'));
  const list = h('div', { class: 'place-items' });
  for (const it of r.items.slice(0, 120)) {
    const img = safeUrl(it.image_url);
    const conts = it.containers.map((c) => `${c.name || 'Conteneur'}${c.chance ? ' ' + chanceText(c.chance) : ''}`).join(' · ');
    list.append(
      h(
        'div',
        { class: 'place-item', role: 'button', tabindex: '0', onclick: () => void showItem(it.name) },
        img ? h('img', { src: img, alt: '', loading: 'lazy' }) : h('div', { class: 'ph mini' }, '∅'),
        h('div', {}, h('b', {}, it.name), h('div', { class: 'muted small' }, [it.category, it.rarity].filter(Boolean).join(' · ')), conts ? h('div', { class: 'muted small' }, conts) : null),
        it.best ? h('span', { class: 'chip ok' }, chanceText(it.best)) : null,
      ),
    );
  }
  wrap.append(list);
  if (r.items.length > 120) wrap.append(h('p', { class: 'muted small' }, `Aperçu des 120 premiers objets sur ${fmtInt(r.items.length)}.`));

  if (r.locations.length > 1) {
    wrap.append(h('h4', { class: 'sec-title' }, 'Lieux concernés'));
    const l = h('div', { class: 'loc-list' });
    for (const x of r.locations.slice(0, 40)) l.append(h('div', { class: 'row-line' }, h('span', {}, x.name), h('span', { class: 'muted' }, `${x.items} objets`)));
    wrap.append(l);
  }
  if (r.shops.length) {
    wrap.append(h('h4', { class: 'sec-title' }, 'Objets vendus ici'));
    const l = h('div', { class: 'loc-list' });
    for (const s of r.shops.slice(0, 40)) l.append(h('div', { class: 'row-line' }, h('span', {}, `${s.item ?? ''} — ${s.place ?? ''}`), h('span', { class: 'muted' }, s.price ? `${fmtInt(Number(s.price))} aUEC` : '')));
    wrap.append(l);
  }
  return wrap;
}

function placeBtn(label: string, count: number, onclick: () => void, cls = 'place-btn'): HTMLElement {
  return h('button', { class: cls, type: 'button', onclick }, h('span', {}, label), h('span', { class: 'muted small' }, `${fmtInt(count)} objets`));
}

async function renderPlaces(root: HTMLElement) {
  const info = h('p', { class: 'muted' }, 'Chargement de l’arbre des localisations…');
  const tree = h('div', { class: 'tree' });
  const filter = h('input', { type: 'search', placeholder: 'Filtrer les lieux de loot (ex. Aberdeen, Klescher, Checkmate)…', value: state.placeFilter });
  root.append(
    h('div', { class: 'eyebrow' }, 'Exploration du Verse'),
    h('h2', {}, 'Explorer les localisations'),
    h('p', { class: 'muted' }, 'Clique sur un système, une planète, une lune ou un lieu pour voir tout le loot qu’on y trouve.'),
    filter, info, tree,
  );
  let data: LootTree;
  try {
    const r = await Api.tree();
    data = r.data;
    info.textContent = r.stale ? 'Données hors-ligne (dernière synchronisation).' : '';
  } catch (e) {
    info.replaceChildren(h('span', { class: 'error' }, `Arbre indisponible : ${e instanceof Error ? e.message : String(e)}`));
    return;
  }

  const draw = () => {
    clear(tree);
    const f = norm(state.placeFilter);
    const hit = (...names: string[]) => !f || names.some((n) => norm(n).includes(f));
    for (const sys of data.systems) {
      const body = h('div', { class: 'tree-body' });
      body.append(placeBtn(`Tout le système ${sys.name}`, sys.items, () => void showPlace({ system: sys.name }, `Système ${sys.name}`), 'place-btn accent'));
      let shown = 0;
      for (const g of sys.groups) {
        const gl = g.locations.filter((l) => hit(l.name, l.alias, g.name, sys.name));
        const moons = g.moons
          .map((m) => ({ ...m, locations: m.locations.filter((l) => hit(l.name, l.alias, m.name, g.name, sys.name)) }))
          .filter((m) => hit(m.name, m.alias) || m.locations.length);
        if (!(hit(g.name, g.alias, sys.name) || gl.length || moons.length)) continue;
        shown++;
        const gBody = h('div', { class: 'tree-body' });
        const scope = g.scope.join('|');
        gBody.append(placeBtn(`Tout ${g.name}${g.moons.length ? ' et ses lunes' : ''}`, g.items, () => void showPlace({ system: sys.name, planets: scope }, g.name), 'place-btn accent'));
        for (const l of gl) gBody.append(placeBtn(l.alias ? `${l.name} · ${l.alias}` : l.name, l.items, () => void showPlace({ system: sys.name, planets: scope, location: l.name }, l.name)));
        for (const m of moons) {
          const mBody = h('div', { class: 'tree-body' });
          mBody.append(placeBtn(`Toute la lune ${m.name}`, m.items, () => void showPlace({ system: sys.name, planets: m.scope.join('|') }, m.name), 'place-btn accent'));
          for (const l of m.locations) mBody.append(placeBtn(l.alias ? `${l.name} · ${l.alias}` : l.name, l.items, () => void showPlace({ system: sys.name, planets: m.scope.join('|'), location: l.name }, l.name)));
          gBody.append(h('details', { class: 'tree-node moon', open: !!f }, h('summary', {}, h('b', {}, m.name), h('span', { class: 'chip' }, 'LUNE'), h('span', { class: 'muted small right' }, `${fmtInt(m.items)} objets`)), mBody));
        }
        body.append(h('details', { class: 'tree-node', open: !!f }, h('summary', {}, h('b', {}, g.name), g.kind ? h('span', { class: 'chip' }, g.kind.toUpperCase()) : null, h('span', { class: 'muted small right' }, `${fmtInt(g.items)} objets`)), gBody));
      }
      if (f && !shown && !hit(sys.name, sys.alias)) continue;
      tree.append(h('details', { class: 'tree-node system', open: !!f || data.systems.length === 1 }, h('summary', {}, h('b', {}, sys.name), h('span', { class: 'muted small right' }, `${fmtInt(sys.items)} objets · ${sys.groups.length} corps`)), body));
    }
    if (!tree.childElementCount) tree.append(h('p', { class: 'muted' }, 'Aucun lieu ne correspond.'));
  };
  filter.addEventListener('input', debounce(() => { state.placeFilter = filter.value; draw(); }, 200));
  draw();
}

/* ====================== Liste des lieux (wiki) ====================== */

async function renderWiki(root: HTMLElement) {
  const filter = h('input', { type: 'search', placeholder: 'Rechercher un lieu (nom, système, planète)…', value: state.wikiFilter });
  const list = h('div', { class: 'loc-list' });
  root.append(h('h2', {}, 'Liste des lieux (wiki)'), filter, list);
  const meta = state.meta;
  if (!meta || !meta.locations?.length) {
    list.append(h('p', { class: 'muted' }, 'La liste détaillée demande le plugin « ATERRE – App Bridge » (version 1.1 ou plus) sur le site. En attendant, utilise « Par système, planète et lune ».'));
    return;
  }
  const draw = () => {
    clear(list);
    const f = norm(state.wikiFilter);
    const rows = meta.locations.filter((l) => !f || norm(`${l.name} ${l.type} ${l.system} ${l.parent}`).includes(f)).slice(0, 300);
    for (const l of rows) {
      list.append(
        h('button', { class: 'place-btn', type: 'button', onclick: () => void showPlace({ name: l.name }, l.name) },
          h('span', {}, h('b', {}, l.name), ' ', h('span', { class: 'muted small' }, [l.type, l.parent, l.system].filter(Boolean).join(' · '))),
          h('span', { class: 'muted small' }, 'Voir le loot →')),
      );
    }
    if (!rows.length) list.append(h('p', { class: 'muted' }, 'Aucun lieu ne correspond.'));
  };
  filter.addEventListener('input', debounce(() => { state.wikiFilter = filter.value; draw(); }, 200));
  draw();
}

/* ============================ Vue principale ============================ */

export async function renderLoot(container: HTMLElement) {
  clear(container);
  const page = h('div', { class: 'view' });
  const stats = h('div', { class: 'stat-row' });
  const head = h('header', { class: 'view-head' }, h('div', {}, h('div', { class: 'eyebrow' }, 'ATERRE Community Database'), h('h1', {}, 'Loot'), h('p', { class: 'muted' }, 'Objets, équipements et points de récupération du Verse.')), stats);
  const tabs = h('nav', { class: 'subtabs' });
  const body = h('div', { class: 'subview' });
  page.append(head, tabs, body);
  container.append(page);

  const drawTabs = () => {
    clear(tabs);
    const defs: [Tab, string][] = [['items', 'Objets & loot'], ['places', 'Localisations'], ['wiki', 'Liste des lieux']];
    for (const [id, label] of defs) {
      tabs.append(h('button', { class: `subtab${state.tab === id ? ' active' : ''}`, type: 'button', onclick: () => { state.tab = id; drawTabs(); void drawBody(); } }, label));
    }
    tabs.append(extLink('Loot Verse ↗', 'https://loot-verse.com/', 'subtab link'), extLink('Style Citizen ↗', 'https://style-citizen.com/', 'subtab link'));
  };
  const drawBody = async () => {
    clear(body);
    if (state.tab === 'items') await renderItems(body);
    else if (state.tab === 'places') await renderPlaces(body);
    else await renderWiki(body);
  };

  drawTabs();
  // Métadonnées (catégories, compteurs) : facultatives, fournies par le plugin App Bridge
  try {
    const m = await Api.lootMeta();
    state.meta = m.data;
    if (m.data.categories?.length) state.categories = [...m.data.categories];
    const s = m.data.stats;
    if (s) {
      for (const [n, l] of [[s.fiches, 'fiches'], [s.lieux, 'lieux'], [s.spawns, 'spawns']] as [number, string][]) {
        stats.append(h('div', { class: 'stat' }, h('b', {}, fmtInt(n)), h('span', {}, l)));
      }
    }
  } catch {
    /* plugin App Bridge ancien ou absent : catégories déduites des résultats */
  }
  await drawBody();
}
