import { describe, expect, it } from "vitest";
import { recordedOn } from "./recorded-date";

const iPhone = (text: string) => ({ raw: { "com.apple.quicktime.creationdate": text } });

describe("the day a video was recorded", () => {
  it("is the local day an iPhone wrote", () => {
    expect(recordedOn(iPhone("2026-05-14T00:03:22+1000"))).toBe("2026-05-14");
    expect(
      recordedOn({ ...iPhone("2026-05-14T00:03:22+1000"), creationTime: new Date(2026, 4, 13) }),
    ).toBe("2026-05-14");
  });

  it("is this device's day when the file only has a moment", () => {
    expect(recordedOn({ creationTime: new Date(2024, 1, 29, 23, 30) })).toBe("2024-02-29");
  });

  it("is unknown when the file says nothing or something impossible", () => {
    expect(recordedOn({})).toBeNull();
    expect(recordedOn(iPhone("2026-02-30T10:00:00Z"))).toBeNull();
    expect(recordedOn({ creationTime: new Date(1970, 0, 1) })).toBeNull();
  });
});
