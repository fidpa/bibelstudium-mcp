/**
 * Die Datenschicht: die Datenbankverbindung, ihre Bestandsprüfung, alle
 * vorbereiteten Statements und die Merkmale des vorhandenen Bestands.
 *
 * Anders als die übrigen Module dieser Seite ist das hier nicht zustandsfrei,
 * im Gegenteil: Es ist der geteilte Zustand des Servers. Dass es trotzdem eine
 * eigene Datei sein kann, hat zwei Gründe, und beide sind gemessen. Der Block
 * ist zirkelfrei, er benutzt von der Logik des Servers nichts. Und er wird
 * einmal beim Start ausgewertet und danach nie wieder geschrieben: Ein
 * erfolgreicher Datenaufbau ersetzt die Datei auf der Platte, nicht diese
 * Verbindung, und wird erst mit einem Neustart wirksam. Deshalb genügt jedem
 * Aufrufer ein Import, und keiner braucht ein durchgereichtes Kontextobjekt.
 *
 * Die Reihenfolge in dieser Datei ist bindend: Alles unterhalb des try-catch
 * liest `db` auf Modulebene. Eine Deklaration, die darüber wandert, findet dort
 * kein `undefined` vor, das ein Typfehler wäre, sondern scheitert zur Laufzeit.
 *
 * `HTTP_MODE` und `SETUP_CLI` stehen hier, obwohl sie aus der Umgebung kommen
 * und nicht aus der Datenbank: Sie werden neben `dataMissing` gelesen, weil die
 * drei zusammen entscheiden, welche Werkzeuge es überhaupt gibt.
 *
 * Die neun Bannerabschnitte gliedern nach Tabelle, nicht nach Belieben: Wer
 * eine Abfrage sucht, sucht sie über die Tabelle, aus der sie liest.
 */
import { Database } from "bun:sqlite";
import { existsSync } from "fs";
import { DB_PATH } from "./db-path.ts";

// --- Setup: Datenbankverbindung und Bestandsprüfung ------------------------
// „Bestand", nicht „Unversehrtheit": Geprüft werden Tabellen, eine Spalte und
// eine Zeilenzahl, kein `PRAGMA quick_check` (der kostete bei 160 MB Sekunden
// je Start). Eine beschädigte Seite fällt erst beim Lesen auf (02.09.2026).
// DB_PATH kommt aus db-path.ts, das auch die Skripte des Datenaufbaus
// importieren. Beide Seiten müssen dieselbe Datei meinen: bible_setup ruft jene
// Skripte, und wichen sie voneinander ab, landete der Download dort, wo der
// Server nie nachsieht.

/**
 * Warum eine fehlende Datenbank den Prozess nicht mehr beendet.
 *
 * Wer das MCPB-Bundle installiert hat, hat kein Terminal dazwischen: Ein
 * Abbruch an dieser Stelle zeigte ihm „server disconnected" und sonst nichts.
 * Stattdessen startet der Server gegen eine leere Datenbank im Speicher, meldet
 * `dataMissing` und bietet bible_setup an, um die echte aufzubauen. Jedes
 * andere Werkzeug weist mit einem Verweis darauf ab (siehe `handleCallTool` in
 * server.ts).
 *
 * Das Schema im Speicher gibt es, damit die vorbereiteten Statements unten
 * übersetzt werden können; geschrieben wird nie hinein, und ein Neustart
 * ersetzt es, sobald der Download fertig ist. Deklariert sind nur die drei
 * Tabellen, die die Statements brauchen: Die optionalen werden über ihr
 * Vorhandensein erkannt, und ihr Fehlen ist ohnehin ein vorgesehener Zustand.
 */
function emptyDatabase(): Database {
  const mem = new Database(":memory:");
  mem.exec("CREATE TABLE books (book_id INTEGER PRIMARY KEY, name TEXT NOT NULL, chapters INTEGER NOT NULL)");
  mem.exec("CREATE TABLE aliases (alias TEXT PRIMARY KEY COLLATE NOCASE, book_id INTEGER NOT NULL)");
  mem.exec(
    "CREATE TABLE verses (translation TEXT NOT NULL, book_id INTEGER NOT NULL, " +
      "chapter INTEGER NOT NULL, verse INTEGER NOT NULL, text TEXT NOT NULL, " +
      "PRIMARY KEY (translation, book_id, chapter, verse))"
  );
  return mem;
}

