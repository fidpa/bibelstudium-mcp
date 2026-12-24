#!/usr/bin/env bun
/**
 * Lädt den byzantinischen Mehrheitstext (Robinson-Pierpont 2018) samt
 * morphologischer Bestimmung und Strong-Nummern in die lokale SQLite-Datenbank,
 * und zwar als *primäre* Edition in `original_words` (edition = 'byzantine').
 *
 * Aufruf (nachdem download.ts die bible.db gebaut hat):
 *   bun run download-byz.ts
 *
 * Text, Morphologie und Strong-Nummern: Robinson-Pierpont Byzantine Textform
 *   2018, frei verbreitbar (Public Domain),
 *   https://github.com/byztxt/byzantine-majority-text
 *   Geladen wird `master`; das Repo trägt laut seinem README seit Release 3.0.0
 *   die Ausgabe 2018 (aktuell v3.3.2 vom 31.12.2024, der geladene Pfad zuletzt
 *   am 31.05.2023 geändert; geprüft 02.09.2026). Bis dahin stand hier „2005";
 *   der unakzentuierte Text beider Ausgaben gilt laut README als nahezu gleich.
 * Strong-Nummer → griechisches Lemma: Open Scriptures Strong's Greek
 *   Dictionary, CC-BY-SA, https://github.com/openscriptures/strongs
 *
 * TEXTTYP: Dies ist der Mehrheitstext (byzantinische Textform), den Roger Liebi
 * und die Mehrheitstext-Position für den verlässlichen Grundtext halten; er
 * enthält etwa das Comma Johanneum (1Joh 5,7) NICHT. Er ist die VOREINSTELLUNG
 * von bible_original; das kritische SBLGNT liegt als sekundäre Edition daneben
 * (download-morph.ts).
 *
 * ERGÄNZEND: fasst allein `original_words` an (edition 'byzantine').
 */

import { ensureOriginalWordsSchema } from "./schema.ts";
import { DB_PATH } from "../src/db-path.ts";
import { holeText, sleep } from "./hole.ts";
import { alsSkript, berichteGroesse } from "./lauf.ts";
import { openAtomicDb } from "./atomic-db.ts";
import { parseStrongsLemmas, pruefeWoerter } from "./lieferung.ts";
import { createSourceDigest, writeProvenance } from "./provenance.ts";

// Fest auf den Commit des Tags v3.3.4: Mit v4.0.0 (26.11.2026) hat die Quelle ihre
// Dateien umgezogen, und der Pfad auf dem Hauptzweig antwortet mit 404. Der Stand
// hier ist byteweise der, den quellen-pruefsummen.json festhält. Die neue Ausgabe
// ändert laut ihrer README Formcodes; ein Umstieg will eigens geprüft sein.
const CSV_BASE =
  "https://raw.githubusercontent.com/byztxt/byzantine-majority-text/3b2b0806cc8af4144313ea70ec9cf654141e5996/csv-unicode/strongs/with-parsing";
// Unter diesem Namen steht die Quelle in `provenance` und im Manifest. Er bleibt,
// damit auch eine vor dem Umzug geladene Datenbank prüfbar ist.
const CSV_QUELLE =
  "https://raw.githubusercontent.com/byztxt/byzantine-majority-text/master/csv-unicode/strongs/with-parsing/*.csv";
const STRONGS_URL =
  "https://raw.githubusercontent.com/openscriptures/strongs/master/greek/strongs-greek-dictionary.js";
const DELAY_MS = 120;

// Dateiname der byzantinischen CSV (Buchabkürzung) → bolls.life-book_id (40 bis 66).
const BOOKS: ReadonlyArray<readonly [string, number]> = [
  ["MAT", 40], ["MAR", 41], ["LUK", 42], ["JOH", 43], ["ACT", 44], ["ROM", 45],
  ["1CO", 46], ["2CO", 47], ["GAL", 48], ["EPH", 49], ["PHP", 50], ["COL", 51],
  ["1TH", 52], ["2TH", 53], ["1TI", 54], ["2TI", 55], ["TIT", 56], ["PHM", 57],
  ["HEB", 58], ["JAM", 59], ["1PE", 60], ["2PE", 61], ["1JO", 62], ["2JO", 63],
  ["3JO", 64], ["JUD", 65], ["REV", 66],
];

