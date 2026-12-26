import { describe, expect, it } from "vitest";
import { filterLists, matchesQuery, splitByQuery, type FilterableList } from "../src/list-filter";
import type { TodoTask } from "../src/types";

function createTask(title: string): TodoTask {
  return { id: title, title, status: "notStarted", importance: "normal", createdDateTime: "2026-01-01T00:00:00Z" };
}

function createList(name: string, titles: string[], extra: Partial<FilterableList> = {}): FilterableList {
  return { list: { id: name, displayName: name }, tasks: titles.map(createTask), loading: false, ...extra };
}

function namesAndTasks(states: FilterableList[], listQuery: string, taskQuery: string): [string, string[]][] {
  return filterLists(states, listQuery, taskQuery).map(({ state, visibleTasks }) => [
    state.list.displayName,
    visibleTasks.map((task) => task.title)
  ]);
}

describe("splitByQuery", () => {
  it("marks every match and keeps the original spelling", () => {
    expect(splitByQuery("Müll und MÜLLTONNE", " müll ")).toEqual([
      { text: "Müll", isMatch: true },
      { text: " und ", isMatch: false },
      { text: "MÜLL", isMatch: true },
      { text: "TONNE", isMatch: false }
    ]);
  });

  it("treats special characters literally", () => {
    for (const query of ["(C++)", "a.b", "[x]", "https://a.de/?q=1", "\\", "$^|{}*", "-"]) {
      expect(splitByQuery(`vor ${query} nach`, query)).toEqual([
        { text: "vor ", isMatch: false },
        { text: query, isMatch: true },
        { text: " nach", isMatch: false }
      ]);
    }
    expect(matchesQuery("axb", "a.b")).toBe(false);
  });

  it("returns the whole text for an empty query", () => {
    expect(splitByQuery("Text", "  ")).toEqual([{ text: "Text", isMatch: false }]);
    expect(matchesQuery("Text", "  ")).toBe(true);
  });
});

describe("filterLists", () => {
  const states = [
    createList("Einkauf", ["Milch", "Brot"]),
    createList("Arbeit", ["Brot für Meeting", "Bericht"]),
    createList("Leer", [])
  ];

  it("keeps everything without a query", () => {
    expect(filterLists(states, "", " ")).toHaveLength(3);
  });

  it("filters lists by name and keeps all their tasks", () => {
    expect(namesAndTasks(states, "eink", "")).toEqual([["Einkauf", ["Milch", "Brot"]]]);
  });

  it("filters tasks and drops lists without matches", () => {
    expect(namesAndTasks(states, "", "brot")).toEqual([
      ["Einkauf", ["Brot"]],
      ["Arbeit", ["Brot für Meeting"]]
    ]);
  });

  it("combines both queries", () => {
    expect(namesAndTasks(states, "arbeit", "brot")).toEqual([["Arbeit", ["Brot für Meeting"]]]);
  });

  it("keeps lists that are loading or failed during a task search", () => {
    const pending = [createList("Lädt", [], { loading: true }), createList("Fehler", [], { error: "Netzwerk" })];
    expect(namesAndTasks(pending, "", "brot")).toEqual([
      ["Lädt", []],
      ["Fehler", []]
    ]);
  });

  it("finds tasks without a title by their displayed title", () => {
    expect(namesAndTasks([createList("Liste", [""])], "", "unbenannt")).toEqual([["Liste", [""]]]);
  });
});
