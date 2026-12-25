/**
 * Was mehr als ein Werkzeug braucht, bevor es antworten kann.
 *
 * Vier Dinge, in dieser Reihenfolge: die drei Formen, in denen dieser Server
 * ein Ergebnis abgibt (Erfolg, Werkzeugfehler, JSON-RPC-Fehler), die
 * nachsichtige Argumentwandlung; die Auflösung eines deutschen Buchnamens samt
 * allen Grenzen der Stellenangabe und den Meldungen, die sie nennen; das Holen
 * der Verse und die Versnutzlast; das Editionsrouting des Grundtextes und die
 * Wortnutzlast.
 *
 * Der Zuschnitt folgt den Aufrufern, nicht dem Thema: Jeder der sechs
 * Werkzeug-Handler braucht aus beiden Hälften etwas, und die Hälften hängen
 * selbst aneinander (die Meldung „Buch nicht gefunden" wird über die
 * Fehlerform gebaut, die Versnutzlast über die Textbereinigung). Zwei Dateien
 * ergäben deshalb zwei Importe je Handler und ersparten keinem einen. Gegliedert
 * wird stattdessen über die vier Banner unten.
 *
 * Bedient werden nicht nur die Werkzeuge: Die Fehlerform `rpcError` gehört den
 * Prompts und den Ressourcen, die kein `isError` haben und deshalb werfen
 * müssen, und die beiden Nutzlasten liefern Werkzeug und Ressource wortgleich.
 * Genau das ist ihr Zweck; eine zweite Formulierung liefe weg.
 *
 * Die Importe gehen in eine Richtung: Diese Datei kennt die Datenschicht, die
 * Editionen und die Übersetzungen, aber nichts aus server.ts. Ein Rückimport
 * von dort wäre der Beweis, dass der Schnitt falsch liegt.
 */

import type { ErrorCode } from "@modelcontextprotocol/sdk/types.js";
import type { FehlerKlasse } from "./metriken.ts";
import {
  availableEditions,
  availableTranslations,
  db,
  stmtAlias,
  stmtBookByName,
  stmtBooksByName,
  stmtBookName,
  kapitelLaengen,
  stmtOriginal,
  stmtVerse,
  stmtVerseNotes,
  stmtVerseRange,
  stmtVerses,
  stmtWlcKapitelLaenge,
} from "./db.ts";
import {
  EDITION_META,
  NT_EDITIONS,
  quellen,
  resolveEdition,
  translationQuelle,
} from "./editions.ts";
import {
  DEFAULT_TRANSLATION,
  TRANSLATIONS,
  resolveTranslation,
  type TranslationCode,
} from "./translations.ts";
import { decodeHebrew, decodeParse, decodeRobinson, posLabel } from "./morphology.ts";
import {
  gekuerztFeld,
  noteMaxHinweis,
  verseBudget,
  verseMaxHinweis,
  type VerseBudget,
} from "./verse-budget.ts";

// --- Generische Helfer: Werkzeugergebnisse, Text, Argumentwandlung ---------
/**
 * Werkzeugfehler: Prosa mit `isError`, dazu die Klasse der Ursache.
 *
 * Die Klasse ist Pflicht, damit keine Fehlerstelle ohne sie entsteht, und sie
 * reist nicht über die Leitung: Sie hängt in einer `WeakMap` am Ergebnisobjekt
 * und wird in der Zählhülle von `server.ts` gelesen. Ein Feld im Ergebnis wäre
 * ein Stück Schnittstelle geworden, das kein Client braucht; die Meldung selbst
 * sagt dem Aufrufer bereits, was verletzt ist. Was die Klassen bedeuten, steht
 * an `FehlerKlasse` in `metriken.ts`.
 */
const fehlerKlassen = new WeakMap<object, FehlerKlasse>();

export function errorResult(msg: string, klasse: FehlerKlasse) {
  const ergebnis = { content: [{ type: "text" as const, text: msg }], isError: true };
  fehlerKlassen.set(ergebnis, klasse);
  return ergebnis;
}

/** Die Klasse eines Ergebnisses aus `errorResult`, sonst undefined. */
export function fehlerKlasseVon(ergebnis: object): FehlerKlasse | undefined {
  return fehlerKlassen.get(ergebnis);
}

/**
 * Fehlerklassen einzelner Einträge in einem Ergebnis, das mehrere Stellen
 * beantwortet. Ein gescheiterter Eintrag in einer sonst geglückten Antwort ist
 * kein `isError`, soll in der Zählung aber nicht verschwinden: Sonst fiele das
 * Werkzeug, das die meisten Stellen trägt, aus der Messung heraus. Derselbe Weg
 * wie oben, am Objekt und nicht in der Nutzlast.
 */
const teilfehler = new WeakMap<object, readonly FehlerKlasse[]>();

export function markiereTeilfehler(ergebnis: object, klassen: readonly FehlerKlasse[]): void {
  if (klassen.length > 0) teilfehler.set(ergebnis, klassen);
}

export function teilfehlerVon(ergebnis: object): readonly FehlerKlasse[] {
  return teilfehler.get(ergebnis) ?? [];
}

/**
 * Erfolgsergebnis: dieselbe Nutzlast zweimal, als Textblock, den jeder Client
 * seit je bekommt, und als `structuredContent` (Protokollrevision 2025-06-18).
 *
 * Aus einem Wert gebaut, und das mit Absicht. Ein Client des 1.x-SDK wirft
 * `InvalidRequest`, wenn ein Werkzeug mit deklariertem `outputSchema` ein
 * erfolgreiches Ergebnis ohne `structuredContent` liefert
 * (client/index.js:500); ein Rückgabepfad, der es vergisst, ist damit kein
 * fehlendes Feld mehr, sondern ein harter Client-Fehler. Es gibt genau einen Weg,
 * ein solches Ergebnis zu bauen, und das ist dieser: Das Paar niemals von Hand
 * zusammensetzen.
 *
 * Fehlerergebnisse bleiben über `errorResult` reiner Text: Dieselbe Prüfung im
 * Client nimmt `isError` aus, und die Meldungen sind Prosa, kein JSON.
 */
export function jsonResult(response: Record<string, unknown>) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(response, null, 2) }],
    structuredContent: response,
  };
}

/**
 * Erfolgsergebnis ohne Fund: dieselbe Gestalt wie `jsonResult`, für die Zählung
 * als `leer` markiert.
 *
 * Bis 0.6.33 war „keine Treffer" ein Werkzeugfehler. Ein Fehler ist es nicht:
 * Die Anfrage war richtig gestellt und die Antwort ist eine Zahl, nämlich null.
 * Markiert wird über denselben Weg wie die Fehlerklasse, also am Objekt und
 * nicht in der Nutzlast; die Null steht dort ohnehin in dem Feld, das sonst die
 * Zahl trägt.
 */
const leereErgebnisse = new WeakSet<object>();

export function leeresErgebnis(response: Record<string, unknown>) {
  const ergebnis = jsonResult(response);
  leereErgebnisse.add(ergebnis);
  return ergebnis;
}

export function istLeeresErgebnis(ergebnis: object): boolean {
  return leereErgebnisse.has(ergebnis);
}

/**
 * Der dritte Kanal: ein JSON-RPC-Fehler, für Prompts und Ressourcen, die kein
 * `isError` haben, in das eine Abweisung passte. `protocol.js:397` reicht das
 * `code`-Feld eines geworfenen Fehlers durch, sofern es eine sichere Ganzzahl
 * ist, und fällt sonst auf `InternalError` zurück; ein nacktes `new Error`
 * meldet also einen internen Fehler für etwas, das in Wahrheit ein Fehler des
 * Aufrufers ist. Alles, was aus einem Handler geworfen wird, geht hier durch.
 *
 * Bewusst NICHT `McpError`: Dessen Konstruktor stellt dem Text etwas voran
 * (`super("MCP error <code>: " + message)`, types.js:2031), dieses Präfix reist
 * über die Leitung mit, und der empfangende 1.x-Client stellt es beim
 * Wiederaufbau des Fehlers ein zweites Mal voran (protocol.js:459). Gemessen am
 * 02.08.2026 gegen einen Probe-Server auf diesem SDK: `McpError` legt
 * `"MCP error -32602: <text>"` in `error.message`, dieser Helfer lässt `<text>`
 * unangetastet. Die Meldungen hier sind zeichengleich mit denen der Werkzeuge,
 * das Präfix kommt also nicht in Frage.
 *
 * `code` ist als `ErrorCode` typisiert und nicht als `number`, damit sich an
 * einer späteren Aufrufstelle keine nackte -32602 einschleicht.
 */
export function rpcError(code: ErrorCode, message: string): Error {
  return Object.assign(new Error(message), { code });
}

/** Wie viel einer Eingabe eine Meldung wiedergibt. Jeder gültige Wert der
 *  Felder ohne eigene Längengrenze (Ausgabe, `texttyp`, Werkzeug- und
 *  Promptname) ist kürzer. */
export const MAX_ECHO_LENGTH = 80;

/**
 * Eine Eingabe des Aufrufers, wie sie in einer Meldung stehen darf: gekürzt, mit
 * „…" als Zeichen dafür. Jede Meldung, die einen Wert ohne eigene Längengrenze
 * nennt, baut ihn hierüber ein. Von einer Liste oder einem Objekt bleibt nur die
 * Art: `String()` schriebe erst alle Elemente aus und wirft bei einem Objekt mit
 * eigenem `toString`-Feld.
 */
export function eingabeZitat(wert: unknown): string {
  if (typeof wert === "object" && wert !== null) return Object.prototype.toString.call(wert);
  const text = String(wert);
  return text.length > MAX_ECHO_LENGTH ? `${text.slice(0, MAX_ECHO_LENGTH)}…` : text;
}

