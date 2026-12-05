/**
 * Aufrufzähler des Servers, ausgegeben im Prometheus-Textformat.
 *
 * Beantwortet die eine Frage, die weder das Journal noch der vorgelagerte
 * Tunnel beantworten kann: welches Werkzeug wie oft benutzt wird. Der Tunnel
 * sieht ausschließlich `POST /mcp`, der Werkzeugname steht im Rumpf, und
 * protokolliert wird er nirgends.
 *
 * **Was hier bewusst nicht entsteht.** Gezählt werden Namen, der Ausgang eines
 * Aufrufs und bei einem Fehler dessen Klasse, nichts sonst: keine Argumente,
 * keine Bibelstelle, kein Suchbegriff, keine Ressourcen-URI, keine
 * Quelladresse, keine Sitzung. Ausgang und Klasse stammen wie die Namen aus
 * geschlossenen Mengen, die in dieser Datei stehen. Abfragen an einen Bibeldienst lassen
 * Rückschlüsse auf religiöse Überzeugungen zu; ein Zähler ohne Bezugspunkt tut
 * das nicht, eine Zeile je Anfrage täte es. Deshalb ein Aggregat und kein Log.
 *
 * **Warum die erlaubten Label-Werte registriert werden.** Prompt- und
 * Ressourcennamen stehen in `server.ts`, und diese Datei wird von dort
 * importiert; sie zurückzuimportieren hieße, den Schnitt zwischen beiden
 * aufzugeben. Der Aufrufer meldet seine Namen deshalb einmal beim Start an, und
 * alles, was danach nicht dazugehört, wird auf `unbekannt` abgebildet. Das ist
 * keine Kosmetik: Der Endpunkt ist authlos, ein Aufrufer kann beliebige Namen
 * schicken, und jede fremde Zeichenkette wäre sonst eine neue Zeitreihe in der
 * Überwachung. Die Werkzeugnamen selbst stehen unten in dieser Datei, mit der
 * Begründung dort.
 *
 * **Neben den vier Zählern stehen zwei Angaben über den Prozess selbst**,
 * Startzeitpunkt und Version. Sie sind keine Zähler und zählen auch nichts: Sie
 * beantworten die Frage, auf die sich jede Zahl darüber bezieht, nämlich seit
 * wann gezählt wird. Ein Neustart setzt die Zähler auf null, und ohne diesen
 * Zeitpunkt liest sich eine kleine Summe wie geringe Nutzung statt wie ein
 * junger Prozess.
 *
 * Kein `console.log` in dieser Datei. Sie wird in den stdio-Prozess importiert,
 * und dort liegt auf stdout der JSON-RPC-Strom.
 */

/** Für ein Label, dessen Wert nicht registriert wurde. */
const UNBEKANNT = "unbekannt";

/**
 * Unixzeit des Prozessstarts.
 *
 * `process.uptime()` läuft monoton, `Date.now()` ist die Wanduhr; ihre Differenz
 * ergibt den Startzeitpunkt, gleichgültig wann diese Datei importiert wurde.
 * Einmal festgehalten statt bei jeder Ausgabe neu gerechnet: Ein Wert, der ohne
 * Ereignis bei jedem Abruf um Millisekunden wandert, ist Rauschen, und eine
 * Uhrzeit-Korrektur verschöbe ihn zusätzlich.
 */
const PROZESS_START_SEKUNDEN = Date.now() / 1000 - process.uptime();

/** Die eigene Release-Version, angemeldet wie die Namen weiter unten. */
let prozessVersion: string = UNBEKANNT;

/**
 * Die Werkzeugnamen, unter denen gezählt wird.
 *
 * Sie stehen hier und nicht in `server.ts`, obwohl die Werkzeuge dort
 * beschrieben sind, und zwar aus einem messbaren Grund: `server.ts` startet den
 * Server beim Import. Eine Testdatei, die sich die Liste von dort holte, zöge
 * einen laufenden Server samt geöffneter Datenbank in ihren eigenen Prozess
 * (beobachtet 18.08.2026) und verlöre damit ihre Datenunabhängigkeit. Diese
 * Datei hat keine Nebenwirkung, also ist sie der Ort.
 *
 * `bible_setup` gehört dazu, obwohl ein HTTP-Endpunkt es nicht anbietet: Über
 * stdio wird es aufgerufen, und ohne eigenen Namen liefe es unter `unbekannt`
 * und verfälschte dort die Zahl, die es zu lesen gilt.
 *
 * Dass die Liste zur tatsächlich angebotenen Werkzeugliste passt, sichert eine
 * Zusicherung in den Tests, nicht die Sorgfalt beim Ändern.
 */
