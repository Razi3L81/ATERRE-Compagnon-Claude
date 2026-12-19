import { invoke } from '@tauri-apps/api/core';
import { lsGet, lsSet } from './util';

const USER_KEY = 'aterre_wp_user';

export const getUser = (): string => lsGet<string>(USER_KEY, '');

function basic(user: string, pass: string): string {
  return 'Basic ' + btoa(unescape(encodeURIComponent(`${user}:${pass}`)));
}

/** Le mot de passe d'application est stocké dans le Gestionnaire d'identification Windows, jamais en clair. */
export async function saveLogin(user: string, appPassword: string): Promise<void> {
  await invoke('save_wp_token', { username: user, appPassword });
  lsSet(USER_KEY, user);
}

export async function authHeader(): Promise<Record<string, string> | null> {
  const user = getUser();
  if (!user) return null;
  try {
    const pass = await invoke<string>('get_wp_token', { username: user });
    return { Authorization: basic(user, pass) };
  } catch {
    return null;
  }
}

export async function logout(): Promise<void> {
  const user = getUser();
  if (user) {
    try {
      await invoke('delete_wp_token', { username: user });
    } catch {
      /* déjà supprimé */
    }
  }
  localStorage.removeItem(USER_KEY);
}
