/**
 * Das Werkzeug `bible_concordance`: alle Vorkommen eines Wortes des Grundtextes
 * in einer Edition, gefunden über die Strong-Nummer oder das genaue Lemma,
 * samt Auswertung nach Büchern und Formen.
 *
 * Der Lemma-Index unten gehört hierher und nirgendwo sonst hin: Er ist die
 * einzige Stelle, an der ein Lemma aus fremder Hand auf die abgelegte
 * Schreibweise trifft, und sein Zwischenspeicher hat genau diesen einen Leser.
 */

import {
  type KonkordanzZeile,
  availableEditions,
  editionsWithStrong,
  db,
  stmtConcordLemma,
  stmtConcordStrong,
  stmtStrongDef,
} from "../db.ts";
import { DATASET_QUELLEN, EDITION_META, quellen } from "../editions.ts";
import {
  type LimitGrenzen,
  MAX_LEMMA_LENGTH,
  ZAEHLUNG_WLC,
  clampLimit,
  editionFuerTestament,
  errorResult,
  getBookDisplayName,
  jsonResult,
  leeresErgebnis,
} from "../werkzeug-helfer.ts";

/** Vorgabe und Obergrenze von `limit`; `server.ts` liest Beschreibung und
 *  `default` von hier. Bis zum 02.09.2026 klemmte der Handler auf eine nackte
 *  200 und sagte an der Obergrenze nichts, während bible_search dort seit dem
 *  06.08.2026 den Ausweg nennt. */
export const CONCORDANCE_LIMIT: LimitGrenzen = { vorgabe: 50, max: 200 };

// Lemmata mit kombinierenden Zeichen (hebräische Nikkud, griechische Akzente)
// können sich zwischen den abgelegten Daten und der Eingabe eines Aufrufers in
// der Reihenfolge der Codepunkte unterscheiden und dabei kanonisch gleichwertig
// sein. Solche Fehlgriffe löst eine bei Bedarf gebaute Abbildung je Edition auf,
// von NFC-normalisiert auf abgelegtes Lemma (einmal je Edition gebaut, rund
// 10 000 Einträge).
const lemmaIndexCache = new Map<string, Map<string, string>>();
function findStoredLemma(edition: string, lemma: string): string | null {
  let idx = lemmaIndexCache.get(edition);
  if (idx === undefined) {
    idx = new Map();
    const rows = db
      .query("SELECT DISTINCT lemma FROM original_words WHERE edition = ?")
      .all(edition) as Array<{ lemma: string }>;
    for (const r of rows) idx.set(r.lemma.normalize("NFC"), r.lemma);
    lemmaIndexCache.set(edition, idx);
  }
  return idx.get(lemma.normalize("NFC")) ?? null;
}

const HEBR_KONSONANTEN = /[^\u05D0-\u05EA]/g;
/** Der längste Abschnitt eines Wortes zwischen den OSHB-Trennern: ohne „und"
 *  oder „in" davor bleibt der Namensteil selbst. */
function namensteil(surface: string): string {
  return surface
    .split("/")
    .map((s) => s.replace(HEBR_KONSONANTEN, ""))
    .reduce((a, b) => (b.length > a.length ? b : a), "");
}

/**
 * Fasst die Zeilen eines mehrteiligen hebräischen Namens zu einem Vorkommen
 * zusammen.
 *
 * Der WLC führt „Bethlehem" als zwei Wörter mit derselben Strong-Nummer. Als
 * Zeilen gezählt stand der Name 82-mal da statt 41-mal; betroffen sind 791
 * Zeilen bei 254 Nummern (gemessen 24.12.2026). Gesammelt wird, bis die
 * Konsonanten des Lemmas erreicht sind. Die Zahl seiner Wörter taugt nicht als
 * Maß: Nergal-Sarezer hat im Lemma zwei Teile und im Text drei, Immanuel einen
 * und zwei. Einfach alle Nachbarn gleicher Nummer zu verbinden ginge ebenso
 * fehl, in 1. Chronik 8,34 steht Merib-Baal zweimal hintereinander.
 */