export const WERKZEUG_NAMEN = [
  "bible_setup",
  "bible_lookup",
  "bible_lookup_many",
  "bible_check_quote",
  "bible_versification",
  "bible_original",
  "bible_crossrefs",
  "bible_concordance",
  "bible_search",
  "bible_compare",
  "bible_compare_chapter",
  "bible_server_info",
] as const;

/**
 * Wie ein Werkzeugaufruf ausging.
 *
 * Fünf Werte, weil dieser Server drei Antwortarten kennt und zwei Lagen davon
 * zu trennen sind: `ok` und `fehler` sind beides reguläre Antworten (ein
 * Ergebnis beziehungsweise eines mit `isError`), `abgewiesen` ist ein
 * JSON-RPC-Fehler, den der Server absichtlich wirft, und `ausnahme` ist alles
 * Übrige. Die letzten beiden zusammenzufassen verwischte den Unterschied
 * zwischen „ein Modell hat den Server falsch bedient" und „hier ist etwas
 * kaputt", und genau dieser Unterschied ist der Grund, überhaupt zu zählen.
 *
 * `leer` ist ein Erfolg ohne Fund: eine Suche ohne Treffer, ein Wort ohne
 * Vorkommen in der Edition, ein Vers ohne Querverweis. Bis 0.6.33 waren das
 * Fehler, und sie machten bei der Suche ein Viertel aller Aufrufe aus (89 von
 * 358 in 50 Tagen, gemessen 13.11.2026). Als `ok` gezählt verschwände genau
 * diese Auskunft, deshalb der eigene Wert.
 */
export type Ergebnis = "ok" | "leer" | "fehler" | "abgewiesen" | "ausnahme";

const ERGEBNISSE: readonly Ergebnis[] = ["ok", "leer", "fehler", "abgewiesen", "ausnahme"];

/**
 * Woran ein Aufruf mit `isError` gescheitert ist.
 *
 * Der Zähler `fehler` allein sagt nicht, ob ein Modell das Werkzeug falsch
 * bedient oder ob dem Server etwas fehlt: `bible_crossrefs` stand nach 50 Tagen
 * bei 43 Fehlern auf 3 Erfolge, und die Ursache ließ sich nicht benennen
 * (gemessen 13.11.2026). Sechs Klassen, nach dem, was zu tun wäre:
 *
 * - `eingabe`: ein Argument fehlt, hat den falschen Typ oder liegt außerhalb
 *   der Grenzen. Das Werkzeug wird falsch bedient.
 * - `buch`: der Buchname ist unbekannt oder liegt außerhalb des Kanons.
 * - `stelle`: Buch und Form stimmen, aber die Stelle oder das Wort gibt es
 *   in den Daten nicht.
 * - `ausgabe`: eine Übersetzung oder Edition, die es nicht gibt oder die für
 *   die Anfrage nicht taugt.
 * - `bestand`: dem Server fehlen Daten (Datenbank, Datensatz, Index, eine
 *   nicht geladene Ausgabe). Nur serverseitig zu beheben.
 * - `betrieb`: `bible_setup`, also Einrichtung statt Abfrage.
 *
 * Die Klasse reist nicht über die Leitung. Sie hängt am Ergebnisobjekt (siehe
 * `errorResult` in `werkzeug-helfer.ts`) und wird allein hier gezählt.
 */
export const FEHLER_KLASSEN = ["eingabe", "buch", "stelle", "ausgabe", "bestand", "betrieb"] as const;
export type FehlerKlasse = (typeof FEHLER_KLASSEN)[number];

/**
 * Ein Zähler je Metrik. Die Schlüssel sind die Label-Werte, bei zwei Labels
 * verbunden durch ein Leerzeichen: Ein registrierter Name enthält keines, die
 * Zerlegung beim Ausgeben ist damit eindeutig.
 */
const werkzeugAufrufe = new Map<string, number>();
const werkzeugFehler = new Map<string, number>();
const promptAufrufe = new Map<string, number>();
const ressourceAufrufe = new Map<string, number>();

const werkzeugNamen = new Set<string>();
const promptNamen = new Set<string>();
const ressourceArten = new Set<string>();

const TRENNER = " ";

/**
 * Registrierte Werte werden sofort auf 0 gesetzt, statt erst beim ersten
 * Aufruf zu erscheinen.
 *
 * Zwei Gründe, beide praktisch: Eine Kachel zeigt sonst „No data" statt einer
 * belegten Null, und `increase()` braucht einen früheren Messpunkt, um eine
 * Zunahme überhaupt ausweisen zu können. Der erste Aufruf eines selten
 * benutzten Werkzeugs bliebe damit unsichtbar.
 */
