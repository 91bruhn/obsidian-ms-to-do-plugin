import { Notice, PluginSettingTab, Setting, normalizePath, type App, type Plugin } from "obsidian";
import { DeviceCodeModal } from "./auth-modal";
import type { MicrosoftAuthService } from "./auth";
import { parseListProperties } from "./list-properties";
import { DEFAULT_SETTINGS, updateListConfig, type MicrosoftTodoImporterSettings } from "./settings-data";
import type { ListConfig, TodoTaskList } from "./types";

export interface SettingsPluginHost extends Plugin {
  settings: MicrosoftTodoImporterSettings;
  auth: MicrosoftAuthService;
  saveSettings(): Promise<void>;
  onClientIdChanged(): Promise<void>;
  loadTaskLists(): Promise<TodoTaskList[]>;
}

export class MicrosoftTodoImporterSettingTab extends PluginSettingTab {
  private connectionRenderId = 0;
  private loadedLists: TodoTaskList[] = [];

  public constructor(
    app: App,
    private readonly host: SettingsPluginHost
  ) {
    super(app, host);
  }

  public override display(): void {
    const { containerEl } = this;
    containerEl.empty();
    containerEl.addClass("ms-todo-importer-settings");

    new Setting(containerEl)
      .setName("Microsoft Application-/Client-ID")
      .setDesc("Öffentliche Client-ID der Entra-App-Registrierung. Kein API-Key und kein Client Secret.")
      .addText((text) =>
        text
          .setPlaceholder("00000000-0000-0000-0000-000000000000")
          .setValue(this.host.settings.clientId)
          .onChange(async (value) => {
            const previousValue = this.host.settings.clientId;
            this.host.settings.clientId = value.trim();
            await this.host.saveSettings();
            if (previousValue !== this.host.settings.clientId) {
              await this.host.onClientIdChanged();
              // Refresh only this row: a full display() would steal focus from the input.
              await this.renderConnectionActions(connectionSetting);
            }
          })
      );

    new Setting(containerEl)
      .setName("Ablageverzeichnis")
      .setDesc("Vault-relativer Ordner, unter dem pro Microsoft-To-Do-Liste ein Unterordner entsteht.")
      .addText((text) =>
        text
          .setPlaceholder(DEFAULT_SETTINGS.importRoot)
          .setValue(this.host.settings.importRoot)
          .onChange(async (value) => {
            const normalized = value.trim() ? normalizePath(value.trim()).replace(/^\/+|\/+$/g, "") : "";
            this.host.settings.importRoot = normalized;
            await this.host.saveSettings();
          })
      );

    const connectionSetting = new Setting(containerEl)
      .setName("Microsoft-Konto")
      .setDesc("Verbindungsstatus wird geprüft …");

    void this.renderConnectionActions(connectionSetting);

    this.renderNoteSettings(containerEl);
    this.renderListSettings(containerEl);
  }

