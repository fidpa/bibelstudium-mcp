/**
 * Das Werkzeug `bible_search`: Volltextsuche über die Verse einer Übersetzung.
 *
 * Zwei Zahlen, die nicht verwechselt werden dürfen: `treffer` zählt Verse,
 * `vorkommen_gesamt` zählt Vorkommen, und beide gelten je Übersetzung. Ohne
 * diese Trennung leitet ein Konsument die eine aus der anderen ab und schätzt.
 * Oberhalb der Scan-Grenze entfallen Vorkommenszahl und Verteilung; dass sie
 * fehlen, weil nicht gezählt wurde, sagt dann der Hinweis.
 *
 * Vorkommen gibt es nur zu **einem** Suchbegriff. Bei mehreren ergäbe die
 * Zählung der Markierungen eine Summe über alle Begriffe („Hirte mangeln": ein
 * Vers, zwei Markierungen, 25.12.2026), und die liest sich als Häufigkeit.
 *
 * Die Umformung der freien Eingabe in einen FTS5-Ausdruck steht unten und hat
 * nur diesen einen Aufrufer.
 */

import {
  HIT_OPEN,
  HTTP_MODE,
  OCCURRENCE_SCAN_LIMIT,
  ftsBereich,
  hasFtsTable,
  stmtSearch,
  stmtSearchAll,
  stmtSearchCount,
} from "../db.ts";
import { quellen, translationQuelle } from "../editions.ts";
import { TRANSLATIONS } from "../translations.ts";
import { gekuerztFeld, verseBudget, verseMaxHinweis } from "../verse-budget.ts";
import {
  MAX_BOOK_LENGTH,
  MAX_QUERY_LENGTH,
  bookNotFound,
  bookTooLong,
  bracketHints,
  type LimitGrenzen,
  clampLimit,
  errorResult,
  getBookDisplayName,
  jsonResult,
  leeresErgebnis,
  mehrdeutigesBuch,
  nennungHinweis,
  queryNotAString,
  queryTooLong,
  requireTranslation,
  resolveBook,
  toInt,
} from "../werkzeug-helfer.ts";

/**
 * Obergrenze für `limit`. Ein größerer Wert wird darauf geklemmt, und der
 * Hinweis unten darf dann nicht mehr zum Erhöhen auffordern: Am 06.08.2026 gab
 * der Dienst auf `limit: 1000` fünfzig Treffer aus und schrieb dazu „limit
 * erhöhen", eine Handlung, die der Aufrufer bereits vorgenommen hatte und die
 * nichts ändert. Die Zahl steht deshalb einmal hier und wird nicht erneut
 * hingeschrieben.
 */
export const SEARCH_LIMIT: LimitGrenzen = { vorgabe: 10, max: 50 };

/**
 * Formt freie Eingabe in einen unbedenklichen FTS5-MATCH-Ausdruck um.
 * Zitierte Abschnitte werden zu Phrasen, nackte Wörter mit UND verknüpft, und
 * ein angehängtes `*` macht aus einem Wort eine Präfixsuche; am Ende einer
 * Phrase, vor oder hinter dem Anführungszeichen, gilt es ihrem letzten Wort.
 * Liefert null, wenn kein durchsuchbares Token übrig bleibt.
 *
 * `sternUebergangen` sagt, dass ein `*` an einer Stelle stand, an der FTS5 keine
 * Präfixsuche kennt. Bis zum 24.12.2026 fiel es überall in einer Phrase still
 * weg: „Gnade um Gna*" ergab null Treffer statt einem, und der Hinweis riet zur
 * Präfixsuche. NFC und die Anführungszeichen aus demselben Grund: Ein zerlegter
 * Umlaut zerfiel in zwei Wörter („führte" 0 statt 171 Verse), und „…" galt als
 * UND-Suche.
 *
 * `begriffe` zählt die verschiedenen Begriffe, eine Phrase als einen: „Gott
 * Gott" sucht dasselbe wie „Gott".
 */
