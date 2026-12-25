import { describe, expect, it } from "vitest";
import { formatLocalDateTime } from "../src/date-format";

describe("formatLocalDateTime", () => {
  it("returns local wall-clock time as Obsidian stores it", () => {
    // Built from local time so that the expected value is the same in every time zone.
    const timestamp = new Date(2026, 11, 25, 11, 25, 7, 536).toISOString();
    expect(formatLocalDateTime(timestamp)).toBe("2026-12-25T11:25:07");
  });

  it("rejects invalid values", () => {
    expect(() => formatLocalDateTime("not-a-date")).toThrow("Ungültiger Erstellungszeitpunkt");
  });
});
