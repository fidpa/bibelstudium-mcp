/**
 * Eine deutsche Stellenangabe als Zeichenkette („Joh 3,16", „Röm 8,28.31",
 * „Jud 3") zerlegt in Buch, Kapitel und Versangabe.
 *
 * Gebraucht vom Feld `stelle`, das `bible_lookup_many` und `bible_check_quote`
 * neben `book`/`chapter`/`verses` annehmen. Das Ergebnis geht anschließend
 * durch dieselbe Prüfkette wie ein Objekt (`pruefeStelle` in
 * `werkzeug-helfer.ts`), dieselbe Stelle bekommt also auf beiden Wegen dieselbe
 * Antwort.
 *
 * Zwei Dinge unterscheiden diesen Weg von `resolveBook()`:
 *
 * - **Das Buch wird nur über einen exakten Alias aufgelöst**, nie über die
 *   Suche am Wortanfang. Die führt „Jo" zu Josua, weil „Josua" das erste
 *   Buch ist, dessen Name mit „jo" beginnt (gemessen 05.12.2026). Im Feld `book`
 *   hat das Tradition und bleibt, seit dem 25.12.2026 mit einem Satz im `hinweis`
 *   (`mehrdeutigesBuch`); eine Zeichenkette, die erst zerlegt werden muss,
 *   bekäme dadurch noch eine zweite Gelegenheit, falsch zu treffen.
 * - **Was mehrdeutig ist, wird abgewiesen** und nicht gedeutet: „ff" (wie weit?),
 *   „Joh 3.16" (Punkt statt Komma), eine Angabe über eine Kapitelgrenze. Der
 *   Server beantwortet sonst eine Frage, die niemand gestellt hat.
 *
 * Abgelehnte Alternative: eine fertige Bibliothek für Stellenangaben. Sie
 * brächte eine zweite Aliasquelle neben der Tabelle `aliases` und kennt
 * deutsche Zählungen nicht (Joel 4); die Abwägung steht in
 * `docs/ENTSCHEIDUNGEN.md`.
 */

import type { FehlerKlasse } from "./metriken.ts";
import { stmtAlias, stmtBooks } from "./db.ts";
import {
  MAX_BOOK_LENGTH,
  MAX_CHAPTER,
  MAX_VERSE,
  MAX_VERSE_PARTS,
  bookNotFoundMessage,
  mitBindestrich,
} from "./werkzeug-helfer.ts";

// Abgeleitet, nicht gewählt, nach dem Muster von MAX_VERSES_LENGTH: Buchname,
// ein Leerzeichen, die längste Kapitelzahl, das Komma, dann MAX_VERSE_PARTS
// Segmente der längsten Form "176a - 176b" (Teilverse und Leerzeichen um den
// Strich sind erlaubt), durch Punkte getrennt. Eine freihändig gesetzte Grenze
// schnitt an anderer Stelle schon einmal in gültige Eingabe (26.07.2026).
const LAENGSTE_VERSZAHL = String(MAX_VERSE).length;
const MAX_SEGMENT_LENGTH = 2 * (LAENGSTE_VERSZAHL + 1) + 3; // "176a - 176b"
export const MAX_STELLE_LENGTH =
  MAX_BOOK_LENGTH + 1 + String(MAX_CHAPTER).length + 1 +
  MAX_VERSE_PARTS * MAX_SEGMENT_LENGTH + (MAX_VERSE_PARTS - 1);

