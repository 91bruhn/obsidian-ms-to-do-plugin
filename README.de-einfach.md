# Microsoft To Do Importer

Dieses Dokument ist eine Kopie der [README.md](README.md) in vereinfachtem Deutsch. Der Text folgt ähnlichen Regeln wie ASD-STE100: kurze Sätze, aktive Verben und feste Begriffe.

Dieses Plugin läuft in Obsidian Desktop. Es importiert offene Aufgaben aus Microsoft To Do in einen Obsidian-Vault. Das Plugin erstellt für jede Aufgabe eine Markdown-Note. Es erstellt für jede To-Do-Liste einen Ordner.

Das Plugin erkennt jede importierte Aufgabe an ihrer Microsoft-Graph-ID. Wenn du eine Aufgabe erneut importierst, aktualisiert das Plugin die Note. Es überschreibt deine eigenen Texte nicht.

> Das Plugin benutzt die REST-API von Microsoft Graph. Microsoft Graph ist keine GraphQL-API. Du brauchst keinen API-Key und kein Client Secret. Das Plugin benutzt die öffentliche Client-ID einer App-Registrierung in Microsoft Entra.

## Begriffe

| Begriff | Bedeutung |
| --- | --- |
| Aufgabe | Ein Eintrag in einer Liste von Microsoft To Do. |
| Teilaufgabe | Ein Checklistenpunkt in einer Aufgabe. |
| Notiz | Der Text im Notizfeld einer Aufgabe in Microsoft To Do. |
| Note | Eine Markdown-Datei in Obsidian. |
| Property | Ein YAML-Wert am Anfang einer Note. |
| Markierter Bereich | Der Teil einer Note zwischen den Markierungen `ms-todo:start` und `ms-todo:end`. |

## Voraussetzungen

- Obsidian Desktop 1.11.4 oder neuer
- Node.js (nur für die Entwicklung)
- Ein persönliches Microsoft-Konto
- Eine eigene App-Registrierung in Microsoft Entra

## App in Microsoft Entra registrieren