function grundstellung(zaehler: Map<string, number>, schluessel: string[]): void {
  for (const s of schluessel) zaehler.set(s, 0);
}

export function registriereWerkzeuge(namen: readonly string[]): void {
  for (const name of [...namen, UNBEKANNT]) werkzeugNamen.add(name);
  grundstellung(
    werkzeugAufrufe,
    [...werkzeugNamen].flatMap((name) => ERGEBNISSE.map((e) => `${name}${TRENNER}${e}`))
  );
  grundstellung(
    werkzeugFehler,
    [...werkzeugNamen].flatMap((name) => FEHLER_KLASSEN.map((k) => `${name}${TRENNER}${k}`))
  );
}

export function registrierePrompts(namen: readonly string[]): void {
  for (const name of [...namen, UNBEKANNT]) promptNamen.add(name);
  grundstellung(promptAufrufe, [...promptNamen]);
}

/**
 * Meldet die Version des laufenden Prozesses an.
 *
 * Geprüft statt roh übernommen, damit die Zusage im Dateikopf bestehen bleibt:
 * Jeder Label-Wert stammt aus einer geschlossenen Menge oder ist `unbekannt`.
 * Eine Zeichenkette mit Anführungszeichen oder Zeilenumbruch bräche das
 * Ausstellungsformat, und diese Datei maskiert bewusst nichts.
 */
export function registriereProzess(version: string): void {
  prozessVersion = /^[0-9A-Za-z.+-]+$/.test(version) ? version : UNBEKANNT;
}

export function registriereRessourcen(arten: readonly string[]): void {
  for (const art of [...arten, UNBEKANNT]) ressourceArten.add(art);
  grundstellung(ressourceAufrufe, [...ressourceArten]);
}

function hoch(zaehler: Map<string, number>, schluessel: string): void {
  zaehler.set(schluessel, (zaehler.get(schluessel) ?? 0) + 1);
}

/** Fremde Namen fallen auf `unbekannt`, siehe Dateikopf. */
function bekannt(erlaubt: Set<string>, name: string): string {
  return erlaubt.has(name) ? name : UNBEKANNT;
}

export function zaehleWerkzeug(name: string, ergebnis: Ergebnis): void {
  hoch(werkzeugAufrufe, `${bekannt(werkzeugNamen, name)}${TRENNER}${ergebnis}`);
}

/**
 * Zählt die Klasse eines Fehlers, zusätzlich zu `zaehleWerkzeug(name, "fehler")`
 * und nicht an dessen Stelle: Die Summe der Klassen eines Werkzeugs kann über
 * seinem Fehlerzähler liegen, sobald ein Werkzeug mehrere Stellen in einem
 * Aufruf beantwortet und einzelne davon scheitern.
 */
export function zaehleFehler(name: string, klasse: FehlerKlasse): void {
  hoch(werkzeugFehler, `${bekannt(werkzeugNamen, name)}${TRENNER}${klasse}`);
}

export function zaehlePrompt(name: string): void {
  hoch(promptAufrufe, bekannt(promptNamen, name));
}

export function zaehleRessource(art: string): void {
  hoch(ressourceAufrufe, bekannt(ressourceArten, art));
}

/**
 * Von Hand erzeugt, ohne Client-Bibliothek.
 *
 * Dieses Repository hat eine einzige Laufzeit-Abhängigkeit, das MCP-SDK, und
 * vier Zähler und zwei Prozessangaben rechtfertigen keine zweite. Was eine
 * Bibliothek zusätzlich brächte, ist vor allem das Maskieren von Label-Werten;
 * hier stammt jeder Wert aus einer registrierten Liste, ist die geprüfte
 * Versionszeichenkette oder `unbekannt`, enthält also weder Anführungszeichen
 * noch Zeilenumbruch noch Rückstrich.
 *
 * Format: https://prometheus.io/docs/instrumenting/exposition_formats/
 */
/**
 * Die Schlussbilanz für das Journal, eine Zeile.
 *
 * **Warum es sie gibt.** Die Zähler laufen seit Prozessstart, ein Neustart setzt
 * sie auf null. Zwischen dem letzten Abruf durch die Überwachung und dem Ende
 * liegen bis zu einem Abholintervall, und was darin gezählt wurde, war bisher
 * spurlos verloren. Die Bilanz ersetzt keine Persistenz; sie hinterlässt bloß
 * einen Beleg, gegen den sich eine Lücke später einordnen lässt.
 *
 * **Eine Zeile, keine Tabelle**, und sie trägt dieselben Aggregate wie
 * `metrikenText()`, nur ohne Grundstellungen: Was nie aufgerufen wurde, steht
 * nicht drin. Kein Zeitstempel je Ereignis, keine Argumente, keine Adresse.
 *
 * **Diese Funktion gibt zurück und schreibt nicht.** Das Ausgeben gehört dorthin,
 * wo der Prozess endet; auf stdout dieser Datei liegt der JSON-RPC-Strom.
 */