/**
 * Entfernt übrig gebliebene HTML-Auszeichnungen. Vorsorge, kein laufendes
 * Geschäft: `download.ts` entfernt sie bereits beim Einfügen, und `verses`
 * enthält in keiner der geführten Übersetzungen überhaupt ein "<" (gemessen
 * 26.07.2026 an vieren, 05.08.2026 an Schlachter 2000, dort auch keine
 * XML-Entities). Ebenso bei unsichtbaren Zeichen: kein weiches Trennzeichen
 * (U+00AD), kein NBSP, kein ZWSP in irgendeiner Zeile. Deshalb wird hier sonst
 * nichts entfernt; was künftig entfernt würde, muss mit `rebuildVersesFts`
 * Schritt halten, sonst laufen Suchausgabe und Zitat auseinander.
 */
export function stripHtml(text: string): string {
  return text.replace(/<[^>]+>/g, "");
}

/**
 * Vorgabe und Obergrenze eines `limit`-Arguments, je Werkzeug eine Konstante in
 * dessen Datei. Beschreibung und `default` im `inputSchema` (`limitArg()` in
 * server.ts) und die Klemmung im Handler lesen dieselben zwei Zahlen: Bis zum
 * 02.09.2026 standen sie dreimal da, und die Konkordanz klemmte auf eine nackte
 * 200, ohne es zu sagen.
 */
export interface LimitGrenzen {
  readonly vorgabe: number;
  readonly max: number;
}

/** Klemmt `limit` auf [1, max]; fehlend oder unlesbar ergibt die Vorgabe. */
export function clampLimit(raw: unknown, grenzen: LimitGrenzen): number {
  return Math.min(Math.max(toInt(raw) ?? grenzen.vorgabe, 1), grenzen.max);
}

// Wörter in eckigen Klammern gehören zum Wortlaut der Ausgabe und sind nichts,
// was dieser Server ergänzt hätte: Menge setzt erklärende Einschübe so (148
// Verse, davon 11 mit einer öffnenden Klammer ohne schließende im selben Vers,
// etwa Johannes 5,3; gemessen 02.09.2026, bis dahin trafen nur die 137
// geschlossenen), Schlachter 2000 ebenfalls (1925 Verse, gemessen 05.08.2026); Luther,
// Schlachter 1951 und Elberfelder verwenden keine, und keine der geführten
// Ausgaben trägt Fußnotenziffern im Verstext, es gibt hier also kein
// numerisches Gegenstück zu unterscheiden. Der Apparat der Schlachter 2000 ist
// ein eigenes Feld (`fussnoten`) und steht nicht im Text.
// Gemessen im Ursprungs-Repo am 25.07.2026: Nach einem Vers mit
// solchen Klammern gefragt, entfernte ein Client, der das Werkzeug aufgerufen
// hatte, sie beim Wiedergeben, und aus dem Einschub der Ausgabe wurde
// gewöhnlicher Text. Bewusst kein Beispielwort im Hinweis: Ein konkretes
// Beispiel wurde schon einmal als Etikett aufgegriffen und auf einen
// unpassenden Fall gesetzt (siehe den Hinweis von bible_compare).
const BRACKET_WORD_RE = /\[(?!\d+\])[^\]]+\]|\[[^\]]*$/;
const BRACKET_WORD_HINT =
  "Wörter in eckigen Klammern gehören zum Wortlaut der Übersetzung und sind " +
  "keine Einfügung dieses Servers. Beim Zitieren entfallen sie nicht: ohne die " +
  "Klammern steht der Einschub da wie der übrige Text, und die Ausgabe setzt " +
  "ihn gerade ab.";

/**
 * Die beiden Kürzungsmarker, die `bible_crossrefs` selbst an einen Zieltext
 * hängt. Sie stehen hier, weil `bracketHints()` sie kennen muss: Beide tragen
 * eckige Klammern und lösten damit den Hinweis aus, Klammern seien „keine
 * Einfügung dieses Servers", wo sie gerade eine sind. In Luther, Schlachter
 * 1951 und Elberfelder gibt es keinen Vers mit eckigen Klammern, dort war er
 * also stets falsch (gemessen 06.08.2026, Johannes 1,5 schon beim
 * Vorgabelimit). Wer ein Markerformat ändert, zieht `KUERZUNG_MARKER_RE` im
 * selben Zug nach: Laufen die beiden auseinander, kehrt der Fehler still
 * zurück.
 */
export function markerBisVers(letzterVers: number): string {
  return ` … [bis V. ${letzterVers}]`;
}
export function markerAbschnitt(kapitel: number, vers: number): string {
  return ` … [Abschnitt bis ${kapitel},${vers}]`;
}
const KUERZUNG_MARKER_RE = / … \[(?:bis V\. \d+|Abschnitt bis \d+,\d+)\]/g;

/**
 * Hinweis, wenn einer der `texts` Wörter in Klammern trägt; sonst leer. Die
 * servereigenen Kürzungsmarker zählen nicht mit: Der Hinweis sagt aus, dass
 * Klammern nicht vom Server stammen, und darf sich nicht an seiner eigenen
 * Einfügung entzünden.
 */
export function bracketHints(texts: readonly string[]): string[] {
  return texts.some((t) => BRACKET_WORD_RE.test(t.replace(KUERZUNG_MARKER_RE, "")))
    ? [BRACKET_WORD_HINT]
    : [];
}

function escapeLike(str: string): string {
  return str.replace(/[%_\\]/g, "\\$&");
}

/**
 * Nimmt eine Ganzzahl an, ob als Zahl oder als Ziffernfolge. MCP-Clients (also
 * Sprachmodelle) schicken regelmäßig "3", wo das Schema eine Zahl vorsieht;
 * nachsichtig sein statt scheitern.
 */
export function toInt(value: unknown): number | null {
  if (typeof value === "number" && Number.isInteger(value)) return value;
  if (typeof value === "string" && /^\d+$/.test(value.trim())) {
    return parseInt(value.trim(), 10);
  }
  return null;
}

/**
 * Die Voreinstellung dieser Instanz: `BIBLE_DEFAULT_TRANSLATION`, sonst die
 * eingebaute aus `translations.ts`.
 *
 * Hier aufgelöst und nicht in `translations.ts`, weil erst hier bekannt ist, was
 * tatsächlich geladen ist, und weil der Datenaufbau von der Umgebung des Servers
 * nichts wissen soll. Ein unbekannter oder nicht geladener Wert fällt auf die
 * eingebaute Ausgabe zurück und sagt es auf stderr; sichtbar bleibt der Rückfall
 * über `voreinstellung` in `bible_server_info` und `bible://uebersetzungen`, die
 * beide den wirksamen Wert nennen. Warum nicht die Konstante umgewidmet und
 * warum kein Startabbruch: `docs/ENTSCHEIDUNGEN.md`.
 */
export const EFFECTIVE_DEFAULT_TRANSLATION: TranslationCode = ((): TranslationCode => {
  const gewuenscht = process.env["BIBLE_DEFAULT_TRANSLATION"]?.trim();
  if (gewuenscht === undefined || gewuenscht === "") return DEFAULT_TRANSLATION;
  const code = resolveTranslation(gewuenscht);
  if (code === null) {
    console.error(
      `BIBLE_DEFAULT_TRANSLATION="${gewuenscht}" ist kein bekanntes Kürzel; ` +
        `Voreinstellung bleibt ${DEFAULT_TRANSLATION}.`
    );
    return DEFAULT_TRANSLATION;
  }
  if (!availableTranslations.has(code)) {
    console.error(
      `BIBLE_DEFAULT_TRANSLATION="${gewuenscht}" ist in dieser Datenbank nicht ` +
        `geladen; Voreinstellung bleibt ${DEFAULT_TRANSLATION}.`
    );
    return DEFAULT_TRANSLATION;
  }
  return code;
})();


// --- Buchauflösung und „nicht gefunden"-Meldungen (alle Werkzeuge) ---------
export function resolveBook(book: string): number | null {
  // NFC, weil Namen aus Dateinamen und PDF-Kopien zerlegte Umlaute tragen: „Röm"
  // wurde sonst abgewiesen, mit dem Vorschlag „Römer" (gemessen 24.12.2026).
  const normalized = book.normalize("NFC").trim().toLowerCase();
  if (normalized === "") return null;

  // Zuerst den genauen Alias versuchen
  const aliasResult = stmtAlias.get(normalized);
  if (aliasResult) return aliasResult.book_id;

  // Dann über die vollen Buchnamen, nur am Anfang eines Wortes: „Bar" (Baruch)
  // steckt in „Offen-bar-ung", „Ga" in „Hag-ga-i", und beide kamen als Wortlaut
  // des falschen Buchs zurück (gemessen 24.12.2026).
  const nameResult = stmtBookByName.get(escapeLike(normalized));
  if (nameResult) return nameResult.book_id;

  return null;
}

/**
 * Der Satz zu einem Namen, der auf mehrere Bücher passt, oder null. `resolveBook`
 * nimmt dann das erste („Korinther" den ersten Korintherbrief, „Jo" Josua), und
 * ohne den Satz verrät das nur `reference`. Ein Alias und ein voller Buchname
 * sind eindeutig.
 */
export function mehrdeutigesBuch(book: string, bookId: number): string | null {
  const name = book.normalize("NFC").trim().toLowerCase();
  if (stmtAlias.get(name)) return null;
  const passend = stmtBooksByName.all(escapeLike(name)).map((r) => r.name);
  if (passend.length < 2 || passend.some((n) => n.toLowerCase() === name)) return null;
  return (
    `"${book.trim()}" passt auf ${passend.length} Bücher (${passend.join(", ")}); gelesen wurde ` +
    `${getBookDisplayName(bookId)}. Ist ein anderes gemeint, dessen vollen Namen angeben.`
  );
}

/** Setzt einen Satz an den Anfang von `hinweis`; ohne Satz bleibt die Antwort, wie sie ist. */
export function mitHinweisVorn(antwort: Record<string, unknown>, satz: string | null): Record<string, unknown> {
  if (satz === null) return antwort;
  const bisher = antwort["hinweis"];
  return { ...antwort, hinweis: typeof bisher === "string" ? `${satz} ${bisher}` : satz };
}

