import nodemailer from 'nodemailer';
import { env } from './env';

const transport = nodemailer.createTransport({
  host: env.SMTP_HOST,
  port: env.SMTP_PORT,
  secure: env.SMTP_PORT === 465,
  auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
});

export async function sendEmail(args: {
  to?: string | string[];
  bcc?: string | string[];
  subject: string;
  html: string;
  text: string;
}) {
  await transport.sendMail({
    from: env.SMTP_FROM,
    // Either `to` (visible) or `bcc` (private) is required by SMTP. For
    // fan-outs to many neighbours we use bcc with `to` mirroring the from
    // address so recipients don't see each other's emails.
    to: args.to ? (Array.isArray(args.to) ? args.to.join(',') : args.to) : env.SMTP_FROM,
    bcc: Array.isArray(args.bcc) ? args.bcc.join(',') : args.bcc,
    subject: args.subject,
    html: args.html,
    text: args.text,
  });
}
