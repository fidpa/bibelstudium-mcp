/**
 * Dieselbe Nummer, ein anderer Vers: was die Werkzeuge sagen, wo Quelle und
 * Ausgabe verschieden zählen.
 *
 * Drei Zählungen treffen aufeinander. Die Querverweise zählen wie Luther 1912,
 * die Parallelstellen und der hebräische Grundtext nach der hebräischen Bibel,
 * und jede Ausgabe nach ihrem Druck. Bis zum 24.12.2026 stand mit Menge oder
 * Schlachter 2000 unter „Psalter 51,5" ein anderer Vers, als der Verweis meinte,
 * und keine Antwort sagte es. Das betrifft mehrere Werkzeuge zugleich, deshalb
 * ein eigenes Bündel.
 *
 * Wortlaut nur aus gemeinfreien Ausgaben; an der Schlachter 2000 wird allein die
 * Gestalt geprüft, und nur, wenn sie geladen ist.
 *
 * Einzeln lauffähig: `bun run tests/golden/zaehlung.ts`
 */
import { buendel, fahre } from "../lib/buendel.ts";
import { check, eq, has, hint, lacks, abschluss, type Json } from "../lib/zusicherungen.ts";

type Verweis = { stelle: string; zaehlung_abweichend?: boolean; text?: string };
const verweise = (j: Json | null) => (j?.verweise ?? []) as Verweis[];
const stelle = (j: Json | null, name: string) => verweise(j).find((v) => v.stelle === name);

