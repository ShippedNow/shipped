import { listProductGroups, NAME_MAX } from "@shipped/planning";
import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, SelectField, TextField } from "@/components/forms";
import { PageHead } from "@/components/page-head";
import { getDb } from "@/lib/db";
import { groupOptions, param, type SearchParams } from "@/lib/options";
import { requireOrganizationPage } from "@/lib/planning";
import { requireSession } from "@/lib/session";
import { createReleaseAction } from "../actions";

export const metadata: Metadata = { title: "New release" };

export default async function NewReleasePage({ searchParams }: { searchParams: SearchParams }) {
  await requireOrganizationPage();
  const { user } = await requireSession();
  const groupKey = param((await searchParams).group)?.toUpperCase();
  const groups = await listProductGroups(getDb());
  const groupId =
    groups.find((g) => g.key === groupKey)?.id ?? (groups.length === 1 ? groups[0]?.id : undefined);
  const cancel = (
    <Link className="keel-btn keel-btn--quiet" href="/releases">
      Cancel
    </Link>
  );

  if (groups.length === 0)
    return (
      <>
        <PageHead eyebrow="Releases" title="New release" actions={cancel}>
          Every release belongs to a product group, and there are none yet.
        </PageHead>
        <section className="keel-panel" style={{ maxWidth: 560 }}>
          {user.role === "admin" ? (
            <div className="keel-cluster">
              <Link className="keel-btn keel-btn--primary" href="/admin/product-groups">
                Add a product group
              </Link>
            </div>
          ) : (
            <p>Ask an admin to add a product group, then come back.</p>
          )}
        </section>
      </>
    );

  return (
    <>
      <PageHead eyebrow="Releases" title="New release" actions={cancel}>
        A release belongs to one product group. Give it the date you're aiming for; the actual date
        will come from what ships.
      </PageHead>
      <section className="keel-panel" style={{ maxWidth: 560 }}>
        <ActionForm action={createReleaseAction} submit="Create release" pending="Creating">
          <TextField name="name" label="Name" placeholder="2027.1" maxLength={NAME_MAX} required />
          <SelectField
            name="productGroupId"
            label="Product group"
            options={await groupOptions()}
            defaultValue={groupId}
            empty={groupId ? undefined : "Choose a group"}
            required
          />
          <TextField name="targetDate" label="Target date" type="date" />
        </ActionForm>
      </section>
    </>
  );
}
