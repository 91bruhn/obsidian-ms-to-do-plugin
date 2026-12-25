import { parseYaml, stringifyYaml } from "obsidian";
import { isRecord } from "./type-guards";
import type { FrontmatterProperty } from "./types";

export const URL_LIST_ID_PROPERTY = "ms-todo-url-list-id";

const RESERVED_KEYS = new Set([
  "ms-todo-task-id",
  "ms-todo-list-id",
  URL_LIST_ID_PROPERTY,
  "date_created",
  "priority"
]);

/** YAML reads an unquoted [[Note]] as a nested list instead of an Obsidian link. */
function containsUnquotedLink(value: unknown): boolean {
  if (!Array.isArray(value)) return false;
  return (value.length === 1 && Array.isArray(value[0])) || value.some(containsUnquotedLink);
}

/** Parses the YAML mapping a user configured for a list. Throws a German error if it is unusable. */
export function parseListProperties(text: string): FrontmatterProperty[] {
  if (text.trim().length === 0) return [];

  let parsed: unknown;
  try {
    parsed = parseYaml(text);
  } catch (error: unknown) {
    const reason = error instanceof Error ? error.message : "Unbekannter Fehler";
    throw new Error(`Die Properties sind kein gültiges YAML: ${reason}`, { cause: error });
  }
  if (parsed === null || parsed === undefined) return [];
  if (!isRecord(parsed)) {
    throw new Error("Die Properties müssen zeilenweise als „name: wert“ angegeben werden.");
  }

  return Object.entries(parsed).map(([key, value]) => {
    if (RESERVED_KEYS.has(key)) {
      throw new Error(`Die Property „${key}“ wird vom Plugin verwaltet und kann nicht festgelegt werden.`);
    }
    if (containsUnquotedLink(value)) {
      throw new Error(`Links in „${key}“ brauchen Anführungszeichen, zum Beispiel "[[Mein Projekt]]".`);
    }
    return { key, yaml: stringifyYaml({ [key]: value }).trimEnd() };
  });
}
