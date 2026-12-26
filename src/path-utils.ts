import { isSingleUrl } from "./url-utils";

const WINDOWS_RESERVED_NAMES = new Set([
  "CON",
  "PRN",
  "AUX",
  "NUL",
  "COM1",
  "COM2",
  "COM3",
  "COM4",
  "COM5",
  "COM6",
  "COM7",
  "COM8",
  "COM9",
  "LPT1",
  "LPT2",
  "LPT3",
  "LPT4",
  "LPT5",
  "LPT6",
  "LPT7",
  "LPT8",
  "LPT9"
]);

const MAX_SEGMENT_LENGTH = 160;

export function sanitizePathSegment(value: string, fallback: string): string {
  const withoutControlCharacters = [...value]
    .map((character) => (character.codePointAt(0) ?? 0) < 32 ? "-" : character)
    .join("");
  let result = withoutControlCharacters
    .replace(/[\\/:*?"<>|]/g, "-")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[. ]+$/g, "");

  if (result.length === 0) {
    result = fallback;
  }
  if (WINDOWS_RESERVED_NAMES.has(result.toUpperCase())) {
    result = `_${result}`;
  }
  // The cut must not leave half an emoji behind.
  const shortened = result.slice(0, MAX_SEGMENT_LENGTH).replace(/[\uD800-\uDBFF]$/, "");
  return shortened.replace(/[. ]+$/g, "") || fallback;
}

export function stableShortHash(value: string): string {
  let hash = 0x811c9dc5;
  for (const character of value) {
    hash ^= character.codePointAt(0) ?? 0;
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36).padStart(7, "0").slice(0, 7);
}

export function withStableSuffix(name: string, id: string): string {
  return `${name} (${stableShortHash(id)})`;
}

const MAX_URL_NAME_LENGTH = 100;

/** Also avoids characters that are valid in file names but break Obsidian links or hide the file. */
export function sanitizeFileName(value: string, fallback: string): string {
  const linkSafe = value
    .replace(/\[/g, "(")
    .replace(/\]/g, ")")
    .replace(/[#^]/g, "-")
    .replace(/^[\s.]+/, "");
  return sanitizePathSegment(linkSafe, fallback);
}

/** Tells whether the note name cannot hold the whole title. */
export function isTitleTooLong(title: string): boolean {
  return title.trim().length > MAX_SEGMENT_LENGTH;
}

/** Creates the note name for a task title. URLs lose their scheme, pure URL titles get a prefix. */
export function createNoteName(title: string): string {
  const withoutScheme = title.trim().replace(/https?:\/\/(?:www\.)?/gi, "");
  if (!isSingleUrl(title)) {
    return sanitizeFileName(withoutScheme, "Unbenannter Task");
  }
  const readableUrl = withoutScheme.replace(/\/+$/, "").slice(0, MAX_URL_NAME_LENGTH);
  // A colon is not allowed in Windows file names, hence "URL - " instead of "URL: ".
  return sanitizeFileName(`URL - ${readableUrl}`, "URL");
}
