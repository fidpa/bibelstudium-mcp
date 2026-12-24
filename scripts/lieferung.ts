/**
 * Prüft, ob eine Lieferung des Grundtextes vollständig ist, bevor sie die
 * vorhandene Edition ersetzt.
 *
 * Die vier Grundtext-Skripte löschen die alte Edition und füllen sie neu. Bis
 * zum 24.12.2026 zählte keines nach: Antwortete die Quelle mit Status 200 und
 * einer HTML-Seite, einer leeren oder einer halben Datei, stand danach „Done! 0
 * word forms stored" da, der Lauf endete mit 0, und der Server sagte über
 * Johannes 3,16, der Vers fehle im Mehrheitstext (gemessen). Drei der vier Quellen
 * liegen auf einem beweglichen Zweig, eine Formatänderung trifft sie also
 * unangekündigt.
 */
import type { Database } from "bun:sqlite";

/**
 * Wirft, wenn ein Buch keine Wörter hat oder die Edition unter `mindestens`
 * bleibt. Vor `commit()` zu rufen: Der Aufrufer verwirft dann seine Kopie, und
 * der bisherige Bestand bleibt.
 *
 * Die Untergrenze liegt je Edition wenige Prozent unter dem gemessenen Stand.
 * Sie fängt eine halbe Datei bei einem der großen Bücher; ein halber
 * Philemonbrief ginge durch.
 */
export function pruefeWoerter(
  db: Database,
  edition: string,
  buecher: ReadonlyArray<readonly [string, number]>,
  mindestens: number
): number {
  const jeBuch = new Map(
    (
      db
        .query("SELECT book_id, COUNT(*) AS n FROM original_words WHERE edition = ? GROUP BY book_id")
        .all(edition) as Array<{ book_id: number; n: number }>
    ).map((r) => [r.book_id, r.n])
  );
  const leer = buecher.filter(([, id]) => !jeBuch.has(id)).map(([name]) => name);
  if (leer.length > 0) {
    throw new Error(`No words for ${leer.join(", ")} in edition '${edition}' — source format changed?`);
  }
  const gesamt = [...jeBuch.values()].reduce((a, b) => a + b, 0);
  if (gesamt < mindestens) {
    throw new Error(
      `Only ${gesamt} words for edition '${edition}', expected at least ${mindestens} — incomplete download?`
    );
  }
  return gesamt;
}

/** Einträge der beiden Strong-Wörterbücher, abgerundet: gemessen sind 5523
 *  griechische und 8674 hebräische (24.12.2026). */
const MIN_LEMMATA = { G: 5000, H: 8000 } as const;

/**
 * Baut aus einem Open-Scriptures-Wörterbuch die Abbildung Strong-Nummer →
 * Lemma. Zu wenige Einträge sind ein Fehler: Ohne sie speicherte der Lauf jedes
 * griechische Wort mit leerer Grundform und meldete Erfolg.
 */
export function parseStrongsLemmas(js: string, vorsatz: "G" | "H"): Map<string, string> {
  const map = new Map<string, string>();
  for (const m of js.matchAll(new RegExp(`"${vorsatz}(\\d+)":\\{[^}]*?"lemma":"([^"]+)"`, "g"))) {
    map.set(m[1]!, m[2]!);
  }
  if (map.size < MIN_LEMMATA[vorsatz]) {
    throw new Error(
      `Only ${map.size} Strong's ${vorsatz} entries parsed, expected at least ${MIN_LEMMATA[vorsatz]} — ` +
        "dictionary format changed?"
    );
  }
  return map;
}
