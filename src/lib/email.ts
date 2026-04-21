import nodemailer from 'nodemailer';
import { env } from './env';

const transport = nodemailer.createTransport({
  host: env.SMTP_HOST,
  port: env.SMTP_PORT,
  secure: env.SMTP_PORT === 465,
  auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
});

export async function sendEmail(args: {
  to: string | string[];
  subject: string;
  html: string;
  text: string;
}) {
  await transport.sendMail({
    from: env.SMTP_FROM,
    to: Array.isArray(args.to) ? args.to.join(',') : args.to,
    subject: args.subject,
    html: args.html,
    text: args.text,
  });
}
