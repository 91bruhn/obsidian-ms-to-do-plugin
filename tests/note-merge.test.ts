import { describe, expect, it } from "vitest";
import { createTaskMarkdown } from "../src/markdown";
import { mergeTaskMarkdown } from "../src/note-merge";
import type { ChecklistItem, TodoTask } from "../src/types";

const START = "<!-- ms-todo:start (Inhalt wird beim Import ersetzt) -->";
const END = "<!-- ms-todo:end -->";

function createTask(content = "Alter Text", importance = "normal"): TodoTask {
  return {
    id: "task",
    title: "Task",
    status: "notStarted",
    importance,
    createdDateTime: "2026-01-01T00:00:00.000Z",
    body: { content, contentType: "text" }
  };
}

const step: ChecklistItem = { id: "step", displayName: "Schritt", isChecked: false };

function note(body: string, extra = "status: done"): string {
  return `---\nms-todo-task-id: "task"\nms-todo-list-id: "list"\npriority: low\n${extra}\n---\n${body}`;
}

describe("mergeTaskMarkdown", () => {
  it("does not change a freshly imported note", () => {
    for (const task of [createTask(), createTask("")]) {
      const markdown = createTaskMarkdown(task, "list", []);
      expect(mergeTaskMarkdown(markdown, task, "list", [])).toBe(markdown);
    }
  });

  it("replaces only the managed block and keeps text around it", () => {
    const existing = note(`\nDavor\n\n${START}\n\n# Notizen\n\nAlter Text\n\n${END}\n\nDanach\n`);
    expect(mergeTaskMarkdown(existing, createTask("Neuer Text"), "list", [step])).toBe(
      note(`\nDavor\n\n${START}\n\n# Teilaufgaben\n\n- Schritt\n\n# Notizen\n\nNeuer Text\n\n${END}\n\nDanach\n`)
    );
  });

  it("updates managed properties and keeps all others as written", () => {
    const own = "status: done # erledigt\ntags:\n  - ms-todo\n  - eigenes\nprojekt: '[[Haus]]'";
    const merged = mergeTaskMarkdown(note("", own), createTask("", "high"), "neue-liste", []);
    expect(merged).toBe(
      `---\nms-todo-task-id: "task"\nms-todo-list-id: "neue-liste"\npriority: high\n${own}\n---\n`
    );
  });

  it("replaces folded values and adds a missing managed property", () => {
    const existing = '---\nms-todo-task-id: "task"\nms-todo-list-id: >-\n  alt\nstatus: done\n---\n';
    expect(mergeTaskMarkdown(existing, createTask(""), "list", [])).toBe(
      '---\nms-todo-task-id: "task"\nms-todo-list-id: "list"\nstatus: done\npriority: low\n---\n'
    );
  });

  it("empties the block when Microsoft no longer has content", () => {
    const existing = note(`\n${START}\n\n# Notizen\n\nAlt\n\n${END}\n\nEigenes\n`);
    expect(mergeTaskMarkdown(existing, createTask(""), "list", [])).toBe(
      note(`\n${START}\n${END}\n\nEigenes\n`)
    );
  });

  it("adopts unchanged text from notes without markers", () => {
    const existing = note("\n# Notizen\n\nAlter Text\n\nEigenes\n");
    expect(mergeTaskMarkdown(existing, createTask(), "list", [])).toBe(
      note(`\n${START}\n\n# Notizen\n\nAlter Text\n\n${END}\n\nEigenes\n`)
    );
  });

  it("keeps the whole old text when it cannot be recognized", () => {
    const existing = note("\n# Notizen\n\nAlter Text, ergänzt\n");
    expect(mergeTaskMarkdown(existing, createTask(), "list", [])).toBe(
      note(`\n${START}\n\n# Notizen\n\nAlter Text\n\n${END}\n\n# Notizen\n\nAlter Text, ergänzt\n`)
    );
  });

  it("preserves Windows line endings", () => {
    const existing = note(`\n${START}\n\n# Notizen\n\nAlt\n\n${END}\n\nEigenes\n`).replace(/\n/g, "\r\n");
    const merged = mergeTaskMarkdown(existing, createTask("Eins\r\nZwei"), "list", []);
    expect(merged).toBe(
      note(`\n${START}\n\n# Notizen\n\nEins\nZwei\n\n${END}\n\nEigenes\n`).replace(/\n/g, "\r\n")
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
});