/** Warum die echte Datenbank nicht taugt, oder null, wenn sie taugt. */
function databaseProblem(candidate: Database): string | null {
  const tables = new Set(
    (candidate
      .query("SELECT name FROM sqlite_master WHERE type='table'")
      .all() as Array<{ name: string }>).map((r) => r.name)
  );
  const missing = ["books", "aliases", "verses"].filter((t) => !tables.has(t));
  if (missing.length > 0) {
    return `Der Datenbank fehlen Tabellen (${missing.join(", ")}).`;
  }
  // Einer verses-Tabelle aus dem älteren Aufbau für eine einzige Übersetzung
  // fehlt die Spalte `translation`; download.ts migriert sie beim nächsten Lauf.
  const verseCols = (candidate.query("PRAGMA table_info(verses)").all() as Array<{ name: string }>)
    .map((c) => c.name);
  if (!verseCols.includes("translation")) {
    return "Die Tabelle 'verses' hat keine Spalte 'translation' (alter Aufbau).";
  }
  const verseCount = (candidate.query("SELECT COUNT(*) AS n FROM verses").get() as { n: number }).n;
  if (verseCount === 0) {
    return "Die Datenbank enthält keine Verse.";
  }
  // Je Tabelle, die der Start unten liest, eine Zeile: Eine beschädigte Seite
  // wirft dann hier, wo sie gefangen wird, und nicht auf Modulebene, wo sie den
  // Prozess beendete (gemessen 24.12.2026). Das trifft die Wurzelseiten, nicht
  // jede Seite; mehr leistete nur ein quick_check.
  for (const t of ["books", "provenance", "original_words", "verses_fts"]) {
    if (tables.has(t)) candidate.query(`SELECT * FROM ${t} LIMIT 1`).get();
  }
  return null;
}

/** Der SQLite-Code eines Fehlers (`SQLITE_CORRUPT`), oder null, wenn es keiner ist. */
function sqliteCode(fehler: unknown): string | null {
  if (!(fehler instanceof Error) || fehler.name !== "SQLiteError") return null;
  const code = (fehler as { code?: unknown }).code;
  return typeof code === "string" ? code : "SQLITE_ERROR";
}

const MELDEPAUSE_MS = 10 * 60 * 1000;
const zuletztGemeldet = new Map<string, number>();

/**
 * Schreibt einen Datenbankfehler zur Laufzeit ins Protokoll; andere Fehler nicht.
 *
 * Ohne die Zeile ging der Grund allein an den Aufrufer, und der Betrieb sah nur
 * einen steigenden Zähler (gemessen 24.12.2026). Geschrieben wird der Code und
 * nicht die Meldung, denn die kann einen Suchausdruck enthalten. Je Code
 * höchstens eine Zeile in zehn Minuten, damit kein Aufrufer das Journal füllt;
 * die Zahl der Codes ist durch SQLite begrenzt.
 */
export function meldeDatenbankfehler(fehler: unknown): void {
  const code = sqliteCode(fehler);
  if (code === null) return;
  const jetzt = Date.now();
  if (jetzt - (zuletztGemeldet.get(code) ?? -Infinity) < MELDEPAUSE_MS) return;
  zuletztGemeldet.set(code, jetzt);
  console.error(`Fehler beim Zugriff auf die Datenbank: ${code}`);
}

export let db: Database;
export let dataMissing: string | null = null;
/**
 * Warum eine vorhandene Datei nicht taugt: `beschaedigt` (kein oder ein
 * kaputtes SQLite-Format) oder `unlesbar` (Rechte, Sperre). Null, wenn die Datei
 * fehlt oder taugt. Der Unterschied trägt: Eine beschädigte Datei darf ein
 * Neuaufbau beiseitelegen, eine unlesbare kann gesund sein.
 */
export let dateiSchaden: "beschaedigt" | "unlesbar" | null = null;
try {
  // Kein WAL-Pragma: Die Datenbank wird nur gelesen, und WAL-Sidecar-Dateien
  // ließen sich manipulieren. Das Download-Skript setzt vor dem Schließen einen
  // WAL-Checkpoint, die Datenbank ist damit selbstgenügsam.
  const candidate = new Database(DB_PATH, { readonly: true });
  let problem: string | null;
  try {
    problem = databaseProblem(candidate);
  } catch (error) {
    // Geschlossen, weil bible_setup eine beschädigte Datei umbenennt; unter
    // Windows ginge das mit einem offenen Leser nicht.
    candidate.close();
    throw error;
  }
  if (problem === null) {
    db = candidate;
    console.error(`Bible DB loaded: ${DB_PATH}`);
  } else {
    candidate.close();
    dataMissing = problem;
    db = emptyDatabase();
    console.error(`${problem} Erwartet unter: ${DB_PATH}`);
  }
} catch (error) {
  db = emptyDatabase();
  if (!existsSync(DB_PATH)) {
    dataMissing = "Es ist noch keine Bibeldatenbank vorhanden.";
    console.error(`No Bible database at ${DB_PATH}: ${error}`);
  } else {
    const code = sqliteCode(error);
    dateiSchaden = code === "SQLITE_NOTADB" || code?.startsWith("SQLITE_CORRUPT") ? "beschaedigt" : "unlesbar";
    dataMissing =
      dateiSchaden === "beschaedigt"
        ? "Die Bibeldatenbank ist beschädigt und lässt sich nicht lesen."
        : "Die Bibeldatenbank ist vorhanden, lässt sich aber nicht öffnen (Zugriffsrechte prüfen).";
    console.error(`Bible database at ${DB_PATH} is not usable: ${error}`);
  }
}

