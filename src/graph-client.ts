import { requestUrl, type RequestUrlResponse } from "obsidian";
import type { MicrosoftAuthService } from "./auth";
import {
  isRecord,
  readOptionalBoolean,
  readOptionalString,
  readRequiredString
} from "./type-guards";
import type {
  ChecklistItem,
  GraphPage,
  TaskAttachment,
  TodoTask,
  TodoTaskBody,
  TodoTaskList
} from "./types";

const GRAPH_ROOT = "https://graph.microsoft.com/v1.0";

type ItemParser<T> = (value: unknown) => T;

export class GraphApiError extends Error {
  public constructor(
    message: string,
    public readonly status: number,
    public readonly code?: string
  ) {
    super(message);
    this.name = "GraphApiError";
  }

  /** Graph refuses this resource although the token itself is valid. */
  public get isAccessDenied(): boolean {
    return (this.status === 401 || this.status === 403) && this.code?.toLowerCase() === "accessdenied";
  }
}

function readErrorCode(text: string): string | undefined {
  try {
    const raw: unknown = JSON.parse(text);
    const error = isRecord(raw) ? raw.error : undefined;
    return isRecord(error) && typeof error.code === "string" ? error.code : undefined;
  } catch {
    return undefined;
  }
}

function parseJson(text: string, context: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new Error(`${context}: Microsoft Graph lieferte kein gültiges JSON.`);
  }
}

export function parseGraphPage<T>(text: string, itemParser: ItemParser<T>): GraphPage<T> {
  const raw = parseJson(text, "Graph-Antwort");
  if (!isRecord(raw) || !Array.isArray(raw.value)) {
    throw new Error("Graph-Antwort: Feld „value“ fehlt oder ist keine Liste.");
  }

  const nextLinkValue = raw["@odata.nextLink"];
  if (nextLinkValue !== undefined && typeof nextLinkValue !== "string") {
    throw new Error("Graph-Antwort: @odata.nextLink ist ungültig.");
  }

  const page: GraphPage<T> = { value: raw.value.map(itemParser) };
  if (typeof nextLinkValue === "string") {
    page.nextLink = nextLinkValue;
  }
  return page;
}

export function parseTodoTaskList(value: unknown): TodoTaskList {
  if (!isRecord(value)) {
    throw new Error("To-Do-Liste ist kein Objekt.");
  }
  const context = "To-Do-Liste";
  const result: TodoTaskList = {
    id: readRequiredString(value, "id", context),
    displayName: readRequiredString(value, "displayName", context)
  };
  const isOwner = readOptionalBoolean(value, "isOwner", context);
  const isShared = readOptionalBoolean(value, "isShared", context);
  const wellknownListName = readOptionalString(value, "wellknownListName", context);
  if (isOwner !== undefined) result.isOwner = isOwner;
  if (isShared !== undefined) result.isShared = isShared;
  if (wellknownListName !== undefined) result.wellknownListName = wellknownListName;
  return result;
}

function parseTaskBody(value: unknown): TodoTaskBody | undefined {
  if (value === undefined || value === null) {
    return undefined;
  }
  if (!isRecord(value)) {
    throw new Error("To-Do-Task: body ist kein Objekt.");
  }
  return {
    content: readRequiredString(value, "content", "To-Do-Task body"),
    contentType: readRequiredString(value, "contentType", "To-Do-Task body")
  };
}

export function parseTodoTask(value: unknown): TodoTask {
  if (!isRecord(value)) {
    throw new Error("To-Do-Task ist kein Objekt.");
  }
  const result: TodoTask = {
    id: readRequiredString(value, "id", "To-Do-Task"),
    title: readRequiredString(value, "title", "To-Do-Task"),
    status: readRequiredString(value, "status", "To-Do-Task"),
    importance: readRequiredString(value, "importance", "To-Do-Task"),
    createdDateTime: readRequiredString(value, "createdDateTime", "To-Do-Task")
  };
  const body = parseTaskBody(value.body);
  if (body !== undefined) result.body = body;
  const hasAttachments = readOptionalBoolean(value, "hasAttachments", "To-Do-Task");
  if (hasAttachments !== undefined) result.hasAttachments = hasAttachments;
  return result;
}

