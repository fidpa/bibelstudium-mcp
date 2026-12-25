/**
 * Das Werkzeug `bible_check_quote`: Stimmt ein Zitat mit dem Wortlaut einer
 * Stelle überein, und wo nicht?
 *
 * Gebaut für einen Client, der Bücher mit vielen Kurzzitaten prüft und dabei
 * bisher gegen ein von Hand geführtes Register verglich: Ein Register, das aus
 * dem Gedächtnis gefüllt wurde, bestätigt ein gleich falsches Zitat, und eine
 * Auslassung von einem Wort fiel zwischen erlaubten Anpassungen nicht auf. Der
 * Server vergleicht gegen die Ausgabe selbst.
 *
 * Die Zuordnung von Zitat und Stellenangabe bleibt beim Aufrufer. Er schickt je
 * Zitat eine kurze Liste möglicher Stellen (`kandidaten`), etwa die Angaben im
 * Satz und den Abschnitt, in dem das Zitat steht; der Server prüft sie in
 * dieser Reihenfolge, bis eine passt. Ein Zitat im Fließtext selbst zu finden
 * und einer Angabe zuzuordnen wäre eine Heuristik, und eine geschätzte
 * Zuordnung, die geprüft aussieht, ist schlimmer als keine.
 *
 * **Die Wortlaut-Grenze gilt auch hier.** Eine Prüfung bestätigt Wortlaut und
 * gibt abweichende Wörter aus; jeder geprüfte Vers einer begrenzten Ausgabe
 * zählt deshalb auf deren Grenze je Abruf, gleich wie das Urteil lautet. Was
 * nicht mehr hineinpasst, trägt `ohne_pruefung`. Der Vergleich mit Nachbarversen
 * und mit anderen Ausgaben liest nur Ausgaben ohne Grenze.
 *
 * **Auch der Rechenaufwand je Abruf hat eine Grenze** (`MAX_WORTPAARE`). Was sie
 * abschneidet, trägt denselben Status `ohne_pruefung`: Für den Aufrufer ist es
 * derselbe Fall, er schickt es im nächsten Abruf noch einmal.
 */

import type { FehlerKlasse } from "../metriken.ts";
import { availableTranslations, stmtKapitelLaenge } from "../db.ts";
import { quellen, translationQuelle } from "../editions.ts";
import { TRANSLATIONS, type TranslationCode } from "../translations.ts";
import { nimmWennGanz, verseBudget, type VerseBudget } from "../verse-budget.ts";
import { eintragZuStelle } from "../stellen-parser.ts";
import { gleicheAb, versWoerter, zitatStuecke, type AbgleichErgebnis, type Urteil } from "../zitat-abgleich.ts";
import {
  errorResult,
  fehlendeVerse,
  fehlendeVerseSatz,
  formatVerseReference,
  jsonResult,
  keineVerseGefunden,
  lookupVerses,
  markiereTeilfehler,
  nennungHinweis,
  parseVerses,
  pruefeStelle,
  stellenangabe,
  stripHtml,
} from "../werkzeug-helfer.ts";
import { MAX_STELLEN } from "./lookup-many.ts";

/** Mögliche Stellen je Zitat. Eine Setzung: die Angaben im Satz und der
 *  Abschnitt, in dem das Zitat steht, wie ein Prüfskript sie bildet. */
export const MAX_KANDIDATEN = 5;
/** Länge eines Zitats. Übernommen vom Prüfskript des Clients, das Anführungen
 *  von 12 bis 400 Zeichen als Zitat liest (ohne die Anführungszeichen). */
export const MAX_ZITAT_LENGTH = 400;
/** Wie viele Wortpaare (Zitatwort gegen Verswort) ein Abruf vergleicht. Zehn
 *  Millionen dauern rund 0,3 s (gemessen 25.12.2026). Dreißig Zitate zu 25
 *  Wörtern, jedes gegen fünf Stellen zu zehn Versen und samt allen Proben in
 *  Nachbarversen und anderen Ausgaben, brauchen rund fünf Millionen. */