export function getBookDisplayName(bookId: number): string {
  const result = stmtBookName.get(bookId);
  return result?.name ?? `Buch ${bookId}`;
}

/**
 * Die deutsche Kurzform je Buch, in der Schreibung der deutschsprachigen
 * Bibelarbeit. Im Code und nicht in `books`, weil sie eine Setzung dieses
 * Servers ist und keine Angabe der Quelle; die Wahl der Norm steht in
 * `docs/ENTSCHEIDUNGEN.md`.
 *
 * **Jede der 66 ist zugleich ein Alias**, die Stellenangabe geht also wieder als
 * `book` hinein (der Testfall in `tests/golden/lookup.ts` hält es fest). Deshalb
 * `1Thess`: `1Thes` führt die Registry nicht, und die unscharfe Suche schlug
 * darauf „Hesekiel" vor (06.08.2026). Wer eine Kurzform ändert, prüft den Alias
 * im selben Zug.
 */
const BUCH_KUERZEL: Readonly<Record<number, string>> = {
  1: "1Mo", 2: "2Mo", 3: "3Mo", 4: "4Mo", 5: "5Mo", 6: "Jos", 7: "Ri", 8: "Rut",
  9: "1Sam", 10: "2Sam", 11: "1Kön", 12: "2Kön", 13: "1Chr", 14: "2Chr", 15: "Esr",
  16: "Neh", 17: "Est", 18: "Hi", 19: "Ps", 20: "Spr", 21: "Pred", 22: "Hld",
  23: "Jes", 24: "Jer", 25: "Kla", 26: "Hes", 27: "Dan", 28: "Hos", 29: "Joel",
  30: "Am", 31: "Obd", 32: "Jona", 33: "Mi", 34: "Nah", 35: "Hab", 36: "Zef",
  37: "Hag", 38: "Sach", 39: "Mal",
  40: "Mt", 41: "Mk", 42: "Lk", 43: "Joh", 44: "Apg", 45: "Röm", 46: "1Kor",
  47: "2Kor", 48: "Gal", 49: "Eph", 50: "Phil", 51: "Kol", 52: "1Thess",
  53: "2Thess", 54: "1Tim", 55: "2Tim", 56: "Tit", 57: "Phlm", 58: "Hebr",
  59: "Jak", 60: "1Petr", 61: "2Petr", 62: "1Joh", 63: "2Joh", 64: "3Joh",
  65: "Jud", 66: "Offb",
};

/** Für den Testfall, der die Kurzformen gegen die Aliase hält. */
export const BUCH_KUERZEL_LISTE: ReadonlyArray<readonly [number, string]> = Object.entries(
  BUCH_KUERZEL
).map(([id, kurz]) => [Number(id), kurz] as const);

/**
 * Die Stellenangabe einer Antwort, in beiden Formen.
 *
 * `reference` trägt den Buchnamen der Datenbank („Psalter", „2 Korinther") und
 * ist damit keine Zitierform; `kurzref` ist die Kopiervorlage. Beide entstehen
 * hier, aus einem einmal gebildeten Versteil, damit sie nicht auseinanderlaufen.
 * Der gemessene Anlass steht in `docs/ENTSCHEIDUNGEN.md`.
 */
export function stellenangabe(
  bookId: number,
  chapter: number,
  verseTeil: string | number
): { reference: string; kurzref: string } {
  const kurz = BUCH_KUERZEL[bookId] ?? getBookDisplayName(bookId);
  return {
    reference: `${getBookDisplayName(bookId)} ${chapter},${verseTeil}`,
    kurzref: `${kurz} ${chapter},${verseTeil}`,
  };
}

let aliasCache: Array<{ alias: string; book_id: number }> | null = null;

// Deuterokanonische und apokryphe Bücher, damit ein Fehlgriff darauf genau
// beantwortet und nicht geraten wird. Ohne diese Liste kam „Sirach" auf eine
// Editierdistanz von 2 gegen den Alias „sach" und zurück als „Meinten Sie
// Sacharja?", eine falsche Antwort im Gewand einer Hilfe (25.07.2026).
// „zusatz" allein ist zu weit gefasst: Es verschluckte „Hesekiel-Zusatz", das gar
// kein apokryphes Buch ist (für Hesekiel gibt es keines) und dem der Vorschlag
// des nächstliegenden Buches besser dient. Es zählen nur die tatsächlichen Titel.
// „weisheit" steht mit Wortgrenze am Ende: Der bloße Titel ist gebräuchlich und
// wurde bis zum 06.08.2026 nicht erkannt, obwohl die Meldung ihn selbst
// aufzählt; „weisheit salomos" allein griff nur bei der langen Form. Die Grenze
// hält „Weisheitssprüche" draußen, das aus demselben Grund wie „zusatz" nicht
// hierher gehört. Die Kürzel gelten nur als ganzer Name, und die Ziffer von
// „3. Esra" steht voran: „Esra 3" ist das kanonische Buch mit dem Kapitel im
// falschen Feld (24.12.2026).
const APOKRYPHEN =
  /\b(tobit|tobias|judit|sirach|ecclesiasticus|weisheit\b|baruch|makkab|manasse|[34]\s*\.?\s*esra?\b|susanna|bel und|asarja|zus(a|ä)tze?\s+zu\s+(daniel|est(h)?er))|^\s*([1-4]\s*\.?\s*)?(tob|jdt|makk|weish|sir|bar)\.?\s*$/i;

/** Levenshtein-Distanz, gedeckelt: Nur kleine Distanzen sind hier von Belang. */
function editDistance(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 2) return 99;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(
        prev[j]! + 1,
        cur[j - 1]! + 1,
        prev[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1)
      );
    }
    prev = cur;
  }
  return prev[b.length]!;
}

/**
 * Das nächstliegende bekannte Buch zu einem nicht aufgelösten Namen, oder null.
 *
 * Zwei Fälle kommen in der Praxis vor: ein bekanntes Buch mit einem Zusatz
 * daran („Hesekiel-Zusatz" → Hesekiel) und ein schlichter Tippfehler
 * („Hesekil"). Der erste ist eine Enthaltensein-Prüfung, der zweite eine
 * Editierdistanz von höchstens 2. Nur vorschlagen, niemals dorthin auflösen,
 * sonst beantwortet die Antwort still ein anderes Buch als das erfragte.
 */
function suggestBook(book: string): string | null {
  const q = book.normalize("NFC").trim().toLowerCase();
  if (q.length < 3) return null;
  aliasCache ??= db.query("SELECT alias, book_id FROM aliases").all() as Array<{
    alias: string;
    book_id: number;
  }>;

  let best: { alias: string; book_id: number; score: number } | null = null;
  for (const row of aliasCache) {
    if (row.alias.length < 3) continue;
    let score: number;
    // Nur am Wortanfang: „hes" steckt in „1 thess", und Thessalonicher bekam
    // Hesekiel vorgeschlagen (24.12.2026).
    if (` ${q}`.replace(/[^\p{L}\p{N}]/gu, " ").includes(` ${row.alias}`)) {
      score = 100 - row.alias.length; // der längste enthaltene Alias gewinnt
    } else {
      // Eine Distanz von 2 sagt nur bei längeren Namen etwas: Bei einem Alias aus
      // vier Buchstaben setzt sie fast alles mit fast allem in Beziehung.
      const d = editDistance(q, row.alias);
      const erlaubt = d <= 1 || (d === 2 && Math.min(q.length, row.alias.length) >= 6);
      if (!erlaubt) continue;
      score = 200 + d;
    }
    if (best === null || score < best.score) {
      best = { alias: row.alias, book_id: row.book_id, score };
    }
  }
  return best === null ? null : getBookDisplayName(best.book_id);
}

/**
 * Der einheitliche Wortlaut für „Buch nicht gefunden": nennt das nächstliegende
 * bekannte Buch, sofern es eines gibt, und benennt den Umfang des Kanons. Ohne
 * den Hinweis auf den Umfang sieht ein Fehlgriff auf „Sirach" nach einem
 * Tippfehler aus statt nach einem Buch, das diese Datenbank nicht führt (66
 * Bücher, protestantischer Kanon); aus „nicht gefunden" allein kann der Aufrufer
 * die beiden nicht unterscheiden.
 *
 * Meldung und Verpackung sind getrennt, weil derselbe Fehlgriff den Aufrufer
 * über zwei Kanäle erreicht: Werkzeuge liefern ihn als Ergebnis mit `isError`,
 * Ressourcen haben keinen solchen Kanal und müssen werfen. Ein Wortlaut, zwei
 * Umschläge; eine zweite Formulierung liefe weg, wie es die Grenzmeldungen schon
 * getan haben (25.07.2026).
 */
export function bookNotFoundMessage(book: string): string {
  if (APOKRYPHEN.test(book)) {
    return (
      `"${book}" gehört zu den apokryphen/deuterokanonischen Schriften. Diese ` +
      "Datenbank enthält ausschließlich die 66 Bücher des protestantischen Kanons: " +
      "Sirach, Tobit, Judit, Weisheit, Baruch, die Makkabäerbücher und die Zusätze zu " +
      "Daniel und Ester sind nicht enthalten. Kein Tippfehler und kein ähnlich " +
      "klingendes Buch des Kanons meinen."
    );
  }
  // Mit der Aussage beginnen, nicht mit "Error:". Der Apokryphen-Zweig oben
  // eröffnet mit einer Tatsache und wird wiedergegeben; dieser Zweig eröffnete
  // mit "Error: Book … not found" und wurde als gescheiterter Aufruf verworfen,
  // samt Vorschlag (25.07.2026, „Hesekiel-Zusatz"). Dieselbe Lehre wie bei
  // `quellenkonflikte`.
  const nahe = suggestBook(book);
  return (
    `"${book}" ist kein Buch dieser Bibel-Datenbank.` +
    (nahe !== null
      ? ` Am nächsten kommt "${nahe}". Falls das gemeint war, damit erneut abfragen.`
      : "") +
    " Diese Datenbank enthält die 66 Bücher des protestantischen Kanons; apokryphe/" +
    "deuterokanonische Schriften fehlen. Erwartet wird der deutsche Buchname " +
    '(z. B. "Jesaja", "1. Mose", "Römer") oder eine Abkürzung (z. B. "Jes", "1Mo", "Röm").'
  );
}

