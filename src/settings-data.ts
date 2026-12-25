import { isRecord } from "./type-guards";
import type { ImportOptions, ListConfig } from "./types";

export interface MicrosoftTodoImporterSettings extends ImportOptions {
  clientId: string;
}

export const DEFAULT_SETTINGS: Readonly<MicrosoftTodoImporterSettings> = {
  clientId: "",
  importRoot: "Microsoft To Do",
  subtaskStyle: "bullet",
  attachmentFolder: "__Attachements",
  attachmentNaming: "note",
  listConfigs: []
};

function readString(value: unknown, fallback: string): string {
  return typeof value === "string" ? value : fallback;
}

function parseListConfigs(value: unknown): ListConfig[] {
  if (!Array.isArray(value)) return [];
  return value.filter(isRecord).flatMap((entry): ListConfig[] => {
    if (typeof entry.listId !== "string" || entry.listId.length === 0) return [];
    return [
      {
        listId: entry.listId,
        displayName: readString(entry.displayName, "Unbenannte Liste"),
        mode: entry.mode === "urls" ? "urls" : "notes",
        properties: readString(entry.properties, "")
      }
    ];
  });
}

export function parseSettings(value: unknown): MicrosoftTodoImporterSettings {
  const raw = isRecord(value) ? value : {};
  return {
    clientId: readString(raw.clientId, DEFAULT_SETTINGS.clientId),
    importRoot: readString(raw.importRoot, DEFAULT_SETTINGS.importRoot),
    subtaskStyle: raw.subtaskStyle === "checkbox" ? "checkbox" : "bullet",
    attachmentFolder: readString(raw.attachmentFolder, DEFAULT_SETTINGS.attachmentFolder),
    attachmentNaming: raw.attachmentNaming === "original" ? "original" : "note",
    listConfigs: parseListConfigs(raw.listConfigs)
  };
}

/** Stores the configuration of one list; lists without any special setting are not stored. */
export function updateListConfig(configs: readonly ListConfig[], updated: ListConfig): ListConfig[] {
  const isDefault = updated.mode === "notes" && updated.properties.trim().length === 0;
  const exists = configs.some((config) => config.listId === updated.listId);
  if (isDefault) return configs.filter((config) => config.listId !== updated.listId);
  if (!exists) return [...configs, updated];
  return configs.map((config) => (config.listId === updated.listId ? updated : config));
}