/**
 * Ob dieser Prozess HTTP bedient statt stdio.
 *
 * Hier ausgelesen, neben `dataMissing`, weil die beiden zusammen entscheiden,
 * ob es bible_setup überhaupt gibt. Über stdio hat der Aufrufer diesen Prozess
 * gestartet und verfügt über die Maschine; ein Werkzeug, das rund 145 MB von
 * neun Quellen lädt und die Datenbankdatei ersetzt, ist dort eine
 * Bequemlichkeit. An einem HTTP-Endpunkt ist der Aufrufer ein Fremder: Das
 * Werkzeug ließe jeden diese Downloads beliebig oft auslösen, und der Zustand,
 * der es freischaltet, nämlich keine Datenbank, ist genau der, den eine
 * gescheiterte oder beschädigte Installation herstellt. Es ist deshalb ein
 * Werkzeug allein für stdio. Wer einen HTTP-Endpunkt betreibt, baut die Daten
 * stattdessen mit `--setup` oder `bun run setup` auf (siehe `main()` in server.ts).
 *
 * Aus der Umgebung abgeleitet statt aus `main()` in server.ts durchgereicht,
 * damit der Wert dem dort tatsächlich gewählten Transport nicht widersprechen
 * kann.
 */
export const HTTP_MODE = (process.env["MCP_HTTP_PORT"] ?? "") !== "";

/**
 * Wahr, wenn der Start dem Datenbankaufbau gilt statt dem Bedienen (siehe
 * `main()` in server.ts).
 */
export const SETUP_CLI = process.argv.includes("--setup");

// Nicht während des Datenbankaufbaus: „Der Server läuft" wäre dort schlicht
// falsch, und die gemeldete Werkzeugverfügbarkeit kommt nie zum Tragen.
if (dataMissing !== null && !SETUP_CLI) {
  console.error(
    HTTP_MODE
      ? "Der Server läuft, aber ALLE Werkzeuge sind gesperrt: im HTTP-Modus gibt es " +
          "bible_setup nicht. Datenbank mit '--setup' aufbauen und den Server neu starten."
      : "Der Server läuft, bis auf bible_setup sind alle Werkzeuge gesperrt."
  );
}

// --- Vorbereitete Statements: books, aliases, verses -----------------------
export const stmtAlias = db.prepare<{ book_id: number }, [string]>(
  "SELECT book_id FROM aliases WHERE alias = ? COLLATE NOCASE"
);

export const stmtVerses = db.prepare<{ verse: number; text: string }, [string, number, number]>(
  "SELECT verse, text FROM verses WHERE translation = ? AND book_id = ? AND chapter = ? ORDER BY verse"
);

export const stmtVerse = db.prepare<{ verse: number; text: string }, [string, number, number, number]>(
  "SELECT verse, text FROM verses WHERE translation = ? AND book_id = ? AND chapter = ? AND verse = ?"
);

export const stmtVerseRange = db.prepare<
  { verse: number; text: string },
  [string, number, number, number, number]
>(
  "SELECT verse, text FROM verses WHERE translation = ? AND book_id = ? AND chapter = ? AND verse >= ? AND verse <= ? ORDER BY verse"
);

/**
 * Die Kapitellänge einer Ausgabe, für genau einen Zweck: Die Ausgaben zählen
 * nicht überall gleich, und dieselbe Stellenangabe trifft dann je Ausgabe eine
 * andere Textstelle. 3. Mose 6 hat in Elberfelder, Menge und Schlachter 2000
 * 23 Verse, in Luther und Schlachter 1951 dagegen 30, Kapitel 7 in allen fünf
 * 38 (gemessen 06.08.2026, 140 der 1190 Kapitel weichen ab). Das ist keine
 * Datenlücke, sondern eine Zählungsdifferenz.
 *
 * Je Ausgabe ein Punktzugriff über den Primärschlüssel (0,03 ms). Bis zum
 * 02.09.2026 stand hier ein GROUP BY ohne `translation`, das den ganzen
 * Deckungsindex durchlief (155 612 Zeilen, 8 bis 10 ms), und zwar bei jedem
 * bible_lookup und je Parallelstellen-Mitglied im AT (Jeremia 13,8 mit 37
 * Mitgliedern: 250 ms je Aufruf).
 */
export const stmtKapitelLaenge = db.prepare<{ n: number | null }, [string, number, number]>(
  "SELECT MAX(verse) AS n FROM verses WHERE translation = ? AND book_id = ? AND chapter = ?"
);

// Welche Übersetzungen tatsächlich gefüllt sind (für Prüfung und Meldungen).
export const availableTranslations: Set<string> = new Set(
  (db.query("SELECT DISTINCT translation FROM verses").all() as Array<{
    translation: string;
  }>).map((r) => r.translation)
);

/**
 * Die Kapitellänge je geführter Ausgabe. Ausgaben, die das Kapitel nicht
 * führen, fehlen in der Liste, wie zuvor beim GROUP BY: `MAX()` liefert dort
 * eine Zeile mit NULL (Joel 4 führen nur Menge und Schlachter 2000, Maleachi 4
 * nur Elberfelder, Luther und Schlachter 1951; gemessen 02.09.2026), und ohne
 * den Filter stünde „Menge 1939 null" im Zählungshinweis.
 */
export function kapitelLaengen(
  bookId: number,
  chapter: number
): Array<{ translation: string; n: number }> {
  const out: Array<{ translation: string; n: number }> = [];
  for (const translation of availableTranslations) {
    const n = stmtKapitelLaenge.get(translation, bookId, chapter)?.n ?? null;
    if (n !== null) out.push({ translation, n });
  }
  return out;
}