export function bookNotFound(book: string): ReturnType<typeof errorResult> {
  return errorResult(bookNotFoundMessage(book), "buch");
}

// Grenzen der Stellenangabe. Gemeinsam gehalten, damit die Grenze und die
// Meldung, die sie nennt, nicht auseinanderlaufen können: Drei Handler wiesen
// `verse=999` mit "must be a positive integer" zurück, einer Bedingung, die die
// Eingabe erfüllt (25.07.2026).
export const MAX_CHAPTER = 150; // Die Psalmen haben die meisten Kapitel (150)
export const MAX_VERSE = 200; // Das längste Kapitel (Psalm 119) hat 176 Verse
export const MAX_VERSE_PARTS = 30; // kommagetrennte Segmente in `verses`
export const MAX_BOOK_LENGTH = 50; // der längste deutsche Buchname hat rund 20 Zeichen
export const MAX_LEMMA_LENGTH = 50; // eigenes Feld, eigene Grenze, nicht die des Buchnamens
export const MAX_QUERY_LENGTH = 100; // Suchausdruck, ebenfalls ein eigenes Feld

// Abgeleitet, nicht gewählt: Die längste gültige `verses`-Zeichenkette besteht
// aus MAX_VERSE_PARTS Segmenten der Form "176-176" samt den Kommata dazwischen.
// Hier stand einmal eine freihändig gesetzte 200, die zufällig mit MAX_VERSE
// zusammenfiel und in gültige Eingabe schnitt: 30 Segmente "100-176" (239
// Zeichen, jede Zahl gültig) wurden abgewiesen (26.07.2026). Zu beachten ist,
// dass diese Grenze nie allein verletzt sein kann; jede längere Zeichenkette
// bricht zwangsläufig auch die Segment- oder die Wertgrenze. Sie steht da, damit
// eine übergroße Eingabe schon vor dem ersten split abgewiesen wird, und nicht
// als eigene Regel. Einen Testfall für sie allein gibt es nicht und kann es
// nicht geben.
const MAX_VERSE_PART_LENGTH = 2 * String(MAX_VERSE).length + 1; // Form "176-176"
export const MAX_VERSES_LENGTH =
  MAX_VERSE_PARTS * MAX_VERSE_PART_LENGTH + (MAX_VERSE_PARTS - 1);

export const chapterOutOfRange = `Error: 'chapter' must be an integer between 1 and ${MAX_CHAPTER}`;
export const verseOutOfRange = `Error: 'verse' must be an integer between 1 and ${MAX_VERSE}`;
export const verseKeineSpanne = `Error: this tool takes exactly one verse; pass a single number in 'verse', not a range or list`;

/**
 * Der eine Vers eines Einzelvers-Werkzeugs.
 *
 * `bible_lookup` nennt sein Argument `verses`, die drei Werkzeuge für einen
 * einzelnen Vers nennen es `verse`. Ein Modell, das beide nacheinander benutzt,
 * verwechselt sie: In einer Prüfreihe gingen zwei von fünf Aufrufen daran
 * verloren (02.09.2026). Deshalb wird `verses` angenommen, wenn `verse` fehlt
 * und dort genau eine Zahl steht; das eigene Argument geht vor. Eine Spanne
 * oder Liste bekommt ihre eigene Meldung statt „must be an integer", denn der
 * Wert ist lesbar, nur passt er nicht zu diesem Werkzeug.
 */
export function einzelVers(args: { verse?: unknown; verses?: unknown }): { verse: number } | { error: string } {
  const eigenes = args.verse !== undefined && args.verse !== null && args.verse !== "";
  const roh = eigenes ? args.verse : args.verses;
  const verse = toInt(roh);
  if (verse === null) {
    const spanne = !eigenes && typeof roh === "string" && /^\s*\d+\s*[-,]/.test(roh);
    return { error: spanne ? verseKeineSpanne : verseOutOfRange };
  }
  if (verse < 1 || verse > MAX_VERSE) return { error: verseOutOfRange };
  return { verse };
}
export const bookTooLong = `Error: 'book' must be at most ${MAX_BOOK_LENGTH} characters (e.g. 'Jesaja', '1. Mose', 'Römer')`;
// Anwesenheit und Typ sind zwei Bedingungen, also zwei Meldungen. Gefaltet
// (`!book || typeof book !== "string"`) antworteten vier Werkzeuge auf
// `{"book": 123}` mit "'book' is required", obwohl `book` gesetzt war; der
// Aufrufer sucht dann nach einem fehlenden Feld statt nach einem falschen Typ
// (gemessen 02.08.2026, behoben 05.08.2026). Die "is required"-Meldung bleibt
// beim Werkzeug, weil sie dessen eigene Beispiele trägt: `bible_compare` nennt
// nur neutestamentliche, denn fürs AT weist es ohnehin ab. Diese hier trägt
// keine, sie benennt die Bedingung.
const bookNotAString = `Error: 'book' must be a string with the German book name`;
export const queryNotAString = `Error: 'query' must be a string`;
export const queryTooLong = `Error: 'query' must be at most ${MAX_QUERY_LENGTH} characters`;
// Eine Meldung je Bedingung. Eine einzige Sammelmeldung nannte die Form von
// `verses`, und die Form war genau in dem Fall in Ordnung, der an die Grenze
// stieß.
export const versesNotAString = `Error: 'verses' must be a string like "4", "16-17" or "1-3,7"`;
export const versesTooLong = `Error: 'verses' must be at most ${MAX_VERSES_LENGTH} characters`;
export const versesTooManyParts = `Error: 'verses' must list at most ${MAX_VERSE_PARTS} comma-separated segments`;
export const versesOutOfBounds = `Error: every verse number in 'verses' must be between 1 and ${MAX_VERSE}`;
/** Ein Segment, das keine Versangabe ist. Eigene Meldung, weil die Bedingung
 *  eine eigene ist: „16,abc" wurde bis zum 06.08.2026 als Johannes 3,16
 *  beantwortet, ohne Hinweis und ohne Fehler, und „abc" allein bekam „No verses
 *  found … Check chapter and verse numbers", also eine Bedingung, die gar nicht
 *  geprüft worden war. Dasselbe Muster wie bei „1-500,2" am 26.07.2026, nur eine
 *  Eingabeklasse weiter: Die Wertprüfung greift auf `\d+` und sieht ein Segment
 *  ohne Ziffern nicht. */
export const versesNotParsable = `Error: each segment in 'verses' must be a verse number or a range, like "4", "16-17" or "1-3,7"`;
/** Ein Segment ist genau eine Zahl oder genau eine Spanne aus zwei Zahlen. */
const VERSE_PART_RE = /^\d+(-\d+)?$/;
/** Das erste Segment, das keine Versangabe ist; sonst null. */
export function unparsableVersePart(versesStr: string): string | null {
  for (const teil of versesStr.split(",")) {
    const t = teil.trim();
    if (!VERSE_PART_RE.test(t)) return t;
  }
  return null;
}
/** Eine Spanne, deren erste Zahl größer ist als die zweite. Eigene Bedingung,
 *  eigene Meldung: „10-5" besteht die Formprüfung und die Wertprüfung, und
 *  `parseVerses` ließ sie bis zum 02.09.2026 stillschweigend fallen. „10-5"
 *  allein bekam dadurch „No verses found", „10-5,1" dagegen Vers 1 ohne jeden
 *  Hinweis: dieselbe Eingabeklasse, zwei Antworten, entschieden durch ein
 *  Komma (gemessen 02.09.2026). Werkzeug und Ressource prüfen beide hier. */
export const versesReversedRange = `Error: in a range like "10-5" in 'verses' the first number must not be greater than the second`;
/** Die erste umgekehrte Spanne; sonst null. Setzt die Formprüfung voraus. */
export function reversedVerseRange(versesStr: string): string | null {
  for (const teil of versesStr.split(",")) {
    const m = /^(\d+)-(\d+)$/.exec(teil.trim());
    if (m && parseInt(m[1]!, 10) > parseInt(m[2]!, 10)) return teil.trim();
  }
  return null;
}

/**
 * Prüft ein `book`-Argument in drei Schritten und gibt den geprüften Namen
 * zurück, oder eine Meldung, die der Aufrufer zurückgibt. Gestalt wie
 * `requireTranslation`.
 *
 * Diese drei Bedingungen liegen hier, weil ihre Faltung der einzige Fehler
 * dieses Repositories ist, der zweimal auftrat und beide Male mehrfach
 * geschrieben werden musste: Am 26.07.2026 wurde die Länge aus
 * `!book || typeof book !== "string" || book.length > 50` gezogen, in fünf
 * Werkzeugen, und die Typprüfung blieb gefaltet stehen; am 05.08.2026 wurde sie
 * nachgezogen, wieder in fünf Werkzeugen, zehn Tage später. Vier der fünf
 * Änderungen waren beide Male zeichengleich (gemessen an den Commits 44d282c
 * und 7bb3872). Ab hier ist es eine Änderung statt vier.
 *
 * Die Reihenfolge ist Teil der Zusage und keine Bequemlichkeit: Anwesenheit,
 * dann Typ, dann Länge, damit jede Meldung die tatsächlich verletzte Bedingung
 * nennt. Die Anwesenheitsprüfung fragt ausdrücklich auf `undefined`/`null`/`""`
 * ab und nicht auf `!book`: `0` und `false` sind gesetzte Werte vom falschen
 * Typ, und sie sollen das auch hören.
 *
 * `bookRequiredMessage` bleibt Sache des Werkzeugs, denn sie trägt dessen eigene
 * Beispiele: `bible_compare` nennt nur neutestamentliche Bücher, weil es
 * alttestamentliche ohnehin abweist. Eine gemeinsame Konstante böte dort ein
 * Beispiel an, das das Werkzeug zurückweist.
 *
 * Nicht mit aufgenommen sind Kapitel- und Versprüfung, obwohl sie im selben
 * Block stehen: Sie sind je eine Bedingung mit je einer Meldung, ihre Grenze und
 * ihr Text liegen seit dem 26.07.2026 in gemeinsamen Konstanten, und der
 * Ressourcen-Pfad hält sie aus demselben Grund einzeln (siehe
 * `requireBookLength` und `segmentChapter` in `server.ts`, deren Kopfkommentar
 * begründet, warum dort nichts zusammengelegt wird).
 */