export const MAX_WORTPAARE = 10_000_000;
/** Das Zerlegen eines Verswortes kostet so viel wie rund 30 Vergleiche. */
const ZERLEGEN_JE_WORT = 30;

const pruefungenRequired =
  `Error: 'pruefungen' is required: an array of 1 to ${MAX_STELLEN} entries, each ` +
  `{ zitat, kandidaten, translation? }`;
const pruefungenTooMany = `Error: 'pruefungen' must list at most ${MAX_STELLEN} entries per call`;
const eintragKeinObjekt = "Error: each entry in 'pruefungen' must be an object { zitat, kandidaten, translation? }";
const zitatFehlt = "Error: every entry needs 'zitat', the quoted wording to check";
const zitatKeinText = "Error: 'zitat' must be a string";
const zitatZuLang = `Error: 'zitat' must be at most ${MAX_ZITAT_LENGTH} characters`;
const zitatOhneWort = "Error: 'zitat' contains no words once punctuation and ellipses are removed";
const kandidatenFehlen =
  `Error: every entry needs 'kandidaten': an array of 1 to ${MAX_KANDIDATEN} passages, each ` +
  `{ stelle } or { book, chapter, verses? }, the most likely first`;
const kandidatenZuViele = `Error: 'kandidaten' must list at most ${MAX_KANDIDATEN} passages per entry`;
const kandidatKeinObjekt = "Error: each candidate must be an object { stelle } or { book, chapter, verses? }";
const kandidatMitAusgabe =
  "Error: a candidate takes no 'translation'; set it on the entry, which checks all its candidates in one edition";
const kandidatZuLang = (verseMax: number, ausgabe: string) =>
  `Error: this passage has more than ${verseMax} verses, and for the ${ausgabe} this server ` +
  `checks at most ${verseMax} verses per call; it cannot be checked as one candidate`;

const RANG: Record<Urteil, number> = { woertlich: 0, angepasst: 1, abweichend: 2 };

/** Eine aufgelöste Stelle, ohne Ausgabe. */
interface Ort {
  readonly bookId: number;
  readonly chapter: number;
  readonly verses: string;
}
/** Der Kandidat mit dem bislang besten Urteil. */
interface Treffer extends Ort {
  readonly nr: number;
  readonly kurzref: string;
  readonly ergebnis: AbgleichErgebnis;
}

interface KandidatStatus {
  nr: number;
  kurzref?: string;
  anfrage?: string;
  status: Urteil | "ohne_pruefung" | "nicht_geprueft" | "fehler";
  fehler?: string;
}

/** Wie der Aufrufer einen Kandidaten geschrieben hat, für Einträge ohne `kurzref`. */
function kandidatText(k: unknown): string {
  if (typeof k !== "object" || k === null) return JSON.stringify(k ?? null).slice(0, 80);
  const e = k as Record<string, unknown>;
  if (typeof e["stelle"] === "string") return e["stelle"].slice(0, 80);
  const vers = e["verses"] ?? e["verse"];
  return `${String(e["book"] ?? "").slice(0, 50)} ${String(e["chapter"] ?? "").slice(0, 10)}${vers ? "," + String(vers).slice(0, 40) : ""}`;
}

/** Die Ausgaben ohne Wortlaut-Grenze, die hier geladen sind. */
function freieAusgaben(): TranslationCode[] {
  return (Object.keys(TRANSLATIONS) as TranslationCode[]).filter(
    (c) => availableTranslations.has(c) && TRANSLATIONS[c].verseMax === null
  );
}

type Stuecke = ReturnType<typeof zitatStuecke>;

/**
 * Hält Zitate gegen Verstexte, bis `MAX_WORTPAARE` verbraucht ist; danach null.
 *
 * Verbraucht wird je Vergleich Zitatwörter mal Verswörter, dazu ein fester
 * Anteil je Verswort für das Zerlegen, das auch bei einem kurzen Zitat anfällt.
 * Ein Vergleich, der nicht mehr hineinpasst, sperrt einen kleineren danach nicht.
 */
