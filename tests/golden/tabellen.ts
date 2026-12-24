/**
 * Die Nachschlagetabellen im Prozess: Kürzel für Ausgaben und Editionen, die
 * Morphologiedekoder, die Umformung des Suchausdrucks.
 *
 * Ein vertauschter Eintrag in so einer Tabelle ergibt eine Antwort, die richtig
 * aussieht: „receptus" auf den Mehrheitstext gelegt, Perfekt und Plusquamperfekt
 * verwechselt. Einzelne Aufrufe fanden das nicht, sechs solche Einbauten blieben
 * am 24.12.2026 grün. Die Erwartungen stehen hier ausgeschrieben und werden
 * nicht aus `src/` geholt: Ein Vergleich mit der Tabelle, die er prüfen soll,
 * ist immer grün.
 *
 * Einzeln lauffähig: `bun run tests/golden/tabellen.ts`
 */
import { buendel, fahre } from "../lib/buendel.ts";
import { check, eq, abschluss } from "../lib/zusicherungen.ts";
import { db } from "../../src/db.ts";
import { resolveEdition } from "../../src/editions.ts";
import { buildFtsQuery } from "../../src/handlers/search.ts";
import { decodeHebrew, decodeParse, decodeRobinson } from "../../src/morphology.ts";
import { resolveTranslation } from "../../src/translations.ts";
import { resolveBook } from "../../src/werkzeug-helfer.ts";

const AUSGABEN: Record<string, readonly string[]> = {
  LUT: ["lut", "luther", "luther1912", "LUT", " Luther "],
  SCH: ["sch", "schlachter", "schlachter1951"],
  ELB: ["elb", "elberfelder", "elberfelder1871"],
  MB: ["mb", "menge", "menge1939"],
  SLT: ["slt", "sch2000", "schlachter2000"],
};
const EDITIONEN: Record<string, readonly string[]> = {
  byzantine: ["byzantine", "byz", "mehrheitstext", "mehrheit", "majority", "mt"],
  sblgnt: ["sblgnt", "sbl", "kritisch", "nestle-aland", "na"],
  tr: ["tr", "textusreceptus", "textus-receptus", "receptus", "scrivener"],
  wlc: ["wlc", "masoretisch", "hebräisch", "hebraeisch", "hebrew", "masoretic"],
};

/** Robinson: jedes Tempus, jeder Modus, jedes Genus verbi mindestens einmal. */
const ROBINSON: Record<string, string> = {
  "V-PAI-1S": "Verb Präsens Aktiv Indikativ 1. Person Singular",
  "V-IAI-3P": "Verb Imperfekt Aktiv Indikativ 3. Person Plural",
  "V-FMI-3S": "Verb Futur Medium Indikativ 3. Person Singular",
  "V-AAN": "Verb Aorist Aktiv Infinitiv",
  "V-RPI-3S": "Verb Perfekt Passiv Indikativ 3. Person Singular",
  "V-LAI-3S": "Verb Plusquamperfekt Aktiv Indikativ 3. Person Singular",
  "V-2AAM-2S": "Verb Aorist Aktiv Imperativ 2. Person Singular",
  "V-2LAI-3S": "Verb Plusquamperfekt Aktiv Indikativ 3. Person Singular",
  "V-PAS-3S": "Verb Präsens Aktiv Konjunktiv 3. Person Singular",
  "V-2ADO-3S": "Verb Aorist Deponens (Med.) Optativ 3. Person Singular",
  "V-PAP-NSM": "Verb Präsens Aktiv Partizip Nominativ Singular maskulin",
  "PRT-N": "Partikel Negation",
};
/** OSHB: hebräische und aramäische Stämme, beide Partizipien. */
const HEBRAEISCH: Record<string, string> = {
  HVqp3ms: "Verb Qal Perfekt 3. Person maskulin Singular",
  AVqp3mp: "Verb Peal Perfekt 3. Person maskulin Plural",
  AVhp3ms: "Verb Hafel Perfekt 3. Person maskulin Singular",
  HVqrmsa: "Verb Qal Partizip aktiv maskulin Singular absolut",
  HVqsmsa: "Verb Qal Partizip passiv maskulin Singular absolut",
  HVqc: "Verb Qal Infinitiv konstrukt",
  HNcmpc: "Substantiv maskulin Plural konstrukt",
};

