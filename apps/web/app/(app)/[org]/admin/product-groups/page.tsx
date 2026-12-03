import { listProductGroups, NAME_MAX } from "@shipped/planning";
import type { Metadata } from "next";
import { ActionForm, ButtonForm, TextField } from "@/components/forms";
import { requireOrgAdmin } from "@/lib/org";
import {
  archiveProductGroupAction,
  createProductGroupAction,
  updateProductGroupAction,
} from "./actions";

export const metadata: Metadata = { title: "Product groups" };

type Params = Promise<{ org: string }>;

export default async function ProductGroupsPage({ params }: { params: Params }) {
  const { ctx } = await requireOrgAdmin(params);
  const groups = await listProductGroups(ctx, { includeArchived: true });
  const active = groups.filter((g) => !g.archivedAt);

  return (
    <>
      <div className="keel-stack">
        <span className="keel-eyebrow">Admin</span>
        <h1 className="app-title">Product groups</h1>
        <p className="app-status">
          {active.length === 0
            ? "No product groups yet. Every feature and release belongs to one, so add the first here."
            : `${active.length} active ${active.length === 1 ? "group" : "groups"}. Each feature and release belongs to one; features can move between them.`}
        </p>
      </div>

      <div className="app-columns">
        <ul className="keel-list app-plain-list" aria-label="Product groups">
          {groups.length === 0 && (
            <li className="keel-evidence">
              <span />
              <span className="keel-meta">Nothing here yet.</span>
              <span />
            </li>
          )}
          {groups.map((g) => (
            <li className="keel-evidence" key={g.id}>
              <span className={g.archivedAt ? "keel-key keel-key--quiet" : "keel-key"}>
                {g.key}
              </span>
              <details>
                <summary
                  className={
                    g.archivedAt ? "keel-evidence__title app-archived" : "keel-evidence__title"
                  }
                >
                  {g.name}
                  {g.archivedAt ? " (archived)" : ""}
                </summary>
                <div style={{ marginTop: 12 }}>
                  <ActionForm
                    action={updateProductGroupAction}
                    submit="Save"
                    pending="Saving"
                    quiet
                  >
                    <input type="hidden" name="id" value={g.id} />
                    <input type="hidden" name="version" value={g.version} />
                    <div className="app-form-row">
                      <TextField
                        name="key"
                        label="Key"
                        defaultValue={g.key}
                        maxLength={10}
                        mono
                        required
                      />
                      <TextField
                        name="name"
                        label="Name"
                        defaultValue={g.name}
                        maxLength={NAME_MAX}
                        required
                      />
                    </div>
                  </ActionForm>
                </div>
              </details>
              <ButtonForm
                action={archiveProductGroupAction}
                label={g.archivedAt ? "Restore" : "Archive"}
                pending={g.archivedAt ? "Restoring" : "Archiving"}
                hidden={{ id: g.id, version: g.version, archived: g.archivedAt ? "false" : "true" }}
              />
            </li>
          ))}
        </ul>

        <section className="keel-panel">
          <h2 className="keel-panel__title">Add a product group</h2>
          <p>Usually one per Aha workspace or team area.</p>
          <ActionForm
            action={createProductGroupAction}
            submit="Add group"
            pending="Adding"
            resetOnSuccess
          >
            <TextField
              name="key"
              label="Key"
              hint="2 to 10 letters or digits, like PLAT."
              maxLength={10}
              mono
              required
            />
            <TextField name="name" label="Name" maxLength={NAME_MAX} required />
          </ActionForm>
        </section>
      </div>
    </>
  );
}
