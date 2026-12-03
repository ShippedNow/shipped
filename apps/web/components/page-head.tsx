export function PageHead({
  eyebrow,
  title,
  actions,
  children,
}: {
  eyebrow: React.ReactNode;
  title: React.ReactNode;
  /** Buttons that start something from this page, like "New feature". Shown beside the title. */
  actions?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <div className="keel-stack">
      <span className="keel-eyebrow">{eyebrow}</span>
      {actions ? (
        <div className="keel-row" style={{ alignItems: "center", flexWrap: "wrap", gap: 12 }}>
          <h1 className="app-title">{title}</h1>
          <div className="keel-cluster">{actions}</div>
        </div>
      ) : (
        <h1 className="app-title">{title}</h1>
      )}
      {children && <p className="app-status">{children}</p>}
    </div>
  );
}
