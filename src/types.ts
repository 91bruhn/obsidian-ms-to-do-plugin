export interface GraphPage<T> {
  value: T[];
  nextLink?: string;
}

export interface TodoTaskList {
  id: string;
  displayName: string;
  isOwner?: boolean;
  isShared?: boolean;
  wellknownListName?: string;
}

export interface TodoTaskBody {
  content: string;
  contentType: string;
}

export interface TodoTask {
  id: string;
  title: string;
  status: string;
  importance: string;
  createdDateTime: string;
  body?: TodoTaskBody;
  hasAttachments?: boolean;
}

export interface TaskAttachment {
  id: string;
  name: string;
}

export interface ChecklistItem {
  id: string;
  displayName: string;
  isChecked: boolean;
  createdDateTime?: string;
}

export interface ImportSelection {
  list: TodoTaskList;
  tasks: TodoTask[];
}

export type SubtaskStyle = "bullet" | "checkbox";
export type AttachmentNaming = "note" | "original";
export type ListMode = "notes" | "urls";

export interface ListConfig {
  listId: string;
  displayName: string;
  mode: ListMode;
  /** YAML mapping as entered by the user. */
  properties: string;
}

export interface ImportOptions {
  importRoot: string;
  subtaskStyle: SubtaskStyle;
  attachmentFolder: string;
  attachmentNaming: AttachmentNaming;
  listConfigs: ListConfig[];
}

/** One top-level frontmatter property including its key, rendered as YAML without trailing newline. */
export interface FrontmatterProperty {
  key: string;
  yaml: string;
}

export interface NoteOptions {
  subtaskStyle: SubtaskStyle;
  listProperties: readonly FrontmatterProperty[];
  attachmentLines: readonly string[];
}

export type ImportResultStatus = "created" | "updated" | "skipped" | "conflict" | "error";

export interface ImportResultItem {
  taskId: string;
  taskTitle: string;
  status: ImportResultStatus;
  path?: string;
  message?: string;
}

export interface ImportSummary {
  created: number;
  updated: number;
  skipped: number;
  conflicts: number;
  errors: number;
  items: ImportResultItem[];
}
