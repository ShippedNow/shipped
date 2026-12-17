import { MIN_PASSWORD_LENGTH } from "@shipped/auth/rules";

/** The second password box on every form where someone chooses a password. */
export function ConfirmPasswordField({ label = "Confirm password" }: { label?: string }) {
  return (
    <label className="keel-field">
      <span className="keel-field__label">{label}</span>
      <input
        className="keel-input"
        name="confirmPassword"
        type="password"
        autoComplete="new-password"
        minLength={MIN_PASSWORD_LENGTH}
        required
      />
    </label>
  );
}