export function buildFtsQuery(
  input: string
): { match: string; begriffe: number; sternUebergangen: boolean } | null {
  const terms: string[] = [];
  const parts = input.normalize("NFC").replace(/[„“”‟«»]/g, '"').split('"');
  let sterne = 0;
  for (let i = 0; i < parts.length; i++) {
    const seg = parts[i]!;
    if (i % 2 === 1) {
      // innerhalb von Anführungszeichen: eine Phrase
      const words = seg.match(/[\p{L}\p{N}]+/gu) ?? [];
      if (words.length === 0) continue;
      const innen = /[\p{L}\p{N}]\*\s*$/u.test(seg);
      const aussen = parts[i + 1]?.startsWith("*") ?? false;
      sterne += Number(innen) + Number(aussen);
      terms.push(`"${words.join(" ")}"${innen || aussen ? " *" : ""}`);
    } else {
      for (const m of seg.matchAll(/([\p{L}\p{N}]+)(\*)?/gu)) {
        if (m[2]) sterne++;
        terms.push(m[2] ? `"${m[1]}" *` : `"${m[1]}"`);
      }
    }
  }
  if (terms.length === 0) return null;
  return {
    match: terms.join(" "),
    begriffe: new Set(terms.map((t) => t.toLowerCase())).size,
    sternUebergangen: input.split("*").length - 1 > sterne,
  };
}

const STERN_HINWEIS =
  "Ein '*' im Suchausdruck blieb unberücksichtigt: Es wirkt nur direkt hinter einem Wort oder am " +
  "Ende einer Phrase.";

/**
 * Bedient das Werkzeug `bible_search`: Volltextsuche über die Verse einer
 * Übersetzung.
 */
