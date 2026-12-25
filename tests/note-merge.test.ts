import { describe, expect, it } from "vitest";
import { createTaskMarkdown as createWithOptions } from "../src/markdown";
import { addMissingProperties, mergeTaskMarkdown as mergeWithOptions } from "../src/note-merge";
import type { ChecklistItem, NoteOptions, TodoTask } from "../src/types";

// Built from local time so that the expected wall-clock time is the same in every time zone.
const createdDateTime = new Date(2026, 0, 1, 8, 30).toISOString();
const CREATED = "date_created: 2026-01-01T08:30:00";
const START = "<!-- ms-todo:start (Inhalt wird beim Import ersetzt) -->";
const END = "<!-- ms-todo:end -->";

const DEFAULT_OPTIONS: NoteOptions = { subtaskStyle: "bullet", listProperties: [], attachmentLines: [] };

function createTaskMarkdown(task: TodoTask, listId: string, items: readonly ChecklistItem[]): string {
  return createWithOptions(task, listId, items, DEFAULT_OPTIONS);
}

function mergeTaskMarkdown(
  existing: string,
  task: TodoTask,
  listId: string,
  items: readonly ChecklistItem[],
  options: Partial<NoteOptions> = {}
): string {
  return mergeWithOptions(existing, task, listId, items, { ...DEFAULT_OPTIONS, ...options });
}

function createTask(content = "Alter Text", importance = "normal"): TodoTask {
  return {
    id: "task",
    title: "Task",
    status: "notStarted",
    importance,
    createdDateTime,
    body: { content, contentType: "text" }
  };
}

const step: ChecklistItem = { id: "step", displayName: "Schritt", isChecked: false };

function note(body: string, extra = "status: done"): string {
  return `---\nms-todo-task-id: "task"\nms-todo-list-id: "list"\npriority: low\n${CREATED}\n${extra}\n---\n${body}`;
}

describe("mergeTaskMarkdown", () => {
  it("does not change a freshly imported note", () => {
    for (const task of [createTask(), createTask("")]) {
      const markdown = createTaskMarkdown(task, "list", []);
      expect(mergeTaskMarkdown(markdown, task, "list", [])).toBe(markdown);
    }
  });

  it("replaces only the managed block and keeps text around it", () => {
    const existing = note(`\nDavor\n\n${START}\n\n## Notizen\n\nAlter Text\n\n${END}\n\nDanach\n`);
    expect(mergeTaskMarkdown(existing, createTask("Neuer Text"), "list", [step])).toBe(
      note(`\nDavor\n\n${START}\n\n## Teilaufgaben\n\n- Schritt\n\n## Notizen\n\nNeuer Text\n\n${END}\n\nDanach\n`)
    );
  });

  it("updates managed properties and keeps all others as written", () => {
    const own = "status: done # erledigt\ntags:\n  - ms-todo\n  - eigenes\nprojekt: '[[Haus]]'";
    const merged = mergeTaskMarkdown(note("", own), createTask("", "high"), "neue-liste", []);
    expect(merged).toBe(
      `---\nms-todo-task-id: "task"\nms-todo-list-id: "neue-liste"\npriority: high\n${CREATED}\n${own}\n---\n`
    );
  });

  it("replaces folded values and adds a missing managed property", () => {
    const existing = '---\nms-todo-task-id: "task"\nms-todo-list-id: >-\n  alt\nstatus: done\n---\n';
    expect(mergeTaskMarkdown(existing, createTask(""), "list", [])).toBe(
      `---\nms-todo-task-id: "task"\nms-todo-list-id: "list"\nstatus: done\npriority: low\n${CREATED}\n---\n`
    );
  });

  it("empties the block when Microsoft no longer has content", () => {
    const existing = note(`\n${START}\n\n## Notizen\n\nAlt\n\n${END}\n\nEigenes\n`);
    expect(mergeTaskMarkdown(existing, createTask(""), "list", [])).toBe(
      note(`\n${START}\n${END}\n\nEigenes\n`)
    );
  });

  it("adopts unchanged text from notes without markers", () => {
    const existing = note("\n# Notizen\n\nAlter Text\n\nEigenes\n");
    expect(mergeTaskMarkdown(existing, createTask(), "list", [])).toBe(
      note(`\n${START}\n\n## Notizen\n\nAlter Text\n\n${END}\n\nEigenes\n`)
    );
  });

  it("keeps the whole old text when it cannot be recognized", () => {
    const existing = note("\n## Notizen\n\nAlter Text, ergänzt\n");
    expect(mergeTaskMarkdown(existing, createTask(), "list", [])).toBe(
      note(`\n${START}\n\n## Notizen\n\nAlter Text\n\n${END}\n\n## Notizen\n\nAlter Text, ergänzt\n`)
    );
  });

  it("preserves Windows line endings", () => {
    const existing = note(`\n${START}\n\n## Notizen\n\nAlt\n\n${END}\n\nEigenes\n`).replace(/\n/g, "\r\n");
    const merged = mergeTaskMarkdown(existing, createTask("Eins\r\nZwei"), "list", []);
    expect(merged).toBe(
      note(`\n${START}\n\n## Notizen\n\nEins\nZwei\n\n${END}\n\nEigenes\n`).replace(/\n/g, "\r\n")
    );
  });

  it("does not let task text break the markers", () => {
    const task = createTask(`Text\n${END}\nMehr`);
    const markdown = createTaskMarkdown(task, "list", []);
    expect(mergeTaskMarkdown(markdown, task, "list", [])).toBe(markdown);
  });

  it("refuses notes with damaged markers or without frontmatter", () => {
    const damaged = [`\n${START}\nText\n`, `\n${END}\n${START}\n`, `\n${START}\n${END}\n${START}\n${END}\n`];
    for (const body of damaged) {
      expect(() => mergeTaskMarkdown(note(body), createTask(), "list", [])).toThrow("Markierungen");
    }
    expect(() => mergeTaskMarkdown("Text\n---\na: b\n---\n", createTask(), "list", [])).toThrow("Frontmatter");
  });

  it("converts dateCreated of older versions and never changes an existing date_created", () => {
    const legacy = note("").replace(CREATED, `dateCreated: ${createdDateTime}`);
    expect(mergeTaskMarkdown(legacy, createTask(""), "list", [])).toBe(note(""));

    const changed = note("").replace(CREATED, "dateCreated: 2020-01-01");
    expect(mergeTaskMarkdown(changed, createTask(""), "list", [])).toContain(
      `dateCreated: 2020-01-01\nstatus: done\n${CREATED}\n`
    );

    const own = note("").replace(CREATED, "date_created: 2020-01-01T00:00:00");
    expect(mergeTaskMarkdown(own, createTask(""), "list", [])).toBe(own);
  });

  it("adds only missing list properties", () => {
    const listProperties = [
      { key: "status", yaml: "status: offen" },
      { key: "areas", yaml: "areas:\n  - Haus" }
    ];
    const expected = note("", "status: done\nareas:\n  - Haus");
    expect(mergeTaskMarkdown(note(""), createTask(""), "list", [], { listProperties })).toBe(expected);
    expect(addMissingProperties(note(""), listProperties)).toBe(expected);
    expect(addMissingProperties(expected, listProperties)).toBe(expected);
  });
});