export const tabellenBuendel = buendel({
  name: "tabellen",
  calls: {},
  pruefe() {
    for (const [code, kuerzel] of Object.entries(AUSGABEN)) {
      for (const k of kuerzel) eq(`Ausgabe „${k}“`, resolveTranslation(k), code);
    }
    for (const [edition, kuerzel] of Object.entries(EDITIONEN)) {
      for (const k of kuerzel) eq(`Edition „${k}“`, resolveEdition(k), edition);
    }
    // Geerbte Eigenschaften eines gewöhnlichen Objekts sind keine Kürzel.
    for (const k of ["constructor", "__proto__", "quatsch"]) {
      eq(`Ausgabe „${k}“: unbekannt`, resolveTranslation(k), null);
      eq(`Edition „${k}“: unbekannt`, resolveEdition(k), null);
    }

    for (const [code, erwartet] of Object.entries(ROBINSON)) eq(`Robinson ${code}`, decodeRobinson(code), erwartet);
    for (const [code, erwartet] of Object.entries(HEBRAEISCH)) eq(`OSHB ${code}`, decodeHebrew(code), erwartet);
    // Und über den ganzen Bestand: Kein Dekoder lässt ein Zeichen ungelöst.
    for (const [edition, dekoder] of [
      ["wlc", decodeHebrew],
      ["byzantine", decodeRobinson],
      ["tr", decodeRobinson],
      ["sblgnt", decodeParse],
    ] as const) {
      const codes = (
        db.query("SELECT DISTINCT parse FROM original_words WHERE edition = ?").all(edition) as Array<{ parse: string }>
      ).map((r) => r.parse);
      const offen = codes.filter((c) => dekoder(c).includes("?"));
      check(`${edition}: Codes sind da`, codes.length > 400, `${codes.length}`);
      eq(`${edition}: jeder Code aufgelöst`, offen.slice(0, 5).join(), "");
    }

    // Ein Buchname, der kein Alias ist, trifft nur am Anfang eines Wortes.
    for (const [eingabe, buch] of [
      ["Ga", 48],
      ["He", 26],
      ["Kor", 46],
      ["Chronik", 13],
      ["Offenb", 66],
      ["Bar", null],
      ["Ohannes", null],
      ["1%", null],
    ] as const) {
      eq(`Buchsuche „${eingabe}“`, resolveBook(eingabe), buch);
    }

    // Der FTS5-Ausdruck: was ein `*`, eine Phrase und ein zerlegter Umlaut werden.
    for (const [eingabe, match, stern] of [
      ["Hirte mangeln", '"Hirte" "mangeln"', false],
      ["lieb*", '"lieb" *', false],
      ['"Gnade um Gnade"', '"Gnade um Gnade"', false],
      ['"Gnade um Gna*"', '"Gnade um Gna" *', false],
      ['"Gnade um Gna"* Fülle', '"Gnade um Gna" * "Fülle"', false],
      ["„Gnade um Gnade“", '"Gnade um Gnade"', false],
      ["»Gnade um Gnade«", '"Gnade um Gnade"', false],
      ["f\u0075\u0308hrte", '"führte"', false],
      ['"Gna* um Gnade"', '"Gna um Gnade"', true],
      ["* Gnade", '"Gnade"', true],
    ] as const) {
      const q = buildFtsQuery(eingabe);
      eq(`Suchausdruck ${eingabe}`, q?.match, match);
      eq(`Suchausdruck ${eingabe}: übergangener Stern`, q?.sternUebergangen, stern);
    }
    eq("Suchausdruck ohne Wort", buildFtsQuery('"*"'), null);
  },
});

if (import.meta.main) {
  await fahre([tabellenBuendel]);
  abschluss();
}
