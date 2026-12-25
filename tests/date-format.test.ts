import { afterEach, describe, expect, it, vi } from "vitest";
import { formatLocalIsoDateTime } from "../src/date-format";

// Built from local time so that the expected wall-clock time is the same in every time zone.
const localTimestamp = new Date(2026, 6, 9, 4, 7, 52, 536).toISOString();

afterEach(() => vi.restoreAllMocks());

describe("formatLocalIsoDateTime", () => {
  it("uses a positive local offset", () => {
    vi.spyOn(Date.prototype, "getTimezoneOffset").mockReturnValue(-120);
    expect(formatLocalIsoDateTime(localTimestamp)).toBe("2026-07-09T04:07:52.536+02:00");
  });

  it("uses a negative local offset", () => {
    vi.spyOn(Date.prototype, "getTimezoneOffset").mockReturnValue(300);
    expect(formatLocalIsoDateTime(localTimestamp)).toBe("2026-07-09T04:07:52.536-05:00");
  });

  it("rejects invalid values", () => {
    expect(() => formatLocalIsoDateTime("not-a-date")).toThrow("Ungültiger Erstellungszeitpunkt");
  });
});
