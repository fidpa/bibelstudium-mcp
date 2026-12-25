---
type: explanation
status: active
last_updated: 2026-11-24
related_docs:
  - path: TYPESCRIPT.md
    description: Code-Stil und Kommentarregeln, die aus diesen Entscheidungen folgen
  - path: ../CONTRIBUTING.md
    description: Welche Datei was tut
---

# Entscheidungen und Messungen

Warum der Code so aussieht, wie er aussieht. Diese Datei nimmt auf, was eine
Begründung braucht, aber an keiner einzelnen Codestelle steht: gemessene
Befunde, verworfene Alternativen, Erfahrungen mit Clients und fremden Quellen.

Abgrenzung zu den anderen drei Stellen:

| Wo | Was |
|----|-----|
| Code-Kommentar | Warum genau diese Stelle so ist. Der erste Ort, immer. |
| `CHANGELOG.md` | Was sich je Fassung geändert hat, knapp, für Nutzende. |
| `README.md` | Wie man den Server benutzt. |
| Diese Datei | Die Begründung hinter einer Entscheidung, wenn sie länger ist als der Code, den sie erklärt, oder mehrere Stellen betrifft. |

**Wie zu lesen:** Gegliedert ist nach Thema, nicht nach Datum, weil zusammengehörende
Entscheidungen sonst über Monate auseinanderliegen. Jeder Eintrag nennt das Datum
seiner Messung. Wo etwas nicht gemessen, sondern vermutet oder geschätzt ist,
steht das ausdrücklich dabei; „nicht belegt" ist eine Aussage und kein
Platzhalter.

## Inhalt

