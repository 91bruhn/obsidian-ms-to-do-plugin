# Microsoft To Do Importer

Dieses Desktop-Plugin importiert offene Aufgaben aus Microsoft To Do als eigenständige Markdown-Notes in einen Obsidian-Vault. Jede To-Do-Liste erhält einen eigenen Ordner. Bereits importierte Aufgaben werden über ihre Microsoft-Graph-ID erkannt und beim erneuten Import aktualisiert, ohne eigene Ergänzungen zu überschreiben.

> Microsoft To Do wird über die REST-API von Microsoft Graph angebunden. Microsoft Graph ist keine GraphQL-API. Für die Anmeldung wird kein API-Key und kein Client Secret benötigt, sondern die öffentliche Client-ID einer Microsoft-Entra-App-Registrierung.

## Voraussetzungen

- Obsidian Desktop 1.11.4 oder neuer
- Node.js für die Entwicklung
- Ein persönliches Microsoft-Konto
- Eine eigene App-Registrierung in Microsoft Entra

## Entra-App registrieren

1. Öffne das [Microsoft Entra Admin Center](https://entra.microsoft.com/) und erstelle unter **App registrations** eine neue Registrierung.
2. Wähle als unterstützten Kontotyp **Personal Microsoft accounts only** (nur persönliche Microsoft-Konten).
3. Notiere die **Application (client) ID**. Die Directory-/Tenant-ID wird nicht benötigt.
4. Füge unter **API permissions → Microsoft Graph → Delegated permissions** ausschließlich `Tasks.Read` hinzu. `User.Read` kann entfernt werden, sofern Entra dies für deine Registrierung erlaubt.
5. Aktiviere unter **Authentication → Advanced settings** die Option **Allow public client flows**.
6. Es wird kein Redirect-URI und insbesondere kein Client Secret angelegt.

Das Plugin verwendet den Device-Code-Flow gegen den Microsoft-Tenant `consumers`. Beim Verbinden zeigt es einen Code und die Microsoft-Anmeldeseite an. Der MSAL-Token-Cache wird im SecretStorage des jeweiligen Obsidian-Vaults abgelegt. Die aktuelle Version unterstützt deshalb persönliche Microsoft-Konten; Geschäfts- und Schulkonten sind noch nicht unterstützt.

## Installation für die Entwicklung

```powershell
npm.cmd install
npm.cmd run build
```

Kopiere oder verlinke anschließend diesen Ordner nach:

```text
<Vault>/.obsidian/plugins/microsoft-todo-importer
```

Für eine manuelle Installation werden `manifest.json`, `main.js` und `styles.css` benötigt. Aktiviere danach das Plugin in Obsidian unter **Community plugins**.

## Einrichtung und Verwendung

1. Öffne die Plugin-Einstellungen.
2. Trage die Application-/Client-ID ein.
3. Lege das Ablageverzeichnis fest; Standard ist `Microsoft To Do`.
4. Klicke auf **Verbinden**, öffne die angezeigte Microsoft-Seite und gib den Code ein.
5. Öffne den Import über das Listen-Symbol im Ribbon oder den Command **Microsoft To Do importieren**.
6. Wähle ganze Listen oder einzelne offene Aufgaben und starte den Import.

Im Import-Dialog lassen sich Listen nach Namen und Aufgaben nach Titel filtern, auch beides zusammen. Ist eine Aufgabensuche aktiv, wählt das Kästchen einer Liste nur die angezeigten Aufgaben aus. Bereits ausgewählte, aber ausgeblendete Aufgaben bleiben ausgewählt.

Die Ordnerstruktur sieht beispielsweise so aus:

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

`Links.md` ist hier eine URL-Liste, siehe [Einstellungen pro Liste](#einstellungen-pro-liste).

## Erzeugtes Markdown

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

- Erledigte Aufgaben und erledigte Checklistenpunkte werden nicht angezeigt oder importiert.
- `priority` ist nur für als wichtig markierte Aufgaben `high`, ansonsten `low`.
- `date_created` ist der Erstellungszeitpunkt der Aufgabe in der lokalen Zeit des Rechners. Obsidian zeigt ihn als Datum und Uhrzeit an, zum Beispiel `25.12.2026 11:25`, wenn die Property den Typ „Datum & Uhrzeit“ hat.
- Die Markierungen erscheinen nur, wenn die Aufgabe Teilaufgaben, eine Notiz, eine URL im Titel, einen sehr langen Titel oder Anhänge enthält.
- Teilaufgaben werden als Aufzählungspunkte übernommen, auf Wunsch als Checkboxen. Dort gesetzte Haken werden beim nächsten Import zurückgesetzt, solange die Teilaufgabe in Microsoft To Do offen ist.
- Verweigert Microsoft den Zugriff auf Teilaufgaben oder Anhänge einer Aufgabe, wird eine neue Note ohne sie angelegt und das Ergebnis weist darauf hin. Eine bestehende Note bleibt in diesem Fall unverändert.

### Titel und URLs

- Der Aufgabentitel wird zum Dateinamen. In Dateinamen verbotene Zeichen und Zeichen, die Obsidian-Links stören (`#`, `^`, `[`, `]`), werden ersetzt.
- Besteht der Titel nur aus einer URL, heißt die Note zum Beispiel `URL - example.com-artikel`. Ein Doppelpunkt ist in Windows-Dateinamen nicht erlaubt.
- URLs aus dem Titel stehen vollständig und ohne Aufzählungspunkt unter `## Notizen`.
- Dateinamen werden auf 160 Zeichen gekürzt. Ist der Titel länger, steht er vollständig unter `## Notizen`.

### Anhänge

- Anhänge landen am Speicherort aus den Obsidian-Einstellungen unter **Dateien & Links**, dort im Unterordner `__Attachements`. Der Name ist einstellbar; ein leeres Feld bedeutet keinen Unterordner.
- Standardmäßig heißen sie wie die Note, bei mehreren Anhängen `Note_1.jpg`, `Note_2.jpg` und so weiter. Der Link zeigt den originalen Namen. Alternativ behalten die Dateien ihren originalen Namen.
- Bilder werden eingebettet, andere Dateien verlinkt.
- Der Kommentar hinter dem Link kennzeichnet bereits importierte Anhänge, damit sie nicht erneut geladen werden. Umbenennen und Verschieben in Obsidian ist möglich.
- Das Plugin löscht oder verschiebt keine Anhänge. Wird eine Note durch einen neuen Titel umbenannt, behalten vorhandene Anhänge ihren Namen.

### Einstellungen pro Liste

Klicke in den Plugin-Einstellungen auf **Listen laden** und klappe die gewünschte Liste auf.

- **Properties:** YAML, das jede Note der Liste erhält, zum Beispiel die Referenz auf ein Projekt. Links brauchen Anführungszeichen. `status` und `tags` ersetzen bei neuen Notes die Standardwerte. Bestehende Notes erhalten beim erneuten Import nur Properties, die ihnen noch fehlen.
- **Nur URLs sammeln:** Alle URLs aus den Aufgabentiteln landen in einer Note mit dem Namen der Liste. Bereits enthaltene URLs werden übersprungen. Aufgaben ohne URL im Titel werden nicht importiert und im Ergebnis genannt; Notizen, Teilaufgaben und Anhänge werden in diesem Modus nicht übernommen. Die Note darf ergänzt, umbenannt und verschoben werden. Eine gelöschte URL kommt wieder, solange ihre Aufgabe offen ist und erneut importiert wird.

```yaml
type: note
areas:
  - "[[Mein Projekt]]"
```

### Erneuter Import

| Teil der Note | Verhalten |
| --- | --- |
| Text zwischen `ms-todo:start` und `ms-todo:end` | Wird durch den aktuellen Stand aus Microsoft To Do ersetzt. |
| `ms-todo-list-id` und `priority` | Werden aus Microsoft To Do aktualisiert. |
| `date_created` und Properties der Liste | Werden nur ergänzt, wenn sie fehlen. `dateCreated` aus älteren Versionen wird umbenannt. |
| Alle anderen Properties, z. B. `status`, `tags` und eigene | Bleiben unverändert. |
| Text außerhalb der Markierungen | Bleibt unverändert. |
| Dateiname und Ordner | Werden an Aufgabentitel und Liste angepasst. |

- Eigene Notizen gehören deshalb vor oder hinter den markierten Bereich.
- Sind die Markierungen unvollständig oder doppelt, meldet das Plugin einen Fehler und ändert die Note nicht.
- Notes aus älteren Versionen haben noch keine Markierungen. Ist der importierte Text darin unverändert, wird er übernommen. Andernfalls fügt das Plugin den markierten Bereich oben ein und behält den bisherigen Text darunter; Inhalte können dann einmalig doppelt vorkommen.

## Einschränkungen

- Die in der Microsoft-To-Do-Oberfläche sichtbaren Listengruppen sind im dokumentierten Microsoft-Graph-v1.0-Modell nicht verfügbar. Listen werden deshalb direkt unter dem Ablageverzeichnis gespeichert; ein `ms-todo-group-id`-Property wird nicht erzeugt.
- Die ID einer Aufgabe kann sich ändern, wenn Microsoft To Do sie in eine andere Liste verschiebt. In diesem Fall kann Graph die neue Aufgabe nicht zuverlässig der bereits importierten Note zuordnen und es kann eine neue Note entstehen.
- Gleichnamige Dateien oder Listen erhalten nur bei einer Kollision einen kurzen, stabilen Hash-Zusatz.
- Version 1 bietet keine automatische Hintergrundsynchronisation und schreibt keine Änderungen zurück zu Microsoft To Do.

## Datenschutz

Das Plugin verbindet sich ausschließlich mit den Microsoft-Anmeldeendpunkten und `graph.microsoft.com`. Es liest mit `Tasks.Read` To-Do-Listen, Aufgaben, Checklistenpunkte und Anhänge. Es enthält keine Telemetrie, Werbung oder sonstige Datenübertragung.

## Entwicklung

```powershell
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
```

Der produktive Build erzeugt `main.js`. Diese Datei wird nicht im Repository versioniert.
