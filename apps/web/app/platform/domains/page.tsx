import { listDomainRules } from "@shipped/auth";
import type { Metadata } from "next";
import { ActionForm, ButtonForm, SelectField, TextField } from "@/components/forms";
import { getDb } from "@/lib/db";
import { removeDomainRuleAction, setDomainRuleAction } from "../actions";
import { day } from "../format";
import { DomainCheck } from "./check";

export const metadata: Metadata = { title: "Email domains" };

export default async function DomainsPage({
  searchParams,
}: {
  searchParams: Promise<{ check?: string }>;
}) {
  const { check } = await searchParams;
  const rules = await listDomainRules(getDb());
  return (
    <>
      <div className="keel-stack">
        <span className="keel-eyebrow">Master admin</span>
        <h1 className="app-title">Email domains</h1>
        <p className="app-status">
          Sign-up takes work addresses only. A built-in list of about 35,000 free and disposable
          providers (Gmail, Outlook, Mailinator and so on) is refused. Block a domain it misses, or
          allow one it gets wrong. Invitations skip this check.
        </p>
      </div>
      <DomainCheck domain={check} />
      <div className="app-columns">
        <section className="keel-stack">
          <h2 className="keel-panel__title">Your changes to the list</h2>
          {rules.length === 0 ? (
            <p className="keel-meta">None yet. Only the built-in list applies.</p>
          ) : (
            <table className="keel-table">
              <thead>
                <tr>
                  <th scope="col">Domain</th>
                  <th scope="col">Rule</th>
                  <th scope="col">Note</th>
                  <th scope="col">Added</th>
                  <th scope="col">
                    <span className="visually-hidden">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rules.map((r) => (
                  <tr key={r.domain}>
                    <td className="keel-key keel-key--quiet">{r.domain}</td>
                    <td>{r.kind === "block" ? "Blocked" : "Allowed"}</td>
                    <td className="keel-meta">{r.note}</td>
                    <td className="keel-meta">{day(r.createdAt)}</td>
                    <td>
                      <ButtonForm
                        action={removeDomainRuleAction}
                        label="Remove"
                        pending="Removing"
                        hidden={{ domain: r.domain }}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
        <section className="keel-panel">
          <h2 className="keel-panel__title">Add a rule</h2>
          <ActionForm action={setDomainRuleAction} submit="Save" pending="Saving" resetOnSuccess>
            <TextField name="domain" label="Domain" placeholder="example.com" mono required />
            <SelectField
              name="kind"
              label="Rule"
              defaultValue="block"
              options={[
                { value: "block", label: "Block: refuse sign-ups from it" },
                { value: "allow", label: "Allow: treat it as a work domain" },
              ]}
            />
            <TextField name="note" label="Note (optional)" maxLength={200} />
          </ActionForm>
        </section>
      </div>
    </>
  );
}
