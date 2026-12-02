export const dynamic = "force-dynamic";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="auth-main">
      <span className="keel-topbar__name">Shipped</span>
      {children}
    </main>
  );
}
