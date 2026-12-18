import type { Message } from "./mailer";

// The emails Shipped sends. Short, plain, one link each. Every message has a text part, and
// the HTML part carries the same words.

function escapeHtml(s: string): string {
  return s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function html(lines: string[], link: { url: string; label: string }, footer: string): string {
  const paras = lines.map((l) => `<p style="margin:0 0 16px">${escapeHtml(l)}</p>`).join("");
  return `<!doctype html><html><body style="margin:0;padding:24px;background:#f6f7f9;font-family:Inter,system-ui,sans-serif;color:#171b22;font-size:15px;line-height:22px">
<div style="max-width:520px;margin:0 auto;background:#fff;border:1px solid #e3e6ea;border-radius:8px;padding:28px">
<p style="margin:0 0 20px;font-weight:700">Shipped</p>${paras}
<p style="margin:24px 0"><a href="${escapeHtml(link.url)}" style="background:#0f1217;color:#fff;text-decoration:none;padding:10px 16px;border-radius:6px;display:inline-block">${escapeHtml(link.label)}</a></p>
<p style="margin:0;color:#5b6577;font-size:13px">${escapeHtml(footer)}</p>
<p style="margin:8px 0 0;color:#5b6577;font-size:12px;word-break:break-all">${escapeHtml(link.url)}</p>
</div></body></html>`;
}

function text(lines: string[], url: string, footer: string): string {
  return [...lines, "", url, "", footer].join("\n");
}

export function verifyEmailMessage(to: { email: string; name: string }, url: string): Message {
  const lines = [
    `Hi ${to.name},`,
    "Confirm this is your email address to finish creating your Shipped account.",
  ];
  const footer = "The link works for an hour. If you didn't sign up, ignore this email.";
  return {
    to: to.email,
    subject: "Confirm your email for Shipped",
    text: text(lines, url, footer),
    html: html(lines, { url, label: "Confirm email" }, footer),
    tag: "verify-email",
  };
}

export function resetPasswordMessage(to: { email: string; name: string }, url: string): Message {
  const lines = [`Hi ${to.name},`, "Someone asked to reset the password for your Shipped account."];
  const footer =
    "The link works for an hour. If it wasn't you, ignore this email; your password stays as it is.";
  return {
    to: to.email,
    subject: "Reset your Shipped password",
    text: text(lines, url, footer),
    html: html(lines, { url, label: "Choose a new password" }, footer),
    tag: "reset-password",
  };
}

/**
 * Sign-up with an address that already has a login. The sign-up page answers the same either
 * way, so this email is how the owner learns they should sign in instead.
 */
export function existingAccountMessage(
  to: { email: string; name: string },
  signInUrl: string,
): Message {
  const lines = [
    `Hi ${to.name},`,
    "Someone tried to create a Shipped account with this email address, but it already has one.",
    "Sign in with your password. If you've forgotten it, choose “Forgot your password?” on the sign-in page.",
  ];
  const footer = "If it wasn't you, ignore this email; nothing about your account has changed.";
  return {
    to: to.email,
    subject: "You already have a Shipped account",
    text: text(lines, signInUrl, footer),
    html: html(lines, { url: signInUrl, label: "Sign in" }, footer),
    tag: "existing-account",
  };
}

export function invitationMessage(
  to: string,
  input: { organization: string; inviter: string; url: string; days: number },
): Message {
  const lines = [
    `${input.inviter} invited you to join ${input.organization} on Shipped.`,
    "Shipped tracks what your team plans against what actually merged and shipped.",
  ];
  const footer = `The link works once and expires in ${input.days} days.`;
  return {
    to,
    subject: `Join ${input.organization} on Shipped`,
    text: text(lines, input.url, footer),
    html: html(lines, { url: input.url, label: `Join ${input.organization}` }, footer),
    tag: "invitation",
  };
}