export function requireBookName(
  book: unknown,
  bookRequiredMessage: string
): { book: string } | { error: string } {
  // Nur Leerraum heißt fehlend: `" "` traf in der unscharfen Suche jeden Namen
  // mit einem Leerzeichen und lieferte 1. Mose (gemessen 24.12.2026).
  if (book === undefined || book === null || (typeof book === "string" && book.trim() === "")) {
    return { error: bookRequiredMessage };
  }
  if (typeof book !== "string") {
    return { error: bookNotAString };
  }
  if (book.length > MAX_BOOK_LENGTH) {
    return { error: bookTooLong };
  }
  return { book };
}

/**
 * Alle Striche, die als Bis-Strich gemeint sein können, als Bindestrich: U+2010
 * bis U+2015 und das Minuszeichen. „16–18" ist die deutsche Schreibweise und
 * wurde in `verses` abgewiesen, während `stelle` sie annahm (24.12.2026).
 */
export function mitBindestrich(angabe: string): string {
  return angabe.replace(/[\u2010-\u2015\u2212]/g, "-");
}

/**
 * Die Prüfkette einer Versangabe wie in `bible_lookup`: Typ, Länge, Zahl der
 * Segmente, Form, Spanne, Wert, in dieser Reihenfolge und je mit eigener
 * Meldung. Bis 0.6.34 stand sie im Handler von `bible_lookup`; seit drei
 * Werkzeuge dieselbe Angabe annehmen, steht sie hier, damit dieselbe Eingabe
 * überall dieselbe Antwort bekommt.
 *
 * Die billigste Prüfung zuerst. Form vor Wert: Ein Segment ohne Ziffern fällt
 * der Wertprüfung nicht auf (sie greift auf `\d+`), und `parseVerses` ließe es
 * stillschweigend fallen. Die umgekehrte Spanne („10-5") besteht Form und Wert
 * und fiel in `parseVerses` ebenso still weg. Die Wertprüfung steht vor beiden
 * Nachschlagepfaden, denn sie waren einmal uneins: Der Schnellpfad für eine
 * schlichte Spanne prüfte MAX_VERSE gar nicht („1-500" wurde wie gültige
 * Eingabe beantwortet), während der Weg über `parseVerses` das beanstandete
 * Segment fallen ließ („1-500,2" wurde mit Vers 2 allein beantwortet). Gleiche
 * Bedeutung, zwei Ergebnisse, entschieden durch ein Komma (gemessen
 * 26.07.2026). Die leere Angabe bleibt zulässig, sie meint das ganze Kapitel.
 */
export function pruefeVersliste(roh: unknown): { verses: string } | { error: string } {
  // Als Zeichenkette oder als einzelne Zahl annehmen (nachsichtig gegenüber
  // MCP-Clients).
  const verses =
    roh === undefined || roh === null
      ? ""
      : typeof roh === "string"
        ? mitBindestrich(roh)
        : typeof roh === "number" && Number.isInteger(roh)
          ? String(roh)
          : null;
  if (verses === null) return { error: versesNotAString };
  if (verses.length > MAX_VERSES_LENGTH) return { error: versesTooLong };
  if (verses.split(",").length > MAX_VERSE_PARTS) return { error: versesTooManyParts };
  if (verses !== "" && unparsableVersePart(verses) !== null) return { error: versesNotParsable };
  if (verses !== "" && reversedVerseRange(verses) !== null) return { error: versesReversedRange };
  if (
    [...verses.matchAll(/\d+/g)].some(([n]) => {
      const value = parseInt(n, 10);
      return value < 1 || value > MAX_VERSE;
    })
  ) {
    return { error: versesOutOfBounds };
  }
  return { verses };
}

/** Eine geprüfte Stellenangabe: aufgelöst, aber noch nicht nachgeschlagen. `book`
 *  ist die Schreibweise des Aufrufers, `verses` die normalisierte Angabe; beide
 *  gehen in die Meldung „No verses found", die damit bleibt, was sie war. */
export interface GepruefteStelle {
  readonly book: string;
  readonly bookId: number;
  readonly chapter: number;
  readonly verses: string;
  readonly code: TranslationCode;
  /** Der Satz aus `mehrdeutigesBuch`, sonst null. */
  readonly buchHinweis: string | null;
}

/**
 * Prüft die Argumente einer Stelle für `bible_lookup` und `bible_lookup_many`.
 *
 * Die Reihenfolge ist Schnittstelle, weil sie entscheidet, welche Meldung ein
 * Aufruf mit zwei Fehlern bekommt: Buchname (Anwesenheit, Typ, Länge), Kapitel,
 * Versangabe, Buchauflösung, Übersetzung. Fehlt `verses`, gilt ersatzweise
 * `verse`: So heißt das Argument bei den drei Einzelvers-Werkzeugen, und wer
 * von dort kommt, bekäme sonst das ganze Kapitel statt des einen Verses, ohne
 * jede Meldung (siehe `einzelVers` für die Gegenrichtung).
 */
export function pruefeStelle(
  args: {
    book?: unknown;
    chapter?: unknown;
    verses?: unknown;
    verse?: unknown;
    translation?: unknown;
  },
  bookRequiredMessage: string
): GepruefteStelle | { error: string; klasse: FehlerKlasse } {
  const geprueft = requireBookName(args.book, bookRequiredMessage);
  if ("error" in geprueft) return { error: geprueft.error, klasse: "eingabe" };
  const { book } = geprueft;

  const chapter = toInt(args.chapter);
  if (chapter === null || chapter < 1 || chapter > MAX_CHAPTER) {
    return { error: chapterOutOfRange, klasse: "eingabe" };
  }

  const versliste = pruefeVersliste(
    args.verses === undefined || args.verses === null || args.verses === "" ? args.verse : args.verses
  );
  if ("error" in versliste) return { error: versliste.error, klasse: "eingabe" };

  const bookId = resolveBook(book);
  if (bookId === null) return { error: bookNotFoundMessage(book), klasse: "buch" };

  // Streng: unbekannte oder nicht geladene Kürzel sind Fehler.
  const resolved = requireTranslation(args.translation);
  if ("error" in resolved) return resolved;

  return {
    book,
    bookId,
    chapter,
    verses: versliste.verses,
    code: resolved.code,
    buchHinweis: mehrdeutigesBuch(book, bookId),
  };
}

/** Die Meldung für eine Stellenangabe, die auf keinen Vers führt. Von
 *  `bible_lookup` und `bible_lookup_many` wortgleich gebraucht. */
export function keineVerseGefunden(stelle: GepruefteStelle): string {
  return (
    `No verses found for ${stelle.book} ${stelle.chapter}` +
    `${stelle.verses ? "," + stelle.verses : ""}. Check chapter and verse numbers.`
  );
}

// --- Verse holen, Stellenangaben formen, Versnutzlast bauen ----------------
/**
 * Liest eine Versangabe wie "4", "16-17", "1,3,5", "1-3,7" und liefert die
 * einzelnen Versnummern als Feld.
 */
export function parseVerses(versesStr: string): number[] {
  const verses: number[] = [];
  // Nur zweite Linie: Der Handler weist eine zu lange Liste mit einer Meldung
  // zurück, bevor sie hier ankommt. Dieses slice war einmal die meldende Schicht
  // und sagte nichts: „1,2,…,35" auf Ps 119 kam als Verse 1-30 zurück, isError
  // false, ohne Hinweis, und die Antwort sah vollständig aus (gemessen
  // 26.07.2026).
  const parts = versesStr.split(",").map((p) => p.trim()).slice(0, MAX_VERSE_PARTS);

  for (const part of parts) {
    if (part.includes("-")) {
      const [startStr, endStr] = part.split("-");
      const start = parseInt(startStr ?? "", 10);
      const end = parseInt(endStr ?? "", 10);
      if (!isNaN(start) && !isNaN(end) && start >= 1 && end >= 1 && start <= end && end <= MAX_VERSE) {
        for (let v = start; v <= end; v++) {
          verses.push(v);
        }
      }
    } else {
      const v = parseInt(part, 10);
      if (!isNaN(v) && v >= 1 && v <= MAX_VERSE) {
        verses.push(v);
      }
    }
  }

  // Doppelte entfernen und aufsteigend sortieren, damit der gelieferte Text zur
  // kanonischen Reihenfolge der formatierten Stellenangabe passt ("5,3,3" →
  // Verse 3 und 5, je einmal).
  return [...new Set(verses)].sort((a, b) => a - b);
}

export function lookupVerses(
  translation: TranslationCode,
  bookId: number,
  chapter: number,
  versesStr: string
): ReadonlyArray<{ verse: number; text: string }> {
  // Ohne bestimmte Verse das ganze Kapitel liefern
  if (!versesStr || versesStr.trim() === "") {
    return stmtVerses.all(translation, bookId, chapter);
  }

  // Bei einer schlichten Spanne (etwa "3-7") die Bereichsabfrage nehmen, sie ist
  // günstiger
  const rangeMatch = versesStr.trim().match(/^(\d+)-(\d+)$/);
  if (rangeMatch) {
    const start = parseInt(rangeMatch[1]!, 10);
    const end = parseInt(rangeMatch[2]!, 10);
    return stmtVerseRange.all(translation, bookId, chapter, start, end);
  }

  // Zusammengesetzte Versangaben zerlegen und einzeln abfragen
  const verseNums = parseVerses(versesStr);
  const results: Array<{ verse: number; text: string }> = [];
  for (const v of verseNums) {
    const row = stmtVerse.get(translation, bookId, chapter, v);
    if (row) {
      results.push(row);
    }
  }
  return results;
}

