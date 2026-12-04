import "server-only";
import type { AlbumRole } from "@/server/db/schema";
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

type ExistingAccountContent = { to: string; name: string; signInLink: string; resetLink: string };

export const existingAccountEmail = ({
  to,
  name,
  signInLink,
  resetLink,
}: ExistingAccountContent): Email => {
  const paragraphs = [
    `Hi ${name},`,
    "Someone tried to create a Scrapbook account with this email address, but you already have one.",
    "If it was you, sign in with your existing account. Forgot your password? You can choose a new one.",
    "If it wasn't you, you can ignore this email. Nothing has changed.",
  ];
  return {
    to,
    link: signInLink,
    subject: "You already have a Scrapbook account",
    text: `${paragraphs.join("\n\n")}\n\nSign in: ${signInLink}\nReset your password: ${resetLink}`,
    html: `
<div style="font-family: sans-serif; font-size: 16px; line-height: 1.6; color: #2b2420; max-width: 32rem;">
  ${paragraphs.map((paragraph) => `<p>${escapeHtml(paragraph)}</p>`).join("\n  ")}
  <p><a href="${escapeHtml(signInLink)}" style="color: #a84b25;">Sign in</a></p>
  <p><a href="${escapeHtml(resetLink)}" style="color: #a84b25;">Reset your password</a></p>
</div>`,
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

type InvitationContent = {
  to: string;
  inviterName: string;
  albumTitle: string;
  role: AlbumRole;
  link: string;
};

export const invitationEmail = ({
  to,
  inviterName,
  albumTitle,
  role,
  link,
}: InvitationContent): Email => {
  const paragraphs = [
    "Hi,",
    `${inviterName} invited you to help with the album “${albumTitle}” on Scrapbook, as ${role === "owner" ? "an owner" : "an editor"}.`,
    `Open the link to join. You'll need to sign in, or create an account, with this email address (${to}). The link works for 7 days.`,
    "If you weren't expecting this, you can ignore this email.",
  ];
  return {
    to,
    link,
    subject: `${inviterName} invited you to an album on Scrapbook`,
    text: `${paragraphs.join("\n\n")}\n\n${link}`,
    html: layout(paragraphs, link, "See the invitation"),
  };
};
