import { normalizePath, type App, type TFile } from "obsidian";
import {
  attachmentFileNames,
  formatAttachmentLine,
  getAttachmentKey,
  getLinkAlias,
  parseAttachmentLinks
} from "./attachment-format";
import type { AttachmentProvider } from "./graph-client";
import { sanitizePathSegment } from "./path-utils";
import type { AttachmentNaming, TaskAttachment } from "./types";
import { ensureFolder } from "./vault-utils";

export interface AttachmentRequest {
  note: TFile;
  listId: string;
  taskId: string;
  attachments: readonly TaskAttachment[];
  /** Files of earlier imports by attachment key. */
  knownFiles: ReadonlyMap<string, TFile>;
  folderName: string;
  naming: AttachmentNaming;
}

export interface AttachmentResult {
  lines: string[];
  errors: string[];
}

export class AttachmentImporter {
  public constructor(
    private readonly app: App,
    private readonly provider: AttachmentProvider
  ) {}

  /** Must run before the note is moved because its links may be relative. */
  public findKnownFiles(content: string, notePath: string): Map<string, TFile> {
    const files = new Map<string, TFile>();
    for (const [key, linkPath] of parseAttachmentLinks(content)) {
      const file = this.app.metadataCache.getFirstLinkpathDest(linkPath, notePath);
      if (file) files.set(key, file);
    }
    return files;
  }

  /** Downloads missing attachments. A single failure does not stop the others. */
  public async importAttachments(request: AttachmentRequest): Promise<AttachmentResult> {
    const result: AttachmentResult = { lines: [], errors: [] };
    for (const [index, attachment] of request.attachments.entries()) {
      try {
        const key = getAttachmentKey(attachment);
        const file = request.knownFiles.get(key) ?? (await this.download(request, attachment, index + 1));
        const alias = getLinkAlias(attachment, file.name);
        const link = this.app.fileManager.generateMarkdownLink(file, request.note.path, undefined, alias);
        result.lines.push(formatAttachmentLine(link, file.name, key));
      } catch (error: unknown) {
        const reason = error instanceof Error ? error.message : "Unbekannter Fehler";
        result.errors.push(`Anhang „${attachment.name}“ wurde nicht übernommen: ${reason}`);
      }
    }
    return result;
  }

  private async download(
    request: AttachmentRequest,
    attachment: TaskAttachment,
    position: number
  ): Promise<TFile> {
    const data = await this.provider.downloadAttachment(request.listId, request.taskId, attachment.id);
    const folder = await this.prepareFolder(request.note, request.folderName);
    const names = attachmentFileNames(
      attachment,
      request.note.basename,
      request.naming,
      position,
      request.attachments.length
    );
    for (const name of names) {
      const path = normalizePath(folder ? `${folder}/${name}` : name);
      // Asks the file system because Windows and macOS ignore the case of file names.
      if (!(await this.app.vault.adapter.exists(path))) {
        return this.app.vault.createBinary(path, data);
      }
    }
    throw new Error("Es wurde kein freier Dateiname gefunden.");
  }

  /** Uses the attachment location from the Obsidian settings plus the configured subfolder. */
  private async prepareFolder(note: TFile, folderName: string): Promise<string> {
    const examplePath = await this.app.fileManager.getAvailablePathForAttachment("ms-todo.bin", note.path);
    const baseFolder = normalizePath(examplePath).split("/").slice(0, -1).join("/");
    const subfolder = folderName.trim() ? sanitizePathSegment(folderName, "__Attachements") : "";
    const baseName = baseFolder.split("/").at(-1) ?? "";
    // Obsidian may already be configured to use a subfolder with this name.
    const isSameFolder = baseName.toLocaleLowerCase() === subfolder.toLocaleLowerCase();
    const folder =
      subfolder && !isSameFolder ? [baseFolder, subfolder].filter(Boolean).join("/") : baseFolder;
    if (folder) await ensureFolder(this.app, folder);
    return folder;
  }
}
