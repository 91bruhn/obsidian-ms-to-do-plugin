import {
  createManagedBlock,
  formatPriority,
  MANAGED_END_PATTERN,
  MANAGED_START_PATTERN,
  renderTaskContent,
  yamlString
} from "./markdown";
import type { ChecklistItem, TodoTask } from "./types";

const FRONTMATTER_PATTERN = /^(---[ \t]*\r?\n)([\s\S]*?)(^---[ \t]*(?:\r?\n|$))/m;

function toLf(value: string): string {
  return value.replace(/\r\n/g, "\n");
}

function withEol(value: string, eol: string): string {
  return toLf(value).replace(/\n/g, eol);
}

/** Replaces one top-level property and leaves every other line untouched. */
function setProperty(lines: readonly string[], key: string, value: string): string[] {
  const line = `${key}: ${value}`;
  const start = lines.findIndex((candidate) => candidate.startsWith(`${key}:`));
  if (start === -1) {
    return [...lines, line];
  }
  let end = start + 1;
  // Indented lines and list items belong to the value that is being replaced.
  while (end < lines.length && /^(?:[ \t]+\S|- )/.test(lines[end] ?? "")) {
    end += 1;
  }
  return [...lines.slice(0, start), line, ...lines.slice(end)];
}

function mergeFrontmatter(frontmatter: string, task: TodoTask, listId: string, eol: string): string {
  const lines = toLf(frontmatter).replace(/\n$/, "").split("\n");
  const withList = setProperty(lines, "ms-todo-list-id", yamlString(listId));
  return `${setProperty(withList, "priority", formatPriority(task)).join(eol)}${eol}`;
}

function mergeBody(body: string, content: string, eol: string): string {
  const starts = [...body.matchAll(MANAGED_START_PATTERN)];
  const ends = [...body.matchAll(MANAGED_END_PATTERN)];
  const start = starts[0];
  const end = ends[0];

  if (start && end && starts.length === 1 && ends.length === 1 && start.index < end.index) {
    const block = withEol(createManagedBlock(content), eol);
    return `${body.slice(0, start.index)}${block}${body.slice(end.index + end[0].length)}`;
  }
  if (start || end) {
    throw new Error(
      "Die ms-todo-Markierungen in der Note sind unvollständig oder doppelt. Die Note wurde nicht geändert."
    );
  }
  if (content.length === 0) {
    return body;
  }

  const block = createManagedBlock(content);
  const previousBody = toLf(body).replace(/^\n+/, "");
  // Notes from before the markers existed: adopt the generated text if it is still unchanged.
  const ownContent =
    previousBody === content || previousBody.startsWith(`${content}\n`)
      ? previousBody.slice(content.length).replace(/^\n+/, "")
      : previousBody;
  return withEol(`\n${block}\n${ownContent.length > 0 ? `\n${ownContent}` : ""}`, eol);
}

/**
 * Updates the Microsoft-managed parts of a note and keeps everything else.
 * Throws instead of guessing when the managed parts cannot be identified.
 */
export function mergeTaskMarkdown(
  existing: string,
  task: TodoTask,
  listId: string,
  checklistItems: readonly ChecklistItem[]
): string {
  const match = FRONTMATTER_PATTERN.exec(existing);
  if (!match || match.index !== 0) {
    throw new Error("Die Note enthält kein gültiges Frontmatter. Die Note wurde nicht geändert.");
  }
  const [header, opening = "", frontmatter = "", closing = ""] = match;
  const eol = opening.endsWith("\r\n") ? "\r\n" : "\n";
  const body = existing.slice(header.length);
  const mergedBody = mergeBody(body, renderTaskContent(task, checklistItems), eol);
  const closingLine = mergedBody.length > 0 && !closing.endsWith("\n") ? `${closing}${eol}` : closing;
  return `${opening}${mergeFrontmatter(frontmatter, task, listId, eol)}${closingLine}${mergedBody}`;
}