/**
 * Formt Versnummern zu einer knappen Stellenangabe.
 * [1,2,3,5,7,8,9] → "1-3.5.7-9"
 */
export function formatVerseReference(verses: number[]): string {
  if (verses.length === 0) return "";
  if (verses.length === 1) return String(verses[0]);

  const sorted = [...verses].sort((a, b) => a - b);
  const ranges: string[] = [];
  let rangeStart = sorted[0]!;
  let rangePrev = sorted[0]!;

  for (let i = 1; i < sorted.length; i++) {
    const current = sorted[i]!;
    if (current === rangePrev + 1) {
      rangePrev = current;
    } else {
      ranges.push(rangeStart === rangePrev ? String(rangeStart) : `${rangeStart}-${rangePrev}`);
      rangeStart = current;
      rangePrev = current;
    }
  }
  ranges.push(rangeStart === rangePrev ? String(rangeStart) : `${rangeStart}-${rangePrev}`);

  return ranges.join(".");
}

/**
 * Löst ein `translation`-Argument zu einem geladenen Übersetzungskürzel auf,
 * oder zu einer Meldung, die der Aufrufer zurückgibt.
 *
 * Beide Meldungen nennen ausschließlich **geladene** Ausgaben. Die Registry
 * kennt auch solche, deren Quelldateien nur beim Betreiber liegen
 * (`quelle: "lokal"`); wer sie hier aufzählte, böte an einem authlosen Endpunkt
 * einen Wert an, den dieser Server nicht liefern kann, und nennte die Ausgabe
 * obendrein dort, wo sie nichts zu suchen hat.
 *
 * Der Reparaturhinweis hängt aus demselben Grund an `quelle`: „bun run download"
 * ist ein Weg für eine Ausgabe von bolls.life und für keine andere. Eine
 * Aufforderung, die der Aufrufer nicht befolgen kann, ist keine Hilfe, sondern
 * eine Einladung zur Wiederholung (Hausregel „Fehlermeldungen brauchen einen
 * Ausweg", und im HTTP-Modus sitzt am anderen Ende nicht der Betreiber).
 */
export function requireTranslation(
  input: unknown
): { code: TranslationCode } | { error: string; klasse: FehlerKlasse } {
  const geladen = (Object.keys(TRANSLATIONS) as TranslationCode[]).filter((c) =>
    availableTranslations.has(c)
  );
  const code = resolveTranslation(input, EFFECTIVE_DEFAULT_TRANSLATION);
  if (code === null) {
    return {
      error:
        `Error: Unknown translation "${eingabeZitat(input)}". Allowed: ` +
        (geladen.map((c) => `"${c}" (${TRANSLATIONS[c].name})`).join(", ") || "none loaded") +
        ".",
      klasse: "ausgabe",
    };
  }
  if (!availableTranslations.has(code)) {
    const ausweg =
      TRANSLATIONS[code].quelle === "bolls"
        ? `Bitte 'bun run download ${code}' ausführen. `
        : `Ihre Quelldateien werden nicht mitgeliefert, das lässt sich hier nicht nachholen. `;
    return {
      error:
        `Übersetzung "${code}" ist auf diesem Server nicht geladen. ` +
        ausweg +
        `Geladen: ${geladen.join(", ") || "keine"}.`,
      klasse: "bestand",
    };
  }
  return { code };
}

/**
 * Die Fußnoten der Ausgabe zu den gelieferten Versen, in Quellreihenfolge.
 *
 * Das Feld heißt `fussnoten` und nicht `hinweis`, weil die beiden verschiedene
 * Sprecher haben: `hinweis` sagt der Server, eine Fußnote sagt die Ausgabe. Sie
 * trägt deshalb die Stellenangabe mit, die im Druck bei ihr steht (`stelle`,
 * etwa „3,16"), statt dass der Server sie neu formulierte.
 *
 * Nur eine der geführten Ausgaben hat einen Apparat, und sie hat ihn an 1134
 * ihrer 31 171 Verse (rund 3,6 %). Das Feld fehlt also im Regelfall, und genau
 * deshalb steht es nicht in `required`.
 */
function verseNotes(
  code: TranslationCode,
  bookId: number,
  chapter: number,
  verses: ReadonlySet<number>
): Array<{ vers: number; stelle: string; text: string }> {
  if (stmtVerseNotes === null) return [];
  return stmtVerseNotes
    .all(code, bookId, chapter)
    .filter((r) => verses.has(r.verse))
    .map((r) => ({ vers: r.verse, stelle: r.ref, text: r.text }));
}

/**
 * Der Satz zur Verszählung, oder null, wenn alle geführten Ausgaben dieses
 * Kapitel gleich zählen. Zählen sie verschieden, meint dieselbe Stellenangabe
 * je Ausgabe eine andere Textstelle, und die Antwort sagte das nicht: „3. Mose
 * 6,20" lieferte in Luther das Opfer Aarons, in Elberfelder den Vers, der in
 * Luther 6,27 steht (gemessen 06.08.2026, 140 der 1190 Kapitel betroffen).
 * Genannt wird die Länge je Ausgabe, nicht die Abbildung von Vers auf Vers:
 * Eine Zuordnungstabelle liegt hier nicht vor, und eine geschätzte wäre
 * schlimmer als keine. Messung und verworfene Alternativen stehen in
 * `docs/ENTSCHEIDUNGEN.md`.
 */
function zaehlungHinweis(
  code: TranslationCode,
  bookId: number,
  chapter: number
): string | null {
  const laengen = kapitelLaengen(bookId, chapter);
  if (laengen.length < 2) return null;
  const eigene = laengen.find((l) => l.translation === code)?.n;
  if (eigene === undefined) return null;
  const abweichend = laengen.filter((l) => l.n !== eigene);
  if (abweichend.length === 0) return null;

  const namen = abweichend
    // `?.name ?? l.translation`: Das Kürzel kommt aus der Datenbank, und ein
    // Kürzel ohne Registry-Eintrag ist vorgesehen (siehe bible_server_info);
    // ohne den Rückfall würfe die Zeile hier einen TypeError.
    .map((l) => `${TRANSLATIONS[l.translation as TranslationCode]?.name ?? l.translation} ${l.n}`)
    .sort()
    .join(", ");
  return (
    `Die geführten Ausgaben zählen dieses Kapitel verschieden: ` +
    `${TRANSLATIONS[code].name} hat hier ${eigene} Verse, ${namen}. ` +
    `Dieselbe Stellenangabe trifft deshalb je Ausgabe eine andere Textstelle. ` +
    `Wer über Ausgaben hinweg vergleicht, gleicht den Wortlaut ab, nicht die ` +
    `Versnummer.`
  );
}

/**
 * Der Satz zu angefragten Versen, die es in dieser Ausgabe nicht gibt, oder
 * null. Ohne ihn war „16-50" ein vollständiger Erfolg mit den Versen 16 bis 36,
 * und nur der Vergleich von `reference` mit der eigenen Anfrage zeigte die Lücke
 * (gemessen 24.12.2026). `bible_original` sagt es seit je.
 */
export function fehlendeVerseSatz(code: TranslationCode, fehlend: readonly number[]): string | null {
  if (fehlend.length === 0) return null;
  return (
    `${fehlend.length === 1 ? "Vers" : "Die Verse"} ${formatVerseReference([...fehlend])} führt diese ` +
    `Ausgabe (${TRANSLATIONS[code].name}) in diesem Kapitel nicht.`
  );
}

/** Die angefragten Versnummern, zu denen `gefunden` keinen Vers enthält. Ohne
 *  Versangabe ist das ganze Kapitel gemeint, dann fehlt nichts. */
export function fehlendeVerse(versesStr: string, gefunden: ReadonlyArray<{ verse: number }>): number[] {
  const da = new Set(gefunden.map((r) => r.verse));
  return parseVerses(versesStr).filter((v) => !da.has(v));
}

/** Sagt zu den Grundtextwerkzeugen, wessen Nummern dastehen. */
export const ZAEHLUNG_WLC =
  "Versangaben im Alten Testament folgen hier der Zählung der hebräischen Bibel; " +
  "deutsche Ausgaben zählen manche Kapitel anders.";

/**
 * Derselbe Vorbehalt für ein Kapitel, mit den Ausgaben, die es betrifft, oder
 * null, wenn alle geladenen es zählen wie der hebräische Text. Psalm 51,5 ist
 * hebräisch „ich erkenne meine Vergehen" und in Luther „in sündlichem Wesen
 * geboren"; wer beides nebeneinanderlegte, verglich zwei Verse (24.12.2026).
 */
function hebraeischeZaehlung(bookId: number, chapter: number): string | null {
  if (bookId > 39 || stmtWlcKapitelLaenge === null) return null;
  const hebr = stmtWlcKapitelLaenge.get(bookId, chapter)?.n ?? null;
  if (hebr === null) return null;
  const laengen = new Map(kapitelLaengen(bookId, chapter).map((l) => [l.translation, l.n]));
  const anders = [...availableTranslations]
    .filter((c) => laengen.get(c) !== hebr)
    .map((c) => TRANSLATIONS[c as TranslationCode]?.name ?? c)
    .sort();
  if (anders.length === 0) return null;
  return (
    `Die Versangabe folgt der Zählung der hebräischen Bibel. Anders zählen dieses Kapitel: ` +
    `${anders.join(", ")}; dort steht unter derselben Nummer womöglich ein anderer Vers.`
  );
}

