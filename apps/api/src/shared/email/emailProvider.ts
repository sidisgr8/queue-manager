import nodemailer from "nodemailer";
import type { Logger } from "../../config/logger.js";

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

export interface EmailProvider {
  send(message: EmailMessage): Promise<void>;
}

export interface SmtpConfig {
  host: string;
  port: number;
  secure: boolean;
  user?: string;
  pass?: string;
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
      const transporter = nodemailer.createTransport({
        host: smtp.host,
        port: smtp.port,
        secure: smtp.secure,
        auth: {
          user: smtp.user,
          pass: smtp.pass,
        },
        connectionTimeout: 10_000,
        greetingTimeout: 10_000,
        socketTimeout: 15_000,
      });

      return {
        async send(message) {
          const sender = from.includes("@") ? from : smtp.user!;
          await transporter.sendMail({
            from: sender,
            to: message.to,
            subject: message.subject,
            text: message.text,
            ...(message.html ? { html: message.html } : {}),
          });
          logger.info(
            { to: message.to, subject: message.subject, host: smtp.host },
            "Email dispatched via SMTP",
          );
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
