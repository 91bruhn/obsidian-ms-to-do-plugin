import { formatLocalDateTime } from "./date-format";
import { isTitleTooLong } from "./path-utils";
import type { ChecklistItem, FrontmatterProperty, NoteOptions, SubtaskStyle, TodoTask } from "./types";
import { extractUrls, isSingleUrl } from "./url-utils";

const MANAGED_START = "<!-- ms-todo:start (Inhalt wird beim Import ersetzt) -->";
const MANAGED_END = "<!-- ms-todo:end -->";

export const MANAGED_START_PATTERN = /^<!-- ms-todo:start\b.*-->[ \t]*$/gm;
export const MANAGED_END_PATTERN = /^<!-- ms-todo:end\b.*-->[ \t]*$/gm;

export function yamlString(value: string): string {
  return JSON.stringify(value);
}

function formatSubtask(value: string, style: SubtaskStyle): string {
  const marker = style === "checkbox" ? "- [ ]" : "-";
  return `${marker} ${value.replace(/\r?\n/g, "\n  ")}`;
}

function joinSections(sections: readonly string[]): string {
  // Task text must never be able to open or close the managed block.
  return sections
    .join("\n\n")
    .replace(/\r\n/g, "\n")
    .replace(/<!-- ms-todo:/g, "<!-- ms-todo-");
}

export function formatPriority(task: TodoTask): string {
  return task.importance === "high" ? "high" : "low";
}

export function formatDateCreated(task: TodoTask): string {
  return formatLocalDateTime(task.createdDateTime);
}

/** Title URLs and long titles come first because file names cannot contain them unchanged. */
function renderNotes(task: TodoTask): string {
  const noteContent = task.body?.content ?? "";
  if (isTitleTooLong(task.title) && !isSingleUrl(task.title)) {
    return [task.title.trim(), noteContent].filter((part) => part.trim().length > 0).join("\n\n");
  }
  const noteUrls = new Set(extractUrls(noteContent));
  const titleUrls = extractUrls(task.title).filter((url) => !noteUrls.has(url));
  return [titleUrls.join("\n"), noteContent].filter((part) => part.trim().length > 0).join("\n\n");
}

/** Renders the Microsoft content of a note without markers; empty if there is none. */
export function renderTaskContent(
  task: TodoTask,
  checklistItems: readonly ChecklistItem[],
  options: NoteOptions
): string {
  const sections: string[] = [];
  const subtasks = checklistItems
    .filter((item) => !item.isChecked)
    .map((item) => formatSubtask(item.displayName, options.subtaskStyle));
  if (subtasks.length > 0) {
    sections.push(["## Teilaufgaben", "", ...subtasks].join("\n"));
  }
  const notes = renderNotes(task);
  if (notes.length > 0) {
    sections.push(["## Notizen", "", notes].join("\n"));
  }
  if (options.attachmentLines.length > 0) {
    sections.push(["## Anhänge", "", ...options.attachmentLines].join("\n"));
  }
  return joinSections(sections);
}

/** Renders the content as versions without markers did, to recognize unchanged text in old notes. */
export function renderLegacyTaskContent(task: TodoTask, checklistItems: readonly ChecklistItem[]): string {
  const sections: string[] = [];
  const subtasks = checklistItems
    .filter((item) => !item.isChecked)
    .map((item) => formatSubtask(item.displayName, "bullet"));
  if (subtasks.length > 0) {
    sections.push(["# Teilaufgaben", "", ...subtasks].join("\n"));
  }
  const noteContent = task.body?.content ?? "";
  if (noteContent.trim().length > 0) {
    sections.push(["# Notizen", "", noteContent].join("\n"));
  }
  return joinSections(sections);
}

export function createManagedBlock(content: string): string {
  return [MANAGED_START, ...(content.length > 0 ? ["", content, ""] : []), MANAGED_END].join("\n");
}

/** Configured list properties replace defaults with the same key and are otherwise appended. */
export function applyListProperties(
  defaults: readonly FrontmatterProperty[],
  listProperties: readonly FrontmatterProperty[]
): string[] {
  const configured = new Map(listProperties.map((property) => [property.key, property.yaml]));
  const defaultKeys = new Set(defaults.map((property) => property.key));
  return [
    ...defaults.map((property) => configured.get(property.key) ?? property.yaml),
    ...listProperties.filter((property) => !defaultKeys.has(property.key)).map((property) => property.yaml)
  ];
}

export function createTaskMarkdown(
  task: TodoTask,
  listId: string,
  checklistItems: readonly ChecklistItem[],
  options: NoteOptions
): string {
  const frontmatter = [
    "---",
    `ms-todo-task-id: ${yamlString(task.id)}`,
    `ms-todo-list-id: ${yamlString(listId)}`,
    `date_created: ${formatDateCreated(task)}`,
    `priority: ${formatPriority(task)}`,
    ...applyListProperties(
      [
        { key: "status", yaml: "status: none" },
        { key: "tags", yaml: "tags:\n  - ms-todo\n  - task" }
      ],
      options.listProperties
    ),
    "---"
  ].join("\n");
  const content = renderTaskContent(task, checklistItems, options);
  return content.length > 0
    ? `${frontmatter}\n\n${createManagedBlock(content)}\n`
    : `${frontmatter}\n`;
}
