import type { TodoTask, TodoTaskList } from "./types";

export interface TextPart {
  text: string;
  isMatch: boolean;
}

export interface FilterableList {
  list: TodoTaskList;
  tasks: TodoTask[];
  loading: boolean;
  error?: string;
}

export interface FilteredList<T extends FilterableList> {
  state: T;
  visibleTasks: TodoTask[];
}

export function getTaskTitle(task: TodoTask): string {
  return task.title || "Unbenannter Task";
}

export function isActiveQuery(query: string): boolean {
  return query.trim() !== "";
}

/** Splits text into matching and non-matching parts. The query is a literal, case-insensitive substring. */
export function splitByQuery(text: string, query: string): TextPart[] {
  if (!isActiveQuery(query)) return [{ text, isMatch: false }];
  const escapedQuery = query.trim().replace(/[\\^$.*+?()[\]{}|/]/g, "\\$&");
  // The capture group keeps the separators, so every odd entry is a match.
  return text
    .split(new RegExp(`(${escapedQuery})`, "iu"))
    .map((part, index) => ({ text: part, isMatch: index % 2 === 1 }))
    .filter((part) => part.text !== "");
}

export function matchesQuery(text: string, query: string): boolean {
  return !isActiveQuery(query) || splitByQuery(text, query).some((part) => part.isMatch);
}

/**
 * Applies both queries together. Lists without a matching task are dropped, but lists whose
 * tasks are still loading or failed to load stay visible because their matches are unknown.
 */
export function filterLists<T extends FilterableList>(
  states: readonly T[],
  listQuery: string,
  taskQuery: string
): FilteredList<T>[] {
  return states
    .filter((state) => matchesQuery(state.list.displayName, listQuery))
    .map((state) => ({
      state,
      visibleTasks: state.tasks.filter((task) => matchesQuery(getTaskTitle(task), taskQuery))
    }))
    .filter(
      ({ state, visibleTasks }) =>
        !isActiveQuery(taskQuery) || visibleTasks.length > 0 || state.loading || state.error !== undefined
    );
}
