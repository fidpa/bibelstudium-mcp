# Changelog

Alle nennenswerten Änderungen an diesem Projekt werden in dieser Datei
dokumentiert.

Das Format orientiert sich an [Keep a Changelog](https://keepachangelog.com/de/1.1.0/),
und dieses Projekt folgt [Semantic Versioning](https://semver.org/lang/de/).

## [0.7.7] - 2026-12-25: Suchen mit mehreren Wörtern zählen Verse statt Markierungen, und mehrdeutige Buchnamen werden benannt

### Geändert

- **`bible_search` nennt `vorkommen_gesamt` und `vorkommen` nur noch bei einem
  einzelnen Suchbegriff.** Bei mehreren war die Zahl eine Summe über alle
  („Hirte mangeln“: ein Vers, zwei Vorkommen).
- Passt ein Buchname auf mehrere Bücher („Korinther“), sagt der `hinweis`,
  welches gelesen wurde.
- `bible_check_quote` begrenzt den Umfang eines Abrufs. Was nicht hineinpasst,
  kommt als `ohne_pruefung` zurück.
- `bible_crossrefs` lässt `gesamt` weg, wo keine Querverweise geladen sind.
- Fehlermeldungen kürzen lange Eingaben.

### Behoben

- **Der Import der TAGNT-Bezeugung überging 376 Wörter an 52 Versen**, darunter
  Joh 7,53. Sie kommen mit einem neuen Lauf von `bun run download:tagnt`;
  `andere_zaehlung` nennt ihre zweite Versnummer.
- Hebräische Wörter ohne Strong-Nummer zeigen „—“ als `grundform` statt eines
  Quellkürzels.
- Ein Download bricht nach 60 Sekunden ohne Daten ab, nicht mehr nach 60
  Sekunden insgesamt.
- Ein bestehendes Datenbankverzeichnis behält seine Zugriffsrechte.

## [0.7.6] - 2026-12-24: Der Mehrheitstext lässt sich wieder laden, und Buchkürzel treffen nicht mehr das falsche Buch

### Behoben

- **Der Download des Mehrheitstexts funktioniert wieder.** Seine Quelle hat ihre
  Dateien am 26.11.2026 verschoben; einem neuen Aufbau fehlte seither die
  voreingestellte NT-Edition. Geladen wird der unveränderte Stand `v3.3.4`.
- Ein unvollständiger Buchname trifft nur noch am Wortanfang: „Ga" ist Galater,
  nicht Haggai.
- Eine unvollständige Lieferung ersetzt den vorhandenen Bestand nicht mehr.
- `bible_concordance` zählt mehrteilige hebräische Namen einmal (Bethlehem 41
  statt 82) und nennt Schreibungen, die für mehrere Einträge stehen.
- `/health` erkennt eine Datenbank, die im Betrieb beschädigt wird. Leer
  gesetzte `MCP_HTTP_HOST` und `MCP_METRICS_HOST` binden an `127.0.0.1`.

### Hinzugefügt

- `bible_crossrefs` markiert mit `zaehlung_abweichend` Verweise, deren Kapitel die
  Ausgabe anders zählt als die Quelle.
- `bible_setup` lädt einzeln nach, was fehlt, und legt eine beschädigte
  Datenbank beiseite.
- `bible_search` nimmt deutsche Anführungszeichen und `*` am Ende einer Phrase.

### Geändert

- Ein unvollständiger Aufbau über die Kommandozeile endet mit 2 statt 0.
- Eine Sammelanfrage über HTTP trägt höchstens zehn Nachrichten.
- „Lied" für das Hohelied braucht einen neuen Lauf von `bun run download`.

### Sicherheit

- `hono` auf 4.13.28 (GHSA-fchq-xxfc-3c5m), dazu das MCP-SDK auf 1.32.3. `hono` läuft
  im Server-Binary nicht mit.

## [0.7.5] - 2026-12-06: Zwei Lesart-Anmerkungen der Elberfelder lauten „V. l.:" statt „v 1.:"

### Behoben

- **Der Download der Elberfelder berichtigt zwei Anmerkungen.** In Matthäus
  27,34 und Markus 3,20 liefert die Quelle „v 1.:" vor einer anderen Lesart,
  mit der Ziffer 1 statt des Buchstabens l. Gespeichert wird jetzt „V. l.:",
  wie bei den übrigen Lesart-Kürzeln der Ausgabe. Ein Zitat dieser Anmerkungen
  prüft `bible_check_quote` damit als `woertlich`. Der Download bricht ab,
  sobald eine der beiden Stellen nicht mehr genau so in der Lieferung steht.
  Wer die Korrektur in einer bestehenden Datenbank haben will, lädt die
  Elberfelder neu (`bun run download ELB`).

## [0.7.4] - 2026-12-05: Zitate ohne die langen Anmerkungen der Elberfelder gelten als angepasst

### Behoben

- **`bible_check_quote` übergeht lange und geschachtelte runde Anmerkungen als
  eine Gruppe.** Bisher kam ein Zitat, das eine Anmerkung ab zehn Wörtern
  wegließ, als `abweichend` zurück, mit einem Wort der Anmerkung als
  Gegenstück; jetzt ist es `angepasst` mit einer Abweichung `klammer`. Das
  betraf 1212 von 9784 runden Gruppen der Elberfelder und 49 bei Menge. Ein
  Zitatwort, das im Vers fehlt, erscheint vor einer Anmerkung als
  `eingefuegt`, nicht als Ersatz eines Anmerkungsworts.
- Der Import der Schlachter 2000 ergänzt acht Leerzeichen, die in der
  USX-Lieferung zwischen zwei Wörtern fehlen (etwa 1. Mose 3,16). Er bricht
  ab, sobald eine Stelle nicht mehr genau so in der Lieferung steht.

## [0.7.3] - 2026-12-05: Die Verszählung eines Buchs über alle Übersetzungen

### Hinzugefügt

- **`bible_versification`**: für ein Buch je Kapitel die höchste Versnummer je
  Übersetzung, fehlende Versnummern (`luecken`), Übersetzungen ohne das Kapitel
  (`fehlt_in`, etwa Joel 4 und Maleachi 4) und ob das Kapitel oder das folgende
  abweicht. Über alle 66 Bücher weichen 142 von 1190 Kapiteln ab. Gezählt wird
  nach der Datenquelle; eine Zuordnung von Vers zu Vers gibt es nicht.

### Behoben

- Das Feld `stelle` in `bible_lookup_many` und `bible_check_quote` nimmt die
  Buchnamen „Psalter" und „Zephania" an, die jede Antwort in `book` zurückgibt;
  bisher wies es sie als unbekanntes Buch ab.

## [0.7.2] - 2026-12-05: Zitate Wort für Wort gegen den Wortlaut prüfen

### Hinzugefügt

- **`bible_check_quote`**: bis zu 30 Zitate je Abruf, je Zitat bis zu fünf
  mögliche Stellen, geprüft bis zur ersten, die passt. Je Zitat ein Urteil
  (`woertlich`, `angepasst`, `abweichend`) und die Abweichungen Wort für Wort:
  ausgelassen, eingefügt, ersetzt, Endung, Artikel, übergangene Klammer. In
  Ausgaben mit Wortlaut-Grenze zählt jeder geprüfte Vers auf die Grenze; was
  nicht mehr hineinpasst, kommt mit `ohne_pruefung` und ohne Urteil zurück.
- **Feld `stelle` in `bible_lookup_many`**: die Stelle als deutsche Angabe in
  einer Zeichenkette („Röm 8,28.31", „Jud 3"). Mehrdeutiges wie „ff" oder eine
  Angabe über die Kapitelgrenze wird abgewiesen.

### Geändert

- Die Meldungen von `bible_lookup_many` zu einem Eintrag ohne Buch und zu einer
  fehlenden Liste nennen das Feld `stelle`.

### Sicherheit

- `cross-spawn` von 7.0.6 auf 7.1.2 (GHSA-ghv9-86vm-4v8m, GHSA-m6qr-m48x-3xhh,
  GHSA-w3gc-668g-rf8f), vom SDK mitgezogen; im Server-Binary läuft es nicht mit.

### Geändert (Dokumentation)

- Changelog und `docs/ENTSCHEIDUNGEN.md` nennen bei früheren Messungen Anteile
  statt absoluter Zahlen.

## [0.7.1] - 2026-11-24: Der Registry-Schlüssel steht nicht mehr in der Befehlszeile

### Geändert (Infrastruktur)

- **Der Workflow `registry-publish` übergibt den Signierschlüssel als
  Umgebungsvariable `MCP_PRIVATE_KEY`** statt als Argument `--private-key`. Ein
  Argument ist in der Prozessliste sichtbar; der Kommentar im Workflow hatte
  das Gegenteil behauptet. Dafür ist `mcp-publisher` von v1.8.1 auf v1.8.16
  gehoben, Prüfsumme wie bisher gepinnt; die Variable liest er ab v1.8.10.
  Server und Werkzeuge sind unverändert.

### Geändert (Dokumentation)

- `docs/ENTSCHEIDUNGEN.md` nennt den Anlass, das SDK auf die v2-Linie zu
  heben, genauer: ein verbreiteter Client, der an diesem Server scheitert,
  statt zurückzufallen, oder das Ende der Sicherheitsfassungen für 1.x. Clients,
  die nach Protokoll 2026-07-28 fragen und dann zurückfallen, reichen nicht.

## [0.7.0] - 2026-11-17: Mehrere Stellen in einem Abruf, und eine Kapitelübersicht der Varianten

### Hinzugefügt

- **`bible_lookup_many`**: bis zu 30 Stellen je Abruf, jede mit eigener
  Übersetzung. Ein Fehlgriff betrifft nur seinen Eintrag (`fehler`). Die
  Wortlaut-Grenze einer Ausgabe gilt über den ganzen Abruf; was nicht mehr
  hineinpasst, kommt mit `ohne_wortlaut` zurück. An einer Stichprobe echter
  Abrufe nachgestellt: gut ein Viertel der Abrufe, 29 % weniger Antwortzeichen.
- **`bible_compare_chapter`**: welche Verse eines NT-Kapitels zwischen den
  griechischen Editionen abweichen, mit der Zahl je Editionspaar und einer
  Marke, wo der Apparat eine Bedeutungsvariante notiert.
- **`bible_original` nimmt `verses`**: bis zu zehn Verse eines Kapitels, jedes
  Wort mit `vers`. `verse` gilt unverändert.

### Geändert

- `instructions` und die Prompts `word-study` und `translation-compare` nennen
  den Mehrfachabruf.
- `tools/list` wächst von 23 242 auf 31 468 Zeichen.

## [0.6.34] - 2026-11-17: Kein Fund ist ein Ergebnis und kein Fehler mehr

### Geändert

- **Eine Suche ohne Treffer, ein bekanntes Wort ohne Vorkommen und ein Vers
  ohne Querverweis antworten als Erfolg** (`treffer: 0`, `gesamt: 0`), nicht
  mehr mit `isError`. Wer „nichts gefunden" bisher am Fehler erkannte, liest
  jetzt die Zahl. Ein unbekanntes Wort, ein Vers, den es nicht gibt, und ein
  fehlender Index bleiben Fehler.
- **Der Hinweis zur Namensnennung ist ein Satz statt zweier** (68 statt 142
  Zeichen); die Nennung selbst steht unverändert in `quellen`.
- `bible_lookup` nimmt `verse`, die Einzelvers-Werkzeuge nehmen `verses`, wenn
  dort eine einzelne Zahl steht.
- `/metrics` führt den Ausgang `leer` und die neue Familie
  `bibelstudium_mcp_werkzeug_fehler_total{werkzeug,klasse}` mit sechs Klassen.

### Behoben

- **Verklebte Wörter im Datenaufbau.** `download` machte aus `<br/>` nichts
  statt eines Leerzeichens (Menge 1939: 9366 Verse betroffen, dazu Luther 65,
  Schlachter 1951 7). Der Wortlaut ist unverändert, nur Leerraum. Wirksam nach
  erneutem `bun run download`.

## [0.6.33] - 2026-11-13: Die Abhängigkeiten tragen keinen bekannten Sicherheitsbefund mehr

### Sicherheit

- **MCP-SDK 1.30.0 → 1.32.2**, mitgezogen zod 4.4.3 → 4.6.7 und fast-uri
  3.1.4 → 3.1.9. `bun audit` meldete 48 Befunde (1 kritisch, 13 hoch,
  30 mittel, 4 niedrig), jetzt keinen. Im ausgelieferten Binary laufen davon
  nur SDK, zod und fast-uri mit, darunter GHSA-46jr-4wx8-v453 und
  GHSA-mrhx-c7xc-m3w5 (Speichererschöpfung bei der Validierung einer
  Anfrage). Die übrigen Befundpakete (express, hono, proxy-addr u. a.) bringt
  das SDK mit; der Server lädt sie nicht.
- **Neu: Ein JSON-RPC-Batch über 100 Nachrichten** wird über HTTP mit 400 und
  `-32600` abgewiesen (Grenze des SDK). Die eigene Rumpfgrenze von 1 MB bleibt.

### Geändert

- `@types/bun` ist exakt auf 1.3.14 festgelegt, die Laufzeit, mit der das
  Binary gebaut wird; der bisherige Range ließ 1.4 zu.

### Geändert (Dokumentation)

- `docs/UEBERSETZUNGEN.md`: Rechtelage der Neuen Genfer Übersetzung,
  Recherchestand 22.10.2026; nicht angefragt.

## [0.6.32] - 2026-09-03: Die Namensnennung der Schlachter 1951 führt die Lizenz-URI mit

### Geändert

- **Namensnennung der Schlachter 1951:** Das Feld `nennung` trägt jetzt
  zusätzlich `https://creativecommons.org/licenses/by/4.0/`, die Lizenzerklärung
  auf ebible.org steht dahinter; 228 Zeichen statt 166. CC BY 4.0 verlangt in
  Ziffer 3.a.1.C nicht nur, die Lizenz zu benennen, sondern auch ihren Text oder
  eine URI darauf beizugeben. Feldnamen und Gestalt der Antwort bleiben gleich;
  wer den alten Wortlaut fest hinterlegt hat, ersetzt ihn.
  `THIRD_PARTY_LICENSES.md` führt die URI ebenfalls.
- **Tests:** Die vorgeschriebene Nennung wird jetzt auch an den beiden
  Textressourcen zeichengenau geprüft, nicht nur an den Werkzeugen. Eine
  Ressource trägt kein `outputSchema`, ein weggefallenes `quellen` blieb dort
  bis 0.6.31 in jedem Lauf unbemerkt. 1112 Golden-Zusicherungen (vorher 1108).

## [0.6.31] - 2026-09-03: Die Schlachter 2000 wird im vorgeschriebenen Wortlaut genannt

### Geändert

- **Namensnennung der Schlachter 2000:** Das Feld `nennung` trägt jetzt den
  Verlagsvermerk, den die Genfer Bibelgesellschaft vorgibt („Bibeltext der
  Schlachter, Copyright 2000 © Genfer Bibelgesellschaft. Wiedergegeben mit
  freundlicher Genehmigung. Alle Rechte vorbehalten."), 137 Zeichen statt der
  bisherigen 31. Er erscheint unverändert in `quellen` jeder Antwort, in
  `bible://uebersetzungen` und in `bible_server_info`. Feldnamen und Gestalt der
  Antwort bleiben gleich; wer den alten Kurzvermerk irgendwo fest hinterlegt
  hat, ersetzt ihn. Betroffen ist allein der gehostete Dienst, der die Ausgabe
  führt.
- **Tests:** Beide vorgeschriebenen Nennungswortlaute, Schlachter 2000 und
  Schlachter 1951, werden zeichengenau geprüft. Bisher prüfte kein Lauf den
  Wortlaut, nur seinen Ort. 1108 Golden-Zusicherungen (vorher 1106).

### Geändert (Dokumentation)

- `THIRD_PARTY_LICENSES.md` führt den Vermerk im Originalumbruch.

## [0.6.30] - 2026-09-02: Der Editionsabgleich liest SBLGNTs kontrahierte Reflexivform richtig

### Behoben

- **Editionsabgleich (`bible_compare`):** SBLGNT schreibt die Reflexivform an
  18 Stellen kontrahiert („αὑτῷ"); der Vergleich verlor den Spiritus und
  behauptete an sechs Stellen einen Widerspruch zur TAGNT-Notiz, den es nicht
  gibt (Joh 2,24; 13,32; 20,10; Eph 2,15; Phil 3,21; Offb 8,6). αὑτ- gilt jetzt
  als ἑαυτ-, αὕτη und αὗται bleiben unberührt. Dazu zählt eine Elision mit
  Hauchwechsel (μεθ᾽ gegen μετά, ἀφ᾽ gegen ἀπό) als Schreibung wie ἀλλ᾽.
  643 Sätze statt 654 über 6194 Notizzeilen: 14 weg, 3 dazu (SBLGNT liest die
  Reflexivform, wo der Apparat es unter αὐτ- führt).
- **Golden-Treiber:** Die stderr-Sammlung wird mit Frist abgewartet. Ein
  Enkelprozess, der stderr offen hält, ließ den Fehlerpfad hängen.

### Geändert (Dokumentation)

- **Edition `tr`:** `docs/FEHLERBEHEBUNG.md` erklärt, warum Lk 17,36 fehlt; das
  Bundle-Manifest nennt Stephanus 1550. Die verworfene Regelfassung aus 0.6.29
  erzeugte 1376 falsche Belege, nicht 1310.
- **`istSchreibvariante`:** Kommentar und Entscheidungs-Doku nennen die 21
  Formunterschiede, die die Regel als Schreibung durchlässt, heute folgenlos.
- Tests: 1106 Golden-Zusicherungen (vorher 1094).

## [0.6.29] - 2026-09-02: Der Textus Receptus nennt seine Ausgabe, Stephanus 1550

### Behoben

- **Editionsabgleich (`bible_compare`):** Auf ein bewegliches ν oder ς und auf
  ι gegen ει wird kein Widerspruch mehr gestützt („byzantine liest an dieser
  Stelle ηνοιξεν, weder … noch ἤνοιξε", Apg 5,19, wo die Notiz recht hatte):
  654 Sätze statt 668 über 6194 Notizen, genau 14 weg, keiner dazu. Echte
  Unterschiede wie τό gegen τόν und alle positiven Sätze bleiben.
- **Golden-Treiber:** Nach `proc.kill()` folgt nach zwei Sekunden SIGKILL. Ein
  Server, der SIGTERM abfängt, ließ den Lauf seit 0.6.28 unbegrenzt hängen.

### Geändert (Dokumentation)

- **Edition `tr`:** Label, `hinweis` und Quellenangabe sagen, dass an den 261
  Doppellesarten der Quelle Stephanus 1550 geladen ist. Gemessen gegen die
  Textausgaben auf textusreceptusbibles.com: 238 von 261 Gruppen Stephanus als
  erste, 221 Scrivener 1894 als zweite. Der `bezeugung`-Hinweis sagt, dass die
  Apparatspalte `TR` eine andere Quelle ist. Kein Datenneubau nötig.
- **Berichtigt gegenüber 0.6.28:** Die Begründung über die TAGNT-TR-Spalte ist
  ersetzt. 1Joh 2,23b steht in TAGNT unter `KJV`. Phlm 1,25 hatte sieben Wörter
  zu viel, nicht sechs. Von den zwölf entfallenen Sätzen war einer richtig
  (Lk 18,24). `tr` führt 1064 Morphologiecodes, nicht 1066.
- Tests: 1094 Golden-Zusicherungen (vorher 1082).

## [0.6.28] - 2026-09-02: Der Editionsabgleich urteilt an der Stelle der Notiz, und der Textus Receptus liest eine Lesart statt zwei

### Behoben

- **Editionsabgleich (`bible_compare`):** Die Stelle des Kopfworts wird über
  die Nachbarwörter der TAGNT-Zeile gesucht; geurteilt wird, was dort steht.
  Sieben richtige Sätze, die 0.6.25 verschluckt hatte, sind zurück (Mt 28,3,
  Röm 1,27), zwölf falsche weg. Neue Satzformen: „in anderer Wortstellung",
  „liest an dieser Stelle …", „führt an dieser Stelle kein Wort". 668 Sätze
  über 6194 Notizen; Herleitung in `docs/ENTSCHEIDUNGEN.md`.
- **Robinson-Dekoder:** Unbekannte Zeichen erscheinen in jedem Block als `?…`.
  Dabei fand sich das fehlende Tempus `2L` (zweites Plusquamperfekt, 95 Wörter).
- **HTTP:** 403 und 421 tragen `vary` und `cache-control: no-store`.
- **Golden-Treiber:** Die stderr-Sammlung endet mit dem Prozess, nicht nach
  zwei Sekunden Stille.

### Geändert (Daten)

- **Textus Receptus:** Die Quelle führt an 261 Stellen zwei Lesarten; der
  Import nahm bisher beide oder keine. Geladen ist jetzt die erste: 140 582
  Wörter statt 140 941, keine Briefunterschriften mehr im letzten Vers.
  Lk 17,36 und der zweite Teil von 1Joh 2,23 fehlen damit im TR.
  `bun run download:tr` ausführen; ohne Neuaufbau bleibt der alte Text.
- **Byzantinische Edition:** Label „Robinson-Pierpont 2018" statt „2005"; die
  Quelle trägt seit ihrem Release 3.0.0 die Ausgabe 2018.

### Geändert (Dokumentation)

- Tests: 1082 Golden-Zusicherungen (vorher 1059), 105 über HTTP (vorher 101).

## [0.6.27] - 2026-09-02: Eine Host-Weißliste für den HTTP-Transport, und die Downloads haben eine Zeitgrenze

### Hinzugefügt

- **`MCP_HTTP_ALLOWED_HOSTS`:** Kommaliste erlaubter `Host`-Werte (mit Port,
  wie der Client sie schickt). Gesetzt, antwortet jede Anfrage mit anderem
  `Host` mit `421`, ohne CORS-Kopfzeilen und ohne Logzeile; das schließt
  DNS-Rebinding auch für `GET /health`, wo die Origin-Prüfung nicht greift.
  Ungesetzt bleibt alles wie bisher. Hinter einem Tunnel gehören öffentlicher
  Hostname **und** lokale Adresse in die Liste (`docs/FEHLERBEHEBUNG.md`).

### Geändert

- **Downloads:** Alle neun Download-Skripte holen über `scripts/hole.ts`, mit
  Wiederholung und einer Zeitgrenze von 60 s je Versuch; bis dahin hatte keine
  der neun Kopien der Schleife eine, und eine schweigende Gegenstelle hing
  `bible_setup` unbegrenzt. Größenmeldung und Skriptstart liegen in
  `scripts/lauf.ts`.

### Geändert (Daten)

- **OpenBible.info hat die Querverweise am 31.08.2026 neu bewertet:** dieselben
  344 781 Verweise, 13 255 davon mit anderen `votes`. `quellen-pruefsummen.json`
  trägt die neue Prüfsumme; eine Datenbank vom Stand davor bleibt gültig und
  meldet in `pruefe:quellen` eine Abweichung, bis `bun run download:crossrefs`
  gelaufen ist.

### Geändert (Dokumentation)

- Die Überschrift des Abschnitts 0.6.26 ist umformuliert („verrät" wurde
  „erkennt … an seiner Abweisung"); der Inhalt ist unverändert. Titel und Notes
  der GitHub-Release trugen die neue Fassung bereits.

## [0.6.26] - 2026-09-02: Eine fremde Webseite erkennt den Server nicht mehr an seiner Abweisung

### Geändert

- **HTTP:** Die 403 für eine fremde Herkunft trägt keine CORS-Kopfzeilen mehr
  (eine fremde Seite konnte sie lesen und daran erkennen, dass hier ein Server
  läuft); alle Antworten tragen `vary: origin` und `cache-control: no-store`.
  Der Rumpf wird je Anfrage einmal gelesen statt zweimal, die Telemetrie
  bleibt vollständig. Der Metrikport hat dieselben Rumpf- und Leerlaufgrenzen
  wie der MCP-Port.
- **SDK** `@modelcontextprotocol/sdk` 1.29.0 auf 1.30.0; `@types/bun` auf
  `^1.3.14` gepinnt statt `latest`.
- **Datenaufbau:** Verzeichnis und Arbeitskopie entstehen mit engen Rechten
  (0700/0600), liegen gebliebene Kopien abgestürzter Läufe werden entfernt;
  `download:lexicon` scheitert bei einer griechischen Zeile mit sieben Spalten
  statt still zu leeren.
- **CI:** neuer Job `guards` (Verweise auf Ungeteiltes, Em-Dash), `permissions`,
  Fristen und `concurrency` in `lint.yml`, Eingaben nur noch über `env:` in
  die Shell, `yamllint` gepinnt.
- **Aufgeräumt:** toter Code (`buildAliasMap`, ungenutzte Importe),
  „Unversehrtheitsprüfung" heißt Bestandsprüfung, veraltete Zahlen in
  `docs/` und ein Em-Dash im Verhaltenskodex.

## [0.6.25] - 2026-09-02: Der Editionsabgleich behauptet nichts mehr, was der Vers nicht hergibt

### Behoben

- **`bible_compare`:** Der Trenner `¦` zwischen zwei Lesarten einer TAGNT-Notiz
  wurde nicht getrennt, und der Abgleich fragte nur nach Vorkommen im Vers;
  beides erzeugte falsche Sätze in `quellenkonflikte`. Ein Satz fällt nur noch,
  wenn die Edition genau eine Form der Notiz führt (693 statt 1141 Sätze).
- **`bible_original`:** Robinson-Marker (Negation, Interrogativ, Komparativ,
  Superlativ, Krasis, attische Form, indeklinabel) und die Deklination der
  Possessivpronomen fehlten in der Morphologie von byzantine und tr.
- **`bible_crossrefs`:** `abschnitt_gekuerzt` steht auch bei teilweise geführter
  Zielspanne; die `parallelen_*`-Felder stehen im Ausgabeschema.
- **`bible_lookup`:** Eine umgekehrte Spanne (`"10-5"`) bekommt eine eigene
  Meldung statt still zu verschwinden; der Klammerhinweis greift auch bei `[`
  ohne `]`. Ein unbekannter `texttyp` am AT heißt im Hinweis „unbekannt".
  `BIBLE_DB_PATH` wird absolut aufgelöst.

### Geändert

- **Laufzeit, über stdio gemessen:** `bible_lookup` 8 auf 1 ms, `bible_search`
  bei häufigen Wörtern 210 auf 4 ms, Start 0,4 auf 0,3 s. Die Suche filtert über
  rowid-Blöcke und sperrt sich mit Reparaturbefehl, wenn der Index anders liegt.
  Die Konkordanz nennt an der Obergrenze 200, dass sie eine ist.
- **Tests:** 1059 Zusicherungen (vorher 918); der Schemaprüfer meldet nicht
  deklarierte Felder, Breitenlauf und `test:http` haben einen Wächter.

## [0.6.24] - 2026-08-29: Das README nennt alle sieben Umgebungsvariablen und sagt, was ungetestet ist

### Geändert (Dokumentation)

- **Die Betriebstabelle im README war unvollständig.** Sie führte vier
  Umgebungsvariablen, der Code kennt sieben: `MCP_HTTP_ALLOWED_ORIGINS`
  (`src/transport.ts`) fehlte ganz, `MCP_HTTP_HOST` und `MCP_METRICS_HOST`
  standen nur als Nebensatz in fremden Zeilen. Jetzt sieben Zeilen, jede mit
  ihrem Wert ohne Angabe.
- **Die Lizenzspalte der Übersetzungstabelle gab bei `SLT` die `attribution`
  statt der `license` aus `src/translations.ts` wieder**, bei `SCH` fehlte
  `ebible.org`. Beide Spalten stimmen jetzt mit dem überein, was unter `quellen`
  in jeder Antwort steht.
- **Zwei Zahlen stehen mit ihrer Messbedingung da**, die 26 Sekunden für den
  Datenaufbau (acht Schritte, vor den Parallelstellen) und die 11 % Abweichung
  zwischen TAGNT-Notiz und Editionstext (über 400 zufällig gezogene NT-Verse).
  Die unbelegten „rund 30 Sekunden" sind entfallen, und die acht
  Bezeugungs-Editionen sind einmal vollständig aufgezählt statt zweimal
  verschieden.
- **Neu: was der Server nicht ist und was worauf geprüft wurde.** Ein Abschnitt
  „Wofür der Server nicht gedacht ist" und eine Plattformtabelle in drei Stufen:
  Linux geprüft in der CI, macOS geprüft auf der Entwicklungsmaschine, Windows
  ungetestet.
- **HTTP-Transport, Umgebungsvariablen und Metrikport standen unter der
  Überschrift „Claude Desktop"** und haben jetzt einen eigenen Abschnitt
  „Betrieb".

Am Verhalten des Servers ändert sich nichts. Maßstab war
`README_QUALITY_STANDARDS.md` aus dem Workbench-Regelwerk.

## [0.6.23] - 2026-08-27: Die Release-Titel sagen, was die Fassung bringt

### Geändert

- **Jede Abschnittsüberschrift trägt hinter dem Datum eine Schlagzeile.**
  `release.yml` liest sie von dort und setzt daraus den Release-Titel; bisher
  stand auf jeder der 36 Release-Seiten allein die Versionsnummer. Titel und
  Notes stammen damit aus derselben Zeile und können nicht auseinanderlaufen.
  Die Titel der bereits veröffentlichten Fassungen sind nachgezogen.

### Behoben

- **Vier gemessene Zahlen sind richtiggestellt**, alle gegen den Baum des Tags
  geprüft, den der jeweilige Abschnitt beschreibt. In 0.6.22 fällt
  `src/server.ts` auf 2299 Zeilen, nicht auf 2270. In 0.6.12 geht `README.md`
  von 356 auf 307 Zeilen, nicht von 364 auf 313. In 0.6.14 wächst der
  Anweisungstext von 2316 auf 2481 Zeichen, nicht von 2287 auf 2450.
- **Die Schlussbilanz aus 0.6.22 geht auf stderr**, nicht ins Journal. Sie
  entsteht aus `console.error`; unter systemd landet sie im Journal, beim Start
  von Hand und über stdio nicht.
- Zwei Pfeile im Fließtext des Abschnitts zu 0.6.8 durch „auf“ ersetzt.

Am Verhalten des Servers ändert sich nichts. Die Abschnitte selbst bleiben, wie
sie standen: geändert sind allein die vier Zahlen, die beiden Pfeile und die
neuen Schlagzeilen.

## [0.6.22] - 2026-08-23: Der Dienst hinterlässt beim Beenden seine Zählerstände

### Hinzugefügt

- **Schlussbilanz beim Beenden.** Der Dienst schreibt bei `SIGTERM` und `SIGINT`
  eine Zeile mit Zählerständen, Version und Laufzeit auf stderr; bisher verwarf
  jeder Neustart die Zahlen spurlos. Nur im HTTP-Betrieb, weil über stdio ein
  Desktop-Client stderr in eine Datei umleitet.
- **Ein Wächter über die Testabdeckung:** `bun run test` meldet namentlich, wenn
  ein Werkzeug mit `outputSchema` in keinem Bündel aufgerufen wird.
- **`docs/README.md`** als Index über die Dokumentation, samt der Bedeutung von
  `status:`. Die Dateien unter `docs/` tragen dafür Frontmatter.

### Geändert

- **Der HTTP-Transport liegt in `src/transport.ts`.** `src/server.ts` fällt damit
  von 2789 auf 2299 Zeilen. Am Protokoll ändert sich nichts: `tools/list` ist vor
  und nach dem Schnitt byteweise gleich.
- `tsconfig.json` prüft nur noch `src/`, `tests/` und `scripts/`. Eine
  gitignorierte Datei daneben machte den Typecheck bisher rot.
- Die Grenzfälle in den Golden-Tests nehmen ihre Eingabewerte aus den
  `MAX_*`-Konstanten statt aus abgeschriebenen Zahlen.

### Hinweis für den Betrieb

Vor dem Ausrollen ist die Datenschutzerklärung um die Bilanzzeile zu erweitern:
Ihre Aufzählung der protokollierten Betriebsereignisse ist abschließend
formuliert.

## [0.6.21] - 2026-08-22: bible_crossrefs nennt die Parallelstellen einer Perikope

### Hinzugefügt

- **`bible_crossrefs` liefert Parallelstellen: das neue Feld `parallelen` aus
  der UBS Parallel Passage Database** (CC BY-SA 4.0, © 2023 United Bible
  Societies), 2193 Gruppen mit 5265 Stellen. Anders als `verweise` ist eine
  Gruppe eine geschlossene Menge ohne Richtung und ohne Bewertung: Synoptiker-
  Perikopen, Königs- und Chronik-Dubletten, alttestamentliche Zitate im Neuen
  Testament, formelhafte Wiederholungen. 387 Gruppen sind über
  `cross_references` gar nicht erreichbar; zu Markus 2,12 nennen die zehn
  bestbewerteten Verweise weder Lukas 5,25-26 noch Johannes 5,9.

  Geladen über `bun run download:parallels`, ein optionaler Schritt in
  `setup.ts`. Ohne ihn fehlt das Feld, und `bible_server_info` sagt es unter
  `bestand.parallelstellen`.

### Geändert

- Ein Vers ohne Querverweis, aber mit Parallelgruppe ist keine Fehlerantwort
  mehr. Betrifft 338 Verse.
- **Die Parallelstellen bekommen ihren Wortlaut vor den Verweisen** und nehmen
  höchstens 8 der 20 Verse, die beide Schlachter-Ausgaben je Abruf zulassen; das
  deckt 95,6 % der Fälle. Umgekehrt gingen sie dort regelmäßig ohne Text hinaus.
  Ein Verweis am Ende einer langen Liste kann dadurch Text verlieren, den er
  vorher hatte; `gekuerzt` und `hinweis` nennen beide Teile getrennt.
- **Im Alten Testament zählt die Quelle nach der hebräischen Bibel.** Jede
  Stelle trägt deshalb `locator`, die Referenz im Wortlaut der Quelle, und jede
  Antwort mit einem AT-Mitglied einen Vorbehalt im `hinweis`; `zaehlung_abweichend`
  markiert die betroffenen Stellen, sofern der Grundtext geladen ist.

## [0.6.20] - 2026-08-22: Die Deployments des gehosteten Dienstes stehen auf GitHub

### Hinzugefügt

- **Workflow `deployment-record`, der die Deployments des gehosteten Dienstes
  auf GitHub verzeichnet.** Ausgerollt wird weiterhin von Hand auf einen
  Server, den kein gehosteter Runner erreicht; der Workflow trägt das Ergebnis
  nach und weist es vorher nach: Die übergebene Versionsnummer muss als Tag
  existieren, die `package.json` an diesem Tag muss sie tragen, der öffentliche
  Endpunkt muss mit genau dieser Version antworten und `/health` mit 200. Fällt
  eine der vier Prüfungen durch, wird das Deployment als `failure` verzeichnet.

  Ausgelöst wird er von Hand (`workflow_dispatch`) nach einem Rollout. Er
  braucht kein Secret; `deployments: write` genügt.

## [0.6.19] - 2026-08-22: Die Herkunftsprüfsummen werden gegen Sollwerte gestellt

### Hinzugefügt

- **`bun run pruefe:quellen` stellt die Herkunftsprüfsummen gegen Sollwerte.**
  Die Download-Skripte schreiben seit 0.2.x eine SHA-256 je Quelle in die
  Tabelle `provenance`, gelesen wurde daraus bisher nur das Datum des jüngsten
  Abrufs. Die Summen selbst wurden nie verglichen, und eine stille Textänderung
  an einer Bibelquelle wäre damit unbemerkt in den Bestand gelangt. Die
  Sollwerte stehen jetzt als `quellen-pruefsummen.json` im Repository: 17
  Quellen, dazu ein Skript, das in beide Richtungen abgleicht und auch meldet,
  was in der Datenbank steht, aber nicht im Manifest. Abweichung endet mit Code
  1, eine fehlende oder nachweislose Datenbank mit Code 2.

- **CI-Job `data-absent`.** Er prüft, dass unter `data/` nichts versioniert ist
  und keine Datenbankdatei im Baum liegt. `.gitignore` allein leistet das nicht:
  Ignore-Regeln greifen nur bei ungetrackten Dateien.

### Geändert (Dokumentation)

- `README.md` nennt für den Herkunftsnachweis jetzt den Prüfbefehl statt nur die
  Prüfsummen, `docs/FEHLERBEHEBUNG.md` beschreibt vier Fehlerbilder der Prüfung,
  `docs/ENTSCHEIDUNGEN.md` begründet den beidseitigen Abgleich.

## [0.6.18] - 2026-08-20: Die Metriken sagen, seit wann ihre Zähler laufen

### Hinzugefügt

- **Zwei Angaben über den Prozess unter `/metrics`.**
  `bibelstudium_mcp_prozess_start_zeit_sekunden` nennt den Startzeitpunkt,
  `bibelstudium_mcp_prozess_info{version="…"}` die laufende Fassung. Beide sind
  Gauges und zählen nichts: Sie sagen, seit wann die Zähler daneben laufen, denn
  ein Neustart setzt die auf null. Ohne diesen Bezug liest sich eine kleine
  Summe wie geringe Nutzung statt wie ein junger Prozess. Die Version wird beim
  Start angemeldet und auf ihre Form geprüft; eine unerwartete Zeichenkette
  erscheint als `unbekannt`.

### Geändert (Dokumentation)

- `README.md` und `docs/ENTSCHEIDUNGEN.md` benennen die beiden Angaben. Dort
  steht auch, was die Auswertung über `increase()` an einem Neustart verliert:
  die Aufrufe zwischen dem letzten Abruf der Zähler und dem Neustart, also
  höchstens ein Abholintervall.

## [0.6.17] - 2026-08-18: Aufrufzahlen über einen eigenen Metrikport

### Ergänzt

- **Aufrufzähler für Prometheus, zuzuschalten über `MCP_METRICS_PORT`.** Ein
  zweiter Port liefert unter `/metrics`, wie oft jedes Werkzeug, jeder Prompt und
  jede Ressourcenart aufgerufen wurde, bei den Werkzeugen nach Ausgang getrennt
  (`ok`, `fehler`, `abgewiesen`, `ausnahme`). Ohne die Variable entsteht der Port
  nicht; `MCP_METRICS_HOST` überschreibt die Bindung an `127.0.0.1`.

  Gezählt werden ausschließlich Namen: keine Argumente, keine Bibelstelle, kein
  Suchbegriff, keine Ressourcen-URI, keine Quelladresse. Bei Ressourcen ist das
  Label die Art (`vers`, `kapitel`, `grundtext`); unbekannte Namen fallen auf
  `unbekannt`, damit ein fremder Aufrufer keine eigenen Zeitreihen anlegen kann.

  **Ein eigener Port statt eines Pfades neben `/mcp`**, weil ein Tunnel in aller
  Regel jeden Pfad eines Hostnamens auf den MCP-Port leitet: Dort antwortet
  `/metrics` weiterhin mit 404, und das ist in den Transporttests festgehalten.
  Ist der Metrikport nicht bindbar, meldet der Server das auf stderr und läuft
  ohne Zähler weiter.

### Geändert (Dokumentation)

- Die Client-Anweisungen unter `docs/anweisungen/` tragen eine Kopfzeile, die den
  Konnektor und das Namensmuster der Werkzeuge benennt.

## [0.6.16] - 2026-08-17: Der Server ist über die offizielle MCP-Registry findbar

### Ergänzt

- **Der Server ist in der offiziellen MCP-Registry gelistet**, als
  `de.bibelstudium-mcp/bibelstudium`. Der Eintrag verweist auf den gehosteten
  Endpunkt; Bundle und Selbstbau sind davon unberührt. Die Metadaten liegen in
  `server.json`, deren Feld `version` den Platzhalter `0.0.0` trägt: Die Zahl
  setzt der neue Workflow `registry-publish.yml` aus `package.json` ein, damit
  die Version weiterhin nur an einer Stelle lebt. Der Workflow läuft von Hand,
  nach dem Ausrollen, und bricht ab, wenn der Endpunkt eine andere Version
  meldet.

### Geändert (Dokumentation)

- **Die Lizenzangabe zur Schlachter 2000 benennt die Genehmigung.**
  `THIRD_PARTY_LICENSES.md` sagt jetzt, dass der gehostete Dienst die Ausgabe mit
  Genehmigung der Genfer Bibelgesellschaft anbietet. Die Aussage in `README.md`,
  alle Datenquellen seien Public Domain oder CC-BY, ist auf die Quellen
  eingegrenzt, die dieses Repository lädt.
- **`SECURITY.md` nennt die gehostete Instanz.** Das Sicherheitsmodell beschrieb
  bisher allein den stdio-Betrieb. Der neue Absatz benennt Tunnel,
  Ratenbegrenzung und die absichtlich fehlende Authentifizierung.
- Die Bun-Untergrenze 1.2.0 aus `README.md` ist jetzt gemessen statt abgeleitet:
  864 Golden-Zusicherungen, 57 über HTTP, 593 Schema-Prüfungen, alle grün.

## [0.6.15] - 2026-08-07: bible_concordance sagt, wenn ein texttyp nicht greift

### Geändert

- **`bible_concordance` sagt jetzt, wenn ein `texttyp` übergangen wurde.** Zu
  einer hebräischen Grundform oder H-Strong-Nummer gilt allein der WLC. Wird
  dazu eine NT-Edition mitgegeben, sagt der `hinweis` nun als Erstes, dass der
  Texttyp nur fürs NT gilt und fürs AT der hebräische WLC durchsucht wurde.
  Bisher sah die Antwort aus, als hätte sie die gewünschte Edition durchsucht.
  Wer `wlc` schickt oder `texttyp` weglässt, bekommt den Satz nicht.

### Geändert (Infrastruktur)

- **Der Release-Workflow baut gegen eine benannte Bun-Fassung statt gegen
  `latest`**, derzeit 1.3.14, und die Release-Notes nennen sie. Dieselbe Quelle
  mit anderer Bun-Fassung ergab bisher verschieden große Bundles: v0.6.14 wog
  aus der CI 36 682 583, lokal gebaut 40 125 110 Byte. `lint.yml` bleibt auf
  `latest`.
- `scripts/build-mcpb.ts` packt kein `mcpb/icon.png` mehr ein; die Datei gab es
  nie, der Zweig lief nie.

### Geändert (Dokumentation)

- Doppelpunktkonstruktionen in `README.md` und den Doku-Dateien in ganze Sätze
  aufgelöst, ohne eine Aussage zu ändern. Neuer Abschnitt in
  `docs/ENTSCHEIDUNGEN.md` zur gepinnten Bun-Fassung.

## [0.6.14] - 2026-08-06: Die Stellenangabe in der Form, in der man sie zitiert

### Ergänzt

- **`kurzref`: die Stellenangabe in der deutschen Kurzform**, neben dem
  bisherigen `reference`. Aus „Psalter 22,25" wird „Ps 22,25", aus
  „2 Korinther 8,9.13-15" wird „2Kor 8,9.13-15". `reference` bleibt unverändert.
  Das Feld tragen die vier Werkzeuge mit einer Kopf-Stellenangabe
  (`bible_lookup`, `bible_original`, `bible_crossrefs`, `bible_compare`) und
  damit auch die drei Textressourcen; in den Trefferlisten steht es bewusst
  nicht, dort wögen bis zu 200 weitere Zeichenketten je Antwort schwerer als der
  eine Handgriff.

  Alle 66 Kurzformen sind zugleich Aliase, die Angabe geht also unverändert
  wieder als `book` in ein Werkzeug hinein; ein Testfall hält das gegen die
  Aliastabelle. Die Schreibung folgt der deutschsprachigen Bibelarbeit
  (`1Mo`, `Ps`, `Röm`, `1Kor`, `1Thess`, `Offb`).

### Geändert (Dokumentation)

- **Der Anweisungstext nennt `kurzref` als Zitierform**, von 2316 auf 2481
  Zeichen. `tools/list` wächst mit den neuen Feldbeschreibungen von 20 181 auf
  21 017 Zeichen (gemessen über einen stdio-Client an `JSON.stringify(result)`).

## [0.6.13] - 2026-08-06: bible_server_info nennt die Bedingungen je Ausgabe

### Ergänzt

- **`bible_server_info` nennt die Bedingungen je Ausgabe**: `lizenz`, `nennung`
  und `verse_max` stehen jetzt neben Kürzel und Namen, dazu `kanon` (66 Bücher,
  ohne Apokryphen) und die Sprache des Lexikons (`en`). Beides stand bisher nur
  in `bible://uebersetzungen` oder in einer Fehlermeldung; ein Client, der
  Ressourcen nie abruft, kam nicht daran. Der Eintrag je Ausgabe wächst dadurch
  von 57 auf 92 bis 294 Zeichen, je nach Länge der geforderten Nennung.
- **`bible_compare` meldet eine fehlende Bezeugung**: Wo TAGNT keine Zeile führt
  (9 NT-Verse, darunter Joh 7,53), steht `bezeugung_fehlt` mit dem Grund, statt
  dass das Feld ersatzlos verschwindet.

### Geändert

- **Ausgaben mit Nennungspflicht sagen es im `hinweis`.** `bible_lookup`,
  `bible_search` und `bible_crossrefs` weisen darauf hin, dass die Nennung aus
  `quellen` in jedes Dokument mitgeht, das den Wortlaut übernimmt. Gemeinfreie
  Ausgaben bleiben unberührt.
- **Der `hinweis` von `bible_compare` verweist nur noch dann auf
  `schreibvariante` und `bedeutungsvariante`, wenn die Antwort sie führt.** Von
  13 950 aufgeführten Wörtern tragen 6194 eine solche Notiz (44,4 %); sonst sagt
  der Hinweis, dass die Art der Variante offenbleibt. Die Legende grenzt die
  acht Apparatzeugen von den verglichenen Editionen ab, insbesondere `Byz`.
- **`kjv_woerter` ist als Wiedergabe der King James gekennzeichnet**, nicht als
  Bedeutungsangabe. Der `hinweis` der Konkordanz trägt jetzt mehrere Sätze.

## [0.6.12] - 2026-08-06: Ein Endpunkt führt seine eigene Voreinstellung

### Ergänzt

- **`BIBLE_DEFAULT_TRANSLATION` setzt die Voreinstellung eines Endpunkts.** Ohne
  die Variable bleibt es bei Luther 1912. Ist der Wert unbekannt oder die Ausgabe
  in dieser Datenbank nicht geladen, fällt der Server auf Luther zurück und
  vermerkt das auf stderr, statt jeden Abruf ohne `translation` scheitern zu
  lassen. Die eingebaute Vorgabe bleibt `LUT`, weil sie jeder Installation zur
  Verfügung stehen muss.
- **`bible_server_info` nennt die wirksame Voreinstellung** im neuen Feld
  `voreinstellung`, wie `bible://uebersetzungen`. Auch `translation.default` und
  der Beschreibungstext in `tools/list` werden daraus abgeleitet: Ein Client, der
  Schema-Vorgabewerte materialisiert, sendet damit den richtigen.

### Geändert (Dokumentation)

- **`README.md` gestrafft**, von 356 auf 307 Zeilen. Die Beispielausgaben stehen
  jetzt in `docs/BEISPIELE.md`, die Dateitabelle in `CONTRIBUTING.md`, vier
  Absätze mit Protokoll-Interna in `docs/ENTSCHEIDUNGEN.md` und im Code. Die
  Übersetzungstabelle führt die Schlachter 2000 voran, mit einer Spalte, die
  sagt, wo eine Ausgabe verfügbar ist. Neu: eine Tabelle der drei
  Umgebungsvariablen.
- **`docs/anweisungen/claude-desktop.txt` von 3526 auf 2228 Zeichen gekürzt**,
  14 Regeln auf 9, ohne dass eine Verhaltensregel entfiel: Was die Antwort in
  `hinweis` und `lesehinweis` ohnehin sagt, stand dort ein zweites Mal. Der Text
  wird in jeder Sitzung geladen. Die Pflegeregeln dazu stehen neu in
  `docs/anweisungen/README.md`.

## [0.6.11] - 2026-08-06: Gekürzte Antworten und abweichende Verszählungen werden benannt

### Ergänzt

- **`bible_crossrefs` meldet die Kürzung je Verweis.** Reicht ein Ziel über mehr
  als vier Verse oder über eine Kapitelgrenze, steht nur sein Anfang im Wortlaut.
  Das neue Feld `abschnitt_gekuerzt` nennt `verse_gezeigt` und, wo die Länge
  feststeht, `verse_gesamt`. Bisher trug `verse_einzeln` stillschweigend vier von
  neun Versen, während der `lesehinweis` verlangte, daraus vollständig zu
  zitieren; kapitelübergreifend fehlte das Feld ganz. Der Fall greift schon beim
  Vorgabelimit.
- **`bible_lookup` nennt abweichende Verszählungen.** In 140 der 1190 Kapitel
  weicht die Verszahl zwischen den Ausgaben ab: 3. Mose 6 hat in Elberfelder,
  Menge und Schlachter 2000 23 Verse, in Luther und Schlachter 1951 dagegen 30.
  Dieselbe Stellenangabe trifft dort je Ausgabe eine andere Textstelle. Der
  `hinweis` sagt es und nennt die Länge je Ausgabe; eine Zuordnung von Vers zu
  Vers liegt nicht vor, der Abgleich geht über den Wortlaut.

### Behoben

- **Der Klammerhinweis lief auf die eigenen Kürzungsmarken an.** `… [bis V. n]`
  und `… [Abschnitt bis c,v]` tragen eckige Klammern und lösten damit den Satz
  aus, solche Klammern seien „keine Einfügung dieses Servers". In Luther,
  Schlachter 1951 und Elberfelder gibt es keinen einzigen Vers mit eckigen
  Klammern, dort war er stets falsch.
- **Der Titel „Weisheit" wird als apokryph erkannt.** Bisher griff nur die lange
  Form „Weisheit Salomos", obwohl die Meldung den kurzen Titel selbst aufzählt.

### Geändert (Dokumentation)

- `docs/anweisungen/claude-desktop.txt` um zwei Regeln ergänzt (Kürzungsmarke
  nicht mitzitieren, abweichende Verszählung nicht als Übersetzungsvergleich
  lesen), `README.md` und `docs/ENTSCHEIDUNGEN.md` nachgezogen.

## [0.6.10] - 2026-08-06: Vier verschwiegene Kürzungen werden gemeldet

### Ergänzt

- **`bible_crossrefs` nennt in `gesamt`, wie viele Querverweise es zu der Stelle
  gibt**, unabhängig von `limit`. Bisher kürzte das Werkzeug still: 1. Mose 1,1
  führt 62 Verweise, geliefert wurden 10 (Vorgabe) oder 30 (Maximum), und die
  Antwort sagte es nirgends. Betroffen waren 13 548 der 29 364 Verse mit
  Verweisen bei der Vorgabe, 1166 auch beim Maximum. Der `hinweis` nennt die
  Kürzung jetzt ebenfalls, mit dem Ausweg, den der Aufrufer tatsächlich hat.

### Behoben

- **`bible_lookup` weist unlesbare Segmente in `verses` ab, statt sie zu
  verschlucken.** `"16,abc"` kam als ein Vers zurück, ohne Hinweis und ohne
  Fehler; `"abc"` allein nannte eine Bedingung, die gar nicht geprüft war. Beide
  bekommen jetzt dieselbe Meldung zur Form. Gilt ebenso für die Vorlage
  `bible://vers/…`.
- **`bible_concordance` meldet, wenn eine Edition keine Strong-Nummern führt.**
  Eine Strong-Suche in `sblgnt` kann nichts finden (0 von 137 554 Wörtern), riet
  bisher aber dazu, eine Strong-Nummer zu verwenden. Die Suche über `lemma`
  bleibt dort möglich und wird genannt.
- **`bible_search` fordert nicht mehr zum Erhöhen von `limit` auf**, wenn `limit`
  bereits auf der Obergrenze 50 liegt.

## [0.6.9] - 2026-08-06: Die Lizenzangabe zur Schlachter 2000 nennt die Bedingung statt des Vertrags

### Geändert

- **Die Angaben zur Schlachter 2000 nennen die Verfügbarkeit, nicht die
  Vereinbarung dahinter.** Das Feld `lizenz` liefert bei `SLT` jetzt „Mit
  Genehmigung der Genfer Bibelgesellschaft" statt einer Beschreibung des
  Vertragsumfangs; `nennung` bleibt unverändert. Ebenso gekürzt in `README.md`
  und `THIRD_PARTY_LICENSES.md`. Was ein Aufrufer braucht, ist die Bedingung
  und die Namensnennung, nicht die Reichweite eines Vertrags. Der Abschnitt zu
  0.6.8 beschreibt Letztere noch; er bleibt als Stand seines Releases stehen.

- Die Ausgabe ist über den gehosteten Dienst verfügbar. Eine selbst aufgebaute
  Datenbank führt sie weiterhin nicht, `bible_setup` lädt sie nicht.

## [0.6.8] - 2026-08-06: Die Schlachter 2000 ist dokumentiert, die Testsuite gehärtet

### Ergänzt

- **Die Schlachter 2000 ist dokumentiert.** `README.md` und
  `THIRD_PARTY_LICENSES.md` nennen die Ausgabe, ihre Namensnennung
  (© 2000 Genfer Bibelgesellschaft) und die Grenze, die sie von den übrigen vier
  trennt: Es gibt sie **allein über den gehosteten Dienst**. Weder das
  MCPB-Bundle noch eine selbst aufgebaute Datenbank führen sie, denn
  `bible_setup` fragt sie nirgends ab und ihre Quelldateien sind nicht Teil
  dieses Repositories. Die Schlachter **1951** ist davon unberührt: CC BY 4.0,
  überall enthalten. Beide Ausgaben geben höchstens 20 Verse je Abruf im
  Wortlaut aus; im README stand diese Grenze bisher nur für die 1951er.

- **113 Zusicherungen in den Golden-Tests, Messlatte 510 auf 623**, dazu zehn im
  HTTP-Test (47 auf 57). Sie schließen gemessene Lücken: der datenlose Zustand
  hatte keine Zusicherung über `tools/list`, `bible_server_info` oder einen
  unbekannten Werkzeugnamen; die nachsichtige Wandlung von `chapter: "3"` war
  ungedeckt, ebenso die AT-Abweisung von `bible_compare`, fünf Abweisungen von
  `bible_concordance`, beide Ellipsen von `bible_crossrefs` und der Phrasenzweig
  der Suche. `MAX_CHAPTER`, `MAX_VERSE`, `MAX_BOOK_LENGTH` und
  `MAX_QUERY_LENGTH` haben jetzt je einen Fall **an** der Grenze, nicht nur
  dahinter. Über HTTP werden Inhaltstyp, CORS-Werte und der Antwortrumpf
  geprüft, wo bisher der Statuscode die ganze Aussage war.

### Geändert

- Zwei bestehende Zusicherungen. `bible_server_info` wurde auf „kein Pfad" nur
  gegen `/opt/` geprüft, das auf keiner beteiligten Maschine vorkommt; geprüft
  wird jetzt dieselbe Liste, die für Ressourcen gilt. Und der Fall „unbekannter
  Prompt" rief `word-study` **ohne Argument** auf, traf also einen anderen
  Zweig; der unbekannte Name steht jetzt daneben.

- `lacks()` normalisiert wie `has()` nach NFC.

## [0.6.7] - 2026-08-06: Die drei Buchprüfungen liegen in einem Helfer

### Geändert

- **Die drei Buchprüfungen liegen in einem Helfer.** `requireBookName` in
  `werkzeug-helfer.ts` prüft Anwesenheit, Typ und Länge des Arguments `book` und
  bedient damit `bible_lookup`, `bible_original`, `bible_compare` und
  `bible_crossrefs`. Die Reihenfolge ist dadurch an einer Stelle festgelegt statt
  viermal nachgebaut; die Meldung „is required" bleibt beim Werkzeug, weil sie
  dessen eigene Beispiele trägt. **Am Verhalten ändert sich nichts:** alle
  Fehlermeldungen sind zeichengleich zur Vorfassung, über stdio geprüft.

- **`docs/ENTSCHEIDUNGEN.md` ist nach Thema gegliedert** statt nach Datum, mit
  Inhaltsverzeichnis. Die Begründungen zum Zuschnitt der Module sind
  herausgenommen: Sie betreffen die Anordnung des Codes, nicht sein Verhalten.

### Ergänzt

- Sechzehn Zusicherungen zu den Buchprüfungen; die Messlatte der Golden-Tests
  steigt von 494 auf 510. Sie schließen drei gemessene Lücken: der zu lange
  Buchname war nur in einem Werkzeug geprüft, die „is required"-Meldung nur in
  einem und dort nur als Teilstring, ein falsy Nicht-String in keinem.

## [0.6.6] - 2026-08-05: Der Laufzeitcode liegt unter src/

### Geändert

- **Der Laufzeitcode liegt jetzt unter `src/`.** `server.ts` und die acht Module
  sind dorthin gewandert, `handlers/` nach `src/handlers/`. In der Wurzel bleiben
  die zwölf Dateien, die dort hingehören: README, LICENSE, CHANGELOG,
  `package.json`, `tsconfig.json` und ihresgleichen. Anlass war eine Asymmetrie
  aus 0.6.4: `handlers/` lag als Verzeichnis gleichrangig neben `server.ts`.

  **Wer den Server über eine eigene Konfiguration startet, passt den Pfad an**:
  aus `.../bibelstudium-mcp/server.ts` wird `.../bibelstudium-mcp/src/server.ts`.
  Ebenso bei einem Aufruf von Hand (`bun run src/server.ts`). Das MCPB-Bundle ist
  nicht betroffen, es startet ein eigenständiges Binary. `bun run start` und alle
  übrigen `package.json`-Skripte ebenfalls nicht.

  Kein Verhalten ändert sich. Die Datenbank liegt weiterhin in `data/` neben der
  Repository-Wurzel; der Pfad wird an einer einzigen Stelle bestimmt und ist
  mitgezogen.

## [0.6.5] - 2026-08-05: Fehlermeldungen nennen die tatsächlich verletzte Bedingung

### Behoben

- **Fehlermeldungen nennen jetzt die tatsächlich verletzte Bedingung.** Wer
  `book` mit einem falschen Typ schickte (`{"book": 123}`), bekam von
  `bible_lookup`, `bible_original`, `bible_crossrefs` und `bible_compare`
  „'book' is required", obwohl das Feld gesetzt war; die Meldung schickte damit
  auf die Suche nach einem fehlenden Feld statt nach einem falschen Typ. Am
  irreführendsten war `bible_search`: Dort steckten drei Bedingungen in einer
  Prüfung, sodass ein 150 Zeichen langer Suchausdruck „'query' is required (max
  100 characters)" bekam, obwohl er gesetzt und eine Zeichenkette war und allein
  die Länge verletzte.

  Anwesenheit, Typ und Länge sind jetzt getrennte Prüfungen mit je eigener
  Meldung. Die Aufforderung „is required" bleibt bei ihrem Werkzeug, weil sie
  dessen eigene Beispiele trägt. Gültige Aufrufe verhalten sich unverändert; wer
  Fehlertexte auswertet, prüfe die drei neuen Wortlaute.

## [0.6.4] - 2026-08-05: Jedes Werkzeug hat seine eigene Datei

### Geändert

- **Jedes Werkzeug hat jetzt eine eigene Datei.** Die sechs Lesewerkzeug-Handler
  stehen unter `handlers/`, benannt nach dem Werkzeug, das sie bedienen; was
  mehrere von ihnen teilen (Ergebnisformen, Buchauflösung samt Grenzen und
  Meldungen, die beiden Nutzlasten), steht in `werkzeug-helfer.ts`. `server.ts`
  schrumpft von 3857 auf 2360 Zeilen, von 17 auf 10 Abschnitte, und trägt noch
  die Ausgabeschemata, die Werkzeugliste, Prompts, Ressourcen, `bible_setup`,
  die Verteilung der Anfragen und den Start. `bible_lookup` hat dabei aus dem
  Rest-Fall des Dispatch einen benannten Handler bekommen wie die übrigen fünf.

  Kein Verhalten ändert sich, keine Ausgabe und keine Meldung; Startzeit
  unverändert. Belegt über sieben eingebaute Fehler, jeder rot im vorab
  benannten Testbündel, dazu ein Lauf gegen das kompilierte Binary.

### Behoben

- **Die Meldung „No verses found" entsteht wie jeder andere Werkzeugfehler.**
  Sie war als einzige von Hand zusammengesetzt. Die Antwort ist zeichengleich;
  die Absicherung dafür fehlte bisher ganz und ist nachgeholt. Die Messlatte in
  `bun run test` steigt von 475 auf 478.

## [0.6.3] - 2026-08-05: Zwei gemeldete Testlücken sind geschlossen

### Hinzugefügt

- **Neun Zusicherungen für zwei Lücken, die 0.6.2 gemeldet hat.** Die
  Voreinstellung von `bible_original` ist jetzt geprüft: Ein Aufruf ohne
  `texttyp` auf ein neutestamentliches Buch muss den byzantinischen
  Mehrheitstext liefern. Gewählt ist dafür 1Joh 5,7, wo die drei NT-Editionen
  weit auseinandergehen, sodass eine verrutschte Vorgabe auch an der Wortzahl
  auffällt. Für `bible_search` ist die ausgelieferte Trefferliste geprüft, mit
  Buchfilter und ohne: dass jeder gelistete Vers im gesuchten Buch steht und
  jeder den Treffermarker trägt. Bisher deckten alle Zusicherungen nur die
  Zähl- und Scan-Abfragen ab.

  Gegenprobe über eingebaute Fehler: Beide Verfälschungen, die in 0.6.2 grün
  blieben, werden jetzt rot. Die Messlatte in `bun run test` steigt von 466 auf
  475. Am Serververhalten ändert sich nichts.

## [0.6.2] - 2026-08-05: Die Datenschicht hat server.ts verlassen

### Geändert

- **Die Datenschicht hat `server.ts` verlassen.** Datenbankverbindung,
  Unversehrtheitsprüfung und alle 20 vorbereiteten Statements stehen jetzt in
  `db.ts`, die vier Grundtext-Editionen samt Lizenzangaben und
  Texttyp-Auflösung in `editions.ts`. Die Datei schrumpft von 4417 auf 3857
  Zeilen, von 26 auf 17 Abschnitte. Kein Verhalten ändert sich, keine Ausgabe
  und keine Meldung; Startzeit unverändert bei 0,27 Sekunden.

  Belegt ist das nicht über die gleichbleibende Zahl der Zusicherungen, sondern
  über vier eingebaute Fehler. Drei wurden im vorab benannten Bündel rot. Der
  vierte blieb grün und hat eine Lücke gefunden, die älter ist als der Umbau:
  Die Voreinstellung von `bible_original` auf den byzantinischen Text ist von
  keiner Zusicherung gedeckt, ebenso wenig der Inhalt der Trefferliste von
  `bible_search`. Beides ist festgehalten, nicht geschlossen.

### Geändert (Dokumentation)

- Die Architekturtabelle im README führt `db.ts` und `editions.ts`; die
  Herleitung des Schnitts steht in `docs/ENTSCHEIDUNGEN.md`.

## [0.6.1] - 2026-08-05: Ein Testbündel je Werkzeug

### Geändert

- **Die Golden-Tests sind ein Bündel je Werkzeug.** `bun run test` fährt
  unverändert alles, sammelt die Fälle aber aus zwölf Dateien unter
  `tests/golden/` ein; der geteilte Kern liegt in `tests/lib/`. Jedes Bündel ist
  auch einzeln lauffähig (`bun run tests/golden/lookup.ts`). Aufrufe sind
  benannt statt positionsgebunden: Ein entfallener oder vertippter Fall ist
  seither ein Übersetzungsfehler, wo vorher jede Zusicherung darunter lautlos
  auf die falsche Antwort rutschte.
- **Drei zustandsfreie Blöcke haben `server.ts` verlassen**: `morphology.ts`
  (die drei Kodierschemata), `verse-budget.ts` (die Wortlaut-Grenze),
  `greek-diff.ts` (Editionsvergleich). Die Datei schrumpft von 4974 auf 4417
  Zeilen. Kein Verhalten ändert sich, keine Ausgabe und keine Meldung.

### Hinzugefügt

- Zwei Zusicherungen zum Klammerhinweis der Suche. `bracketHints` läuft an drei
  Stellen, geprüft war nur eine; ein Hinweis aus allen Treffern statt aus den
  ausgelieferten Versen wäre unbemerkt geblieben.

## [0.6.0] - 2026-08-05: text ist kein Pflichtfeld mehr, wo die Wortlaut-Grenze greift

### Geändert (nicht abwärtskompatibel)

- **`verweise[].text` in `bible_crossrefs` und `verse[].text` in `bible_search` stehen nicht mehr in `required`.** Eine Ausgabe kann eine Höchstzahl Verse führen, die eine Antwort im Wortlaut tragen darf; jenseits davon bleibt die Stellenangabe stehen und das Textfeld entfällt. Wer `text` bisher als gesetzt annahm, prüft es jetzt. `bible_crossrefs` lässt das Feld auch dann weg, wenn der Zielvers in der gewählten Übersetzung fehlt; vorher stand dort eine leere Zeichenkette.
- **Schlachter 1951 gibt je Abruf höchstens 20 Verse im Wortlaut aus**, gleich mit welchem Werkzeug: ein freiwilliges Entgegenkommen gegenüber der Genfer Bibelgesellschaft. Luther 1912, Elberfelder 1871 und Menge 1939 sind nicht betroffen. Gekürzt wird meldend, nie still: `reference` nennt die gelieferten Verse, `hinweis` den Grund.

### Hinzugefügt

- Bedingtes Feld **`gekuerzt`** an `bible_lookup`, `bible_crossrefs` und `bible_search` mit `verse_max`, `im_wortlaut` und `ohne_wortlaut`.
- **`verse_max`** je Ausgabe in `bible://uebersetzungen`; `null` heißt: keine Grenze.

## [0.5.16] - 2026-08-05: Fußnoten der Ausgabe und die Schlachter 2000

### Hinzugefügt

- **Fußnoten der Ausgabe** als bedingtes Feld `fussnoten` an `bible_lookup` und den beiden Textressourcen. Jeder Eintrag trägt `vers`, die Stellenangabe der Ausgabe selbst (`stelle`) und `text`. Das Feld erscheint nur, wenn die abgerufenen Verse eine Anmerkung tragen, und steht deshalb **nicht** in `required`. Es ist die Stimme der Ausgabe, nicht die des Servers: `hinweis` bleibt davon getrennt.

- **Schlachter 2000** (`SLT`) als fünfte Übersetzung, mit 31 171 Versen und 1220 Fußnoten an 1134 Versen. Sie ist die einzige, die nicht über ein Download-Skript zu holen ist: Ihre Quelldateien kommen vom Verlag. `bun run import:slt` liest sie ein, neue Tabelle `verse_notes`. `bible_server_info` meldet den Bestand als `zusatzdaten.fussnoten`.

### Geändert

- **`translations.ts` hat ein Feld `quelle`.** Die Registry war zugleich die Arbeitsliste von `bun run download`; eine Ausgabe, die nicht bei bolls.life liegt, hätte damit jeden Erstaufbau abgebrochen, auch den über `bible_setup`.

- **`bible_lookup`, `bible_crossrefs` und `bible_search` nennen in ihren Fehlermeldungen nur noch geladene Übersetzungen** und verweisen nicht mehr auf `bun run download`, wo es diesen Weg nicht gibt.

## [0.5.15] - 2026-08-03: Die Origin-Prüfung gilt für alle Pfade

### Behoben

- **Die Origin-Prüfung gilt jetzt für alle Pfade.** Sie stand hinter `/health` und hinter der Pfadprüfung und war damit für `/health` wirkungslos: Eine beliebige Webseite konnte per JavaScript erfahren, dass auf einem lokalen Port dieser Server läuft, und seinen Zustand samt Störungsgrund auslesen. Die Spezifikation verlangt die Prüfung für **alle** eingehenden Verbindungen. Aufrufe ohne `Origin`-Kopf sind unverändert, betroffen ist allein `fetch()` aus fremder Seite.

- **`/mcp` und `/health` nehmen nur noch die Methoden an, die sie brauchen.** Auf `/mcp` antwortet alles ausser `POST` und `OPTIONS` mit 405 und `Allow: POST, OPTIONS`; auf `/health` gilt dasselbe für alles ausser `GET`, `HEAD` und `OPTIONS`. Vorher meldete derselbe Pfad dreierlei: `GET` bekam `Allow: POST, OPTIONS`, `HEAD`, `PUT` und `PATCH` bekamen aus dem SDK `Allow: GET, POST, DELETE`, und `DELETE` bekam 200. **`DELETE /mcp` liefert deshalb 405 statt 200**; ein zustandsloser Server hat keine Sitzung zu beenden, und die Spezifikation erlaubt die Antwort ausdrücklich.

- **`access-control-allow-methods` wird je Pfad gesetzt** statt global, und aus derselben Konstante wie die `Allow`-Kopfzeile, damit beide nicht auseinanderlaufen können. Die Vorabanfrage steht jetzt hinter der Pfadprüfung: Auf einen unbekannten Pfad antwortet sie mit 404 statt mit 204 und einer Methodenliste. `access-control-allow-origin: *` ist unverändert.

### Hinzugefügt

- **`bun run test:http`** (`tests/test-http.ts`), 47 Zusicherungen über den HTTP-Transport: Statuscodes je Methode, die Werte der `Allow`-Kopfzeilen, Origin in beiden Richtungen, Vorabanfrage, Zustandsauskunft, unbekannte Pfade. Braucht **keine** Datenbank, anders als `bun run test`.

## [0.5.14] - 2026-08-03: GET /mcp beendet die Wiederverbindungsschleife

### Behoben

- **`GET /mcp` antwortet mit 405 statt 200** und trägt `Allow: POST, OPTIONS`. Die 200 mit leerem Rumpf war keine der beiden Antworten, die die Spezifikation an dieser Stelle zulässt, und der SDK-Client konnte sie nur als eröffneten Strom lesen: Er übergab an den Stream-Handler, der Rumpf endete sofort, und die Wiederverbindung lief mit ihrem Grundwert von 1000 ms endlos weiter. `maxRetries: 2` griff nicht, weil der Zähler gescheiterten Verbindungen gilt und eine 200 als geglückt zählt.

  Die Schleife erzeugte ein Vielfaches der echten Anfragen, jede ohne Nutzlast.

  **Für Clients ändert sich nichts an den Werkzeugen.** Der GET-Kanal ist laut Spezifikation eine Kann-Bestimmung; dieser Server sendet ohnehin keine server-initiierten Nachrichten, und der SDK-Client behandelt 405 ausdrücklich als erwarteten Fall und arbeitet mit POST weiter. Betroffen ist allein der HTTP-Modus, stdio ist unberührt.

## [0.5.13] - 2026-08-03: Die Codekommentare sind deutsch

### Geändert (Dokumentation)

- **Alle Codekommentare sind auf Deutsch umgestellt**, in allen 21 `.ts`-Dateien und in einem Zug. Gemessen danach: 1147 Kommentarzeilen eindeutig deutsch gegen 24 eindeutig englisch, wo es vorher 1190 englische gegen 69 deutsche waren. Die 24 verbliebenen sind wörtliche Zitate fremder Meldungen und der Spezifikation; ein übersetztes Zitat wäre keines mehr.

  **Kein Verhalten ändert sich.** Mechanisch nachgewiesen: Beide Stände durch denselben Transpiler ergeben denselben Code, Datei für Datei. Kein Bezeichner, keine Zeichenkette, keine Tool-`description` und keine Fehlermeldung ist angefasst; die deutschen Ausgabetexte sind zeichengleich. Typecheck grün, Golden-Tests bei 313 von 313.

  Beim Umstellen wurde redigiert, nicht nur übersetzt: Kommentare, die nur den Code nacherzählten, sind kürzer, und Codekommentare fallen jetzt unter die Em-Dash-Regel dieses Repositories (kein `—` mehr in einem Kommentar). Zwei Zahlen sind dabei richtiggestellt worden, die von „sechs Werkzeugen" sprachen, wo es sieben sind. Wer `git blame` benutzt, setzt einmalig `git config blame.ignoreRevsFile .git-blame-ignore-revs`, siehe `CONTRIBUTING.md`.

## [0.5.12] - 2026-08-02: Der Preis der Fehlercode-Umstellung ist gemessen

### Geändert (Dokumentation)

- **Der Preis der Fehlercode-Umstellung aus 0.5.11 ist gemessen und festgehalten.** Claude Code deutet `-32602` bei `resources/read` als „nicht gefunden" und ersetzt den Meldungstext des Servers durch eine eigene Zeile samt dem Rat, die Ressourcenliste neu zu laden. Unter `-32603` kam der Servertext wörtlich an. Gemessen am 02.08.2026 gegen den ausgerollten Endpunkt vor und nach dem Ausrollen, an zwei Fehlerarten, bei zeichengleichem Servertext.

  Betroffen sind allein die Ressourcen und allein dieser Client: Prompts geben ihre Meldung weiterhin im Wortlaut aus, Werkzeuge liefern ihre Fehler ohnehin als Ergebnis mit `isError`. Wer den vollen Text braucht, stellt dieselbe Frage über `bible_lookup`. Für Claude Desktop und claude.ai ist es nicht gemessen. Am Code ändert sich nichts, der Fehlercode bleibt `-32602`; die drei Auswege stehen in `docs/ENTSCHEIDUNGEN.md`, die Nutzersicht in `docs/FEHLERBEHEBUNG.md`.

## [0.5.11] - 2026-08-02: Fehler des Aufrufers melden -32602 statt -32603

### Behoben

- **Fehler des Aufrufers melden `-32602` (Invalid params) statt `-32603` (Internal error).** Betroffen sind 19 Stellen: unbekanntes Werkzeug, unbekannter Prompt, fehlendes oder zu langes Prompt-Argument und jede fehlerhafte Ressourcen-URI. Die Spezifikation nennt `-32602` für Prompts ausdrücklich; ein interner Fehler lag in keinem der Fälle vor.

  **Kein Meldungstext ändert sich.** Wer auf den Wortlaut prüft, merkt nichts; wer auf `-32603` prüft, muss umstellen. Die Werkzeuge bleiben ebenfalls unverändert: Ein unbekanntes Buch ist weiter ein Ergebnis mit `isError` und Prosa. `-32603` bleibt der Instanz ohne Bibeldatenbank vorbehalten, das ist ein Zustand des Servers und kein Fehler der Anfrage. Der Golden-Test prüft 313 statt 291 Zusicherungen.

### Geändert (Dokumentation)

- `docs/TYPESCRIPT.md`: sieben Konventionen für Codekommentare, darunter Sprache (Deutsch, außer Bezeichnern und den englischen Tool-Beschreibungen), Länge und Abgrenzung zu `docs/ENTSCHEIDUNGEN.md`. Der Bestand ist noch überwiegend englisch, die Umstellung steht aus.
- `docs/ENTSCHEIDUNGEN.md`: Begründung der Fehlercodes samt Messung, warum dafür nicht `McpError` verwendet wird, und warum `DELETE` weiter mit 200 antwortet.

## [0.5.10] - 2026-08-02: Die Prompts tragen deutsche Anzeigenamen

### Hinzugefügt

- Die drei Prompts tragen einen deutschen Anzeigenamen im Feld `title`: „Wortstudie", „Textvarianten prüfen", „Übersetzungen vergleichen". Ein Client zeigt ihn im Auswahlmenü, das der Nutzer liest; angesprochen werden die Prompts weiterhin über ihre unveränderten Bezeichner. `prompts/list` wächst dadurch von 972 auf 1060 Zeichen. Die Prompt-Argumente bekommen keinen Titel, das Protokoll sieht dort keinen vor.

### Hinzugefügt (Dokumentation)

- `docs/FEHLERBEHEBUNG.md` erklärt, warum sich eine Ressource nicht anhängen lässt. Enthält der Servername Leerzeichen, setzt die Vervollständigung in Claude Code ein Anführungszeichen, das die dokumentierte Form nicht kennt, und der Inhalt kommt nicht an; ein lokaler Eintrag desselben Endpunkts unter kurzem Namen behebt es. Die URI-Vorlagen sind über `@` gar nicht erreichbar, wohl aber über `resources/read`. Beides gemessen am 02.08.2026 in Claude Code, für Claude Desktop und claude.ai nicht.

## [0.5.9] - 2026-08-02: Ressourcen als dritte MCP-Primitive

### Hinzugefügt

- **Ressourcen als dritte MCP-Primitive.** Vier feste Einträge (`bible://buecher`, `bible://uebersetzungen`, `bible://editionen`, `bible://quellen`) und drei URI-Vorlagen für Kapitel, Verse und Grundtext. Werkzeuge und Prompts wählt das Modell, eine Ressource hängt der Nutzer selbst an.

  Der Bibeltext liegt in den Vorlagen, nicht in der Liste: `resources/list` kostet 939 Zeichen, `resources/templates/list` 947, gegen 15 171 für `tools/list`. Allein die 66 Bücher aufzuzählen wären rund 13 000 Zeichen mehr, und ein ganzes Buch wäre nicht auslieferbar (größtes: 260 990 Zeichen). Grundtext deshalb je Vers, nicht je Kapitel.

  Text-Ressourcen tragen `verse_einzeln` statt eines zusammengesetzten `text`: eine angehängte Ressource wird zitiert, und eingebettete Versnummern wurden nachweislich mit abgeschnitten. Beide Felder kosteten das 2,57-Fache, `verse_einzeln` allein das 1,58-Fache (Psalm 119, Luther). Jede Ressource mit Text trägt ihre `quellen`.

  Ohne Datenbank sind beide Listen leer und ein Abruf wird abgewiesen, über HTTP mit anderem Wortlaut als über stdio. `bible_lookup` und `bible_original` antworten unverändert; der Golden-Test prüft jetzt 284 statt 199 Zusicherungen.

- **`bible_server_info` nennt die Ressourcen und Vorlagen.** Ob ein Client `resources/templates/list` überhaupt abruft, ist nicht belegt; diese Auskunft ist der Kanal, der das Modell nachweislich erreicht. Kosten: 359 Zeichen in der Antwort, 202 in `tools/list`. Aus denselben Konstanten wie die Listen, deshalb können beide nicht auseinanderlaufen.

## [0.5.8] - 2026-08-02: Die Lesewerkzeuge liefern ihr Ergebnis auch strukturiert

### Hinzugefügt

- **Die sieben Lesewerkzeuge deklarieren ein `outputSchema` und liefern ihr Ergebnis zusätzlich als `structuredContent`** (MCP-Revision 2025-06-18). Ein Konsument findet damit ein Feld, statt Text zu zerlegen; wenige Felder tragen eine Beschreibung, und zwar genau die, bei denen Konsumenten nachweislich danebengegriffen haben (`treffer` gegen `vorkommen_gesamt`, `warnung`, `verse_einzeln`, die Quellentreue von `wort`). Der Textblock bleibt zeichengleich, ein Client ohne Kenntnis der Neuerung sieht dasselbe wie zuvor. Fehlerantworten bleiben reiner Text und tragen kein `structuredContent`.

  Preis: `tools/list` wächst von 7201 auf 14969 Zeichen, eine Antwort um 63 bis 80 Prozent, weil die Nutzlast zweimal übertragen wird. `bible_setup` bleibt bewusst ohne Schema.

  `required` nennt je Werkzeug nur Felder, die in jedem Erfolgsfall dastehen; für jedes bedingte Feld gibt es einen Testfall. Der Golden-Test prüft jetzt jede Antwort gegen ihr Schema und den Validator gegen fünf bekannt kaputte Antworten.

### Behoben (Dokumentation)

- Die Werkzeugtabelle in `README.md` führte `bible_server_info` nicht auf, und zwei Stellen sprachen weiter von „sechs Werkzeugen".

## [0.5.7] - 2026-08-02: Die Prompts nennen den geladenen Bestand statt einer festen Liste

### Geändert

- **Die drei Prompts nennen den geladenen Bestand statt einer festen Liste.** `translation-compare` führte „LUT, SCH, ELB, MB" wörtlich, `variant-check` drei Editionen und die TAGNT-Bezeugung; eine Instanz, der davon etwas fehlt, wurde damit zu Aufrufen aufgefordert, die fehlschlagen müssen. Übersetzungen und Editionen erscheinen jetzt mit Namen, nicht als bloße Kürzel.
- **Die Prompts benennen die Felder, die die Antworten wirklich tragen.** `word-study` verwies auf „Gloss, Definition, Abbott-Smith", während die Antwort `kurzbedeutung`, `bedeutung` und `lexikon` führt, und trennt jetzt `gesamt` (Vorkommen) von `verse` (Verse). `variant-check` nennt `warnung`, `quellenkonflikte` und `in_dieser_db` ausdrücklich: die Vorbehalte, die sonst tief in der Antwort stehen bleiben.

### Behoben

- Ein fehlendes Pflichtargument erzeugte einen Prompt mit einer Lücke im Text und meldete Erfolg. `prompts/get` weist ihn jetzt unter Nennung des Feldes zurück, begrenzt Argumente auf 100 Zeichen und faltet Zeilenumbrüche.
- Das MCPB-Manifest nannte die Prompt-Argumente `wort` und `stelle`; sie heißen `word` und `reference`.

## [0.5.6] - 2026-07-29: Der HTTP-Modus vermerkt die Protokollfassung seiner Aufrufer

### Hinzugefügt

- Der HTTP-Modus vermerkt auf stderr, in welcher Protokollfassung ein Aufrufer spricht: eine Zeile je Fassung, nicht je Anfrage, höchstens 20 Fassungen. Ein Zugriffsprotokoll ist das ausdrücklich nicht. Es ist die Vorwarnung für die MCP-Revision 2026-07-28, die `initialize` und die Sitzung abschafft und die dieser Server nicht bedient: Ein Client, der sie spricht, bekommt hier sonst still eine Antwort nach altem Verfahren. Die Fassung wird gegen das Format `JJJJ-MM-TT` geprüft, bevor sie ins Protokoll gelangt; alles andere erscheint als fester Platzhalter, und die Bezeichnung der Client-Software wird nicht erfasst.

### Behoben (Dokumentation)

- Das MCPB-Manifest führte `bible_server_info` nicht auf, obwohl der Server es seit 0.5.2 registriert. Die Liste dort ist handgepflegt; jetzt stimmen beide mit acht Einträgen überein.
- Die Lizenzangabe zu Schlachter 1951 sprach von entferntem HTML-Fußnoten-Markup. Die Quelle enthält keines, geprüft am 28.07.2026 zeichengenau über alle 31 101 Verse gegen den statischen Export.
- `README.md` nannte zwei Unterschiede zwischen HTTP- und stdio-Betrieb, es sind drei.

### Hinzugefügt (Dokumentation)

- Neu: `docs/ENTSCHEIDUNGEN.md` für Begründungen und Messungen, die an keiner einzelnen Codestelle stehen. Erste Einträge: das Protokoll-Log und der Befund, dass dieser Server Clients beider Ären als alten Server erkennbar bleibt, weil das 1.x-SDK mit dem Fehlercode -32000 antwortet und nicht mit dem modernen -32022.

## [0.5.5] - 2026-07-26: bible_lookup kürzt Verslisten nicht mehr stillschweigend

### Behoben

- `bible_lookup` kürzt Verslisten nicht mehr stillschweigend. Mehr als 30 kommagetrennte Segmente wurden abgeschnitten und die zu kurze Antwort ohne Hinweis ausgegeben (`"1,2,…,35"` in Psalm 119 kam als 119,1-30 zurück). Jetzt wird abgewiesen und die Grenze benannt.
- Die Versgrenze gilt in beiden Nachschlagepfaden: `"1-500"` lief bisher wie gültige Eingabe durch, `"1-500,2"` lieferte Vers 2 allein.
- Die Zeichengrenze für `verses` wird aus Segment- und Versgrenze gerechnet und liegt damit bei 239 statt 200. Die alte Zahl wies gültige Eingabe ab, etwa 30 Segmente `100-176`.
- Fehlermeldungen nennen die verletzte Bedingung. Ein zu langer Buchname bekam „'book' is required", obwohl er gesetzt war; `verses` hat statt einer Sammelmeldung vier: Typ, Länge, Segmentzahl, Wertebereich.
- `bible_search` sagt jetzt, wenn oberhalb von 1000 Treffern nicht ausgezählt wurde. `vorkommen_gesamt` und `verteilung` entfielen dort kommentarlos; der `hinweis` nennt Grenze, Grund und Ausweg.

### Geändert (Dokumentation)

- `AGENTS.md` ist entfallen; die Verweise in `README.md` und `docs/TYPESCRIPT.md` sind ersetzt, das Beispiel für den stdio-Aufruf steht jetzt im README.
- Neu: `docs/UEBERSETZUNGEN.md` mit der geprüften Lizenzlage möglicher weiterer Übersetzungen. Der Server führt weiter dieselben vier.

## [0.5.4] - 2026-07-26: Die Urtext-Editionen erscheinen mit Namen statt nur mit Kürzel

### Geändert

- `bible_server_info` liefert die Urtext-Editionen in derselben Form wie die Übersetzungen, also mit Namen statt nur mit Kürzel (`{"code": "byzantine", "name": "Byzantinischer Mehrheitstext (Robinson-Pierpont 2005)"}`). Die Namen stammen aus `EDITION_META`, nicht aus einer zweiten Liste. Die Antwort wächst dadurch von 624 auf 995 Zeichen, `tools/list` bleibt unverändert.
- Zwei Kommentare in `server.ts` zum `instructions`-Feld widersprachen einander und halten jetzt den gemessenen Stand fest. Ohne Verhaltensänderung.

### Behoben (Dokumentation)

- `docs/TYPESCRIPT.md` sprach von einer fehlenden Testsuite, gemeint war „kein Test-Framework": `tests/test-golden.ts` ist dort jetzt genannt. Ebenfalls nachgezogen: der HTTP-Modus über `MCP_HTTP_PORT`.

### Anmerkung zur Messung

Die Zeichenzahlen dieser Fassung sind über einen stdio-Client an `JSON.stringify(result)` der `tools/list` gemessen: 7201 Zeichen für alle sieben Werkzeuge, davon 361 für `bible_server_info`. Die abweichenden Zahlen im Abschnitt zu 0.5.2 ließen sich nicht mehr nachvollziehen und bleiben dort unverändert stehen.

## [0.5.3] - 2026-07-26: Ein Tag baut die Bundles und legt die Release an

### Geändert (Infrastruktur)

- Releases entstehen aus einem `release.yml`-Workflow: Ein `v*`-Tag baut beide Bundles (`linux-x64`, `darwin-arm64`) aus einem sauberen Checkout, legt die GitHub-Release als Entwurf mit dem passenden Changelog-Abschnitt an und prüft, dass genau zwei Assets hochgeladen sind. Anlass war 0.5.2: Der Tag lag auf GitHub, die Release samt Bundles fehlte.

  Drei Abbruchbedingungen: Tag und `version` in `package.json` müssen übereinstimmen, ein fehlender Changelog-Abschnitt bricht ab, und der Typecheck läuft auf dem getaggten Stand, den `lint.yml` bisher nicht berührte.

  Diese Fassung ist inhaltlich identisch mit 0.5.2.

## [0.5.2] - 2026-07-26: bible_server_info meldet Fassung und Bestand

### Hinzugefügt

- **`bible_server_info`** (siebtes Werkzeug): meldet `version`, die geladenen `uebersetzungen`, die `urtext_editionen`, fünf Flags unter `zusatzdaten` (Strong-Lexikon, dessen STEPBible-Vollständigkeit, Editionsbezeugung, Querverweise, Volltextsuche) sowie `daten_stand` aus der `provenance`-Tabelle.

  **Warum ein Werkzeug und nicht das billigere `instructions`-Feld:** Am 26.07.2026 gemessen sahen zwei Sitzungen in Claude Desktop ausschließlich die Inhalte von `tools/list`; das `initialize`-Result reicht dieser Client dem Modell nicht durch. Ein Tool-Result ist der einzige sichere Kanal. Kosten: `tools/list` wächst um 379 Zeichen (+5,3 %) je Sitzung.

  **Bewusst nicht gemeldet:** Hostname, Pfade, Prozess, Laufzeit (der HTTP-Endpunkt ist öffentlich und authlos), eine Gesamtzahl der Verse und die Quell-URLs. Der Handler liegt **vor** der `dataMissing`-Sperre der sechs Daten-Werkzeuge, weil die Frage nach Fassung und Bestand ohne Datenbank besonders naheliegt.

- Das `instructions`-Feld bleibt trotz des Messergebnisses gesetzt: Es kostet nichts, andere Clients zeigen es, und sein Satz „Quote scripture only from the bible_* tools, never from memory" ist unabhängig von der Versionsfrage sinnvoll.

### Geändert

- Die Menge-Übersetzung heißt **„Menge 1939"**, damit alle vier Übersetzungen ihre Ausgabe im Namen tragen. Code `MB` und alle Aliase bleiben, `menge1939` kommt hinzu.

## [0.5.1] - 2026-07-26: Kein Em-Dash mehr im deutschen Text

### Geändert (Typografie)

- Der Em-Dash (`—`) ist aus allen deutschen Texten verschwunden, betroffen sind die Dokumentation und die deutschen Ausgabetexte in `server.ts` (`hinweis`, `warnung`, `lesehinweis`, Fehlermeldungen, Prompts). Gesetzt ist jetzt, was der Satzbau verlangt.

  **Nicht** angetastet: englische Kommentare und Tool-`description`s, der Platzhalter `"—"` für „kein Wert", ältere Einträge in dieser Datei, die Servermeldungen wörtlich zitieren.

  Reine Interpunktion, kein Feld geändert, die 61 Zusicherungen laufen durch. **Nicht gemessen** ist, ob die veränderte Interpunktion das Modellverhalten berührt.

- Die H1 der README lautet **Bibelstudium MCP** statt `bibelstudium-mcp`. Der Paketname bleibt.

## [0.5.0] - 2026-07-26: Zahlen, die bisher geschätzt wurden, stehen im Ergebnis

### Hinzugefügt (Zahlen, die bisher geschätzt wurden)

- `bible_search` liefert `verteilung`: je Buch bei einer Suche über die ganze Bibel, je Kapitel bei einer auf ein Buch eingegrenzten, mit Vers- (`treffer`) und Vorkommenszahl (`vorkommen`). Ausgezählt über **alle** Treffer, nicht über die gelisteten Verse; entfällt bei nur einem Eintrag.
- `bible_compare` beziffert Wortzahlen je Edition in `woerter` und hinter jedem mehrwortigen Unterschied die Länge des Laufs.

  Hintergrund: Über sechs von Hand nachgerechnete Läufe waren die Zahlen, die ein Werkzeug **nennt**, 10/10 richtig, während abgeleitete Summen in etwa der Hälfte der Fälle falsch waren, und zwar so, dass die Gesamtsumme aufgeht (das Comma Johanneum als „16 zusätzliche Wörter", wo es 17 sind).

  Additiv, kein bestehendes Feld geändert.

### Geändert (Ablage)

- Der Regressionstest liegt in `tests/` statt in `scripts/`, denn `scripts/` ist der Datenaufbau. Aufgerufen unverändert über `bun run test`.

## [0.4.0] - 2026-07-25: Jede Antwort nennt ihre Quellen

### Hinzugefügt (Namensnennung)

- **Jede Antwort nennt die Quellen, aus denen sie stammt** (Feld `quellen` mit `werk`, `lizenz`, `nennung`). Das ist Lizenzpflicht, die durch das Hosten einschlägig wird: Vier der Quellen stehen unter CC BY, zwei unter CC BY-SA, und wer den Server nur über MCP benutzt, sieht `THIRD_PARTY_LICENSES.md` nie.

  Genannt wird nur, was die Antwort tatsächlich benutzt hat; `nennung: null` heißt „Lizenz verlangt keine". Über stdio in acht Fällen geprüft, keine fehlende und keine überschüssige Nennung.

- Das Freitextfeld `quelle` in `bible_crossrefs` entfällt.

### Geändert (HTTP-Betrieb)

- **`bible_setup` gibt es im HTTP-Modus nicht.** Es lädt rund 145 MB von acht fremden Quellen und ersetzt die Datenbankdatei; über stdio gehört das dem, der den Prozess gestartet hat, an einem erreichbaren Endpunkt Fremden. Bei gesetztem `MCP_HTTP_PORT` fehlt es in `tools/list` **und** der Handler lehnt es ab: Eine ungelistete Werkzeugbezeichnung lässt sich weiterhin schicken. Gemessen am 25.07.2026 in drei Fällen.
- Ohne Datenbank verwiesen alle Werkzeuge darauf, `bible_setup` aufzurufen. Im HTTP-Modus sagt die Meldung jetzt, dass sich das nur serverseitig beheben lässt.

### Hinzugefügt

- **`server.ts --setup`** baut die Datenbank und beendet sich, das Gegenstück zu `bible_setup` für die Betreiberseite. Ohne diese Flagge bräuchte ein Endpunkt Bun und ein Checkout auf dem Zielrechner.
- Ein CI-Guard für den HTTP-Modus (503 auf `/health`, `bible_setup` weder gelistet noch ausführbar). Gegengeprüft: mit ausgehebelter Sperre schlägt er fehl.
- **`/health` fragt die Datenbank ab**, statt den Startzustand zu wiederholen: Antwortet sie nicht, kommt **503** mit Grund im Rumpf. Gemessen an einer im laufenden Betrieb zerstörten Datei.

### Behoben

- **Ein `GET /mcp` blieb zwei Minuten als leerer Stream offen.** Der Server ist zustandslos und schiebt keine Nachrichten, hielt die Verbindung aber trotzdem: 30 parallele Aufrufe banden 30 Dateideskriptoren. Jetzt 1,2 ms statt 120 s. Der Status bleibt **200** statt 405, weil der einzige nachweislich funktionierende authlose Custom Connector so antwortet.
- `DATASET_QUELLEN` war als `Record<string, Quelle>` typisiert, ein Klammerzugriff mit Tippfehler hätte eine lizenzpflichtige Nennung stillschweigend unterdrückt. Die Schlüssel sind jetzt konkret typisiert.
- Härtung des HTTP-Servers: `maxRequestBodySize` 1 MB statt 128 MB (413 oberhalb, gemessen), `development: false` gegen Stacktraces in Antworten.
- `server.ts --setup` sagt jetzt, dass es eine vorhandene Datenbank ersetzt.
- **Der Server meldete `0.2.2`, während Paket und Release auf `0.3.0` standen.** Die Version kommt jetzt per JSON-Import aus `package.json`, geprüft unter `bun run` und im kompilierten Binary.

## [0.3.0] - 2026-07-25: Einrichtung ohne Terminal

### Hinzugefügt (Einrichtung ohne Terminal)

- **`bible_setup`: der Server baut seine Datenbank selbst.** Wer über das MCPB-Bundle installiert, hat kein Terminal im Spiel. Der Server startet jetzt auch ohne Datenbank, meldet was fehlt und sperrt die sechs Datenwerkzeuge mit einem Hinweis, statt sie „Buch nicht gefunden" antworten zu lassen.

  **Der Download startet nur auf ausdrückliche Bestätigung.** Ohne `bestaetigung=true` liefert das Werkzeug nur den Plan. Am 25.07.2026 im installierten Bundle durchgemessen: Das Modell fragte zurück, statt den Download sofort auszulösen, alle acht Schritte liefen durch, der Neustart-Hinweis kam beim Nutzer an.

  **Ein Teilausfall bricht nicht den ganzen Aufbau ab.** Jeder Schritt arbeitet auf einer privaten Kopie und tauscht sie atomar ein; nur der erste ist zwingend. Der Bericht nennt Fehler, fehlende Funktion und den Befehl zum Nachholen. Gemessen: acht von acht Schritten in 26 Sekunden, gleicher SHA-256 wie eine über die Skripte gebaute Datenbank.

- `bun run setup` führt dieselben acht Schritte auf der Kommandozeile aus.
- **`db-path.ts`**: eine gemeinsame Pfadauflösung für Server und Skripte. Vorher hätte der Server `BIBLE_DB_PATH` beachtet und die von ihm aufgerufenen Skripte neben ihren eigenen Quelltext geschrieben. Ein installiertes Bundle legt die Datenbank im Benutzerordner ab, nicht neben dem Programm: Dessen Verzeichnis wird beim Update ersetzt.
- Die Angabe der Datenbank ist im Bundle damit optional.

### Behoben

- **Ein leer gelassenes Feld im Installationsdialog machte den Aufbau unmöglich.** Claude Desktop reicht `${user_config.db_path}` wörtlich als `BIBLE_DB_PATH` durch. Der Download lief vollständig durch und scheiterte erst beim Schreiben, mit einer SQLite-Meldung, die wie ein Netzwerkfehler klingt. `db-path.ts` verwirft jetzt jeden Wert mit unaufgelöstem `${…}`.
- **Das Bundle enthielt eine 63 MB große Blindkopie des Servers.** `bun build --compile` legt eine temporäre Kopie im Arbeitsverzeichnis ab; lief der Compiler im Staging-Ordner, wurde sie mitgepackt (121 MB statt 61 MB entpackt). Der Compiler arbeitet jetzt in einem eigenen Verzeichnis.

### Geändert

- **`bun run download` lädt jede Übersetzung als einen statischen Export** statt Kapitel für Kapitel. Genau davon rät die API-Dokumentation von bolls.life ausdrücklich ab. Aus 4760 Anfragen wurden acht, aus rund 20 Minuten **3,2 Sekunden**, bei identischem SHA-256 über alle 124 441 Verse und über `books`.

  Der Provenance-Digest hasht jetzt die empfangenen Bytes statt einer Neuserialisierung. Bestehende Datenbanken müssen nicht neu gebaut werden.

### Hinzugefügt

- **MCPB-Bundle (`.mcpb`) für Claude Desktop** mit eigenständigem Binary aus `bun build --compile`, also **ohne installiertes Bun**. Damit entfallen zwei Stolperstellen: GUI-Anwendungen erben unter macOS die Shell-`PATH` nicht, und Claude Desktop überschreibt beim Beenden seine Konfigurationsdatei.

  Das Bundle enthält **nicht** die Datenbank (rund 145 MB, und STEPBible bittet darum, ihre Dateien nicht weiterzuverbreiten). Ein Bundle trägt genau ein Binary und läuft auf genau einer Plattform; `compatibility.platforms` wird aus dem Compile-Target abgeleitet. Geprüft ist bisher `bun-darwin-arm64`.

- `BIBLE_DB_PATH` überschreibt den Datenbankpfad; ein gesetzter, aber leerer Wert zählt als nicht gesetzt. Nötig wurde die Variable durch das Bundle: Im kompilierten Binary zeigt `import.meta.path` in Buns virtuelles Dateisystem, sodass der Server dort nicht startete. Kompilierte Läufe suchen jetzt neben dem Binary, erkannt am nicht existierenden Verzeichnis statt an einem fest verdrahteten Bun-Pfad.

## [0.2.2] - 2026-07-25: HTTP-Transport und Werkzeug-Annotationen

### Hinzugefügt

- Alle sechs Werkzeuge tragen `annotations: { readOnlyHint: true, openWorldHint: false }`. Beide weichen vom Vorgabewert der Spezifikation ab, der hier falsch wäre. `destructiveHint`/`idempotentHint` bleiben weg: Das Schema definiert sie als nur bedeutsam, wenn `readOnlyHint` `false` ist.
- **HTTP-Transport (Streamable HTTP), optional über `MCP_HTTP_PORT`.** Ohne die Variable bleibt es bei stdio; gesetzt lauscht der Server auf `/mcp` und beantwortet `/health`. Gebunden wird ohne `MCP_HTTP_HOST` an `127.0.0.1`. Der Modus ist **zustandslos**: je Anfrage eine eigene Serverinstanz, Datenbank und Statements geteilt; über 1200 Anfragen gemessen bleibt der Speicher stabil. CORS-Kopfzeilen sind gesetzt, die Origin-Prüfung weist fremde Herkunft weiterhin mit 403 ab. TLS und Zugriffsschutz bringt der Server nicht mit.
- `docs/anweisungen/claude-desktop.txt`: fertiger Text für die Client-Anweisungen in Claude Desktop. Ob ein Werkzeug aufgerufen und wie sein Ergebnis wiedergegeben wird, entscheidet der Client. Zugeschnitten auf die Datenlage dieses Repos.
- `bun run test`: Regressionstest über stdio gegen einen frischen Serverprozess, 58 Zusicherungen. Braucht eine gebaute Datenbank und läuft deshalb nicht in der CI.
- `bible_lookup`, `bible_crossrefs` und `bible_search` weisen auf Wörter in eckigen Klammern hin. Menge setzt erklärende Einschübe so (137 Verse); ohne die Klammern liest sich ein Einschub der Ausgabe wie gewöhnlicher Text. Der Hinweis nennt bewusst kein Beispielwort.

### Behoben

- `bible_original`, `bible_crossrefs` und `bible_compare` wiesen Werte außerhalb des gültigen Bereichs mit „`'verse' must be a positive integer`" zurück, einer Bedingung, die die Eingabe erfüllt; verletzt war die Obergrenze. Sechs Meldungen in drei Handlern nennen jetzt die tatsächliche Grenze. Grenzen und Meldungstexte liegen dafür in gemeinsamen Konstanten (`MAX_CHAPTER`, `MAX_VERSE`, `chapterOutOfRange`, `verseOutOfRange`).

## [0.2.1] - 2026-07-25: Der Datenaufbau liegt unter scripts/

### Geändert

- Repository-Wurzel aufgeräumt: Die neun Datenaufbau-Skripte und ihre Helfer liegen unter `scripts/`, im Root bleiben `server.ts` und `translations.ts`. Der Schnitt folgt der Laufzeitgrenze. An den Kommandos ändert sich nichts.
- Dokumentation und Fehlermeldungen nennen die `package.json`-Aliase statt der Dateipfade; der Pfad ist damit nicht mehr Teil der Schnittstelle.

## [0.2.0] - 2026-07-25: Textkritischer Abgleich statt bloßer Bezeugung

### Hinzugefügt

- `bible_compare` gleicht die TAGNT-Variantennotizen gegen die geladenen Editionstexte ab. Neu in `bezeugung`: `in_dieser_db`, `abgleich` und `lesehinweis`. TAGNTs „Byz" ist nicht deckungsgleich mit Robinson-Pierpont 2005; über 400 zufällige NT-Verse gemessen weichen beide in rund 11 % voneinander ab. Additiv.
- Widersprüche zwischen Notiz und Editionstext erscheinen zusätzlich als `warnung` und `quellenkonflikte` **oben** in der Antwort. Vier Ebenen tief wurden sie übersehen (beobachtet an Mk 14,46).
- `bible_crossrefs` liefert `verse_einzeln` für mehrversige Verweise, ein Eintrag je Vers ohne eingebettete Versnummern. Beobachtet: Joh 11,25-26 beim Zitieren vorn und hinten angeschnitten.
- `bible_search` nennt `vorkommen_gesamt` neben `treffer`: `treffer` zählt Verse, ein Vers kann den Begriff mehrfach enthalten. Wird ab 1000 Treffern übersprungen.
- Der `hinweis` von `bible_original` beschreibt die Schreibweise des Feldes `wort` je Edition. Ohne diese Angabe ergänzen Modelle beim Zitieren Akzente oder glätten Zeichen weg.

### Geändert

- Die Beschreibung von `bible_lookup` nennt Existenz- und Kanonfragen ausdrücklich. Bisher warb sie nur mit „für alle Bibelzitate", worunter die Frage nach einem nicht existierenden Buch nicht fiel: Sie wurde ohne Werkzeugaufruf beantwortet.
- Fehlermeldungen zu unbekannten Büchern beginnen mit dem Sachverhalt statt mit `Error:`; das `isError`-Flag bleibt. Rein redaktionell: Die ursprüngliche Begründung hielt der Nachprüfung nicht stand.
- Alle fünf Werkzeuge melden unbekannte Buchnamen einheitlich über `bookNotFound`. Die Meldung nennt das nächstliegende bekannte Buch und weist apokryphe Titel ausdrücklich als nicht enthalten aus, statt ein ähnlich klingendes Buch des Kanons vorzuschlagen.
- Der `hinweis` von `bible_compare` nennt kein Beispiel für eine Variantenart mehr. Das frühere „(z. B. bewegliches Ny)" wurde als Etikett aufgegriffen und auf einen unpassenden Fall geklebt.
- Die Einträge in `quellenkonflikte` nennen zuerst, was die Edition liest, und erst danach die widersprechende Notiz. Umgekehrt las es sich wie eine Randbemerkung und entfiel beim Wiedergeben.
- **`bible_search` markiert Fundstellen mit `⟦…⟧` statt `«…»`.** Die alten Marker kollidierten mit den Anführungszeichen der Übersetzungen selbst (Menge 8339 Verse, Schlachter 887). Wer die Marker auswertet, muss das Zeichen anpassen.
- `server.ts` neu gegliedert, **ohne jede Verhaltensänderung**: 22 Abschnittsbanner statt 7, acht Deklarationen an ihren fachlichen Ort verschoben, überlange Morphologie-Tabellen umbrochen. Belegt gegen einen Golden-Snapshot aus 79 stdio-Aufrufen: byteweise identisch.

### Behoben

- `download.ts` normalisiert Buchnamen ohne Leerzeichen vor der Klammer (`2. Mose(Exodus)`). Buchnamen erscheinen in jeder Konkordanz-, Such- und Querverweisausgabe.
- Griechische Formen wurden samt Koronis `᾽` verglichen, sodass `ἀλλ᾽` nie auf das gespeicherte `αλλ` traf. Reine Elisionsunterschiede lösen jetzt keine Widerspruchsmeldung mehr aus.

## [0.1.0] - 2026-07-23: Erste öffentliche Version

### Hinzugefügt

- Sechs MCP-Werkzeuge: `bible_lookup`, `bible_original`, `bible_concordance`, `bible_crossrefs`, `bible_search`, `bible_compare`
- Vier frei lizenzierte deutsche Übersetzungen (Luther 1912 als Voreinstellung, Schlachter 1951, Elberfelder 1871, Menge) mit Übersetzungswahl je Werkzeug
- Grundtext Wort für Wort über vier Editionen (hebräisch WLC; griechisch Byzantinisch/SBLGNT/TR) mit drei nativ dekodierten Morphologie-Schemata (Robinson, MorphGNT, OSHB)
- Bezeugung jedes Wortes über acht griechische Editionen (STEPBible TAGNT) in `bible_compare`
- Lexikondaten: Strong 1890 + STEPBible-Tyndale-Glossen + vollständige Abbott-Smith-Einträge (griechisch)
- Querverweise (OpenBible.info TSK, nach Stimmen gewichtet) mit deutschem Zieltext
- FTS5-Volltextsuche mit Umlautfaltung, Phrasen- und Präfixunterstützung
- Drei geführte MCP-Prompts: `word-study`, `variant-check`, `translation-compare`
- Herkunftsnachweis (Quell-URL, Anzahl Anfragen, SHA-256) für jeden Download
- Atomarer Datenbankaufbau (temporäre Kopie + Umbenennen), sicher bei parallelen Lesern
- Strikter Typecheck und GitHub-Actions-CI, die ihn zusammen mit den Startprüfungen und yamllint ausführt
