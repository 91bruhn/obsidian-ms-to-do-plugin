import { sanitizeFileName, stableShortHash } from "./path-utils";
import type { AttachmentNaming, TaskAttachment } from "./types";

const IMAGE_EXTENSIONS = new Set(["avif", "bmp", "gif", "jpeg", "jpg", "png", "svg", "webp"]);
const ATTACHMENT_LINE_PATTERN =
  /^!?(?:\[\[(.+?)(?:\|.*)?\]\]|\[.*?\]\((.+)\)) <!-- ms-todo-attachment: ([a-z0-9]+) -->[ \t]*\r?$/gm;

export interface FileNameParts {
  baseName: string;
  /** Includes the leading dot; empty if the file has no extension. */
  extension: string;
}

export function splitFileName(name: string): FileNameParts {
  const match = /^(.+)(\.[A-Za-z0-9]{1,10})$/.exec(name);
  return { baseName: match?.[1] ?? name, extension: match?.[2] ?? "" };
}

export function getAttachmentKey(attachment: TaskAttachment): string {
  return stableShortHash(attachment.id);
}

/**
 * Returns file names in order of preference, starting with the regular name.
 * Position is one-based and only used when attachments are named after the note.
 */
export function* attachmentFileNames(
  attachment: TaskAttachment,
  noteName: string,
  naming: AttachmentNaming,
  position: number,
  total: number
): Generator<string, never> {
  const original = splitFileName(attachment.name);
  const isNamedAfterNote = naming === "note";
  const baseName = isNamedAfterNote ? noteName : sanitizeFileName(original.baseName, "Anhang");
  if (!isNamedAfterNote || total === 1) {
    yield `${baseName}${original.extension}`;
  }
  let counter = isNamedAfterNote ? position : 1;
  while (true) {
    yield `${baseName}_${counter}${original.extension}`;
    counter += 1;
  }
}

/** The key lets a later import find the file again, even after the user renamed or moved it. */
export function formatAttachmentLine(link: string, fileName: string, key: string): string {
  const extension = splitFileName(fileName).extension.slice(1).toLowerCase();
  const plainLink = link.replace(/^!/, "");
  return `${IMAGE_EXTENSIONS.has(extension) ? "!" : ""}${plainLink} <!-- ms-todo-attachment: ${key} -->`;
}

export function getLinkAlias(attachment: TaskAttachment, fileName: string): string | undefined {
  return attachment.name === fileName ? undefined : attachment.name.replace(/[[\]|<>\r\n]/g, "-");
}

function decodeLinkPath(path: string): string {
  const unwrapped = path.replace(/^<|>$/g, "");
  try {
    return decodeURIComponent(unwrapped);
  } catch {
    return unwrapped;
  }
}

/** Reads the link path of every imported attachment of a note, by attachment key. */
export function parseAttachmentLinks(content: string): Map<string, string> {
  const links = new Map<string, string>();
  for (const [, wikiPath, markdownPath, key] of content.matchAll(ATTACHMENT_LINE_PATTERN)) {
    if (key === undefined) continue;
    if (wikiPath !== undefined) links.set(key, wikiPath);
    else if (markdownPath !== undefined) links.set(key, decodeLinkPath(markdownPath));
  }
  return links;
}