export function parseChecklistItem(value: unknown): ChecklistItem {
  if (!isRecord(value)) {
    throw new Error("Checklistenpunkt ist kein Objekt.");
  }
  const isChecked = value.isChecked;
  if (typeof isChecked !== "boolean") {
    throw new Error("Checklistenpunkt: Feld „isChecked“ ist kein boolescher Wert.");
  }
  const result: ChecklistItem = {
    id: readRequiredString(value, "id", "Checklistenpunkt"),
    displayName: readRequiredString(value, "displayName", "Checklistenpunkt"),
    isChecked
  };
  const createdDateTime = readOptionalString(value, "createdDateTime", "Checklistenpunkt");
  if (createdDateTime !== undefined) result.createdDateTime = createdDateTime;
  return result;
}

export function parseTaskAttachment(value: unknown): TaskAttachment {
  if (!isRecord(value)) {
    throw new Error("Anhang ist kein Objekt.");
  }
  return {
    id: readRequiredString(value, "id", "Anhang"),
    name: readOptionalString(value, "name", "Anhang")?.trim() || "Anhang"
  };
}

export interface AttachmentProvider {
  listAttachments(listId: string, taskId: string): Promise<TaskAttachment[]>;
  downloadAttachment(listId: string, taskId: string, attachmentId: string): Promise<ArrayBuffer>;
}

export interface TaskDetailsProvider extends AttachmentProvider {
  listOpenChecklistItems(listId: string, taskId: string): Promise<ChecklistItem[]>;
}

function getTaskUrl(listId: string, taskId: string): string {
  return `${GRAPH_ROOT}/me/todo/lists/${encodeURIComponent(listId)}/tasks/${encodeURIComponent(taskId)}`;
}

export class MicrosoftGraphClient implements TaskDetailsProvider {
  public constructor(private readonly auth: MicrosoftAuthService) {}

  public async listTaskLists(): Promise<TodoTaskList[]> {
    return this.getAll(`${GRAPH_ROOT}/me/todo/lists`, parseTodoTaskList);
  }

  public async listOpenTasks(listId: string): Promise<TodoTask[]> {
    const encodedListId = encodeURIComponent(listId);
    const tasksUrl = `${GRAPH_ROOT}/me/todo/lists/${encodedListId}/tasks`;
    const filteredUrl = `${tasksUrl}?$filter=status%20ne%20'completed'`;

    let tasks: TodoTask[];
    try {
      tasks = await this.getAll(filteredUrl, parseTodoTask);
    } catch (error: unknown) {
      if (!(error instanceof GraphApiError) || error.status !== 400) {
        throw error;
      }
      tasks = await this.getAll(tasksUrl, parseTodoTask);
    }
    return tasks.filter((task) => task.status !== "completed");
  }

  public async listOpenChecklistItems(listId: string, taskId: string): Promise<ChecklistItem[]> {
    const items = await this.getAll(`${getTaskUrl(listId, taskId)}/checklistItems`, parseChecklistItem);
    return items.filter((item) => !item.isChecked);
  }

  public async listAttachments(listId: string, taskId: string): Promise<TaskAttachment[]> {
    return this.getAll(`${getTaskUrl(listId, taskId)}/attachments`, parseTaskAttachment);
  }

  public async downloadAttachment(
    listId: string,
    taskId: string,
    attachmentId: string
  ): Promise<ArrayBuffer> {
    const url = `${getTaskUrl(listId, taskId)}/attachments/${encodeURIComponent(attachmentId)}/$value`;
    const response = await this.request(url, await this.auth.getAccessToken(), "*/*");
    return response.arrayBuffer;
  }

  private async getAll<T>(initialUrl: string, parser: ItemParser<T>): Promise<T[]> {
    const accessToken = await this.auth.getAccessToken();
    const result: T[] = [];
    let nextUrl: string | undefined = initialUrl;

    while (nextUrl) {
      const response = await this.request(nextUrl, accessToken, "application/json");
      const page = parseGraphPage(response.text, parser);
      result.push(...page.value);
      nextUrl = page.nextLink;
    }
    return result;
  }

  private async request(url: string, accessToken: string, accept: string): Promise<RequestUrlResponse> {
    const response = await requestUrl({
      url,
      method: "GET",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: accept
      },
      throw: false
    });
    if (response.status < 200 || response.status >= 300) {
      throw new GraphApiError(
        `Microsoft Graph antwortete mit HTTP ${response.status}: ${response.text.slice(0, 500)}`,
        response.status,
        readErrorCode(response.text)
      );
    }
    return response;
  }
}
