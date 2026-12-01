type AuthError = { code?: string | undefined; status: number };

// Turns Better Auth errors into plain sentences. Messages never confirm
// whether an email address has an account.
export const describeAuthError = (error: AuthError) => {
  if (error.status === 429) return "Too many attempts. Wait a minute, then try again.";
  switch (error.code) {
    case "INVALID_EMAIL_OR_PASSWORD":
      return "That email and password don't match. Check them and try again.";
    case "EMAIL_NOT_VERIFIED":
      return "Confirm your email first. We've sent you a new link.";
    case "PASSWORD_COMPROMISED":
      return "This password has appeared in a data breach. Choose a different one.";
    case "PASSWORD_UNCHANGED":
      return "That's your current password. Choose a different one, or sign in with it.";
    case "PASSWORD_TOO_SHORT":
      return "Use at least 12 characters.";
    case "INVALID_TOKEN":
      return "This link has expired or was already used. Ask for a new one.";
    default:
      return "Something went wrong. Try again in a moment.";
  }
};

export const isExistingAccountError = (error: AuthError) =>
  error.code === "USER_ALREADY_EXISTS" || error.code === "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL";

export type FormState =
  | { status: "idle" }
  | { status: "submitting" }
  | { status: "error"; message: string }
  | { status: "done"; message: string };