/**
 * Verszählung eines Buchs in einer Ausgabe, je Kapitel die höchste Versnummer
 * und die Zahl der Zeilen, für `bible_versification`. Je Ausgabe ein Zugriff
 * über den Primärschlüssel (`translation`, `book_id`); ohne `translation` liefe
 * die Abfrage den ganzen Index durch, wie es `stmtKapitelLaenge` oben
 * beschreibt. Ein Kapitel, das die Ausgabe nicht führt, fehlt im Ergebnis.
 */
export const stmtBuchZaehlung = db.prepare<
  { chapter: number; n: number; anzahl: number },
  [string, number]
>(
  "SELECT chapter, MAX(verse) AS n, COUNT(*) AS anzahl FROM verses " +
    "WHERE translation = ? AND book_id = ? GROUP BY chapter ORDER BY chapter"
);

export const stmtBookName = db.prepare<{ name: string }, [number]>(
  "SELECT name FROM books WHERE book_id = ?"
);

export const stmtBookByName = db.prepare<{ book_id: number }, [string]>(
  "SELECT book_id FROM books WHERE ' ' || name LIKE '% ' || ? || '%' ESCAPE '\\' COLLATE NOCASE ORDER BY book_id LIMIT 1"
);

/** Dieselbe Suche ohne Begrenzung: alle Bücher, auf die ein Name passt. */
export const stmtBooksByName = db.prepare<{ name: string }, [string]>(
  "SELECT name FROM books WHERE ' ' || name LIKE '% ' || ? || '%' ESCAPE '\\' COLLATE NOCASE ORDER BY book_id"
);

// Die ganze Tabelle, für die Ressource `bible://buecher`. `chapters` führt das
// Schema seit je mit, gelesen wurde es bislang nie.
export const stmtBooks = db.prepare<{ book_id: number; name: string; chapters: number }, []>(
  "SELECT book_id, name, chapters FROM books ORDER BY book_id"
);

/**
 * Wie viele Bücher diese Datenbank führt, für `bible_server_info`. Gezählt statt
 * behauptet: Der Umfang stand bislang allein in der Meldung „Buch nicht
 * gefunden" (siehe `bookNotFoundMessage` in werkzeug-helfer.ts), also erst
 * hinter einem Fehlgriff. Ein Aufrufer, der vorher wissen will, ob Sirach hier
 * überhaupt vorkommen kann, musste ihn provozieren.
 *
 * Einmal abgefragt, wie die übrigen Bestandsmerkmale: Die Tabelle steht für die
 * Lebensdauer der Datei fest. Ohne Datenbank ist es die leere Tabelle aus
 * `emptyDatabase()`, das Ergebnis also 0.
 */
export const bookCount: number = (
  db.query("SELECT COUNT(*) AS n FROM books").get() as { n: number }
).n;

// --- Grundtext: Morphologie ------------------------------------------------
// Die Tabelle `original_words` ist optional, es gibt sie erst, nachdem
// download-morph.ts gelaufen ist. Die Absicherung sorgt dafür, dass der Server
// auch ohne sie startet.
const hasOriginal =
  db
    .query(
      "SELECT name FROM sqlite_master WHERE type='table' AND name='original_words'"
    )
    .get() !== null;

// Der jüngste in der provenance-Tabelle vermerkte Abruf, nur das Datum. Die eine
// Zahl, die den ganzen Bestand datiert: „Ihre Daten sind vom 2026-07-23"
// beantwortet mehr Rückfragen als jede Anzahl. Die Tabelle ist optional (älteren
// Aufbauten fehlt sie), und die Quell-URLs bleiben draußen: Sie sind für jede
// Installation dieselben und stehen im README, hier wiederholt blähten sie nur
// die Nutzlast auf.
export const dataFetchedAt: string | null = (() => {
  const hasProvenance =
    db.query("SELECT name FROM sqlite_master WHERE type='table' AND name='provenance'").get() !==
    null;
  if (!hasProvenance) return null;
  const row = db.query("SELECT MAX(fetched_at) AS t FROM provenance").get() as { t: string | null };
  return row?.t ? row.t.slice(0, 10) : null;
})();

// Welche Grundtext-Editionen diese Datei tatsächlich führt, für
// bible_server_info. Einmal abgefragt: Die Menge steht für die Lebensdauer der
// Datei fest, und sie ist die ehrliche Antwort auf „welche Grundtexte haben
// Sie". Die Download-Schritte sind getrennt, wlc ohne sblgnt (oder umgekehrt)
// ist also ein wirklich vorkommender Zustand.
// Als rekursive CTE (Loose-Index-Scan), nicht als DISTINCT: SQLite läuft für
// ein DISTINCT auf der führenden Schlüsselspalte über alle 724 151 Zeilen (43
// bis 49 ms bei jedem Start), die CTE springt je Edition einmal in den Index
// (0,3 ms; gemessen 02.09.2026). Gleiche Menge, gleiche Reihenfolge; `edition`
// ist NOT NULL, die leere Tabelle ergibt die leere Menge.
export const originalEditions: readonly string[] = hasOriginal
  ? (
      db
        .query(
          "WITH RECURSIVE e(edition) AS (" +
            "SELECT MIN(edition) FROM original_words " +
            "UNION ALL SELECT (SELECT MIN(edition) FROM original_words WHERE edition > e.edition) " +
            "FROM e WHERE e.edition IS NOT NULL) " +
            "SELECT edition FROM e WHERE edition IS NOT NULL"
        )
        .all() as Array<{ edition: string }>
    ).map((r) => r.edition)
  : [];

