/**
 * Das Werkzeug `bible_crossrefs`: die Querverweise zu einem Vers, nach den
 * Bewertungen von OpenBible.info geordnet, mit dem deutschen Zieltext, dazu die
 * Parallelstellen derselben Stelle nach der UBS Parallel Passage Database.
 *
 * Ein mehrversiges Ziel wird zweimal getragen, als zusammengesetztes `text` und
 * zusätzlich je Vers in `verse_einzeln`. Das ist kein Versehen: Die
 * zusammengesetzte Zeichenkette wurde beim Zitieren schon an beiden Enden
 * abgeschnitten, weil die eingeflochtenen Versnummern wie Fließtext aussehen.
 *
 * Die beiden Datensätze stehen nebeneinander und werden nicht vermischt.
 * `verweise` sind gerichtete, bewertete Einzelkanten; eine Parallelgruppe ist
 * eine ungeordnete Menge ohne Richtung und ohne Bewertung. Ein erfundener
 * `votes`-Wert wäre eine Aussage, die die UBS-Quelle nicht macht. Der Unterschied
 * ist auch praktisch: Zu Markus 2,12 nennen die zehn bestbewerteten Verweise
 * weder Lukas 5,25-26 noch Johannes 5,9, die Parallelgruppe nennt beide
 * (gemessen 22.08.2026).
 */

import {
  HTTP_MODE,
  availableTranslations,
  stmtKapitelLaenge,
  stmtParallelGroups,
  stmtParallelMembers,
  stmtVerse,
  stmtVerseRange,
  stmtWlcKapitelLaenge,
  stmtXrefs,
  stmtXrefsCount,
} from "../db.ts";
import { DATASET_QUELLEN, quellen, translationQuelle } from "../editions.ts";
import { TRANSLATIONS, type TranslationCode } from "../translations.ts";
import {
  gekuerztFeld,
  teilBudget,
  verseBudget,
  verseMaxHinweis,
  type VerseBudget,
} from "../verse-budget.ts";
import {
  MAX_CHAPTER,
  bookNotFound,
  bracketHints,
  chapterOutOfRange,
  einzelVers,
  errorResult,
  getBookDisplayName,
  jsonResult,
  leeresErgebnis,
  mehrdeutigesBuch,
  markerAbschnitt,
  markerBisVers,
  nennungHinweis,
  requireBookName,
  requireTranslation,
  resolveBook,
  stellenangabe,
  stripHtml,
  toInt,
  type LimitGrenzen,
  clampLimit,
} from "../werkzeug-helfer.ts";

/** Obergrenze für `limit`. Ein größerer Wert wird darauf geklemmt; wie viele
 *  Verweise es wirklich gibt, sagt `gesamt`. */
export const XREF_LIMIT: LimitGrenzen = { vorgabe: 10, max: 30 };

/** Wie viele Verse eines mehrversigen Verweisziels höchstens im Wortlaut
 *  geliefert werden; darüber steht der Marker „[bis V. n]" und
 *  `abschnitt_gekuerzt`. Bis zum 02.09.2026 eine nackte 4 im Schleifenrumpf. */
const MAX_VERWEIS_VERSE = 4;

/**
 * Wie viele Verse der Wortlaut-Grenze die Parallelstellen höchstens verbrauchen
 * dürfen. Nur bei einer Ausgabe mit Grenze überhaupt wirksam.
 *
 * Die Parallelstellen werden vor den Verweisen bedient, weil sie sonst regelmäßig
 * leer ausgingen; damit sie den Verweisen nicht das Budget nehmen, diese Grenze.
 * Acht Verse decken 4763 der 4983 Verse mit Parallelstellen ab, also 95,6 %
 * (gemessen 22.08.2026). Der Rest sind formelhafte Wiederholungen: die
 * Wortereignisformel in Jeremia und Ezechiel (37 Verse Bedarf), der paulinische
 * Briefgruß (11). Dort wird gekürzt, und die Kürzung steht im Ergebnis.
 */
