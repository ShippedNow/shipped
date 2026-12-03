import { logMailer, type Mailer, postmarkMailer } from "@shipped/email";

// Which mailer this deployment uses. POSTMARK_SERVER_TOKEN set: Postmark. Otherwise, in
// development, links are printed to the server log; in production there is no email at all, and
// the features that need it (sign-up, password reset, emailed invitations) are not offered.

const globalForMail = globalThis as unknown as { shippedMailer?: Mailer | null };

export function emailFrom(): string {
  return process.env.EMAIL_FROM || "Shipped <no-reply@shipped.now>";
}

export function getMailer(): Mailer | null {
  if (globalForMail.shippedMailer !== undefined) return globalForMail.shippedMailer;
  const token = process.env.POSTMARK_SERVER_TOKEN;
  globalForMail.shippedMailer = token
    ? postmarkMailer({ serverToken: token, from: emailFrom() })
    : process.env.NODE_ENV === "production"
      ? null
      : logMailer();
  return globalForMail.shippedMailer;
}
