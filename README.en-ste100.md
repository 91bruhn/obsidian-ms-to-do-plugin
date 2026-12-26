# Microsoft To Do Importer

This document is a copy of [README.md](README.md) in simplified English. The text uses the rules of ASD-STE100.

This plugin operates in Obsidian Desktop. It imports open tasks from Microsoft To Do into an Obsidian vault. The plugin makes one Markdown note for each task. It makes one folder for each To Do list.

The plugin identifies each imported task by its Microsoft Graph ID. When you import a task again, the plugin updates the note. It does not overwrite the text that you added.

> The plugin uses the REST API of Microsoft Graph. Microsoft Graph is not a GraphQL API. An API key and a client secret are not necessary. The plugin uses the public client ID of an app registration in Microsoft Entra.

## Terms

| Term | Meaning |
| --- | --- |
| Task | An item in a Microsoft To Do list. |
| Subtask | A checklist item in a task. |
| Task text | The text in the note field of a task in Microsoft To Do. |
| Note | A Markdown file in Obsidian. |
| Property | A YAML value at the start of a note. |
| Managed area | The part of a note between the markers `ms-todo:start` and `ms-todo:end`. |

The user interface of the plugin is in German. This document gives the German labels in **bold** and the English meaning in parentheses.

## Necessary items

- Obsidian Desktop 1.11.4 or a newer version
- Node.js (only for development)
- A personal Microsoft account
- Your app registration in Microsoft Entra

## Register the app in Microsoft Entra