const MAX_PARALLEL_VERSE = 8;

/** Ein Mitglied einer Parallelgruppe, aus den Zeilen der Tabelle zusammengesetzt. */
interface ParallelMitglied {
  bookId: number;
  lang: string;
  locator: string;
  spans: Array<{ chapter: number; verse: number; verseEnd: number }>;
}

/**
 * Ob die Zählung dieses Kapitels zwischen dem hebräischen Grundtext und der
 * gelieferten Ausgabe auseinandergeht, oder null, wenn sich das hier nicht
 * feststellen lässt (kein AT-Buch, oder `original_words` ohne WLC).
 *
 * Der Unterschied zwischen `false` und `null` trägt: `false` heißt „geprüft und
 * gleich", `null` heißt „nicht geprüft". Als Feld geht allein `true` hinaus, und
 * der Vorbehalt im `hinweis` steht auch dann, wenn nichts geprüft werden konnte.
 */
function zaehlungWeichtAb(
  bookId: number,
  chapter: number,
  translation: string
): boolean | null {
  if (bookId > 39 || stmtWlcKapitelLaenge === null) return null;
  const hebr = stmtWlcKapitelLaenge.get(bookId, chapter)?.n ?? null;
  if (hebr === null) return null;
  const eigene = stmtKapitelLaenge.get(translation, bookId, chapter)?.n ?? null;
  if (eigene === null) return null;
  return hebr !== eigene;
}

/**
 * Eine geladene Ausgabe, die zählt wie OpenBible, oder null.
 *
 * Alle 344 781 Verweisziele gibt es unter ihrer Nummer in Luther 1912, und die
 * Schlachter 1951 hat in jedem Kapitel dieselbe Verszahl wie Luther. In Menge
 * und Schlachter 2000 liegen dagegen rund 9,5 % der Ziele in einem Kapitel
 * anderer Länge, vor allem in den Psalmen (gemessen 24.12.2026).
 */
const ZAEHLT_WIE_QUELLE: TranslationCode | null =
  (["LUT", "SCH"] as const).find((c) => availableTranslations.has(c)) ?? null;

/**
 * Ob diese Ausgabe ein Kapitel anders zählt als die Quelle der Querverweise;
 * null, wenn keine Ausgabe zum Vergleich geladen ist.
 *
 * Verglichen wird die Kapitellänge, wie bei den Parallelstellen. Ein Kapitel
 * mit gleicher Länge und verschobenem Inhalt (Hiob 39) bleibt unerkannt; eine
 * geschätzte Zuordnung von Vers zu Vers wäre schlimmer als diese Lücke
 * (docs/ENTSCHEIDUNGEN.md). Führt nur eine der beiden das Kapitel, zählen sie
 * verschieden.
 */
function zaehltAndersAlsQuelle(bookId: number, chapter: number, translation: string): boolean | null {
  if (ZAEHLT_WIE_QUELLE === null) return null;
  if (translation === ZAEHLT_WIE_QUELLE) return false;
  const quelle = stmtKapitelLaenge.get(ZAEHLT_WIE_QUELLE, bookId, chapter)?.n ?? null;
  const eigene = stmtKapitelLaenge.get(translation, bookId, chapter)?.n ?? null;
  return quelle !== eigene;
}

/**
 * Die Sätze zur abgefragten Stelle selbst, für Verweise und Parallelstellen
 * getrennt: Beide Quellen zählen, und zwar verschieden, und die Nummer des
 * Aufrufers stammt aus seiner Ausgabe. Sie stehen auch ohne Fund da: Joel 2,28
 * in Luther hat eine Parallelgruppe, nur liegt sie unter der hebräischen 3,1.
 */