export function bilanzZeile(version: string): string {
  const laufzeit = Math.round(Date.now() / 1000 - PROZESS_START_SEKUNDEN);
  const teile: string[] = [];
  for (const [schluessel, wert] of [...werkzeugAufrufe].sort()) {
    if (wert > 0) teile.push(`${schluessel.replace(TRENNER, "/")}=${wert}`);
  }
  for (const [schluessel, wert] of [...werkzeugFehler].sort()) {
    if (wert > 0) teile.push(`fehler:${schluessel.replace(TRENNER, "/")}=${wert}`);
  }
  for (const [name, wert] of [...promptAufrufe].sort()) {
    if (wert > 0) teile.push(`prompt:${name}=${wert}`);
  }
  for (const [art, wert] of [...ressourceAufrufe].sort()) {
    if (wert > 0) teile.push(`ressource:${art}=${wert}`);
  }
  const summe = teile.length === 0 ? "keine Aufrufe" : teile.join(" ");
  return `Schlussbilanz (Version ${version}, Laufzeit ${laufzeit}s): ${summe}`;
}

export function metrikenText(): string {
  const zeilen: string[] = [];

  zeilen.push(
    "# HELP bibelstudium_mcp_werkzeug_aufrufe_total Werkzeugaufrufe nach Name und Ausgang.",
    "# TYPE bibelstudium_mcp_werkzeug_aufrufe_total counter"
  );
  for (const [schluessel, wert] of [...werkzeugAufrufe].sort()) {
    const teile = schluessel.split(TRENNER);
    zeilen.push(
      `bibelstudium_mcp_werkzeug_aufrufe_total{werkzeug="${teile[0]}",ergebnis="${teile[1]}"} ${wert}`
    );
  }

  zeilen.push(
    "# HELP bibelstudium_mcp_werkzeug_fehler_total Werkzeugfehler nach Name und Klasse der Ursache.",
    "# TYPE bibelstudium_mcp_werkzeug_fehler_total counter"
  );
  for (const [schluessel, wert] of [...werkzeugFehler].sort()) {
    const teile = schluessel.split(TRENNER);
    zeilen.push(
      `bibelstudium_mcp_werkzeug_fehler_total{werkzeug="${teile[0]}",klasse="${teile[1]}"} ${wert}`
    );
  }

  zeilen.push(
    "# HELP bibelstudium_mcp_prompt_aufrufe_total Prompt-Abrufe, geglückte wie gescheiterte.",
    "# TYPE bibelstudium_mcp_prompt_aufrufe_total counter"
  );
  for (const [name, wert] of [...promptAufrufe].sort()) {
    zeilen.push(`bibelstudium_mcp_prompt_aufrufe_total{prompt="${name}"} ${wert}`);
  }

  zeilen.push(
    "# HELP bibelstudium_mcp_ressource_aufrufe_total Ressourcenabrufe nach Art, nie nach URI.",
    "# TYPE bibelstudium_mcp_ressource_aufrufe_total counter"
  );
  for (const [art, wert] of [...ressourceAufrufe].sort()) {
    zeilen.push(`bibelstudium_mcp_ressource_aufrufe_total{art="${art}"} ${wert}`);
  }

  // Gauge, nicht Counter: Beide Werte beschreiben einen Zustand und wachsen
  // nicht. Wer sie mit `increase()` auswertete, bekäme eine Zahl ohne Bedeutung.
  zeilen.push(
    "# HELP bibelstudium_mcp_prozess_start_zeit_sekunden Unixzeit des Prozessstarts; seither laufen die Zähler darüber.",
    "# TYPE bibelstudium_mcp_prozess_start_zeit_sekunden gauge",
    `bibelstudium_mcp_prozess_start_zeit_sekunden ${PROZESS_START_SEKUNDEN}`,
    "# HELP bibelstudium_mcp_prozess_info Version des laufenden Prozesses, Wert stets 1.",
    "# TYPE bibelstudium_mcp_prozess_info gauge",
    `bibelstudium_mcp_prozess_info{version="${prozessVersion}"} 1`
  );

  // Abschließender Zeilenumbruch, das Ausstellungsformat verlangt ihn.
  return zeilen.join("\n") + "\n";
}