/**
 * Der Satz zur Namensnennung, oder null bei einer Ausgabe, deren Lizenz keine
 * verlangt.
 *
 * Die Nennung selbst steht seit je in `quellen`, am Ende der Nutzlast neben
 * Lizenztexten und URLs, und das reicht nicht: Gemessen am 06.08.2026 hat ein
 * fremder Client ein Arbeitsdokument mit rund einem Dutzend Zitaten der
 * Schlachter 2000 erzeugt, ohne die geforderte Nennung mitzunehmen, obwohl sie
 * jeder einzelnen Antwort beilag. `quellen` liest sich als Herkunftsangabe,
 * nicht als Auflage; nichts in der Antwort sagte, dass sie mitgehen muss.
 *
 * Deshalb hier und nicht als weiteres Feld: Derselbe Client befolgte
 * durchgehend, was in `hinweis` stand, und übersah, was danebenstand. Der Satz
 * wiederholt die Nennung nicht, sondern verweist auf sie; sie ist bei der
 * Schlachter 1951 rund 180 Zeichen lang und stünde sonst zweimal in jeder
 * Antwort.
 *
 * Seit 0.6.34 ein Satz statt zweier: Er stand in 811 von 944 Antworten einer
 * Nutzungsreihe (gemessen 17.11.2026) und trug mit 142 Zeichen mehr als die
 * halbe Länge eines durchschnittlichen Verses. Geblieben ist die Handlung,
 * entfallen die Begründung; wer sie braucht, findet die Lizenz in `quellen`.
 */
export function nennungHinweis(code: TranslationCode): string | null {
  if (TRANSLATIONS[code].attribution === null) return null;
  return `Beim Übernehmen in ein Dokument die Nennung aus 'quellen' mitführen.`;
}

/**
 * Die Versnutzlast, die sich `bible_lookup` und die beiden Textressourcen
 * teilen. Liefert null, wenn die Stellenangabe auf gar keinen Vers führt; den
 * Fehlgriff formuliert der Aufrufer, denn nur er weiß, wie die Angabe
 * geschrieben war.
 *
 * `form` entscheidet, wie die Verse getragen werden, und das ist der eine
 * Unterschied zwischen den beiden Aufrufern. Das Werkzeug liefert seit je ein
 * einziges `text` mit eingeflochtenen Versnummern; eine Ressource trägt
 * stattdessen `verse_einzeln`, denn sie hängt an einem Gespräch und wird
 * zitiert, und eine zusammengesetzte Zeichenkette ist genau das, was in
 * `bible_crossrefs` an beiden Enden abgeschnitten wurde (25.07.2026,
 * Joh 11,25-26). Beides zu tragen kostete das 2,57-Fache (Psalm 119, Luther:
 * 13 562 → 34 876 Zeichen), `verse_einzeln` allein kostet das 1,58-Fache;
 * deshalb ersetzt es `text`, statt danebenzutreten. Im Werkzeug zählte der
 * Aufschlag doppelt, weil die Nutzlast auch als `structuredContent` reist, und
 * genau deshalb behält das Werkzeug die zusammengesetzte Zeichenkette.
 */
export function lookupPayload(
  code: TranslationCode,
  bookId: number,
  chapter: number,
  versesStr: string,
  form: "text" | "verse_einzeln"
): Record<string, unknown> | null {
  // Ein Abruf, eine Stelle: Vers- und Notenbudget entstehen hier und gelten
  // dieser einen Antwort. Mit einem frischen Budget kann `ohne_wortlaut` nicht
  // eintreten, die Grenze lässt immer mindestens einen Vers durch; der Zweig
  // fällt deshalb mit „nicht gefunden" zusammen.
  const budget = verseBudget(code);
  const notenBudget = verseBudget(code);
  const teile = lookupTeile(code, bookId, chapter, versesStr, budget, notenBudget);
  if (teile.art !== "geliefert") return null;

  const verse_einzeln = teile.verse;
  const hinweise = [
    verseMaxHinweis(budget, { art: "verse", gefunden: teile.gefunden }),
    noteMaxHinweis(notenBudget),
    fehlendeVerseSatz(code, teile.fehlend),
    teile.zaehlung,
    nennungHinweis(code),
    ...bracketHints(verse_einzeln.map((r) => r.text)),
  ].filter((h): h is string => h !== null);

  return {
    ...teile.stelle,
    translation: TRANSLATIONS[code].name,
    ...(form === "text" ? { text: versText(verse_einzeln) } : { verse_einzeln }),
    ...(hinweise.length > 0 ? { hinweis: hinweise.join(" ") } : {}),
    ...(teile.fussnoten.length > 0 ? { fussnoten: teile.fussnoten } : {}),
    ...gekuerztFeld(budget, { noten: notenBudget }),
    quellen: quellen(translationQuelle(code)),
  };
}

/** Die zusammengesetzte Zeichenkette des Werkzeugs: Versnummern eingeflochten,
 *  sobald es mehr als ein Vers ist. */
export function versText(verse: ReadonlyArray<{ verse: number; text: string }>): string {
  return verse.map((r) => (verse.length > 1 ? `${r.verse} ${r.text}` : r.text)).join(" ");
}

/**
 * Was das Nachschlagen einer Stelle ergibt, als Teile statt als fertige
 * Nutzlast, mit drei Ausgängen.
 *
 * Als Teile, weil zwei Aufrufer daraus Verschiedenes bauen: `lookupPayload`
 * eine Antwort je Stelle, `bible_lookup_many` eine Antwort über viele Stellen,
 * in der Hinweise, Kürzung und Quellen einmal oben stehen. Drei Ausgänge, weil
 * dort ein dritter dazukommt, den es bei einer einzelnen Stelle nicht gibt: Die
 * Stelle existiert, aber das Budget des Abrufs ist verbraucht. Das von „nicht
 * gefunden" zu trennen ist der Zweck; ein leerer Text mit Stellenangabe sähe
 * aus wie ein Vers ohne Wortlaut.
 *
 * Beide Budgets werden hereingereicht und nicht hier erzeugt, damit die Zusage
 * „höchstens `verseMax` Verse je Abruf" über alle Stellen eines Abrufs gilt.
 * Gekürzt wird vor allem, was aus dem Versbestand abgeleitet wird: So ziehen
 * Stellenangabe, Klammerhinweis und Fußnoten von selbst nach, statt dass drei
 * Stellen die Grenze noch einmal kennen müssten. Die Verse liegen aufsteigend
 * (alle drei Statements sortieren so), „die ersten" sind also die niedrigsten
 * Versnummern.
 *
 * Die Noten folgen dem gelieferten Versbestand, weil sie aus ihm abgeleitet
 * werden, und bekommen darüber hinaus ein eigenes Budget derselben Größe (sie
 * zählen wie Verse, die Grenze gilt für beides). Bei einer einzelnen Stelle
 * greift es mit dem heutigen Bestand nie: Ein Kapitel führt höchstens 15 Noten,
 * innerhalb der ersten 20 Verse höchstens 12, je Vers höchstens 3 (gemessen
 * 05.08.2026 über 1220 Noten).
 */
export type LookupTeile =
  | { readonly art: "nicht_gefunden" }
  | { readonly art: "ohne_wortlaut"; readonly gefunden: number }
  | {
      readonly art: "geliefert";
      readonly stelle: { reference: string; kurzref: string };
      readonly verse: ReadonlyArray<{ verse: number; text: string }>;
      /** Verse, auf die die Angabe führt; mehr als `verse.length`, wenn die
       *  Grenze gegriffen hat. */
      readonly gefunden: number;
      /** Angefragte Nummern ohne Vers in dieser Ausgabe, ermittelt vor dem
       *  Kürzen: Was die Grenze zurückhält, gibt es. */
      readonly fehlend: readonly number[];
      readonly fussnoten: Array<{ vers: number; stelle: string; text: string }>;
      /** Der Satz zur abweichenden Verszählung dieses Kapitels, oder null. */
      readonly zaehlung: string | null;
    };

export function lookupTeile(
  code: TranslationCode,
  bookId: number,
  chapter: number,
  versesStr: string,
  budget: VerseBudget,
  notenBudget: VerseBudget
): LookupTeile {
  const results = lookupVerses(code, bookId, chapter, versesStr);
  if (results.length === 0) return { art: "nicht_gefunden" };

  const gefunden = results.map((r) => ({ verse: r.verse, text: stripHtml(r.text) }));
  const verse = gefunden.slice(0, budget.nimm(gefunden.length));
  if (verse.length === 0) return { art: "ohne_wortlaut", gefunden: gefunden.length };

  const alleNoten = verseNotes(code, bookId, chapter, new Set(verse.map((r) => r.verse)));
  return {
    art: "geliefert",
    stelle: stellenangabe(bookId, chapter, formatVerseReference(verse.map((r) => r.verse))),
    verse,
    gefunden: gefunden.length,
    fehlend: fehlendeVerse(versesStr, gefunden),
    fussnoten: alleNoten.slice(0, notenBudget.nimm(alleNoten.length)),
    zaehlung: zaehlungHinweis(code, bookId, chapter),
  };
}

// --- Grundtext: Editionsrouting und Wortnutzlast ---------------------------
/** Die erlaubten NT-Werte mit Erklärung, die eine Liste hinter der Abweisung. */
const NT_TEXTTYP_ERLAUBT =
  '"byzantine" (Mehrheitstext, Standard), "sblgnt" (kritisch), "tr" (Textus Receptus)';
export const texttypUngueltigNt = (texttyp: unknown): string =>
  `Error: Unbekannter oder fürs NT ungültiger texttyp "${eingabeZitat(texttyp)}". Erlaubt fürs NT: ${NT_TEXTTYP_ERLAUBT}.`;
export const texttypNurNtHinweis = (texttyp: string): string =>
  `Der Texttyp "${texttyp}" gilt nur fürs NT; fürs AT wird der hebräische WLC verwendet.`;
export const texttypUnbekanntAtHinweis = (texttyp: string): string =>
  `Der Texttyp "${texttyp}" ist unbekannt; fürs AT wird ohnehin der hebräische WLC verwendet.`;

