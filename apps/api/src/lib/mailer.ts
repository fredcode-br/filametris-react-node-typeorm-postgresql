import nodemailer, { type Transporter } from 'nodemailer';
import { env } from '../config/env.js';
import { logger } from './logger.js';

let transporter: Transporter | null = null;

/** Messages sent with MAIL_TRANSPORT=json (tests) are kept here for inspection. */
export const sentMails: { to: string; subject: string; text: string }[] = [];

function getTransporter(): Transporter {
  if (!transporter) {
    transporter =
      env.MAIL_TRANSPORT === 'json'
        ? nodemailer.createTransport({ jsonTransport: true })
        : nodemailer.createTransport({
            host: env.SMTP_HOST,
            port: env.SMTP_PORT,
            secure: env.SMTP_SECURE,
            auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASSWORD } : undefined,
          });
  }
  return transporter;
}

export async function sendMail(
  to: string,
  subject: string,
  text: string,
  html?: string,
): Promise<void> {
  if (env.MAIL_TRANSPORT === 'json') sentMails.push({ to, subject, text });
  try {
    await getTransporter().sendMail({ from: env.MAIL_FROM, to, subject, text, html });
  } catch (err) {
    // Never reveal delivery failures to the caller (avoids account enumeration).
    logger.error({ err }, 'Falha ao enviar e-mail');
  }
}
