export function PageHead({
  eyebrow,
  title,
  children,
}: {
  eyebrow: React.ReactNode;
  title: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <div className="keel-stack">
      <span className="keel-eyebrow">{eyebrow}</span>
      <h1 className="app-title">{title}</h1>
      {children && <p className="app-status">{children}</p>}
    </div>
  );
}