export function fasseNamenZusammen(rows: readonly KonkordanzZeile[]): KonkordanzZeile[] {
  const out: KonkordanzZeile[] = [];
  for (let i = 0; i < rows.length; ) {
    const erste = rows[i]!;
    const ziel = erste.lemma.replace(HEBR_KONSONANTEN, "");
    // Maqqef oder Leerzeichen im Lemma. Ohne sie zählt nur, was das Lemma genau
    // fortsetzt, sonst verschmölzen zwei gleiche Wörter hintereinander.
    const mehrteilig = /[\s\u05BE]/.test(erste.lemma);
    let bisher = namensteil(erste.surface);
    const teile = [erste.surface];
    let j = i + 1;
    for (; j < rows.length; j++) {
      const r = rows[j]!;
      const nachbar =
        r.book_id === erste.book_id && r.chapter === erste.chapter && r.verse === erste.verse &&
        r.word_index === erste.word_index + teile.length && r.strong === erste.strong && r.lemma === erste.lemma;
      if (!nachbar) break;
      const teil = namensteil(r.surface);
      if (mehrteilig ? bisher.length >= ziel.length : !ziel.startsWith(bisher + teil)) break;
      bisher += teil;
      teile.push(r.surface);
    }
    out.push(teile.length === 1 ? erste : { ...erste, surface: teile.join(" ") });
    i = j;
  }
  return out;
}

/** Wie viele Strong-Nummern ein Lemma trägt, die häufigste zuerst; Wörter ohne
 *  Nummer unter der leeren Zeichenkette. */
function nummernNachHaeufigkeit(rows: readonly KonkordanzZeile[]): Array<[string, number]> {
  const zahl = new Map<string, number>();
  for (const r of rows) zahl.set(r.strong, (zahl.get(r.strong) ?? 0) + 1);
  return [...zahl].sort((a, b) => b[1] - a[1]);
}

/**
 * Bedient das Werkzeug `bible_concordance`: alle Vorkommen eines Wortes des
 * Grundtextes (über die Strong-Nummer oder das genaue Lemma) in einer Edition,
 * samt Auswertung.
 */