function abfrageZaehlung(bookId: number, chapter: number, translation: TranslationCode): string[] {
  const ausgabe = `Diese Ausgabe (${TRANSLATIONS[translation].name}) zählt das abgefragte Kapitel anders als`;
  const saetze: string[] = [];
  if (stmtXrefs && zaehltAndersAlsQuelle(bookId, chapter, translation) === true) {
    saetze.push(
      `${ausgabe} die Quelle der Querverweise: Die Verweise des gemeinten Verses können bei ` +
        "einem Nachbarvers stehen."
    );
  }
  if (stmtParallelGroups && zaehlungWeichtAb(bookId, chapter, translation) === true) {
    saetze.push(
      `${ausgabe} die hebräische Bibel, nach der die Parallelstellen geordnet sind: Sie können zu ` +
        "einem Nachbarvers gehören oder hier fehlen."
    );
  }
  return saetze;
}

/** Die Stellenangabe eines Mitglieds. Mehrere Abschnitte werden mit Punkt
 *  verkettet, wie es die deutsche Zitierform tut ("2Kor 8,9.13-15"). */
function parallelStelle(mitglied: ParallelMitglied): string {
  const name = getBookDisplayName(mitglied.bookId);
  const teile = mitglied.spans.map((s) =>
    s.verse === s.verseEnd ? `${s.verse}` : `${s.verse}-${s.verseEnd}`
  );
  return `${name} ${mitglied.spans[0]!.chapter},${teile.join(".")}`;
}

/**
 * Die Parallelgruppen zu einem Vers, mit dem Wortlaut, den das Teilbudget
 * zulässt.
 *
 * Der abgefragte Vers selbst fällt aus seiner Gruppe heraus: Er steht schon in
 * `reference`, und als Mitglied gelesen sähe die Gruppe eine Stelle größer aus,
 * als sie an Neuem beiträgt.
 */
function sammleParallelen(
  bookId: number,
  chapter: number,
  verse: number,
  translation: string,
  budget: VerseBudget
): {
  gruppen: Array<Record<string, unknown>>;
  mitText: number;
  stellen: number;
  texte: string[];
  /** Je Mitglied im Alten Testament das Ergebnis von `zaehlungWeichtAb`. */
  zaehlung: Array<boolean | null>;
} {
  const gruppen: Array<Record<string, unknown>> = [];
  const texte: string[] = [];
  let mitText = 0;
  let stellen = 0;
  const zaehlung: Array<boolean | null> = [];
  if (stmtParallelGroups === null || stmtParallelMembers === null) {
    return { gruppen, mitText, stellen, texte, zaehlung };
  }

  for (const g of stmtParallelGroups.all(bookId, chapter, verse, verse)) {
    // Die Zeilen einer Gruppe sind nach `member_seq` sortiert; ein Mitglied kann
    // zwei Abschnitte haben (die zehn Referenzen der Form "LUK 6:27-28,35").
    const mitglieder: ParallelMitglied[] = [];
    for (const r of stmtParallelMembers.all(g.group_id)) {
      const letztes = mitglieder[mitglieder.length - 1];
      if (r.span_seq > 0 && letztes !== undefined) {
        letztes.spans.push({ chapter: r.chapter, verse: r.verse, verseEnd: r.verse_end });
        continue;
      }
      mitglieder.push({
        bookId: r.book_id,
        lang: r.lang,
        locator: r.locator,
        spans: [{ chapter: r.chapter, verse: r.verse, verseEnd: r.verse_end }],
      });
    }

    const andere = mitglieder.filter(
      (m) =>
        !(
          m.bookId === bookId &&
          m.spans.some((s) => s.chapter === chapter && s.verse <= verse && verse <= s.verseEnd)
        )
    );
    if (andere.length === 0) continue;

    const stellenListe = andere.map((m) => {
      stellen++;
      const abweichend = zaehlungWeichtAb(m.bookId, m.spans[0]!.chapter, translation);
      if (m.bookId <= 39) zaehlung.push(abweichend);

      // Erst holen, dann bewilligen, wie bei den Verweisen: Ein Mitglied, dessen
      // Verse diese Ausgabe gar nicht führt, soll kein Budget verbrauchen.
      const verse_ = m.spans.flatMap((sp) =>
        stmtVerseRange.all(translation, m.bookId, sp.chapter, sp.verse, sp.verseEnd)
      );
      const mehrfach = verse_.length > 1;
      let text: string | null = null;
      let einzeln: Array<{ nr: number; text: string }> | null = null;
      if (verse_.length > 0 && budget.nimmGanz(verse_.length)) {
        text = verse_
          .map((v) => (mehrfach ? `${v.verse} ${stripHtml(v.text)}` : stripHtml(v.text)))
          .join(" ");
        if (mehrfach) einzeln = verse_.map((v) => ({ nr: v.verse, text: stripHtml(v.text) }));
        texte.push(text);
        mitText++;
      }
      return {
        stelle: parallelStelle(m),
        locator: m.locator,
        sprache: m.lang === "HEB" ? "hebräisch" : "griechisch",
        ...(abweichend === true ? { zaehlung_abweichend: true } : {}),
        ...(text !== null ? { text } : {}),
        ...(einzeln !== null ? { verse_einzeln: einzeln } : {}),
      };
    });

    gruppen.push({ stellen: stellenListe });
  }
  return { gruppen, mitText, stellen, texte, zaehlung };
}

