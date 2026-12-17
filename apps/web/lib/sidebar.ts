// The sidebar remembers whether it is collapsed, per browser, in a plain cookie. A cookie rather
// than localStorage, so the server renders the right width and the page does not jump on load.

export const SIDEBAR_COOKIE = "shipped_sidebar";

export function isCollapsed(value: string | undefined): boolean {
  return value === "collapsed";
}
