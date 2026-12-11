import { describe, expect, it } from "vitest";
import { signOutDestination } from "./sign-out-destination";

describe("where signing out leads", () => {
  it("stays on a short-link page or its album", () => {
    expect(signOutDestination("/p/b4t9drvd")).toBe("/p/b4t9drvd");
    expect(signOutDestination("/p/b4t9drvd/album")).toBe("/p/b4t9drvd/album");
  });

  it("goes home from screens that need an account", () => {
    expect(signOutDestination("/albums")).toBe("/");
    expect(signOutDestination("/account")).toBe("/");
    expect(signOutDestination("/p/b4t9drvd/other")).toBe("/");
  });
});
