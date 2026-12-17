import { Icon, type IconName } from "./icons";
import { SignOutButton } from "./sign-out-button";

export type FootLink = { href: string; label: string; icon: IconName };

/**
 * The foot of the sidebar: links that leave the current area (Finish setup, Master admin, Open
 * the app), who is signed in, and Sign out. Collapsed, only the icons show.
 */
export function SideFoot({ links, who }: { links: FootLink[]; who: string }) {
  return (
    <>
      {links.map((link) => (
        <a key={link.href} className="keel-side__item" href={link.href} title={link.label}>
          <Icon name={link.icon} />
          <span className="keel-side__label">{link.label}</span>
        </a>
      ))}
      <span className="keel-meta app-side__who">
        <span className="keel-side__foot-text">{who}</span>
      </span>
      <SignOutButton className="keel-side__item">
        <Icon name="sign-out" />
        <span className="keel-side__label">Sign out</span>
      </SignOutButton>
    </>
  );
}