1. Open the [Microsoft Entra Admin Center](https://entra.microsoft.com/).
2. Open **App registrations** and make a new registration.
3. Set the account type to **Personal Microsoft accounts only**.
4. Record the **Application (client) ID**. The directory (tenant) ID is not necessary.
5. Open **API permissions → Microsoft Graph → Delegated permissions**.
6. Add only the permission `Tasks.Read`.
7. If Entra lets you remove `User.Read`, you can remove it.
8. Open **Authentication → Advanced settings**.
9. Set **Allow public client flows** to on.
10. Do not make a redirect URI. Do not make a client secret.

The plugin uses the device code flow with the Microsoft tenant `consumers`. During the connection procedure, the plugin shows a code and the Microsoft sign-in page. The plugin keeps the MSAL token cache in the SecretStorage of the Obsidian vault.

You can use this version only with personal Microsoft accounts. You cannot use work accounts or school accounts.

## Install the plugin for development

1. Install the packages and build the plugin:

   ```powershell
   npm.cmd install
   npm.cmd run build
   ```

2. Copy this folder to the path that follows. As an alternative, make a link to this folder at that path.

   ```text
   <Vault>/.obsidian/plugins/microsoft-todo-importer
   ```

3. In Obsidian, open **Community plugins** and enable the plugin.

For a manual installation, only the files `manifest.json`, `main.js`, and `styles.css` are necessary.

## Set up and use the plugin

### Connect the plugin to Microsoft To Do

1. Open the plugin settings.
2. Enter the application (client) ID.
3. Set the storage folder in **Ablageverzeichnis** (storage folder). The default folder is `Microsoft To Do`.
4. Click **Verbinden** (connect).
5. Open the Microsoft page that the plugin shows.
6. Enter the code on that page.

### Import tasks

1. Click the list icon in the ribbon. As an alternative, use the command **Microsoft To Do importieren** (import Microsoft To Do).
2. Select full lists or single open tasks.
3. Start the import.

You can search in the import window. One field finds lists by name. The other field finds tasks by title. You can use the two fields together.

If you search for tasks, the checkbox of a list selects only the tasks that you see. Selected tasks that the search hides stay selected.

This is an example of the folder structure:

```text
Microsoft To Do/
  Arbeit/
    Angebot vorbereiten.md
  Privat/
    Fahrrad reparieren.md
    __Attachements/
      Fahrrad reparieren.jpg
  Links.md
```

In this example, `Links.md` is a URL list. Refer to [Settings for each list](#settings-for-each-list).

## Contents of a note

This is an example of a note. The plugin writes the headings in German: `Teilaufgaben` (subtasks), `Notizen` (task text), and `Anhänge` (attachments).

```markdown
---
ms-todo-task-id: "<Graph-Task-ID>"
ms-todo-list-id: "<Graph-Listen-ID>"
date_created: 2026-07-09T04:07:52
priority: high
status: none
tags:
  - ms-todo
  - task
---

<!-- ms-todo:start (Inhalt wird beim Import ersetzt) -->

## Teilaufgaben

- Offener Checklistenpunkt

## Notizen

Inhalt der Microsoft-To-Do-Notiz

## Anhänge

![[Angebot vorbereiten.jpg|IMG_1234.jpg]] <!-- ms-todo-attachment: 0abc123 -->

<!-- ms-todo:end -->
```

### Tasks and subtasks

- The plugin does not show or import completed tasks.
- The plugin does not show or import completed subtasks.
- The plugin writes subtasks as a bullet list. You can set the plugin to write them as checkboxes.
- If you select a checkbox in the note, the subtask in Microsoft To Do does not change. If the subtask is open there, the next import clears the checkbox.
- If Microsoft does not permit access to the subtasks or attachments of a task, the plugin makes a new note without them and shows a message. It does not change a note that is already there.

### Properties

- If a task is important in Microsoft To Do, the value of `priority` is `high`. For all other tasks, the value is `low`.
- The property `date_created` gives the date and time when the task was made. It uses the local time of the computer.
- If `date_created` has the type "Date & time", Obsidian shows a date and a time. An example is `25.12.2026 11:25`.

### Markers

The plugin writes the markers only if the task has one or more of these items:

- Subtasks
- Task text
- A URL in the title
- A title with more than 160 characters
- Attachments

### Titles and URLs

- The task title becomes the file name.
- The plugin replaces characters that are not permitted in file names. It also replaces characters that cause problems in Obsidian links (`#`, `^`, `[`, `]`).
- If the title is only a URL, the file name starts with `URL - `. An example is `URL - example.com-artikel`. Windows does not permit a colon in file names.
- The plugin writes the full URLs from the title below `## Notizen`. It does not put a bullet before them.
- A file name has a maximum of 160 characters. If the title is longer, the plugin writes the full title below `## Notizen`.

### Attachments

- Obsidian has a setting for the attachment location in **Files & Links**. The plugin uses this location.
- The plugin puts the attachments in the subfolder `__Attachements` of this location. You can change the name of the subfolder. If the field is empty, the plugin does not use a subfolder.
- By default, an attachment gets the name of the note. If there is more than one attachment, the names are `Note_1.jpg`, `Note_2.jpg`, and so on.
- The link shows the initial file name. You can also set the plugin to keep the initial file names.
- The plugin embeds images. It makes links to all other files.
- The comment after the link identifies an imported attachment. Thus, the plugin does not download the attachment again.
- You can rename and move attachments in Obsidian.
- The plugin does not delete or move attachments. If a new title changes the name of a note, the names of its attachments do not change.

## Settings for each list

1. Open the plugin settings.
2. Click **Listen laden** (load lists).
3. Expand the applicable list.

### Properties

Use the field **Properties** to add YAML properties to each note of the list. For example, you can add a reference to a project.

- Put links in quotation marks.
- In new notes, your values for `status` and `tags` replace the default values.
- When you import a task again, the plugin adds only the properties that are not in the note.

```yaml
type: note
areas:
  - "[[Mein Projekt]]"
```

### Collect only URLs

Use the setting **Nur URLs sammeln** (collect only URLs) to collect the URLs of a list in one note. The plugin gets the URLs from the task titles. The note has the name of the list.

- The plugin does not add a URL that is already in the note.
- If a task title has no URL, the plugin does not import the task. The import result shows these tasks.
- In this mode, the plugin does not import task text, subtasks, or attachments.
- You can add text to the note. You can also rename and move the note.
- If you delete a URL from the note, the URL can come back. This occurs when the task is open and you import it again.

## Import a task again

This table shows what occurs to each part of a note when you import its task again.

| Part of the note | Result |
| --- | --- |
| Managed area | The plugin replaces the text with the current data from Microsoft To Do. |
| `ms-todo-list-id` and `priority` | The plugin updates the values from Microsoft To Do. |
| `date_created` and the properties of the list | The plugin adds them only if they are not in the note. It renames `dateCreated` from older versions. |
| All other properties, for example `status`, `tags`, and your properties | The plugin does not change them. |
| Text out of the managed area | The plugin does not change it. |
| File name and folder | The plugin changes them to agree with the task title and the list. |

**CAUTION: Write your text before or after the managed area. The plugin replaces all text in the managed area.**

If the note has only one of the two markers, or if a marker occurs two times, the plugin shows an error. It does not change the note.

Notes from older versions do not have markers. The plugin does one of these steps:

- If you did not change the imported text, the plugin replaces it with the managed area.
- If you changed the imported text, the plugin adds the managed area at the top. It keeps the old text below this area. Thus, the same text can be in the note two times. This occurs only one time.

## Limits

- Microsoft To Do can show groups of lists. The documented Microsoft Graph v1.0 model does not include these groups. Thus, the plugin puts all lists directly in the storage folder. It does not write a property `ms-todo-group-id`.
- If Microsoft To Do moves a task to a different list, the task ID can change. Then, Graph cannot reliably connect the task to its note. As a result, the plugin can make a new note.
- If two files or two lists have the same name, the plugin adds a short hash to the name. This hash does not change.
- Version 1 does not synchronize automatically in the background.
- Version 1 does not write changes to Microsoft To Do.

## Data protection

The plugin connects only to the Microsoft sign-in endpoints and to `graph.microsoft.com`. With the permission `Tasks.Read`, it reads lists, tasks, subtasks, and attachments.

The plugin does not contain telemetry or advertisements. It does not send data to other locations.

## Development

Use these commands to do a check of the code and to build the plugin:

```powershell
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
```

The production build makes the file `main.js`. This file is not in the repository.
