import { normalizePath, type App, type TFile } from "obsidian";
import { AttachmentImporter } from "./attachments";
import { GraphApiError, type TaskDetailsProvider } from "./graph-client";
import { parseListProperties, URL_LIST_ID_PROPERTY } from "./list-properties";
import { createTaskMarkdown } from "./markdown";
import { addMissingProperties, mergeTaskMarkdown } from "./note-merge";
import { createNoteName, sanitizePathSegment, withStableSuffix } from "./path-utils";
import { isRecord } from "./type-guards";
import type {
  FrontmatterProperty,
  ImportOptions,
  ImportResultItem,
  ImportSelection,
  ImportSummary,
  NoteOptions,
  TaskAttachment,
  TodoTask,
  TodoTaskList
} from "./types";
import { appendUrls, createUrlListMarkdown, planUrlImport, type UrlImportPlan } from "./url-list";
import { ensureFolder } from "./vault-utils";

const TASK_ID_PROPERTY = "ms-todo-task-id";

type ImportedNoteIndex = Map<string, TFile[]>;

interface TaskTarget {
  listFolderPath: string;
  list: TodoTaskList;
  listProperties: readonly FrontmatterProperty[];
  options: ImportOptions;
}

export type ImportProgressCallback = (completed: number, total: number, taskTitle: string) => void;

function messageFromError(error: unknown): string {
  return error instanceof Error ? error.message : "Unbekannter Fehler";
}

function createEmptySummary(): ImportSummary {
  return { created: 0, updated: 0, skipped: 0, conflicts: 0, errors: 0, items: [] };
}

function incrementSummary(summary: ImportSummary, item: ImportResultItem): void {
  summary.items.push(item);
  switch (item.status) {
    case "created":
      summary.created += 1;
      break;
    case "updated":
      summary.updated += 1;
      break;
    case "skipped":
      summary.skipped += 1;
      break;
    case "conflict":
      summary.conflicts += 1;
      break;
    case "error":
      summary.errors += 1;
      break;
  }
}

function toErrorItem(task: TodoTask, error: unknown): ImportResultItem {
  return { taskId: task.id, taskTitle: task.title, status: "error", message: messageFromError(error) };
}

export class TaskImporter {
  private readonly attachments: AttachmentImporter;

  public constructor(
    private readonly app: App,
    private readonly provider: TaskDetailsProvider,
    private readonly getOptions: () => ImportOptions
  ) {
    this.attachments = new AttachmentImporter(app, provider);
  }

  public getImportedTaskIdCounts(): Map<string, number> {
    const index = this.buildNoteIndex(TASK_ID_PROPERTY);
    return new Map([...index.entries()].map(([id, files]) => [id, files.length]));
  }

  public async importTasks(
    selections: readonly ImportSelection[],
    allLists: readonly TodoTaskList[],
    onProgress?: ImportProgressCallback
  ): Promise<ImportSummary> {
    const options = this.getOptions();
    const root = this.validateImportRoot(options.importRoot);
    await ensureFolder(this.app, root);
    const index = this.buildNoteIndex(TASK_ID_PROPERTY);
    const listFolderNames = this.createListFolderNames(allLists);
    const summary = createEmptySummary();
    const total = selections.reduce((count, selection) => count + selection.tasks.length, 0);
    const addItem = (item: ImportResultItem): void => {
      incrementSummary(summary, item);
      onProgress?.(summary.items.length, total, item.taskTitle);
    };

    for (const { list, tasks } of selections) {
      const listFolderName = listFolderNames.get(list.id) ?? this.getBaseListFolderName(list);
      const config = options.listConfigs.find((candidate) => candidate.listId === list.id);
      try {
        const listProperties = parseListProperties(config?.properties ?? "");
        if (config?.mode === "urls") {
          const items = await this.importUrlList(root, listFolderName, list, tasks, listProperties);
          items.forEach(addItem);
          continue;
        }
        const listFolderPath = normalizePath(`${root}/${listFolderName}`);
        await ensureFolder(this.app, listFolderPath);
        const target: TaskTarget = { listFolderPath, list, listProperties, options };
        for (const task of tasks) {
          addItem(await this.importOneTask(index, target, task).catch((error: unknown) => toErrorItem(task, error)));
        }
      } catch (error: unknown) {
        // Nothing of this list was imported, for example because its properties are invalid.
        tasks.forEach((task) => addItem(toErrorItem(task, error)));
      }
    }
    return summary;
  }