const fetchText = (url: string): Promise<string> => holeText(url);

/** Gemessen sind 140 149 Wörter (24.12.2026). */
const MIN_WOERTER = 135_000;

// Ein Token je Vers hat die Form: WORTFORM  STRONG  {MORPH}
const TOKEN_RE = /(\S+)\s+(\d+)\s+\{([^}]+)\}/g;

export async function main(): Promise<void> {
  console.log("=== Byzantine Majority Text (Robinson-Pierpont, primary edition) Download ===");
  console.log(`Database: ${DB_PATH}`);

  console.log("Fetching Strong's Greek lemmas…");
  const dStrongs = createSourceDigest(STRONGS_URL);
  const strongsJs = await fetchText(STRONGS_URL);
  dStrongs.add(strongsJs);
  const lemmas = parseStrongsLemmas(strongsJs, "G");
  console.log(`  ${lemmas.size} Strong's lemmas loaded`);
  const dCsv = createSourceDigest(CSV_QUELLE);

  const { db, commit, abort } = openAtomicDb(DB_PATH);
  try {
  ensureOriginalWordsSchema(db);
  db.exec("DELETE FROM original_words WHERE edition = 'byzantine'");

  const insert = db.prepare(
    `INSERT INTO original_words
       (edition, book_id, chapter, verse, word_index, surface, lemma, strong, pos, parse, lang)
     VALUES ('byzantine', ?, ?, ?, ?, ?, ?, ?, '', ?, 'grc')`
  );

  let totalWords = 0;

  for (const [abbrev, bookId] of BOOKS) {
    const csv = await fetchText(`${CSV_BASE}/${abbrev}.csv`);
    dCsv.add(csv);
    const lines = csv.split("\n");
    let fileWords = 0;

    db.transaction(() => {
      for (const line of lines) {
        // Robustes Zerlegen: kapitel,vers,<text>. Der Text selbst enthält keine
        // Kommata; sicherheitshalber wird trotzdem nur an den ersten beiden
        // getrennt.
        const c1 = line.indexOf(",");
        const c2 = line.indexOf(",", c1 + 1);
        if (c1 < 0 || c2 < 0) continue;
        const chapter = parseInt(line.slice(0, c1), 10);
        const verse = parseInt(line.slice(c1 + 1, c2), 10);
        if (!Number.isInteger(chapter) || !Number.isInteger(verse)) continue; // Kopfzeile
        const text = line.slice(c2 + 1);

        let wordIndex = 0;
        TOKEN_RE.lastIndex = 0;
        let m: RegExpExecArray | null;
        while ((m = TOKEN_RE.exec(text)) !== null) {
          const surface = m[1]!;
          const strong = m[2]!;
          const morph = m[3]!;
          const lemma = lemmas.get(strong) ?? "";
          insert.run(bookId, chapter, verse, wordIndex, surface, lemma, strong, morph);
          wordIndex++;
          fileWords++;
          totalWords++;
        }
      }
    })();

    console.log(`  ${abbrev} → book ${bookId}: ${fileWords} words`);
    await sleep(DELAY_MS);
  }

  const anzahl = pruefeWoerter(db, "byzantine", BOOKS, MIN_WOERTER);
  console.log(`\nDone! ${anzahl} Byzantine word forms stored (imported ${totalWords}).`);

  writeProvenance(db, "download-byz.ts", [dStrongs, dCsv]);
  commit();
  } catch (err) {
    abort();
    throw err;
  }

  berichteGroesse(DB_PATH);
}

// Nur bei direktem Aufruf ausführen. setup.ts importiert main(), damit der
// Server die Datenbank selbst aufbauen kann; ein Import darf keinen Download
// starten.
if (import.meta.main) alsSkript(main, "Download failed:");
