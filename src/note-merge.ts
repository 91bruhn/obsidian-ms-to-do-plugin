import {
  createManagedBlock,
  formatDateCreated,
  formatPriority,
  MANAGED_END_PATTERN,
  MANAGED_START_PATTERN,
  renderLegacyTaskContent,
  renderTaskContent,
  yamlString
} from "./markdown";
import type { ChecklistItem, FrontmatterProperty, NoteOptions, TodoTask } from "./types";

const FRONTMATTER_PATTERN = /^(---[ \t]*\r?\n)([\s\S]*?)(^---[ \t]*(?:\r?\n|$))/m;

function toLf(value: string): string {
  return value.replace(/\r\n/g, "\n");
}

function withEol(value: string, eol: string): string {
  return toLf(value).replace(/\n/g, eol);
}

function findProperty(lines: readonly string[], key: string): number {
  const prefixes = [`${key}:`, `"${key}":`, `'${key}':`];
  return lines.findIndex((line) => prefixes.some((prefix) => line.startsWith(prefix)));
}

/** Replaces one top-level property and leaves every other line untouched. */
function setProperty(lines: readonly string[], key: string, value: string): string[] {
  const line = `${key}: ${value}`;
  const start = findProperty(lines, key);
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

function addMissing(lines: readonly string[], properties: readonly FrontmatterProperty[]): string[] {
  const missing = properties.filter((property) => findProperty(lines, property.key) === -1);
  return [...lines, ...missing.flatMap((property) => property.yaml.split("\n"))];
}

/** Adds the creation date once; the property "dateCreated" of older versions is converted. */
function addDateCreated(lines: readonly string[], task: TodoTask): string[] {
  const line = `date_created: ${formatDateCreated(task)}`;
  const legacyIndex = findProperty(lines, "dateCreated");
  if (findProperty(lines, "date_created") === -1 && legacyIndex !== -1) {
    const legacyValue = (lines[legacyIndex] ?? "").replace(/^[^:]*:/, "").trim().replace(/^["']|["']$/g, "");
    // Any other value was changed by the user and stays as it is.
    if (Math.abs(Date.parse(legacyValue) - Date.parse(task.createdDateTime)) < 60_000) {
      return lines.map((existing, index) => (index === legacyIndex ? line : existing));
    }
  }
  return addMissing(lines, [{ key: "date_created", yaml: line }]);
}

function mergeFrontmatter(
  frontmatter: string,
  task: TodoTask,
  listId: string,
  options: NoteOptions
): string[] {
  let lines = splitFrontmatter(frontmatter);
  lines = setProperty(lines, "ms-todo-list-id", yamlString(listId));
  lines = setProperty(lines, "priority", formatPriority(task));
  lines = addDateCreated(lines, task);
  return addMissing(lines, options.listProperties);
}

function splitFrontmatter(frontmatter: string): string[] {
  return toLf(frontmatter).replace(/\n$/, "").split("\n");
}

function mergeBody(body: string, content: string, legacyContent: string, eol: string): string {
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
  const adopted = [content, legacyContent].find(
    (candidate) =>
      candidate.length > 0 && (previousBody === candidate || previousBody.startsWith(`${candidate}\n`))
  );
  const ownContent = previousBody.slice(adopted?.length ?? 0).replace(/^\n+/, "");
  return withEol(`\n${block}\n${ownContent.length > 0 ? `\n${ownContent}` : ""}`, eol);
}

interface NoteParts {
  opening: string;
  frontmatter: string;
  closing: string;
  body: string;
  eol: string;
}

function splitNote(content: string): NoteParts {
  const match = FRONTMATTER_PATTERN.exec(content);
  if (!match || match.index !== 0) {
    throw new Error("Die Note enthält kein gültiges Frontmatter. Die Note wurde nicht geändert.");
  }
  const [header, opening = "", frontmatter = "", closing = ""] = match;
  const eol = opening.endsWith("\r\n") ? "\r\n" : "\n";
  return { opening, frontmatter, closing, body: content.slice(header.length), eol };
}

function joinNote(parts: NoteParts, lines: readonly string[], body: string): string {
  const { opening, closing, eol } = parts;
  const closingLine = body.length > 0 && !closing.endsWith("\n") ? `${closing}${eol}` : closing;
  return `${opening}${lines.join(eol)}${eol}${closingLine}${body}`;
}

/** Adds properties that the note does not have yet and leaves everything else untouched. */
export function addMissingProperties(
  existing: string,
  properties: readonly FrontmatterProperty[]
): string {
  const parts = splitNote(existing);
  return joinNote(parts, addMissing(splitFrontmatter(parts.frontmatter), properties), parts.body);
}

/**
 * Updates the Microsoft-managed parts of a note and keeps everything else.
 * Throws instead of guessing when the managed parts cannot be identified.
 */
export function mergeTaskMarkdown(
  existing: string,
  task: TodoTask,
  listId: string,
  checklistItems: readonly ChecklistItem[],
  options: NoteOptions
): string {
  const parts = splitNote(existing);
  const body = mergeBody(
    parts.body,
    renderTaskContent(task, checklistItems, options),
    renderLegacyTaskContent(task, checklistItems),
    parts.eol
  );
  return joinNote(parts, mergeFrontmatter(parts.frontmatter, task, listId, options), body);
}