export function handleConcordance(args: {
  strong?: unknown;
  lemma?: unknown;
  texttyp?: unknown;
  limit?: unknown;
}) {
  if (!stmtConcordStrong || !stmtConcordLemma || availableEditions.size === 0) {
    return errorResult(
      "Urtext-Daten nicht geladen. Bitte zuerst 'bun run download:byz' " +
        "(und für das AT 'bun run download:heb') ausführen.",
      "bestand"
    );
  }

  // Suchart und Testament bestimmen.
  let strongDigits: string | null = null;
  let isHebrew: boolean;
  let suche: string;
  if (args.strong !== undefined && args.strong !== null && args.strong !== "") {
    if (typeof args.strong !== "string" || !/^[GHgh]\d{1,5}$/.test(args.strong.trim())) {
      return errorResult(
        'Error: \'strong\' muss eine Strong-Nummer mit Präfix sein, z. B. "G26" (NT) oder "H7225" (AT).',
        "eingabe"
      );
    }
    const s = args.strong.trim().toUpperCase();
    isHebrew = s[0] === "H";
    strongDigits = String(parseInt(s.slice(1), 10)); // führende Nullen entfernen
    suche = s;
  } else if (args.lemma !== undefined && args.lemma !== null && args.lemma !== "") {
    if (typeof args.lemma !== "string") {
      return errorResult("Error: 'lemma' must be a Greek or Hebrew word.", "eingabe");
    }
    if (args.lemma.length > MAX_LEMMA_LENGTH) {
      return errorResult(`Error: 'lemma' must be at most ${MAX_LEMMA_LENGTH} characters`, "eingabe");
    }
    const lemma = args.lemma.trim();
    if (/[֐-׿]/.test(lemma)) {
      isHebrew = true; // hebräischer Unicode-Block
    } else if (/[Ͱ-Ͽἀ-῿]/.test(lemma)) {
      isHebrew = false; // griechischer Block samt Greek Extended
    } else {
      return errorResult(
        "Error: 'lemma' muss griechisch oder hebräisch geschrieben sein (wie von bible_original " +
          "zurückgegeben). Alternativ 'strong' verwenden (z. B. \"G26\", \"H7225\").",
        "eingabe"
      );
    }
    suche = lemma;
  } else {
    return errorResult("Error: entweder 'strong' (z. B. \"G26\") oder 'lemma' angeben.", "eingabe");
  }

  // Edition auflösen: Hebräisch → wlc; Griechisch → NT-Edition gemäß texttyp.
  // Bei einer hebräischen Angabe entscheidet die Angabe selbst, nicht `texttyp`;
  // eine mitgegebene NT-Edition wird übergangen, und der Satz darüber kommt aus
  // demselben Helfer wie bei bible_original (seit dem 02.09.2026 wortgleich).
  const geroutet = editionFuerTestament(args.texttyp, isHebrew);
  if ("error" in geroutet) return errorResult(geroutet.error, "ausgabe");
  const { edition, texttypHinweis } = geroutet;
  if (!availableEditions.has(edition)) {
    return errorResult(
      `Texttyp "${edition}" ist nicht geladen. Verfügbar: ${[...availableEditions].join(", ")}.`,
      "bestand"
    );
  }

  // Vor der Abfrage, nicht nach ihr: Eine Strong-Suche gegen eine Edition ohne
  // Strong-Nummern kann nie etwas finden, und die gemeinsame Meldung unten riete
  // dann dazu, eine Strong-Nummer zu verwenden.
  if (strongDigits !== null && !editionsWithStrong.has(edition)) {
    const mitStrong = [...availableEditions].filter((e) => editionsWithStrong.has(e));
    return errorResult(
      `Die Edition "${edition}" führt keine Strong-Nummern; eine Suche danach findet dort ` +
        `grundsätzlich nichts. ` +
        (mitStrong.length > 0
          ? `Mit Strong-Nummern: ${mitStrong.join(", ")}. `
          : "") +
        `In "${edition}" ist stattdessen die Suche über 'lemma' möglich.`,
      "ausgabe"
    );
  }

  const limit = clampLimit(args.limit, CONCORDANCE_LIMIT);
  let rows =
    strongDigits !== null
      ? stmtConcordStrong.all(edition, strongDigits)
      : stmtConcordLemma.all(edition, suche);
  if (rows.length === 0 && strongDigits === null) {
    // Der genaue Treffer blieb aus: über das Unicode-normalisierte Lemma erneut
    // nachschlagen.
    const stored = findStoredLemma(edition, suche);
    if (stored !== null) rows = stmtConcordLemma.all(edition, stored);
  }
  if (isHebrew) rows = fasseNamenZusammen(rows);
  // Eine Schreibung kann mehrere Wörter meinen: אֵל steht 5510-mal für „zu" und
  // 245-mal für „Gott" (642 Lemmata im WLC, gemessen 24.12.2026). Die
  // Lexikonfelder gelten dann dem häufigsten, und der `hinweis` nennt alle.
  const nummern = strongDigits === null ? nummernNachHaeufigkeit(rows) : [];
  // Null Vorkommen sind nur dann eine Zahl, wenn das Wort selbst bekannt ist:
  // eine Strong-Nummer mit Lexikoneintrag, oder ein Lemma, das eine andere
  // geladene Edition derselben Sprache führt. Sonst steht hinter der Null
  // womöglich bloß eine Schreibweise, die nicht getroffen hat, und „gesamt: 0"
  // läse sich wie gezählt. Dieser Fall bleibt deshalb ein Fehler mit Ausweg.
  let leerGrund: string | null = null;
  if (rows.length === 0) {
    if (strongDigits !== null) {
      if (stmtStrongDef?.get((isHebrew ? "H" : "G") + strongDigits)) {
        leerGrund =
          `Kein Vorkommen von ${suche} in der Edition "${edition}". Die Strong-Nummer ` +
          "ist im Lexikon geführt, das Wort steht in dieser Edition aber nicht.";
      }
    } else {
      const andere = [...availableEditions].filter(
        (e) =>
          e !== edition &&
          (EDITION_META[e]?.decoder === "hebrew") === isHebrew &&
          findStoredLemma(e, suche) !== null
      );
      if (andere.length > 0) {
        leerGrund =
          `Kein Vorkommen von "${suche}" in der Edition "${edition}". Das Lemma ` +
          `führen stattdessen: ${andere.join(", ")}.`;
      }
    }
    if (leerGrund === null) {
      return errorResult(
        `Keine Vorkommen für "${suche}" in Edition "${edition}" gefunden. ` +
          "Hinweis: Lemma muss exakt (mit Akzenten/Punktierung) übereinstimmen; im Zweifel Strong-Nummer verwenden.",
        "stelle"
      );
    }
  }

  // Zusammenfassen: Anzahl je Buch und verschiedene Verse (die Zeilen stehen in
  // kanonischer Reihenfolge).
  const bookNames = new Map<number, string>();
  const name = (id: number): string => {
    let n = bookNames.get(id);
    if (n === undefined) { n = getBookDisplayName(id); bookNames.set(id, n); }
    return n;
  };
  const perBook = new Map<number, number>();
  const verseKeys = new Set<string>();
  for (const r of rows) {
    perBook.set(r.book_id, (perBook.get(r.book_id) ?? 0) + 1);
    verseKeys.add(`${r.book_id}-${r.chapter}-${r.verse}`);
  }

  const meta0 = EDITION_META[edition]!;
  const response: Record<string, unknown> = {
    suche,
    grundform: rows[0]?.lemma || "—",
  };
  // Um den Eintrag des Strong-Wörterbuchs anreichern (Umschrift und Bedeutung),
  // sofern die Lexikontabelle geladen und eine Strong-Nummer bekannt ist.
  const vorsatz = isHebrew ? "H" : "G";
  const gezeigteNummer = strongDigits ?? nummern.find(([n]) => n !== "")?.[0] ?? null;
  const strongKey = gezeigteNummer === null ? null : vorsatz + gezeigteNummer;
  // Welches Lexikon tatsächlich beigetragen hat, entscheidet über die Nennung
  // weiter unten: translit, definition und kjv kommen aus den
  // Strong-Wörterbüchern (CC BY-SA), gloss und der Abbott-Smith-Eintrag von
  // STEPBible (CC BY 4.0). Eine Quelle zu nennen, die nichts beigetragen hat, ist
  // derselbe Fehler wie eine wegzulassen, die es tat.
  let usedStrongsLexicon = false;
  let usedStepLexicon = false;
  if (strongKey !== null && stmtStrongDef) {
    const def = stmtStrongDef.get(strongKey);
    if (def) {
      response.strong = strongKey;
      // Ohne ein einziges Vorkommen gibt es keine Zeile, die die Grundform
      // trüge; das Lexikon kennt sie trotzdem.
      if (rows.length === 0 && def.lemma) response.grundform = def.lemma;
      if (def.translit) response.umschrift = def.translit;
      if (def.gloss) response.kurzbedeutung = def.gloss;
      if (def.definition) response.bedeutung = def.definition;
      if (def.kjv) response.kjv_woerter = def.kjv;
      // Der vollständige Abbott-Smith-Eintrag (STEPBible TBESG, nur Griechisch):
      // die wissenschaftliche Bedeutung, meist einige hundert Zeichen, die Tokens
      // wert.
      if (def.meaning) response.lexikon = def.meaning;
      usedStrongsLexicon = Boolean(def.translit || def.definition || def.kjv);
      usedStepLexicon = Boolean(def.gloss || def.meaning);
    }
  }
  response.texttyp = edition;
  response.edition = meta0.label;
  response.gesamt = rows.length;
  response.verse = verseKeys.size;
  response.buecher = [...perBook.entries()].map(([id, anzahl]) => ({ buch: name(id), anzahl }));
  response.vorkommen = rows.slice(0, limit).map((r) => ({
    stelle: `${name(r.book_id)} ${r.chapter},${r.verse}`,
    wort: r.surface,
  }));
  // Zwei Hinweise, die einander nicht ausschließen: die gekürzte Liste und das
  // englische Lexikon. Bis 0.6.12 trug das Feld nur den ersten, und der zweite
  // hatte keinen Platz.
  const hinweise: string[] = [];
  // Der Vorbehalt zuerst: Er sagt, worin überhaupt gesucht wurde, und schränkt
  // damit alles ein, was danach kommt.
  if (texttypHinweis !== null) {
    hinweise.push(texttypHinweis);
  }
  if (leerGrund !== null) {
    hinweise.push(leerGrund);
  }
  if (nummern.length > 1) {
    const liste = nummern.map(([n, anzahl]) => {
      if (n === "") return `ohne Nummer ${anzahl}`;
      const gloss = stmtStrongDef?.get(vorsatz + n)?.gloss;
      // Die Kurzbedeutungen stammen aus STEPBible und verpflichten zur Nennung.
      if (gloss) usedStepLexicon = true;
      return `${vorsatz}${n} ${anzahl}${gloss ? ` (${gloss})` : ""}`;
    });
    hinweise.push(
      `Diese Schreibung steht für ${nummern.length} verschiedene Einträge: ${liste.join(", ")}. ` +
        "'gesamt', 'verse', 'buecher' und 'vorkommen' zählen sie zusammen" +
        (strongKey !== null ? `, die Lexikonfelder gelten ${strongKey}` : "") +
        ". Für einen davon mit 'strong' abfragen."
    );
  }
  // Nur bei Widerspruch: Wer Nummer und passendes Lemma schickt, hat nichts
  // Übergangenes zu erfahren.
  if (
    strongDigits !== null &&
    typeof args.lemma === "string" &&
    args.lemma.trim() !== "" &&
    rows.length > 0 &&
    !rows.some((r) => r.lemma.normalize("NFC") === (args.lemma as string).trim().normalize("NFC"))
  ) {
    hinweise.push(
      `Das mitgegebene 'lemma' passt nicht zu ${suche} (Grundform ${String(response.grundform)}) und ` +
        `blieb unberücksichtigt; gezählt ist ${suche}.`
    );
  }
  if (isHebrew && rows.length > 0) hinweise.push(ZAEHLUNG_WLC);
  if (rows.length > limit) {
    // Der Ausweg muss einer sein, den der Aufrufer gehen kann: Steht `limit`
    // schon auf der Obergrenze, ist Erhöhen keiner mehr (wie in bible_search).
    hinweise.push(
      limit >= CONCORDANCE_LIMIT.max
        ? `Nur die ersten ${limit} von ${rows.length} Vorkommen gelistet; mehr als ` +
            `${CONCORDANCE_LIMIT.max} listet dieses Werkzeug je Abruf nicht, 'buecher' zeigt die vollständige Verteilung.`
        : `Nur die ersten ${limit} von ${rows.length} Vorkommen gelistet; ` +
            "'buecher' zeigt die vollständige Verteilung."
    );
  }
  // Die Lexikonfelder sind der einzige Teil dieses Servers, der nicht deutsch
  // antwortet, und `kjv_woerter` ist darunter der einzige, der auch inhaltlich
  // nicht meint, was er zu meinen scheint: Die Liste sagt, wie die King James
  // das Wort wiedergibt, nicht was es heißt. „charity" für ἀγάπη liest sich
  // heute als Wohltätigkeit und färbte das Wort in einem deutschen Ablauf genau
  // falsch (gemessen 06.08.2026 an G26). Der Satz steht deshalb neben der Liste
  // und nicht in der Dokumentation.
  if (response.kjv_woerter !== undefined) {
    hinweise.push(
      "Die Lexikonfelder sind englisch. 'kjv_woerter' ist dabei keine Bedeutungsangabe, " +
        "sondern die Wiedergabe in der King James Version: eine Aussage über jene " +
        "Übersetzung, nicht über das Urtextwort, und teils in veraltetem Wortgebrauch."
    );
  }
  if (hinweise.length > 0) {
    response.hinweis = hinweise.join(" ");
  }
  response.quellen = quellen(
    meta0.quelle,
    usedStrongsLexicon ? DATASET_QUELLEN.lexikon_strongs : undefined,
    usedStepLexicon ? DATASET_QUELLEN.lexikon_step : undefined
  );

  return leerGrund !== null ? leeresErgebnis(response) : jsonResult(response);
}
