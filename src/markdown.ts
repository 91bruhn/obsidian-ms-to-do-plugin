import { formatLocalIsoDateTime } from "./date-format";
import type { ChecklistItem, TodoTask } from "./types";

const MANAGED_START = "<!-- ms-todo:start (Inhalt wird beim Import ersetzt) -->";
const MANAGED_END = "<!-- ms-todo:end -->";

export const MANAGED_START_PATTERN = /^<!-- ms-todo:start\b.*-->[ \t]*$/gm;
export const MANAGED_END_PATTERN = /^<!-- ms-todo:end\b.*-->[ \t]*$/gm;

export function yamlString(value: string): string {
  return JSON.stringify(value);
}

function formatBullet(value: string): string {
  return `- ${value.replace(/\r?\n/g, "\n  ")}`;
}

export function formatPriority(task: TodoTask): string {
  return task.importance === "high" ? "high" : "low";
}

/** Renders the Microsoft content of a note without markers; empty if there is none. */
export function renderTaskContent(task: TodoTask, checklistItems: readonly ChecklistItem[]): string {
  const sections: string[] = [];
  const openChecklistItems = checklistItems.filter((item) => !item.isChecked);
  if (openChecklistItems.length > 0) {
    sections.push(
      ["# Teilaufgaben", "", ...openChecklistItems.map((item) => formatBullet(item.displayName))].join("\n")
    );
  }

  const noteContent = task.body?.content ?? "";
  if (noteContent.trim().length > 0) {
    sections.push(["# Notizen", "", noteContent].join("\n"));
  }

  // Task text must never be able to open or close the managed block.
  return sections
    .join("\n\n")
    .replace(/\r\n/g, "\n")
    .replace(/<!-- ms-todo:/g, "<!-- ms-todo-");
}

export function createManagedBlock(content: string): string {
  return [MANAGED_START, ...(content.length > 0 ? ["", content, ""] : []), MANAGED_END].join("\n");
}

export function createTaskMarkdown(
  task: TodoTask,
  listId: string,
  checklistItems: readonly ChecklistItem[]
): string {
  const frontmatter = [
    "---",
    `ms-todo-task-id: ${yamlString(task.id)}`,
    `ms-todo-list-id: ${yamlString(listId)}`,
    `dateCreated: ${formatLocalIsoDateTime(task.createdDateTime)}`,
    `priority: ${formatPriority(task)}`,
    "status: none",
    "tags:",
    "  - ms-todo",
    "  - task",
    "---"
  ].join("\n");
  const content = renderTaskContent(task, checklistItems);
  return content.length > 0
    ? `${frontmatter}\n\n${createManagedBlock(content)}\n`
    : `${frontmatter}\n`;
}
