import { describe, expect, it } from "vitest";
import {
  EmailError,
  existingAccountMessage,
  invitationMessage,
  logMailer,
  postmarkMailer,
  verifyEmailMessage,
} from "./index";

describe("postmark", () => {
  it("sends on the transactional stream with the server token, and no tracking", async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    const mailer = postmarkMailer({
      serverToken: "tok",
      from: "Shipped <no-reply@shipped.now>",
      fetch: (async (url: string, init: RequestInit) => {
        calls.push({ url, init });
        return new Response(JSON.stringify({ ErrorCode: 0 }), { status: 200 });
      }) as typeof fetch,
    });
    await mailer.send(verifyEmailMessage({ email: "a@x.test", name: "Ada" }, "https://app/v?t=1"));
    expect(calls[0]?.url).toBe("https://api.postmarkapp.com/email");
    const headers = calls[0]?.init.headers as Record<string, string>;
    expect(headers["x-postmark-server-token"]).toBe("tok");
    const body = JSON.parse(String(calls[0]?.init.body));
    expect(body).toMatchObject({
      From: "Shipped <no-reply@shipped.now>",
      To: "a@x.test",
      MessageStream: "outbound",
      Tag: "verify-email",
      TrackOpens: false,
      TrackLinks: "None",
    });
    expect(body.TextBody).toContain("https://app/v?t=1");
  });

  it("reports Postmark's reason without leaking the token", async () => {
    const mailer = postmarkMailer({
      serverToken: "secret-token",
      from: "x@y.test",
      fetch: (async () =>
        new Response(JSON.stringify({ ErrorCode: 406, Message: "Inactive recipient" }), {
          status: 422,
        })) as unknown as typeof fetch,
    });
    const err = await mailer
      .send(verifyEmailMessage({ email: "a@x.test", name: "A" }, "u"))
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(EmailError);
    expect(String((err as Error).message)).toContain("Inactive recipient");
    expect(String((err as Error).message)).not.toContain("secret-token");
  });
});

describe("templates", () => {
  it("escape names in HTML", () => {
    const m = invitationMessage("b@x.test", {
      organization: "<Acme>",
      inviter: "Ada & co",
      url: "https://app/invite/t",
      days: 7,
    });
    expect(m.html).toContain("&lt;Acme&gt;");
    expect(m.html).toContain("Ada &amp; co");
    expect(m.text).toContain("https://app/invite/t");
  });

  it("tell an existing account holder to sign in, with the link in both parts", () => {
    const m = existingAccountMessage(
      { email: "ada@x.test", name: "Ada <3" },
      "https://app.shipped.now/sign-in",
    );
    expect(m).toMatchObject({ to: "ada@x.test", tag: "existing-account" });
    expect(m.subject).toBe("You already have a Shipped account");
    expect(m.text).toContain("https://app.shipped.now/sign-in");
    expect(m.html).toContain('href="https://app.shipped.now/sign-in"');
    expect(m.html).toContain("Ada &lt;3");
  });

  it("the log mailer prints the link for local development", async () => {
    const lines: string[] = [];
    await logMailer((l) => lines.push(l)).send(
      verifyEmailMessage({ email: "a@x.test", name: "A" }, "https://local/verify"),
    );
    expect(lines[0]).toContain("https://local/verify");
  });
});