  private renderNoteSettings(containerEl: HTMLElement): void {
    new Setting(containerEl).setName("Notes und Anhänge").setHeading();

    new Setting(containerEl)
      .setName("Teilaufgaben als Checkboxen")
      .setDesc("Aus: normale Aufzählungspunkte. An: Checkbox-Liste.")
      .addToggle((toggle) =>
        toggle.setValue(this.host.settings.subtaskStyle === "checkbox").onChange(async (value) => {
          this.host.settings.subtaskStyle = value ? "checkbox" : "bullet";
          await this.host.saveSettings();
        })
      );

    new Setting(containerEl)
      .setName("Ordner für Anhänge")
      .setDesc(
        "Unterordner am Speicherort für Anhänge aus den Obsidian-Einstellungen (Dateien & Links). Leer: ohne Unterordner."
      )
      .addText((text) =>
        text
          .setPlaceholder("Kein Unterordner")
          .setValue(this.host.settings.attachmentFolder)
          .onChange(async (value) => {
            this.host.settings.attachmentFolder = value.trim();
            await this.host.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName("Dateinamen der Anhänge")
      .setDesc("Bei Benennung nach der Note steht der originale Name im Link. Gilt für neu importierte Anhänge.")
      .addDropdown((dropdown) =>
        dropdown
          .addOption("note", "Wie die Note")
          .addOption("original", "Originaler Name")
          .setValue(this.host.settings.attachmentNaming)
          .onChange(async (value) => {
            this.host.settings.attachmentNaming = value === "original" ? "original" : "note";
            await this.host.saveSettings();
          })
      );
  }

  private renderListSettings(containerEl: HTMLElement): void {
    new Setting(containerEl).setName("Einstellungen pro Liste").setHeading();
    const listContainer = createDiv({ cls: "ms-todo-importer-settings__lists" });

    new Setting(containerEl)
      .setName("Listen")
      .setDesc("Lädt deine Listen, damit du Properties festlegen oder eine Liste als URL-Liste markieren kannst.")
      .addButton((button) =>
        button.setButtonText("Listen laden").onClick(async () => {
          button.setDisabled(true);
          try {
            this.loadedLists = await this.host.loadTaskLists();
            this.renderLists(listContainer);
          } catch (error: unknown) {
            new Notice(error instanceof Error ? error.message : "Die Listen konnten nicht geladen werden.");
          } finally {
            button.setDisabled(false);
          }
        })
      );

    containerEl.append(listContainer);
    this.renderLists(listContainer);
  }

  /** Shows loaded lists and, before loading, all lists that already have a configuration. */
  private renderLists(container: HTMLElement): void {
    container.empty();
    const configs = new Map(this.host.settings.listConfigs.map((config) => [config.listId, config]));
    for (const list of this.loadedLists) {
      const config = configs.get(list.id);
      configs.set(list.id, {
        listId: list.id,
        displayName: list.displayName,
        mode: config?.mode ?? "notes",
        properties: config?.properties ?? ""
      });
    }
    for (const config of configs.values()) {
      this.renderList(container, config);
    }
  }

  private renderList(container: HTMLElement, initialConfig: ListConfig): void {
    let config = initialConfig;
    const save = async (changes: Partial<ListConfig>): Promise<void> => {
      config = { ...config, ...changes };
      this.host.settings.listConfigs = updateListConfig(this.host.settings.listConfigs, config);
      await this.host.saveSettings();
    };

    const details = container.createEl("details", { cls: "ms-todo-importer-settings__list" });
    details.createEl("summary", { text: config.displayName });

    new Setting(details)
      .setName("Nur URLs sammeln")
      .setDesc("Alle URLs aus den Aufgabentiteln landen in einer gemeinsamen Note statt in einzelnen Notes.")
      .addToggle((toggle) =>
        toggle
          .setValue(config.mode === "urls")
          .onChange((value) => save({ mode: value ? "urls" : "notes" }))
      );

    const propertySetting = new Setting(details)
      .setName("Properties")
      .setDesc("YAML, das jede Note dieser Liste erhält. Vorhandene Properties einer Note bleiben unverändert.")
      .setClass("ms-todo-importer-settings__properties");
    const errorEl = details.createDiv({ cls: "ms-todo-importer__error" });
    const showError = (properties: string): void => {
      let message = "";
      try {
        parseListProperties(properties);
      } catch (error: unknown) {
        message = error instanceof Error ? error.message : "Die Properties sind ungültig.";
      }
      errorEl.setText(message);
      errorEl.toggle(message.length > 0);
    };
    propertySetting.addTextArea((text) =>
      text
        .setPlaceholder('type: note\nareas:\n  - "[[Mein Projekt]]"')
        .setValue(config.properties)
        .onChange((value) => {
          showError(value);
          return save({ properties: value });
        })
    );
    showError(config.properties);
  }

  private async renderConnectionActions(setting: Setting): Promise<void> {
    this.connectionRenderId += 1;
    const renderId = this.connectionRenderId;
    let accountName = "Nicht verbunden";
    try {
      const account = this.host.settings.clientId ? await this.host.auth.getAccount() : null;
      if (account) {
        accountName = account.username || account.name || "Microsoft-Konto";
      }
    } catch {
      accountName = "Nicht verbunden";
    }
    // A newer render has started while the account was loading.
    if (renderId !== this.connectionRenderId) return;
    setting.setDesc(accountName);
    setting.controlEl.empty();
    setting.addButton((button) =>
      button
        .setButtonText(accountName === "Nicht verbunden" ? "Verbinden" : "Neu verbinden")
        .setCta()
        .setDisabled(!this.host.settings.clientId)
        .onClick(() => {
          new DeviceCodeModal(this.app, this.host.auth, () => this.display()).open();
        })
    );

    if (accountName !== "Nicht verbunden") {
      setting.addButton((button) =>
        button.setButtonText("Trennen").setWarning().onClick(async () => {
          await this.host.auth.disconnect();
          this.display();
        })
      );
    }
  }
}
