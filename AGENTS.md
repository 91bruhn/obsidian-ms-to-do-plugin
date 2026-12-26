# AGENTS.md

## Project purpose

This repository contains the desktop-only Obsidian plugin **Microsoft To Do Importer**. It reads open Microsoft To Do tasks through Microsoft Graph and imports each task as a Markdown note. Lists can also be configured to collect the URLs of their task titles in a single note.

## Architecture

- `src/auth.ts`: delegated Microsoft authentication and secure MSAL cache persistence.
- `src/graph-client.ts`: typed Microsoft Graph REST access and response validation.
- `src/importer.ts`: Vault indexing, folder/file decisions, create/update behavior.
- `src/markdown.ts`: deterministic Markdown and YAML generation.
- `src/note-merge.ts`: merges Microsoft data into an existing note without touching user content.
- `src/url-utils.ts` and `src/path-utils.ts`: URL detection and file names.
- `src/url-list.ts`: content of notes that only collect URLs.
- `src/attachments.ts` and `src/attachment-format.ts`: attachment download, file names, and links.
- `src/list-properties.ts`: validation of the YAML properties configured per list.
- `src/settings-data.ts`: settings model, defaults, and parsing.
- `src/import-modal.ts` and `src/settings.ts`: German user interface.
- `src/list-filter.ts`: list and task search of the import dialog, including match positions.
- `src/main.ts`: plugin lifecycle and dependency wiring only.

Keep business logic out of UI classes. Prefer small pure functions where possible.

## Development commands

On Windows use `npm.cmd` if the PowerShell execution policy blocks `npm.ps1`.

- `npm.cmd install`
- `npm.cmd run dev`
- `npm.cmd run build`
- `npm.cmd run typecheck`
- `npm.cmd run lint`
- `npm.cmd test`

## Coding rules

- TypeScript must remain in strict mode.
- Never introduce explicit `any`, `as any`, unchecked JSON casts, or implicit global state.
- Treat network JSON as `unknown` and validate it with type guards.
- Use the Obsidian Vault and FileManager APIs instead of direct filesystem access.
- Use `requestUrl` for Graph HTTP requests.
- Keep all plugin CSS under the `ms-todo-importer` class namespace.
- UI and user-facing documentation are German; identifiers and source comments are English.

## Security and data handling

- Never add a client secret. This is a public-client OAuth application.
- Request read-only `Tasks.Read` access only.
- Store the MSAL token cache in Obsidian SecretStorage, never in plugin `data.json`.
- Never overwrite user content on re-import: only `ms-todo-list-id`, `priority`, and the text between the `ms-todo:start` and `ms-todo:end` markers are managed by the plugin. Missing properties (`date_created` and the configured list properties) may be added, and `dateCreated` of older versions may be renamed; existing values stay. URL list notes are append-only. Never delete or overwrite attachment files. If these parts cannot be identified, report an error and leave the note unchanged.
- Do not add telemetry or send task data anywhere except Microsoft Graph.

## Testing expectations

Every change must keep typecheck, lint, tests, and the production build green. Add tests for changes to Graph parsing, filtering, list search, paths, collision behavior, YAML, Markdown, note merging, attachments, URL lists, settings parsing, and create/update decisions.