**[Transport und Protokoll](#transport-und-protokoll)**
- [`GET /mcp` antwortet 405, weil die 200 eine Wiederverbindungsschleife fütterte](#get-mcp-antwortet-405-weil-die-200-eine-wiederverbindungsschleife-fütterte)
- [Die Origin-Prüfung steht vorn, und jeder Pfad nennt seine eigenen Methoden](#die-origin-prüfung-steht-vorn-und-jeder-pfad-nennt-seine-eigenen-methoden)
- [Ein Aufruferfehler ist kein interner Fehler, und `McpError` ist der falsche Weg dorthin](#ein-aufruferfehler-ist-kein-interner-fehler-und-mcperror-ist-der-falsche-weg-dorthin)
- [Protokollversionen werden protokolliert, statt auf ein Datum zu warten](#protokollversionen-werden-protokolliert-statt-auf-ein-datum-zu-warten)
- [Für Clients beider Ären bleiben wir als alter Server erkennbar](#für-clients-beider-ären-bleiben-wir-als-alter-server-erkennbar)
- [Die Zähler liegen auf einem eigenen Port, und sie zählen Namen statt Anfragen](#die-zähler-liegen-auf-einem-eigenen-port-und-sie-zählen-namen-statt-anfragen)
- [Die Host-Prüfung ist ein Opt-in, weil jede Vorgabe eine der beiden Seiten bräche](#die-host-prüfung-ist-ein-opt-in-weil-jede-vorgabe-eine-der-beiden-seiten-bräche)
- [Eine Sammelanfrage trägt höchstens zehn Nachrichten](#eine-sammelanfrage-trägt-höchstens-zehn-nachrichten)
- [`/health` liest bei jeder Probe ein anderes Kapitel](#health-liest-bei-jeder-probe-ein-anderes-kapitel)
- [Der Aufbau läuft einmal je Prozess und rührt eine unlesbare Datei nicht an](#der-aufbau-läuft-einmal-je-prozess-und-rührt-eine-unlesbare-datei-nicht-an)

**[Was die Werkzeuge ausliefern](#was-die-werkzeuge-ausliefern)**
- [Ausgabeschemata von Hand, und warum `required` die teuerste Zeile ist](#ausgabeschemata-von-hand-und-warum-required-die-teuerste-zeile-ist)
- [Ressourcen liegen in Vorlagen, weil die Liste sonst der Katalog wäre](#ressourcen-liegen-in-vorlagen-weil-die-liste-sonst-der-katalog-wäre)
- [Der Anmerkungsapparat einer Ausgabe ist ein eigenes Feld](#der-anmerkungsapparat-einer-ausgabe-ist-ein-eigenes-feld)
- [Eine Namensnennung nennt die Lizenz und den Weg zu ihr](#eine-namensnennung-nennt-die-lizenz-und-den-weg-zu-ihr)
- [Eine Grenze, die eine Zusage einhält, gehört an die Ausgabe und nicht an den Server](#eine-grenze-die-eine-zusage-einhält-gehört-an-die-ausgabe-und-nicht-an-den-server)
- [Eine Kürzung, die der Server selbst vornimmt, muss in der Antwort stehen](#eine-kürzung-die-der-server-selbst-vornimmt-muss-in-der-antwort-stehen)
- [Die Voreinstellung gehört dem Endpunkt, die Konstante gehört jedem Klon](#die-voreinstellung-gehört-dem-endpunkt-die-konstante-gehört-jedem-klon)
- [Dieselbe Stellenangabe trifft nicht in jeder Ausgabe denselben Text](#dieselbe-stellenangabe-trifft-nicht-in-jeder-ausgabe-denselben-text)
- [Der Editionsabgleich schweigt, wo eine Edition zwei Formen führt](#der-editionsabgleich-schweigt-wo-eine-edition-zwei-formen-führt)
- [Zwei Bündelwerkzeuge, obwohl ein eigenes Werkzeug schon einmal verworfen wurde](#zwei-bündelwerkzeuge-obwohl-ein-eigenes-werkzeug-schon-einmal-verworfen-wurde)
- [Der Import setzt ein Leerzeichen, wo die Quelle mit Auszeichnung trennt](#der-import-setzt-ein-leerzeichen-wo-die-quelle-mit-auszeichnung-trennt)
- [Die Volltextsuche filtert über rowid-Blöcke, nicht über eine Spalte](#die-volltextsuche-filtert-über-rowid-blöcke-nicht-über-eine-spalte)

**[Fehlermeldungen und Argumentprüfung](#fehlermeldungen-und-argumentprüfung)**
- [Eine Meldung nennt die verletzte Bedingung, nicht irgendeine](#eine-meldung-nennt-die-verletzte-bedingung-nicht-irgendeine)
- [Ein Buchname trifft nur am Wortanfang](#ein-buchname-trifft-nur-am-wortanfang)
- [Kein Fund ist ein Ergebnis, und ein Fehler bekommt eine Klasse](#kein-fund-ist-ein-ergebnis-und-ein-fehler-bekommt-eine-klasse)

**[Prüfen und Messen](#prüfen-und-messen)**
- [Zwei Prüfarten für die Schemata, weil keine allein reicht](#zwei-prüfarten-für-die-schemata-weil-keine-allein-reicht)

Die Begründungen zum **Zuschnitt der Module** (warum `server.ts` in zehn
Abschnitte und sechs Handler-Dateien zerfällt, was jeder Schnitt gekostet hat)
stehen nicht hier: Sie betreffen die Anordnung des Codes und nicht sein
Verhalten.

---

# Transport und Protokoll

## `GET /mcp` antwortet 405, weil die 200 eine Wiederverbindungsschleife fütterte

*Befund vom 03.08.2026.*

Am HTTP-Endpunkt lief über Stunden eine gleichbleibende Rate von Anfragen, fast
ausschließlich `GET /mcp` mit Status 200 und leerem Rumpf. Der naheliegende
Verdacht war ein Bot, der den authlosen Endpunkt gefunden hat, und die
naheliegende Antwort eine Sperre. Beides war falsch: Es wurden keine Pfade
abgesucht und nichts abgerufen, und der Takt passte genau zu einem Client, der
sich jede Sekunde neu verbindet.

### Die Ursache stand im eigenen Code

Die Spezifikation lässt auf diesen GET genau zwei Antworten zu, einen Strom mit
`text/event-stream` oder 405. Die 200 mit leerem Rumpf ist keine von beiden, und
der Aufrufer kann sie nur als eröffneten Strom lesen. Im SDK-Client ist
`response.ok` dann wahr, er übergibt an `_handleSseStream`, der Rumpf endet
sofort, und die Wiederverbindung greift mit `initialReconnectionDelay: 1000`.

`maxRetries: 2` fängt das nicht ab, und das ist der Teil, der beim Lesen des
Codes nicht ins Auge springt: Der Zähler gilt **gescheiterten** Verbindungen.
Eine 200 gilt als geglückt und setzt ihn zurück. Damit läuft die Schleife ohne
Ende, im Takt von 1000 ms zuzüglich Umlaufzeit, und genau diesen Takt zeigte
der Endpunkt.

Auf 405 kehrt derselbe Client wortlos zurück; der Kommentar an der Stelle nennt
es „an expected case that should not trigger an error", und der Aufrufer arbeitet
mit POST weiter. Der Kanal ist ohnehin nur eine Kann-Bestimmung.

`Allow: POST, OPTIONS` gehört zwingend dazu, RFC 9110 verlangt den Kopf bei 405.
Er ist zugleich die eigentliche Auskunft an den Aufrufer: nur POST, absichtlich
so.

### Verworfen: den GET an den Transport durchreichen

Naheliegend, weil `handleGetRequest()` im SDK die formtreue Antwort selbst
kennte. Sie ist hier die falsche: Der Transport liefert einen **offengehaltenen**
Strom (`keep-alive`, `no-transform`). Das ist genau der Verbindungshalter, der am
25.07.2026 gemessen und mit diesem Zweig abgestellt wurde (30 gleichzeitige GET
banden 30 Dateideskriptoren samt je einer Serverinstanz, 120 s je Verbindung).
Für einen authlosen Endpunkt wäre das ein Rückschritt, und eine Ratenbegrenzung
davor greift bei offenen Verbindungen schlecht.

### Verworfen: sperren

Eine Sperre hätte einen **rechtmäßigen Client** ausgesperrt und die Ursache
unberührt gelassen. Das ist die eigentliche Lehre des Vorgangs: Der Befund sah
nach Angriff aus, und die Maßnahme gegen Angriffe hätte den Schaden vergrößert.
Diagnose vor Therapie, auch wenn die Therapie billig ist.

Die Ratenbegrenzung war dafür nie zuständig: Sie wirkt gegen Stöße, und eine
Anfrage je Sekunde liegt unter ihrer Schwelle.

### Warum die frühere Begründung fiel

An der Stelle stand, 200 sei die gemessene Angleichung an den einzigen
nachweislich funktionierenden fremden Connector. Das war eine Beobachtung an
fremdem Gerät (n=1) und nie ein Beleg, dass claude.ai die 200 **braucht**; die
Fehlersuche-Anleitung von Claude nennt 405 beim Erreichbarkeitstest ausdrücklich
als unbedenklich. Was fehlte, war der Preis der Vorsicht: ein Vielfaches der
echten Anfragen, jede ohne Nutzlast.

---

## Die Origin-Prüfung steht vorn, und jeder Pfad nennt seine eigenen Methoden

*Gemessen 03.08.2026, Nachlese zum 405-Fund desselben Tages.*

Weil jener Fehler dort saß, wo eigener Code eine Anfrage abfängt, **bevor** das
SDK sie sieht, wurde diese Zone vollständig durchgemessen. Sie umfasst sechs
Stellen: `OPTIONS`, `/health`, Fremdpfade, Origin-Prüfung, die
Methodenbehandlung und `noteProtocolVersion`.

Die Spec-Konformität selbst war in Ordnung: Vorschrift für Vorschrift geprüft
(Benachrichtigung 202, fehlender `Accept` 406, fehlerhaftes JSON 400, unbekannte
Protokollrevision 400, unbekannte Pfade 404) stimmte alles, und das meiste davon
leistet das SDK. Drei Abweichungen lagen ausschließlich im eigenen Vorfeld.

### Die Prüfung galt nicht für den Pfad, den ein Fremder zuerst probiert

`/health` wurde beantwortet, bevor der Origin geprüft war. Damit konnte eine
beliebige Webseite per JavaScript erfahren, dass auf einem lokalen Port dieser
Server läuft, und seinen Zustand samt Störungsgrund auslesen. Die Spezifikation
verlangt die Prüfung „on all incoming connections"; sie stand hinter zwei
Weichen. Sie ist deshalb an den Anfang des Handlers gewandert und erfasst damit
in einem Schritt `/health`, die Vorabanfrage und unbekannte Pfade.

**Die Lage ist dabei beinahe invertiert, und das ist der Teil, der für künftige
Entscheidungen zählt.** Am öffentlichen, authlosen Endpunkt schützt die
Origin-Prüfung fast nichts: Es gibt keine Anmeldung, die eine fremde Seite im
Namen eines Nutzers missbrauchen könnte, und der Dienst steht ohnehin jedem
offen. Dort ist sie überwiegend ein Ausfallrisiko, denn ein Broker, der eines
Tages einen `Origin` schickte, liefe in 403, ohne dass irgendein Log es sagte.
Ihr Wert liegt beim lokalen Betrieb, den `MCP_HTTP_PORT` jederzeit erlaubt, und
genau dort hatte sie ihr Loch. Sie saß am schwächeren Ende scharf und am
stärkeren durchlässig. Die Antwort auf beides ist verschieden: vorn die Prüfung
schließen, hinten die erlaubten Herkünfte im Betrieb vorsorglich eintragen.

### Eine Methodenweiche, weil ein Pfad nicht drei Auskünfte geben darf

`access-control-allow-methods` stand global in `CORS_HEADERS` und nannte
`GET, POST, DELETE, OPTIONS`. Es genügte nicht, das auf `POST, OPTIONS` zu
setzen, denn gemessen antwortete derselbe Pfad dreifach verschieden:

| Anfrage | vorher |
|---|---|
| `GET /mcp` | 405, `Allow: POST, OPTIONS` (eigener Code) |
| `HEAD`, `PUT`, `PATCH` | 405, `Allow: GET, POST, DELETE` (SDK) |
| `DELETE /mcp` | **200** (SDK; `validateSession` prüft im zustandslosen Betrieb nichts) |

`withCors` überschreibt nur die `access-control`-Felder, der fremde `Allow`
blieb also stehen. Wer bloß die Vorabanfrage richtiggestellt hätte, hätte eine
Falschaussage gegen die nächste getauscht, und die Prüfung wäre grün gewesen.

Jetzt entscheidet eine Weiche im eigenen Handler: alles außer `POST` und
`OPTIONS` bekommt 405 mit `Allow: POST, OPTIONS`. Die Methodenlisten stehen als
`METHODS_MCP` und `METHODS_HEALTH` an genau einer Stelle und speisen beide
Kopfzeilen, damit sie nicht wieder auseinanderlaufen können. `withCors` bekam
dafür einen Pflichtparameter ohne Vorgabewert: Ein Default hätte genau den
Fehler konserviert, den die Aufteilung behebt.

**Damit ist die frühere Entscheidung zu `DELETE` umgekehrt.** Sie lautete, es
beim 200 des SDK zu belassen, weil die Spezifikation dort nur ein MAY kennt
(`webStandardStreamableHttp.js:565 ff.`: im zustandslosen Betrieb entfällt die
Sitzungsprüfung, `close()` läuft, 200). Diese Abwägung ist nicht widerlegt,
sondern ihre Prämisse ist entfallen: Sie ging davon aus, dass keine Kopfzeile
etwas Gegenteiliges behauptet, und seit `access-control-allow-methods` je Pfad
gesetzt wird, tut genau das eine. Ein Server ohne Sitzung hat nichts zu beenden,
und 405 ist ausdrücklich erlaubt.

Dazu, klein und derselben Art: `/health` nahm jede Methode an und antwortete mit
200, ein `DELETE` eingeschlossen. Jetzt `GET`, `HEAD` und `OPTIONS`, sonst 405.

### Was das kostet und was es nicht kostet

*Nachtrag 02.09.2026:* Die **403** trägt seither keine CORS-Kopfzeilen mehr.
Mit `access-control-allow-origin: *` darauf konnte eine fremde Seite die
Abweisung lesen und daran erkennen, dass auf dem Port dieser Server läuft, also
genau das, wogegen die Prüfung steht, eine Antwortstufe später. claude.ai
bekommt die 403 nie, sein Profil ist nicht berührt; dazu tragen alle Antworten
`vary: origin` und `cache-control: no-store`.

`access-control-allow-origin: *` bleibt auf den beantworteten Pfaden unverändert. Das ist der Teil des
Antwortprofils, der als von claude.ai akzeptiert gemessen ist, und er wird nicht
wegen einer Aufräumarbeit angefasst.

Die Website musste nicht nachgezogen werden, obwohl `einrichten.html` die
Abfrage von `/health` ausdrücklich zusagt. Der Abschnitt heißt „Für Programme",
und Programme schicken keinen `Origin`; ebenso wenig ein Browser, der die
Adresse direkt aufruft. Betroffen ist allein `fetch()` aus fremder Seite, also
genau der Fall, den die Prüfung schließen soll. Geprüft, nicht angenommen.

### Der eigentliche Ertrag ist der Test

Bis dahin prüften die Golden-Tests alles, was der Server *sagt*, und nichts
davon, wie er *antwortet*. Der Guard in `lint.yml` deckt eine einzelne Frage ab
(`bible_setup` darf im HTTP-Modus nicht erscheinen), nicht das
Transportverhalten. Beide Funde dieses Tages wären in einem solchen Test
aufgeschlagen.

`tests/test-http.ts` schließt das: Statuscodes je Methode, die **Werte** der
`Allow`-Kopfzeilen, Origin in beiden Richtungen, Vorabanfrage, Zustandsauskunft,
unbekannte Pfade. Er ist datenunabhängig und braucht deshalb, anders als die
Golden-Tests, keine gebaute Datenbank; die einzige datenabhängige Zusicherung
lautet „200 oder 503". Dass er misst und nicht durchwinkt, ist geprüft: Mit
absichtlich falscher Methodenliste fällt er von 47 auf 40 bestandene Prüfungen.

---

## Ein Aufruferfehler ist kein interner Fehler, und `McpError` ist der falsche Weg dorthin

*Gemessen 02.08.2026 gegen frische Prozesse, stdio und HTTP.*

Bis 0.5.10 verließ jede Ablehnung, die über den JSON-RPC-Kanal ging, den Server
als `-32603 InternalError`: unbekanntes Werkzeug, unbekannter Prompt, fehlendes
Prompt-Argument, jede fehlerhafte Ressourcen-URI. In beiden Transporten gleich.
Die Ursache war kein Versehen an einer Stelle, sondern die Voreinstellung des
SDK: `protocol.js:397` reicht das Feld `code` eines geworfenen Fehlers durch,
wenn es eine ganze Zahl ist, und fällt sonst auf `InternalError` zurück. Ein
nacktes `new Error` bekommt also den Code für „der Server hat einen Defekt", auch
wenn die Anfrage der Grund war.

### Was die Spezifikation sagt, und warum sie dreimal etwas anderes sagt

- **Prompts:** „Invalid prompt name: `-32602`, Missing required arguments:
  `-32602`, Internal errors: `-32603`" (server/prompts). Ein **SHOULD**, wörtlich
  auf zwei unserer Fälle gemünzt. Das ist der härteste Punkt.
- **Werkzeuge:** kein SHOULD, aber „Unknown tools" steht unter den
  Protokollfehlern und das Beispiel lautet
  `{"code": -32602, "message": "Unknown tool: invalid_tool_name"}`
  (server/tools).
- **Ressourcen:** „Resource not found: `-32002`, Internal errors: `-32603`"
  (server/resources, SHOULD in 2025-06-18 **und** 2025-11-25). Die
  Draft-Revision zieht das zurück: „`-32002` … replaced by `-32602`", und
  Implementierungen jener Fassung **dürfen** `-32002` nicht mehr senden.

Gewählt ist überall `-32602`. Für Ressourcen ist das eine Abwägung, keine
Ableitung: `-32002` passt auf die zwei Fälle „nicht gefunden" und auf keinen der
dreizehn Formfehler, es ist in der kommenden Revision untersagt, und das SDK,
gegen das dieser Server läuft, antwortet auf eine unbekannte Ressource selbst
mit `-32602` (`server/mcp.js:393`). Falsch war in jeder dieser Lesarten allein
das bisherige `-32603`. Keiner der beiden Codes liegt im reservierten Bereich
`-32020` bis `-32099`, die Festlegung vom 28.07.2026 bleibt also unberührt.

### `McpError` hätte die Meldungstexte beschädigt

Der naheliegende Handgriff wäre `throw new McpError(ErrorCode.InvalidParams, …)`
gewesen, wie es `server/mcp.js` tut. Gemessen gegen einen Probe-Server auf
demselben SDK:

| geworfen | am Draht |
|---|---|
| `new McpError(-32602, "Die Meldung.")` | `{"code":-32602,"message":"MCP error -32602: Die Meldung."}` |
| `Object.assign(new Error("Die Meldung."), { code: -32602 })` | `{"code":-32602,"message":"Die Meldung."}` |

Der Konstruktor setzt `super("MCP error <code>: " + message)`
(`types.js:2031`), und der empfangende 1.x-Client stellt beim Wiederaufbau ein
zweites Präfix voran (`protocol.js:459`). Diese Meldungen sind aber zeichengleich
mit denen der Werkzeuge, absichtlich und getestet. Deshalb `rpcError()` in
`werkzeug-helfer.ts`, nicht `McpError`. Die exakten Meldungsvergleiche im
Golden-Test sind der Schutz davor, dass jemand später doch umstellt.

### Was `-32603` behält

`requireData()`. Eine Instanz ohne Datenbank ist ein Zustand des Servers, nicht
ein Fehler des Aufrufers, und das ist die einzige verbliebene Stelle. Der
Golden-Test startet dafür einen zweiten Server mit `BIBLE_DB_PATH` auf eine
nicht vorhandene Datei; ohne diese Zusicherung wäre die Ausnahme genau das, was
eine spätere Sammeländerung mitnimmt.

Der Werkzeugpfad bleibt ebenfalls, wie er war: Ein unbekanntes Buch oder ein
fehlendes Argument ist weiter ein Ergebnis mit `isError` und Prosa. Ein
JSON-RPC-Fehler erreicht das Modell nicht als Aufgabe, sondern als Abbruch, und
diese Meldungen sind dafür geschrieben, gelesen zu werden. Sechs Zusicherungen
halten das fest.

Nachgezählt wurde dabei, ob ein werfender Helfer auch im Werkzeugpfad hängt:
Alle `segment*`-Helfer und `requireBookLength` werden nur aus `versesPayload`
und `grundtextPayload` gerufen, beide nur aus `handleReadResource`. Geteilt sind
allein `lookupPayload` und `originalPayload`, und die werfen nicht, sie liefern
`null` beziehungsweise `{ error }`.

### Wirkung, und der Preis bei den Ressourcen

Der Code ist im Client sichtbar, nicht nur im Protokoll. Vor dem Ausrollen
lieferte ein Abruf von `bible://kapitel/LUT/Gibtsnicht/1` über einen
eingerichteten Connector die Zeile `MCP error -32603: "Gibtsnicht" ist kein Buch
dieser Bibel-Datenbank. …`, also Präfix samt Nummer als Text.

**Nach dem Ausrollen von 0.5.11 kommt diese Meldung in Claude Code nicht mehr
an.** Derselbe Abruf gegen denselben Endpunkt antwortet jetzt mit einer Meldung
des Clients: „Resource not found: … it may have been deleted or the URI is
stale. Re-run ListMcpResourcesTool to refresh." Der Client deutet `-32602` bei
`resources/read` offenbar als „nicht gefunden" und ersetzt den Servertext, samt
einem Rat, der hier nicht hilft. Gemessen an zwei Fehlerarten (unbekanntes Buch,
zu wenige Segmente); ein gültiger Abruf funktioniert unverändert, Prompts und
Werkzeuge sind nicht betroffen. Der einzige geänderte Faktor ist der Code, die
Texte sind zeichengleich geblieben.

Das kehrt die Bilanz für die Ressourcen um: Der Server ist normtreuer und seine
sorgfältig gebauten Meldungen (Kanonumfang, nächstliegendes Buch, benannte
Grenze) erreichen in diesem Client niemanden mehr. Drei Auswege, keiner bisher
gewählt: bei `-32602` bleiben und den Verlust hinnehmen; für Ressourcen `-32002`
versuchen, den Code der bedienten Revision, wobei erst zu messen wäre, ob dieser
Client ihn durchreicht oder ebenso schluckt; oder für Ressourcen zu `-32603`
zurück, was die Meldung wiederbrächte und den Normverstoß auch. Die Messung
kostet einen weiteren Rollout, weil der Connector den ausgerollten Dienst
spricht und nicht den Arbeitsbaum.

Ob ein Client den Code darüber hinaus für **Wiederholungen** auswertet, ist
weiterhin **nicht belegt**: Der SDK-Client kennt keine codeabhängige Wiederholung
(geprüft gegen `client/index.js` und `shared/protocol.js`), und Claude Desktop
sowie claude.ai sind von hier nicht messbar.

---

## Protokollversionen werden protokolliert, statt auf ein Datum zu warten

*Gemessen 28.07.2026 gegen frische HTTP-Server in vierzehn Fällen.*

Die MCP-Revision **2026-07-28** streicht `initialize` und die Sitzung. Version,
Identität und Capabilities eines Aufrufers stehen seither in jedem Request unter
`_meta.io.modelcontextprotocol/*`, gespiegelt in der Kopfzeile
`MCP-Protocol-Version`.

Zustandslos arbeitet dieser Server längst, das ist also nicht der Punkt. Der
Punkt ist die Kompatibilitätsmatrix der Spezifikation: Ein moderner Client
gegen einen Server, der nur das `initialize`-Verfahren kennt, scheitert
entweder, oder er bekommt eine ära-mehrdeutige Methode still unter alter
Semantik beantwortet. Letzteres ist hier möglich, weil der zustandslose
POST-Pfad Anfragen ohne Handschlag entgegennimmt: Nichts im Server würde es
bemerken.

Der Umstieg auf das v2-SDK ist kein Versionssprung, sondern ein Umbau (das
Paket ist in `@modelcontextprotocol/server`, `/core`, `/node` und weitere
zerfallen, jede Handler-Registrierung ändert sich). Der Auslöser dafür soll
deshalb ein gemessener Client sein, kein Kalendertag. `noteProtocolVersion()`
liefert diese Messung.

**Anlass ist ein Client, der hier scheitert, nicht einer, der fragt** (geschärft
24.11.2026). Clients, die beide Revisionen sprechen, fragen zuerst nach
2026-07-28 und fallen dann auf `initialize` zurück. Die Logzeile zeigt auch sie
an; sie ist ein Anlass zum Hinsehen, nicht zum Umbau. Die Frage
wird neu gestellt, wenn ein verbreiteter Client belegt ist, der nicht
zurückfällt, oder wenn die 1.x-Linie keine Sicherheitsfassungen mehr bekommt.
Die befürchtete stille Antwort unter alter Semantik trifft nur Anfragen ohne die
Kopfzeile `MCP-Protocol-Version`, die die neue Revision vorschreibt: Mit ihr
weist der Transport auch einen `tools/call` mit 400 und `-32000` ab (gemessen
24.11.2026 an einem frischen HTTP-Server), ohne sie wird er beantwortet.

**Eine Zeile je Protokollversion**, nicht je Anfrage und nicht je Client: Der
HTTP-Endpunkt ist öffentlich und authlos, ein Log je Anfrage wäre ein
Zugriffsprotokoll, das niemand bestellt hat. Der Rumpf wird höchstens einmal je
Version gelesen; im eingeschwungenen Betrieb kostet die Funktion einen
Kopfzeilen- und einen Set-Zugriff.

Drei Härtungen, jede aus einem Fehler dieses Repositories oder aus einer
Messung an diesem Code:

- **Das Register ist gedeckelt** (20). Es wächst auf Fremdeingabe, und ein
  ungedeckeltes Register ist genau die Leckage, an der die frühere
  sitzungsbehaftete Fassung ausging.
- **Moderne Sichtungen teilen sich eine einzige Zeile**, statt nach
  Versionsnummer geschlüsselt zu werden. Der erste Entwurf tat Letzteres, und
  die Messung zeigte, was das wert ist: 30 erfundene Zukunftsdaten erzeugten 20
  Warnzeilen und verdrängten anschließend den echten `2026-07-28`-Client aus
  dem vollen Register. Ein authloser Aufrufer hätte damit genau die Zeile
  abschalten können, für die das Log existiert. Jetzt gilt: Die nützliche
  Aussage ist, **dass** ein moderner Aufrufer existiert, nicht welches Datum er
  nennt.
- **Nichts vom Aufrufer wird wörtlich übernommen.** Die Version wird gegen das
  Revisionsformat `YYYY-MM-DD` geprüft, nicht bloß gesäubert; passt sie nicht,
  steht dort „unbekannte Angabe". Der vom Client selbst gemeldete Name wird gar
  nicht erfasst. Beides folgt aus der Datenschutzerklärung dieses Endpunkts,
  die Betriebsereignisse „ohne Personenbezug" zusagt. Eine solche Zusage über
  Freitext fremder Software wird nur durch deren Wohlverhalten eingehalten; ein
  Wert, der vor dem Journal gegen ein Datumsmuster geprüft wird, hält sie
  konstruktiv. Das ist keine graue Theorie: Sowohl die Kopfzeile
  `Mcp-Protocol-Version` als auch `params.protocolVersion` sind frei wählbar,
  eine Adresse oder ein Name passt in beide.

Ein unlesbarer Rumpf darf die Anfrage nicht kippen; der Parse liegt in einem
`try`, dessen `catch` bewusst schweigt.

**Eine neue Logzeile ist hier keine reine Codeänderung.** Die
Datenschutzerklärung des öffentlichen Endpunkts zählt **abschließend** auf, was
protokolliert wird; sie stand bis zum 28.07.2026 bei „der Start des Programms
und Fehler beim Zugriff auf die Datenbank". Wer etwas hinzufügt, macht diesen
Satz unzutreffend und zieht ihn im selben Zug nach, und zwar **vor** dem
Ausrollen: Erst die Erklärung, dann der Dienst. Dazwischen kündigt sie etwas
an, das noch nicht geschieht, und das ist die harmlose Richtung.

Der Client-Name stand im ersten Entwurf in der Zeile, weil er einen echten
Nutzen hat: Er unterscheidet „claude.ai ist umgestiegen" von „jemand hat einen
Testclient auf den Endpunkt gehalten". Er ist trotzdem entfallen. Die Warnzeile
ist ein Anlass zum Hinsehen, kein Auftrag, und beim Hinsehen ist der
eingerichtete Connector die verlässlichere Auskunft als ein selbstberichteter
String. Der Nutzen ließ sich also anders herstellen, die Zusage der
Datenschutzerklärung nicht.

Zu den vierzehn Messfällen gehörten: Legacy-`initialize` ohne Kopfzeile, drei
Folgeanfragen ohne zweite Zeile, eine zweite Legacy-Version, moderne Anfrage mit
`_meta`, unparsbarer Rumpf mit anschließend funktionierendem Lookup, 30 moderne
Fantasieversionen, 30 Legacy-Fantasieversionen gegen den Deckel, sowie drei
Versuche, Personenbezogenes ins Journal zu bekommen (E-Mail-Adresse und Klarname
als Protokollversion in Kopfzeile und Rumpf, Klarname als Client-Name). Keiner
davon erschien im Log.

---

## Für Clients beider Ären bleiben wir als alter Server erkennbar

*Gemessen 28.07.2026 gegen einen frischen HTTP-Server.*

Auf eine moderne Anfrage antwortet das 1.x-SDK mit `400` und dem JSON-RPC-Code
**-32000** („Unsupported protocol version", dazu die Liste der unterstützten
Fassungen). Die neue Spezifikation verlangt für diesen Fall **-32022** und
erklärt den Bereich `-32000` bis `-32019` ausdrücklich zum Altbestand.

Das ist günstig, und zwar nicht zufällig: Ein Client, der beide Ären
beherrscht, prüft genau diesen Rumpf. Erkennt er darin einen modernen Fehler,
bleibt er modern und wiederholt mit einer anderen Version; erkennt er keinen,
fällt er auf `initialize` zurück. Unser -32000 ist kein moderner Fehler, der
Rückfall greift also.

Wer am HTTP-Fehlerpfad etwas ändert, darf hier keinen Code aus dem
reservierten Bereich `-32020` bis `-32099` erzeugen. Das erklärte den Server
zum modernen Server, und der Client hörte auf zurückzufallen.

---

## Die Host-Prüfung ist ein Opt-in, weil jede Vorgabe eine der beiden Seiten bräche

*Gemessen 02.09.2026 an der Konfiguration in CT 104 und an den eigenen Proben.*

Die Origin-Prüfung schließt das Loch für DNS-Rebinding nur für `POST`: Browser
setzen dort auch gleichursprünglich einen `Origin`. Ein gleichursprüngliches
`GET /health` nach einer DNS-Umbindung trägt keinen, wohl aber den fremden
`Host`. Bis zum 02.09.2026 behauptete ein Kommentar in `transport.ts`, die
Origin-Prüfung schließe das Loch ganz; das SDK bringt `allowedHosts` mit,
ungenutzt.

Eine Vorgabe gibt es nicht, weil beide denkbaren falsch wären. `127.0.0.1:PORT`
bräche den gehosteten Dienst: cloudflared spricht `127.0.0.1:8931` mit dem
öffentlichen Hostnamen als `Host` an (`config.yml` setzt kein `httpHostHeader`).
Der öffentliche Name bräche jeden lokalen Aufruf, also `/health` aus dem
Container, die Proben von `/lxc-deploy` und jeden Klon, der `MCP_HTTP_PORT`
setzt. Deshalb `MCP_HTTP_ALLOWED_HOSTS` als Kommaliste, ungesetzt kein Abgleich,
und im Betrieb beide Werte.

Die 421 trägt keine CORS-Kopfzeilen und keine Logzeile, wie die 403: Eine
fremde Seite soll Abweisung und „kein Server" nicht unterscheiden können, und
die Datenschutzerklärung zählt die Logereignisse abschließend auf. Der Preis
ist, dass ein falscher Wert den Dienst stumm sterben lässt; die Gegenprobe ist
Schritt 8 von `/lxc-deploy`, der die Version über den öffentlichen Weg misst.

**Verworfen: `enableDnsRebindingProtection` des SDK.** Es prüft im Transport,
also nach Pfad- und Methodenweiche; die Prüfung hier steht vor allem anderen,
wie die Origin-Prüfung seit dem 03.08.2026, und gilt damit auch für `/health`.

## Eine Sammelanfrage trägt höchstens zehn Nachrichten

*Gemessen 24.12.2026.*

Protokollfassung 2025-03-26 verlangt, dass ein Server mehrere JSON-RPC-Nachrichten in
einer Anfrage annimmt; das SDK erlaubt 100. Sie laufen nacheinander in dem einen
Prozess, der alle Aufrufer bedient: 100-mal die Konkordanz zu G3588 hielt ihn 4,8 s
an. Eine Ratenbegrenzung davor zählt das als eine Anfrage. Ab der elften Nachricht
antwortet der Server mit 400 und nennt die Grenze.

**Verworfen:** Sammelanfragen ganz abzuweisen. Das bräche diese Protokollfassung,
die der Server weiter annimmt.

## `/health` liest bei jeder Probe ein anderes Kapitel

*Gemessen 24.12.2026.*

Die Probe zählte bis dahin die Bücher. Diese Tabelle liegt nach dem Start im
Seiten-Cache von SQLite und blieb lesbar, während jeder Abruf an einer im Betrieb
beschädigten Datei scheiterte. Ein fester Vers hilft nicht, denn auch er liegt
nach der ersten Probe im Cache. Die Probe liest deshalb jedes Mal den ersten Vers
des nächsten Kapitels, reihum durch alle 1189.

Das ist kein Nachweis über die ganze Datei. Trifft ein Aufruf auf eine
beschädigte Stelle, die keine Probe gelesen hat, steht das im Protokoll, und zwar
nur mit dem Code von SQLite und höchstens einmal in zehn Minuten je Code. Die
Meldung selbst könnte einen Suchausdruck enthalten.

**Verworfen:** `PRAGMA quick_check` in der Probe. Er liest die ganze Datei, und
`/health` ist ohne Anmeldung erreichbar.

## Der Aufbau läuft einmal je Prozess und rührt eine unlesbare Datei nicht an

*Gemessen 24.12.2026.*

Ruft ein Client `bible_setup` nach einem Zeitlimit noch einmal auf, während der
erste Aufbau läuft, bekommt er dessen Bericht. Vorher liefen zwei Aufbauten auf
derselben Arbeitskopie, und Editionen fehlten danach. Ist der Aufbau fertig,
verlangt jede Meldung den Neustart statt eines weiteren Downloads.

Fiel eine Quelle aus, lädt ein weiterer Aufruf nur, was fehlt, auch nach einem
Neustart. `bible_setup` erscheint in der Werkzeugliste deshalb, solange ein
Bestandteil fehlt, und verschwindet erst bei vollständigem Bestand. Vorher nannte
die Abweisung Befehle, die Bun und das Repository verlangen, und wer das Bundle
nutzt, hat beides nicht. Beim Nachladen ist auch der erste Schritt keine
Voraussetzung: Scheitern die Übersetzungen, laufen die übrigen Schritte weiter.

Über die Kommandozeile endet ein unvollständiger Aufbau mit 2, ein Abbruch ohne
nutzbare Datenbank mit 1. Mit 0 hielte eine Befehlskette den lückenhaften Bestand
für vollständig.

Eine vorhandene, aber unbrauchbare Datei hat zwei Ursachen mit
entgegengesetzter Behandlung. Eine **beschädigte** Datei benennt der Aufbau um
(`bible.db.beschaedigt-<Zeit>`) und beginnt leer. Gelöscht wird sie nicht, weil sie
eine Ausgabe enthalten kann, die kein Download wiederbringt. Eine **unlesbare**
Datei, etwa wegen fehlender Rechte, kann gesund sein: Dort lehnt der Aufbau ab und
nennt die Zugriffsrechte.

# Was die Werkzeuge ausliefern

---

## Die Zähler liegen auf einem eigenen Port, und sie zählen Namen statt Anfragen

*Gemessen 18.08.2026.*

Welches Werkzeug tatsächlich benutzt wird, war an einem laufenden Endpunkt nicht
zu beantworten. Ein vorgelagerter Tunnel oder Proxy sieht ausschließlich
`POST /mcp`, denn der Werkzeugname steht im Rumpf; das Journal enthält Start,
Datenbank und Protokollrevision und sonst nichts.

**Warum ein Zähler und kein Protokoll.** Abfragen an einen Bibeldienst erlauben
Rückschlüsse auf religiöse Überzeugungen. Eine Zeile je Anfrage wäre genau die
Verknüpfung, die dieser Server nicht anlegt, und sie wäre auch dann heikel, wenn
sie keine Adresse enthielte, weil Zeitpunkt und Reihenfolge eine Sitzung
nachzeichnen. Ein Aggregat trägt diese Information nicht: Es steht dort eine
Summe je Werkzeug, und sonst nichts. Gezählt werden deshalb Namen, und zwar
nur die: kein Argument, keine Stelle, kein Suchbegriff, keine Ressourcen-URI.
Bei den Ressourcen ist das Label die **Art** (`vers`, `kapitel`, `grundtext`),
nie die URI, denn die trägt Buch, Kapitel und Vers.

**Warum ein eigener Port.** Ein `/metrics` neben `/mcp` wäre öffentlich, sobald
ein Tunnel einen ganzen Hostnamen auf den Port leitet, und das ist der
Regelfall. Eine Herkunftsprüfung rettet das nicht: Der Proxy verbindet von
`127.0.0.1` und ist am Socket von einem lokalen Aufrufer nicht zu unterscheiden.
Ein zweiter Port lässt sich dagegen einfach nicht veröffentlichen. Ohne
`MCP_METRICS_PORT` entsteht er gar nicht.

**Zwei Messungen, die den Entwurf geändert haben.**

`Bun.serve` wirft synchron, wenn es nicht binden kann, und zwar sowohl bei
belegtem Port als auch bei einer Adresse, die es auf der Maschine nicht gibt,
beide Male mit der Meldung „Failed to start server. Is port … in use?". Der Wurf
wäre bis in den Abbruchpfad des Bootstraps gelaufen und hätte den Prozess
beendet: Ein Merkmal zur Beobachtung des Dienstes hätte den Dienst stillgelegt,
und ausgerechnet in Lagen, in denen ohnehin etwas klemmt. Er wird deshalb
gefangen, gemeldet, und der Server läuft ohne Zähler weiter.

Schwerer wog der zweite Befund. **Bun setzt `SO_REUSEPORT` von sich aus:** Ein
zweiter Serverprozess band denselben Port anstandslos, beide erschienen als
`LISTEN`, und der Kern verteilte die Abrufe zwischen ihnen. Für eine Überwachung
ist das der schlechteste aller Ausgänge, denn jeder Abruf trifft zufällig einen
der beiden Zählerstände, die Zahlen springen, und nichts daran sieht nach einem
Fehler aus. Mit `reusePort: false` wirft der zweite Prozess stattdessen, und aus
dem stillen Falschwert wird eine Zeile im Protokoll.

**Was die Zähler nicht erfassen.** Ressourcenabrufe werden nach der Zerlegung
der URI gezählt; wer an der Datenprüfung davor scheitert, taucht nicht auf.
Prompt-Abrufe zählen Versuche, auch gescheiterte, weil der Zählpunkt vor der
Argumentprüfung liegt. Beides ist Absicht, aber es heißt, dass die drei Zähler
nicht gegeneinander aufrechenbar sind. (Seit 0.6.34 gibt es einen vierten für
die Fehlerklassen der Werkzeuge; für ihn gilt dasselbe, siehe „Kein Fund ist
ein Ergebnis, und ein Fehler bekommt eine Klasse".)

### Zwei Angaben über den Prozess, seit 0.6.18

*Gemessen 20.08.2026 an einem laufenden Endpunkt und der Überwachung dahinter.*

Neben den Zählern stehen `bibelstudium_mcp_prozess_start_zeit_sekunden` und
`bibelstudium_mcp_prozess_info{version="…"}`. Beide sind Gauges und zählen
nichts; sie beantworten die Frage, auf die sich jede Zahl darüber bezieht.

**Der Anlass war ein Zweifel an den Zahlen, und er war berechtigt, nur anders als
vermutet.** Eine Auswertung über einen gewählten Zeitraum zeigte 42 Aufrufe eines
Werkzeugs, und nichts sagte, dass die Zählung erst seit zwei Tagen läuft. Ein
Neustart setzt die Zähler auf null; ohne den Startzeitpunkt liest sich eine kleine
Summe wie geringe Nutzung statt wie ein junger Prozess.

**Was die Messung ergab, gegen die Erwartung.** Die naheliegende Vermutung war,
`increase()` verliere den ersten Aufruf jeder Zeitreihe. Das trifft nicht zu:
Weil jeder Zähler bei der Registrierung auf 0 gesetzt wird, hat die Auswertung
einen Bezugspunkt, und alle Zeitreihen standen beim ersten Scrape auf 0. Die
einmalige Differenz (43 statt 44 über sieben Tage) entstand allein daraus, dass
zwischen Prozessstart und der Aufnahme des Ziels in die Überwachung drei Minuten
lagen. Verloren gehen ausschließlich Aufrufe zwischen dem letzten Abruf der
Zähler und einem Neustart.

**Seit 0.6.22 sind auch die nicht mehr spurlos.** Der Prozess schreibt beim
Beenden eine Schlussbilanz auf stderr, also ins Journal des Dienstes: dieselben
Aggregate wie am Metrikport, dazu Version und Laufzeit. Sie ersetzt keine
Persistenz und macht die Lücke nicht kleiner; sie hinterlässt einen Beleg, gegen
den sich eine Lücke später einordnen lässt. Zwei Festlegungen dazu, beide
gemessen: Sie läuft **nur im HTTP-Betrieb**, weil über stdio ein Desktop-Client
stderr in eine Datei umleitet und die Zählstände dort dauerhaft stünden; und der
Signalhandler beendet den Prozess ausdrücklich, weil ein registrierter Handler in
Bun die Standardbeendigung ersetzt statt sie zu ergänzen. Ohne das liefe der
Dienst nach `SIGTERM` weiter, bis `systemd` ihn nach Ablauf der Stoppfrist hart
abschösse.

**Verworfen:** eine extrapolationsfreie Auswertung über `last_over_time` minus
`first_over_time`. Sie wäre exakt, aber `first_over_time` ist in der eingesetzten
Prometheus-Fassung nicht freigeschaltet und bricht die Abfrage. `increase()`
liefert Kommazahlen und verkraftet dafür einen Zählerstand, der nach einem
Neustart wieder bei null beginnt.

**Der Startzeitpunkt wird einmal berechnet**, aus Wanduhr minus Laufzeit, nicht
bei jeder Ausgabe neu: Ein Wert, der ohne Ereignis um Millisekunden wandert, ist
Rauschen. Die Namen tragen bewusst das eigene Präfix statt der üblichen
`process_start_time_seconds`; in derselben Überwachung liegt diese Metrik bereits
für einen anderen Dienst.

## Ausgabeschemata von Hand, und warum `required` die teuerste Zeile ist

*Gemessen 02.08.2026, `JSON.stringify` über stdio, SDK 1.29.0 (deklariert ist
`^1.25.1`).*

Die sieben Lesewerkzeuge deklarieren seit 0.5.8 ein `outputSchema` und liefern
`structuredContent`.

### Was das SDK erzwingt

- `client/index.js:500`: Deklariert ein Werkzeug ein `outputSchema` und liefert
  eine **erfolgreiche** Antwort kein `structuredContent`, wirft der Client
  `InvalidRequest`. Danach validiert er mit ajv und wirft bei Abweichung
  `InvalidParams`.
- `isError`-Antworten sind davon ausgenommen. Die Fehlerpfade dieses Servers
  bleiben deshalb reiner Text; sie sind Prosa, kein JSON.
- Die automatische serverseitige Prüfung sitzt in `server/mcp.js:186-207`, also
  in `McpServer`. Dieser Server benutzt die Low-Level-Klasse `Server`. **Hier
  validiert also nichts von selbst**, und ein Auseinanderlaufen von Schema und
  Antwort fällt allein im Golden-Test auf.

Daraus folgt die wichtigste Konsequenz: Ein Schema macht ein Werkzeug für einen
Client **strenger** als vorher. Was bisher eine Antwort mit einem fehlenden Feld
war, ist danach gar keine Antwort mehr. Jedes zu großzügig gesetzte `required`
ist damit eine künftige Ausfallursache, und die Auszählung der bedingten Felder
ist nicht Fleißarbeit, sondern der eigentliche Entwurf.

### Welche Felder bedingt sind

| Werkzeug | fehlt bedingt | Beleg |
|---|---|---|
| `bible_lookup` | `hinweis`, `fussnoten` | `hinweis` nur bei Klammerwörtern; `fussnoten` an 1134 von 31 171 Versen (3,6 %) |
| `bible_original` | `woerter[].strong` | 137 554 von 137 554 SBLGNT-Wörtern ohne Strong-Nummer, WLC 5951 ohne, byzantine 0 ohne |
| `bible_crossrefs` | `gesamt`, `verse_einzeln`, `lesehinweis`, `hinweis` | `gesamt` fehlt, wo keine Querverweise geladen sind; `verse_einzeln` nur bei mehrversigem Ziel im selben Kapitel |
| `bible_concordance` | sechs Lexikonfelder, `hinweis` | `hinweis` bei gekürzter Liste **oder** vorhandenem `kjv_woerter`; beide Sätze können zusammen dastehen |
| `bible_search` | `vorkommen_gesamt`, `verteilung`, darin `vorkommen` | beide entfallen oberhalb `OCCURRENCE_SCAN_LIMIT`, gemessen an „der" mit 13 033 Treffern; `vorkommen_gesamt` und `vorkommen` auch bei mehreren Suchbegriffen, weil die Summe über alle keine Häufigkeit ist („Himmel Erde": 128 Verse, 272 Markierungen) |
| `bible_compare` | `warnung`, `quellenkonflikte`, `bezeugung`, `bezeugung_fehlt` | `bezeugung` fehlt bei **vier** NT-Versen, die TAGNT unter anderer Nummer führt, darunter Röm 14,24 (vor dem 25.12.2026 geladene Daten: 14); dort steht `bezeugung_fehlt` mit dem Grund |
| `bible_server_info` | `daten_stand`, `hinweis`, `kanon`, `zusatzdaten.strong_lexikon_sprache`, je Ausgabe `lizenz`/`nennung`/`verse_max` | `kanon` nur mit Datenbank, sonst wären es 0 Bücher; die Sprachangabe nur mit geladenem Lexikon; die drei Ausgabefelder fehlen bei einem Kürzel, das die Registry nicht kennt |

Die vier Werkzeuge mit einer Kopf-Stellenangabe (`bible_lookup`, `bible_original`,
`bible_crossrefs`, `bible_compare`) tragen sie doppelt: `reference` mit dem
Buchnamen der Datenbank und `kurzref` in der deutschen Kurzform. Der Grund ist
gemessen: Ein fremder Client schrieb `reference` beim Zitieren von Hand um und
erzeugte dabei Formen wie „2 Korinther8,9.13-15“ (06.08.2026). Alle 66 Kurzformen
sind zugleich Aliase, die Angabe geht also wieder als `book` hinein; in den
Trefferlisten steht sie bewusst nicht, dort wögen bis zu 200 zusätzliche
Zeichenketten je Antwort schwerer als der eine Handgriff.

Dazu drei Formen, die man beim Draufsehen übersieht: `vergleiche[]` hat zwei
Gestalten (`ergebnis` oder `unterschiede`), weshalb nur `paar` Pflicht ist;
`verteilung[]` trägt `buch` **oder** `kapitel`; `in_dieser_db` ist eine Abbildung
mit dynamischen Schlüsseln und braucht `additionalProperties`. Und
`quellen[].nennung` ist `string` **oder `null`**, weil `null` dort „Lizenz
verlangt keine Namensnennung" bedeutet und eine Aussage ist, kein fehlender Wert.

### Verworfen: Ableitung aus einem Zod-Schema

Zod liegt als transitive SDK-Abhängigkeit ohnehin im Baum (4.4.3), und
`z.toJSONSchema()` funktioniert. Trotzdem von Hand geschrieben, aus drei Gründen:

1. `z.toJSONSchema(s, {io: "output"})` setzt **`additionalProperties: false`**
   (gemessen). Ein später ergänztes Ausgabefeld würde damit bei einem
   validierenden Client brechen. Ergänzungen müssen hier unproblematisch bleiben.
   Vermeidbar wäre es nur mit durchgängigem `z.looseObject`, das niemand
   vergessen darf.
2. Zod würde zur zweiten direkten Laufzeit-Abhängigkeit; genau eine zu haben ist
   eine erklärte Designentscheidung.
3. Der Hauptvorteil trägt nicht weit: Auch mit Zod baut der Handler die Antwort
   weiter als Objektliteral. Zod erzwingt nur, dass sie passt, und leitet die
   Struktur nicht aus dem Code ab. Es bleibt Doppelpflege, nur mit einem zweiten
   Wächter.

### Was es kostet

`tools/list` wächst von **7201 auf 14 969 Zeichen** (+107,9 %), je Werkzeug
zwischen 399 (`bible_lookup`) und 2048 Zeichen (`bible_compare`). Eine Antwort
wächst um 63,4 bis 79,5 Prozent, weil die Nutzlast zweimal übertragen wird
(`bible_concordance` G26: 8484 → 13 877 Zeichen). Unter 100 Prozent bleibt der
Zuwachs, weil der Textblock eingerückt ist und `structuredContent` kompakt geht.

Die Spezifikation formuliert die Doppelung als SOLLTE. Weggelassen wird sie
trotzdem nicht: Ein Client, der `structuredContent` nicht anzeigt, bekäme sonst
eine leere Antwort.

### Was davon beim Modell ankommt

Erster Durchgang gegen den öffentlichen Endpunkt, nachdem die Schemata live
waren, zwei Clients, ein Durchgang je Frage. Die Nutzlast erreicht das Modell
**einmal**, nicht zweimal: Der Client zeigt die Struktur und verwirft den
Textblock (kompaktes JSON statt der eingerückten Fassung, die der Server als Text
baut). Der Aufschlag von 63 bis 80 Prozent bleibt damit auf der Leitung und
belastet das Kontextfenster nicht.

Drei Fragen waren nach Fällen ausgewählt, die vorher nachweislich schiefgingen,
und alle drei kamen richtig an: die Zahlentrennung (`treffer` 20 gegen
`vorkommen_gesamt` 22) samt einer abgeleiteten Zusatzangabe, die stimmte
(Joh 10,12 trägt tatsächlich drei Vorkommen); der Quellenkonflikt zu Mk 14,46
einschließlich des Satzes, dass der Editionstext maßgeblich ist, der am
25.07.2026 noch gefehlt hatte; die zehn Querverweise zu Joh 11,25 mit korrekten
Stimmenzahlen und den drei mehrversigen Zielen vollständig aus `verse_einzeln`.

**Nicht belegt ist, dass die Schemata das bewirkt haben.** Es gibt keinen
Vergleichslauf gegen 0.5.7, und n = 1 je Frage. Belegt ist nur: nichts wurde
schlechter, die kritischen Felder werden benutzt, die Doppelung kostet keinen
Kontext.

Zwei Abweichungen blieben, beide clientseitig, und stehen deshalb als Regeln in
`docs/anweisungen/claude-desktop.txt`: Die `nennung` wurde auf „OpenBible.info"
gekürzt, ohne die Adresse, die bei CC BY zur Bedingung gehört. Und die Variante
ἐπέβαλον/ἐπέβαλαν bekam mit „alternative Aorist-Endung" eine grammatische
Benennung, die in keinem Feld steht. Sie trifft hier zu, ist aber dasselbe Muster
wie das falsche „bewegliche Ny" vom 25.07.2026: eine Erscheinung benennen, die
die Daten nicht nennen.

### Was ausdrücklich nicht belegt ist

Ob Claude Desktop oder claude.ai `structuredContent` dem Modell überhaupt
zeigen, ist **nicht gemessen**, und ebenso wenig, ob eine `description`
**innerhalb** eines Ausgabeschemas beim Modell ankommt. Belegt ist nur die
Wirkung der `description` **am Werkzeug** (der Fall „Hesekiel-Zusatz",
25.07.2026); das ist eine andere Stelle im Protokoll. Dieser Server hat dieselbe
Annahme schon einmal teuer bezahlt: `instructions` und die Version stehen im
`initialize` und erreichen das Modell nicht, weshalb es `bible_server_info` gibt.

---

## Ressourcen liegen in Vorlagen, weil die Liste sonst der Katalog wäre

*Gemessen 02.08.2026 gegen einen frischen Server, Zeichenzahl des
`result`-Objekts.*

Die dritte MCP-Primitive ist die einzige, die dem **Nutzer** eine Geste gibt: ein
Kapitel anhängen, statt darauf zu hoffen, dass ein Werkzeugaufruf zustande kommt.
Der Fehlgriff, den das adressiert, ist gemessen (25.07.2026, „Hesekiel-Zusatz
1,1": kein Aufruf, Antwort aus dem Gedächtnis).

### Was die Liste kostet

`resources/list` geht bei jedem Sitzungsbeginn über die Leitung, und diese
Datenbank führt 31 102 Verse in 1190 Kapiteln.

| Methode | vorher | jetzt |
|---|---|---|
| `tools/list` | 14 969 | 15 171 |
| `prompts/list` | 972 | 972 |
| `resources/list` | 44 (Fehler −32601) | 939 (vier Einträge) |
| `resources/templates/list` | 44 (Fehler −32601) | 947 (drei Vorlagen) |

Verworfen wurde ein Eintrag je Buch, damit ein Client ohne Vorlagen-Anzeige
etwas sieht: 66 Einträge wären rund 13 000 Zeichen, fast eine Verdopplung
gegenüber `tools/list`. Und die Buch-Ressource wäre gar nicht auslieferbar, das
größte Buch misst **260 990 Zeichen** (Menge, Jeremia; zum Vergleich Elberfelder
Psalter 258 059). Ebenso verworfen: eine handverlesene Auswahl „häufig
gebrauchter" Kapitel. Welche das wären, ist eine editorische Wertung, und dieser
Server trifft keine Auswahl im Text.

### Größengrenzen, und wo sie herkommen

Anthropics Connector-Dokumentation nennt zwei Grenzen, beide laut Überschrift
für **Tool-Ergebnisse**: ~150 000 Zeichen für claude.ai und Desktop, 25 000
Token für Claude Code (`MAX_MCP_OUTPUT_TOKENS`). Sie auf Ressourcen anzuwenden
ist ein **Analogieschluss**, kein Beleg: eine Ressourcen-Grenze ist nirgends
dokumentiert. Maßgeblich ist die strengere Zahl, und sie betrifft ausgerechnet
den einzigen Client, für den die Ressourcen-Nutzung dokumentiert ist. 25 000
Token sind für deutschen Text überschlägig 75 000 Zeichen (rund 3 Zeichen je
Token, **geschätzt, nicht gemessen**).

Daran gemessen: Die größte Kapitel-Ressource ist Elberfelder Psalm 119. Die
Nutzlast misst 23 899 Zeichen, das vollständige `result` 25 789; die zweite Zahl
ist die belastbare, denn sie ist es, die über die Leitung geht. Überschlägig
8600 Token. Der Grundtext steht deshalb je Vers und nicht je Kapitel: Die
Grenzkosten von `bible_original` betragen **161 Zeichen je Wort** (Offb 20,1
byzantinisch, 19 Wörter: 3977 Zeichen; Offb 20,4, 59 Wörter: 10 434; fester
Anteil 910), und das größte Grundtext-Kapitel hat 1285 Wörter (`tr`, Joh 6), also
rund 208 000 Zeichen. Der größte Vers hat 59 Wörter.

### `verse_einzeln` statt `text`, und warum das Werkzeug es nicht bekommt

Eine angehängte Ressource wird zitiert, ein Werkzeugergebnis gelesen.
`bible_lookup` setzt bei mehreren Versen die Nummer in den Fließtext („16 Also
hat Gott die Welt geliebt, …"), und genau diese Form wurde bei `bible_crossrefs`
an beiden Enden abgeschnitten (25.07.2026, Joh 11,25-26). Gerechnet an Psalm
119, Luther, 176 Verse:

| Fassung | Zeichen | Faktor |
|---|---|---|
| nur `text` | 13 562 | 1,00 |
| `text` und `verse_einzeln` | 34 876 | 2,57 |
| nur `verse_einzeln` | 21 494 | 1,58 |

Beide Felder zu führen kostet mehr als das Doppelte, also ersetzt
`verse_einzeln` den zusammengesetzten Text, statt ihn zu ergänzen. Im Werkzeug
zählte derselbe Aufschlag zweimal, weil die Nutzlast seit 0.5.8 zusätzlich als
`structuredContent` mitfährt (Psalm 119 heute 27 177 Zeichen im ganzen
`result`); deshalb bleibt `bible_lookup` unverändert. Das ist entschieden, nicht
übersehen.

### Die Nutzlast ist geteilt, die Absicherung war es nicht

Werkzeug und Ressource holen ihre Verse aus derselben Funktion, aber nur das
Werkzeug hat ein `outputSchema`. Der Runner prüft jede Werkzeugantwort dagegen,
und weil `quellen` dort in `required` steht, wird ein weggefallenes Feld zum
Schemafehler. Eine Ressource kennt diese Nachprüfung nicht: Was in ihrer
Nutzlast fehlt, fehlt still.

Gemessen am 03.09.2026: `quellen` in `versesPayload` für die
nennungspflichtige Ausgabe entfernt, also der Fall, in dem eine Ressource
Wortlaut ohne die von der Lizenz verlangte Namensnennung ausliefert. Typecheck,
Golden-Lauf, HTTP-Lauf und Schemalauf blieben sämtlich grün. Derselbe Einbau an
der Werkzeugseite machte zehn Zusicherungen rot.

Daraus folgt keine Änderung am Entwurf: Ein `outputSchema` für Ressourcen sieht
die Spezifikation nicht vor, und die geteilte Nutzlast ist genau das, was
Werkzeug und Ressource zeichengleich hält. Es folgt eine Anforderung an die
Prüfung. Was beide ausliefern, braucht auf der Ressourcenseite eine eigene,
benannte Zusicherung; `tests/golden/ressourcen.ts` hält sie seither für die
Namensnennung.

### Was Clients davon anbieten

Belegt: Anthropics Connector-Dokumentation führt unter „Protocol features →
Supported" Tools, Prompts **und** Resources sowie „Text and binary resources";
unter „Not yet supported" stehen Resource-Subscriptions und Sampling. Deshalb
deklariert `createServer()` `resources: {}` ohne `subscribe` und ohne
`listChanged`. Claude Code dokumentiert die Benutzung: Ressourcen erscheinen in
der `@`-Vervollständigung neben Dateien, referenziert als
`@server:protocol://resource/path`.

**Gemessen in Claude Code, eine Sitzung, ein Beobachter:** Die
`@`-Vervollständigung listet neben den vier festen Einträgen auch die drei
Vorlagen, die Variablen stehen in der Beschreibung. Ein Kontrollserver mit genau
einer festen Ressource und einer Vorlage zeigt dasselbe Bild; seine Vorlage steht
ausschließlich in `resources/templates/list`, also ruft dieser Client beide
Methoden ab.

Angezeigt heißt aber nicht angehängt, und das ist die eigentliche Auskunft dieser
Messung: Beim Kontrollserver kam die feste Ressource mit vollem Inhalt beim
Modell an, die aus einer Vorlage gebildete URI unmittelbar danach nur als
getippte Zeile, obwohl der Server beide liest. An diesem Server über HTTP
dasselbe Bild: `bible://quellen` kam vollständig an,
`bible://kapitel/LUT/Psalter/23` gar nicht. Die Geste, die in den Vorlagen steckt,
ist über `@` also nicht erreichbar, auf beiden Transporten.

Zweierlei kommt hinzu. Das Werkzeug, mit dem das Modell selbst Ressourcen
auflistet, liefert bei beiden Servern nur `resources/list`; dort sieht es die
Vorlagen ebenfalls nicht. Und der Name entscheidet mit: Trägt der eingetragene
Server Leerzeichen im Namen, setzt die Vervollständigung ein öffnendes
Anführungszeichen, das die dokumentierte Form (`@server:protocol://resource/path`)
nicht kennt, und so kam auch die feste URI in vier Versuchen nicht an. Unter
einem kurzen Namen ohne Leerzeichen, gleicher Endpunkt, gleicher Transport, kam
sie an. Wer die vier festen Ressourcen anhängen will, trägt den Endpunkt also
lokal unter einem Namen ohne Leerzeichen ein. Ein frisch eingetragener Server
wird zudem erst nach einem Neustart der Sitzung wirksam; der erste Versuch lief
deshalb ins Leere und sah aus wie ein Fehlschlag des Namens.

**Nicht belegt:** wie Claude Desktop und claude.ai Ressourcen in der Oberfläche
anbieten.

Daraus folgt ein Feld, kein Verzicht: `bible_server_info` nennt die vier URIs und
die drei Vorlagen. Die vier festen Einträge stehen in `resources/list` und werden
von einem Client mit Ressourcen-Anzeige gefunden; die Vorlagen, in denen die
eigentliche Geste steckt, stehen in einer eigenen Methode, die die Oberfläche
zwar abruft, das Ressourcen-Werkzeug des Modells aber nicht. `bible_server_info`
ist der eine Kanal, der das Modell nachweislich erreicht, und genau dafür wurde
es gebaut, weil `instructions` aus dem Handshake es nicht tut (26.07.2026).
Gekostet hat das 359 Zeichen in der Antwort, 673 im vollständigen `result` und
202 in `tools/list`. Gespeist wird das Feld aus denselben Konstanten und mit
derselben Datenbank-Sperre wie die beiden Listen, damit eine Instanz ohne Daten
hier nichts nennt, was dort nicht abrufbar ist; zwei Zusicherungen halten die
Gleichheit fest.

Der Hilfeartikel zu lokalen MCP-Servern nennt nur Werkzeuge und Connectors. Das
MCPB-Manifest bleibt deshalb ohne Hinweis auf die Anhänge-Geste; sein Text steht
im Installationsdialog von Claude Desktop und darf dort nichts versprechen, was
dieser Client womöglich nicht kann. Ein `resources`-Array kennt das MCPB-Schema
ohnehin nicht („Resources are not included in the manifest because MCP resources
are inherently dynamic").

### Vier Zustände geprüft

Neu formulierte Fehlermeldungen beginnen mit der Aussage, nicht mit „Error:",
wie es die Hausregel verlangt; ein Client der 1.x-Reihe stellt einem
JSON-RPC-Fehler ohnehin sein eigenes `MCP error <code>: ` voran
(`types.js:2031`), das Wort stünde also doppelt. Die von den Werkzeugen
geerbten Meldungen behalten ihr Präfix: dort dieselbe Zeichenkette zu liefern
wiegt schwerer als der Hausstil. Und die Prüfreihenfolge folgt der des
Werkzeugs (Namenslänge, Kapitel, Versliste, dann Auflösung), sonst gilt die
Zusicherung „dieselbe Meldung" nur für einzeln verletzte Bedingungen.

Gemessen gegen frische Prozesse: stdio mit Datenbank (alle Vorlagen lesbar),
stdio ohne (beide Listen leer, der Abruf wirft und nennt `bible_setup`), HTTP mit
Datenbank (dasselbe Ergebnis über den Endpunkt), HTTP ohne (Listen leer, der
Abruf wirft und sagt „nur serverseitig zu beheben", ohne ein Werkzeug zu nennen,
das dort nicht existiert). `/health` meldet in beiden Fällen ohne Datenbank 503.

---

## Der Anmerkungsapparat einer Ausgabe ist ein eigenes Feld

*Gemessen 05.08.2026.*

Eine gedruckte Bibelausgabe sagt an einer Stelle selbst, dass ihre Wiedergabe
eine Wahl unter mehreren ist: in der Fußnote. Genau diese Auskunft fehlte dem
Server. Sie liegt jetzt in `verse_notes` und erscheint als Feld `fussnoten` an
`bible_lookup` und den beiden Textressourcen.

**Der Apparat ist die Stimme der Ausgabe, `hinweis` die des Servers.** Deshalb
zwei Felder statt eines, und deshalb trägt jeder Eintrag die Stellenangabe der
Ausgabe mit (`stelle`, etwa „3,16") statt einer, die der Server neu formuliert.

**Die Querverweisnoten der Lieferung bleiben draußen.** Sie sind mit 43 971
Einträgen der weitaus größere Teil, und der Server führt bereits 344 781
Verweise aus OpenBible.info. Zwei Verweisnetze nebeneinander hieße, bei jedem
Aufruf zu entscheiden, welches gilt. Hinzu kommt die abweichende Versifikation
der Lieferung (siehe unten): Ihre Verweisziele stimmten mit den vorhandenen nicht
überein.

**Nicht nach Notentyp ausgewählt.** Der Wunsch lag nahe, nur die Noten mit
alternativer Übersetzung zu übernehmen. USX kennt dafür keinen Marker, es gibt
allein `style="f"`; eine Typisierung nach dem Anfangswort wäre eine
Interpretation des Servers am Verlagstext, und sie wäre falsch, sobald eine Note
zwei Dinge zugleich sagt.

**Verankert wird nach der Stellenangabe der Note, nicht nach dem umgebenden
Vers.** Verse sind in USX Meilensteine; eine Note steht irgendwo dazwischen.
Beides fällt in 1219 von 1220 Fällen zusammen. Die Ausnahme ist die Note zu
Ps 119,1: Sie hängt an der Akrostichon-Überschrift **vor** dem ersten Vers des
Kapitels und ginge beim Ankern nach dem Vers verloren. Die Stellenangabe trägt:
alle 1220 haben die Form „K,V", und alle 1220 Ziele existieren als Vers.

**Der Parser braucht eine Deny-Liste, und das ist der Fund, den eine
Gesamtsumme nicht hergibt.** 3885 der 31 171 Verse (12,5 %) überspannen eine
`<para>`-Grenze. Dazwischen liegen in fünf Fällen Dinge, die nicht zum Vers
gehören: Abschnittsüberschriften (Apg 9,19, Jes 59,15) und Sprecherangaben
(Hld 7,1, 7,10, 8,5). Wer „alle Textknoten zwischen `sid` und `eid`" einsammelt,
liefert die Überschrift als Verstext aus, und die Verszahl stimmt dabei. Nicht
auf der Liste steht `d`, die Psalmüberschrift (11 Fälle): Die deutsche Zählung
dieser Ausgabe führt sie als Vers 1, sie gehört hinein. Gegengeprüft wird gegen
`versification.vrs` der Lieferung, 1189 Kapitel, keine Abweichung.

**Die Registry in `translations.ts` hat ein Feld `quelle` bekommen, und der
Grund ist ein Fehler, der beinahe passiert wäre.** Sie sieht wie eine
Deklaration aus und ist zugleich die Arbeitsliste von `scripts/download.ts`:
Bei `all` leitet es die Codes aus `Object.keys(TRANSLATIONS)` ab, und
`scripts/setup.ts` führt diesen Schritt als `required`. Ein Eintrag, dessen
Quelldateien nicht bei bolls.life liegen, hätte damit jeden Erstaufbau
abgebrochen, auch den eines MCPB-Nutzers über `bible_setup`, und weil der
Schritt `required` ist, wären die sieben folgenden Datensätze mit ausgefallen.
Aufgefallen wäre es beim Entwickeln nie: Die Datenbank steht ja längst.

Aus demselben Grund nennen die Meldungen von `requireTranslation` nur noch
**geladene** Ausgaben. Vorher zählten sie den gesamten Registry-Bestand auf und
schickten den Aufrufer bei einer nicht geladenen Ausgabe zu
`bun run download <code>`. Am authlosen HTTP-Endpunkt ist der Aufrufer ein
Fremder: Er bekäme einen Namen genannt, den dieser Server nicht liefert, und
einen Befehl, den er nicht ausführen kann.

**Was die Breitenprüfung dazu lernen musste.** `tests/schema-coverage.ts` zog
seine Stichprobe aus Luther und rief sie gegen alle Übersetzungen ab. Bei einer
Ausgabe mit deutscher Versifikation trifft das reihenweise daneben: 136 Kapitel
mit abweichender Verszahl, zwei Bücher mit abweichender Kapitelzahl (Joel 4
statt 3, Maleachi 3 statt 4). Die Aufrufe wären als „nicht gefunden"
durchgelaufen und hätten als Fehlerantworten gezählt, nicht als geprüfte
Nutzlasten: Der Lauf bliebe grün und hätte weniger geprüft, als er meldet.
Solche Ausgaben bekommen jetzt ihre eigene Stichprobe, erkannt daran, dass sie
Verse führen, die Luther nicht hat. Der Breitenlauf wuchs dadurch am selben Tag
von 582 auf 597 Aufrufe und von 578 auf 593 geprüfte Antworten, bei 0
Schemafehlern.

Das gilt nicht nur für die neue Ausgabe. Menge zählt seit je ebenso, und
`books.chapters` stammt aus dem Luther-Lauf und führt Joel mit 3 und Maleachi
mit 4: für Menge heute schon falsch. Umgerechnet wird nichts, jede Ausgabe
behält ihre Zählung.

---

## Eine Namensnennung nennt die Lizenz und den Weg zu ihr

*Geprüft 03.09.2026 gegen den Lizenztext.*

CC BY 4.0 verlangt in Ziffer 3.a.1.C, die Lizenz zu benennen **und** ihren Text
oder eine URI darauf beizugeben. Die Nennung der Schlachter 1951 benannte die
Lizenz seit je, führte aber allein die Quellseite; die Lizenz war damit nur
mittelbar erreichbar, über einen Link auf einer fremden Seite. Seither steht
die Lizenz-URI in der Nennung, und die Quellseite bleibt als Lizenzerklärung
dahinter (166 Zeichen vorher, 228 heute, beides gemessen).

Zwei Feinheiten, die dabei entschieden wurden:

- **Die Quellseite schreibt den Rechteinhaber falsch** („Genfer
  Bibelgeschellschaft", an zwei von drei Stellen der Seite). Die Nennung
  berichtigt das stillschweigend. Eine Namensnennung soll den Rechteinhaber
  nennen, nicht seine Verschreibung; dass sie damit nicht buchstabengetreu die
  „above copyright information" wiedergibt, ist der geringere Preis.
- **Die übrigen CC-BY-Quellen führen die URI weiterhin nicht** (OpenBible.info,
  STEPBible TAGNT und TBESG/TBESH, Strong über Open Scriptures). Die Auflage
  gilt dort genauso. Das ist ein offener Punkt und keine Entscheidung; er steht
  als solcher im Kommentar an `DATASET_QUELLEN` in `src/editions.ts`. Der
  Eintrag `parallelen` führt seine URI schon länger, dort aber aus einem
  eigenen Grund: Bei Share-Alike ist sie das Mittel, mit dem ein
  Weiterverwender die Auflage überhaupt erfüllen kann.

---

## Eine Grenze, die eine Zusage einhält, gehört an die Ausgabe und nicht an den Server

*Gemessen 05.08.2026.*

Zwei Ausgaben geben je Abruf höchstens 20 Verse im Wortlaut aus, die übrigen drei
alles wie bisher. Die Zahl ist nicht abgeleitet und nicht gewählt, sie ist einem
Verlag zugesagt; ableitbar ist sie aus keiner anderen Grenze dieses Servers, und
eine konstruierte Herleitung wäre eine Fiktion gewesen.

**Der Ort ist die Registry, nicht `server.ts`.** Eine Konstante bei den `MAX_*`
hätte gebraucht, was daneben steht: die Menge der betroffenen Kürzel. Das ist die
zweite Angabe, die vergessen wird, sobald eine sechste Ausgabe dazukommt, und
genau das Muster, das in diesem Repo zweimal auseinandergelaufen ist. Als Feld
`verseMax` neben `license` und `attribution` erzwingt `satisfies` bei jedem neuen
Eintrag eine Aussage, und `null` heißt dort „keine Grenze" und nicht „vergessen".
Das ist zugleich der Rückweg: Kein Handler liest die Registry, alle fragen
`verseBudget()`, eine andere Zahl kostet also eine Zeile.

**Gekürzt und gemeldet, nicht abgewiesen.** Abweisen machte „zeig mir Psalm 119"
unbenutzbar, und das ist bei einem Werkzeug für Bibelarbeit der Normalfall.
Gemessen haben 768 der 1189 Kapitel in der einen und 765 in der anderen Ausgabe
mehr als 20 Verse.

**Querverweise werden je Verweis budgetiert, nicht je Vers, und das ist der
teuerste Teil der Entscheidung.** Eine Grenze auf Versebene schneidet mitten in
eine Versspanne: `stelle` nennt weiter „Johannes 11,25-26", `verse_einzeln` trägt
einen Teil davon, und die Ellipse `… [bis V. n]` greift nur, wenn die Spanne
schon den Deckel von vier Versen sprengt, sagt es also nicht. Gemessen träfe das
3335 von 29 364 möglichen Abrufen bei `limit: 30`. Das Feld `verse_einzeln`
existiert eigens gegen unvollständiges Zitieren, und der `lesehinweis` daneben
fordert ausdrücklich zur vollständigen Übernahme auf: Ein still halbierter
Verweis wäre der Hausfehler dieses Servers ein viertes Mal gewesen, diesmal neben
einer Lizenzzusage. Deshalb `nimmGanz()`, das eine Einheit nur vollständig
bewilligt und nach der ersten Ablehnung sperrt. Die Sperre ist nicht Zierrat:
Ohne sie rutschte hinter einem abgelehnten dreiversigen Verweis noch ein
einversiger durch, und die Antwort bekäme ein Loch.

**Die Verweise bleiben trotzdem alle stehen, ohne `text`.** Die Verweisdaten sind
CC BY und stammen nicht vom Verlag; begrenzt ist der Wortlaut, nicht die
Stellenangabe. Die Liste zu kürzen hätte `verweise.length` von der Übersetzung
abhängig gemacht, und dieselbe Frage lieferte in der einen Ausgabe 23 und in der
anderen 15 Verweise, ohne dass die Datenlage verschieden wäre.

**Die Auslegung der zweiten Zusage ist entschieden, nicht angenommen.** Der Satz
„Bei einer Wortsuche über die ganze Bibel sieht der Nutzer darüber hinaus nur die
Stellenangaben" lässt sich auch als „bei der Suche gar kein Text" lesen; ein
Gegenleser hat genau das vorgebracht. Umgesetzt ist die andere Lesart: die ersten
20 Treffer mit `text`, alle weiteren nur mit `stelle`. Entschieden vom Verfasser
des Briefes.

**Die Grenze gilt je Abruf, und das ist die Zusage, nicht ein Versäumnis.** Dass
ein Modell mehrfach abrufen und ein Kapitel zusammensetzen kann, ist bekannt und
entschieden: Der Brief sagt „jeder Abruf höchstens 20 Verse", nicht eine
Sitzungssumme. Eine Drosselung über Abrufe hinweg bräuchte Zustand, den der
HTTP-Modus bewusst nicht führt, und die Zusage verlangt sie nicht. Was bleibt:
Keine Antwort fordert zum Nachladen des Rests auf.

**Der Anmerkungsapparat bekommt ein eigenes Budget derselben Größe.** Ob
Notentext als „Verse im Wortlaut" zählt, ist mit dem Verlag nicht geklärt.
Zwei Vorkehrungen beantworten die Frage nicht, machen sie aber folgenlos: Die
Noten werden aus dem bereits gekürzten Versbestand abgeleitet, und sie zählen
zusätzlich gegen ein zweites Budget. Der Apparat kann die Grenze also auch dann
nicht sprengen, wenn sie später bejaht wird. Eine zweite, frei erfundene Zahl
gibt es dafür nicht: Das Budget hat dieselbe Größe wie das der Verse, damit die
Registry weiterhin die einzige Stelle bleibt. Gemessen greift es nie: 1220 Noten,
höchstens 15 je Kapitel, 12 innerhalb der ersten 20 Verse, 3 je Vers. Damit ist
es Vorsorge wie `MAX_VERSES_LENGTH`, und wie dort gibt es aus demselben Grund
keinen Testfall: Er ließe sich mit diesen Daten nicht herstellen.

**Die eine Stelle, die kein Typfehler ist.** In `bible_search` liest der
Klammerhinweis die Datenbankzeilen, und deren `text` bleibt eine Zeichenkette,
auch wenn die Antwort ihn nicht ausliefert. Ohne Umstellung warnte die Antwort
vor Klammern in Versen, die sie nicht enthält, und der Typecheck sagte nichts
dazu. In `bible_crossrefs` fängt er dieselbe Verwechslung, weil das bedingte Feld
dort als `text?: string` inferiert (mit `tsc --strict` geprüft): Der naive Zugriff
scheitert mit TS2345, der `typeof`-Filter geht durch.

**Ein leerer `text` in `bible_crossrefs` ist entfallen.** Findet sich zu einem
kapitelübergreifenden Ziel kein Vers in der gewählten Übersetzung, stand dort
seit je `""`. Seit die Grenze dasselbe Feld weglassen kann, stünden zwei
Bedeutungen nebeneinander, und die eine sähe aus wie die andere. Jetzt fehlt das
Feld in beiden Lagen. Der leere String war nie eine Aussage: Er sagte nicht, dass
der Vers fehlt, und auch sonst nichts.

---

## Eine Kürzung, die der Server selbst vornimmt, muss in der Antwort stehen

*Gemessen 06.08.2026 am ausgerollten Dienst.*

`bible_crossrefs` schneidet ein mehrversiges Verweisziel bei vier Versen ab und
hängt an `text` die Ellipse `… [bis V. n]`; über eine Kapitelgrenze hinweg steht
nur der erste Vers da, mit `… [Abschnitt bis c,v]`. Beides ist gewollt: Ziele
über viele Verse sind häufig (18 419 der 344 781 Verweiszeilen haben eine Spanne
über vier Verse, 637 überschreiten eine Kapitelgrenze), und ungekürzt trüge eine
Antwort mit 30 Verweisen ein Vielfaches an Text.

Gemeldet wurde die Kürzung aber nur in `text`, und ausgerechnet dort liest sie
niemand: `verse_einzeln` gibt es, weil Konsumenten die zusammengesetzte
Zeichenkette an beiden Enden abschneiden, und der `lesehinweis` schickt sie
deshalb ausdrücklich dorthin. Er verlangte, „die Verse vollständig zu
übernehmen", während das Feld vier von neun trug und über eine Kapitelgrenze
hinweg ganz fehlte. Wer der Anweisung folgte, gab „Sprüche 8,22-30" aus und
lieferte 22-25. Der Fall ist nicht selten: Johannes 1,5 löst ihn beim
Vorgabelimit zweimal aus.

Deshalb `abschnitt_gekuerzt` je Verweis, mit `verse_gezeigt` und, wo die Länge
feststeht, `verse_gesamt`. Der Name ist bewusst nicht `gekuerzt`: So heißt bereits
das Feld der Antwort, das die Wortlaut-Grenze der Ausgabe meldet, und das rechnet
in Versen über alle Verweise hinweg. Die beiden nebeneinander unter demselben
Namen zu führen hat schon einmal zu einer Verwechslung der Einheiten geführt.

**Verworfen:** `stelle` auf die gelieferten Verse zurücksetzen. Sie ist die
Angabe des Verweisziels aus der Quelle; sie zu beschneiden verlöre die
Information, wie weit das Ziel reicht, und machte eine korrekte Angabe falsch,
um eine fehlende zu ersetzen.

Derselbe Zug betrifft `bracketHints()`. Beide Marker tragen eckige Klammern und
lösten den Hinweis aus, Wörter in eckigen Klammern gehörten „zum Wortlaut der
Übersetzung und sind keine Einfügung dieses Servers": eine Aussage, deren
Auslöser ausschließlich eine Einfügung dieses Servers war. In Luther, Schlachter
1951 und Elberfelder gibt es keinen einzigen Vers mit eckigen Klammern, dort war
der Satz also immer falsch. Die Marker sind seither von der Prüfung ausgenommen;
sie liegen zusammen mit ihr in `werkzeug-helfer.ts`, weil ein geändertes
Markerformat den Fehler sonst still zurückbrächte.

## Dieselbe Stellenangabe trifft nicht in jeder Ausgabe denselben Text

*Gemessen 06.08.2026.*

Die Ausgaben zählen nicht überall gleich. 140 der 1190 Kapitel weichen
voneinander ab: 3. Mose 6 hat in Elberfelder, Menge und Schlachter 2000 23
Verse, in Luther und Schlachter 1951 dagegen 30, während Kapitel 7 in allen fünf
38 hat. Die Differenz wandert also nicht weiter, sie sitzt an der Kapitelgrenze.

Die Folge stand ohne jeden Vorbehalt in der Antwort: „3. Mose 6,20" lieferte in
Luther das Opfer Aarons und in Elberfelder den Vers, der bei Luther 6,27 ist.
Zwei solche Antworten nebeneinander lesen sich wie zwei Übersetzungen derselben
Stelle, und genau so wurden sie wiedergegeben. Das ist keine Datenlücke; beide
Ausgaben sind vollständig.

`bible_lookup` und die Textressourcen tragen deshalb einen Satz, der die Länge
je Ausgabe nennt und sagt, dass der Abgleich am Wortlaut zu erfolgen hat, nicht
an der Versnummer.

**Verworfen:** eine Abbildung von Vers auf Vers. Sie läge nahe und wäre die
eigentlich nützliche Auskunft, aber eine solche Tabelle liegt hier nicht vor,
und eine abgeleitete wäre geraten. Eine falsche Zuordnung ist schlimmer als
keine, weil sie geprüft aussieht.

**Verworfen:** die Auskunft in `bible_server_info` oder die Dokumentation. Der
Fall tritt bei einem einzelnen Abruf auf, und was nicht im Ergebnis steht,
erreicht das Modell nicht.

## Die Voreinstellung gehört dem Endpunkt, die Konstante gehört jedem Klon

*Gemessen 06.08.2026.*

Der gehostete Dienst führt die Schlachter 2000 und soll sie voreinstellen. Die
Konstante `DEFAULT_TRANSLATION` dafür umzuwidmen scheidet aus, aus zwei
unabhängigen Gründen. Erstens gilt sie jedem Klon, und dort gibt es die Ausgabe
nicht: Jeder Abruf ohne `translation` liefe in „Ihre Quelldateien werden nicht
mitgeliefert, das lässt sich hier nicht nachholen." Zweitens trägt die Konstante
eine zweite Bedeutung, die mit der Ausgabe nichts zu tun hat: `download.ts`
macht an ihr fest, welcher Lauf die Tabellen `books` und `aliases` schreibt. Eine
Umgebungsvariable des Servers darf nicht bestimmen, woher die Buchnamen stammen.

Deshalb `BIBLE_DEFAULT_TRANSLATION`, aufgelöst in `werkzeug-helfer.ts` und nicht
in `translations.ts`: Erst dort ist bekannt, was tatsächlich geladen ist, und
`translations.ts` importiert nichts, damit die Aufbau-Skripte an ihr hängen
können, ohne die Laufzeit mitzuziehen.

**Der Rückfall warnt, statt den Start abzubrechen.** Ein unbekanntes Kürzel oder
eine nicht geladene Ausgabe fällt auf die eingebaute zurück und meldet das auf
stderr. Abbrechen wäre lauter, aber teurer: Eine falsche Zeile in einer
Unit-Datei nähme einen öffentlichen Endpunkt vom Netz, während der Rückfall
weiter gültigen, frei lizenzierten Text liefert. Die Richtung stimmt auch
lizenzrechtlich, denn zurückgefallen wird nie auf eine Ausgabe, für die keine
Lizenz vorliegt.

**Der teuerste Fehler wäre gewesen, die Selbstauskunft zu vergessen.**
`inputSchema.default` ist nicht bloß Beschreibung: Ein Client darf daraus einen
weggelassenen Wert materialisieren und ihn ausdrücklich senden. Drei Werkzeuge
deklarierten zunächst weiter `"LUT"`, während das Verhalten bereits eine andere
Ausgabe lieferte; ein solcher Client hätte die Einstellung des Endpunkts still
ausgehebelt, und kein Testlauf wäre rot geworden. Vorgabewert und
Beschreibungstext werden deshalb aus derselben Konstante erzeugt, und
`bible_server_info` nennt die wirksame Vorgabe zusätzlich zur Ressource: Es ist
der Kanal, den das Modell nachweislich sieht.

# Fehlermeldungen und Argumentprüfung

## Eine Meldung nennt die verletzte Bedingung, nicht irgendeine

*Gemessen 26.07.2026, 05.08.2026 und 06.08.2026.*

Derselbe Fehler ist hier zweimal aufgetreten, in derselben Gestalt: mehrere
Bedingungen in einer Prüfung gefaltet, und die eine Sammelmeldung nennt dann eine
Bedingung, die die Eingabe erfüllt.

**Erster Fall, 26.07.2026:** Länge und Anwesenheit gefaltet, worauf ein 60 Zeichen
langer Buchname „'book' is required" bekam. Behoben wurde damals die Länge; die
Typfaltung blieb stehen.

**Zweiter Fall, 05.08.2026, zehn Tage später.** Er war breiter als notiert:
Gemessen falten **vier** Werkzeuge Anwesenheit und Typ (`bible_lookup`,
`bible_original`, `bible_crossrefs`, `bible_compare`), und `bible_search` faltet
bei `query` sogar **drei** Bedingungen. Der schlimmste Fall stand deshalb bei der
Suche: Ein 150 Zeichen langer Suchausdruck bekam „Error: 'query' is required (max
100 characters)" – gesetzt, eine Zeichenkette, allein zu lang, und die Meldung
nannte zwei Bedingungen, die er erfüllte.

Die Ursache ist beide Male dieselbe: eine Zahl neben einer Sammelmeldung. Die 100
stand zweimal nackt da, im Vergleich und im Meldungstext. Sie heißt jetzt
`MAX_QUERY_LENGTH` und steht bei den übrigen Grenzen.

### Was gemeinsam wurde und was beim Werkzeug bleibt

Die Typmeldungen sind gemeinsame Konstanten (`bookNotAString`, `queryNotAString`,
`queryTooLong`), denn vier Werkzeuge geben die erste wortgleich aus. Die
„is required"-Meldung bleibt dagegen **beim Werkzeug**, und das ist kein
Versehen: Sie trägt dessen eigene Beispiele, und `bible_compare` nennt dort nur
neutestamentliche Bücher, weil es alttestamentliche mit einer eigenen Meldung
abweist. Eine gemeinsame Konstante hätte an dieser Stelle ein Beispiel angeboten,
das das Werkzeug nicht annimmt. Die Typmeldung trägt umgekehrt gar keine
Beispiele: Sie benennt die Bedingung, und die Beispiele stehen schon in der
Meldung eine Prüfung davor.

Die Anwesenheitsprüfung fragt auf `undefined`, `null` und `""` ab und **nicht**
auf `!book`: `0` und `false` sind gesetzte Werte vom falschen Typ und bekommen
deshalb die Typmeldung.

### Seit dem 06.08.2026 ist die Reihenfolge eine Zusage

Die drei Buchprüfungen liegen in `requireBookName` und bedienen vier Werkzeuge.
Die Reihenfolge Anwesenheit, dann Typ, dann Länge ist damit an einer Stelle
festgelegt statt viermal nachgebaut. Ausschlaggebend war nicht die
Zeilenersparnis, sondern dass beide historischen Korrekturen genau dieses Trio
betrafen und beide Male vier zeichengleiche Änderungen kosteten: `44d282c`
(26.07.2026) zog die Länge heraus und ließ die Typfaltung stehen, `7bb3872`
(05.08.2026) zog sie zehn Tage später nach.

Kapitel- und Versprüfung sind **nicht** mitgegangen, obwohl sie im selben Block
stehen: Sie sind je eine Bedingung mit je einer Meldung, Grenze und Text liegen
seit dem 26.07.2026 in gemeinsamen Konstanten, und die Faltung kann dort nicht
entstehen. Auch der Ressourcen-Pfad hält seine Fassung selbst, denn er wirft
(`rpcError`) statt zurückzugeben, und URI-Segmente sind immer vorhanden und immer
Zeichenketten; sein Kopfkommentar begründet ausdrücklich, warum dort nichts
zusammengelegt wird.

**Offen und ausdrücklich nicht mitrepariert:** `chapterOutOfRange` und
`verseOutOfRange` falten dieselbe Klasse. Ein **fehlendes** `chapter` hört „must
be an integer between 1 and 150", also eine Bereichsaussage über einen Wert, der
nicht da ist. Das zu ändern wäre eine Verhaltensänderung und lag außerhalb des
Auftrags.

## Ein Buchname trifft nur am Wortanfang

*Gemessen 24.12.2026.*

Im Feld `book` darf ein Name unvollständig sein, wenn er kein Alias ist. Gesucht
wurde er an jeder Stelle des Buchnamens, und dann kam der Text eines falschen
Buchs, ohne Hinweis: „Ga“ ergab Haggai, „He“ Nehemia, „Bar“ (Baruch) die
Offenbarung. Jetzt zählt nur der Anfang eines Wortes. „Ga“ ist Galater, „Kor“
weiter der 1. Korintherbrief, und ein Stück aus der Wortmitte bekommt eine
Fehlermeldung.

„Lied“ für das Hohelied traf nur über die Wortmitte und ist deshalb jetzt ein Alias.
Aliase stehen in der Datenbank: Eine ältere kennt ihn erst, wenn `bun run download`
gelaufen ist.

Passt ein Name auf mehrere Bücher, gilt weiter das erste: „Korinther“ ist der 1.
Korintherbrief, „Jo“ Josua. Seit dem 25.12.2026 sagt der `hinweis` das und nennt
alle passenden Bücher. Verworfen ist, solche Namen abzuweisen: Clients verlassen
sich auf die Auflösung, und die Antwort zeigt jetzt, was gelesen wurde.

## Kein Fund ist ein Ergebnis, und ein Fehler bekommt eine Klasse

*Gemessen 13. und 17.11.2026, an den Zählern je Werkzeug und Ausgang und an
einer Stichprobe echter Aufrufe eines einzelnen Clients.*

**Der Befund.** Bei `bible_search`, `bible_concordance` und `bible_crossrefs`
stand ein auffälliger Teil der Aufrufe als Fehler da. Zwei Dinge ließen sich
daran nicht ablesen. Erstens, wie viele dieser Fehler gar
keine waren: „Keine Treffer" und „Keine Vorkommen" gingen als `isError` hinaus,
obwohl die Anfrage richtig gestellt war. Zweitens, woran der Rest scheiterte:
Der Zähler kannte den Ausgang, nicht die Ursache. Bei `bible_crossrefs` war die
naheliegende Erklärung (leere Ergebnisse) nachweislich falsch, denn 29 364 der
31 102 Verse führen Verweise; was dort scheiterte, blieb unbekannt.

**Was ein leeres Ergebnis ist, und was nicht.** Erfolg mit der Zahl null wird
nur, was eine Zahl ist. Drei Lagen sehen gleich aus und sind es nicht:

| Lage | Antwort |
|---|---|
| Suche ohne Treffer in einem vorhandenen Index | Erfolg, `treffer: 0` |
| Suche in einer Ausgabe ohne Indexblock | Fehler: Es wurde nichts durchsucht |
| Strong-Nummer mit Lexikoneintrag, in der Edition nicht belegt | Erfolg, `gesamt: 0` |
| Lemma, das nur eine andere geladene Edition führt | Erfolg, `gesamt: 0`, der Satz nennt sie |
| Wort, das weder Lexikon noch eine Edition kennt | Fehler: Dahinter steht womöglich nur eine Schreibweise |
| Vers ohne Querverweis (1738 Verse) | Erfolg, `gesamt: 0` |
| Vers, den die Ausgabe nicht führt | Fehler mit der Bedingung |
| Verweisdatensatz nicht geladen | Fehler: Es wurde nicht gezählt |

Die Sätze selbst sind geblieben; sie stehen jetzt im `hinweis` statt als
Fehlertext. Gemessen an den Daten vom 17.11.2026: 143 griechische
Strong-Nummern des Lexikons fehlen im Mehrheitstext, 638 Lemmata des SBLGNT
ebenso.

**Warum ein eigener Ausgang `leer`.** Als `ok` gezählt verschwände die eine
Auskunft, die der alte Fehlerzähler unfreiwillig gab: wie oft eine Suche nichts
findet. Das ist ein Signal über das Werkzeug (es sucht exakte Wortformen), kein
Betriebsfehler.

**Warum die Fehlerklasse am Objekt hängt und nicht im Ergebnis steht.** Sechs
Klassen (`eingabe`, `buch`, `stelle`, `ausgabe`, `bestand`, `betrieb`), gesetzt
als Pflichtargument von `errorResult` und in einer `WeakMap` am Ergebnisobjekt
gehalten, gelesen allein in der Zählhülle. Verworfen wurde ein Feld im
Fehlerergebnis: Es wäre Schnittstelle geworden, die kein Client braucht, denn
die Meldung nennt die verletzte Bedingung bereits. Der Preis des gewählten Wegs
steht am Code: Wer das Ergebnis zwischen Handler und Hülle kopiert, verliert
die Klasse ohne Typfehler. Geprüft wird die Zuordnung deshalb im Prozess, je
Klasse an mindestens einem Handler; über HTTP ist nur die eine Klasse zu sehen,
die ohne Datenbank entsteht.

**`verse` und `verses`.** `bible_lookup` nennt sein Argument `verses`, die drei
Einzelvers-Werkzeuge nennen es `verse`. In einer Prüfreihe gingen zwei von fünf
Aufrufen an diesen Unterschied verloren (02.09.2026). Seit 0.6.34 nimmt jedes
der vier das Argument der anderen an, wenn sein eigenes fehlt; das eigene geht
vor, und eine Spanne an einem Einzelvers-Werkzeug bekommt ihre eigene Meldung.
Im `inputSchema` steht das nicht: Es ist Nachsicht wie bei `"3"` statt `3`,
kein zweiter Weg, den ein Client lernen soll.

---

# Prüfen und Messen

## Zwei Prüfarten für die Schemata, weil keine allein reicht

*Gemessen 02.08.2026, Zahlen fortgeschrieben bis 06.08.2026.*

Seit 0.5.8 ist eine Erfolgsantwort ohne `structuredContent` kein unvollständiges
Ergebnis mehr, sondern ein harter Fehler beim Client. Die Golden-Tests decken die
benannten Fälle ab; dazwischen liegt jeder selten genommene Rückgabepfad.
`tests/schema-coverage.ts` (`bun run test:schemas`) prüft deshalb in die Breite:
deterministisch gezogen (jeder 700. Luther-Vers durch alle Werkzeuge, alle
Übersetzungen, alle NT-Editionen, dazu die 14 NT-Verse ohne TAGNT-Zeile), jede
Antwort gegen das `outputSchema` aus `tools/list`.

Erster Lauf: 420 Aufrufe, 416 gültig, **0** Schemafehler, **0** Erfolgsantworten
ohne `structuredContent`, **0** Abweichungen zwischen Textblock und Struktur.
`required` ist damit auch dort nicht zu streng, wo es teuer wäre: Joh 7,53 steht
im Mehrheitstext, hat aber keine TAGNT-Zeile und liefert korrekt eine Antwort
ohne `bezeugung`. Heute sind es 593 geprüfte Antworten in 1,3 Sekunden.

**Der eigentliche Befund ist die Arbeitsteilung.** Die Breite fand keinen
einzigen Klammerhinweis von `bible_lookup`, und konnte es nicht: Klammern gibt es
in 137 von 31 166 Menge-Versen. Ein Zufallslauf findet falsche Typen und
vergessene Pfade, die benannte Liste findet das seltene Feld. Deshalb läuft der
Breitentest **nicht** bei jedem Commit, sondern nach Änderungen an einem Schema
oder einer Nutzlast, und die Ausgabe nennt je Werkzeug die gesehenen Felder: Was
dort fehlt, braucht einen benannten Fall im Golden-Test.

Beide teilen sich den Prüfer in `tests/schema-validator.ts`. Er kann nur die
Teilmenge von JSON Schema, die hier vorkommt, und das ist Absicht: alles darüber
wäre ungeprüfter Code, der geprüften Code bewacht. *Nachtrag 02.09.2026:* Eine
Regel prüft er seither, die JSON Schema nicht kennt: ein Feld in der Antwort,
das das Schema nicht nennt, ist ein Befund (Hauspolitik, nicht
`additionalProperties: false`, das bewusst nirgends steht). Drei Felder waren
so zwölf Tage lang undeklariert unterwegs, golden-getestet und unbemerkt. `ajv` läge als transitive
SDK-Abhängigkeit bereit und wäre als `devDependency` vertretbar (die Laufzeit
bliebe bei einer Abhängigkeit), nur zu 95 Prozent ungenutzt.

Dass der Prüfer nicht alles durchwinkt, ist die eine Aussage, die er über sich
selbst nicht treffen kann; sie steht als fünf bekannt kaputte Antworten im Bündel
`tests/golden/search.ts`, wo die echte Antwort liegt, an der sie gemessen werden.
**Ein Validator, der versehentlich alles durchwinkt, verhält sich exakt wie ein
bestandener Test.**

## Das Release baut gegen eine benannte Bun-Fassung, der Lint-Lauf gegen die neueste

Ein MCPB-Bundle besteht aus zwei Dateien, dem Manifest und einem Binary aus
`bun build --compile`. Das Binary trägt die Bun-Laufzeit in sich, seine Größe
hängt also an der Fassung, mit der gebaut wurde, und nicht nur am Quellstand.
Gemessen am 07.08.2026 an v0.6.14, demselben Commit, zweimal gebaut:

| | Bundle | Binary darin | Bun |
|---|---|---|---|
| CI, wie veröffentlicht | 36.682.583 B | 95.275.136 B | 1.3.14 |
| lokal, vor dem Angleichen | 40.125.110 B | 104.614.551 B | 1.3.10 |

Das Manifest war in beiden byteidentisch (5.016 B), der Unterschied steckt
vollständig im Binary: 9,34 MB unkomprimiert, 3,44 MB im gepackten Bundle. Beide
antworteten im stdio-Rauchtest gleich, mit derselben `serverInfo` und demselben
Verstext. Nach `bun upgrade` auf 1.3.14 traf der lokale Bau die Größe des
Release-Assets auf das Byte.

Zustande kam der Abstand durch `bun-version: latest` in `release.yml`. Die
Werkstatt hing fünfeinhalb Monate zurück, die CI baute mit der neuesten Fassung.
Zwei Dinge folgen daraus, und beide sind der Grund für den Pin. Kein Release ist
nachbaubar, solange die Fassung wandert. Und die Laufzeit, die Nutzer bekommen,
ändert sich, ohne dass jemand es entschieden hat, und das Bundle, das hier
geprüft wird, ist dann nicht das, das ausgeliefert wird.

`release.yml` steht deshalb auf einer benannten Fassung, die bewusst und mit
Changelog-Eintrag hochgezogen wird. `lint.yml` bleibt auf `latest` und ist damit
der Kanarienvogel. Eine neue Bun-Fassung trifft dort auf Typecheck und
Startzustände, bevor sie in ein Artefakt gerät. Verworfen wurde beides einzeln.
Überall `latest` war der bisherige Zustand und hat den Abstand oben erzeugt.
Überall pinnen nähme die Vorwarnung weg und verlegte den ersten Kontakt mit einer
neuen Fassung auf den Tag, an dem jemand den Pin hochzieht.

Weil ein veröffentlichtes Bundle seine Laufzeit sonst nur in `strings` des
Binaries trägt, hängt der Build-Schritt sie an die Release-Notes. Damit steht bei
jedem Asset, womit es gebaut wurde, und ein abweichend großes Bundle aus fremder
Werkstatt lässt sich einordnen, statt Verdacht auf den Quellstand zu lenken.

Geprüft vor dem Angleichen, dass die neuere Fassung nichts bricht: Typecheck,
Golden-, HTTP- und Schema-Tests liefen unter 1.3.14 grün, den Serverprozess
eingeschlossen (07.08.2026).

### Die Untergrenze ist seit dem 08.08.2026 gemessen

Das andere Ende der Spanne ist die Fassung, die die README zusagt. Sie stand dort
mit einer Begründung, aber ohne Messung, abgeleitet aus dem mitgelieferten
Text-`bun.lock`. Nachgeholt gegen **Bun 1.2.0**, alles auf dieser Fassung und den
Serverprozess eingeschlossen. Der Server startet und meldet die Datenbank, 864
Golden-Zusicherungen, 57 über HTTP, 593 Antworten gegen ihr Schema, und
`bun install --frozen-lockfile` liest die Sperrdatei ohne Beanstandung. Die
Zusage hält.

Damit sind beide Enden belegt, 1.2.0 bis 1.3.14. Der Lauf gegen die Untergrenze
gehört wiederholt, sobald eine Bun-API in den Code kommt, die 1.2.0 nicht kennt.
Sein Ergebnis ist dann entweder „hält" oder „die Untergrenze in der README muss
hoch", und das Zweite ist eine Korrektur der Zusage und keine brechende
Änderung, weil der Code dort ohnehin nicht mehr liefe.

---

## Eine übergangene Angabe gehört ins Ergebnis, auch in der Konkordanz

*Gemessen 07.08.2026 beim Audit der Testsuite.*

`bible_concordance` bestimmt die Edition aus der Suchangabe: Eine hebräische
Strong-Nummer oder ein hebräisches Lemma führt in den WLC, denn fürs AT gibt es
keine zweite Edition. Ein mitgegebener `texttyp` ist dort gegenstandslos. Bis
zu diesem Tag wurde er stillschweigend übergangen: `{strong: "H7225", texttyp:
"sblgnt"}` lieferte 51 Treffer aus dem WLC, ohne ein Wort darüber, dass die
Angabe keine Rolle gespielt hatte. Die Antwort sah aus, als hätte sie den
gewünschten Texttyp durchsucht.

`bible_original` beantwortet denselben Fall seit je ausdrücklich („Der Texttyp
… gilt nur fürs NT; fürs AT wird der hebräische WLC verwendet."). Zwei
Werkzeuge, dieselbe Lage, zwei Verhalten: Das war der eigentliche Befund, nicht
die fehlende Zeile.

Die Konkordanz trägt den Satz jetzt ebenfalls, mit derselben Bedingung wie
dort: nur wenn `texttyp` gesetzt ist und nicht auf `wlc` auflöst. Wer `wlc`
schickt, hat recht und bekommt keinen Hinweis. *Nachtrag 02.09.2026:* Beide
Werkzeuge nehmen den Satz seither aus demselben Helfer
(`editionFuerTestament`), und ein unbekannter Wert bekommt einen eigenen: „ist
unbekannt; fürs AT wird ohnehin der WLC verwendet". Bis dahin hieß es auch dort
„gilt nur fürs NT", also eine Erklärung für einen Wert, der nirgends gilt und
den das NT abweist. Der Satz steht **vor** der Kürzungsmeldung, weil er
sagt, worin überhaupt gesucht wurde, und damit alles einschränkt, was danach
kommt.

Verworfen wurde, den Fall als Fehler abzuweisen. Das wäre strenger, änderte
aber einen bisher erfolgreichen Aufruf in einen Fehler und bräche jeden Client,
der `texttyp` pauschal mitsendet. Die Regel dieses Servers lautet nicht „streng
abweisen", sondern: Wo etwas übergangen oder gekürzt wird, steht das im
Ergebnis.

### Dasselbe gilt für ein zweites Suchwort und für eine mehrdeutige Schreibung

*Gemessen 24.12.2026.*

Kommen `strong` und `lemma` zusammen, sucht die Konkordanz nach der Nummer. Passt
das Lemma nicht dazu, sagt der `hinweis` es. Und eine Schreibung kann für
mehrere Wörterbucheinträge stehen: אֵל steht im WLC unter vier Nummern, 5510-mal
unter H413 („zu“) und 245-mal unter H410 („Gott“). Die Antwort zählte alle
zusammen und zeigte das Lexikon eines einzigen Eintrags. Sie zählt weiter
zusammen, nennt aber die Einträge mit ihrer Häufigkeit und sagt, für welchen die
Lexikonfelder gelten.

**Verworfen:** ein mehrdeutiges Lemma als Fehler abzuweisen, aus demselben Grund
wie oben.

### Ein mehrteiliger hebräischer Name ist ein Vorkommen

*Gemessen 24.12.2026.*

Der WLC führt Namen wie Bethlehem auf zwei Zeilen, jede mit derselben Nummer und
derselben Grundform. Gezählt wurden Zeilen, also 82 statt 41 Vorkommen.
Insgesamt sind es 791 überzählige Zeilen bei 254 Nummern.

Zusammengefasst werden benachbarte Zeilen anhand der Konsonanten: Die Teile
müssen die Grundform von vorn aufbauen, bis sie vollständig ist. Damit bleiben
zwei Nennungen hintereinander zwei Vorkommen (Merib-Baal in 1. Chronik 8,34).

**Verworfen:** nach der Zahl der Wörter in der Grundform zusammenzufassen.
Nergal-Sarezer steht auf drei Zeilen bei zwei Wörtern, Immanuel auf zwei Zeilen
bei einem.

### Was dabei bewusst nicht geändert wurde

`gekuerzt.fussnoten_gezeigt` und `fussnoten_entfallen` sind über die geteilte
Konstante `GEKUERZT_SCHEMA` auch in `bible_crossrefs` und `bible_search`
deklariert, obwohl allein `bible_lookup` ein Notenbudget führt und die beiden
Felder dort nie erscheinen. Die Felddescription sagt das bereits („Only in
bible_lookup"), die Felder sind optional, und kein Konsument wird von einer
Deklaration getroffen, die nie eingelöst wird. Ein Schema-Split ergäbe drei
Deklarationen statt einer und entfernte ein deklariertes Feld, was gegenüber
der Regel „Feldänderungen sind Breaking Changes" die teurere Seite ist.
Belassen, und hier festgehalten, damit der Befund nicht ein zweites Mal erhoben
wird.

---

## `server.json` trägt einen Platzhalter, damit die Version an einer Stelle bleibt

Für die Aufnahme in `registry.modelcontextprotocol.io` liegt seit dem 17.08.2026
eine `server.json` im Wurzelverzeichnis. Ihr Feld `version` ist im Schema
**Pflicht**, und keine Laufzeitstelle liest die Datei: Es gibt also keinen Weg,
die Zahl dort zur Laufzeit aus `package.json` zu holen.

Der erste Entwurf schloss daraus, die Zahl müsse dort gepflegt werden, und wollte
sie über ein Gate in `release.yml` an `package.json` binden. Das hätte die Regel
„die Version lebt einzig in `package.json`" aufgeweicht, die an fünf Stellen
steht, zwei davon öffentlich (am Kommentar zu `PACKAGE_VERSION` in
`src/server.ts`, und in `release.yml:48`). Der Anlass
dieser Regel ist der v0.3.0-Vorfall, dokumentiert am Kommentar zu
`createServer()`.

**Gewählt ist stattdessen das Muster, das das Bundle-Manifest schon geht.**
`mcpb/manifest.json` trägt `0.0.0`, und `scripts/build-mcpb.ts` setzt die echte
Zahl in die Build-Ausgabe. `server.json` macht es ebenso: Der Publish kopiert die
Datei, schreibt die Version aus `package.json` hinein und veröffentlicht die
Kopie. Damit bleibt die Regel wörtlich wahr, und keine der fünf Stellen war
anzufassen.

Gemessen am 17.08.2026 mit `mcp-publisher` 1.8.1: `validate` nimmt einen
expliziten Pfad, nimmt die Standarddatei in einem fremden Arbeitsverzeichnis, und
`"version": "0.0.0"` ist gültig, jeweils exit 0. Der Workflow weist die
Veröffentlichung ausdrücklich ab, wenn nach der Injektion noch `0.0.0` oder ein
leerer Wert in der Kopie steht; beide Fälle wurden mit Fehlereinbau geprüft.

### Verworfen: die Prerelease-Form für Metadaten-Korrekturen

Die Registry-Doku empfiehlt Prerelease-Versionen für Veröffentlichungen, die nur
Metadaten ändern. Für eine **Korrektur nach dem Publish** trägt das nicht, denn
dieselbe Doku sagt: „if you publish a prerelease version *after* its
corresponding regular version, the prerelease version will **not** be marked as
'latest'." Eine nachgeschobene `0.6.15-1` wäre veröffentlicht und unsichtbar.
Deshalb steht im Workflow keine Suffix-Behandlung, und der Weg für eine
Metadaten-Korrektur heißt: beim nächsten Release mitnehmen.

### Der Publish hängt am Deploy, nicht am Tag

Ein Eintrag ohne `packages` beschreibt mit `version` den Stand des **Endpunkts**,
und den setzt das Ausrollen, nicht der Tag. Ein Publish an `release.yml` gehängt
würde eine Version ankündigen, die öffentlich noch nicht anliegt. Der Workflow
`registry-publish.yml` läuft darum nur von Hand, misst die Version am Endpunkt
und bricht ab, wenn sie von `package.json` abweicht.

### Was unumkehrbar ist und was nicht

Eine veröffentlichte Versionszeichenkette ist unveränderlich, ihre Metadaten
ebenso; das Ändern bräuchte ein `edit`-Recht, das der DNS-Schlüssel nicht trägt.
Was er trägt, ist `publish`, und damit lässt sich eine Version über
`mcp-publisher status` auf `deprecated` oder `deleted` setzen. Ein Rückweg
existiert also, nur kein korrigierender. Das Anmeldetoken lebt **fünf Minuten**
(gemessen 17.08.2026), jeder Vorgang beginnt deshalb mit einer frischen
Anmeldung.

## Eine Prüfsumme ohne Sollwert ist eine Notiz, keine Prüfung

Seit dem 25.07.2026 schreibt jedes Download-Skript eine fortlaufende SHA-256 je
Quelle in die Tabelle `provenance`, und `README.md` nannte das einen Vorzug
gegenüber einer mitgelieferten Datenbank: überprüfbar, wie es ein
heruntergeladener Datenklumpen nie sein könne.

Am 22.08.2026 fiel auf, dass diese Summen **nie gelesen wurden**. Die beiden
einzigen Leser (`src/db.ts`, `tests/golden/server-info.ts`) holten
`MAX(fetched_at)`, also das Datum des jüngsten Abrufs. Der Hash wurde
geschrieben und nie verglichen. Damit dokumentierte er, was ankam, konnte aber
nicht bemerken, dass etwas anderes ankam als beim letzten Mal: Ändert eine
Gegenstelle einen Vers still, trägt der nächste Lauf die neue Summe ein, und der
Bestand sieht unverändert aus. Für einen Server, dessen Daseinsgrund die
Wortgetreue ist, ist das die empfindlichste Stelle überhaupt.

Seitdem stehen die Sollwerte als `quellen-pruefsummen.json` **im Repository**,
und `bun run pruefe:quellen` stellt die Tabelle dagegen.

### Der Abgleich läuft in beide Richtungen

Die naheliegende Fassung prüft, ob jede gelistete Quelle noch stimmt. Sie
übersieht die neu hinzugekommene: genau der Fall, in dem eine ungeprüfte
Datenquelle in die Auslieferung gerät. Geprüft wird deshalb auch, ob jede Zeile
der Datenbank im Manifest steht, dazu die Hygiene der Datei selbst (sortiert,
duplikatfrei).

Alle sechs Prüfungen wurden mit Fehlereinbau abgenommen, nicht mit einem grünen
Lauf: verfälschte Summe, gelöschter Eintrag, erfundener Eintrag, Duplikat,
vertauschte Reihenfolge, entfernte Ausnahme.

### Zwei Ordnungen, die nicht dieselbe sind

Beim Bauen sortierte das Skript beim Schreiben mit `localeCompare()` und prüfte
binär. `localeCompare()` stellt `openscriptures` vor `STEPBible`, die binäre
Ordnung `STEPBible` vor `openscriptures` (`S` = 0x53 vor `o` = 0x6F), und
SQLite `ORDER BY` sortiert binär. Das Manifest galt als unsortiert, direkt
nachdem dasselbe Skript es geschrieben hatte. Sortiert wird jetzt überall binär,
passend zur Datenbank.

### Verworfen: die Quelldateien selbst versionieren

Der naheliegendere Weg wäre, die Rohdaten mit ins Repository zu nehmen; dann ist
die Datenbank aus getracktem Material reproduzierbar, und ein Manifest über
Dateien ist einfacher als eines über Abrufe. Das scheitert hier an der Lizenz:
STEPBible bittet darum, ihre Dateien nicht weiterzuverbreiten, und `data/` wird
deshalb nie eingecheckt. **Ein Manifest braucht die Dateien aber nicht.** Hashes
sind kein Text, und die Prüfbarkeit entsteht auch ohne Weitergabe.

### Was ausgenommen ist, steht als ausgenommen da

Die Schlachter 2000 kommt aus keinem Download. Ein Sollwert dafür wäre für
niemanden nachprüfbar, also führt das Manifest sie unter `nicht_geprueft`, mit
Grund. Eine still weggelassene Zeile wäre von einer vergessenen Quelle nicht zu
unterscheiden; wird die Ausnahme entfernt, meldet die Prüfung die Zeile sofort
als unbekannt.

### Jede Lieferung wird gezählt, bevor sie den Bestand ersetzt

*Gemessen 24.12.2026.*

Die Prüfsumme sagt hinterher, dass etwas anderes ankam. Vorher prüfte nichts, ob
überhaupt etwas ankam: Antwortete eine Quelle mit Status 200 und einer
HTML-Seite, löschte das Skript die alte Edition, meldete „Done! 0 word forms
stored" und endete mit 0. Danach sagte der Server über Johannes 3,16, der Vers
fehle im Mehrheitstext.

Jetzt gilt je Quelle eine Untergrenze knapp unter dem gemessenen Stand: für die
vier Grundtexte die Wortzahl, dazu kein Buch ohne Wörter, für die
Strong-Wörterbücher und die Querverweise die Zahl der Einträge. Bei den
Übersetzungen muss jedes Buch so viele Kapitel haben, wie die Bücherliste der
Quelle nennt. Wird eine Grenze verletzt, endet das Skript mit 1, und der bisherige
Bestand bleibt.

**Grenze des Verfahrens:** Eine halbe Datei bei einem kleinen Buch geht durch. Die
Abweichung zeigt dann `bun run pruefe:quellen`.

### Der Mehrheitstext kommt von einem festen Stand

*Gemessen 24.12.2026.*

`byztxt/byzantine-majority-text` hat mit v4.0.0 (26.11.2026) seine Dateien
umgezogen; der alte Pfad auf dem Hauptzweig antwortet mit 404. `download-byz.ts` lädt
deshalb den Commit des Tags v3.3.4. Er liefert dieselben 140 149 Wörter und
dieselbe Prüfsumme wie bisher. In `provenance` und im Manifest behält die Quelle
ihren alten Namen, damit auch eine früher geladene Datenbank prüfbar bleibt.

**Verworfen:** gleich auf die neue Ausgabe umzustellen. Laut ihrer README ändert sie
Formcodes; ob der Wortlaut gleich bleibt, ist nicht gemessen und wäre vorher zu
prüfen.

### Der zweite Guard sitzt in der CI

`.gitignore` schützt `data/` nur, solange nichts dort getrackt ist: Ignore-Regeln
greifen ausschließlich bei ungetrackten Dateien, ein `git add -f` ginge daran
vorbei. Der CI-Job `data-absent` zählt deshalb `git ls-files data` und
Datenbankdateien im ganzen Baum; beide Zahlen müssen 0 sein. Auch er wurde gegen
ein präpariertes Repository geprüft, nicht nur gegen den sauberen Stand.

## Parallelstellen sind eine andere Frage als Querverweise, und sie bekommen kein eigenes Werkzeug

Aufgenommen am 22.08.2026. `cross_references` führt 344 781 gerichtete Verweise
von OpenBible.info, nach Gemeinschaftsstimmen sortiert. Diese Sortierung ist eine
Beliebtheitsordnung und keine Aussage über die Art des Bezugs, und deshalb
beantwortet sie die Frage „wo steht dieselbe Begebenheit noch" oft nicht: Zu
Markus 2,12 nennen die zehn bestbewerteten Verweise Matthäus 9,33, Lukas 7,16 und
Johannes 9,32, während die eigentlichen Parallelen Lukas 5,25-26 und Johannes 5,9
gar nicht vorkommen.

**Gemessen, bevor entschieden wurde.** Von den 2193 Gruppen der UBS-Datenbank
sind 1646 (75,1 %) über `cross_references` schon vollständig abgedeckt, 160
teilweise, 387 (17,7 %) gar nicht. Entscheidend ist aber nicht, ob die Kante
existiert, sondern ob der Aufrufer sie zu sehen bekommt:

| Teilmenge | im Vorgabe-`limit` 10 sichtbar | im Höchstwert 30 |
|---|---|---|
| alle 10 994 geordneten Paare | 50,2 % | 54,7 % |
| rein neutestamentlich (5306) | 62,0 % | 68,4 % |
| Synoptiker untereinander (2838) | 69,7 % | 74,1 % |
| AT in Kapiteln mit gleicher Zählung (3988) | 33,5 % | 36,3 % |

Rund 45 % der von der UBS benannten Parallelen sind über das Werkzeug also auch
bei maximalem `limit` nicht erreichbar, und 338 Verse aus Gruppen hatten
überhaupt keinen Querverweis und liefen in eine Fehlermeldung.

Gegen die eigene Zahl gehalten: Die Paarzählung überzeichnet den Nutzen. Von den
3131 unerreichbaren AT-Paaren stellt EZK→EZK allein 1207, und ein großer Teil des
übrigen AT-Zugewinns sind Genealogien (1. Mose 10 und 36 gegen 1. Chronik 1). Die
Gruppenzahl ist das belastbare Maß. Was den Ausschlag gab, ist eine Klasse, die
ein statistischer Verweisdatensatz strukturell nicht finden kann: formelhafte
Wiederholungen. Die Wortereignisformel in Jeremia und Ezechiel (38 Stellen), der
paulinische Gruß über 17 Briefanfänge, die Opfergaben der zwölf Stämme in Numeri
7. Kein einziges dieser Paare steht in `cross_references`.

**Verworfen: ein eigenes Werkzeug `bible_parallels`.** Es hätte eine achte
Beschreibung in `tools/list` gekostet, ein eigenes Ausgabeschema, einen eigenen
Handler und ein eigenes Testbündel, und der Zugewinn wäre nur dort angekommen, wo
das Modell weiß, dass es ein zweites Werkzeug fragen muss. Der Fall Markus 2,12
wäre damit nicht besser geworden: Wer nach Querverweisen fragt, fragt
`bible_crossrefs`. Das Feld `parallelen` landet stattdessen in genau dem Aufruf,
in dem es heute fehlt, und ist eine additive Änderung. Vermischt werden die
beiden Datensätze trotzdem nicht: Eine Gruppe hat weder Richtung noch Bewertung,
und ein erfundener `votes`-Wert wäre eine Aussage, die die Quelle nicht macht.

**Verworfen: die Wortabgleichs-Ziffern.** Die Quelle markiert je Wort, wie genau
es der Parallele entspricht. Diese Ziffern zählen die Wörter von BHS und
UBSGNT5; dieser Server führt WLC, Byzantine, SBLGNT und TR, keine davon trennt
Wörter gleich, und UBSGNT5 liegt gar nicht vor. Die Ziffern wären nicht
zuzuordnen und werden nicht gespeichert.

## Die UBS zählt im Alten Testament anders, und wir bauen keine Zuordnung

Der Befund vom 22.08.2026, der beinahe unbemerkt geblieben wäre. Von 6075
aufgelösten Einzelversen finden sich 14 (0,23 %) nicht in Luther 1912:
`PSA 18:51`, `PSA 53:7`, `1KI 5:25`, `2CH 13:23`, `ISA 8:23`, `HOS 2:25` und acht
weitere. Alle 14 sind Fälle, in denen die hebräische Zählung über das Kapitelende
hinausläuft und deshalb **laut** scheitert.

Die stillen Fälle sind die eigentliche Sache. Gemessen an den WLC-Verszahlen in
`original_words` gegen Luther zählen 137 der 929 AT-Kapitel verschieden, und 337
der 2788 AT-Referenzen (12,1 %) liegen in einem solchen Kapitel. Das ist die
Obergrenze des Risikos, nicht die Zahl der falschen Referenzen; die genaue Zahl
ist ohne eine Versabbildung nicht zu bestimmen.

**Eine solche Abbildung entsteht hier nicht**, und das ist keine neue
Entscheidung: Für dieselbe Lage unter den deutschen Ausgaben steht sie seit dem
06.08.2026 fest, siehe „Dieselbe Stellenangabe trifft nicht in jeder Ausgabe
denselben Text" weiter oben. Eine geschätzte Zuordnung wäre schlimmer als keine.
Stattdessen gilt die Hausregel: ausliefern und den Vorbehalt ins Ergebnis
schreiben. Jede Referenz trägt ihren `locator`, also die Referenz im Wortlaut der
Quelle, jede Antwort mit einem AT-Mitglied trägt den Vorbehalt im `hinweis`, und
wo der hebräische Grundtext geladen ist, tragen die betroffenen Stellen
zusätzlich `zaehlung_abweichend`.

Der Vorbehalt hängt **nicht** an der Flagge. Die Flagge setzt `original_words`
mit WLC voraus, und ihre Abwesenheit ist keine Entwarnung; der Satz im `hinweis`
steht deshalb bei jeder Gruppe mit einem AT-Mitglied, auch wenn nichts geprüft
werden konnte.

### Die Querverweise zählen nicht wie die Parallelstellen

*Gemessen 24.12.2026.*

OpenBible.info zählt wie Luther 1912: Von 344 781 Verweisen findet jeder dort
seinen Zielvers, in Menge gehen 1628 ins Leere. Zahlreicher sind die stillen
Fälle. 34 727 Verweise (10,1 %) führen in ein Kapitel, das Menge anders zählt als
Luther. Der Verweis von Römer 5,12 auf Psalm 51,5 lieferte dort den Text eines
anderen Verses, und die Antwort sagte es nicht.

Eine Antwort von `bible_crossrefs` enthält also zwei Zählungen: die der
Querverweise und die hebräische der Parallelstellen. Beide bekommen denselben
Feldnamen `zaehlung_abweichend`, am Verweis gegen Luther gemessen, an der
Parallelstelle gegen den WLC. Ist Luther nicht geladen, vergleicht der Server mit
der Schlachter 1951. Fehlt auch sie, sagt der `hinweis`, dass sich die Zählung
nicht prüfen ließ. Weicht schon das abgefragte Kapitel ab, steht das ebenfalls im
`hinweis`, auch bei einem leeren Ergebnis: Joel 4,1 gibt es in Menge, die Quelle
führt aber nur drei Kapitel.

`bible_original` und `bible_concordance` geben im Alten Testament hebräische
Verszahlen aus und sagen das seither ebenso.

## Die Parallelstellen bekommen ein Teilbudget, kein zweites Budget

Beim Einbau am 22.08.2026 gemessen und beinahe falsch gemacht. `nimmGanz()` in
`verse-budget.ts` sperrt nach der ersten Ablehnung jede weitere Anfrage, und
verbraucht wird in `votes`-Reihenfolge. Wer die Parallelstellen hinter den
Verweisen bedient, liefert sie bei der Schlachter 2000 in 6,2 % der Abrufe mit
dem Vorgabelimit und in 29,2 % mit dem Höchstlimit ohne einen einzigen Vers
Wortlaut aus, und zwar genau in dem Feld, dessen Zweck der Wortlaut ist.

**Verworfen: ein zweites, eigenes Budget.** Es gäbe einen Präzedenzfall, die
Fußnoten holen sich in `werkzeug-helfer.ts` eins. Fußnoten sind aber
Anmerkungen, Gruppenmitglieder sind Bibeltext im Wortlaut; ein zweites Budget
machte aus der Zusage „höchstens 20 Verse im Wortlaut je Abruf" stillschweigend
40.

Gewählt ist ein Teilbudget: Die Parallelstellen werden zuerst bedient, nehmen
aber höchstens acht der zwanzig Verse, und was sie nehmen, belastet das
Hauptbudget. Acht deckt 4763 der 4983 Verse mit Parallelstellen ab, also 95,6 %.
Der Kern der Sache steckt in einer Verneinung: Eine Ablehnung aus der eigenen
Obergrenze fragt das Hauptbudget **gar nicht erst**, sonst setzte sie dort
`gesperrt`, und sämtliche Verweise gingen ohne Text hinaus.

Beim ersten Lauf trat prompt der Hausfehler auf: Hesekiel 12,1 mit der Schlachter
2000 meldete im Feld `gekuerzt` 29 entfallene Stellen, und der `hinweis`
schwieg, weil `verseMaxHinweis` nur das Hauptbudget ansah. Ein Teilbudget kann
kürzen, ohne dass das Hauptbudget es merkt; die Meldung fragt seither beide.

## Der Editionsabgleich schweigt, wo eine Edition zwei Formen führt

*Gemessen 02.09.2026 über alle 6194 TAGNT-Notizen gegen die Editionstexte.*

`crossCheckVariant` (`src/greek-diff.ts`) sagt, welche geladene Edition welche
Form einer Variantennotiz tatsächlich liest. Die Prüfung ist positionsblind:
Eine Wortposition liefert die Notiz nicht her, gefragt wird also, ob die Form
irgendwo im Vers vorkommt. Bis zum 02.09.2026 fiel daraus ein Satz, sobald eine
Edition die Lesart führte und die Notiz sie nicht nannte, und das war in zwei
Lagen falsch. Erstens trennte der Code nur an „;", nicht am Trenner „¦"
zwischen zwei Lesarten derselben Notiz (65 Notizen); Mt 18,6 wurde so zu einem
Segment mit allen Zeugen und der ersten Form. Zweitens liest TR dort die Lesart
„ἐπὶ" und daneben „εις εμε": Der Vers gibt nicht her, welche Form an der Stelle
der Notiz steht. Von 1141 Sätzen betrafen rund ein Drittel Editionen, die beide
Formen führen (Reviewer-Zählung 412, Mechanismus selbst belegt).

Gewählt: Ein Satz fällt nur, wenn die Edition **genau eine** Form der Notiz
(Kopf oder eine der Lesarten) im Vers führt. Führt sie mehrere, schweigt der
Abgleich, und `in_dieser_db` zeigt beide. Führt sie keine (TR bei Mt 21,11 hat
das Wort gar nicht), sagt der Satz „führt an dieser Stelle weder … noch …",
statt den Kopf zu behaupten. Ergebnis 693 Sätze, davon 0 über eine Edition mit
mehreren Formen und 0 über eine Form, die die Edition nicht führt (beides über
alle Notizen gezählt, Skript außerhalb des Repos).

**Verworfen: Wortposition aus der Notiz ableiten.** Die Notiz nennt die
Position nicht, und ein Alignment der drei Editionen gegen den TAGNT-Kopf wäre
ein eigenes Vorhaben; ein Schweigen, wo nichts entscheidbar ist, ist die
ehrlichere Antwort als ein geratener Satz im Feld, das die Antwort als das
Verlässliche auszeichnet.

## Die Bezeugung speichert auch Wörter mit zweiter Verszählung

*Gemessen 25.12.2026.*

TAGNT hängt an die Stellenangabe eine zweite in Klammern, wo die Ausgaben
verschieden zählen: `Mat.17.15[17.14]#01`. Der Import erkannte diese Form nicht
und überging 376 Zeilen an 52 Versen. Zehn Verse hatten deshalb gar keine
Bezeugung, darunter Joh 7,53, die übrigen eine unvollständige.

Gespeichert wird die erste Angabe, denn in ihr zählen die Wortnummern durch. Die
zweite steht in `andere_zaehlung`, und solche Wörter gehen nicht in den
Editionsabgleich: Byz oder TR führen sie im Nachbarvers, und der Abgleich meldete
an acht Versen elf Widersprüche, die keine sind (Mk 3,20 gegen 3,19). Ohne
Bezeugung bleiben vier Verse, die TAGNT unter ganz anderer Nummer führt: Röm
14,24-26 des Mehrheitstexts und 2. Kor 13,14.

Eine unbekannte Form der Stellenangabe bricht den Import jetzt ab. Eine ältere
Datenbank bekommt die Wörter mit `bun run download:tagnt`.

## Der Editionsabgleich urteilt an der Stelle der Notiz

*Gemessen 02.09.2026 über alle 6194 TAGNT-Notizen, Alt- und Neufassung
nebeneinander.*

Ein Review desselben Tages hat die Mehrformen-Regel des Abschnitts darüber
nachgemessen: Von den 448 Sätzen, die sie gegenüber 0.6.24 entfernte, waren
acht richtig. In allen acht führt die Edition die Lesart **an der Stelle der
Notiz** und die Kopfform anderswo im Vers (Mt 28,3 Byz „λευκον ωσει χιων",
Röm 1,27 Byz „οι αρρενες αφεντες"), und die Regel schwieg, weil sie zwei Formen
zählte. Unter den 693 verbliebenen Sätzen waren neun falsch, alle aus derselben
Positionsblindheit: ein häufiges Wort anderswo im Vers (Mt 8,5 TR „αὐτῷ"),
SBLGNT-Elisionen mit „’" (U+2019, 1221 Wörter), die der Buchstabenvergleich
nicht traf (Mt 21,7 „ἐπ’"), eine Mehrwortlesart auf ihr erstes Wort geschrumpft
(Mk 11,29 „καὶ ἐγὼ"), eine andere Versgrenze (Mk 6,27).

Gewählt: Die Stelle wird über die beiden Nachbarwörter der TAGNT-Zeile in der
Edition gesucht; die Handler geben sie mit (`umfeld`). Genau ein Treffer: Es
gilt, was dort steht. Stehen die Nachbarn direkt nebeneinander, lässt die
Edition das Wort aus, und steht die Lesart höchstens zwei Wörter neben der
Lücke, liest die Edition sie „in anderer Wortstellung" (Mk 1,13 Byz „ημερας
τεσσαρακοντα"). Ein negatives Urteil („kein Wort", „liest X") fällt nur, wenn
die Lesart nirgends im Vers steht; sonst bliebe bei vertauschter Wortstellung
(Mt 5,30 Byz „βληθη εις γεενναν") ein falsches „führt kein Wort". Ohne
bestimmbare Stelle gilt die Mehrformen-Regel weiter. Editionswörter gehen als
reine Buchstaben in den Vergleich, Lesarten mit gleicher Normalform vereinen
ihre Zeugen, und die griechischen Läufe der Notiz schließen kombinierende
Zeichen ein (Apg 4,34 „ὑπῇρχεν" brach sonst nach „ὑπῆ" ab).

Ergebnis gegen 0.6.27: 668 Sätze statt 673 (die 673 sind mit dem zugleich
reparierten TR-Import gezählt), sieben zurückgekehrt, zwölf entfallen (die
neun falschen, zwei Apostrophfälle, ein Fall vertauschter Wortstellung über
fünf Wörter, Lk 18,24), kein Satz ohne Gegenstück in 0.6.24. Die Sätze tragen
fünf Formen: 602 „liest hier X; nur … als Zeugen", 51 „liest hier Kopf, nicht
X", 6 „in anderer Wortstellung", 6 „liest an dieser Stelle Y", 1 „führt an
dieser Stelle kein Wort", 2 „führt weder … noch" ohne Stelle.

**Bewusst unerkannt:** derselbe Wortlaut an zwei Stellen mit Widerspruch nur an
einer (Mt 28,3 „ὡς ἀστραπὴ", Byz laut Notiz ὡσεὶ, im Text ὡς), weil die Lesart
im Vers vorkommt und das negative Urteil deshalb unterbleibt. Der Preis für
kein falsches „führt kein Wort".

**Seit 0.6.29: keine Widerspruchssätze über eine Schreibung.** Ein Review vom
02.09.2026 las 50 der 668 Sätze; 14 der 57 Widerspruchssätze meldeten nur ein
bewegliches ν oder ς oder ι gegen ει (Apg 5,19 „ηνοιξεν" gegen „ἤνοιξε",
Apg 13,31 „εἰσιν" gegen „εἰσὶ", Gal 4,19 „αχρι" gegen „ἄχρις", Kol 3,22
„ὀφθαλμοδουλίαις" gegen „ὀφθαλμοδουλείαις"), also einen Widerspruch, wo die
Notiz recht hatte. `istSchreibvariante` fängt sie wie `istElision` ab, eng
gefasst über den vorletzten Buchstaben, damit „τὸ" gegen „τὸν", „βασιλεῦ" gegen
„βασιλεὺς" und „πάντα" gegen „πάντας" gemeldet bleiben: 654 Sätze statt 668,
genau die 14 weg, keiner dazu. Positive Sätze („liest hier X") bleiben, weil
sie bei einer Schreibvariante wahr sind. **Verworfen:** die Schreibvariante
schon beim Kopf-Vergleich gleichsetzen; dann gälte „ἐστιν" als Beleg für die
Lesart „ἐστι", gemessen 1376 falsche Belege. Das Review fand außerdem drei
sachlich falsche Sätze mit je eigener Ursache: Mk 6,27 (Byz teilt den Vers
anders, „ὁ δὲ ἀπελθὼν" steht in Vers 28), Phil 3,21 (SBL liest „αὑτῷ", der
Spiritus ging in der Normalform verloren), Mk 14,31 (TR liest „ἐκ περισσοῦ" in
zwei Wörtern). Mk 6,27 und Mk 14,31 bleiben.

**Seit 0.6.30: αὑτ- ist ἑαυτ-, und die Elision kennt den Hauchwechsel.** Ein
zweites Review vom 02.09.2026 las alle 43 Widerspruchssätze der Fassung
0.6.29: Der Fall Phil 3,21 war keiner, sondern sechs (Joh 2,24; 13,32; 20,10;
Eph 2,15; Phil 3,21; Offb 8,6), alle über SBLGNT, das die Reflexivform an 18
Stellen kontrahiert „αὑτῷ" schreibt. `normForCompare` löst αὑτ- mit Spiritus
asper ohne Akzent auf dem υ jetzt zu εαυτ- auf; αὕτη und αὗται tragen den
Akzent und bleiben unberührt, ebenso der Nominativ αὑτός (Mt 6,4 in TAGNT,
ohne reflexives Gegenstück). Dazu Mt 14,7: „byzantine liest hier μεθ, nicht
μετὰ" war eine Elision mit Hauchwechsel (μεθ᾽ ὅρκου gegen μετὰ ὅρκου), die
`istElision` nicht kannte; sie kennt jetzt θ/τ, φ/π, χ/κ vor dem Schlussvokal
und οὐχ/οὐκ (zehn Paare im Bestand). Ergebnis: 643 Sätze statt 654. Weg sind
14: die sechs Widersprüche und Mt 14,7, vier positive Sätze über eine
Hauchwechsel-Elision („byzantine liest hier μεθ; nur TR", Mt 26,72, Mk 9,2,
Lk 2,46, Mk 14,19; dieselbe Klasse wie ἀλλ᾽), und drei positive Sätze, die
SBL oder Byz die falsche Form zuschrieben (Lk 24,12, zweimal 1Joh 5,10). Dazu
kommen drei: SBL liest die Reflexivform, wo TAGNT es unter αὐτ- führt
(Apg 14,17, Hebr 5,3, Offb 18,7), und das ist ein echter Unterschied zwischen
Editionstext und Apparat.

Dasselbe Review hat `istSchreibvariante` vermessen: Die Regel akzeptiert 625
Paare Kopf/Lesart, davon 25 aus TAGNTs Bedeutungsvarianten, und 21 davon
sind Formunterschiede nach TAGNTs eigenen Codes (τί/τίς in 1Kor 3,5 und
Kol 1,27, οὐδέ/οὐδέν Joh 3,27, διδάσκει/διδάσκειν Offb 2,20, ὑπάγει/ὑπάγειν
Offb 17,8, βάτραχοι/βατράχοις Offb 16,13, συγκληρονόμοις/συγκληρονόμοι
1Petr 3,7, ἔρις/ἔρεις 2Kor 12,20, εἴδετε/ἴδετε Phil 1,30 und Jak 5,11, der
Stammwechsel λιπ-/λειπ- an neun Stellen). An keinem widerspricht heute eine
Edition ihrer Notiz; die Regel bleibt, weil sie heute nichts Falsches erzeugt,
und ihre Grenze steht an der Funktion. Ein Golden-Fall (Lk 12,59 τὸ/τὸν)
sichert, dass ein echter Unterschied gemeldet bleibt. **Nicht gebaut:** den
Morphologiecode der Notizform (steht in der Notiz, `G5101=I-NSM`) gegen die
Spalte `grammar` des Kopfes halten und nur bei gleichem Code schweigen. Das
wäre die Regel über Formen statt über Buchstaben; sie lohnt, sobald ein Import
an einem der 21 Paare einen Widerspruch bringt.

## Der TR-Import liest die erste von zwei Lesarten

*Gemessen 02.09.2026 über alle 27 `.UTR`-Dateien der Quelle.*

Die TR-Quelle (byztxt) führt an 261 Stellen in 246 Versen zwei Lesarten als
Gruppe `| a | b |`, eine Seite darf leer sein, und Strong-Nummer samt Code
stehen teils hinter der Gruppe. Bis 0.6.27 kannte der Import die Klammern
nicht: Er nahm beide Lesarten (Mt 10,10 „ραβδον ραβδους", 2Petr 1,1 „συμεων
σιμων") oder keine (Röm 1,27 ohne ἄρρενες), und die eingeklammerten
Unterschriften der Briefe hingen als Wörter am letzten Vers (Phlm 1,25 sieben zu
viel). 140 941 Wörter, davon 359 zu viel oder falsch.

Gewählt: die erste Lesart, die zweite entfällt und wird gezählt. Welche
TR-Ausgabe vorn steht, sagt die Quelle nicht; die Textausgaben auf
textusreceptusbibles.com sagen es (Stephanus 1550 und Scrivener 1894, je
Kapitel gelesen am 02.09.2026): In 238 der 261 Gruppen ist die erste Lesart
der Stephanus-Text, in 221 die zweite der Scrivener-Text. Die Ausnahmen sind
14 Worttrennungen („διαπαντος" gegen „δια παντος", beide Ausgaben schreiben
sie gleich), die vertauschten Verse Mt 23,13 und 23,14, Mk 6,25 („εξ αυτης")
und die 14 Unterschriftsgruppen. Die Edition `tr` ist damit an den
Variantenstellen Stephanus 1550, und so heißt sie seit 0.6.29. Folge: Lk 17,36
und der zweite Teil von 1Joh 2,23 stehen nur bei Scrivener und fehlen im TR.

Die TAGNT-Bezeugung taugt dafür nicht als Maßstab, obwohl 0.6.28 sie so
benutzt hat (145 Gruppen für die erste, 49 für die zweite Lesart): Ihre Spalte
`TR` heißt laut Kopf der Quelldatei Scrivener 1894, folgt an den Gruppen aber
der ersten Lesart (Einwortgruppen 104 gegen 3), mischt in Offb 13,3 beide
Ausgaben und führt den zweiten Teil von 1Joh 2,23 unter `KJV`, nicht unter
`TR`. Wer die beiden „TR" in einer `bible_compare`-Antwort nebeneinander
sieht, sieht zwei Quellen, nicht eine; der `bezeugung`-Hinweis sagt das.

**Verworfen:** die zweite Lesart nehmen, wo die erste leer ist. Das ergäbe einen
Text, der keiner der beiden Ausgaben entspricht. **Verworfen:** beide Lesarten
speichern. Kein Werkzeug fragt sie ab, und eine Tabelle ohne Leser ist ein
stiller Zweig.

**Bewusst gegen die Quellen:** Stephanus 1550, Scrivener 1894 und die
TAGNT-Bezeugung führen die Unterschrift als Schluss des letzten Verses
(Eph 6,24: „προς εφεσιους εγραφη απο ρωμης δια τυχικου", in TAGNT sieben
Wörter mit `editions = TR`). Der Import lässt sie weg, weil sie kein Text des
Briefs ist; `bible_compare` zeigt in diesen 14 Versen deshalb TR-Zeugen für
Wörter, die die Edition nicht führt.

## Zwei Bündelwerkzeuge, obwohl ein eigenes Werkzeug schon einmal verworfen wurde

*Gemessen 17.11.2026 an einer Stichprobe echter Aufrufe eines einzelnen Clients,
an allen 260 NT-Kapiteln und an vier Probeläufen gegen einen lokalen Server.*

**Der Befund.** Die Werkzeuge wurden nicht einzeln gerufen, sondern in Stapeln:
95 % der Aufrufe standen neben anderen in derselben Nachricht, bis zu 19 auf
einmal. Die meisten Stapel aus `bible_lookup` umfassten wenige Verse. Jeder Aufruf trug Quellenangabe und Hinweise ein eigenes Mal, und die
Dichte reichte am gehosteten Endpunkt bis an dessen Ratenbegrenzung (bis zu 20
Aufrufe in zehn Sekunden, dreimal 429). `bible_original` lief je Kapitel bis zu
elfmal nacheinander, `bible_compare` Vers um Vers, ohne zu wissen, welcher Vers
es wert ist.

**Was daraus wurde.** `bible_lookup_many` (bis zu 30 Stellen je Abruf),
`verses` für `bible_original` (bis zu zehn Verse) und `bible_compare_chapter`
(welche Verse eines Kapitels abweichen).

**Warum eigene Werkzeuge, wo `bible_parallels` verworfen wurde.** Der Einwand
von damals gilt unverändert: Ein zweites Werkzeug nützt nur dort, wo das Modell
weiß, dass es fragen muss. Dort ließ er sich umgehen, weil die Parallelstellen
als Feld in die Antwort passten, die ohnehin kam. Hier nicht: `bible_lookup`
verlangt in seinem Ausgabeschema `reference` und `text`, `bible_compare`
`editionen` und `vergleiche`. Eine Antwort über viele Stellen hat beides je
Eintrag und nicht oben; die Pflichtfelder hätten weichen müssen, und `required`
ist die Zeile, an der ein Client eine Antwort verwirft. `bible_original` trägt
den Mehrfachmodus dagegen selbst, weil dort eine Ergänzung genügte (`vers` am
Wort). Der Preis der eigenen Werkzeuge: `tools/list` wuchs von 23 242 auf
31 468 Zeichen (Antwortzeile über stdio, mit Datenbank).

**Ob sie gewählt werden**, war die offene Frage, und sie wurde vor dem Release
gemessen statt behauptet. Vier Aufgaben an ein Modell, das den Server zum
ersten Mal sah (Claude Code ohne Projektanweisungen, Werkzeuge erst über die
Werkzeugsuche geladen): acht Stellen nachschlagen, Varianten eines Kapitels,
ein Text mit zwei Zitaten, vier Verse Grundtext. In allen vier wählte es den
neuen Weg, je mit einem einzigen Aufruf. Das sind vier Läufe mit einem Modell
und einem Client, keine Statistik. Getragen wird die Wahl von drei Stellen: dem
Satz in `instructions` (dem einzigen Text, den ein Client mit Werkzeugsuche vor
dem ersten Aufruf sieht), dem Verweis in den Beschreibungen von `bible_lookup`
und `bible_compare`, und den Namen, die neben ihren Geschwistern sortieren.

**Die Wortlaut-Grenze gilt über den ganzen Mehrfachabruf**, je Ausgabe einmal.
Die Zusage lautet „je Abruf", und ein Abruf mit zwanzig Stellen ist einer. Wer
sie je Eintrag vergäbe, lieferte in einem Abruf ein Vielfaches aus. Das hat
einen Preis, und er ist gemessen: Als Mehrfachabruf gefahren, berührt die
Grenze 11 % der Stapel; knapp 9 % der Einträge kommen ohne Wortlaut zurück
(`ohne_wortlaut`), gut 1 % gekürzt. Sie stehen als solche da, mit der Anfrage, und
keine Antwort fordert zum Nachladen auf (wie bei `bible_lookup`).

**Die Wirkung, an denselben Aufrufen nachgestellt:** 73 % weniger Abrufe und
29 % weniger Zeichen Antwort (die Quellenangabe steht einmal je Abruf statt je
Stelle).

**Die Kapitelübersicht braucht mehr als „weicht ab".** 5311 der 7961 NT-Verse
weichen in mindestens einem Editionspaar ab (byzantine↔tr 1489,
byzantine↔sblgnt 4957, tr↔sblgnt 5188), als Filter taugt das allein nicht.
Deshalb die Zahl je Paar und die Marke `tagnt_bedeutungsvariante` (2635 Verse).
Die Marke stammt aus dem Apparat und nicht aus den verglichenen Editionen; der
`hinweis` sagt es in jeder Antwort. Ein Vers, der in beiden Editionen eines
Paars fehlt, zählt für dieses Paar nicht als Unterschied (3. Johannes 15 kennen
weder Mehrheitstext noch Textus Receptus). Eine Größengrenze ist nicht nötig:
Die Liste misst je Kapitel im Median 4817 und höchstens 15 899 Zeichen
(Markus 14).

**Ein gescheiterter Eintrag ist kein gescheiterter Abruf.** Er trägt `fehler`
mit der Meldung, die `bible_lookup` gäbe, und zählt in den Metriken mit seiner
Fehlerklasse, obwohl der Aufruf als `ok` endet. Erst wenn kein Eintrag Wortlaut
liefert, ist der Abruf ein Fehler.

**Damals nicht gebaut:** Stellenangaben als Zeichenkette („Joh 3,16; Röm
8,28"). Das verlangt, deutsche Stellenangaben zu zerlegen, samt einkapitliger
Bücher, und gehört zu einem eigenen Vorhaben. Seit 0.7.2 gibt es das Feld
`stelle`, eine Angabe je Eintrag; siehe „Zitate werden gegen eine benannte Stelle
geprüft" unten.

## Der Import setzt ein Leerzeichen, wo die Quelle mit Auszeichnung trennt

*Gemessen 17.11.2026 an allen fünf Ausgaben, vor und nach einem Neuaufbau.*

Zwei Importe entfernten Auszeichnung ersatzlos, und an zwei Arten von Stellen
war die Auszeichnung der einzige Worttrenner.

**bolls.life trennt die Zeilen poetischer Verse mit `<br/>`**, ohne Leerraum
daneben. `scripts/download.ts` löschte das Tag wie jedes andere, und die Zeilen
klebten aneinander: in der Menge-Bibel rund 2000 Verse mit einem Satzzeichen
unmittelbar vor dem nächsten Wort, 8 mit zwei Wörtern ohne jedes Zeichen
dazwischen. Dieselbe Quelle führt hinter Klammern doppelte Leerzeichen (Menge
7014 Verse, Luther 65, Schlachter 1951 7). Seit 0.6.34 wird `<br/>` zum
Leerzeichen und Leerraum gefaltet. Geändert haben sich dadurch 9366 Verse der
Menge-Bibel, 65 in Luther, 7 in der Schlachter 1951, keiner in der
Elberfelder.

**Die USX-Lieferung der zweiten, lokal geführten Schlachter-Ausgabe** setzt
Querverweisnoten ohne Leerraum zwischen ein Wort und den Beginn eines
ausgezeichneten Zitats. Der Import entfernt Noten, und an 92 Stellen in 74
Versen blieb zwischen zwei Wörtern nichts. Die Regel dafür ist enger, als sie
zuerst aussah: Ein Leerzeichen entsteht nur, wo die Note zwischen zwei
Buchstaben steht **und** an ein Tag grenzt. An 9 weiteren Stellen steht eine
Note ohne jedes Tag mitten in einem zusammengesetzten Wort; dort ist sie ein
Anker, und die erste Fassung der Regel hätte diese neun Wörter zerrissen
(gemessen, bevor sie hinausging).

**Der Beweis, dass kein Wortlaut berührt ist:** Über alle 155 612 Verse ist
jeder Vers vor und nach dem Neuaufbau gleich, sobald man allen Leerraum
entfernt. Die Prüfsummen der Quellen sind unverändert, sie laufen über den
Rohtext.

**Nicht behoben, weil nicht verursacht:** 11 Verse der Menge-Bibel tragen
weiter ein Satzzeichen ohne Leerraum vor einem Umlaut, 2 weitere eine
Klebestelle, und 3156 ein Leerzeichen vor einem Satzzeichen. Ob das aus
der Quelle stammt, ist nicht gemessen.

**Zwei Lesart-Kürzel der Elberfelder berichtigt der Download** (06.12.2026).
In Mt 27,34 und Mk 3,20 liefert bolls.life „v 1.:" vor einer anderen Lesart,
wo der Apparat sonst „And. l.:", „E. l.:" oder „Viele l.:" setzt; die Ziffer
steht für den Buchstaben l. Die sprachlich revidierte Elberfelder von
bibelkommentare.de (2019, geschützt, siehe `docs/UEBERSETZUNGEN.md`) führt an
beiden Stellen „V.l.:", die SWORD-Fassung von CrossWire dagegen dieselbe Ziffer
wie bolls.life; sie ist also kein unabhängiger Beleg. Die gemeinfreie
unrevidierte Fassung bei eBible.org führt keine Anmerkungen. Ein
Druckfaksimile lag nicht vor. `scripts/download.ts` setzt „V. l.:" in der
Schreibweise der übrigen Kürzel. Berichtigt die Quelle eine Stelle selbst, sagt der
Lauf es und geht weiter (seit 24.12.2026; vorher wäre jeder Erstaufbau bis zum
nächsten Release gescheitert). Steht dort etwas Drittes, bricht er ab. Die sechs übrigen „v 1" der Elberfelder sind Versverweise und bleiben.
Gesucht wurde auch nach weiteren Ziffern für Buchstaben (Ziffer im Wort, „1."
vor einem Doppelpunkt außerhalb einer Stellenangabe, großes I im
kleingeschriebenen Wort): keine weiteren Treffer.

## Die Volltextsuche filtert über rowid-Blöcke, nicht über eine Spalte

*Gemessen 02.09.2026 mit sqlite3 und über stdio, 155 612 Verse in fünf Ausgaben.*

`verses_fts` führt `translation` und `book_id` UNINDEXED. Ein Filter
`MATCH ? AND translation = ?` materialisiert deshalb die Treffer aller fünf
Ausgaben und liest je Trefferzeile die Inhaltstabelle: „und" in Luther kostete
94 ms für die Zählung und 103 ms für die Liste, Ende-zu-Ende 210 bis 230 ms;
„Gott" 60 ms; Wortstudien 2 bis 15 ms.

Die Tabelle wird von `rebuildVersesFts` (`scripts/schema.ts`) immer ganz neu
und in `ORDER BY translation, book_id, chapter, verse` gefüllt, und FTS5 vergibt
rowids fortlaufend. Jede Ausgabe und darin jedes Buch ist damit ein lückenloser
rowid-Block (330 Blöcke, alle lückenlos und aneinander anschließend, 0
Ordnungsverletzungen über alle Zeilen), und FTS5 drückt einen rowid-Bereich in
die Trefferliste. Mit `rowid BETWEEN ? AND ?` und `ORDER BY rowid`: Zählung
1,6 ms, Liste 0,2 ms, Ende-zu-Ende „und" 4 ms, „Gott" 2,4 ms.

Gewählt: Die Blöcke werden beim Start aus einer Abfrage ermittelt (111 ms) und
geprüft; die Startzeit sinkt trotzdem, weil zugleich zwei doppelte
Editionsabfragen (2 mal 45 ms) und eine über alle Grundtextwörter (110 ms auf
21 ms) entfielen: 0,4 auf 0,3 s. Hält die Prüfung nicht, bleibt die Suche
gesperrt, nennt den Reparaturbefehl `bun run build:fts` und meldet
`volltextsuche: false`. **Kein Rückfall auf die alten Statements:** Ein Pfad, den
keine Datenbank aus diesem Repository je beträte, wäre der stille Zweig, gegen
den die Testsuite gebaut ist.

**Verworfen:** ein FTS5-Spaltenfilter (`translation` indiziert, `MATCH
'text:… AND translation:LUT'`), die sauberste Lösung, aber ein Schemawechsel mit
Neubau jeder Installation; er bleibt der Weg, der diesen Kunstgriff beim
nächsten ohnehin nötigen Neubau ablöst. Ein Index auf `original_words`
für die Konkordanz (25 ms auf 0,1 ms) ist ebenfalls nicht gebaut: 29 MB
Datenbank (167 auf 196 MB) und ein Handgriff an jeder bestehenden Datei, für
ein Werkzeug, das heute in 26 bis 48 ms antwortet.

## Zitate werden gegen eine benannte Stelle geprüft

*Entschieden und gemessen 05.12.2026.*

**Der Anlass.** Wer ein Buch mit vielen Kurzzitaten prüft, hält jedes gegen den
Wortlaut der zugesagten Ausgabe. Ohne den Server geschieht das gegen eine selbst
geführte Liste, und zwei Fehler gehen dabei durch: Eine Liste, die aus dem
Gedächtnis gefüllt wurde, bestätigt ein gleich falsches Zitat, und eine
Auslassung von einem einzigen Wort fällt zwischen erlaubten Anpassungen
(Endung, Artikel) nicht auf. `bible_check_quote` vergleicht gegen die Ausgabe
selbst und benennt jede Abweichung mit ihrer Art.

**Die Grenze des Werkzeugs: Es prüft eine benannte Stelle, es sucht keine.** Ein
Zitat im Fließtext zu finden und der richtigen Angabe zuzuordnen hängt an
Satzgrenzen, am Abschnitt, in dem es steht, und an Angaben ohne Buch („(2,14)").
Das ist eine Heuristik, und eine geschätzte Zuordnung, die geprüft aussieht, ist
schlimmer als keine (dieselbe Regel wie bei der Verszählung oben). Der Aufrufer
schickt deshalb je Zitat bis zu fünf mögliche Stellen, die wahrscheinlichste
zuerst; geprüft wird bis zur ersten, die wörtlich oder angepasst passt.

**Die Wortlaut-Grenze gilt für jeden geprüften Vers**, auch wenn das Urteil
„wörtlich" lautet und kein Wort der Ausgabe hinausgeht. Eine Prüfung bestätigt
Wortlaut; über das Urteil ließe sich sonst Wort für Wort erfragen, was die
Grenze zurückhält. Der Preis sind mehr Abrufe für den, der viele Zitate prüft.
Anders als bei `nimmGanz` sperrt eine Ablehnung nichts: Jeder Kandidat steht
für sich, und ein zu langer vorn soll einen einzelnen Vers dahinter nicht
ungeprüft lassen. Der Vergleich mit Nachbarversen und anderen Ausgaben liest nur
Ausgaben ohne Grenze.

**Der Abgleich ist eine semiglobale Ausrichtung über Wörter**, je Stück zwischen
zwei Auslassungszeichen. Das Stück muss ganz aufgehen, im Vers ist vorn und
hinten alles frei, denn ein Zitat ist fast immer ein Ausschnitt. Die Kosten
stehen in drei Stufen, und jede Ungleichung ist an einem Fall gemessen: Ein
fehlendes Verswort ist billig (sonst erscheint eine längere Auslassung als
Reihe ersetzter Wörter vor ihr), ein eingefügtes Zitatwort teurer als ein
ersetztes (sonst gewinnt am Rand das Einfügen gegen den Ersatz), ein ersetztes
billiger als Einfügen plus Fehlen. Unter zwei Kandidaten mit gleichem Urteil
liefert der mit den geringeren Kosten die Abweichungen.

**Drei Setzungen, keine Messwerte:**

- *Endung*: gleicher Wortanfang ab vier Zeichen, beide Reste aus {„", e, en,
  em, er, es, n, s, ns, ens}, Umlaute nur im Vergleich gefaltet. Erkennt
  Kasusanpassungen und „Vater/Väter". In Kauf genommen: Ein Wortwechsel mit
  gleichem Anfang und passender Endung gilt als Endung. Eine Stammformreduktion
  (Snowball) wäre nicht nachweislich besser und brächte eine Abhängigkeit.
- *Artikel*: gewechselt, eingefügt oder ausgelassen eine eigene Art, weil Zitate
  ihn beim Einpassen in den Satz am häufigsten ändern. In Kauf genommen: „Der ist
  mein Hirte“ gilt als `angepasst`, obwohl „HERR“ fehlt, denn das übrige Wort
  gilt als vertauschter Artikel. Geprüft und verworfen (24.12.2026, 17 430
  gestellte Zitate aus Luther): Zählt der Tausch nur bis zum Abstand von drei Wörtern,
  sinken die übersehenen Auslassungen von zwei Wörtern von 4502 auf 1169, und
  richtige Zitate mit falschem Alarm steigen von 6 auf 1096.
- *Klammern*: In Elberfelder (8003 Verse) und Menge (9380) stehen Anmerkungen
  der Ausgabe in runden Klammern im Verstext (gemessen 05.12.2026). Eine ganz
  übergangene runde Gruppe ist eine Anpassung. Wörter in eckigen Klammern sind
  Ergänzungen der Übersetzer und gehören zum Wortlaut; eine übergangene eckige
  Gruppe ist eine Abweichung. Gruppen, die über eine Versgrenze laufen, werden
  über die ganze Stelle markiert. Eine runde Gruppe kostet beim Übergehen als
  Ganzes so viel wie ein Wort, gleich wie lang sie ist, und eine geschachtelte
  Anmerkung („(O. … (d. h. …) …)“) zählt als eine Gruppe. Mit einem Preis je Wort
  verlor jede Gruppe ab zehn Wörtern gegen ein ersetztes Wort am Zitatende, weil
  hinter dem Zitat der Vers frei ist: Ein Zitat ohne die Anmerkung kam als
  `abweichend` zurück, mit einem Wort der Anmerkung als Gegenstück. Das betraf
  1212 von 9784 runden Gruppen der Elberfelder und 49 von 12 339 bei Menge
  (gemessen 05.12.2026). Aus demselben Grund ist ein Wort in runden Klammern
  kein Gegenstück für ein ersetztes Zitatwort; ein Zitatwort, das im Vers fehlt,
  erscheint als `eingefuegt`. In Kauf genommen: Wer eine Anmerkung mitzitiert und
  darin ein Wort ändert, bekommt `ausgelassen` und `eingefuegt` statt `ersetzt`.

**Die Versnummern sind die der Datenquelle.** Luther, Elberfelder und Schlachter
1951 zählen in dieser Datenbank die Psalmüberschrift in den ersten Vers ein
(Psalm 3 hat dort 8 Verse, bei Menge und Schlachter 2000 9). Wer aus dem Druck
zitiert, trifft damit den Nachbarvers. Weicht ein Zitat ab, verschiebt die
Prüfung die Stelle deshalb um bis zu zwei Verse und nennt einen Treffer als
`nachbarvers`. Verschiebungen über die Kapitelgrenze fängt das nicht.

**Stellenangaben als Zeichenkette** (`stelle`) lösen das Buch nur über einen
exakten Alias auf, nie über die unscharfe Namenssuche, die „Jo" zu Josua führt.
Mehrdeutiges wird abgewiesen statt gedeutet: „ff", „Joh 3.16", eine Angabe über
die Kapitelgrenze, mehrere Angaben in einer Zeichenkette.

**Verworfen:**

- *Eine fertige Bibliothek für Stellenangaben.* Die verbreitete unterstützt
  Deutsch, kennt aber nur englische Verszählungen (Joel 4 fehlt) und brächte
  eine zweite Aliasquelle neben `aliases`.
- *Nackte Zeichenketten in `stellen`.* Ein Eintrag als Zeichenkette oder Objekt
  verlangte die erste Vereinigung (`anyOf`) in einem Schema dieses Servers;
  wie Clients sie behandeln, ist nicht gemessen. Das Feld `stelle` im Objekt
  sagt dasselbe ohne sie.
- *Eine Vers-auf-Vers-Abbildung über STEPBible TVTMS* (CC BY 4.0). Die Tabelle
  ist geprüft und frei, nennt die hier geführten deutschen Ausgaben aber nicht
  namentlich, und die Zählung der Datenquelle müsste ihr erst zugeordnet werden.
  Die Prämisse „eine geprüfte Tabelle liegt nicht vor" in den beiden Abschnitten
  zur Verszählung oben gilt damit nur noch eingeschränkt; offen, nicht verworfen.

## Die Verszählung eines Buchs ist ein eigenes Werkzeug

*Gemessen 05.12.2026.*

`bible_lookup` nennt die Kapitellänge je Ausgabe, aber nur für das eine Kapitel
eines Abrufs. Wer vor dem Zitieren wissen will, wo ein Buch verschieden gezählt
wird, musste es Kapitel für Kapitel abfragen. `bible_versification` antwortet
für ein ganzes Buch: je Kapitel die höchste Versnummer je Ausgabe, fehlende
Versnummern (`luecken`), Ausgaben ohne das Kapitel (`fehlt_in`) und ob das
Kapitel oder das folgende abweicht.

Über alle 66 Bücher: 1190 Kapitel, davon 142 abweichend, 54 mit abweichendem
Folgekapitel, 5 mit Lücken (Lukas 17,36 fehlt in Elberfelder und Menge), 2, die
eine Ausgabe nicht führt (Joel 4, Maleachi 4). Die längste Antwort, die
Psalmen, misst 33 709 Zeichen.

**Ein fehlendes Kapitel gilt als abweichend.** In Maleachi 4 zählen die drei
Ausgaben, die es führen, gleich; abweichend ist es trotzdem, weil dieselbe
Angabe in den beiden anderen ins Leere geht. Eine fehlende Ausgabe steht nie als
0 Verse da, sondern nur in `fehlt_in`.

**Die Marke für das Folgekapitel.** Hiob 39 zählt in allen Ausgaben 30 Verse,
Hiob 40 nicht (Elberfelder 24, Menge 32). Gleiche Verszahl belegt also nicht,
dass dort derselbe Text unter denselben Nummern steht, wenn die Grenze danach
wandert. `folgekapitel_abweichend` sagt das an dem Kapitel, das selbst
unauffällig ist.

**Gezählt wird, was die Datenquelle führt.** Elberfelder, Luther und Schlachter
1951 kommen von bolls.life und zählen dort teils anders als der deutsche Druck:
Psalm 3 hat 8 Verse statt 9, Joel 3 Kapitel statt 4. Der `hinweis` jeder Antwort
sagt das.

**Das Buch wird exakt aufgelöst**, wie im Feld `stelle`: über die Aliase, dann
über die vollen Buchnamen, nie unscharf. Eine Zählauskunft über das falsche Buch
sähe richtig aus.

**Verworfen:**

- *Eine Ressource statt eines Werkzeugs.* Eine Ressource hängt der Nutzer selbst
  an; ein Modell, das vor dem Zitieren die Zählung braucht, erreicht sie nur als
  Werkzeug. Der Preis: `tools/list` wächst um einen Eintrag.
- *Wortzahlen je Kapitel als Umfangssignal.* Sie sollten verschobene von gleich
  gezählten Kapiteln trennen, tun es aber nicht: Das Verhältnis zweier Ausgaben
  lag in Hiob 39 (verschoben) und Hiob 24 (nicht verschoben) gleich.
- *Eine Vers-auf-Vers-Abbildung.* Aus dem Grund im vorigen Abschnitt.
