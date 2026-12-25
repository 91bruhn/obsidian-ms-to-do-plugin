import { URL_LIST_ID_PROPERTY } from "./list-properties";
import { applyListProperties, yamlString } from "./markdown";
import type { FrontmatterProperty, ImportResultItem, TodoTask } from "./types";
import { extractUrls, getUrlKey } from "./url-utils";

export interface UrlImportPlan {
  urls: string[];
  items: ImportResultItem[];
}

/** Decides which title URLs are new compared to the note and to earlier tasks of the same import. */
export function planUrlImport(existing: string, tasks: readonly TodoTask[], path: string): UrlImportPlan {
  const knownKeys = new Set(extractUrls(existing).map(getUrlKey));
  const urls: string[] = [];
  const items = tasks.map((task): ImportResultItem => {
    const base = { taskId: task.id, taskTitle: task.title };
    const taskUrls = extractUrls(task.title);
    if (taskUrls.length === 0) {
      return { ...base, status: "skipped", message: "Der Titel enthält keine URL." };
    }
    const newUrls = taskUrls.filter((url) => !knownKeys.has(getUrlKey(url)));
    for (const url of newUrls) {
      knownKeys.add(getUrlKey(url));
      urls.push(url);
    }
    return { ...base, status: newUrls.length > 0 ? "created" : "skipped", path };
  });
  return { urls, items };
}

export function createUrlListMarkdown(
  listId: string,
  urls: readonly string[],
  listProperties: readonly FrontmatterProperty[]
): string {
  return [
    "---",
    `${URL_LIST_ID_PROPERTY}: ${yamlString(listId)}`,
    ...applyListProperties([{ key: "tags", yaml: "tags:\n  - ms-todo" }], listProperties),
    "---",
    "",
    ...urls.map((url) => `- ${url}`),
    ""
  ].join("\n");
}

/** Appends URLs at the end of the note and leaves the existing text untouched. */
export function appendUrls(existing: string, urls: readonly string[]): string {
  if (urls.length === 0) return existing;
  const eol = existing.includes("\r\n") ? "\r\n" : "\n";
  const lastLine = existing.trimEnd().split(/\r?\n/).at(-1) ?? "";
  const endsWithNewline = existing.length === 0 || existing.endsWith("\n");
  // Continue an existing list directly, but keep a distance to any other text.
  const needsBlankLine = !/^\s*[-*+] /.test(lastLine) && !/\n\r?\n$/.test(existing);
  const separator = `${endsWithNewline ? "" : eol}${needsBlankLine ? eol : ""}`;
  return `${existing}${separator}${urls.map((url) => `- ${url}`).join(eol)}${eol}`;
}
