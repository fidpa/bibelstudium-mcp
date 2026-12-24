---
type: how-to
status: active
last_updated: 2026-08-22
related_docs:
  - path: ../README.md
    description: Einrichtung, Voraussetzungen, Schnellstart
  - path: BEISPIELE.md
    description: Aufrufe, die zeigen, wie die Werkzeuge gemeint sind
---

# Fehlerbehebung

Alle Fehlerbilder unten sind reproduziert, nicht vermutet. Die Meldungen des
Servers gehen nach **stderr** (stdout gehört dem JSON-RPC-Protokoll), im
MCP-Client stehen sie im Server-Log.

## Serverstart

### `No Bible database at …`

```
No Bible database at …/data/bible.db: SQLiteError: unable to open database file
```

**Ursache**: Es gibt noch keine Datenbank. Das Repository liefert bewusst keine
mit (siehe README § Bekannte Grenzen).

**Behebung**: Den Datenaufbau aus dem Schnellstart durchlaufen lassen, beginnend
mit `bun run download`.

### `Die Bibeldatenbank ist beschädigt und lässt sich nicht lesen`

**Ursache**: Die Datei existiert, ist aber keine lesbare SQLite-Datenbank, etwa
nach einem Plattenfehler oder einer abgebrochenen Kopie.

**Behebung**: Neu aufbauen, über `bible_setup` oder mit dem Schalter `--setup`.
Beide benennen die beschädigte Datei in `bible.db.beschaedigt-<Zeit>` um und
beginnen leer. Die einzelnen `download`-Skripte tun das nicht; wer sie benutzt,
verschiebt die Datei vorher selbst.

### `Die Bibeldatenbank ist vorhanden, lässt sich aber nicht öffnen`

**Ursache**: Meist fehlende Zugriffsrechte auf die Datei oder ihr Verzeichnis.

**Behebung**: Rechte prüfen (`ls -l` auf den Pfad in der Startmeldung). Der Aufbau
lehnt in diesem Fall ab, weil die Datei in Ordnung sein kann.

### `Der Datenbank fehlen Tabellen (…)`

**Ursache**: Die Datei existiert, enthält aber nicht die Grundtabellen, typisch
nach einem abgebrochenen ersten Durchlauf oder wenn eine leere Datei angelegt
wurde.

**Behebung**: `bun run download` erneut ausführen. Das Skript baut die
Übersetzungen vollständig neu auf; bereits vorhandene Zusatzdaten (Grundtext,
Lexika, Querverweise) bleiben erhalten.

### `The verses table has no 'translation' column (old database layout)`

**Ursache**: Eine Datenbank aus einer Fassung vor der Mehr-Übersetzungs-Umstellung.

**Behebung**: `bun run download` ausführen. Die Migration greift automatisch und
lädt die Verse neu.

### Server startet, aber ein Werkzeug meldet fehlende Daten

| Meldung | Fehlendes Skript |
|---------|------------------|
| `Urtext-Daten nicht geladen…` | `bun run download:byz` (bzw. `download:sblgnt`, `download:tr`, `download:heb`) |
| `Volltext-Index nicht gebaut…` | `bun run build:fts` |
| `Mindestens zwei NT-Editionen nötig…` | mindestens zwei von `download:byz` / `download:sblgnt` / `download:tr` |

Über stdio holt auch `bible_setup` nach, was fehlt, bis auf den Volltext-Index;
dafür braucht es weder Bun noch das Repository.

Der Server startet absichtlich auch mit unvollständigen Daten. Alles, wofür
Daten vorhanden sind, funktioniert; die übrigen Werkzeuge melden gezielt, welches
Skript fehlt.

### `Keine Urtext-Daten für Lukas 17,36 (Texttyp tr)`, obwohl `download:tr` lief

