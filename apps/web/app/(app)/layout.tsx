import { requireSession } from "@/lib/session";

export const dynamic = "force-dynamic";

/** Everything here needs a session. The organization shell lives in [org]/layout.tsx. */
export default async function SignedInLayout({ children }: { children: React.ReactNode }) {
  await requireSession();
  return children;
}