1. Öffne das [Microsoft Entra Admin Center](https://entra.microsoft.com/).
2. Öffne **App registrations** und erstelle eine neue Registrierung.
3. Wähle den Kontotyp **Personal Microsoft accounts only** (nur persönliche Microsoft-Konten).
4. Notiere die **Application (client) ID**. Du brauchst die Directory-/Tenant-ID nicht.
5. Öffne **API permissions → Microsoft Graph → Delegated permissions**.
6. Füge nur die Berechtigung `Tasks.Read` hinzu.
7. Wenn Entra es erlaubt, kannst du `User.Read` entfernen.
8. Öffne **Authentication → Advanced settings**.
9. Aktiviere **Allow public client flows**.
10. Erstelle keinen Redirect-URI. Erstelle kein Client Secret.

Das Plugin benutzt den Device-Code-Flow mit dem Microsoft-Tenant `consumers`. Beim Verbinden zeigt das Plugin einen Code und die Microsoft-Anmeldeseite. Das Plugin speichert den MSAL-Token-Cache im SecretStorage des Obsidian-Vaults.

Diese Version funktioniert nur mit persönlichen Microsoft-Konten. Sie funktioniert nicht mit Geschäftskonten oder Schulkonten.

## Plugin für die Entwicklung installieren

1. Installiere die Pakete und baue das Plugin:

   ```powershell
   npm.cmd install
   npm.cmd run build
   ```

2. Kopiere diesen Ordner an den folgenden Pfad. Du kannst dort auch einen Link auf diesen Ordner erstellen.

   ```text
   <Vault>/.obsidian/plugins/microsoft-todo-importer
   ```

3. Öffne in Obsidian **Community plugins** und aktiviere das Plugin.

Für eine manuelle Installation brauchst du nur die Dateien `manifest.json`, `main.js` und `styles.css`.

## Plugin einrichten und benutzen

### Plugin mit Microsoft To Do verbinden

1. Öffne die Plugin-Einstellungen.
2. Trage die Application-/Client-ID ein.
3. Lege das **Ablageverzeichnis** fest. Der Standard ist `Microsoft To Do`.
4. Klicke auf **Verbinden**.
5. Öffne die Microsoft-Seite, die das Plugin zeigt.
6. Gib den Code auf dieser Seite ein.

### Aufgaben importieren

1. Klicke auf das Listen-Symbol im Ribbon. Du kannst auch den Command **Microsoft To Do importieren** benutzen.
2. Wähle ganze Listen oder einzelne offene Aufgaben.
3. Starte den Import.

Im Import-Dialog kannst du suchen. Ein Feld findet Listen nach ihrem Namen. Das andere Feld findet Aufgaben nach ihrem Titel. Du kannst beide Felder zusammen benutzen.

Wenn du nach Aufgaben suchst, wählt das Kästchen einer Liste nur die sichtbaren Aufgaben aus. Ausgewählte Aufgaben bleiben ausgewählt, auch wenn die Suche sie ausblendet.

Dies ist ein Beispiel für die Ordnerstruktur:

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

In diesem Beispiel ist `Links.md` eine URL-Liste. Lies dazu [Einstellungen pro Liste](#einstellungen-pro-liste).

## Inhalt einer Note

Dies ist ein Beispiel für eine Note:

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

### Aufgaben und Teilaufgaben

- Das Plugin zeigt und importiert keine erledigten Aufgaben.
- Das Plugin zeigt und importiert keine erledigten Teilaufgaben.
- Das Plugin schreibt Teilaufgaben als Aufzählungspunkte. Du kannst in den Einstellungen Checkboxen wählen.
- Ein Haken in der Note ändert die Teilaufgabe in Microsoft To Do nicht. Wenn die Teilaufgabe dort offen ist, entfernt der nächste Import den Haken.
- Manchmal verweigert Microsoft den Zugriff auf Teilaufgaben oder Anhänge einer Aufgabe. Dann legt das Plugin eine neue Note ohne sie an und zeigt einen Hinweis. Eine bestehende Note ändert das Plugin dann nicht.

### Properties

- Wenn eine Aufgabe in Microsoft To Do wichtig ist, hat `priority` den Wert `high`. Bei allen anderen Aufgaben ist der Wert `low`.
- `date_created` nennt Datum und Uhrzeit, zu der die Aufgabe erstellt wurde. Die Property benutzt die lokale Zeit des Rechners.
- Wenn `date_created` den Typ „Datum & Uhrzeit“ hat, zeigt Obsidian Datum und Uhrzeit. Ein Beispiel ist `25.12.2026 11:25`.

### Markierungen

Das Plugin schreibt die Markierungen nur, wenn die Aufgabe mindestens eines dieser Elemente hat:

- Teilaufgaben
- Eine Notiz
- Eine URL im Titel
- Einen Titel mit mehr als 160 Zeichen
- Anhänge

### Titel und URLs

- Der Titel der Aufgabe wird zum Dateinamen.
- Das Plugin ersetzt Zeichen, die in Dateinamen verboten sind. Es ersetzt auch Zeichen, die Obsidian-Links stören (`#`, `^`, `[`, `]`).
- Wenn der Titel nur aus einer URL besteht, beginnt der Dateiname mit `URL - `. Ein Beispiel ist `URL - example.com-artikel`. Windows erlaubt keinen Doppelpunkt in Dateinamen.
- Das Plugin schreibt die vollständigen URLs aus dem Titel unter `## Notizen`. Es setzt keinen Aufzählungspunkt davor.
- Ein Dateiname hat höchstens 160 Zeichen. Wenn der Titel länger ist, schreibt das Plugin den ganzen Titel unter `## Notizen`.

### Anhänge

- Obsidian hat unter **Dateien & Links** eine Einstellung für den Speicherort von Anhängen. Das Plugin benutzt diesen Speicherort.
- Das Plugin legt die Anhänge dort in den Unterordner `__Attachements`. Du kannst den Namen des Unterordners ändern. Wenn das Feld leer ist, benutzt das Plugin keinen Unterordner.
- Im Standard bekommt ein Anhang den Namen der Note. Bei mehreren Anhängen sind die Namen `Note_1.jpg`, `Note_2.jpg` und so weiter.
- Der Link zeigt den originalen Dateinamen. Du kannst auch einstellen, dass die Dateien ihren originalen Namen behalten.
- Das Plugin bettet Bilder ein. Es verlinkt alle anderen Dateien.
- Der Kommentar hinter dem Link kennzeichnet einen importierten Anhang. Deshalb lädt das Plugin den Anhang nicht noch einmal.
- Du kannst Anhänge in Obsidian umbenennen und verschieben.
- Das Plugin löscht und verschiebt keine Anhänge. Wenn ein neuer Titel den Namen einer Note ändert, behalten die Anhänge ihren Namen.

## Einstellungen pro Liste

1. Öffne die Plugin-Einstellungen.
2. Klicke auf **Listen laden**.
3. Klappe die gewünschte Liste auf.

### Eigene Properties

Im Feld **Properties** gibst du YAML-Properties für jede Note der Liste ein. Du kannst zum Beispiel auf ein Projekt verweisen.

- Setze Links in Anführungszeichen.
- In neuen Notes ersetzen deine Werte für `status` und `tags` die Standardwerte.
- Beim erneuten Import ergänzt das Plugin nur Properties, die in der Note fehlen.

```yaml
type: note
areas:
  - "[[Mein Projekt]]"
```

### Nur URLs sammeln

Die Einstellung **Nur URLs sammeln** sammelt die URLs einer Liste in einer Note. Das Plugin liest die URLs aus den Titeln der Aufgaben. Die Note hat den Namen der Liste.

- Das Plugin fügt keine URL hinzu, die schon in der Note steht.
- Wenn ein Titel keine URL enthält, importiert das Plugin die Aufgabe nicht. Das Ergebnis des Imports nennt diese Aufgaben.
- In diesem Modus importiert das Plugin keine Notizen, Teilaufgaben oder Anhänge.
- Du kannst die Note ergänzen, umbenennen und verschieben.
- Wenn du eine URL aus der Note löschst, kann sie wiederkommen. Das passiert, wenn die Aufgabe offen ist und du sie erneut importierst.

## Aufgabe erneut importieren

Die Tabelle zeigt, was beim erneuten Import mit jedem Teil der Note passiert.

| Teil der Note | Ergebnis |
| --- | --- |
| Markierter Bereich | Das Plugin ersetzt den Text durch den aktuellen Stand aus Microsoft To Do. |
| `ms-todo-list-id` und `priority` | Das Plugin aktualisiert die Werte aus Microsoft To Do. |
| `date_created` und Properties der Liste | Das Plugin ergänzt sie nur, wenn sie fehlen. Es benennt `dateCreated` aus älteren Versionen um. |
| Alle anderen Properties, zum Beispiel `status`, `tags` und eigene | Das Plugin ändert sie nicht. |
| Text außerhalb des markierten Bereichs | Das Plugin ändert ihn nicht. |
| Dateiname und Ordner | Das Plugin passt sie an den Titel der Aufgabe und an die Liste an. |

**VORSICHT: Schreibe eigene Texte vor oder hinter den markierten Bereich. Das Plugin ersetzt den gesamten Text im markierten Bereich.**

Wenn nur eine der zwei Markierungen vorhanden ist oder eine Markierung doppelt vorkommt, meldet das Plugin einen Fehler. Es ändert die Note dann nicht.

Notes aus älteren Versionen haben keine Markierungen. Das Plugin macht dann einen dieser Schritte:

- Wenn du den importierten Text nicht geändert hast, ersetzt das Plugin ihn durch den markierten Bereich.
- Wenn du den importierten Text geändert hast, fügt das Plugin den markierten Bereich oben ein. Es behält den alten Text darunter. Deshalb kann derselbe Text doppelt in der Note stehen. Das passiert nur einmal.

## Einschränkungen

- Microsoft To Do kann Gruppen von Listen zeigen. Das dokumentierte Modell von Microsoft Graph v1.0 enthält diese Gruppen nicht. Deshalb speichert das Plugin alle Listen direkt im Ablageverzeichnis. Es schreibt keine Property `ms-todo-group-id`.
- Wenn Microsoft To Do eine Aufgabe in eine andere Liste verschiebt, kann sich ihre ID ändern. Graph kann die Aufgabe dann nicht zuverlässig ihrer Note zuordnen. Deshalb kann eine neue Note entstehen.
- Wenn zwei Dateien oder zwei Listen gleich heißen, ergänzt das Plugin einen kurzen Hash im Namen. Dieser Hash bleibt gleich.
- Version 1 synchronisiert nicht automatisch im Hintergrund.
- Version 1 schreibt keine Änderungen zurück zu Microsoft To Do.

## Datenschutz

Das Plugin verbindet sich nur mit den Microsoft-Anmeldeendpunkten und mit `graph.microsoft.com`. Es liest mit der Berechtigung `Tasks.Read` Listen, Aufgaben, Teilaufgaben und Anhänge.

Das Plugin enthält keine Telemetrie und keine Werbung. Es sendet keine Daten an andere Stellen.

## Entwicklung

Prüfe den Code und baue das Plugin mit diesen Befehlen:

```powershell
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
```

Der produktive Build erzeugt die Datei `main.js`. Diese Datei ist nicht im Repository.
