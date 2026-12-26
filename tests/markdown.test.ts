import { describe, expect, it } from "vitest";
import { createTaskMarkdown } from "../src/markdown";
import type { ChecklistItem, NoteOptions, TodoTask } from "../src/types";

// Built from local time so that the expected wall-clock time is the same in every time zone.
const createdDateTime = new Date(2026, 6, 9, 4, 7, 52, 536).toISOString();

const task: TodoTask = {
  id: "task/id=1",
  title: "Angebot vorbereiten",
  status: "notStarted",
  importance: "high",
  createdDateTime,
  body: { content: "Zeile 1\nZeile 2", contentType: "text" }
};

const checklistItems: ChecklistItem[] = [
  { id: "open", displayName: "Entwurf erstellen", isChecked: false },
  { id: "done", displayName: "Erledigt", isChecked: true }
];

const options: NoteOptions = { subtaskStyle: "bullet", listProperties: [], attachmentLines: [] };

describe("createTaskMarkdown", () => {
  it("creates exact YAML and optional sections", () => {
    expect(createTaskMarkdown(task, "list/id=1", checklistItems, options)).toBe(`---
ms-todo-task-id: "task/id=1"
ms-todo-list-id: "list/id=1"
date_created: 2026-07-09T04:07:52
priority: high
status: none
tags:
  - ms-todo
  - task
---

<!-- ms-todo:start (Inhalt wird beim Import ersetzt) -->

## Teilaufgaben

- Entwurf erstellen

## Notizen

Zeile 1
Zeile 2

<!-- ms-todo:end -->
`);
  });

  it("omits empty sections and maps non-high importance to low", () => {
    const minimalTask: TodoTask = {
      ...task,
      importance: "normal",
      body: { content: "   ", contentType: "text" }
    };
    const markdown = createTaskMarkdown(minimalTask, "list", [], options);
    expect(markdown).toContain("priority: low");
    expect(markdown).not.toContain("# Teilaufgaben");
    expect(markdown).not.toContain("# Notizen");
    expect(markdown).not.toContain("<!-- ms-todo:");
  });

  it("keeps HTML notes unchanged", () => {
    const htmlTask: TodoTask = {
      ...task,
      body: { content: "<p><strong>Wichtig</strong></p>", contentType: "html" }
    };
    expect(createTaskMarkdown(htmlTask, "list", [], options)).toContain("<p><strong>Wichtig</strong></p>");
  });

  it("renders subtasks as checkboxes when configured", () => {
    const markdown = createTaskMarkdown(task, "list", checklistItems, { ...options, subtaskStyle: "checkbox" });
    expect(markdown).toContain("## Teilaufgaben\n\n- [ ] Entwurf erstellen\n");
  });

  it("puts title URLs without bullet above the note text", () => {
    const urlTask: TodoTask = { ...task, title: "https://example.com/a?b=1" };
    expect(createTaskMarkdown(urlTask, "list", [], options)).toContain(
      "## Notizen\n\nhttps://example.com/a?b=1\n\nZeile 1\nZeile 2\n"
    );
    const sameUrl: TodoTask = { ...urlTask, body: { content: "https://example.com/a?b=1", contentType: "text" } };
    expect(createTaskMarkdown(sameUrl, "list", [], options).match(/example\.com/g)).toHaveLength(1);
  });

  it("keeps a title in the note that is too long for the file name", () => {
    const title = `${"d".repeat(160)} https://example.com/a`;
    expect(createTaskMarkdown({ ...task, title }, "list", [], options)).toContain(
      `## Notizen\n\n${title}\n\nZeile 1\n`
    );
    const longUrl = `https://example.com/${"x".repeat(200)}`;
    expect(createTaskMarkdown({ ...task, title: longUrl }, "list", [], options).split(longUrl)).toHaveLength(2);
    expect(createTaskMarkdown({ ...task, title: "d".repeat(160) }, "list", [], options)).not.toContain("ddd");
  });

  it("lists attachments in their own section", () => {
    const markdown = createTaskMarkdown(task, "list", [], { ...options, attachmentLines: ["![[a.jpg]]"] });
    expect(markdown).toContain("Zeile 2\n\n## Anhänge\n\n![[a.jpg]]\n\n<!-- ms-todo:end -->");
  });

  it("lets list properties replace defaults and appends the others", () => {
    const markdown = createTaskMarkdown(task, "list", [], {
      ...options,
      listProperties: [
        { key: "tags", yaml: "tags:\n  - projekt" },
        { key: "areas", yaml: 'areas:\n  - "[[Haus]]"' }
      ]
    });
    expect(markdown).toContain('priority: high\nstatus: none\ntags:\n  - projekt\nareas:\n  - "[[Haus]]"\n---\n');
  });
});