  private async importOneTask(
    index: ImportedNoteIndex,
    target: TaskTarget,
    task: TodoTask
  ): Promise<ImportResultItem> {
    const matches = index.get(task.id) ?? [];
    if (matches.length > 1) {
      return {
        taskId: task.id,
        taskTitle: task.title,
        status: "conflict",
        message: `Die Task-ID ist in ${matches.length} Notes vorhanden.`
      };
    }

    const { list, listProperties, options } = target;
    const existingFile = matches[0];
    const messages: string[] = [];
    const checklistItems = await this.loadDetails("Teilaufgaben", existingFile, messages, () =>
      this.provider.listOpenChecklistItems(list.id, task.id)
    );
    const attachments =
      task.hasAttachments === true
        ? await this.loadDetails("Anhänge", existingFile, messages, () =>
            this.provider.listAttachments(list.id, task.id)
          )
        : [];
    const noteOptions: NoteOptions = {
      subtaskStyle: options.subtaskStyle,
      listProperties,
      attachmentLines: []
    };
    const targetPath = this.findAvailableNotePath(
      target.listFolderPath,
      createNoteName(task.title),
      task.id,
      existingFile
    );

    let note: TFile;
    let knownFiles = new Map<string, TFile>();
    if (existingFile) {
      note = existingFile;
      const content = await this.app.vault.read(note);
      // Merge once without saving: if the note cannot be merged safely, it is not moved either.
      mergeTaskMarkdown(content, task, list.id, checklistItems, noteOptions);
      knownFiles = this.attachments.findKnownFiles(content, note.path);
      if (note.path !== targetPath) {
        await this.app.fileManager.renameFile(note, targetPath);
      }
    } else {
      note = await this.app.vault.create(
        targetPath,
        createTaskMarkdown(task, list.id, checklistItems, noteOptions)
      );
    }
    index.set(task.id, [note]);

    const { lines, errors } = await this.importAttachments(note, target, task, attachments, knownFiles);
    if (existingFile || lines.length > 0) {
      await this.app.vault.process(note, (content) =>
        mergeTaskMarkdown(content, task, list.id, checklistItems, { ...noteOptions, attachmentLines: lines })
      );
    }
    const item: ImportResultItem = {
      taskId: task.id,
      taskTitle: task.title,
      status: existingFile ? "updated" : "created",
      path: note.path
    };
    messages.push(...errors);
    if (messages.length > 0) item.message = messages.join(" ");
    return item;
  }

  /**
   * A new note is created without details that Graph refuses permanently. An existing note is
   * not updated in that case because its subtasks and attachment links would get lost.
   */
  private async loadDetails<T>(
    label: string,
    existingFile: TFile | undefined,
    messages: string[],
    load: () => Promise<T[]>
  ): Promise<T[]> {
    try {
      return await load();
    } catch (error: unknown) {
      const message = `${label} konnten nicht geladen werden (${messageFromError(error)}).`;
      if (existingFile) {
        throw new Error(`${message} Die Note wurde nicht geändert.`, { cause: error });
      }
      if (!(error instanceof GraphApiError) || !error.isAccessDenied) {
        throw new Error(message, { cause: error });
      }
      messages.push(message);
      return [];
    }
  }

  private importAttachments(
    note: TFile,
    target: TaskTarget,
    task: TodoTask,
    attachments: readonly TaskAttachment[],
    knownFiles: ReadonlyMap<string, TFile>
  ): ReturnType<AttachmentImporter["importAttachments"]> {
    return this.attachments.importAttachments({
      note,
      listId: target.list.id,
      taskId: task.id,
      attachments,
      knownFiles,
      folderName: target.options.attachmentFolder,
      naming: target.options.attachmentNaming
    });
  }

