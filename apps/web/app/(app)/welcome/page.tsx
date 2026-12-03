import { findOrganization } from "@shipped/planning";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getDb } from "@/lib/db";
import { requireSession } from "@/lib/session";

export const metadata: Metadata = { title: "Welcome" };

export default async function WelcomePage() {
  const { user } = await requireSession();
  if (await findOrganization(getDb())) redirect("/features");
  const admin = user.role === "admin";
  return (
    <div className="keel-stack" style={{ maxWidth: 640 }}>
      <span className="keel-eyebrow">Almost there</span>
      <h1 className="app-title">Set up the organization</h1>
      <p className="app-status">
        {admin
          ? "Before anyone can plan, name the organization and choose the prefix for feature keys."
          : "An admin needs to name the organization and choose the feature key prefix before planning can start."}
      </p>
      {admin && (
        <div className="keel-cluster">
          <Link className="keel-btn keel-btn--primary" href="/admin/organization">
            Set up the organization
          </Link>
        </div>
      )}
    </div>
  );
}
