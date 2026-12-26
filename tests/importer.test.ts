import { vi, describe, expect, it } from "vitest";

vi.mock("obsidian", () => {
  class MockFile {
    public constructor(public path: string) {}
    public get name(): string {
      return this.path.split("/").at(-1) ?? "";
    }
    public get basename(): string {
      return this.name.replace(/\.[^.]+$/, "");
    }
  }
  class MockFolder {
    public constructor(public path: string) {}
  }
  return {
    normalizePath: (value: string) => value.replace(/\\/g, "/").replace(/\/{2,}/g, "/"),
    TFile: MockFile,
    TFolder: MockFolder,
    parseYaml: (text: string): unknown => JSON.parse(text),
    stringifyYaml: (value: Record<string, unknown>) =>
      Object.entries(value)
        .map(([key, entry]) => `${key}: ${JSON.stringify(entry)}\n`)
        .join("")
  };
});

import { TFile, TFolder, type App, type CachedMetadata } from "obsidian";
import { GraphApiError, type TaskDetailsProvider } from "../src/graph-client";
import { TaskImporter } from "../src/importer";
import { parseSettings } from "../src/settings-data";
import type { ImportOptions, ImportSelection, TaskAttachment, TodoTask, TodoTaskList } from "../src/types";

interface FakeVaultState {
  entries: Map<string, TFile | TFolder>;
  markdownFiles: TFile[];
  contents: Map<string, string>;
  frontmatter: Map<string, CachedMetadata>;
}

function createTask(id: string, title = "Task"): TodoTask {
  return {
    id,
    title,
    status: "notStarted",
    importance: "normal",
    // Built from local time so that the expected wall-clock time is the same in every time zone.
    createdDateTime: new Date(2026, 0, 1, 8, 30).toISOString()
  };
}

const list: TodoTaskList = { id: "list-1", displayName: "Arbeit" };

function createTestFile(path: string): TFile {
  const file = new TFile();
  file.path = path;
  return file;
}

function createTestFolder(path: string): TFolder {
  const folder = new TFolder();
  folder.path = path;
  return folder;
}

function createFakeApp(existing: Array<{ path: string; taskId?: string; urlListId?: string; content?: string }> = []): {
  app: App;
  state: FakeVaultState;
} {
  const entries = new Map<string, TFile | TFolder>();
  const markdownFiles: TFile[] = [];
  const contents = new Map<string, string>();
  const frontmatter = new Map<string, CachedMetadata>();
  for (const item of existing) {
    const file = createTestFile(item.path);
    entries.set(item.path, file);
    markdownFiles.push(file);
    contents.set(item.path, item.content ?? "old content");
    if (item.taskId) {
      frontmatter.set(item.path, { frontmatter: { "ms-todo-task-id": item.taskId } });
    }
    if (item.urlListId) {
      frontmatter.set(item.path, { frontmatter: { "ms-todo-url-list-id": item.urlListId } });
    }
  }

  const vault = {
    getMarkdownFiles: () => markdownFiles,
    getAbstractFileByPath: (path: string) => entries.get(path) ?? null,
    createFolder: (path: string) => {
      const folder = createTestFolder(path);
      entries.set(path, folder);
      return Promise.resolve(folder);
    },
    create: (path: string, content: string) => {
      const file = createTestFile(path);
      entries.set(path, file);
      markdownFiles.push(file);
      contents.set(path, content);
      return Promise.resolve(file);
    },
    createBinary: (path: string) => {
      const file = createTestFile(path);
      entries.set(path, file);
      return Promise.resolve(file);
    },
    adapter: { exists: (path: string) => Promise.resolve(entries.has(path)) },
    read: (file: TFile) => Promise.resolve(contents.get(file.path) ?? ""),
    process: (file: TFile, callback: (content: string) => string) => {
      contents.set(file.path, callback(contents.get(file.path) ?? ""));
      return Promise.resolve(contents.get(file.path) ?? "");
    }
  };
  const metadataCache = {
    getFileCache: (file: TFile) => frontmatter.get(file.path) ?? null,
    getFirstLinkpathDest: (linkPath: string) =>
      [...entries.values()].find((entry) => entry instanceof TFile && entry.path.endsWith(`/${linkPath}`)) ?? null
  };
  const fileManager = {
    getAvailablePathForAttachment: (name: string, notePath: string) =>
      Promise.resolve([...notePath.split("/").slice(0, -1), name].join("/")),
    generateMarkdownLink: (file: TFile, _sourcePath: string, _subpath?: string, alias?: string) =>
      `![[${file.name}${alias ? `|${alias}` : ""}]]`,
    renameFile: (file: TFile, path: string) => {
      const content = contents.get(file.path);
      const metadata = frontmatter.get(file.path);
      entries.delete(file.path);
      contents.delete(file.path);
      frontmatter.delete(file.path);
      file.path = path;
      entries.set(path, file);
      if (content !== undefined) contents.set(path, content);
      if (metadata !== undefined) frontmatter.set(path, metadata);
      return Promise.resolve();
    }
  };
  const state: FakeVaultState = { entries, markdownFiles, contents, frontmatter };
  return { app: { vault, metadataCache, fileManager } as unknown as App, state };
}

