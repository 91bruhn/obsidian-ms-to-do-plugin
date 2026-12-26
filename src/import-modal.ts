import { ButtonComponent, Modal, Notice, SearchComponent, setIcon, Setting, type App } from "obsidian";
import type { MicrosoftGraphClient } from "./graph-client";
import type { TaskImporter } from "./importer";
import { filterLists, getTaskTitle, isActiveQuery, splitByQuery } from "./list-filter";
import type { FilterableList, FilteredList } from "./list-filter";
import type { ImportSelection, ImportSummary, TodoTask } from "./types";

/** Elements that live as long as the modal is open, so search focus and scroll position survive updates. */
interface ModalView {
  messages: HTMLElement;
  refreshButton: ButtonComponent;
  importButton: ButtonComponent;
  status: HTMLElement;
  lists: HTMLElement;
  result: HTMLElement;
}

interface RenderedList {
  details: HTMLDetailsElement;
  checkbox: HTMLInputElement;
  visibleTasks: TodoTask[];
  taskCheckboxes: Map<string, HTMLInputElement>;
}

async function mapWithConcurrency<T>(
  values: readonly T[],
  concurrency: number,
  worker: (value: T) => Promise<void>
): Promise<void> {
  let nextIndex = 0;
  const runners = Array.from({ length: Math.min(concurrency, values.length) }, async () => {
    while (nextIndex < values.length) {
      const index = nextIndex;
      nextIndex += 1;
      const value = values[index];
      if (value !== undefined) {
        await worker(value);
      }
    }
  });
  await Promise.all(runners);
}

function renderHighlightedText(container: HTMLElement, text: string, query: string): void {
  for (const part of splitByQuery(text, query)) {
    if (part.isMatch) container.createEl("mark", { cls: "ms-todo-importer__match", text: part.text });
    else container.appendText(part.text);
  }
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Unbekannter Fehler";
}

export class ImportModal extends Modal {
  private view: ModalView | null = null;
  private listStates: FilterableList[] = [];
  private renderedLists: RenderedList[] = [];
  private listQuery = "";
  private taskQuery = "";
  private collapsedListIds = new Set<string>();
  /** Separate state, so matches start expanded and the previous state returns after the search. */
  private collapsedSearchListIds = new Set<string>();
  private selectedTaskIds = new Set<string>();
  private importedTaskIds = new Map<string, number>();
  private loading = true;
  private importing = false;
  private error = "";
  private progress = "";
  private summary: ImportSummary | null = null;

  public constructor(
    app: App,
    private readonly graph: MicrosoftGraphClient,
    private readonly importer: TaskImporter
  ) {
    super(app);
  }

  public override onOpen(): void {
    this.modalEl.addClass("ms-todo-importer-modal");
    this.view = this.createView();
    this.render();
    void this.loadListsAndTasks();
  }

  public override onClose(): void {
    this.view = null;
    this.renderedLists = [];
    this.contentEl.empty();
  }

  private async loadListsAndTasks(): Promise<void> {
    this.loading = true;
    this.error = "";
    this.summary = null;
    this.render();
    try {
      this.importedTaskIds = this.importer.getImportedTaskIdCounts();
      const lists = await this.graph.listTaskLists();
      this.listStates = lists.map((list) => ({ list, tasks: [], loading: true }));
      this.loading = false;
      this.render();

      await mapWithConcurrency(this.listStates, 4, async (state) => {
        try {
          state.tasks = await this.graph.listOpenTasks(state.list.id);
        } catch (error: unknown) {
          state.error = errorMessage(error);
        } finally {
          state.loading = false;
          this.render();
        }
      });
    } catch (error: unknown) {
      this.loading = false;
      this.error = errorMessage(error);
      this.render();
    }
  }

  private createView(): ModalView {
    this.setTitle("Microsoft To Do importieren");
    this.contentEl.empty();
    this.contentEl.addClass("ms-todo-importer");

    const messages = this.contentEl.createDiv();
    const search = this.contentEl.createDiv({ cls: "ms-todo-importer__search" });
    this.createSearchField(search, "Listen filtern …", (query) => {
      this.listQuery = query;
    });
    this.createSearchField(search, "Aufgaben suchen …", (query) => {
      this.taskQuery = query;
      this.collapsedSearchListIds.clear();
    });

    const toolbar = new Setting(this.contentEl).setClass("ms-todo-importer__toolbar").controlEl;
    new ButtonComponent(toolbar).setButtonText("Alle ausklappen").onClick(() => this.setAllCollapsed(false));
    new ButtonComponent(toolbar).setButtonText("Alle einklappen").onClick(() => this.setAllCollapsed(true));
    const refreshButton = new ButtonComponent(toolbar).setButtonText("Aktualisieren").onClick(() => {
      void this.loadListsAndTasks();
    });
    const importButton = new ButtonComponent(toolbar).setCta().onClick(() => {
      void this.importSelectedTasks();
    });

    return {
      messages,
      refreshButton,
      importButton,
      status: this.contentEl.createDiv(),
      lists: this.contentEl.createDiv({ cls: "ms-todo-importer__lists" }),
      result: this.contentEl.createDiv()
    };
  }

