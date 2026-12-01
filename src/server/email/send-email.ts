import "server-only";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { Resend } from "resend";
import { env } from "@/server/env";

export type Email = {
  to: string;
  subject: string;
  text: string;
  html: string;
  // The one link the email is about, so tests and the terminal can show it
  link: string;
};

const resend = env.RESEND_API_KEY ? new Resend(env.RESEND_API_KEY) : null;

const writeToOutbox = async (outboxDir: string, email: Email) => {
  const folder = path.resolve(outboxDir);
  await mkdir(folder, { recursive: true });
  const fileName = `${Date.now()}-${crypto.randomUUID()}.json`;
  await writeFile(path.join(folder, fileName), JSON.stringify(email, null, 2));
};

export const sendEmail = async (email: Email) => {
  if (resend) {
    const { error } = await resend.emails.send({
      from: env.EMAIL_FROM,
      to: email.to,
      subject: email.subject,
      text: email.text,
      html: email.html,
    });
    if (error) throw new Error(`Email could not be sent: ${error.message}`);
    return;
  }
  if (env.EMAIL_OUTBOX_DIR) {
    await writeToOutbox(env.EMAIL_OUTBOX_DIR, email);
    return;
  }
  // Local development without an email service
  console.info(`\n✉  Email to ${email.to}: ${email.subject}\n   ${email.link}\n`);
};
