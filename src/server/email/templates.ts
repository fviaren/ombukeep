import "server-only";
import type { Email } from "./send-email";

type EmailContent = { to: string; name: string; link: string };

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`);

const layout = (paragraphs: readonly string[], link: string, buttonLabel: string) => `
<div style="font-family: sans-serif; font-size: 16px; line-height: 1.6; color: #2b2420; max-width: 32rem;">
  ${paragraphs.map((paragraph) => `<p>${escapeHtml(paragraph)}</p>`).join("\n  ")}
  <p><a href="${escapeHtml(link)}" style="color: #a84b25;">${escapeHtml(buttonLabel)}</a></p>
</div>`;

export const verificationEmail = ({ to, name, link }: EmailContent): Email => {
  const paragraphs = [
    `Hi ${name},`,
    "Confirm your email address to finish creating your Scrapbook account. The link works for one hour.",
    "If you didn't sign up, you can ignore this email.",
  ];
  return {
    to,
    link,
    subject: "Confirm your email for Scrapbook",
    text: `${paragraphs.join("\n\n")}\n\n${link}`,
    html: layout(paragraphs, link, "Confirm your email"),
  };
};

export const passwordResetEmail = ({ to, name, link }: EmailContent): Email => {
  const paragraphs = [
    `Hi ${name},`,
    "Someone asked to reset the password for your Scrapbook account. Use the link below to choose a new one. It works for one hour.",
    "If it wasn't you, ignore this email: your password stays the same.",
  ];
  return {
    to,
    link,
    subject: "Reset your Scrapbook password",
    text: `${paragraphs.join("\n\n")}\n\n${link}`,
    html: layout(paragraphs, link, "Choose a new password"),
  };
};
