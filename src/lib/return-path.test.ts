import { describe, expect, it } from "vitest";
import { parseReturnPath, withReturnPath } from "./return-path";

const token = "a".repeat(40) + "_-Z";

describe("return paths", () => {
  it("accept short links and invitations only", () => {
    expect(parseReturnPath("/p/BCDF2345")).toBe("/p/bcdf2345");
    expect(parseReturnPath(`/invitations/${token}`)).toBe(`/invitations/${token}`);
  });

  it.each([
    "https://example.com",
    "//example.com/invitations/x",
    "/albums",
    `/invitations/${token}/../../albums`,
    `/invitations/${token}x`,
    "/invitations/short",
    undefined,
    ["/p/bcdf2345"],
  ])("refuse %s", (value) => {
    expect(parseReturnPath(value)).toBeNull();
  });

  it("are carried as a query parameter", () => {
    expect(withReturnPath("/sign-up", `/invitations/${token}`)).toBe(
      `/sign-up?next=%2Finvitations%2F${token}`,
    );
    expect(withReturnPath("/sign-up", null)).toBe("/sign-up");
  });
});
