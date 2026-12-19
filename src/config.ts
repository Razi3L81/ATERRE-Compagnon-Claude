export const SITE = 'https://creazi3l.com/sc-aterre';
export const API = `${SITE}/wp-json`;

/** Valeurs de secours : l'app les met à jour depuis le plugin « App Bridge » si installé. */
export const DEFAULT_REFERRAL_CODE = 'STAR-GB79-NWTF';
export const referralUrl = (code: string) =>
  `https://robertsspaceindustries.com/enlist?referral=${encodeURIComponent(code)}`;

export const HANGAR_CYCLE_MS = 11_100_699;
