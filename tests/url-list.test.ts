import { describe, expect, it, vi } from "vitest";

vi.mock("obsidian", () => ({ parseYaml: vi.fn(), stringifyYaml: vi.fn() }));

import type { TodoTask } from "../src/types";
import { appendUrls, createUrlListMarkdown, planUrlImport } from "../src/url-list";

function createTask(id: string, title: string): TodoTask {
  return { id, title, status: "notStarted", importance: "normal", createdDateTime: "2026-01-01T00:00:00Z" };
}

describe("URL lists", () => {
  it("ignores URLs that are already in the note or appear twice", () => {
    const plan = planUrlImport(
      "- [Bekannt](https://a.de/x)\n",
      [
        createTask("1", "https://a.de/x"),
        createTask("2", "Neu https://b.de und https://c.de"),
        createTask("3", "https://b.de/"),
        createTask("4", "Ohne Link")
      ],
      "Links.md"
    );
    expect(plan.urls).toEqual(["https://b.de", "https://c.de"]);
    expect(plan.items.map((item) => item.status)).toEqual(["skipped", "created", "skipped", "skipped"]);
    expect(plan.items.map((item) => item.message)).toEqual([
      undefined,
      undefined,
      undefined,
      "Der Titel enthält keine URL."
    ]);
  });

  it("creates a note with identification and list properties", () => {
    expect(createUrlListMarkdown("list", ["https://a.de"], [{ key: "type", yaml: "type: links" }])).toBe(
      '---\nms-todo-url-list-id: "list"\ntags:\n  - ms-todo\ntype: links\n---\n\n- https://a.de\n'
    );
  });

  it("appends URLs without changing existing text", () => {
    expect(appendUrls("- https://a.de\n", ["https://b.de"])).toBe("- https://a.de\n- https://b.de\n");
    expect(appendUrls("Eigener Text", ["https://b.de"])).toBe("Eigener Text\n\n- https://b.de\n");
    expect(appendUrls("- https://a.de\r\n", ["https://b.de"])).toBe("- https://a.de\r\n- https://b.de\r\n");
    expect(appendUrls("Text", [])).toBe("Text");
  });
});
