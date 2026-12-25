import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, parseSettings, updateListConfig } from "../src/settings-data";
import type { ListConfig } from "../src/types";

const config: ListConfig = { listId: "1", displayName: "Links", mode: "urls", properties: "" };

describe("settings data", () => {
  it("fills in defaults for settings of older versions", () => {
    expect(parseSettings({ clientId: "id", importRoot: "Ordner" })).toEqual({
      ...DEFAULT_SETTINGS,
      clientId: "id",
      importRoot: "Ordner"
    });
    expect(parseSettings(null)).toEqual(DEFAULT_SETTINGS);
  });

  it("keeps valid values and drops invalid list configurations", () => {
    const settings = parseSettings({
      subtaskStyle: "checkbox",
      attachmentNaming: "original",
      attachmentFolder: "",
      listConfigs: [config, { displayName: "ohne ID" }, "x"]
    });
    expect(settings).toMatchObject({ subtaskStyle: "checkbox", attachmentNaming: "original", attachmentFolder: "" });
    expect(settings.listConfigs).toEqual([config]);
  });

  it("adds, replaces and removes list configurations", () => {
    expect(updateListConfig([], config)).toEqual([config]);
    const changed: ListConfig = { ...config, properties: "type: links" };
    expect(updateListConfig([config], changed)).toEqual([changed]);
    expect(updateListConfig([config], { ...config, mode: "notes" })).toEqual([]);
  });
});