function abgleichMitGrenze() {
  let rest = MAX_WORTPAARE;
  return (stuecke: Stuecke, texte: readonly string[]): AbgleichErgebnis | null => {
    if (rest <= 0) return null;
    const vers = versWoerter(texte.map((text) => ({ text })));
    rest -= vers.length * ZERLEGEN_JE_WORT;
    const paare = vers.length * stuecke.reduce((n, s) => n + s.length, 0);
    if (paare > rest) return null;
    rest -= paare;
    return gleicheAb(stuecke, vers);
  };
}

export function handleCheckQuote(rawArgs: unknown) {
  const args = rawArgs as { pruefungen?: unknown; translation?: unknown };
  if (!Array.isArray(args.pruefungen) || args.pruefungen.length === 0) {
    return errorResult(pruefungenRequired, "eingabe");
  }
  if (args.pruefungen.length > MAX_STELLEN) return errorResult(pruefungenTooMany, "eingabe");

  const budgets = new Map<TranslationCode, VerseBudget>();
  const budgetFuer = (code: TranslationCode) => {
    let b = budgets.get(code);
    if (b === undefined) {
      b = verseBudget(code);
      budgets.set(code, b);
    }
    return b;
  };

  const eintraege: Array<Record<string, unknown>> = [];
  const fehlerKlassen: FehlerKlasse[] = [];
  const fehlerTexte: string[] = [];
  const geprueftAusgaben = new Set<TranslationCode>();
  const ohnePruefung: number[] = [];
  // Je Satz die Einträge, die er betrifft; als Menge, weil zwei Kandidaten eines
  // Eintrags denselben Satz auslösen können („Zu Eintrag 1, 1").
  const eintragHinweise = new Map<string, Set<number>>();
  const merkeHinweis = (satz: string, nr: number) => {
    eintragHinweise.set(satz, (eintragHinweise.get(satz) ?? new Set()).add(nr));
  };
  let geprueft = 0;
  let mitKlammerwort = false;
  let ohneNachbarProbe = false;
  let nachbarGefunden = false;
  const vergleiche = abgleichMitGrenze();
  let kandidatOhneRechnung = false;
  let probeOhneRechnung = false;
  // Ausgaben, deren Wortlaut-Grenze einen Kandidaten abgeschnitten hat.
  const versGrenzeErreicht = new Set<TranslationCode>();
  /** Ob das Zitat an einer weiteren Stelle steht; null, wenn sie keine Verse hat
   *  oder nicht mehr verglichen wurde. */
  const probiere = (stuecke: Stuecke, code: TranslationCode, ort: Ort): AbgleichErgebnis | null => {
    const zeilen = lookupVerses(code, ort.bookId, ort.chapter, ort.verses);
    if (zeilen.length === 0) return null;
    const ergebnis = vergleiche(stuecke, zeilen.map((z) => stripHtml(z.text)));
    if (ergebnis === null) probeOhneRechnung = true;
    return ergebnis;
  };

  args.pruefungen.forEach((roh, index) => {
    const nr = index + 1;
    const scheitert = (meldung: string, klasse: FehlerKlasse, weiteres: Record<string, unknown> = {}) => {
      eintraege.push({ nr, ...weiteres, fehler: meldung });
      fehlerKlassen.push(klasse);
      fehlerTexte.push(`(${nr}) ${meldung}`);
    };
    if (typeof roh !== "object" || roh === null || Array.isArray(roh)) {
      scheitert(eintragKeinObjekt, "eingabe");
      return;
    }
    const e = roh as { zitat?: unknown; kandidaten?: unknown; translation?: unknown };

    // Vier Bedingungen am Zitat, je eine Meldung.
    if (e.zitat === undefined || e.zitat === null || e.zitat === "") return scheitert(zitatFehlt, "eingabe");
    if (typeof e.zitat !== "string") return scheitert(zitatKeinText, "eingabe");
    if (e.zitat.length > MAX_ZITAT_LENGTH) return scheitert(zitatZuLang, "eingabe");
    const stuecke = zitatStuecke(e.zitat);
    if (stuecke.length === 0) return scheitert(zitatOhneWort, "eingabe");

    if (!Array.isArray(e.kandidaten) || e.kandidaten.length === 0) return scheitert(kandidatenFehlen, "eingabe");
    if (e.kandidaten.length > MAX_KANDIDATEN) return scheitert(kandidatenZuViele, "eingabe");

    const translationArg =
      e.translation === undefined || e.translation === null || e.translation === "" ? args.translation : e.translation;

    const kandidaten: KandidatStatus[] = [];
    const klassen: FehlerKlasse[] = [];
    // Ein Zustandsobjekt statt dreier `let`: Zugewiesen wird in der Schleife
    // unten, und eine Closure-Zuweisung an ein `let` sieht TypeScript danach
    // nicht, es verengte `treffer` auf `null`.
    const stand: { treffer: Treffer | null; code: TranslationCode | null; erster: Ort | null } = {
      treffer: null,
      code: null,
      erster: null,
    };
    let verseGeprueft = 0;

    e.kandidaten.forEach((k, ki) => {
      const knr = ki + 1;
      const fehler = (meldung: string, klasse: FehlerKlasse) => {
        kandidaten.push({ nr: knr, anfrage: kandidatText(k), status: "fehler", fehler: meldung });
        klassen.push(klasse);
      };
      if (stand.treffer !== null && RANG[stand.treffer.ergebnis.urteil] < RANG.abweichend) {
        kandidaten.push({ nr: knr, anfrage: kandidatText(k), status: "nicht_geprueft" });
        return;
      }
      if (typeof k !== "object" || k === null || Array.isArray(k)) return fehler(kandidatKeinObjekt, "eingabe");
      const kk = k as Record<string, unknown>;
      if (kk["translation"] !== undefined) return fehler(kandidatMitAusgabe, "eingabe");
      const form = eintragZuStelle(kk);
      if ("error" in form) return fehler(form.error, form.klasse);
      const stelle = pruefeStelle(
        { book: form.book, chapter: form.chapter, verses: form.verses, verse: form.verse, translation: translationArg },
        "Error: every candidate needs 'book' and 'chapter', or 'stelle' (e.g. \"Joh 3,16\")."
      );
      if ("error" in stelle) return fehler(stelle.error, stelle.klasse);
      for (const satz of [stelle.buchHinweis, ...form.hinweise]) if (satz !== null) merkeHinweis(satz, nr);
      stand.code = stelle.code;
      stand.erster ??= { bookId: stelle.bookId, chapter: stelle.chapter, verses: stelle.verses };

      const zeilen = lookupVerses(stelle.code, stelle.bookId, stelle.chapter, stelle.verses);
      if (zeilen.length === 0) return fehler(keineVerseGefunden(stelle), "stelle");
      const kurzref = stellenangabe(stelle.bookId, stelle.chapter, formatVerseReference(zeilen.map((z) => z.verse))).kurzref;
      const b = budgetFuer(stelle.code);
      if (b.verseMax !== null && zeilen.length > b.verseMax) return fehler(kandidatZuLang(b.verseMax, b.ausgabe), "eingabe");
      if (!nimmWennGanz(b, zeilen.length)) {
        kandidaten.push({ nr: knr, kurzref, status: "ohne_pruefung" });
        versGrenzeErreicht.add(stelle.code);
        return;
      }
      const texte = zeilen.map((z) => stripHtml(z.text));
      const ergebnis = vergleiche(stuecke, texte);
      if (ergebnis === null) {
        kandidaten.push({ nr: knr, kurzref, status: "ohne_pruefung" });
        kandidatOhneRechnung = true;
        return;
      }
      const fehlend = fehlendeVerseSatz(stelle.code, fehlendeVerse(stelle.verses, zeilen));
      if (fehlend !== null) merkeHinweis(`Kandidat ${knr} ist ohne die fehlenden Verse geprüft. ${fehlend}`, nr);
      if (texte.some((t) => t.includes("["))) mitKlammerwort = true;
      verseGeprueft += zeilen.length;
      geprueftAusgaben.add(stelle.code);
      kandidaten.push({ nr: knr, kurzref, status: ergebnis.urteil });
      // Bestes Urteil gewinnt; bei gleichem Urteil die geringeren Kosten, damit
      // unter zwei abweichenden Kandidaten der nähere die Abweichungen liefert
      // und nicht einfach der erste; bei Gleichstand bleibt der frühere.
      const besser =
        stand.treffer === null ||
        RANG[ergebnis.urteil] < RANG[stand.treffer.ergebnis.urteil] ||
        (RANG[ergebnis.urteil] === RANG[stand.treffer.ergebnis.urteil] &&
          ergebnis.kosten < stand.treffer.ergebnis.kosten - 1e-9);
      if (besser) {
        stand.treffer = { nr: knr, kurzref, ergebnis, bookId: stelle.bookId, chapter: stelle.chapter, verses: stelle.verses };
      }
    });

    const ausgabe = stand.code === null ? undefined : TRANSLATIONS[stand.code].name;
    const t = stand.treffer;
    if (t === null || stand.code === null) {
      // Kein Urteil: Entweder scheiterten alle Kandidaten, oder die übrigen
      // fanden kein Budget mehr. Nur das erste ist ein Fehler.
      if (kandidaten.some((k) => k.status === "ohne_pruefung")) {
        ohnePruefung.push(nr);
        eintraege.push({ nr, ...(ausgabe ? { translation: ausgabe } : {}), ohne_pruefung: true, kandidaten, verse_geprueft: verseGeprueft });
        return;
      }
      const meldung = kandidaten.map((k) => `[${k.nr}] ${k.fehler ?? ""}`).join(" ");
      scheitert(`No candidate could be checked. ${meldung}`, klassen[0] ?? "eingabe", { kandidaten });
      return;
    }

    geprueft += 1;
    const c = stand.code;
    const eintrag: Record<string, unknown> = {
      nr,
      translation: ausgabe,
      treffer: t.nr,
      kurzref: t.kurzref,
      urteil: t.ergebnis.urteil,
      abweichungen: t.ergebnis.abweichungen,
      teilzitat: t.ergebnis.teilzitat,
      kandidaten,
      verse_geprueft: verseGeprueft,
    };

    if (t.ergebnis.urteil === "abweichend") {
      // Nachbarverse nur in Ausgaben ohne Grenze: Dort kostet das Lesen keine
      // Zusage, und gerade diese Ausgaben zählen in dieser Datenbank teils
      // anders als der Druck (Psalmüberschriften, gemessen 05.12.2026).
      const f = stand.erster;
      if (TRANSLATIONS[c].verseMax !== null) {
        ohneNachbarProbe = true;
      } else if (f !== null && f.verses !== "") {
        const laenge = stmtKapitelLaenge.get(c, f.bookId, f.chapter)?.n ?? 0;
        const basis = parseVerses(f.verses);
        for (const verschiebung of [-1, 1, -2, 2]) {
          const neu = basis.map((v) => v + verschiebung);
          if (neu.some((v) => v < 1 || v > laenge)) continue;
          const versStr = neu.join(",");
          const probe = probiere(stuecke, c, { bookId: f.bookId, chapter: f.chapter, verses: versStr });
          if (probe !== null && probe.urteil !== "abweichend") {
            eintrag["nachbarvers"] = stellenangabe(f.bookId, f.chapter, formatVerseReference(neu)).kurzref;
            nachbarGefunden = true;
            break;
          }
        }
      }
    }
    if (t.ergebnis.urteil !== "woertlich") {
      // Steht das Zitat wörtlich in einer anderen Ausgabe? Verglichen wird nur
      // mit Ausgaben ohne Grenze; über die angefragte wird dabei nichts sichtbar.
      const passt = freieAusgaben().filter((a) => {
        if (a === c) return false;
        const probe = probiere(stuecke, a, t);
        return probe !== null && probe.urteil === "woertlich";
      });
      if (passt.length > 0) eintrag["passt_zu"] = passt;
    }
    eintraege.push(eintrag);
    if (klassen.length > 0) fehlerKlassen.push(...klassen);
  });

  if (geprueft === 0 && ohnePruefung.length === 0) {
    const ergebnis = errorResult(
      `None of the ${args.pruefungen.length} entries could be checked. ${fehlerTexte.join(" ")}`,
      fehlerKlassen[0] ?? "eingabe"
    );
    markiereTeilfehler(ergebnis, fehlerKlassen.slice(1));
    return ergebnis;
  }

  const hinweise: string[] = [];
  const fehlgeschlagen = eintraege.filter((x) => x["fehler"] !== undefined).length;
  if (fehlgeschlagen > 0) {
    hinweise.push(
      `${fehlgeschlagen} der ${args.pruefungen.length} Einträge ließen sich nicht prüfen; der Grund steht je Eintrag in 'fehler'.`
    );
  }
  for (const [code, b] of budgets) {
    if (!versGrenzeErreicht.has(code)) continue;
    hinweise.push(
      `Für die ${b.ausgabe} prüft dieser Server je Abruf höchstens ${b.verseMax} Verse, über alle ` +
        `Einträge zusammen. Kandidaten mit dem Status 'ohne_pruefung' wurden deshalb nicht geprüft; ` +
        `ein Eintrag ohne 'urteil' ist kein Befund über das Zitat.`
    );
  }
  if (kandidatOhneRechnung) {
    hinweise.push(
      `Ein Abruf vergleicht höchstens ${MAX_WORTPAARE} Wortpaare (Zitatwort gegen Verswort), über alle Einträge ` +
        "zusammen. Kandidaten mit dem Status 'ohne_pruefung' passten nicht mehr hinein; ein Eintrag ohne " +
        "'urteil' ist kein Befund über das Zitat. Diese Einträge in einem neuen Abruf schicken, am besten " +
        "mit einer engeren Stelle als einem ganzen Kapitel."
    );
  }
  if (probeOhneRechnung) {
    hinweise.push(
      "Nicht jedes abweichende Zitat wurde noch in den Nachbarversen und in den anderen Ausgaben gesucht, weil " +
        "der Abruf seine Rechengrenze erreicht hat: Fehlen 'nachbarvers' und 'passt_zu', ist das hier keine Auskunft."
    );
  }
  if (ohneNachbarProbe) {
    hinweise.push(
      "Für Ausgaben mit einer Wortlaut-Grenze sucht dieser Server ein abweichendes Zitat nicht in den Nachbarversen."
    );
  }
  if (nachbarGefunden) {
    hinweise.push(
      "'nachbarvers' nennt einen nahen Vers, in dem das Zitat steht. Die Versnummern sind die Zählung " +
        "der Datenquelle und können von einer gedruckten Ausgabe abweichen; eine Verschiebung über die " +
        "Kapitelgrenze erkennt die Probe nicht."
    );
  }
  if (mitKlammerwort) {
    hinweise.push(
      "Wörter in eckigen Klammern gehören zum Wortlaut der Ausgabe. Übernimmt ein Zitat sie ohne die " +
        "Klammern, sieht der Abgleich das nicht, weil Satzzeichen nicht verglichen werden."
    );
  }
  for (const [satz, nummern] of eintragHinweise) hinweise.push(`Zu Eintrag ${[...nummern].join(", ")}: ${satz}`);
  const nennung = [...geprueftAusgaben].map(nennungHinweis).find((h) => h !== null);
  if (nennung !== undefined && nennung !== null) hinweise.push(nennung);

  const ergebnis = jsonResult({
    pruefungen: eintraege,
    angefragt: args.pruefungen.length,
    geprueft,
    ohne_pruefung: ohnePruefung.length,
    ...(ohnePruefung.length > 0 ? { ohne_pruefung_nr: ohnePruefung } : {}),
    fehlgeschlagen,
    ...(hinweise.length > 0 ? { hinweis: hinweise.join(" ") } : {}),
    quellen: quellen(...[...geprueftAusgaben].map(translationQuelle)),
  });
  markiereTeilfehler(ergebnis, fehlerKlassen);
  return ergebnis;
}
