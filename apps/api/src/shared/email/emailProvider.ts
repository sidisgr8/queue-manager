import nodemailer from "nodemailer";
import type { Logger } from "../../config/logger.js";

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

export interface EmailProvider {
  readonly mode?: "console" | "resend" | "smtp" | "disabled";
  send(message: EmailMessage): Promise<void>;
}

export interface SmtpConfig {
  host: string;
  port: number;
  secure: boolean;
  user?: string;
  pass?: string;
}

function isTransientSmtpError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const e = err as { code?: string; responseCode?: number };
  if (e.code && ["ETIMEDOUT", "ECONNECTION", "ECONNRESET", "ESOCKET", "EPIPE"].includes(e.code)) {
    return true;
  }
  if (typeof e.responseCode === "number" && e.responseCode >= 400 && e.responseCode < 500) {
    return true;
  }
  return false;
}

export function createEmailProvider(
  mode: "console" | "resend" | "smtp" | "disabled",
  from: string,
  logger: Logger,
  resendApiKey?: string,
  smtp?: SmtpConfig,
): EmailProvider {
  if (mode === "disabled") {
    return {
      mode: "disabled",
      async send() {
        // Intentionally no-op in disabled mode
      },
    };
  }

  if (mode === "smtp") {
    if (!smtp?.user || !smtp?.pass) {
      logger.warn(
        "EMAIL_PROVIDER=smtp but SMTP_USER or SMTP_PASS is missing; falling back to console email adapter",
      );
    } else {
      const effectiveSecure =
        smtp.port === 465 ? true : smtp.port === 587 ? false : smtp.secure;
      if (effectiveSecure !== smtp.secure) {
        logger.warn(
          { port: smtp.port, configuredSecure: smtp.secure, effectiveSecure },
          "Auto-adjusted SMTP_SECURE to match SMTP_PORT",
        );
      }

      const transporter = nodemailer.createTransport({
        host: smtp.host,
        port: smtp.port,
        secure: effectiveSecure,
        pool: true,
        maxConnections: 2,
        maxMessages: 50,
        auth: {
          user: smtp.user,
          pass: smtp.pass,
        },
        connectionTimeout: 10_000,
        greetingTimeout: 10_000,
        socketTimeout: 20_000,
      });

      const safeFrom =
        !from.includes("@") || from.includes("queuesys.local")
          ? `QueueSys <${smtp.user}>`
          : from;

      return {
        mode: "smtp",
        async send(message) {
          const mail = {
            from: safeFrom,
            to: message.to,
            subject: message.subject,
            text: message.text,
            ...(message.html ? { html: message.html } : {}),
          };
          let lastErr: unknown;
          for (let attempt = 1; attempt <= 2; attempt += 1) {
            try {
              const info = await transporter.sendMail(mail);
              logger.info(
                {
                  to: message.to,
                  subject: message.subject,
                  host: smtp.host,
                  messageId: info.messageId,
                  attempt,
                },
                "Email dispatched via SMTP",
              );
              return;
            } catch (err) {
              lastErr = err;
              if (attempt < 2 && isTransientSmtpError(err)) {
                logger.warn(
                  { err, to: message.to, subject: message.subject, attempt },
                  "Transient SMTP failure; retrying once",
                );
                await new Promise((resolve) => setTimeout(resolve, 800));
                continue;
              }
              break;
            }
          }
          logger.error(
            { err: lastErr, to: message.to, subject: message.subject, host: smtp.host },
            "SMTP email delivery failed",
          );
          throw lastErr;
        },
      };
    }
  }

  if (mode === "resend") {
    if (!resendApiKey) {
      logger.warn(
        "EMAIL_PROVIDER=resend but RESEND_API_KEY is missing; falling back to console email adapter",
      );
    } else {
      return {
        mode: "resend",
        async send(message) {
          const res = await fetch("https://api.resend.com/emails", {
            method: "POST",
            headers: {
              Authorization: `Bearer ${resendApiKey}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              from,
              to: [message.to],
              subject: message.subject,
              text: message.text,
              ...(message.html ? { html: message.html } : {}),
            }),
          });
          if (!res.ok) {
            const errText = await res.text().catch(() => "");
            logger.error(
              { status: res.status, body: errText.slice(0, 300) },
              "Resend email delivery failed",
            );
            throw new Error(`Email delivery failed with status ${res.status}`);
          }
          logger.info({ to: message.to, subject: message.subject }, "Email dispatched via Resend");
        },
      };
    }
  }

  return {
    mode: "console",
    async send(message) {
      logger.info(
        {
          email: {
            from,
            to: message.to,
            subject: message.subject,
            preview: message.text.slice(0, 240),
          },
        },
        "Email dispatched (console provider)",
      );
    },
  };
}
