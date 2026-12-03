"use client";

import { createContext, useActionState, useContext, useId } from "react";
import type { FormState } from "@/lib/planning";
import { OrgField } from "./org-context";

// Forms for planning data. ActionForm owns the server action's state; the fields read it to show
// their own problem and to keep what was typed when a save is refused.

const StateContext = createContext<FormState>({});

type Action = (prev: FormState, form: FormData) => Promise<FormState>;

export function ActionForm({
  action,
  submit,
  pending: pendingLabel,
  quiet,
  resetOnSuccess,
  children,
}: {
  action: Action;
  submit: string;
  pending: string;
  quiet?: boolean;
  resetOnSuccess?: boolean;
  children?: React.ReactNode;
}) {
  const [state, run, pending] = useActionState<FormState, FormData>(action, {});
  return (
    <StateContext.Provider value={state}>
      <form
        className="keel-form"
        action={run}
        key={resetOnSuccess && state.ok ? JSON.stringify(state) : undefined}
      >
        <OrgField />
        {children}
        {state.error && (
          <p className="keel-alert" role="alert">
            {state.error}
          </p>
        )}
        {state.ok && (
          <p className="keel-meta" role="status">
            {state.ok}
          </p>
        )}
        <div className="keel-cluster">
          <button
            className={quiet ? "keel-btn" : "keel-btn keel-btn--primary"}
            type="submit"
            disabled={pending}
          >
            {pending ? pendingLabel : submit}
          </button>
        </div>
      </form>
    </StateContext.Provider>
  );
}

/** A form that is only a button, like Archive or Remove. */
export function ButtonForm({
  action,
  label,
  pending: pendingLabel,
  hidden,
}: {
  action: Action;
  label: string;
  pending: string;
  hidden: Record<string, string | number>;
}) {
  const [state, run, pending] = useActionState<FormState, FormData>(action, {});
  return (
    <form action={run} className="keel-stack">
      <OrgField />
      {Object.entries(hidden).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <button className="keel-btn keel-btn--quiet" type="submit" disabled={pending}>
        {pending ? pendingLabel : label}
      </button>
      {state.error && (
        <p className="keel-alert" role="alert">
          {state.error}
        </p>
      )}
    </form>
  );
}

function useField(name: string, defaultValue?: string | null) {
  const state = useContext(StateContext);
  const id = useId();
  const error = state.fieldErrors?.[name];
  const sent = state.values?.[name];
  const value = typeof sent === "string" ? sent : (defaultValue ?? "");
  return { id, error, value, errorId: `${id}-error` };
}

function Problem({ id, error, hint }: { id: string; error?: string; hint?: string }) {
  if (error)
    return (
      <span className="keel-field__error" id={id}>
        {error}
      </span>
    );
  if (hint) return <span className="keel-field__hint">{hint}</span>;
  return null;
}

type Common = { name: string; label: string; hint?: string; required?: boolean };

export function TextField({
  defaultValue,
  maxLength,
  placeholder,
  type = "text",
  mono,
  ...f
}: Common & {
  defaultValue?: string | null;
  maxLength?: number;
  placeholder?: string;
  type?: "text" | "date";
  mono?: boolean;
}) {
  const { id, error, value, errorId } = useField(f.name, defaultValue);
  return (
    <label className="keel-field" htmlFor={id}>
      <span className="keel-field__label">{f.label}</span>
      <input
        id={id}
        className="keel-input"
        style={mono ? { fontFamily: "var(--font-mono)" } : undefined}
        name={f.name}
        type={type}
        defaultValue={value}
        key={value}
        maxLength={maxLength}
        placeholder={placeholder}
        required={f.required}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
      />
      <Problem id={errorId} error={error} hint={f.hint} />
    </label>
  );
}

export function TextArea({
  defaultValue,
  maxLength,
  ...f
}: Common & { defaultValue?: string | null; maxLength?: number }) {
  const { id, error, value, errorId } = useField(f.name, defaultValue);
  return (
    <label className="keel-field" htmlFor={id}>
      <span className="keel-field__label">{f.label}</span>
      <textarea
        id={id}
        className="keel-input"
        name={f.name}
        defaultValue={value}
        key={value}
        maxLength={maxLength}
        required={f.required}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
      />
      <Problem id={errorId} error={error} hint={f.hint} />
    </label>
  );
}

export type Option = { value: string; label: string };

export function SelectField({
  options,
  defaultValue,
  empty,
  ...f
}: Common & { options: Option[]; defaultValue?: string | null; empty?: string }) {
  const { id, error, value, errorId } = useField(f.name, defaultValue);
  return (
    <label className="keel-field" htmlFor={id}>
      <span className="keel-field__label">{f.label}</span>
      <select
        id={id}
        className="keel-input"
        name={f.name}
        defaultValue={value}
        key={value}
        required={f.required}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
      >
        {empty !== undefined && <option value="">{empty}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <Problem id={errorId} error={error} hint={f.hint} />
    </label>
  );
}

export function CheckboxList({
  options,
  defaultValue = [],
  ...f
}: Common & { options: Option[]; defaultValue?: string[] }) {
  const state = useContext(StateContext);
  const sent = state.values?.[f.name];
  const checked = new Set(Array.isArray(sent) ? sent : defaultValue);
  const error = state.fieldErrors?.[f.name];
  const id = useId();
  return (
    <fieldset
      className="keel-field"
      style={{ border: 0, padding: 0, margin: 0 }}
      aria-describedby={error ? `${id}-error` : undefined}
    >
      <legend className="keel-field__label" style={{ marginBottom: 4 }}>
        {f.label}
      </legend>
      {options.length === 0 ? (
        <span className="keel-field__hint">{f.hint ?? "Nothing to choose yet."}</span>
      ) : (
        <div className="keel-choices">
          {options.map((o) => (
            <label key={o.value} className="keel-choice">
              <input
                type="checkbox"
                name={f.name}
                value={o.value}
                defaultChecked={checked.has(o.value)}
              />
              {o.label}
            </label>
          ))}
        </div>
      )}
      <Problem id={`${id}-error`} error={error} />
    </fieldset>
  );
}
