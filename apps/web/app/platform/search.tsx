/** A plain GET search box; the page reads ?q. */
export function Search({ q, placeholder }: { q?: string; placeholder: string }) {
  return (
    <search>
      <form className="platform-search">
        <input
          className="keel-input"
          name="q"
          defaultValue={q}
          placeholder={placeholder}
          aria-label={placeholder}
        />
        <button className="keel-btn" type="submit">
          Search
        </button>
      </form>
    </search>
  );
}