export const stmtOriginal = hasOriginal
  ? db.prepare<
      {
        word_index: number;
        surface: string;
        lemma: string;
        strong: string;
        pos: string;
        parse: string;
        lang: string;
      },
      [string, number, number, number]
    >(
      "SELECT word_index, surface, lemma, strong, pos, parse, lang FROM original_words " +
        "WHERE edition = ? AND book_id = ? AND chapter = ? AND verse = ? ORDER BY word_index"
    )
  : null;

// Welche Editionen tatsächlich gefüllt sind (für Prüfung und Meldungen).
// Dieselbe Menge wie `originalEditions`; bis zum 02.09.2026 ein zweiter voller
// Durchlauf für dasselbe Ergebnis.
export const availableEditions: Set<string> = new Set(originalEditions);

/** Welche Editionen Strong-Nummern führen. Nicht alle tun es: `sblgnt` trägt in
 *  0 von 137 554 Wörtern eine, `byzantine` und `tr` in allen, `wlc` in 299 556
 *  von 305 507 (gemessen 06.08.2026). Eine Strong-Suche dort ist deshalb keine
 *  ergebnislose Suche, sondern eine unmögliche, und das gehört anders gemeldet:
 *  Die gemeinsame Meldung riet, „im Zweifel Strong-Nummer verwenden", also zu
 *  genau dem, was gerade gescheitert war. */
// Eine Probe je Edition mit LIMIT 1 statt eines DISTINCT über alle Zeilen: Die
// Probe endet beim ersten Treffer, nur eine Edition ohne Strong-Nummern
// (sblgnt) wird ganz durchlaufen; 21 ms gegen 110 ms beim Start (gemessen
// 02.09.2026).
export const editionsWithStrong: Set<string> = new Set(
  originalEditions.filter(
    (edition) =>
      db
        .query("SELECT 1 FROM original_words WHERE edition = ? AND strong IS NOT NULL AND strong <> '' LIMIT 1")
        .get(edition) !== null
  )
);

// Konkordanzabfragen laufen über die Zeilen einer Edition, ohne eigenen Index:
// 23 bis 25 ms je Abfrage, im Handler 26 bis 48 ms (gemessen 02.09.2026). Ein
// Index auf (edition, strong) und (edition, lemma) brächte 0,1 ms, kostete aber
// 29 MB Datenbank (167 auf 196 MB) und einen Handgriff an jeder bestehenden
// Datei; das ist bewusst nicht gebaut, solange die Zahl so bleibt.
/** Die Versnummern, die eine Edition in einem Kapitel führt. Für die
 *  Kapitelübersicht von `bible_compare_chapter`: Sie muss wissen, welche Verse
 *  es gibt, bevor sie vergleicht, und die Editionen sind sich darin nicht einig
 *  (3. Johannes: 14 Verse im Mehrheitstext und im Textus Receptus, 15 im
 *  SBLGNT). Derselbe Wächter wie `stmtOriginal`: Ohne die Tabelle wirft schon
 *  das Vorbereiten. */
export const stmtOriginalVerse = hasOriginal
  ? db.prepare<{ verse: number }, [string, number, number]>(
      "SELECT DISTINCT verse FROM original_words " +
        "WHERE edition = ? AND book_id = ? AND chapter = ? ORDER BY verse"
    )
  : null;

/** Eine Zeile der Konkordanz. `word_index` gehört dazu, weil hebräische Namen
 *  auf mehreren benachbarten Zeilen stehen (`fasseNamenZusammen`). */
export interface KonkordanzZeile {
  book_id: number;
  chapter: number;
  verse: number;
  word_index: number;
  surface: string;
  lemma: string;
  strong: string;
}

export const stmtConcordStrong = hasOriginal
  ? db.prepare<KonkordanzZeile, [string, string]>(
      "SELECT book_id, chapter, verse, word_index, surface, lemma, strong FROM original_words " +
        "WHERE edition = ? AND strong = ? ORDER BY book_id, chapter, verse, word_index"
    )
  : null;

export const stmtConcordLemma = hasOriginal
  ? db.prepare<KonkordanzZeile, [string, string]>(
      "SELECT book_id, chapter, verse, word_index, surface, lemma, strong FROM original_words " +
        "WHERE edition = ? AND lemma = ? ORDER BY book_id, chapter, verse, word_index"
    )
  : null;

// --- Strong-Definitionen (optionale Tabelle, download-lexicon.ts) ----------
export const hasStrongDefs =
  db
    .query("SELECT name FROM sqlite_master WHERE type='table' AND name='strong_defs'")
    .get() !== null;