  private createSearchField(container: HTMLElement, label: string, applyQuery: (query: string) => void): void {
    const search = new SearchComponent(container).setPlaceholder(label).onChange((query) => {
      applyQuery(query);
      this.renderLists();
      this.view?.lists.scrollTo({ top: 0 });
      this.updateSelection();
    });
    search.inputEl.setAttribute("aria-label", label);
  }

  private render(): void {
    if (!this.view) return;
    const { messages, result } = this.view;
    messages.empty();
    if (this.error) {
      messages.createDiv({ cls: "ms-todo-importer__error", text: this.error });
    }
    if (this.loading) {
      messages.createEl("p", { text: "Microsoft-To-Do-Listen werden geladen …" });
    }
    this.renderLists();
    result.empty();
    if (this.summary) {
      this.renderSummary(result, this.summary);
    }
    this.updateSelection();
  }

  /** Rebuilds the lists in place and keeps the scroll position. */
  private renderLists(): void {
    if (!this.view) return;
    const container = this.view.lists;
    const scrollTop = container.scrollTop;
    container.empty();
    const filteredLists = filterLists(this.listStates, this.listQuery, this.taskQuery);
    this.renderedLists = filteredLists.map((filteredList) => this.renderList(container, filteredList));
    if (!this.loading && !this.error && this.listStates.length === 0) {
      container.createEl("p", { text: "Keine Microsoft-To-Do-Listen gefunden." });
    } else if (this.listStates.length > 0 && filteredLists.length === 0) {
      container.createEl("p", { cls: "ms-todo-importer__empty", text: "Keine Treffer." });
    }
    container.scrollTop = scrollTop;
  }

  private renderList(container: HTMLElement, { state, visibleTasks }: FilteredList<FilterableList>): RenderedList {
    const listId = state.list.id;
    const details = container.createEl("details", { cls: "ms-todo-importer__list" });
    details.open = !this.getCollapsedListIds().has(listId);
    const summary = details.createEl("summary", { cls: "ms-todo-importer__list-header" });
    summary.addEventListener("click", (event) => {
      event.preventDefault();
      const collapsedListIds = this.getCollapsedListIds();
      if (details.open) collapsedListIds.add(listId);
      else collapsedListIds.delete(listId);
      details.open = !details.open;
    });
    setIcon(summary.createSpan({ cls: "ms-todo-importer__chevron" }), "chevron-right");

    const checkbox = summary.createEl("input", { type: "checkbox" });
    checkbox.disabled = state.loading || visibleTasks.length === 0 || this.importing;
    checkbox.addEventListener("click", (event) => event.stopPropagation());
    checkbox.addEventListener("change", () => {
      for (const task of visibleTasks) {
        if (checkbox.checked) this.selectedTaskIds.add(task.id);
        else this.selectedTaskIds.delete(task.id);
      }
      this.updateSelection();
    });
    const title = summary.createSpan({ cls: "ms-todo-importer__list-title" });
    renderHighlightedText(title, state.list.displayName, this.listQuery);
    const count = isActiveQuery(this.taskQuery)
      ? `${visibleTasks.length} von ${state.tasks.length}`
      : String(state.tasks.length);
    summary.createSpan({ cls: "ms-todo-importer__count", text: state.loading ? "…" : count });

    const taskCheckboxes = new Map<string, HTMLInputElement>();
    const taskContainer = details.createDiv({ cls: "ms-todo-importer__tasks" });
    if (state.loading) {
      taskContainer.createEl("p", { text: "Aufgaben werden geladen …" });
    } else if (state.error) {
      taskContainer.createDiv({ cls: "ms-todo-importer__error", text: state.error });
    } else if (state.tasks.length === 0) {
      taskContainer.createEl("p", { cls: "ms-todo-importer__empty", text: "Keine offenen Aufgaben." });
    } else {
      for (const task of visibleTasks) {
        taskCheckboxes.set(task.id, this.renderTask(taskContainer, task));
      }
    }
    return { details, checkbox, visibleTasks, taskCheckboxes };
  }

  private renderTask(container: HTMLElement, task: TodoTask): HTMLInputElement {
    const label = container.createEl("label", { cls: "ms-todo-importer__task" });
    const checkbox = label.createEl("input", { type: "checkbox" });
    checkbox.disabled = this.importing;
    checkbox.addEventListener("change", () => {
      if (checkbox.checked) this.selectedTaskIds.add(task.id);
      else this.selectedTaskIds.delete(task.id);
      this.updateSelection();
    });
    renderHighlightedText(label.createSpan(), getTaskTitle(task), this.taskQuery);
    const duplicateCount = this.importedTaskIds.get(task.id) ?? 0;
    if (duplicateCount > 0) {
      label.createSpan({
        cls: duplicateCount > 1 ? "ms-todo-importer__badge is-conflict" : "ms-todo-importer__badge",
        text: duplicateCount > 1 ? `${duplicateCount} ID-Konflikte` : "bereits importiert"
      });
    }
    return checkbox;
  }