/**
 * Die Edition nach Testament, für bible_original und bible_concordance aus einer
 * Hand: AT ist immer `wlc`, NT braucht einen gültigen `texttyp`. Der zweite
 * Wert ist der fertige Satz über eine übergangene Angabe (nur im AT), sonst
 * null; die Aufrufer unterscheiden sich allein darin, wo sie ihn hinstellen.
 *
 * Bis zum 02.09.2026 lag das Routing zweimal, mit zwei Wortlauten derselben
 * Abweisung, und beide erklärten einen unbekannten Wert („quatsch") im AT mit
 * „gilt nur fürs NT", wo derselbe Wert im NT abgewiesen wird. Angenommen wird
 * er weiterhin (das AT-Ergebnis hängt nicht an ihm, Übergangenes steht im
 * Ergebnis, siehe docs/ENTSCHEIDUNGEN.md), aber der Satz sagt jetzt, was ist.
 * Die Ladeprüfung (`availableEditions`) bleibt bei den Aufrufern an ihrer
 * Stelle; sie gehört zur Reihenfolge, die jedes Werkzeug zusagt.
 */
export function editionFuerTestament(
  texttyp: unknown,
  altesTestament: boolean
): { edition: string; texttypHinweis: string | null } | { error: string } {
  const wanted = resolveEdition(texttyp);
  if (altesTestament) {
    const leer = texttyp === undefined || texttyp === null || texttyp === "";
    if (leer || wanted === "wlc") return { edition: "wlc", texttypHinweis: null };
    return {
      edition: "wlc",
      texttypHinweis:
        wanted === null
          ? texttypUnbekanntAtHinweis(eingabeZitat(texttyp))
          : texttypNurNtHinweis(eingabeZitat(texttyp)),
    };
  }
  if (wanted === null || !NT_EDITIONS.has(wanted)) return { error: texttypUngueltigNt(texttyp) };
  return { edition: wanted, texttypHinweis: null };
}

/** Das Routing des Grundtextes, wie es Einzelvers, Versbereich und Ressource
 *  teilen: Edition nach Testament, Ladeprüfung, der Zusatz zum `hinweis`. */
function originalRoute(
  bookId: number,
  texttyp: unknown
):
  | { edition: string; hinweisZusatz: string; meta: (typeof EDITION_META)[string] }
  | { error: string; klasse: FehlerKlasse } {
  if (!stmtOriginal || availableEditions.size === 0) {
    return {
      error:
        "Urtext-Daten nicht geladen. Bitte zuerst 'bun run download:byz' " +
        "(und optional 'bun run download:sblgnt') ausführen.",
      klasse: "bestand",
    };
  }

  // Weiterleitung nach Testament: AT (1 bis 39) → hebräisches WLC; NT (40 bis 66)
  // → griechischer Texttyp. Die Ladeprüfung bleibt darunter an ihrer Stelle.
  const geroutet = editionFuerTestament(texttyp, bookId < 40);
  if ("error" in geroutet) return { error: geroutet.error, klasse: "ausgabe" };
  const { edition } = geroutet;
  const hinweisZusatz = geroutet.texttypHinweis === null ? "" : ` (${geroutet.texttypHinweis})`;

  if (!availableEditions.has(edition)) {
    return {
      error:
        `Texttyp "${edition}" ist nicht geladen. Verfügbar: ${[...availableEditions].join(", ")}. ` +
        (edition === "wlc" ? "Für das AT bitte 'bun run download:heb' ausführen." : ""),
      klasse: "bestand",
    };
  }
  return { edition, hinweisZusatz, meta: EDITION_META[edition]! };
}

/** Die Wortliste eines Verses. Mit `vers` trägt jedes Wort seine Versnummer
 *  voran; das braucht nur die Antwort über mehrere Verse. */
function originalWoerter(
  rows: ReadonlyArray<{ surface: string; lemma: string; strong: string; pos: string; parse: string; lang: string }>,
  meta: (typeof EDITION_META)[string],
  vers?: number
): Array<Record<string, string | number>> {
  const decode =
    meta.decoder === "hebrew" ? decodeHebrew :
    meta.decoder === "morphgnt" ? decodeParse :
    decodeRobinson;
  return rows.map((r) => {
    // Das SBLGNT legt die Wortart getrennt ab (r.pos); die anderen Dekoder falten
    // sie in die Morphologiezeichenkette. Deshalb hier voranstellen, damit die
    // Ausgabe überall dieselbe Form hat.
    const morph =
      meta.decoder === "morphgnt"
        ? [posLabel(r.pos), decodeParse(r.parse)].filter(Boolean).join(" ")
        : decode(r.parse);
    const w: Record<string, string | number> = {
      ...(vers !== undefined ? { vers } : {}),
      wort: r.surface,
      // Datenbanken von vor dem 25.12.2026 führen an 5951 hebräischen Wörtern ohne
      // Strong-Nummer den Quellverweis („l", „b") als Lemma; er ist keine Grundform.
      grundform: (r.lang !== "grc" && r.strong === "" ? "" : r.lemma) || "—",
      morphologie: morph || "—",
      code: r.parse,
    };
    if (r.strong) w.strong = (r.lang === "grc" ? "G" : "H") + r.strong;
    return w;
  });
}

/**
 * Editionsrouting, Nachschlagen und Wortnutzlast eines Verses, geteilt vom
 * Werkzeug `bible_original` und der Ressource `bible://grundtext/…`.
 *
 * Setzt hinter der Argumentprüfung an, denn die beiden Aufrufer lesen ihre
 * Argumente von verschiedenen Stellen (einem Argumentobjekt, einem
 * URI-Segment), müssen von dort an aber gleich weiterleiten und gleich
 * antworten. `bookLabel` erscheint allein in der Meldung „keine Daten" und ist
 * die Schreibweise des Aufrufers; diese Meldung bleibt damit, was sie war.
 */
export function originalPayload(
  bookLabel: string,
  bookId: number,
  chapter: number,
  verse: number,
  texttyp: unknown
): { payload: Record<string, unknown> } | { error: string; klasse: FehlerKlasse } {
  const route = originalRoute(bookId, texttyp);
  if ("error" in route) return route;
  const { edition, meta } = route;

  const rows = stmtOriginal!.all(edition, bookId, chapter, verse);
  if (rows.length === 0) {
    return {
      error: `Keine Urtext-Daten für ${bookLabel} ${chapter},${verse} (Texttyp ${edition}).`,
      klasse: "stelle",
    };
  }

  return {
    payload: {
      ...stellenangabe(bookId, chapter, verse),
      texttyp: edition,
      edition: meta.label,
      sprache: meta.sprache,
      hinweis: [meta.hinweis + route.hinweisZusatz, hebraeischeZaehlung(bookId, chapter)]
        .filter((h) => h !== null)
        .join(" "),
      woerter: originalWoerter(rows, meta),
      quellen: quellen(meta.quelle),
    },
  };
}

/** Obergrenze der Verse je Abruf von `bible_original`. Ein Vers misst im
 *  Mittel rund 2000 Zeichen Wortliste (198 Abrufe einer Nutzungsreihe, Median
 *  2632 Zeichen je Antwort, gemessen 17.11.2026); zehn Verse bleiben damit
 *  unter der Größe, ab der Clients eine Antwort kürzen. */
export const MAX_ORIGINAL_VERSE = 10;
export const originalZuVieleVerse =
  `Error: 'verses' may name at most ${MAX_ORIGINAL_VERSE} verses per call for this tool; ` +
  `split a longer passage into several calls`;

/**
 * Dieselbe Wortnutzlast für mehrere Verse eines Kapitels.
 *
 * Gemessen an der Nutzung: `bible_original` wurde je Kapitel bis zu elfmal
 * nacheinander gerufen, Vers für Vers (17.11.2026). Die Antwort trägt dieselben
 * Felder wie die für einen Vers; jedes Wort nennt zusätzlich seinen `vers`, und
 * `reference` nennt die Verse, die tatsächlich Daten tragen. Führt die Edition
 * einen angefragten Vers nicht, steht er in `verse_ohne_daten` und im `hinweis`
 * statt still zu fehlen: 3. Johannes endet im Mehrheitstext und im Textus
 * Receptus bei Vers 14, im SBLGNT bei Vers 15.
 */
export function originalBereichPayload(
  bookLabel: string,
  bookId: number,
  chapter: number,
  verse: readonly number[],
  texttyp: unknown
): { payload: Record<string, unknown> } | { error: string; klasse: FehlerKlasse } {
  const route = originalRoute(bookId, texttyp);
  if ("error" in route) return route;
  const { edition, meta } = route;

  const woerter: Array<Record<string, string | number>> = [];
  const mitDaten: number[] = [];
  const ohneDaten: number[] = [];
  for (const v of verse) {
    const rows = stmtOriginal!.all(edition, bookId, chapter, v);
    if (rows.length === 0) {
      ohneDaten.push(v);
      continue;
    }
    mitDaten.push(v);
    woerter.push(...originalWoerter(rows, meta, v));
  }
  if (mitDaten.length === 0) {
    return {
      error:
        `Keine Urtext-Daten für ${bookLabel} ${chapter},${formatVerseReference([...verse])} ` +
        `(Texttyp ${edition}).`,
      klasse: "stelle",
    };
  }

  const hinweise = [
    meta.hinweis + route.hinweisZusatz,
    hebraeischeZaehlung(bookId, chapter),
    "Mehrere Verse in einer Antwort: 'vers' an jedem Wort nennt den Vers, zu dem es gehört.",
    ohneDaten.length > 0
      ? `Für ${ohneDaten.length === 1 ? "Vers" : "die Verse"} ${formatVerseReference(ohneDaten)} führt ` +
        "diese Edition keine Daten ('verse_ohne_daten'); 'reference' nennt die enthaltenen Verse."
      : null,
  ].filter((h): h is string => h !== null);

  return {
    payload: {
      ...stellenangabe(bookId, chapter, formatVerseReference(mitDaten)),
      texttyp: edition,
      edition: meta.label,
      sprache: meta.sprache,
      hinweis: hinweise.join(" "),
      woerter,
      ...(ohneDaten.length > 0 ? { verse_ohne_daten: ohneDaten } : {}),
      quellen: quellen(meta.quelle),
    },
  };
}