export const stelleNotAString = `Error: 'stelle' must be a string with a German reference like "Joh 3,16" or "Röm 8,28-30"`;
export const stelleTooLong = `Error: 'stelle' must be at most ${MAX_STELLE_LENGTH} characters`;
const stelleLeer = `Error: 'stelle' is empty; give a German reference like "Joh 3,16"`;
const stelleOhneBuch = `Error: 'stelle' must begin with a German book name, like "Joh 3,16"`;
const stelleOhneKapitel = `Error: 'stelle' names no chapter; give one, like "Ps 23" or "Ps 23,1-3"`;
const stelleMehrereAngaben = `Error: 'stelle' holds exactly one reference; pass several references as separate entries instead of joining them with ';'`;
const stelleFf = `Error: 'stelle' does not accept "ff", because it leaves open how many verses follow; name the last verse, like "Joh 3,16-21"`;
const stellePunktStattKomma = `Error: in 'stelle' a dot directly after the chapter is ambiguous; separate chapter and verse with a comma, like "Joh 3,16"`;
const stelleKapitelgrenze = `Error: 'stelle' must stay within one chapter; a second comma or a range of chapters crosses a chapter boundary, which is not accepted here. Split it into one entry per chapter`;
const stelleKapitelspanne = `Error: 'stelle' must name one chapter, not a range of chapters; split it into one entry per chapter`;
const stelleVersteilUnlesbar = `Error: the verse part of 'stelle' must be verse numbers joined by '.' or '-', like "16", "16-18", "16.18" or "16f"`;
const stelleKapitelGrenzwert = `Error: the chapter in 'stelle' must be between 1 and ${MAX_CHAPTER}`;
const stelleVersGrenzwert = `Error: every verse number in 'stelle' must be between 1 and ${MAX_VERSE}`;
const stelleUmgekehrt = `Error: in a range in 'stelle' the first verse must not be greater than the second`;
const stelleZuVieleTeile = `Error: 'stelle' must list at most ${MAX_VERSE_PARTS} verse segments`;

/** Ein Teilvers (16a) gilt als ganzer Vers; das gehört gesagt. */
export const TEILVERS_HINWEIS =
  "Ein Teilvers in 'stelle' wurde als ganzer Vers gelesen; Wortlaut und Prüfung betreffen den ganzen Vers.";
/** Bei einkapiteligen Büchern ist eine Zahl allein ein Vers, nicht das Kapitel. */
export const EINKAPITELIG_HINWEIS =
  "Bei einem Buch mit nur einem Kapitel liest 'stelle' eine Zahl ohne Komma als Vers, nicht als Kapitel.";

/** Bücher mit genau einem Kapitel, aus den Daten statt aus einer Liste im Code. */
const EINKAPITELIGE = new Set(stmtBooks.all().filter((b) => b.chapters === 1).map((b) => b.book_id));

export interface GeparsteStelle {
  /** Die getroffene Schreibung aus `findeBuch`. Sie geht an `pruefeStelle`,
   *  dessen `resolveBook()` einen exakten Alias zuerst findet; mit der Eingabe
   *  des Aufrufers fiele es auf die unscharfe Suche zurück. */
  readonly book: string;
  readonly chapter: number;
  /** In der Schreibweise von `verses`: "16", "16-18", "16,18"; leer heißt Kapitel. */
  readonly verses: string;
  readonly hinweise: readonly string[];
}

const stelleMitBook = `Error: an entry takes either 'stelle' or 'book'/'chapter'/'verses', not both; the two would have to be merged, and this server does not guess how`;

/**
 * Ein Eintrag mit `stelle` oder mit `book`/`chapter`/`verses`, gewandelt in die
 * Objektform, die `pruefeStelle` prüft. Beides zugleich ist ein Fehler, auch
 * `stelle` mit nur `verses`: Stillschweigend zusammengeführt, beantwortete
 * „Joh 3" plus `verses: "16"` eine Frage, die so niemand gestellt hat.
 */
export function eintragZuStelle(eintrag: {
  stelle?: unknown;
  book?: unknown;
  chapter?: unknown;
  verses?: unknown;
  verse?: unknown;
}):
  | { book?: unknown; chapter?: unknown; verses?: unknown; verse?: unknown; hinweise: readonly string[] }
  | { error: string; klasse: FehlerKlasse } {
  const gesetzt = (v: unknown) => v !== undefined && v !== null && v !== "";
  if (!gesetzt(eintrag.stelle)) {
    return { book: eintrag.book, chapter: eintrag.chapter, verses: eintrag.verses, verse: eintrag.verse, hinweise: [] };
  }
  if ([eintrag.book, eintrag.chapter, eintrag.verses, eintrag.verse].some(gesetzt)) {
    return { error: stelleMitBook, klasse: "eingabe" };
  }
  return parseStellenangabe(eintrag.stelle);
}