// gloss und meaning sind die neueren STEPBible-Spalten (meaning gibt es nur im
// Griechischen, siehe schema.ts). Einer vor dieser Migration gebauten Datenbank
// fehlen sie, und geöffnet wird hier nur lesend; deshalb werden stattdessen
// Platzhalter '' ausgewählt, bis download-lexicon.ts erneut läuft.
export const hasStepCols = hasStrongDefs
  ? (db.query("PRAGMA table_info(strong_defs)").all() as Array<{ name: string }>).some(
      (c) => c.name === "gloss"
    )
  : false;
export const stmtStrongDef = hasStrongDefs
  ? db.prepare<
      { lemma: string; translit: string; definition: string; kjv: string; gloss: string; meaning: string },
      [string]
    >(
      hasStepCols
        ? "SELECT lemma, translit, definition, kjv, gloss, meaning FROM strong_defs WHERE strong = ?"
        : "SELECT lemma, translit, definition, kjv, '' AS gloss, '' AS meaning FROM strong_defs WHERE strong = ?"
    )
  : null;

// --- TAGNT-Bezeugung (optionale Tabelle, download-tagnt.ts) ----------------
export const hasTagnt =
  db
    .query("SELECT name FROM sqlite_master WHERE type='table' AND name='tagnt_words'")
    .get() !== null;

/** Ältere Datenbanken haben `tagnt_words` ohne die zweite Zählung. */
const hatAndereZaehlung = (db.query("PRAGMA table_info(tagnt_words)").all() as Array<{ name: string }>).some(
  (c) => c.name === "andere_zaehlung"
);
export const stmtTagnt = hasTagnt
  ? db.prepare<
      {
        surface: string;
        word_type: string;
        editions: string;
        meaning_variant: string;
        spelling_variant: string;
        andere_zaehlung: string;
      },
      [number, number, number]
    >(
      "SELECT surface, word_type, editions, meaning_variant, spelling_variant, " +
        `${hatAndereZaehlung ? "andere_zaehlung" : "'' AS andere_zaehlung"} FROM tagnt_words ` +
        "WHERE book_id = ? AND chapter = ? AND verse = ? ORDER BY word_index"
    )
  : null;

// --- Volltextsuche über die deutschen Verse (optionale FTS5-Tabelle) -------
// `translation` und `book_id` sind in der FTS-Tabelle UNINDEXED. Gefiltert wird
// trotzdem nicht über Gleichheit, sondern über rowid-Bereiche: `rebuildVersesFts`
// (scripts/schema.ts) füllt die Tabelle immer ganz neu in der Reihenfolge
// translation, book_id, chapter, verse, und FTS5 vergibt rowids fortlaufend. Jede
// Übersetzung und darin jedes Buch ist damit ein lückenloser rowid-Block, und
// die Ordnung nach rowid ist die nach Kapitel und Vers. FTS5 drückt einen
// rowid-Bereich in die Trefferliste, ein Gleichheitsfilter auf einer
// UNINDEXED-Spalte dagegen liest jede Trefferzeile aller fünf Übersetzungen:
// „und" in Luther kostete so 94 ms für die Zählung und 103 ms für die Liste,
// über den Bereich 1,6 und 0,2 ms (gemessen 02.09.2026). Beide Kommentare, dieser
// und der an `rebuildVersesFts`, benennen einander; wer den Aufbau ändert,
// ändert diese Annahme mit.
export const hasFtsTable =
  db
    .query("SELECT name FROM sqlite_master WHERE type='table' AND name='verses_fts'")
    .get() !== null;

export interface FtsBereich {
  readonly von: number;
  readonly bis: number;
}
type FtsBloecke = ReadonlyMap<string, { gesamt: FtsBereich; buecher: ReadonlyMap<number, FtsBereich> }>;

/**
 * Die rowid-Blöcke je Übersetzung und Buch, oder null, wenn der Index nicht so
 * liegt. Geprüft wird je Buch die Lückenlosigkeit (bis - von + 1 == n), je
 * Übersetzung der Anschluss der Bücher aneinander und über alle Übersetzungen
 * die Überschneidungsfreiheit. Eine Abfrage, 330 Gruppen, 111 ms beim Start
 * (gemessen 02.09.2026); dafür entfällt P4-seitig mehr, als das kostet.
 *
 * Kein Rückfall auf Gleichheitsfilter: Ein Pfad, den keine Datenbank aus diesem
 * Repository je beträte, wäre der stille Zweig, gegen den die Testsuite gebaut
 * ist. Liegt der Index anders, bleibt die Suche gesperrt und nennt den
 * Reparaturbefehl.
 */
