// Limits and formats shared by the service and the forms. Safe to import in the browser.

export const TITLE_MAX = 200;
export const NAME_MAX = 120;
export const LONG_TEXT_MAX = 20_000;
export const NOTE_MAX = 1_000;
export const TIME_FRAME_MAX = 40;
export const LABEL_MAX = 30;

/** Instance key prefix, like SHP: a letter, then 1 to 5 letters or digits. */
export const KEY_PREFIX_PATTERN = /^[A-Z][A-Z0-9]{1,5}$/;
/** Product group key, like PLAT: a letter, then 1 to 9 letters or digits. */
export const GROUP_KEY_PATTERN = /^[A-Z][A-Z0-9]{1,9}$/;
/** Organization URL slug, as in app.shipped.now/acme. */
export const SLUG_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])$/;

/** Top-level paths the app uses, or may, which an organization slug must not shadow. */
export const RESERVED_SLUGS = new Set([
  "admin",
  "api",
  "app",
  "assets",
  "auth",
  "billing",
  "docs",
  "favicon-ico",
  "help",
  "invite",
  "login",
  "logout",
  "mcp",
  "new",
  "orgs",
  "platform",
  "robots-txt",
  "settings",
  "setup",
  "sign-in",
  "sign-out",
  "sign-up",
  "forgot-password",
  "reset-password",
  "verify-email",
  "signin",
  "signup",
  "static",
  "status",
  "support",
  "www",
  "next",
]);

export function formatFeatureKey(prefix: string, n: number): string {
  return `${prefix}-${n}`;
}

export function formatInitiativeKey(prefix: string, n: number): string {
  return `${prefix}-I${n}`;
}

/**
 * Finds feature keys in free text such as a branch name or PR title. Case-insensitive, because
 * branch names are often lower case (shp-142-login). Returns keys in upper case, without repeats.
 */
export function findFeatureKeys(prefix: string, text: string): string[] {
  const re = new RegExp(`(?<![A-Za-z0-9])${prefix}-(\\d{1,7})(?![0-9])`, "gi");
  const found = new Set<string>();
  for (const m of text.matchAll(re)) found.add(formatFeatureKey(prefix, Number(m[1])));
  return [...found];
}
