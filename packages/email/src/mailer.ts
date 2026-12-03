// Sending email. Everything Shipped sends is transactional (verify an address, reset a password,
// an invitation), so one small interface covers it. Postmark for the hosted service; a logger for
// local development. Self-hosted SMTP can be another implementation of the same interface.

export type Message = {
  to: string;
  subject: string;
  text: string;
  html: string;
  /** Groups messages in the provider's activity view, like "verify-email". */
  tag: string;
};

export type Mailer = {
  /** Shown in the UI and logs: "postmark" or "log". */
  readonly kind: string;
  send(message: Message): Promise<void>;
};

export class EmailError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = "EmailError";
  }
}

/**
 * Postmark's transactional API. The server token is per Postmark server; "outbound" is the
 * default transactional stream, kept apart from any bulk mail later.
 */
export function postmarkMailer(options: {
  serverToken: string;
  from: string;
  fetch?: typeof fetch;
}): Mailer {
  const send = options.fetch ?? fetch;
  return {
    kind: "postmark",
    async send(message) {
      const res = await send("https://api.postmarkapp.com/email", {
        method: "POST",
        headers: {
          accept: "application/json",
          "content-type": "application/json",
          "x-postmark-server-token": options.serverToken,
        },
        body: JSON.stringify({
          From: options.from,
          To: message.to,
          Subject: message.subject,
          TextBody: message.text,
          HtmlBody: message.html,
          Tag: message.tag,
          MessageStream: "outbound",
          TrackOpens: false,
          TrackLinks: "None",
        }),
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) {
        // Postmark answers { ErrorCode, Message }. Never echo the token or the body we sent.
        let detail = `HTTP ${res.status}`;
        try {
          const body = (await res.json()) as { ErrorCode?: number; Message?: string };
          if (body.Message) detail = `${body.Message} (code ${body.ErrorCode})`;
        } catch {}
        throw new EmailError(`Postmark refused the message: ${detail}`, res.status);
      }
    },
  };
}

/** Local development: prints the message, links included, instead of sending it. */
export function logMailer(log: (line: string) => void = console.log): Mailer {
  return {
    kind: "log",
    async send(message) {
      log(`[email:${message.tag}] to ${message.to}: ${message.subject}\n${message.text}`);
    },
  };
}