  /** Collects the title URLs of a list in one note. An existing note stays where the user put it. */
  private async importUrlList(
    root: string,
    noteName: string,
    list: TodoTaskList,
    tasks: readonly TodoTask[],
    listProperties: readonly FrontmatterProperty[]
  ): Promise<ImportResultItem[]> {
    const matches = this.buildNoteIndex(URL_LIST_ID_PROPERTY).get(list.id) ?? [];
    if (matches.length > 1) {
      return tasks.map((task) => ({
        taskId: task.id,
        taskTitle: task.title,
        status: "conflict",
        message: `Für die URL-Liste „${list.displayName}“ gibt es ${matches.length} Notes.`
      }));
    }

    const existingFile = matches[0];
    if (existingFile) {
      let plan: UrlImportPlan = { urls: [], items: [] };
      await this.app.vault.process(existingFile, (content) => {
        plan = planUrlImport(content, tasks, existingFile.path);
        return appendUrls(addMissingProperties(content, listProperties), plan.urls);
      });
      return plan.items;
    }

    const path = this.findAvailableNotePath(root, noteName, list.id);
    const plan = planUrlImport("", tasks, path);
    if (plan.urls.length > 0) {
      await this.app.vault.create(path, createUrlListMarkdown(list.id, plan.urls, listProperties));
    }
    return plan.items;
  }

  private buildNoteIndex(property: string): ImportedNoteIndex {
    const index: ImportedNoteIndex = new Map();
    for (const file of this.app.vault.getMarkdownFiles()) {
      const frontmatter: unknown = this.app.metadataCache.getFileCache(file)?.frontmatter;
      if (!isRecord(frontmatter)) {
        continue;
      }
      const id = frontmatter[property];
      if (typeof id !== "string" || id.length === 0) {
        continue;
      }
      const entries = index.get(id) ?? [];
      entries.push(file);
      index.set(id, entries);
    }
    return index;
  }

  private createListFolderNames(lists: readonly TodoTaskList[]): Map<string, string> {
    const baseNames = new Map<string, string>();
    const counts = new Map<string, number>();
    for (const list of lists) {
      const baseName = this.getBaseListFolderName(list);
      baseNames.set(list.id, baseName);
      counts.set(baseName.toLocaleLowerCase(), (counts.get(baseName.toLocaleLowerCase()) ?? 0) + 1);
    }

    return new Map(
      lists.map((list) => {
        const baseName = baseNames.get(list.id) ?? this.getBaseListFolderName(list);
        const duplicate = (counts.get(baseName.toLocaleLowerCase()) ?? 0) > 1;
        return [list.id, duplicate ? withStableSuffix(baseName, list.id) : baseName];
      })
    );
  }

  private getBaseListFolderName(list: TodoTaskList): string {
    return sanitizePathSegment(list.displayName, "Unbenannte Liste");
  }

  private findAvailableNotePath(
    folderPath: string,
    baseName: string,
    id: string,
    currentFile?: TFile
  ): string {
    const preferredPath = normalizePath(`${folderPath}/${baseName}.md`);
    const preferredEntry = this.app.vault.getAbstractFileByPath(preferredPath);
    if (!preferredEntry || preferredEntry === currentFile) {
      return preferredPath;
    }

    const suffixedName = withStableSuffix(baseName, id);
    const suffixedPath = normalizePath(`${folderPath}/${suffixedName}.md`);
    const suffixedEntry = this.app.vault.getAbstractFileByPath(suffixedPath);
    if (!suffixedEntry || suffixedEntry === currentFile) {
      return suffixedPath;
    }

    let counter = 2;
    while (true) {
      const candidate = normalizePath(`${folderPath}/${suffixedName} ${counter}.md`);
      const entry = this.app.vault.getAbstractFileByPath(candidate);
      if (!entry || entry === currentFile) {
        return candidate;
      }
      counter += 1;
    }
  }

  private validateImportRoot(importRoot: string): string {
    const configuredRoot = importRoot.trim();
    if (!configuredRoot) {
      throw new Error("Das Ablageverzeichnis darf nicht leer sein.");
    }
    const root = normalizePath(configuredRoot);
    if (!root || root === "/" || root.split("/").includes("..")) {
      throw new Error("Das Ablageverzeichnis ist ungültig.");
    }
    return root.replace(/^\/+|\/+$/g, "");
  }
}