function ermittleFtsBereiche(): FtsBloecke | null {
  const rows = db
    .query(
      "SELECT translation, book_id, MIN(rowid) AS von, MAX(rowid) AS bis, COUNT(*) AS n " +
        "FROM verses_fts GROUP BY translation, book_id ORDER BY translation, book_id"
    )
    .all() as Array<{ translation: string; book_id: number; von: number; bis: number; n: number }>;
  const out = new Map<string, { gesamt: { von: number; bis: number }; buecher: Map<number, FtsBereich> }>();
  let vorige: (typeof rows)[number] | null = null;
  for (const r of rows) {
    if (r.bis - r.von + 1 !== r.n) return null;
    const eintrag = out.get(r.translation);
    if (eintrag === undefined) {
      out.set(r.translation, { gesamt: { von: r.von, bis: r.bis }, buecher: new Map([[r.book_id, { von: r.von, bis: r.bis }]]) });
    } else {
      if (vorige === null || vorige.translation !== r.translation || r.von !== vorige.bis + 1) return null;
      eintrag.gesamt.bis = r.bis;
      eintrag.buecher.set(r.book_id, { von: r.von, bis: r.bis });
    }
    vorige = r;
  }
  const bloecke = [...out.values()].map((e) => e.gesamt).sort((a, b) => a.von - b.von);
  for (let i = 1; i < bloecke.length; i++) {
    if (bloecke[i]!.von <= bloecke[i - 1]!.bis) return null;
  }
  return out.size > 0 ? out : null;
}

export const ftsBereiche: FtsBloecke | null = hasFtsTable ? ermittleFtsBereiche() : null;
if (hasFtsTable && ftsBereiche === null) {
  console.error(
    "Der Volltextindex liegt nicht in zusammenhängenden Blöcken je Übersetzung und Buch; " +
      "die Suche bleibt gesperrt. Neu bauen mit: bun run build:fts"
  );
}
/** Ob die Volltextsuche verfügbar ist: Tabelle vorhanden und in Blöcken. */
export const hasFts = ftsBereiche !== null;

/** Der rowid-Block einer Übersetzung, optional eingeengt auf ein Buch; null,
 *  wenn diese Ausgabe das Buch nicht führt (dann sind es null Treffer). */
export function ftsBereich(translation: string, bookId: number | null): FtsBereich | null {
  const eintrag = ftsBereiche?.get(translation);
  if (eintrag === undefined) return null;
  if (bookId === null) return eintrag.gesamt;
  return eintrag.buecher.get(bookId) ?? null;
}

export const stmtSearchCount = hasFts
  ? db.prepare<{ n: number }, [string, number, number]>(
      "SELECT COUNT(*) as n FROM verses_fts WHERE verses_fts MATCH ? AND rowid BETWEEN ? AND ?"
    )
  : null;
export const stmtSearch = hasFts
  ? db.prepare<
      { book_id: number; chapter: number; verse: number; text: string },
      [string, number, number, number]
    >(
      "SELECT book_id, chapter, verse, highlight(verses_fts, 0, '⟦', '⟧') as text " +
        "FROM verses_fts WHERE verses_fts MATCH ? AND rowid BETWEEN ? AND ? ORDER BY rowid LIMIT ?"
    )
  : null;

// book_id und chapter reisen mit, damit ein Durchlauf sowohl die Gesamtzahl der
// Vorkommen als auch die Aufschlüsselung je Buch und Kapitel trägt: siehe den
// `verteilung`-Block in `handleSearch` (handlers/search.ts).
export const stmtSearchAll = hasFts
  ? db.prepare<{ book_id: number; chapter: number; text: string }, [string, number, number, number]>(
      "SELECT book_id, chapter, highlight(verses_fts, 0, '⟦', '⟧') as text " +
        "FROM verses_fts WHERE verses_fts MATCH ? AND rowid BETWEEN ? AND ? LIMIT ?"
    )
  : null;

// Das Zählen der Vorkommen liest jeden passenden Vers, deshalb ist es gedeckelt:
// Jenseits dieser Grenze entfällt das Feld, statt bezahlt zu werden. Breite
// Anfragen („der") laufen hinein, Wortstudien nie.
export const OCCURRENCE_SCAN_LIMIT = 1000;

// Treffermarker dürfen im Verstext selbst nicht vorkommen. Das naheliegende «…»
// stößt mit den eigenen Anführungszeichen der Übersetzungen zusammen: Menge
// führt sie in 8339 Versen, Schlachter in 887, und sie verschachteln andersherum
// (»Zitat«), sodass ein schließendes « sowohl für eine Zählung als auch für
// einen Menschen wie ein Marker aussieht. ⟦⟧ kommt in keiner der geführten
// Übersetzungen vor (geprüft 25.07.2026 an vieren, 05.08.2026 an Schlachter 2000).
// Muss mit den Trennzeichen der beiden `highlight()`-Aufrufe oben übereinstimmen.
export const HIT_OPEN = "⟦";

// --- Querverweise (OpenBible.info / TSK, optionale Tabelle) ----------------
export const hasXrefs =
  db
    .query(
      "SELECT name FROM sqlite_master WHERE type='table' AND name='cross_references'"
    )
    .get() !== null;

export const stmtXrefs = hasXrefs
  ? db.prepare<
      {
        to_book: number;
        to_chapter: number;
        to_verse: number;
        to_chapter_end: number;
        to_verse_end: number;
        votes: number;
      },
      [number, number, number, number]
    >(
      "SELECT to_book, to_chapter, to_verse, to_chapter_end, to_verse_end, votes " +
        "FROM cross_references WHERE from_book = ? AND from_chapter = ? AND from_verse = ? " +
        "ORDER BY votes DESC LIMIT ?"
    )
  : null;