export const zaehlungBuendel = buendel({
  name: "zaehlung",
  calls: {
    // Der Verweis auf Ps 51,5 meint „in sündlichem Wesen geboren": in Luther
    // 51,5, in Menge 51,7.
    roem5Mb: ["bible_crossrefs", { book: "Röm", chapter: 5, verse: 12, limit: 30, translation: "MB" }],
    roem5Lut: ["bible_crossrefs", { book: "Röm", chapter: 5, verse: 12, limit: 30, translation: "LUT" }],
    // Die abgefragte Stelle selbst zählt anders.
    ps51Mb: ["bible_crossrefs", { book: "Ps", chapter: 51, verse: 12, limit: 1, translation: "MB" }],
    // Pfingstzitat: hebräisch Joel 3,1, in Luther 2,28. In der einen Richtung
    // trifft die Nummer den falschen Vers, in der anderen fehlt die Gruppe.
    joel3Lut: ["bible_crossrefs", { book: "Joel", chapter: 3, verse: 1, limit: 1, translation: "LUT" }],
    joel2Lut: ["bible_crossrefs", { book: "Joel", chapter: 2, verse: 28, limit: 1, translation: "LUT" }],
    // Menge zählt Joel hebräisch: Der Vorbehalt darf nichts Falsches behaupten,
    // und der Verweis der Quelle („Joel 2,28-32") findet hier keinen Vers.
    apg2Mb: ["bible_crossrefs", { book: "Apg", chapter: 2, verse: 17, limit: 1, translation: "MB" }],
    gal1Mb: ["bible_crossrefs", { book: "Galater", chapter: 1, verse: 9, translation: "MB", limit: 30 }],
    // Ein Kapitel, das die Quelle gar nicht führt.
    joel4Mb: ["bible_crossrefs", { book: "Joel", chapter: 4, verse: 1, translation: "MB" }],
    // 4. Mose 16 zählt Luther länger als der hebräische Text (50 gegen 35).
    tim2Lut: ["bible_crossrefs", { book: "2Tim", chapter: 2, verse: 19, limit: 1, translation: "LUT" }],
    origPs51: ["bible_original", { book: "Ps", chapter: 51, verse: 5 }],
    origPs51Bereich: ["bible_original", { book: "Ps", chapter: 51, verses: "5-6" }],
    origPs1: ["bible_original", { book: "Ps", chapter: 1, verse: 1 }],
    origJoh: ["bible_original", { book: "Joh", chapter: 3, verse: 16 }],
    konkHebr: ["bible_concordance", { strong: "H2342", limit: 1 }],
    konkGriech: ["bible_concordance", { strong: "G26", limit: 1 }],
  },
  pruefe({ res }) {
    const mb = stelle(res.roem5Mb.json, "Psalter 51,5");
    const lut = stelle(res.roem5Lut.json, "Psalter 51,5");
    eq("Röm 5,12 (Menge): Ps 51,5 trägt die Marke", mb?.zaehlung_abweichend, true);
    has("Röm 5,12 (Luther): Ps 51,5 ist der gemeinte Vers", lut?.text ?? "", "in sündlichem Wesen geboren");
    lacks("Röm 5,12 (Menge): darunter steht ein anderer", mb?.text ?? "", "geboren");
    eq("Röm 5,12 (Menge): ein NT-Ziel trägt keine Marke", stelle(res.roem5Mb.json, "Römer 5,19")?.zaehlung_abweichend, undefined);
    const markiert = verweise(res.roem5Mb.json).filter((v) => v.zaehlung_abweichend).length;
    has(
      "Röm 5,12 (Menge): der Hinweis nennt die Zahl der Marken",
      hint(res.roem5Mb.json),
      `Bei ${markiert} von ${verweise(res.roem5Mb.json).length} Verweisen ('zaehlung_abweichend')`
    );
    has("Röm 5,12 (Menge): nennt die Ausgabe zum Gegenprüfen", hint(res.roem5Mb.json), "Luther 1912 zählt wie die Quelle");
    eq("Luther: keine einzige Marke", verweise(res.roem5Lut.json).filter((v) => v.zaehlung_abweichend).length, 0);
    lacks("Luther: kein Satz zur Zählung der Verweise", hint(res.roem5Lut.json), "zaehlung_abweichend");

    has("Ps 51 (Menge): die abgefragte Stelle zählt anders", hint(res.ps51Mb.json), "anders als die Quelle der Querverweise");
    lacks("Ps 51 (Menge): zählt wie die hebräische Bibel", hint(res.ps51Mb.json), "anders als die hebräische Bibel");
    for (const [name, r] of [["3,1", res.joel3Lut], ["2,28", res.joel2Lut]] as const) {
      has(`Joel ${name} (Luther): warnt vor den Parallelstellen`, hint(r.json), "anders als die hebräische Bibel");
      lacks(`Joel ${name} (Luther): nicht vor den Verweisen`, hint(r.json), "anders als die Quelle der Querverweise");
    }

    const h = hint(res.apg2Mb.json);
    has("Apg 2,17 (Menge): Zählweise der Parallelstellen genannt", h, "nach der Zählung der hebräischen Bibel");
    has("Apg 2,17 (Menge): hier stimmt die Verszahl", h, "stimmt mit dieser Ausgabe überein");
    lacks("Apg 2,17 (Menge): behauptet keine Verschiebung", h, "um Verse verschoben sein");
    eq("Apg 2,17 (Menge): Joel 2,28-32 ohne Text", stelle(res.apg2Mb.json, "Joel 2,28-32")?.text, undefined);
    has("Apg 2,17 (Menge): sagt, warum der Text fehlt", h, "Unter der Versnummer von 1 der Verweise führt diese Ausgabe keinen Vers");

    // Dasselbe bei einem Ziel über die Kapitelgrenze: Menge führt 5. Mose 12,32
    // nicht, und dieser Zweig holt den Text auf anderem Weg.
    eq("Gal 1,9 (Menge): 5. Mose 12,32 ohne Text", stelle(res.gal1Mb.json, "5 Mose 12,32 – 13,11")?.text, undefined);
    has("Gal 1,9 (Menge): sagt, warum der Text fehlt", hint(res.gal1Mb.json), "Unter der Versnummer von 1 der Verweise");

    eq("Joel 4,1 (Menge): kein Fehler", res.joel4Mb.isError, false);
    has("Joel 4,1 (Menge): leer, und der Grund steht dabei", hint(res.joel4Mb.json), "können bei einem Nachbarvers stehen");

    const parallelen = (res.tim2Lut.json?.parallelen as Json | undefined)?.gruppen as Array<{ stellen: Json[] }> | undefined;
    const num = parallelen?.flatMap((g) => g.stellen).find((s) => s.locator === "NUM 16:5");
    eq("2Tim 2,19: NUM 16:5 trägt die Marke, wo die Ausgabe länger zählt", num?.zaehlung_abweichend, true);

    for (const [name, r] of [["ein Vers", res.origPs51], ["Bereich", res.origPs51Bereich]] as const) {
      has(`Ps 51 im Grundtext (${name}): nennt die Zählung`, hint(r.json), "folgt der Zählung der hebräischen Bibel");
      has(`Ps 51 im Grundtext (${name}): nennt Luther`, hint(r.json), "Luther 1912");
      lacks(`Ps 51 im Grundtext (${name}): nennt Menge nicht`, hint(r.json), "Menge");
    }
    lacks("Ps 1 im Grundtext: überall gleich lang, kein Satz", hint(res.origPs1.json), "Zählung der hebräischen Bibel");
    lacks("Joh 3 im Grundtext: kein Satz", hint(res.origJoh.json), "Zählung der hebräischen Bibel");
    has("Konkordanz H2342: nennt die Zählung", hint(res.konkHebr.json), "Zählung der hebräischen Bibel");
    lacks("Konkordanz G26: kein Satz", hint(res.konkGriech.json), "Zählung der hebräischen Bibel");
    check("Röm 5,12 (Menge): die Marke steht nicht überall", markiert > 0 && markiert < verweise(res.roem5Mb.json).length);
  },
});

if (import.meta.main) {
  await fahre([zaehlungBuendel]);
  abschluss();
}
