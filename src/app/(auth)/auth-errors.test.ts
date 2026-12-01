import { describe, expect, it } from "vitest";
import { describeAuthError, isExistingAccountError } from "./auth-errors";

describe("describeAuthError", () => {
  it("explains rate limiting whatever the code", () => {
    expect(describeAuthError({ code: "INVALID_EMAIL_OR_PASSWORD", status: 429 })).toMatch(
      /too many attempts/i,
    );
  });

  it("doesn't reveal whether an account exists", () => {
    expect(describeAuthError({ code: "INVALID_EMAIL_OR_PASSWORD", status: 401 })).not.toMatch(
      /no account|not found|doesn't exist/i,
    );
  });

  it("falls back to a general message", () => {
    expect(describeAuthError({ status: 500 })).toMatch(/something went wrong/i);
  });
});

describe("isExistingAccountError", () => {
  it("recognises both codes for an email that's already registered", () => {
    expect(isExistingAccountError({ code: "USER_ALREADY_EXISTS", status: 422 })).toBe(true);
    expect(
      isExistingAccountError({ code: "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL", status: 422 }),
    ).toBe(true);
    expect(isExistingAccountError({ code: "PASSWORD_TOO_SHORT", status: 400 })).toBe(false);
  });
});
