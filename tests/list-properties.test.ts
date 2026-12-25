import { describe, expect, it, vi } from "vitest";

// JSON is a subset of YAML and sufficient to test everything around the Obsidian parser.
vi.mock("obsidian", () => ({
  parseYaml: (text: string): unknown => JSON.parse(text),
  stringifyYaml: (value: Record<string, unknown>) =>
    Object.entries(value)
      .map(([key, entry]) => `${key}: ${JSON.stringify(entry)}\n`)
      .join("")
}));

import { parseListProperties } from "../src/list-properties";

describe("parseListProperties", () => {
  it("returns one YAML block per property", () => {
    expect(parseListProperties('{"type":"note","areas":["[[Haus]]"]}')).toEqual([
      { key: "type", yaml: 'type: "note"' },
      { key: "areas", yaml: 'areas: ["[[Haus]]"]' }
    ]);
    expect(parseListProperties("  \n")).toEqual([]);
  });

  it("rejects invalid, unstructured and reserved input", () => {
    expect(() => parseListProperties("{")).toThrow("kein gültiges YAML");
    expect(() => parseListProperties('"text"')).toThrow("name: wert");
    expect(() => parseListProperties('{"priority":"high"}')).toThrow("vom Plugin verwaltet");
    expect(() => parseListProperties('{"project":[["Haus"]]}')).toThrow("Anführungszeichen");
    expect(() => parseListProperties('{"areas":["a",[["Haus"]]]}')).toThrow("Anführungszeichen");
  });
});
