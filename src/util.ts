import { openUrl } from '@tauri-apps/plugin-opener';

type Attr = string | number | boolean | undefined | null | ((e: Event) => void);
type Child = Node | string | number | null | undefined | false;

/** Création de DOM sûre : le texte passe toujours par des nœuds texte, jamais par innerHTML. */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, Attr> = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (typeof v === 'function' && k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else if (k === 'class') node.className = String(v);
    else if (v === true) node.setAttribute(k, '');
    else node.setAttribute(k, String(v));
  }
  for (const c of children) {
    if (c === null || c === undefined || c === false) continue;
    node.append(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c);
  }
  return node;
}

export function clear(node: Element) {
  node.replaceChildren();
}

/** Autorise uniquement les URL http(s) (images, liens). */
export function safeUrl(u: unknown): string {
  const s = String(u ?? '').trim();
  return /^https?:\/\//i.test(s) ? s : '';
}

export async function openExternal(url: string) {
  const u = safeUrl(url);
  if (!u) return;
  try {
    await openUrl(u);
  } catch {
    window.open(u, '_blank', 'noopener');
  }
}

export function extLink(label: string, url: string, cls = 'btn small'): HTMLButtonElement {
  return h('button', { class: cls, type: 'button', onclick: () => void openExternal(url) }, label);
}

export function norm(s: unknown): string {
  return String(s ?? '')
    .toLocaleLowerCase('fr')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function debounce<A extends unknown[]>(fn: (...a: A) => void, ms: number) {
  let t: number | undefined;
  return (...a: A) => {
    window.clearTimeout(t);
    t = window.setTimeout(() => fn(...a), ms);
  };
}

export function lsGet<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
export function lsSet(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* quota ou stockage indisponible : on continue sans cache */
  }
}

export const fmtInt = (n: number) => new Intl.NumberFormat('fr-FR').format(n);

export function fmtCountdown(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const hh = Math.floor(s / 3600);
  const mm = Math.floor((s % 3600) / 60);
  const pad = (n: number) => String(n).padStart(2, '0');
  return hh ? `${hh}:${pad(mm)}:${pad(s % 60)}` : `${mm}:${pad(s % 60)}`;
}

/* ---------- Fenêtre modale partagée ---------- */
export function openModal(title: string, body: Node): { close: () => void; setBody: (n: Node) => void } {
  const content = h('div', { class: 'modal-body' }, body);
  const overlay = h('div', { class: 'modal-backdrop' });
  const close = () => {
    overlay.remove();
    document.removeEventListener('keydown', onKey);
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') close();
  };
  const box = h(
    'div',
    { class: 'modal-box', role: 'dialog', 'aria-modal': 'true' },
    h('div', { class: 'modal-head' }, h('h3', {}, title), h('button', { class: 'modal-close', type: 'button', 'aria-label': 'Fermer', onclick: close }, '×')),
    content,
  );
  overlay.append(box);
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) close();
  });
  document.addEventListener('keydown', onKey);
  document.body.append(overlay);
  return { close, setBody: (n: Node) => content.replaceChildren(n) };
}

/* ---------- Navigation entre vues (ex. bouton SCDB de Wikelo -> Loot) ---------- */
export type ViewId = string;
export const nav = new EventTarget();
export function navigate(view: ViewId) {
  nav.dispatchEvent(new CustomEvent('go', { detail: view }));
}

/* ---------- Petit message temporaire ---------- */
export function toast(message: string, ms = 4500) {
  const el = h('div', { class: 'toast', role: 'status' }, message);
  document.body.append(el);
  window.setTimeout(() => el.remove(), ms);
}

export function extLinkSite(label: string): HTMLButtonElement {
  return extLink(label, 'https://creazi3l.com/sc-aterre/');
}
