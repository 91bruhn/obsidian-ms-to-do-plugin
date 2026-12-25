import { Notice, Plugin } from "obsidian";
import { MicrosoftAuthService } from "./auth";
import { MicrosoftGraphClient } from "./graph-client";
import { ImportModal } from "./import-modal";
import { TaskImporter } from "./importer";
import { MicrosoftTodoImporterSettingTab, type SettingsPluginHost } from "./settings";
import { parseSettings, type MicrosoftTodoImporterSettings } from "./settings-data";
import type { TodoTaskList } from "./types";

export default class MicrosoftTodoImporterPlugin extends Plugin implements SettingsPluginHost {
  public override settings: MicrosoftTodoImporterSettings = parseSettings(null);
  public auth!: MicrosoftAuthService;
  private graph!: MicrosoftGraphClient;
  private importer!: TaskImporter;

  public override async onload(): Promise<void> {
    this.settings = parseSettings(await this.loadData());
    this.auth = new MicrosoftAuthService(this.app, () => this.settings.clientId);
    this.graph = new MicrosoftGraphClient(this.auth);
    this.importer = new TaskImporter(this.app, this.graph, () => this.settings);

    this.addRibbonIcon("list-checks", "Microsoft To Do importieren", () => this.openImporter());
    this.addCommand({
      id: "open-microsoft-todo-importer",
      name: "Microsoft To Do importieren",
      callback: () => this.openImporter()
    });
    this.addSettingTab(new MicrosoftTodoImporterSettingTab(this.app, this));
  }

  public async saveSettings(): Promise<void> {
    await this.saveData(this.settings);
  }

  public async onClientIdChanged(): Promise<void> {
    await this.auth.disconnect();
  }

  public async loadTaskLists(): Promise<TodoTaskList[]> {
    return this.graph.listTaskLists();
  }

  private openImporter(): void {
    if (!this.settings.clientId.trim()) {
      new Notice("Bitte zuerst in den Plugin-Einstellungen eine Microsoft Client-ID eintragen.");
      return;
    }
    new ImportModal(this.app, this.graph, this.importer).open();
  }
}
