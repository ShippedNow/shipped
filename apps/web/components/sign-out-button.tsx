"use client";

import { authClient } from "@shipped/auth/client";
import { useRouter } from "next/navigation";
import { useState } from "react";

export function SignOutButton({
  className = "keel-btn",
  children,
}: {
  className?: string;
  /** Replaces the plain "Sign out" text, for example with an icon and a label. */
  children?: React.ReactNode;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  return (
    <button
      type="button"
      className={className}
      disabled={pending}
      title="Sign out"
      onClick={async () => {
        setPending(true);
        await authClient.signOut();
        router.replace("/sign-in");
        router.refresh();
      }}
    >
      {children ?? "Sign out"}
    </button>
  );
}
