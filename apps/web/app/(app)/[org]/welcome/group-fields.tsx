"use client";

import { useState } from "react";

/** A key from a group name: the first word's first four letters or digits, so Platform is PLAT. */
function keyFromName(name: string): string {
  const word = name
    .normalize("NFKD")
    .toUpperCase()
    .replace(/[^A-Z0-9 ]/g, "")
    .trim()
    .split(/\s+/)[0];
  const key = (word ?? "").slice(0, 4);
  return /^[A-Z][A-Z0-9]+$/.test(key) ? key : "";
}

/** Name and key for a new product group. The key follows the name until someone edits it. */
export function GroupFields() {
  const [name, setName] = useState("");
  const [key, setKey] = useState("");
  const [keyEdited, setKeyEdited] = useState(false);
  return (
    <div className="app-first-run__row">
      <label className="keel-field">
        <span className="keel-field__label">Name</span>
        <input
          className="keel-input"
          name="name"
          required
          maxLength={120}
          placeholder="Web app"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            if (!keyEdited) setKey(keyFromName(e.target.value));
          }}
        />
      </label>
      <label className="keel-field">
        <span className="keel-field__label">Key</span>
        <input
          className="keel-input"
          name="key"
          required
          maxLength={10}
          placeholder="WEB"
          style={{ fontFamily: "var(--font-mono)" }}
          value={key}
          onChange={(e) => {
            setKey(e.target.value.toUpperCase());
            setKeyEdited(e.target.value !== "");
          }}
        />
      </label>
    </div>
  );
}