/**
 * Der Vorbehalt zu den Parallelstellen im Alten Testament. Er steht auch ohne
 * eine einzige Marke da, denn gleiche Verszahl beweist keine gleiche Zählung.
 * Dass diese Ausgabe anders zählt, sagt er nur, wo es gemessen ist: Menge und
 * Schlachter 2000 weichen in 1 bzw. 4 von 929 AT-Kapiteln ab, und bis zum
 * 24.12.2026 warnte er auch dort vor richtigen Angaben.
 */
function parallelVorbehalt(zaehlung: ReadonlyArray<boolean | null>): string | null {
  if (zaehlung.length === 0) return null;
  const befund = zaehlung.includes(true)
    ? "Wo 'zaehlung_abweichend' steht, zählt diese Ausgabe das Kapitel anders, und die " +
      "aufgelöste Stellenangabe kann um Verse verschoben sein"
    : zaehlung.includes(null)
      ? "Ob diese Ausgabe ebenso zählt, ließ sich hier nicht prüfen; die aufgelöste " +
        "Stellenangabe kann um Verse verschoben sein"
      : "Die Verszahl der Kapitel stimmt mit dieser Ausgabe überein";
  return (
    "Die Parallelstellen im Alten Testament sind nach der Zählung der hebräischen Bibel " +
    `angegeben. ${befund}; maßgeblich ist 'locator', die Referenz im Wortlaut der Quelle.`
  );
}

/**
 * Bedient das Werkzeug `bible_crossrefs`: liefert die Querverweise zu einem
 * Vers, nach den Bewertungen von OpenBible.info geordnet, mit dem deutschen
 * Zieltext, soweit die Wortlaut-Grenze der Ausgabe ihn zulässt.
 */
