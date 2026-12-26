import { describe, expect, it } from "vitest";
import { createNoteName, sanitizePathSegment, stableShortHash, withStableSuffix } from "../src/path-utils";

describe("path utilities", () => {
  it("sanitizes invalid and reserved Windows names", () => {
    expect(sanitizePathSegment(' Projekt: A/B? ', "Fallback")).toBe("Projekt- A-B-");
    expect(sanitizePathSegment("CON", "Fallback")).toBe("_CON");
    expect(sanitizePathSegment("...", "Fallback")).toBe("Fallback");
  });

  it("shortens long names without splitting an emoji", () => {
    expect(createNoteName(`A${"d".repeat(256)}`)).toBe(`A${"d".repeat(159)}`);
    expect(sanitizePathSegment(`${"d".repeat(159)}😀`, "Fallback")).toBe("d".repeat(159));
  });

  it("creates deterministic collision suffixes", () => {
    expect(stableShortHash("same-id")).toBe(stableShortHash("same-id"));
    expect(stableShortHash("same-id")).not.toBe(stableShortHash("other-id"));
    expect(withStableSuffix("Task", "same-id")).toMatch(/^Task \([a-z0-9]{7}\)$/);
  });

  it("prefixes URL titles and keeps them readable", () => {
    expect(createNoteName("https://www.example.com/a/b?c=1#d")).toBe("URL - example.com-a-b-c=1-d");
    expect(createNoteName(" https://example.com/ ")).toBe("URL - example.com");
    expect(createNoteName(`https://example.com/${"x".repeat(300)}`).length).toBeLessThanOrEqual(106);
  });

  it("removes characters that break Obsidian links or hide the note", () => {
    expect(createNoteName("[Idee] C# lernen")).toBe("(Idee) C- lernen");
    expect(createNoteName(".gitignore anlegen")).toBe("gitignore anlegen");
    expect(createNoteName("Lesen: https://example.com/a")).toBe("Lesen- example.com-a");
    expect(createNoteName("???")).toBe("---");
    expect(createNoteName("")).toBe("Unbenannter Task");
  });
});