// Die Buchnamen der Tabelle `books`, klein geschrieben. Zwei davon führt die
// Tabelle `aliases` nicht, „Psalter" und „Zephania" (gemessen 05.12.2026); ohne
// diesen Rückgriff wiese der Parser genau den Namen ab, den jede Antwort in
// `book` zurückgibt.
const BUCHNAMEN = new Map(stmtBooks.all().map((b) => [b.name.toLowerCase(), b.book_id]));

/**
 * Den Buchteil exakt auflösen: gegen die Aliase in den vier Schreibungen einer
 * führenden Ziffer, dann gegen die vollen Buchnamen. Die Tabelle führt
 * „1.mose" und „1 mose", aber nicht „1mose", und „1th", aber nicht „1. th"
 * (gemessen 05.12.2026). Nie unscharf, aus dem Grund im Dateikopf.
 *
 * `name` ist die getroffene Schreibung. Sie geht an `resolveBook()`, das einen
 * Alias zuerst findet und einen vollen Namen über seine Namenssuche, die bei
 * einem vollständigen Namen nur dieses eine Buch trifft.
 */
export function findeBuch(buch: string): { name: string; bookId: number } | null {
  const klein = buch.normalize("NFC").toLowerCase().replace(/\s+/g, " ").trim();
  const ohnePunkt = klein.replace(/\.$/, "");
  const kandidaten = [klein, ohnePunkt];
  const m = /^([1-5])\s*\.?\s*(.+)$/.exec(ohnePunkt);
  if (m) {
    const [, n, rest] = m;
    kandidaten.push(`${n}${rest}`, `${n} ${rest}`, `${n}.${rest}`, `${n}. ${rest}`);
  }
  for (const k of kandidaten) {
    const treffer = stmtAlias.get(k);
    if (treffer) return { name: k, bookId: treffer.book_id };
  }
  for (const k of kandidaten) {
    const bookId = BUCHNAMEN.get(k);
    if (bookId !== undefined) return { name: k, bookId };
  }
  return null;
}

/** Den Versteil hinter dem Komma lesen: Segmente durch Punkte getrennt, je eine
 *  Zahl, eine Spanne oder eine Zahl mit „f"; Teilverse werden zum ganzen Vers. */
function leseVersteil(teil: string): { verses: string; teilvers: boolean } | { error: string } {
  if (/ff\b/i.test(teil)) return { error: stelleFf };
  if (teil.includes(",")) return { error: stelleKapitelgrenze };
  const segmente = teil.split(".").map((s) => s.trim());
  if (segmente.length > MAX_VERSE_PARTS) return { error: stelleZuVieleTeile };
  let teilvers = false;
  const out: string[] = [];
  for (const seg of segmente) {
    const m = /^(\d+)([a-e])?(?:\s*-\s*(\d+)([a-e])?)?\s*(f)?$/i.exec(seg);
    if (!m) return { error: stelleVersteilUnlesbar };
    const von = parseInt(m[1]!, 10);
    const bis = m[3] !== undefined ? parseInt(m[3], 10) : m[5] !== undefined ? von + 1 : von;
    if (m[3] !== undefined && m[5] !== undefined) return { error: stelleVersteilUnlesbar };
    if (m[2] !== undefined || m[4] !== undefined) teilvers = true;
    if (von < 1 || bis < 1 || von > MAX_VERSE || bis > MAX_VERSE) return { error: stelleVersGrenzwert };
    if (von > bis) return { error: stelleUmgekehrt };
    out.push(von === bis ? String(von) : `${von}-${bis}`);
  }
  return { verses: out.join(","), teilvers };
}

/**
 * Zerlegt eine Stellenangabe. Die Prüfungen in der Reihenfolge, in der eine
 * Eingabe mit zwei Fehlern ihre Meldung bekommen soll: Typ, Länge, mehrere
 * Angaben, Buch, Kapitel, Verse.
 */
