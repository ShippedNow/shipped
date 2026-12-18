// Sign-up sends someone whose address already has a login to sign-in, with the address filled
// in. It goes through session storage rather than the URL, so it stays out of server logs and
// browser history. Read once, then cleared.

const KEY = "shipped:sign-in-email";

export function handOverSignInEmail(email: string): void {
  try {
    sessionStorage.setItem(KEY, email);
  } catch {
    // Storage blocked: sign-in still works, the field just starts empty.
  }
}

export function takeSignInEmail(): string | null {
  try {
    const email = sessionStorage.getItem(KEY);
    sessionStorage.removeItem(KEY);
    return email;
  } catch {
    return null;
  }
}