function createProvider(attachments: TaskAttachment[] = []): TaskDetailsProvider {
  return {
    listOpenChecklistItems: vi.fn(() => Promise.resolve([])),
    listAttachments: vi.fn(() => Promise.resolve(attachments)),
    downloadAttachment: vi.fn((_listId: string, _taskId: string, id: string) =>
      id === "broken" ? Promise.reject(new Error("HTTP 500")) : Promise.resolve(new ArrayBuffer(1))
    )
  };
}

const provider = createProvider();

function getOptions(changes: Partial<ImportOptions> = {}): () => ImportOptions {
  return () => ({ ...parseSettings(null), ...changes });
}

function selection(task: TodoTask): ImportSelection[] {
  return [{ list, tasks: [task] }];
}

describe("TaskImporter", () => {
  it("creates a new task note", async () => {
    const { app, state } = createFakeApp();
    const importer = new TaskImporter(app, provider, getOptions());
    const summary = await importer.importTasks(selection(createTask("new-id")), [list]);
    expect(summary.created).toBe(1);
    expect(state.contents.has("Microsoft To Do/Arbeit/Task.md")).toBe(true);
  });

  it("renames, moves and updates a matching note without losing own content", async () => {
    const content =
      '---\nms-todo-task-id: "same-id"\nms-todo-list-id: "old-list"\npriority: high\nstatus: done\n---\n\nMeine Notiz\n';
    const { app, state } = createFakeApp([{ path: "Alt/Alter Name.md", taskId: "same-id", content }]);
    const importer = new TaskImporter(app, provider, getOptions());
    const summary = await importer.importTasks(selection(createTask("same-id", "Neuer Name")), [list]);
    expect(summary.updated).toBe(1);
    expect(state.entries.has("Microsoft To Do/Arbeit/Neuer Name.md")).toBe(true);
    expect(state.contents.get("Microsoft To Do/Arbeit/Neuer Name.md")).toBe(
      '---\nms-todo-task-id: "same-id"\nms-todo-list-id: "list-1"\npriority: low\nstatus: done\ndate_created: 2026-01-01T08:30:00\n---\n\nMeine Notiz\n'
    );
  });

  it("reports an error and leaves a note alone that cannot be merged safely", async () => {
    const { app, state } = createFakeApp([{ path: "Alt/Alter Name.md", taskId: "same-id" }]);
    const importer = new TaskImporter(app, provider, getOptions());
    const summary = await importer.importTasks(selection(createTask("same-id", "Neuer Name")), [list]);
    expect(summary.errors).toBe(1);
    expect(state.contents.get("Alt/Alter Name.md")).toBe("old content");
  });

  it("skips duplicate task-id conflicts", async () => {
    const { app } = createFakeApp([
      { path: "A.md", taskId: "duplicate-id" },
      { path: "B.md", taskId: "duplicate-id" }
    ]);
    const importer = new TaskImporter(app, provider, getOptions());
    const summary = await importer.importTasks(selection(createTask("duplicate-id")), [list]);
    expect(summary.conflicts).toBe(1);
    expect(summary.created).toBe(0);
    expect(summary.updated).toBe(0);
  });

  it("uses a stable suffix for an unrelated filename collision", async () => {
    const { app } = createFakeApp([{ path: "Microsoft To Do/Arbeit/Task.md" }]);
    const importer = new TaskImporter(app, provider, getOptions());
    const summary = await importer.importTasks(selection(createTask("collision-id")), [list]);
    expect(summary.items[0]?.path).toMatch(/^Microsoft To Do\/Arbeit\/Task \([a-z0-9]{7}\)\.md$/);
  });

  it("stores attachments next to the note and does not download them again", async () => {
    const { app, state } = createFakeApp();
    const attachments = [
      { id: "a1", name: "Foto.jpg" },
      { id: "a2", name: "Angebot.pdf" }
    ];
    const graph = createProvider(attachments);
    const download = vi.spyOn(graph, "downloadAttachment");
    const importer = new TaskImporter(app, graph, getOptions());
    const task: TodoTask = { ...createTask("id", "exch"), hasAttachments: true };
    const notePath = "Microsoft To Do/Arbeit/exch.md";

    await importer.importTasks(selection(task), [list]);
    expect(state.entries.has("Microsoft To Do/Arbeit/__Attachements/exch_1.jpg")).toBe(true);
    expect(state.entries.has("Microsoft To Do/Arbeit/__Attachements/exch_2.pdf")).toBe(true);
    const content = state.contents.get(notePath);
    expect(content).toMatch(/^!\[\[exch_1\.jpg\|Foto\.jpg\]\] <!--/m);
    expect(content).toMatch(/^\[\[exch_2\.pdf\|Angebot\.pdf\]\] <!--/m);

    state.frontmatter.set(notePath, { frontmatter: { "ms-todo-task-id": "id" } });
    const summary = await importer.importTasks(selection(task), [list]);
    expect(summary.updated).toBe(1);
    expect(state.contents.get(notePath)).toBe(content);
    expect(download).toHaveBeenCalledTimes(2);
  });

  it("uses the configured folder and original names", async () => {
    const { app, state } = createFakeApp();
    const importer = new TaskImporter(
      app,
      createProvider([{ id: "a1", name: "Foto.jpg" }]),
      getOptions({ attachmentFolder: "Arbeit", attachmentNaming: "original" })
    );
    await importer.importTasks(selection({ ...createTask("id"), hasAttachments: true }), [list]);
    // Obsidian already points to a folder with the configured name, so it is not nested again.
    expect(state.entries.has("Microsoft To Do/Arbeit/Foto.jpg")).toBe(true);
  });

  it("imports the note and the other attachments when one download fails", async () => {
    const { app, state } = createFakeApp();
    const graph = createProvider([
      { id: "broken", name: "Kaputt.jpg" },
      { id: "a2", name: "Foto.jpg" }
    ]);
    const importer = new TaskImporter(app, graph, getOptions());
    const summary = await importer.importTasks(selection({ ...createTask("id"), hasAttachments: true }), [list]);
    expect(summary.created).toBe(1);
    expect(summary.items[0]?.message).toContain("Kaputt.jpg");
    expect(state.contents.get("Microsoft To Do/Arbeit/Task.md")).toContain("[[Task_2.jpg|Foto.jpg]]");
  });

  it("creates a new note without details that Graph refuses", async () => {
    const { app, state } = createFakeApp();
    const graph = createProvider();
    const denied = new GraphApiError("HTTP 401", 401, "accessDenied");
    vi.spyOn(graph, "listOpenChecklistItems").mockRejectedValue(denied);
    vi.spyOn(graph, "listAttachments").mockRejectedValue(denied);
    const importer = new TaskImporter(app, graph, getOptions());
    const title = `A${"d".repeat(254)}12`;
    const summary = await importer.importTasks(selection({ ...createTask("id", title), hasAttachments: true }), [list]);
    expect(summary).toMatchObject({ created: 1, errors: 0 });
    expect(summary.items[0]?.message).toBe(
      "Teilaufgaben konnten nicht geladen werden (HTTP 401). Anhänge konnten nicht geladen werden (HTTP 401)."
    );
    expect(state.contents.get(`Microsoft To Do/Arbeit/${title.slice(0, 160)}.md`)).toContain(title);
  });

  it("does not create a note when loading details fails for another reason", async () => {
    const { app, state } = createFakeApp();
    const graph = createProvider();
    vi.spyOn(graph, "listOpenChecklistItems").mockRejectedValue(new GraphApiError("HTTP 503", 503));
    const importer = new TaskImporter(app, graph, getOptions());
    const summary = await importer.importTasks(selection(createTask("id")), [list]);
    expect(summary.errors).toBe(1);
    expect(state.markdownFiles).toHaveLength(0);
  });

  it("leaves an existing note alone when Graph refuses its details", async () => {
    const content = '---\nms-todo-task-id: "id"\n---\n\nMeine Notiz\n';
    const { app, state } = createFakeApp([{ path: "Alt/Name.md", taskId: "id", content }]);
    const graph = createProvider();
    vi.spyOn(graph, "listOpenChecklistItems").mockRejectedValue(new GraphApiError("HTTP 401", 401, "accessDenied"));
    const importer = new TaskImporter(app, graph, getOptions());
    const summary = await importer.importTasks(selection(createTask("id", "Neuer Name")), [list]);
    expect(summary.errors).toBe(1);
    expect(summary.items[0]?.message).toContain("Die Note wurde nicht geändert.");
    expect(state.contents.get("Alt/Name.md")).toBe(content);
  });

  it("collects URLs of a URL list in one note without duplicates", async () => {
    const listConfigs: ImportOptions["listConfigs"] = [
      { listId: list.id, displayName: list.displayName, mode: "urls", properties: "" }
    ];
    const tasks = [createTask("1", "https://a.de"), createTask("2", "https://a.de/"), createTask("3", "Text")];
    const { app, state } = createFakeApp();
    const importer = new TaskImporter(app, provider, getOptions({ listConfigs }));
    const summary = await importer.importTasks([{ list, tasks }], [list]);
    expect(summary).toMatchObject({ created: 1, skipped: 2 });
    expect(state.contents.get("Microsoft To Do/Arbeit.md")).toMatch(/---\n\n- https:\/\/a\.de\n$/);

    const moved = "---\nms-todo-url-list-id: \"list-1\"\n---\n\n- https://a.de\n";
    const second = createFakeApp([{ path: "Eigener Ort.md", urlListId: list.id, content: moved }]);
    const secondImporter = new TaskImporter(second.app, provider, getOptions({ listConfigs }));
    await secondImporter.importTasks([{ list, tasks: [...tasks, createTask("4", "https://b.de")] }], [list]);
    expect(second.state.contents.get("Eigener Ort.md")).toBe(`${moved}- https://b.de\n`);
  });

  it("reports invalid list properties for every task and creates nothing", async () => {
    const { app, state } = createFakeApp();
    const importer = new TaskImporter(
      app,
      provider,
      getOptions({
        listConfigs: [{ listId: list.id, displayName: list.displayName, mode: "notes", properties: "{" }]
      })
    );
    const summary = await importer.importTasks(selection(createTask("id")), [list]);
    expect(summary.errors).toBe(1);
    expect(state.markdownFiles).toHaveLength(0);
  });
});