export function parseStellenangabe(roh: unknown): GeparsteStelle | { error: string; klasse: FehlerKlasse } {
  if (typeof roh !== "string") return { error: stelleNotAString, klasse: "eingabe" };
  if (roh.length > MAX_STELLE_LENGTH) return { error: stelleTooLong, klasse: "eingabe" };
  // Ein Punkt am Ende ist das Satzende, aus dem die Angabe kopiert wurde.
  const s = mitBindestrich(roh.normalize("NFC")).replace(/\s+/g, " ").trim().replace(/\.$/, "");
  if (s === "") return { error: stelleLeer, klasse: "eingabe" };
  if (s.includes(";")) return { error: stelleMehrereAngaben, klasse: "eingabe" };

  // Buch ist alles bis zur ersten Ziffer nach dem Namen; eine führende Ziffer
  // (1. Mose) gehört zum Buch.
  const m = /^((?:[1-5]\s*\.?\s*)?[^\d]+?)\s*(\d.*)?$/.exec(s);
  if (!m || !/[A-Za-zÄÖÜäöüß]/.test(m[1]!)) return { error: stelleOhneBuch, klasse: "eingabe" };
  const buchRoh = m[1]!.trim();
  const rest = (m[2] ?? "").trim();
  const buch = findeBuch(buchRoh);
  if (buch === null) return { error: bookNotFoundMessage(buchRoh.replace(/\.$/, "")), klasse: "buch" };
  const { name: alias, bookId } = buch;
  const einkapitelig = EINKAPITELIGE.has(bookId);

  if (rest === "") {
    if (einkapitelig) return { book: alias, chapter: 1, verses: "", hinweise: [] };
    return { error: stelleOhneKapitel, klasse: "eingabe" };
  }
  if (/ff\b/i.test(rest)) return { error: stelleFf, klasse: "eingabe" };
  // Bei einem Buch mit einem Kapitel ist „Jud 4.5" eindeutig die Liste der Verse
  // 4 und 5, und der Rat zum Komma führte zu Kapitel 4. Nur „Jud 1.5" kann beides
  // meinen.
  if ((einkapitelig ? /^1\s*\.\s*\d/ : /^\d+\s*\.\s*\d/).test(rest)) {
    return { error: stellePunktStattKomma, klasse: "eingabe" };
  }
  // „1-2,4a" beginnt mit einer Kapitelspanne; die Meldung zum Versteil nannte
  // eine Bedingung, die nicht verletzt war.
  if (/^\d+\s*-\s*\d+\s*[,:]/.test(rest)) return { error: stelleKapitelgrenze, klasse: "eingabe" };

  const kv = /^(\d+)\s*[,:]\s*(.+)$/.exec(rest);
  if (kv) {
    const chapter = parseInt(kv[1]!, 10);
    if (chapter < 1 || chapter > MAX_CHAPTER) return { error: stelleKapitelGrenzwert, klasse: "eingabe" };
    const v = leseVersteil(kv[2]!);
    if ("error" in v) return { error: v.error, klasse: "eingabe" };
    return { book: alias, chapter, verses: v.verses, hinweise: v.teilvers ? [TEILVERS_HINWEIS] : [] };
  }

  // Ohne Komma: bei einem einkapiteligen Buch Verse, sonst ein Kapitel.
  if (einkapitelig) {
    const v = leseVersteil(rest);
    if ("error" in v) return { error: v.error, klasse: "eingabe" };
    const hinweise = [EINKAPITELIG_HINWEIS, ...(v.teilvers ? [TEILVERS_HINWEIS] : [])];
    return { book: alias, chapter: 1, verses: v.verses, hinweise };
  }
  if (/^\d+\s*-\s*\d+$/.test(rest)) return { error: stelleKapitelspanne, klasse: "eingabe" };
  if (!/^\d+$/.test(rest)) return { error: stelleVersteilUnlesbar, klasse: "eingabe" };
  const chapter = parseInt(rest, 10);
  if (chapter < 1 || chapter > MAX_CHAPTER) return { error: stelleKapitelGrenzwert, klasse: "eingabe" };
  return { book: alias, chapter, verses: "", hinweise: [] };
}