/** Wie viele Verweise es zu einem Vers überhaupt gibt, unabhängig von `limit`.
 *  Ohne diese Zahl kürzte `bible_crossrefs` still: 1. Mose 1,1 führt 62
 *  Verweise, geliefert wurden 30 (Maximum) bzw. 10 (Vorgabe), und die Antwort
 *  sagte es nirgends (gemessen 06.08.2026 am gehosteten Dienst). Betroffen sind
 *  bei der Vorgabe 13 548 der 29 364 Verse mit Verweisen, beim Maximum 1166. */
export const stmtXrefsCount = hasXrefs
  ? db.prepare<{ n: number }, [number, number, number]>(
      "SELECT COUNT(*) AS n FROM cross_references " +
        "WHERE from_book = ? AND from_chapter = ? AND from_verse = ?"
    )
  : null;

// --- Parallelstellen (UBS Parallel Passage Database, optionale Tabelle) ----
// Wie bei den Querverweisen entscheidet das Vorhandensein der Tabelle. Der
// Wächter ist hier nicht Kosmetik: Die Notdatenbank oben deklariert allein
// `books`, `aliases` und `verses`, und ein `db.prepare` auf eine fehlende
// Tabelle wirft beim Import dieses Moduls, also bevor der Server überhaupt
// antworten kann. Jede vor diesem Stand aufgebaute Datenbank hat
// `parallel_passages` nicht.
export const hasParallels =
  db
    .query(
      "SELECT name FROM sqlite_master WHERE type='table' AND name='parallel_passages'"
    )
    .get() !== null;

/** Die Gruppen, in denen ein Vers Mitglied ist. Ein Vers kann in mehreren
 *  stehen: 51 Gruppen sind echte Teilmenge einer anderen, etwa Mt 19,4 = Mk 10,6
 *  innerhalb der Vierergruppe mit 1. Mose 1,27 (gemessen 22.08.2026). Beide sind
 *  Aussagen der Quelle, keine Dublette. */
export const stmtParallelGroups = hasParallels
  ? db.prepare<{ group_id: number }, [number, number, number, number]>(
      "SELECT DISTINCT group_id FROM parallel_passages " +
        "WHERE book_id = ? AND chapter = ? AND verse <= ? AND verse_end >= ? " +
        "ORDER BY group_id"
    )
  : null;

/** Alle Abschnitte einer Gruppe, in der Reihenfolge der Quelldatei. Ein Mitglied
 *  kann mehrere Zeilen haben, siehe `span_seq` in scripts/schema.ts. */
export const stmtParallelMembers = hasParallels
  ? db.prepare<
      {
        member_seq: number;
        span_seq: number;
        book_id: number;
        chapter: number;
        verse: number;
        verse_end: number;
        lang: string;
        locator: string;
      },
      [number]
    >(
      "SELECT member_seq, span_seq, book_id, chapter, verse, verse_end, lang, locator " +
        "FROM parallel_passages WHERE group_id = ? ORDER BY member_seq, span_seq"
    )
  : null;

/**
 * Die Verszahl eines Kapitels im hebräischen Grundtext.
 *
 * Gebraucht wird sie allein für den Vorbehalt zu den Parallelstellen: Die UBS
 * zählt im Alten Testament nach der hebräischen Bibel, die `verses`-Tabelle
 * folgt bolls.life, und 137 der 929 AT-Kapitel zählen deshalb verschieden
 * (gemessen 22.08.2026). Wo die Zahlen auseinandergehen, kann eine aufgelöste
 * Referenz auf einen anderen Vers zeigen, als die Quelle meint.
 *
 * Eine Abbildung von Vers zu Vers entsteht daraus nicht, und das ist dieselbe
 * Entscheidung wie bei den deutschen Ausgaben: Eine geschätzte Zuordnung wäre
 * schlimmer als keine. Ist `original_words` nicht geladen, bleibt der Vergleich
 * aus, und der Vorbehalt wird trotzdem genannt.
 */
export const stmtWlcKapitelLaenge = hasOriginal
  ? db.prepare<{ n: number }, [number, number]>(
      "SELECT MAX(verse) AS n FROM original_words " +
        "WHERE edition = 'wlc' AND book_id = ? AND chapter = ?"
    )
  : null;

// --- Fußnoten der Ausgaben (optionale Tabelle, import-schlachter2000.ts) ---
// Der Anmerkungsapparat einer gedruckten Ausgabe: wo sie selbst sagt, dass ihre
// Wiedergabe eine Wahl unter mehreren ist. Optional wie die übrigen
// Zusatztabellen, denn er kommt nicht aus dem freien Erstaufbau.
//
// Kapitelweise abgefragt, weil `bible_lookup` seine Verse ohnehin kapitelweise
// holt: Eine Abfrage je Vers wäre bei einem ganzen Kapitel bis zu 176 Abfragen
// für im Schnitt vier Treffer.
export const hasVerseNotes =
  db
    .query("SELECT name FROM sqlite_master WHERE type='table' AND name='verse_notes'")
    .get() !== null;

export const stmtVerseNotes = hasVerseNotes
  ? db.prepare<
      { verse: number; ref: string; text: string },
      [string, number, number]
    >(
      "SELECT verse, ref, text FROM verse_notes " +
        "WHERE translation = ? AND book_id = ? AND chapter = ? ORDER BY verse, seq"
    )
  : null;