  /** Updates checkboxes, buttons, and status without rebuilding the lists. */
  private updateSelection(): void {
    if (!this.view) return;
    let visibleCount = 0;
    for (const { checkbox, visibleTasks, taskCheckboxes } of this.renderedLists) {
      const selectedCount = visibleTasks.filter((task) => this.selectedTaskIds.has(task.id)).length;
      visibleCount += selectedCount;
      checkbox.checked = visibleTasks.length > 0 && selectedCount === visibleTasks.length;
      checkbox.indeterminate = selectedCount > 0 && selectedCount < visibleTasks.length;
      for (const [taskId, taskCheckbox] of taskCheckboxes) {
        taskCheckbox.checked = this.selectedTaskIds.has(taskId);
      }
    }

    const totalCount = this.getSelections().reduce((count, selection) => count + selection.tasks.length, 0);
    this.view.refreshButton.setDisabled(this.loading || this.importing);
    this.view.importButton
      .setButtonText(
        this.importing ? "Import läuft …" : `Auswahl importieren${totalCount > 0 ? ` (${totalCount})` : ""}`
      )
      .setDisabled(this.importing || totalCount === 0);
    this.renderStatus(totalCount - visibleCount);
  }

  private renderStatus(hiddenCount: number): void {
    if (!this.view) return;
    const { status } = this.view;
    status.empty();
    if (this.progress) {
      status.createEl("p", { cls: "ms-todo-importer__progress", text: this.progress });
    } else if (hiddenCount > 0) {
      status.createEl("p", {
        cls: "ms-todo-importer__progress",
        text:
          hiddenCount === 1
            ? "1 ausgewählte Aufgabe ist durch die Suche ausgeblendet und wird mit importiert."
            : `${hiddenCount} ausgewählte Aufgaben sind durch die Suche ausgeblendet und werden mit importiert.`
      });
    }
  }

  private getCollapsedListIds(): Set<string> {
    return isActiveQuery(this.taskQuery) ? this.collapsedSearchListIds : this.collapsedListIds;
  }

  private setAllCollapsed(collapsed: boolean): void {
    const collapsedListIds = this.getCollapsedListIds();
    collapsedListIds.clear();
    if (collapsed) {
      for (const state of this.listStates) collapsedListIds.add(state.list.id);
    }
    for (const { details } of this.renderedLists) details.open = !collapsed;
  }

  private getSelections(): ImportSelection[] {
    return this.listStates
      .map((state) => ({
        list: state.list,
        tasks: state.tasks.filter((task) => this.selectedTaskIds.has(task.id))
      }))
      .filter((selection) => selection.tasks.length > 0);
  }

  private async importSelectedTasks(): Promise<void> {
    const selections = this.getSelections();
    if (selections.length === 0) return;

    this.importing = true;
    this.progress = "Import wird vorbereitet …";
    this.summary = null;
    this.render();
    try {
      this.summary = await this.importer.importTasks(
        selections,
        this.listStates.map((state) => state.list),
        (completed, total, title) => {
          this.progress = `${completed}/${total}: ${title}`;
          this.renderStatus(0);
        }
      );
      this.selectedTaskIds.clear();
      this.importedTaskIds = this.importer.getImportedTaskIdCounts();
      new Notice(
        `Import abgeschlossen: ${this.summary.created} neu, ${this.summary.updated} aktualisiert, ${this.summary.skipped} übersprungen, ${this.summary.conflicts} Konflikte, ${this.summary.errors} Fehler.`
      );
    } catch (error: unknown) {
      this.error = errorMessage(error);
    } finally {
      this.importing = false;
      this.progress = "";
      this.render();
    }
  }

  private renderSummary(parent: HTMLElement, summary: ImportSummary): void {
    const container = parent.createDiv({ cls: "ms-todo-importer__result" });
    container.createEl("h3", { text: "Import-Ergebnis" });
    container.createEl("p", {
      text: `${summary.created} neu · ${summary.updated} aktualisiert · ${summary.skipped} übersprungen · ${summary.conflicts} Konflikte · ${summary.errors} Fehler`
    });
    const notableItems = summary.items.filter((item) => item.message !== undefined);
    if (notableItems.length > 0) {
      const list = container.createEl("ul");
      for (const item of notableItems) {
        list.createEl("li", { text: `${item.taskTitle}: ${item.message ?? ""}` });
      }
    }
  }
}
