import { NavIcon, type NavIconName } from "./nav-icons";
import { SignOutButton } from "./sign-out-button";

export type FootLink = { href: string; label: string; icon: NavIconName };

/**
 * The foot of the sidebar: links that leave the current area (Finish setup, Master admin, Open
 * the app), who is signed in, and Sign out. Collapsed, only the icons show.
 */
export function SideFoot({ links, who }: { links: FootLink[]; who: string }) {
  return (
    <div className="keel-side__group">
      {links.map((link) => (
        <a key={link.href} href={link.href} title={link.label}>
          <NavIcon name={link.icon} />
          <span className="keel-side__label">{link.label}</span>
        </a>
      ))}
      <span className="keel-meta app-side__who">
        <span className="keel-side__foot-text">{who}</span>
      </span>
      <SignOutButton className="keel-side__item">
        <NavIcon name="sign-out" />
        <span className="keel-side__label">Sign out</span>
      </SignOutButton>
    </div>
  );
}