Kein Datenfehler. Die TR-Quelle führt an 261 Stellen zwei Lesarten, Stephanus
1550 und Scrivener 1894; geladen ist Stephanus (Begründung in
`docs/ENTSCHEIDUNGEN.md`, „Der TR-Import liest die erste von zwei Lesarten").
Lk 17,36 und der zweite Teil von 1Joh 2,23 stehen nur bei Scrivener und fehlen
deshalb in der Edition `tr`; `bible_compare` findet für Lk 17,36 in keiner der
drei griechischen Editionen Text und meldet dasselbe. Die Bezeugung von
STEPBible TAGNT führt den Vers unter `TR`, das ist die Apparatspalte, nicht die
Edition.

## Abrufe ohne `translation` liefern die falsche Ausgabe

Steht auf stderr eine Zeile wie `BIBLE_DEFAULT_TRANSLATION="…" ist in dieser
Datenbank nicht geladen; Voreinstellung bleibt LUT.`, dann läuft der Server mit
einer anderen Vorgabe, als eingestellt war. Er antwortet weiter, aber mit Luther.

Zwei Ursachen: Das Kürzel ist unbekannt (Tippfehler), oder die gewünschte Ausgabe
liegt in dieser Datenbank nicht vor, etwa weil sie nach einem Tausch der Datei
fehlt. Welche Vorgabe tatsächlich gilt, sagt `bible_server_info` im Feld
`voreinstellung`, und welche Ausgaben geladen sind, steht dort daneben. Die
Meldung erscheint **einmal beim Start**; wer sie verpasst hat, fragt das Werkzeug.

### Der Client ruft die Werkzeuge nicht auf

Der Server ist verbunden und die Werkzeuge erscheinen, das Modell antwortet aber
aus dem Gedächtnis statt nachzuschlagen. Gemessen am 25.07.2026 in Claude
Desktop. Bei einer erfundenen Stelle („Schlag mir ‚Hesekiel-Zusatz 1,1' nach")
blieb der Aufruf aus, je sicherer eine Referenz als nicht existent gilt, desto
weniger Anlass scheint zu bestehen, sie zu prüfen. Bei „Sirach 1,1", einem real
existierenden, nur kanonfremden Buch, wurde von selbst aufgerufen. Auf
ausdrückliche Aufforderung lief der Aufruf und lieferte das Richtige.

Die Tool-Beschreibungen weisen inzwischen ausdrücklich auf Existenz- und
Kanonfragen hin; das allein genügte nicht. Wirksamer sind Anweisungen auf
Client-Seite (Claude Desktop: *Einstellungen › Anweisungen für Claude*,
Claude Code: `CLAUDE.md` des konsumierenden Repos):

```text
Bibelstellen: Wenn der MCP-Server "bibelstudium" verbunden ist, beantworte
Fragen zu Bibeltext, Grundtext, Querverweisen oder Textvarianten ausschließlich
über dessen Werkzeuge, nie aus dem Gedächtnis.

Das gilt besonders, wenn eine Stelle unbekannt, falsch geschrieben oder
erfunden wirkt: Frage den Server, BEVOR du sagst, dass es ein Buch oder eine
Stelle nicht gibt. Er nennt das nächstliegende Buch und den Kanonumfang. Eine
verdächtige Referenz ist ein Grund nachzuschlagen, kein Grund es zu lassen.

Gib Warnungen und Hinweise der Werkzeuge (warnung, quellenkonflikte, hinweis,
lesehinweis) in der Antwort wieder, statt sie wegzulassen.

Zitiere den Grundtext buchstabengetreu: Mehrheitstext und Textus Receptus
liegen unakzentuiert vor: keine Akzente ergänzen, beim Hebräischen keine
Zeichen entfernen.
```

Ob aufgerufen wird, entscheidet am Ende der Client, auch das bleibt ein Anreiz,
keine Garantie.

### Eine Ressource lässt sich nicht anhängen

Ressourcen erscheinen in Claude Code in der `@`-Vervollständigung neben den
Dateien, referenziert als `@server:protocol://resource/path`. Zwei Dinge
verhindern, dass der Inhalt beim Modell ankommt, beide gemessen am 02.08.2026 in
einer Sitzung.

**Der Servername darf keine Leerzeichen enthalten.** Als Connector heißt dieser
Server `claude.ai Bibelstudium MCP`, das Präfix setzt der Client. Wegen der
Leerzeichen setzt die Vervollständigung ein Anführungszeichen, das die
dokumentierte Form nicht kennt; in vier Versuchen kam nur die getippte Zeile an,
ohne Inhalt. Ausweg ist ein lokaler Eintrag desselben Endpunkts unter einem
kurzen Namen:

```bash
claude mcp add --transport http bibelstudium https://mcp.bibelstudium-mcp.de/mcp
```

Danach kommt `@bibelstudium:bible://quellen` vollständig an. Ein frisch
eingetragener Server wird erst nach einem Neustart der Sitzung wirksam; davor
sieht der Versuch wie ein Fehlschlag aus.

**Die URI-Vorlagen sind über `@` nicht erreichbar.** Sie werden angeboten, eine
daraus gebildete URI wird aber nicht aufgelöst:
`@bibelstudium:bible://kapitel/LUT/Psalter/23` kam nicht an, während
`@bibelstudium:bible://quellen` unmittelbar davor ankam; ein Kontrollserver über
stdio zeigte dasselbe Bild. Für Kapitel, Verse und Grundtext führt der Weg
deshalb über die Werkzeuge (`bible_lookup`, `bible_original`). Abrufbar bleiben
die Vorlagen trotzdem, über `resources/read` und über das Ressourcen-Werkzeug
des Clients; nur die Geste mit `@` erreicht sie nicht.

Für Claude Desktop und claude.ai ist beides nicht gemessen.

### Ein fehlerhafter Ressourcen-Abruf meldet nur „Resource not found"

Wird eine Ressource mit falscher URI abgerufen, zeigt Claude Code seit 0.5.11
eine eigene Meldung statt der des Servers:

```
Resource not found: bible://kapitel/LUT/Gibtsnicht/1 — it may have been
deleted or the URI is stale. Re-run ListMcpResourcesTool to refresh.
```

Der Rat führt hier in die Irre, denn die Liste neu zu laden ändert nichts, wenn das
Buch nicht existiert oder die URI zu wenige Segmente hat. Der Server sagt genau
das, seine Antwort erreicht den Nutzer in diesem Client aber nicht mehr.

**Ursache**: Seit 0.5.11 tragen Fehler des Aufrufers den Code `-32602`
(Invalid params) statt `-32603` (Internal error), wie es die Spezifikation
vorsieht. Bei `resources/read` deutet dieser Client den Code als „nicht
gefunden" und ersetzt den Meldungstext. Gemessen am 02.08.2026 gegen denselben
Endpunkt vor und nach dem Ausrollen: unter 0.5.10 kam
`MCP error -32603: "Gibtsnicht" ist kein Buch dieser Bibel-Datenbank …` samt
Kanonerklärung und nächstliegendem Buch an, unter 0.5.11 die generische Meldung
oben, bei zeichengleichem Servertext. Zwei Fehlerarten geprüft (unbekanntes
Buch, zu wenige Segmente), beide gleich; ein gültiger Abruf funktioniert
unverändert.

**Behebung**: Dieselbe Frage über das Werkzeug stellen. `bible_lookup` liefert
den vollen Text, weil Werkzeugfehler als Ergebnis mit `isError` zurückkommen und
nicht als JSON-RPC-Fehler:

```text
bible_lookup mit book="Gibtsnicht", chapter=1
→ "Gibtsnicht" ist kein Buch dieser Bibel-Datenbank. Diese Datenbank enthält
  die 66 Bücher des protestantischen Kanons; apokryphe/deuterokanonische
  Schriften fehlen. Erwartet wird der deutsche Buchname (z. B. "Jesaja",
  "1. Mose", "Römer") oder eine Abkürzung (z. B. "Jes", "1Mo", "Röm").
```

Liegt ein bekanntes Buch nahe genug, nennt die Meldung es zusätzlich
(„Hesekiel-Zusatz" führt auf „Hesekiel"); bei einem Namen ohne Ähnlichkeit wie
oben entfällt dieser Teil.

Betroffen sind nur Ressourcen und nur dieser Client. Prompts geben ihre Meldung
weiterhin im Wortlaut aus, Werkzeuge ohnehin. Für Claude Desktop und claude.ai
ist es nicht gemessen.

### Ein Kapitel kommt unvollständig zurück, oder Treffer haben keinen Text

Das ist kein Fehler. Die Schlachter 1951 gibt je Abruf höchstens 20 Verse im
Wortlaut aus, ein freiwilliges Entgegenkommen gegenüber der Genfer
Bibelgesellschaft, die den Text unter CC BY 4.0 freigegeben hat. Erkennbar ist
es an drei Stellen der Antwort, und stillschweigend geschieht es nie:

- `reference` nennt die tatsächlich gelieferten Verse (`Psalter 119,1-20`, nicht
  `1-176`).
- `gekuerzt` nennt die Grenze und beide Zahlen
  (`{"verse_max": 20, "im_wortlaut": 20, "ohne_wortlaut": 156}`).
- `hinweis` sagt es im Klartext.

Bei `bible_search` fehlt jenseits der Grenze das Feld `text`, während `stelle`
stehen bleibt; `treffer` und die Auszählungen sind davon nicht berührt. Bei
`bible_crossrefs` tragen die bestbewerteten Verweise ihren Text, die übrigen nur
`stelle` und `votes`; die Zahl der Verweise ändert sich nicht.

**Ausweg**: Luther 1912, Elberfelder 1871 und Menge 1939 sind gemeinfrei und
kennen keine Grenze; dort kommt jedes Kapitel vollständig. Welche Ausgabe wie
begrenzt ist, sagt `bible://uebersetzungen` im Feld `verse_max` (`null` heißt
keine Grenze).

## HTTP-Modus

Der Modus startet nur mit gesetztem `MCP_HTTP_PORT` und bindet ohne
`MCP_HTTP_HOST` an `127.0.0.1`. Zwei Endpunkte: `/mcp` (nur `POST`, dazu
`OPTIONS`) und `/health` (nur `GET` und `HEAD`, dazu `OPTIONS`). Jede andere
Methode antwortet mit 405 und nennt die erlaubten in der Kopfzeile `Allow`.

`/metrics` gehört **nicht** dazu und antwortet auf diesem Port mit 404. Die
Zähler liegen auf einem eigenen Port, den `MCP_METRICS_PORT` zuschaltet; ohne
die Variable gibt es sie gar nicht. Wer sie erwartet und eine 404 bekommt, hat
den falschen Port gefragt.

### `/health` antwortet mit 503

Der Prozess läuft, die Datenbank nicht. Der Grund steht im Rumpf:

| Grund | Behebung |
|-------|----------|
| `Es ist noch keine Bibeldatenbank vorhanden.` | Daten aufbauen (siehe nächster Punkt) |
| `Der Datenbank fehlen Tabellen (…)` | `bun run download` |
| `Die Datenbank enthält keine Verse.` | `bun run download` |
| `Die Tabelle 'verses' hat keine Spalte 'translation' (alter Aufbau).` | `bun run download`, siehe [oben](#the-verses-table-has-no-translation-column-old-database-layout) |
| `Die Datenbank antwortet, enthält aber keine Bücher.` | `bun run download` |
| `Die Bibeldatenbank ist beschädigt …` | neu aufbauen, siehe [oben](#die-bibeldatenbank-ist-beschädigt-und-lässt-sich-nicht-lesen) |
| `Die Bibeldatenbank ist vorhanden, lässt sich aber nicht öffnen …` | Zugriffsrechte prüfen |
| `Die Datenbank ist nicht lesbar: …` | Datei im laufenden Betrieb beschädigt; Server beenden und neu aufbauen |

Das sind alle Gründe, die der Server für eine **503** erzeugen kann.

Zwei andere Antworten auf `/health` haben nichts mit der Datenbank zu tun und
stehen seit 0.5.15 unter eigenen Punkten weiter unten: **405**, wenn eine andere
Methode als `GET` oder `HEAD` verwendet wird, und **403**, wenn der Aufrufer
einen nicht freigegebenen `Origin`-Kopf schickt.

`/health` fragt die Datenbank bei jedem Aufruf, nicht nur beim Start, und liest
dabei reihum ein Kapitel. Ein Schaden im laufenden Betrieb wird deshalb nach
einigen Aufrufen sichtbar, nicht zwingend beim ersten. Liegt er außerhalb des
Verstextes, meldet ihn die Protokollzeile `Fehler beim Zugriff auf die Datenbank:`
mit dem Code von SQLite. Eine **400** heißt, dass sich der `Host`-Kopf der Anfrage
nicht lesen ließ. Nach einem Neuaufbau ist ein Neustart
nötig, weil der Prozess über seinen Dateideskriptor weiter die alte Datei hält.

### `bible_setup` fehlt in der Werkzeugliste

Kein Fehler, sondern Absicht. Das Werkzeug lädt rund 145 MB von neun fremden
Quellen und ersetzt die Datenbankdatei, und das gehört nicht in die Hand eines
beliebigen Aufrufers. Im HTTP-Modus wird es weder angeboten noch ausgeführt.

Die Daten baut stattdessen die Betreiberseite auf, entweder mit `bun run setup`
oder, wenn auf dem Zielrechner kein Bun liegt, mit dem Binary selbst:

```bash
./bibelstudium-server --setup      # baut die Datenbank und beendet sich
```

Beide enden mit 2, wenn einzelne Quellen ausfielen, und mit 1, wenn keine nutzbare
Datenbank entstand.

Wo die Datei landet, entscheidet `BIBLE_DB_PATH` (siehe `db-path.ts`).

Über stdio fehlt das Werkzeug, sobald die Datenbank vollständig ist: Dann hat es
nichts zu tun.

### Anfragen kommen mit `403 Forbidden origin` zurück

Der Aufrufer schickt einen `Origin`-Kopf, der nicht freigegeben ist. Die
Spezifikation verlangt diese Prüfung gegen DNS-Rebinding. MCP-Clients sind keine
Browser und schicken keinen Origin, sind also nicht betroffen. Für einen
browserbasierten Client die erlaubten Herkünfte ausdrücklich freigeben:

```bash
MCP_HTTP_ALLOWED_ORIGINS=https://example.com MCP_HTTP_PORT=8931 bun run src/server.ts
```

**Seit 0.5.15 gilt die Prüfung für beide Pfade**, also auch für `/health` und
für unbekannte Pfade. Vorher wurde `/health` beantwortet, bevor der Origin
geprüft war; damit konnte jede beliebige Webseite per JavaScript erfahren, dass
auf einem lokalen Port dieser Server läuft, und seinen Zustand auslesen. Die
Spezifikation verlangt die Prüfung ausdrücklich für **alle** eingehenden
Verbindungen.

Aufrufe ohne `Origin`-Kopf sind unverändert. Wer `/health` mit `curl`, aus einem
Skript oder durch Eintippen im Browser abfragt, schickt keinen und bekommt
weiterhin 200 oder 503. Betroffen ist allein `fetch()` aus einer fremden
Webseite heraus.

**Seit 0.6.26 trägt die 403 keine CORS-Kopfzeilen mehr.** Im Browser erscheint
die Abweisung deshalb als CORS-Fehler in der Konsole, nicht als lesbare 403:
Eine fremde Seite kann so nicht mehr unterscheiden, ob hier ein Server abweist
oder gar keiner läuft. `curl -i` zeigt die 403 unverändert.

### Anfragen kommen mit `421 Misdirected Request` zurück

`MCP_HTTP_ALLOWED_HOSTS` ist gesetzt, und der `Host`-Kopf der Anfrage steht
nicht in der Liste. Der Vergleich ist exakt (Kleinbuchstaben, mit Port): Wer
den Server unter `127.0.0.1:8931` anspricht, braucht genau diesen Eintrag,
wer über einen Tunnel oder Proxy kommt, dessen Hostnamen. Beide zusammen:

```bash
MCP_HTTP_ALLOWED_HOSTS=mcp.example.org,127.0.0.1:8931 MCP_HTTP_PORT=8931 bun run src/server.ts
```

Die Prüfung ist ein Opt-in (seit 0.6.27) und ergänzt die Origin-Prüfung: Ein
gleichursprüngliches `GET` nach einer DNS-Umbindung trägt keinen `Origin`, wohl
aber den fremden `Host`. Ohne die Variable gibt es keinen Abgleich. Die 421
trägt keine CORS-Kopfzeilen und schreibt keine Logzeile; ein Dienst, der nach
dem Setzen der Variable auf jede Anfrage 421 antwortet, hat den lokalen oder
den öffentlichen Wert nicht in der Liste.

### `/health` antwortet mit `405 Method Not Allowed`

Seit 0.5.15 nimmt die Zustandsauskunft nur `GET` und `HEAD` an, dazu `OPTIONS`
für die CORS-Vorabanfrage. Vorher beantwortete sie jede Methode mit 200, ein
`DELETE` eingeschlossen. Die erlaubten Methoden stehen in der Kopfzeile `Allow`
der Antwort.

Dasselbe gilt auf `/mcp` für alles ausser `POST` und `OPTIONS`: `GET`, `HEAD`,
`PUT`, `PATCH` und `DELETE` antworten mit 405 und `Allow: POST, OPTIONS`. Der
GET-Kanal für server-initiierte Nachrichten wird von diesem Server nicht
angeboten, weil er zustandslos ist und nichts von sich aus sendet; die
Spezifikation sieht für diesen Fall genau diese Antwort vor.

### `413` bei einer großen Anfrage

Der Rumpf ist größer als 1 MB. Das ist die Obergrenze und liegt weit über jedem
echten Werkzeugaufruf; kommt sie vor, stimmt etwas mit dem Client nicht.

## Datenaufbau

### `'unzip' not found in $PATH`

**Ursache**: `download-crossrefs.ts` entpackt das Archiv von OpenBible.info mit
dem System-`unzip`. Bun bringt keine Zip-Unterstützung mit, und das Repository
nimmt dafür bewusst keine Abhängigkeit auf.

**Behebung**: `sudo apt install unzip` (Debian/Ubuntu) bzw.
`sudo dnf install unzip` (Fedora). Auf macOS ist `unzip` vorinstalliert. Die
Prüfung läuft **vor** dem Download, es geht also keine Übertragung verloren.

### `Retry 1/3 after 1000ms: …` während `download.ts`

**Ursache**: Aussetzer oder Drosselung der bolls.life-API. Das Skript wiederholt
dreimal mit exponentiell wachsender Wartezeit.

**Behebung**: Keine, abwarten. Erst wenn alle drei Versuche scheitern, bricht
das Skript ab und lässt die bestehende Datenbank unangetastet. Danach das Skript
einfach erneut starten.

### `expected at least …`, `No words for …` oder `… chapters in the … export`

**Ursache**: Die Quelle hat geantwortet, aber unvollständig oder in einem anderen
Format, etwa mit einer Wartungsseite.

**Behebung**: Später erneut starten. Der bisherige Bestand bleibt unverändert.
Kommt die Meldung an mehreren Tagen, hat die Quelle ihr Format geändert, und das
Skript muss angepasst werden.

### Der Aufbau dauert deutlich länger als angegeben

Zu erwarten ist **unter einer Minute** für alle neun Schritte: `download.ts`
holt je Übersetzung einen statischen Export, die sieben übrigen Skripte je wenige
Dateien. Gemessen wurden 26 s auf einem Mac mini und 46 s auf einem
NAS (x86-64, Ubuntu). Der Aufbau ist netzwerk-, nicht CPU-gebunden.

Dauert er **rund 20 Minuten**, läuft ein Checkout vor 0.3.0. Bis dahin stellte
`download.ts` je Übersetzung 1.190 Kapitel-Anfragen mit 200 ms Wartezeit
dazwischen, also 4.760 insgesamt. Genau davon rät die API-Dokumentation von
bolls.life ausdrücklich ab; der Umbau auf den vorgesehenen Export-Endpunkt
brachte dieselben Verse byteweise identisch in 3,2 s. In diesem Fall nicht
warten, sondern aktualisieren.

Dauert er merklich länger als eine Minute, ohne dass es an der Fassung liegt,
sind die Wiederholungen die wahrscheinliche Ursache (siehe voriger Punkt).

### Daten eines Downloads sind nach einem weiteren Lauf verschwunden

**Ursache**: Zwei Download-Skripte liefen gleichzeitig. Jedes arbeitet auf einer
eigenen Kopie der Datenbank und tauscht sie am Ende atomar aus, beim parallelen
Lauf gewinnt der letzte Austausch, die Ergänzungen des anderen sind verloren.

**Behebung**: Skripte strikt nacheinander ausführen und den betroffenen Download
wiederholen.

### `disk I/O error` in einer anderen Sitzung während eines Downloads

**Ursache**: Ein laufender Server hielt die Datenbank offen, während sie ersetzt
wurde.

**Behebung**: Der Fehler ist mit dem atomaren Austausch (`atomic-db.ts`)
konstruktiv ausgeschlossen, solange die Datenbank nicht direkt bearbeitet wird.
Tritt er dennoch auf, den MCP-Client den Server neu starten lassen, er öffnet
die Datei dann frisch.

## Entwicklung

### `bun run typecheck` meldet `Script not found "tsc"`

**Ursache**: Nicht das Repository, sondern das Dateisystem. `node_modules/.bin/tsc`
ist ein Symlink; auf Ablagen ohne Symlink-Unterstützung (SSHFS- und manche
Netzlaufwerke, FAT/exFAT-USB-Medien, synchronisierte Cloud-Ordner) lässt er sich
nicht auflösen, obwohl `node_modules/typescript` installiert ist.

**Behebung**: Das Repository auf ein lokales Dateisystem legen. Zur Kontrolle:

```bash
ls -la node_modules/.bin/tsc   # meldet „Operation nicht erlaubt"? → Dateisystem
```

### Editor zeigt Fehler an korrektem Code

Ohne `tsconfig.json` kann ein Editor weder `bun:sqlite` noch `import.meta.path`
noch die `.ts`-Importendungen dieses Repositories auflösen. Die Datei liegt bei.
Sie muss nur vom Editor gefunden werden, also das **Repository-Wurzelverzeichnis**
öffnen, nicht einen Unterordner.

## Daten prüfen

Die Datenbank ist eine gewöhnliche SQLite-Datei und lässt sich direkt befragen:

```bash
# Woher stammen die Daten? (Quelle, Anzahl Anfragen, Prüfsumme, Zeitpunkt)
sqlite3 data/bible.db "SELECT script, source, files, fetched_at FROM provenance ORDER BY script"

# Vollständigkeit je Übersetzung (erwartet: rund 31.100 Verse je Übersetzung)
sqlite3 data/bible.db "SELECT translation, COUNT(*) FROM verses GROUP BY translation"

# Vollständigkeit je Grundtext-Edition
sqlite3 data/bible.db "SELECT edition, COUNT(*) FROM original_words GROUP BY edition"

# Unversehrtheit der Datei
sqlite3 data/bible.db "PRAGMA integrity_check"
```

Dafür braucht es keine zweite Datenbank zum Vergleich: Die Sollwerte stehen im
Repository.

```bash
bun run pruefe:quellen
```

Der Abgleich läuft in beide Richtungen und nennt jede Abweichung einzeln.

### `Quellenprüfung: 1 Abweichung(en)` mit `Prüfsumme weicht ab`

Die Gegenstelle liefert heute etwas anderes als beim Aufbau dieser Datenbank.
Das ist der Fall, für den die Prüfung existiert, und **kein Fehler des
Servers**: Bibelquellen werden nachbearbeitet, und eine stille Korrektur an
einem Vers sieht in der Datenbank aus wie schon immer dagewesen.

Was zu tun ist, in dieser Reihenfolge: nachsehen, *was* sich geändert hat (die
Quell-URL steht in der Meldung), erst dann entscheiden. Ist die Änderung geprüft
und gewollt, schreibt `bun run pruefe:quellen --uebernehmen` den neuen Stand
fest; das Werkzeug nennt vorher jede Abweichung, die es übernimmt.

### `Nicht im Manifest` oder `Fehlt in der Datenbank`

Kein Datenschaden, sondern ein Auseinanderlaufen von Datenbank und Repository:
Der Datenbestand kennt eine Quelle, die `quellen-pruefsummen.json` nicht führt,
oder umgekehrt. Der häufigste Grund ist ein Datenbestand, der älter oder neuer
ist als der ausgecheckte Stand. `bun run setup` baut ihn passend neu auf.

### `hat keine provenance-Tabelle`

Die Datenbank stammt aus einer Fassung vor dem Herkunftsnachweis oder ist nicht
über die Aufbau-Skripte entstanden. Die Prüfung endet dann mit Code 2 und trifft
bewusst keine Aussage: Ein fehlender Nachweis ist etwas anderes als ein
widerlegter.