export function handleCrossrefs(args: {
  book?: unknown;
  chapter?: unknown;
  verse?: unknown;
  verses?: unknown;
  limit?: unknown;
  translation?: unknown;
}) {
  // Beide Datensätze sind eigene, voneinander unabhängige Setup-Schritte. Hängt
  // der Ausstieg allein an den Querverweisen, bekommt eine Instanz, die nur die
  // Parallelstellen geladen hat, eine Meldung über fehlende Daten, die sie hat.
  if (!stmtXrefs && !stmtParallelGroups) {
    return errorResult(
      "Weder Querverweis- noch Parallelstellen-Daten geladen. Bitte " +
        "'bun run download:crossrefs' und 'bun run download:parallels' ausführen.",
      "bestand"
    );
  }
  const resolved = requireTranslation(args.translation);
  if ("error" in resolved) {
    return errorResult(resolved.error, resolved.klasse);
  }
  const translation = resolved.code;

  const geprueft = requireBookName(
    args.book,
    "Error: 'book' is required (e.g. '1. Mose', 'Jesaja', 'Römer')."
  );
  if ("error" in geprueft) {
    return errorResult(geprueft.error, "eingabe");
  }
  const { book } = geprueft;

  const chapter = toInt(args.chapter);
  if (chapter === null || chapter < 1 || chapter > MAX_CHAPTER) {
    return errorResult(chapterOutOfRange, "eingabe");
  }
  const vers = einzelVers(args);
  if ("error" in vers) {
    return errorResult(vers.error, "eingabe");
  }
  const { verse } = vers;
  const limit = clampLimit(args.limit, XREF_LIMIT);
  const budget = verseBudget(translation);

  const bookId = resolveBook(book);
  if (bookId === null) {
    return bookNotFound(book);
  }

  const buchHinweis = mehrdeutigesBuch(book, bookId);

  // Zuerst die Parallelstellen, dann die Verweise: `nimmGanz` sperrt nach der
  // ersten Ablehnung, und wer hier tauscht, liefert bei der Schlachter 2000 in
  // 6,2 % der Abrufe mit dem Vorgabelimit gar keinen Parallelstellen-Wortlaut
  // mehr (gemessen 22.08.2026). Das Teilbudget verhindert zugleich, dass die
  // Parallelstellen den Verweisen das Budget wegnehmen.
  const parallelBudget = teilBudget(budget, MAX_PARALLEL_VERSE);
  const parallel = sammleParallelen(bookId, chapter, verse, translation, parallelBudget);

  const rows = stmtXrefs ? stmtXrefs.all(bookId, chapter, verse, limit) : [];
  if (rows.length === 0 && parallel.gruppen.length === 0) {
    const stelle = `${getBookDisplayName(bookId)} ${chapter},${verse}`;
    // Drei Lagen hinter derselben leeren Liste, und nur eine davon ist eine
    // Zahl. Fehlt der Verweisdatensatz, wurde nicht gezählt; gibt es den Vers
    // in dieser Ausgabe nicht, ist die Stellenangabe falsch. Erst wenn beides
    // ausscheidet, heißt die leere Liste „dieser Vers hat keinen Verweis", und
    // das trifft auf 1738 der 31 102 Verse zu (gemessen 17.11.2026).
    if (!stmtXrefs) {
      return errorResult(
        `Für ${stelle} gibt es keine Parallelstelle, und Querverweise sind hier nicht geladen. ` +
          (HTTP_MODE
            ? "Das lässt sich nur serverseitig beheben; ein erneuter Aufruf hilft nicht."
            : "Bitte 'bun run download:crossrefs' ausführen."),
        "bestand"
      );
    }
    if (!stmtVerse.get(translation, bookId, chapter, verse)) {
      return errorResult(
        `Keine Querverweise für ${stelle} gefunden: Diesen Vers führt die ` +
          `${TRANSLATIONS[translation].name} nicht. Kapitel und Vers prüfen.`,
        "stelle"
      );
    }
    return leeresErgebnis({
      ...stellenangabe(bookId, chapter, verse),
      gesamt: 0,
      verweise: [],
      hinweis: [
        ...(buchHinweis !== null ? [buchHinweis] : []),
        `Keine Querverweise für ${stelle} gefunden.`,
        ...abfrageZaehlung(bookId, chapter, translation),
      ].join(" "),
      quellen: quellen(DATASET_QUELLEN.crossrefs),
    });
  }

  let ohneVers = 0;
  const verweise = rows.map((r) => {
    const bookName = getBookDisplayName(r.to_book);
    const sameChapter = r.to_chapter === r.to_chapter_end;
    const stelle = sameChapter
      ? r.to_verse === r.to_verse_end
        ? `${bookName} ${r.to_chapter},${r.to_verse}`
        : `${bookName} ${r.to_chapter},${r.to_verse}-${r.to_verse_end}`
      : `${bookName} ${r.to_chapter},${r.to_verse} – ${r.to_chapter_end},${r.to_verse_end}`;

    // Text: die volle Spanne innerhalb eines Kapitels (gedeckelt bei vier
    // Versen), sonst allein der erste Vers, denn Ziele über Kapitelgrenzen hinweg
    // sind selten und meist lang. Mehrversige Spannen gehen zusätzlich als
    // `verse_einzeln` hinaus: Die zusammengefügte Form flicht die Versnummern in
    // die Zeichenkette, überlässt das Zerlegen also den Konsumenten, und die
    // schneiden dabei die äußeren Ränder weg (beobachtet am 25.07.2026,
    // Joh 11,25-26 zitiert ohne „Jesus spricht zu ihr:" und ohne die
    // abschließende Frage).
    //
    // Die Wortlaut-Grenze wird hier je Verweis genommen, nicht je Vers
    // (`nimmGanz`), und beide Textfelder werden aus derselben bewilligten Liste
    // gebaut, damit ein Vers einmal zählt, obwohl er zweimal hinausgeht. Eine
    // Grenze auf Versebene schnitte in gemessen 3335 von 29 364 möglichen
    // Abrufen mitten in eine Spanne, und `stelle` nennte weiter den ganzen
    // Abschnitt. Seit dem 06.08.2026 bliebe das nicht mehr unbemerkt, denn
    // `abschnitt_gekuerzt` unten meldet jede Kürzung innerhalb eines Verweises;
    // gegen die Verweis-Grenze spricht seither allein, dass ein halb
    // gelieferter Verweis dem Konsumenten nichts nützt. Wer ein drittes
    // verstragendes Feld ergänzt, leitet es ebenfalls aus dieser Liste ab.
    // Verbraucht wird in `votes`-Reihenfolge (das Statement sortiert so): Die
    // bestbewerteten Verweise behalten ihren Text.
    let text: string | null = null;
    let einzeln: Array<{ nr: number; text: string }> | null = null;
    // Die Abschnittskürzung, sobald sie greift. Sie ist NICHT die
    // Wortlaut-Grenze: Diese hier schneidet innerhalb eines Verweises, jene
    // lässt ganze Verweise ohne Text. Deshalb ein eigener Feldname und eigene
    // Zahlen; die beiden nebeneinander als „gekuerzt" zu führen hat schon
    // einmal zu einer Verwechslung der Einheiten geführt (06.08.2026).
    let abschnittGekuerzt: { verse_gezeigt: number; verse_gesamt?: number } | null = null;
    if (sameChapter) {
      const span = r.to_verse_end - r.to_verse + 1;
      const verses = stmtVerseRange.all(
        translation, r.to_book, r.to_chapter, r.to_verse,
        Math.min(r.to_verse_end, r.to_verse + MAX_VERWEIS_VERSE - 1)
      );
      // Findet sich kein Vers, fehlt das Feld, statt leer dazustehen. Ein leerer
      // String war nie eine Aussage: Er sagte weder, dass es den Vers in dieser
      // Übersetzung nicht gibt, noch sonst etwas, und seit die Grenze dasselbe
      // Feld weglassen kann, stünden zwei Bedeutungen nebeneinander. Welche der
      // beiden vorliegt, sagt der `hinweis` über die Zahl `ohneVers`.
      if (verses.length === 0) ohneVers++;
      if (verses.length > 0 && budget.nimmGanz(verses.length)) {
        text = verses
          .map((v) => (span > 1 ? `${v.verse} ${stripHtml(v.text)}` : stripHtml(v.text)))
          .join(" ");
        if (span > MAX_VERWEIS_VERSE) text += markerBisVers(r.to_verse_end);
        if (span > 1) einzeln = verses.map((v) => ({ nr: v.verse, text: stripHtml(v.text) }));
        // `verse_einzeln` trug den Rest nicht und sagte es nicht. Der
        // `lesehinweis` fordert zugleich, daraus vollständig zu zitieren: Wer
        // dem folgte, gab „Sprüche 8,22-30" aus und lieferte 22-25 (gemessen am
        // 06.08.2026, und schon beim Vorgabelimit erreichbar).
        // Gemessen an den gelieferten Versen, nicht an der Grenze: Führt die
        // Ausgabe die Spanne nur teilweise (andere Zählung; Daniel 4,34-35 in
        // Menge liefert einen Vers), reichte `stelle` bis zum 02.09.2026 weiter
        // als der Text, ohne dass das Feld stand.
        if (verses.length < span) {
          abschnittGekuerzt = { verse_gezeigt: verses.length, verse_gesamt: span };
        }
      }
    } else {
      // Erst holen, dann bewilligen: Umgekehrt verbrauchte ein Ziel ohne
      // gefundenen Vers Budget, das kein Wortlaut aufbraucht.
      const v = stmtVerse.get(translation, r.to_book, r.to_chapter, r.to_verse);
      if (!v) ohneVers++;
      if (v && budget.nimmGanz(1)) {
        text = `${stripHtml(v.text)}${markerAbschnitt(r.to_chapter_end, r.to_verse_end)}`;
        // Kapitelübergreifend gibt es nur den ersten Vers und gar kein
        // `verse_einzeln`, obwohl `stelle` mehrere Verse nennt. `verse_gesamt`
        // bleibt weg, weil die Länge über die Kapitelgrenze hinweg hier nicht
        // feststeht; wie weit das Ziel reicht, sagt `stelle`.
        abschnittGekuerzt = { verse_gezeigt: 1 };
      }
    }
    return {
      stelle,
      votes: r.votes,
      ...(zaehltAndersAlsQuelle(r.to_book, r.to_chapter, translation) === true
        ? { zaehlung_abweichend: true }
        : {}),
      ...(text !== null ? { text } : {}),
      ...(einzeln !== null ? { verse_einzeln: einzeln } : {}),
      ...(abschnittGekuerzt !== null ? { abschnitt_gekuerzt: abschnittGekuerzt } : {}),
    };
  });

  // Nur der Text, der wirklich hinausgeht: Sonst warnte die Antwort vor
  // Klammern in Versen, die sie nicht geliefert hat.
  const texte = [
    ...parallel.texte,
    ...verweise.flatMap((v) => (typeof v.text === "string" ? [v.text] : [])),
  ];
  // Wie viele Verweise es überhaupt gibt. Zwei Kürzungen wirken hier
  // unabhängig voneinander und dürfen nicht verwechselt werden: `limit` schneidet
  // die Liste der Verweise, die Wortlaut-Grenze schneidet nur deren Text.
  // `gekuerzt` meint allein die zweite; für die erste steht `gesamt` da, und der
  // Satz unten nennt beide Zahlen. Ohne ihn sah eine auf 10 von 62 gekürzte
  // Antwort vollständig aus.
  // Ohne den Verweisdatensatz gibt es keine Zahl: Eine Null läse sich als „dieser
  // Vers hat keine Verweise" (25.12.2026).
  const gesamt = stmtXrefsCount === null ? null : (stmtXrefsCount.get(bookId, chapter, verse)?.n ?? 0);
  const verschoben = verweise.filter((v) => "zaehlung_abweichend" in v).length;
  const hinweise = [
    buchHinweis,
    gesamt === null
      ? "Querverweise sind auf diesem Server nicht geladen, deshalb fehlt 'gesamt' und 'verweise' ist " +
        "leer; über den Vers sagt das nichts. Enthalten sind nur die Parallelstellen."
      : null,
    gesamt !== null && gesamt > verweise.length
      ? `Nur die ${verweise.length} bestbewerteten von ${gesamt} Verweisen gelistet` +
        (verweise.length < XREF_LIMIT.max
          ? " (limit erhöhen)."
          : `; mehr als ${XREF_LIMIT.max} gibt dieses Werkzeug je Abruf nicht aus.`)
      : null,
    verseMaxHinweis(budget, {
      art: "verweise",
      mitText: texte.length - parallel.mitText,
      gesamt: verweise.length,
      ...(parallel.stellen > 0
        ? { parallelenMitText: parallel.mitText, parallelenGesamt: parallel.stellen }
        : {}),
    }),
    ...abfrageZaehlung(bookId, chapter, translation),
    // Vor den Parallelstellen, weil es mehr Antworten trifft: Mit der
    // Schlachter 2000 enthält rund jede vierte mindestens ein verschobenes Ziel
    // (Schätzung über Wortüberlappung, 24.12.2026).
    verschoben > 0
      ? `Bei ${verschoben} von ${verweise.length} Verweisen ('zaehlung_abweichend') zählt diese ` +
        "Ausgabe das Kapitel anders als die Quelle: 'stelle' ist die Angabe der Quelle, und der " +
        "Text darunter kann ein Nachbarvers des gemeinten sein. Vor dem Zitieren prüfen" +
        (ZAEHLT_WIE_QUELLE !== null ? `; ${TRANSLATIONS[ZAEHLT_WIE_QUELLE].name} zählt wie die Quelle.` : ".")
      : null,
    ohneVers > 0
      ? `Unter der Versnummer von ${ohneVers} der Verweise führt diese Ausgabe keinen Vers; dort fehlt 'text'.`
      : null,
    ZAEHLT_WIE_QUELLE === null && rows.length > 0
      ? "Ob diese Ausgabe zählt wie die Quelle der Querverweise, ließ sich hier nicht prüfen."
      : null,
    parallelVorbehalt(parallel.zaehlung),
    nennungHinweis(translation),
    ...bracketHints(texte),
  ].filter((h): h is string => h !== null);
  const response = {
    ...stellenangabe(bookId, chapter, verse),
    ...(gesamt !== null ? { gesamt } : {}),
    verweise,
    ...(parallel.gruppen.length > 0
      ? { parallelen: { gruppen: parallel.gruppen, stellen: parallel.stellen } }
      : {}),
    ...(verweise.some((v) => "verse_einzeln" in v) ||
    parallel.gruppen.some((g) =>
      (g.stellen as Array<Record<string, unknown>>).some((st) => "verse_einzeln" in st)
    )
      ? {
          lesehinweis:
            "Mehrversige Verweise und Parallelstellen tragen zusätzlich 'verse_einzeln' " +
            "(ein Eintrag je Vers, ohne eingebettete Versnummern). Beim Zitieren daraus " +
            "die Verse vollständig übernehmen, nicht Anfang oder Ende des Abschnitts " +
            "weglassen. Wo 'abschnitt_gekuerzt' steht, reicht der Abschnitt weiter als " +
            "die gelieferten Verse: Dann gilt die Stellenangabe des Zitats nur den " +
            "vorhandenen Versen, nicht der ganzen Spanne aus 'stelle'. Bei einer " +
            "Parallelstelle mit zwei durch Punkt getrennten Abschnitten liegen zwischen " +
            "ihnen Verse, die nicht zur Stelle gehören und in 'verse_einzeln' fehlen.",
        }
      : {}),
    ...(hinweise.length > 0 ? { hinweis: hinweise.join(" ") } : {}),
    ...gekuerztFeld(budget, { parallelen: parallelBudget }),
    quellen: quellen(
      rows.length > 0 ? DATASET_QUELLEN.crossrefs : undefined,
      parallel.gruppen.length > 0 ? DATASET_QUELLEN.parallelen : undefined,
      translationQuelle(translation)
    ),
  };

  return jsonResult(response);
}
