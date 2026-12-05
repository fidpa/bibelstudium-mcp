/**
 * Das Werkzeug `bible_versification`: Wie zählen die geladenen Ausgaben ein
 * Buch, Kapitel für Kapitel?
 *
 * Gebaut für einen Client, der vor dem Zitieren aus einem Buch dessen Zählung
 * vermisst: Dieselbe Stellenangabe trifft je Ausgabe eine andere Textstelle,
 * wo die Ausgaben verschieden zählen. Joel hat in Elberfelder, Luther und
 * Schlachter 1951 drei Kapitel, in Menge und Schlachter 2000 vier; Maleachi
 * umgekehrt (gemessen 05.12.2026). Bisher ließ sich das nur Kapitel für Kapitel
 * über `bible_lookup` ertasten.
 *
 * **Gezählt wird, was die Datenquelle führt.** Elberfelder, Luther und
 * Schlachter 1951 kommen von bolls.life und zählen dort teils anders als der
 * deutsche Druck (Psalm 3 hat 8 Verse statt 9). Der `hinweis` sagt das in jeder
 * Antwort, ebenso, dass gleiche Verszahl keinen gleichen Inhalt belegt.
 *
 * Bewusst nicht enthalten: eine Zuordnung von Vers zu Vers über die Ausgaben.
 * Sie bräuchte eine geprüfte Versifikationstabelle; die Abwägung steht in
 * `docs/ENTSCHEIDUNGEN.md`. Ebenso keine Wortzahlen je Kapitel: Gemessen
 * trennten sie verschobene von gleich gezählten Kapiteln nicht (Hiob 39 und
 * Hiob 24 im selben Verhältnis).
 *
 * Eine Größengrenze braucht es nicht: Die Antwort ist durch die Zahl der Kapitel
 * begrenzt. Für die Psalmen, das Buch mit den meisten Kapiteln, misst ihr Text
 * 33 709 Zeichen, für Joel 1540 (gemessen 05.12.2026).
 */

import { availableTranslations, stmtBuchZaehlung } from "../db.ts";
import { TRANSLATIONS, type TranslationCode } from "../translations.ts";
import { findeBuch } from "../stellen-parser.ts";
import {
  bookNotFound,
  errorResult,
  getBookDisplayName,
  jsonResult,
  leeresErgebnis,
  requireBookName,
} from "../werkzeug-helfer.ts";

const bookRequired = `Error: 'book' is required (e.g. 'Joel', 'Ps', '1. Mose')`;

const HINWEIS =
  "Die Verszahlen sind die Zählung der Datenquelle und können von einer gedruckten Ausgabe abweichen. " +
  "Gleiche Verszahl in einem Kapitel belegt nicht, dass die Ausgaben dort denselben Text unter denselben " +
  "Nummern führen; 'folgekapitel_abweichend' markiert ein Kapitel, dessen Folgekapitel anders zählt. " +
  "'fehlt_in' nennt Ausgaben, die das Kapitel nicht führen; ein solches Kapitel gilt als abweichend. " +
  "'luecken' nennt je Ausgabe, wie viele Versnummern unterhalb der höchsten im Kapitel fehlen.";

interface KapitelZeile {
  kapitel: number;
  verse: Partial<Record<TranslationCode, number>>;
  luecken?: Partial<Record<TranslationCode, number>>;
  fehlt_in?: TranslationCode[];
  abweichend: boolean;
  folgekapitel_abweichend?: boolean;
}

export function handleVersification(args: { book?: unknown }) {
  const geprueft = requireBookName(args.book, bookRequired);
  if ("error" in geprueft) return errorResult(geprueft.error, "eingabe");
  // Exakt wie im Feld `stelle`: Eine Auskunft über die Zählung eines Buchs, die
  // still ein anderes Buch vermisst, sähe richtig aus.
  const buch = findeBuch(geprueft.book);
  if (buch === null) return bookNotFound(geprueft.book.trim());
  const { bookId } = buch;

  // Reihenfolge der Registry, nicht die der Datenbank.
  const ausgaben = (Object.keys(TRANSLATIONS) as TranslationCode[]).filter((t) =>
    availableTranslations.has(t)
  );
  const jeKapitel = new Map<number, Map<TranslationCode, { n: number; anzahl: number }>>();
  for (const t of ausgaben) {
    for (const z of stmtBuchZaehlung.all(t, bookId)) {
      let zeile = jeKapitel.get(z.chapter);
      if (zeile === undefined) jeKapitel.set(z.chapter, (zeile = new Map()));
      zeile.set(t, { n: z.n, anzahl: z.anzahl });
    }
  }

  const nummern = [...jeKapitel.keys()].sort((a, b) => a - b);
  const kapitel: KapitelZeile[] = nummern.map((nr) => {
    const zeile = jeKapitel.get(nr)!;
    const verse: Partial<Record<TranslationCode, number>> = {};
    const luecken: Partial<Record<TranslationCode, number>> = {};
    const fehlt: TranslationCode[] = [];
    for (const t of ausgaben) {
      const z = zeile.get(t);
      if (z === undefined) {
        fehlt.push(t);
        continue;
      }
      verse[t] = z.n;
      if (z.anzahl < z.n) luecken[t] = z.n - z.anzahl;
    }
    const zahlen = new Set(Object.values(verse));
    return {
      kapitel: nr,
      verse,
      ...(Object.keys(luecken).length > 0 ? { luecken } : {}),
      ...(fehlt.length > 0 ? { fehlt_in: fehlt } : {}),
      abweichend: zahlen.size > 1 || fehlt.length > 0,
    };
  });
  // Das Folgekapitel nach seiner Nummer, nicht nach der Position: Fehlt eine
  // Nummer in allen Ausgaben, gibt es kein Folgekapitel zu vergleichen.
  const abweichendNr = new Set(kapitel.filter((k) => k.abweichend).map((k) => k.kapitel));
  const letztes = nummern[nummern.length - 1];
  for (const k of kapitel) {
    if (k.kapitel === letztes) continue;
    k.folgekapitel_abweichend = !k.abweichend && abweichendNr.has(k.kapitel + 1);
  }

  // Ein Buch ohne einen einzigen Vers gibt es nur in einer unvollständigen
  // Datenbank; die Null ist dann die Auskunft, kein Fehler.
  return (nummern.length === 0 ? leeresErgebnis : jsonResult)({
    book: getBookDisplayName(bookId),
    uebersetzungen: ausgaben,
    kapitel_anzahl: kapitel.length,
    kapitel_abweichend: [...abweichendNr],
    kapitel,
    hinweis: HINWEIS,
  });
}
