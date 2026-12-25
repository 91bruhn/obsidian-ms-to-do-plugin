import { normalizePath, TFile, TFolder, type App } from "obsidian";

export async function ensureFolder(app: App, path: string): Promise<void> {
  const segments = normalizePath(path).split("/").filter(Boolean);
  let currentPath = "";
  for (const segment of segments) {
    currentPath = currentPath ? `${currentPath}/${segment}` : segment;
    const entry = app.vault.getAbstractFileByPath(currentPath);
    if (entry instanceof TFile) {
      throw new Error(`„${currentPath}“ ist eine Datei und kann nicht als Ordner verwendet werden.`);
    }
    if (!(entry instanceof TFolder)) {
      await app.vault.createFolder(currentPath);
    }
  }
}