export function handleSearch(args: {
  query?: unknown;
  book?: unknown;
  limit?: unknown;
  translation?: unknown;
}) {
  if (!hasFtsTable) {
    return errorResult(
      "Volltext-Index nicht gebaut. Bitte 'bun run build:fts' ausführen.",
      "bestand"
    );
  }
  if (!stmtSearch || !stmtSearchCount || !stmtSearchAll) {
    // Tabelle da, aber nicht in den rowid-Blöcken, die db.ts voraussetzt. Über
    // stdio kann der Aufrufer neu bauen; über HTTP ist er ein Fremder.
    return errorResult(
      HTTP_MODE
        ? "Die Volltextsuche ist auf diesem Endpunkt derzeit gesperrt: Der Index liegt nicht in " +
            "der erwarteten Form vor. Das lässt sich nur serverseitig beheben; ein erneuter Aufruf hilft nicht."
        : "Der Volltextindex liegt nicht in Blöcken je Übersetzung und Buch, wie dieser Server sie " +
            "erwartet. Bitte 'bun run build:fts' ausführen.",
      "bestand"
    );
  }
  const resolved = requireTranslation(args.translation);
  if ("error" in resolved) {
    return errorResult(resolved.error, resolved.klasse);
  }
  const translation = resolved.code;

  // Drei Bedingungen, drei Meldungen. Gefaltet meldete auch ein 150 Zeichen
  // langer Suchausdruck "'query' is required (max 100 characters)", obwohl er
  // gesetzt und eine Zeichenkette war und allein die Länge verletzte.
  const { query } = args;
  if (query === undefined || query === null || query === "") {
    return errorResult(
      "Error: 'query' is required, e.g. 'Hirte mangeln' or '\"Gnade um Gnade\"'.",
      "eingabe"
    );
  }
  if (typeof query !== "string") {
    return errorResult(queryNotAString, "eingabe");
  }
  if (query.length > MAX_QUERY_LENGTH) {
    return errorResult(queryTooLong, "eingabe");
  }
  const ausdruck = buildFtsQuery(query);
  if (ausdruck === null) {
    return errorResult("Error: 'query' enthält kein durchsuchbares Wort.", "eingabe");
  }
  const { match, begriffe, sternUebergangen } = ausdruck;
  const einBegriff = begriffe === 1;
  const limit = clampLimit(args.limit, SEARCH_LIMIT);
  const budget = verseBudget(translation);

  let bookId: number | null = null;
  let buchHinweis: string | null = null;
  if (args.book !== undefined && args.book !== null && args.book !== "") {
    if (typeof args.book !== "string") {
      return errorResult("Error: 'book' must be a German book name.", "eingabe");
    }
    if (args.book.length > MAX_BOOK_LENGTH) {
      return errorResult(bookTooLong, "eingabe");
    }
    bookId = resolveBook(args.book);
    if (bookId === null) {
      return bookNotFound(args.book);
    }
    buchHinweis = mehrdeutigesBuch(args.book, bookId);
  }

  // Der rowid-Block der Übersetzung, bei `book` der des Buches darin. Fehlt er,
  // ist das kein leeres Ergebnis, sondern ein fehlender Index: Der Volltextindex
  // führt diese Ausgabe (oder dieses Buch in ihr) nicht, und „0 Treffer" wäre
  // eine Zahl über Text, der nie durchsucht wurde.
  const bereich = ftsBereich(translation, bookId);
  if (bereich === null) {
    return errorResult(
      `Der Volltextindex führt ${bookId !== null ? `${getBookDisplayName(bookId)} in der ` : "die "}` +
        `${TRANSLATIONS[translation].name} nicht; darin lässt sich hier nicht suchen. ` +
        (HTTP_MODE
          ? "Das lässt sich nur serverseitig beheben; ein erneuter Aufruf hilft nicht."
          : "Bitte 'bun run build:fts' ausführen."),
      "bestand"
    );
  }
  const total = stmtSearchCount.get(match, bereich.von, bereich.bis)!.n;
  if (total === 0) {
    // Kein Treffer ist ein Ergebnis und kein Fehler: Die Anfrage war richtig
    // gestellt, und die Antwort ist die Zahl null. Bis 0.6.33 ging das als
    // `isError` hinaus und stand in der Überwachung als Viertel aller
    // Suchaufrufe unter den Fehlern (89 von 358, gemessen 13.11.2026). Der
    // Satz ist derselbe geblieben; er nennt Ausdruck und Ausgabe, weil
    // Trefferzahlen je Ausgabe gelten.
    return leeresErgebnis({
      suche: query,
      uebersetzung: TRANSLATIONS[translation].name,
      treffer: 0,
      verse: [],
      hinweis:
        (buchHinweis !== null ? `${buchHinweis} ` : "") +
        `Keine Treffer für "${query}"${bookId !== null ? ` in ${getBookDisplayName(bookId)}` : ""} ` +
        `(${TRANSLATIONS[translation].name}). ` +
        "Gesucht wird nach exakten Wortformen: Beugungen mitdenken oder Präfixsuche " +
        'nutzen (z. B. "lieb*").' +
        (sternUebergangen ? ` ${STERN_HINWEIS}` : ""),
      quellen: quellen(translationQuelle(translation)),
    });
  }
  const rows = stmtSearch.all(match, bereich.von, bereich.bis, limit);

  // `treffer` zählt Verse, nicht Wortvorkommen: Ein Vers kann mehrfach passen
  // (1Joh 2,15 trägt drei Formen von „lieb*"). Konsumenten lesen „Treffer" als
  // Fundstellen und versuchen, die Zahl je Vers aufzuschlüsseln, wobei sie die
  // Zahlen je Vers raten (beobachtet 25.07.2026). Deshalb werden die
  // Hervorhebungsmarker über alle passenden Verse gezählt, damit die zweite Zahl
  // dasteht, statt abgeleitet zu werden.
  const scanSkipped = total > OCCURRENCE_SCAN_LIMIT;
  const scan = !scanSkipped ? stmtSearchAll.all(match, bereich.von, bereich.bis, OCCURRENCE_SCAN_LIMIT) : null;
  const hits = (text: string) => text.split(HIT_OPEN).length - 1;
  const vorkommen =
    scan === null || !einBegriff ? null : scan.reduce((sum, r) => sum + hits(r.text), 0);

  // Jede Aufschlüsselung, die ein Konsument brauchen könnte, wird hier gezählt
  // und nicht dem Modell überlassen: Über sechs gemessene Läufe kamen die vom
  // Werkzeug genannten Zahlen in 10 von 10 Fällen richtig an, während selbst
  // abgeleitete Kapitelsummen in drei von fünf Fällen falsch waren, und zwar so
  // falsch, dass es gezählt aussieht, weil die Gesamtsumme aufgeht (25.07.2026).
  // Gruppiert wird nach Buch, wenn die ganze Bibel durchsucht wird, und nach
  // Kapitel, wenn die Suche auf ein Buch eingeschränkt ist: Auf dieser Ebene wird
  // die Frage jeweils gestellt. Ausgegeben nur bei mehr als einer Gruppe, denn
  // eine Aufschlüsselung mit einem Eintrag wiederholt `treffer` und lehrt nichts.
  const verteilung: Array<Record<string, unknown>> = [];
  if (scan !== null) {
    const buckets = new Map<number, { treffer: number; vorkommen: number }>();
    for (const r of scan) {
      const key = bookId === null ? r.book_id : r.chapter;
      const bucket = buckets.get(key) ?? { treffer: 0, vorkommen: 0 };
      bucket.treffer += 1;
      bucket.vorkommen += hits(r.text);
      buckets.set(key, bucket);
    }
    if (buckets.size > 1) {
      for (const [key, bucket] of [...buckets].sort((a, b) => a[0] - b[0])) {
        verteilung.push({
          ...(bookId === null ? { buch: getBookDisplayName(key) } : { kapitel: key }),
          treffer: bucket.treffer,
          ...(einBegriff ? { vorkommen: bucket.vorkommen } : {}),
        });
      }
    }
  }

  // Die gelistete Trefferliste entsteht genau einmal und speist alles Weitere.
  // `rows` ist dafür untauglich: Dort trägt jede Zeile ihren Text, auch die, die
  // wegen der Grenze keinen ausliefert, und `bracketHints` weiter unten warnte
  // dann vor Klammern in Versen, die die Antwort nicht enthält. Der Typecheck
  // fängt das nicht, weil `r.text` auf der Datenbankzeile weiter eine
  // Zeichenkette ist. `rows` steht in Trefferreihenfolge, die ersten Treffer
  // tragen also den Text.
  const verse = rows.map((r) => ({
    stelle: `${getBookDisplayName(r.book_id)} ${r.chapter},${r.verse}`,
    ...(budget.nimm(1) === 1 ? { text: r.text } : {}),
  }));
  const gelisteteTexte = verse.flatMap((v) => (typeof v.text === "string" ? [v.text] : []));

  // `treffer`, `vorkommen_gesamt` und `verteilung` bleiben von der Grenze
  // unberührt: Das sind Zählungen über die Datenbank, und eine Zahl ist kein
  // Wortlaut.
  const response: Record<string, unknown> = {
    suche: query,
    uebersetzung: TRANSLATIONS[translation].name,
    treffer: total,
    ...(vorkommen !== null && vorkommen !== total ? { vorkommen_gesamt: vorkommen } : {}),
    ...(verteilung.length > 0 ? { verteilung } : {}),
    verse,
  };
  // Die Grenze steht vor allem anderen: Sie sagt, was in der Antwort fehlt, und
  // das schränkt jeden folgenden Satz ein.
  const hinweise: string[] = buchHinweis !== null ? [buchHinweis] : [];
  const grenzHinweis = verseMaxHinweis(budget, {
    art: "treffer",
    mitText: gelisteteTexte.length,
    gesamt: verse.length,
  });
  if (grenzHinweis !== null) {
    hinweise.push(grenzHinweis);
  }
  if (sternUebergangen) hinweise.push(STERN_HINWEIS);
  if (total > rows.length) {
    // Der Ausweg muss einer sein, den der Aufrufer gehen kann. Steht `limit`
    // schon auf der Obergrenze, ist Erhöhen keiner mehr, und wer schon in einem
    // Buch sucht, kann nicht auf eines einschränken.
    const enger = bookId === null ? "auf ein Buch einschränken" : "den Suchausdruck verengen";
    const ausweg =
      rows.length < SEARCH_LIMIT.max
        ? `limit erhöhen oder ${enger}`
        : `mehr als ${SEARCH_LIMIT.max} listet dieses Werkzeug je Abruf nicht; ${enger}` +
          (bookId === null ? " oder den Suchausdruck verengen" : "");
    hinweise.push(
      `Nur die ersten ${rows.length} von ${total} Treffern gelistet (${ausweg}).`
    );
  }
  // „Im Verstext" wird unwahr, sobald gelistete Treffer ohne Text dabei sind:
  // Die Aufforderung, je Vers abzuzählen, ginge dann auch an die, die keinen
  // Text tragen, und wer ihr folgte, käme auf null Vorkommen.
  const markerSatz = budget.gekuerzt
    ? "Die Fundstellen sind in den Versen markiert, die 'text' tragen (⟦…⟧): " +
      "dort je Vers daran abzählen, nicht schätzen."
    : "Die Fundstellen im Verstext sind mit ⟦…⟧ markiert: " +
      "je Vers daran abzählen, nicht schätzen.";
  hinweise.push(
    !einBegriff
      ? `'treffer' zählt die Verse, in denen alle ${begriffe} Suchbegriffe stehen (${total}), nicht ` +
          "Wortvorkommen. Vorkommen zählt dieses Werkzeug nur zu einem einzelnen Suchbegriff; wer " +
          `wissen will, wie oft ein Wort vorkommt, sucht es allein. ${markerSatz}`
      : vorkommen !== null && vorkommen !== total
      ? `'treffer' zählt Verse (${total}), nicht Wortvorkommen: in manchen Versen passt der Suchbegriff mehrfach, ` +
          `zusammen ${vorkommen} Vorkommen ('vorkommen_gesamt'). ${markerSatz}`
      : `'treffer' zählt Verse, nicht Wortvorkommen. ${markerSatz}`
  );
  // Oberhalb der Scan-Grenze entfallen beide gezählten Felder, und lange sagte
  // das nichts: Die Antwort nannte `treffer` und forderte weiter dazu auf, die
  // Marker je Vers abzuzählen, während die beiden Zahlen, die sonst dastehen,
  // schlicht fehlten (gemessen 26.07.2026, „der" mit 13 033 Treffern). Nach
  // eben der Messung, auf der `verteilung` beruht, wird geschätzt, was fehlt,
  // und liest sich trotzdem wie gezählt. Alle drei Zahlen gelten je Übersetzung
  // (`total` und die Scan-Abfragen tragen dieselbe `translation`), und deshalb
  // benennt der Ausweg sie neben der engeren Anfrage.
  if (scanSkipped) {
    hinweise.push(
      `Ab ${OCCURRENCE_SCAN_LIMIT} Treffern werden die ${einBegriff ? "Vorkommen" : "Treffer"} nicht ausgezählt: ` +
        `${einBegriff ? "'vorkommen_gesamt' und 'verteilung' fehlen" : "'verteilung' fehlt"} deshalb hier, weil nicht gezählt wurde, ` +
        "nicht weil es nichts zu zählen gäbe. Diese Zahlen nicht schätzen. Wer sie braucht, " +
        (bookId === null ? "schränkt mit 'book' auf ein Buch ein oder verengt" : "verengt") +
        ` den Suchbegriff; gezählt wird ` +
        `dann wie alle Zahlen hier für ${TRANSLATIONS[translation].name}.`
    );
  }
  if (verteilung.length > 0) {
    hinweise.push(
      `'verteilung' ist über alle ${total} Treffer ausgezählt, nicht über die gelisteten Verse: ` +
        `je ${bookId === null ? "Buch" : "Kapitel"} die Zahl der Verse ('treffer')` +
        `${einBegriff ? " und der Vorkommen ('vorkommen')" : ""}. Diese Zahlen übernehmen, nicht aus der Trefferliste selbst aufteilen.`
    );
  }
  const nennung = nennungHinweis(translation);
  if (nennung !== null) {
    hinweise.push(nennung);
  }
  hinweise.push(...bracketHints(gelisteteTexte));
  response.hinweis = hinweise.join(" ");
  Object.assign(response, gekuerztFeld(budget));
  response.quellen = quellen(translationQuelle(translation));

  return jsonResult(response);
}
