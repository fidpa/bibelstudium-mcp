/**
 * Ein Zitat Wort für Wort gegen den Wortlaut einer Stelle halten.
 *
 * Zustandsfrei, ohne Datenbank: Hinein gehen das Zitat und die Verse einer
 * Stelle, heraus kommen ein Urteil und die Abweichungen. Gebraucht von
 * `bible_check_quote`.
 *
 * Das Verfahren ist eine **semiglobale** Ausrichtung je Stück (die Teile eines
 * Zitats zwischen zwei Auslassungszeichen): Das Stück muss ganz aufgehen, im
 * Vers sind Wörter davor und danach frei, denn ein Zitat ist fast immer ein
 * Ausschnitt. Eine globale Ausrichtung wertete den Rest des Verses als
 * Auslassung, und bei häufigen Wörtern („und", „der") landete die Lücke dann
 * irgendwo im Zitat. Die Stücke werden in Reihenfolge ausgerichtet, jedes hinter
 * dem vorigen.
 *
 * Drei Dinge sind Setzungen und keine Messwerte; die Abwägung steht in
 * `docs/ENTSCHEIDUNGEN.md`:
 *
 * - **Endung**: gleicher Wortanfang von mindestens vier Zeichen, die Reste aus
 *   einer kleinen Menge deutscher Flexionsendungen, Umlaute nur im Vergleich
 *   gefaltet. Fängt Kasusanpassungen und „Vater/Väter", nimmt in Kauf, dass
 *   ein seltener Wortwechsel mit gleichem Anfang als Endung gilt.
 * - **Artikel**: ein gewechselter, ausgelassener oder eingefügter Artikel ist
 *   eine eigene Art, weil Zitate ihn beim Einpassen in den Satz am häufigsten
 *   ändern.
 * - **Klammern**: Wörter in runden Klammern sind in mehreren Ausgaben
 *   Anmerkungen der Ausgabe (gemessen 05.12.2026: Elberfelder in 8003 Versen,
 *   Menge in 9380), in eckigen Klammern Ergänzungen der Übersetzer, die zum
 *   Wortlaut gehören. Eine ganz ausgelassene Gruppe ist deshalb eine eigene Art,
 *   und nur die runde gilt als Anpassung.
 */

/** Ein Wort des Verstextes, mit den Klammergruppen, in denen es steht. */
export interface VersWort {
  readonly roh: string;
  readonly key: string;
  readonly fold: string;
  /** Einmal bestimmt statt je Vergleich: Die Ausrichtung fragt es je Zelle. */
  readonly artikel: boolean;
  /** Die innerste runde Gruppe. */
  readonly rund: number | null;
  /**
   * Die äußerste runde Gruppe und wie viele Wörter der Spanne sie umfasst.
   * Die Elberfelder schachtelt ihre Anmerkungen („(O. … (d. h. …) …)“), und
   * übergangen wird beim Zitieren die ganze Anmerkung, nicht ihr innerer Teil.
   */
  readonly rundAussen: number | null;
  readonly rundGroesse: number;
  readonly eckig: number | null;
}

/** Ein Wort des Zitats; `autor` heißt: im Zitat in eckigen Klammern. */
export interface ZitatWort {
  readonly roh: string;
  readonly key: string;
  readonly fold: string;
  /** Einmal bestimmt statt je Vergleich: Die Ausrichtung fragt es je Zelle. */
  readonly artikel: boolean;
  readonly autor: boolean;
}

export type AbweichungsArt =
  | "ausgelassen"
  | "eingefuegt"
  | "ersetzt"
  | "endung"
  | "artikel"
  | "klammer"
  | "einfuegung_autor";

export interface Abweichung {
  readonly art: AbweichungsArt;
  /** Wörter des Zitats, wo die Art welche hat. */
  readonly zitat?: string;
  /** Wörter der Ausgabe, wo die Art welche hat. */
  readonly text?: string;
  /** Bei `klammer`: welche Klammern. */
  readonly klammer?: "rund" | "eckig";
  /** Wie viele Wörter des Zitats vor der Stelle stehen (0 = am Anfang). */
  readonly nach: number;
}

export type Urteil = "woertlich" | "angepasst" | "abweichend";

export interface AbgleichErgebnis {
  readonly urteil: Urteil;
  readonly abweichungen: readonly Abweichung[];
  /** Ob der Vers vor dem ersten oder nach dem letzten Zitatwort weitergeht. */
  readonly teilzitat: { readonly vorn: boolean; readonly hinten: boolean };
  /** Die Kosten der Ausrichtung. Nicht Teil der Antwort; sie entscheidet
   *  zwischen zwei Kandidaten mit demselben Urteil, welcher näher liegt. */
  readonly kosten: number;
}

const WORT_RE = /[\p{L}\p{N}]+/gu;
const ARTIKEL = new Set(["der", "die", "das", "den", "dem", "des", "ein", "eine", "einen", "einem", "einer", "eines"]);
const ENDUNGEN = new Set(["", "e", "en", "em", "er", "es", "n", "s", "ns", "ens"]);
/** Auslassungszeichen im Zitat, die längsten Formen zuerst. */
const AUSLASSUNG_RE = /\s*(?:\[\s*(?:…|\.\.\.)\s*\]|\(\s*(?:…|\.\.\.)\s*\)|…|\.\.\.)\s*/u;

function schluessel(wort: string): { key: string; fold: string; artikel: boolean } {
  const key = wort.normalize("NFC").toLowerCase().replace(/ß/g, "ss");
  return { key, fold: key.replace(/ä/g, "a").replace(/ö/g, "o").replace(/ü/g, "u"), artikel: ARTIKEL.has(key) };
}

/**
 * Die Wörter einer Stelle, Vers an Vers, mit ihren Klammergruppen.
 *
 * Markiert wird über die ganze Spanne und nicht je Vers, weil Gruppen über die
 * Versgrenze laufen (gemessen 05.12.2026: in Luther 20 Versen, Elberfelder 25,
 * Menge 11, Schlachter 1951 9, Schlachter 2000 10). Eine Klammer, die nicht
 * schließt, gilt bis zum Ende der Spanne; eine schließende ohne Öffnung (die
 * Gruppe begann vor der Spanne) zählt zurück bis zu deren Anfang.
 */
export function versWoerter(verse: ReadonlyArray<{ text: string }>): VersWort[] {
  const woerter: Array<{ roh: string; rund: number | null; rundAussen: number | null; eckig: number | null }> = [];
  const offen: Record<"rund" | "eckig", number[]> = { rund: [], eckig: [] };
  let gruppe = 0;
  const schliesse = (art: "rund" | "eckig") => {
    if (offen[art].length > 0) {
      offen[art].pop();
      return;
    }
    // Die Gruppe begann vor der Spanne, also umschließt sie alles bisher
    // Gelesene, auch eine schon geschlossene runde Gruppe darin.
    const id = ++gruppe;
    for (const w of woerter) {
      if (w[art] === null) w[art] = id;
      if (art === "rund") w.rundAussen = id;
    }
  };
  const text = verse.map((v) => v.text).join(" ");
  // Zeichenweise, weil eine Klammer mitten an einem Wort stehen kann.
  let i = 0;
  while (i < text.length) {
    const c = text[i]!;
    if (c === "(") offen.rund.push(++gruppe);
    else if (c === "[") offen.eckig.push(++gruppe);
    else if (c === ")") schliesse("rund");
    else if (c === "]") schliesse("eckig");
    else {
      WORT_RE.lastIndex = i;
      const m = WORT_RE.exec(text);
      if (m && m.index === i) {
        woerter.push({
          roh: m[0],
          rund: offen.rund.at(-1) ?? null,
          rundAussen: offen.rund[0] ?? null,
          eckig: offen.eckig.at(-1) ?? null,
        });
        i += m[0].length;
        continue;
      }
    }
    i += 1;
  }
  const groesse = new Map<number, number>();
  for (const w of woerter) if (w.rundAussen !== null) groesse.set(w.rundAussen, (groesse.get(w.rundAussen) ?? 0) + 1);
  return woerter.map((w) => ({
    ...w,
    rundGroesse: w.rundAussen === null ? 0 : (groesse.get(w.rundAussen) ?? 0),
    ...schluessel(w.roh),
  }));
}

/** Das Zitat in Stücke zerlegt; Wörter in eckigen Klammern tragen `autor`. */
export function zitatStuecke(zitat: string): ZitatWort[][] {
  // Vor dem Zerlegen, nicht erst im Schlüssel: Text aus PDF und E-Book trägt
  // zerlegte Umlaute, weiche Trennzeichen und Nullbreiten-Leerzeichen, und
  // WORT_RE bricht das Wort an ihnen. Ein wörtliches „Götter" kam so als
  // „Go tter" zurück und galt als falsch zitiert (gemessen 24.12.2026).
  return zitat
    .normalize("NFC")
    .replace(/[\u00AD\u200B\u2060\uFEFF]/g, "")
    .split(AUSLASSUNG_RE)
    .map((stueck) => {
      const out: ZitatWort[] = [];
      let tiefe = 0;
      let i = 0;
      while (i < stueck.length) {
        const c = stueck[i]!;
        if (c === "[") tiefe += 1;
        else if (c === "]") tiefe = Math.max(tiefe - 1, 0);
        else {
          WORT_RE.lastIndex = i;
          const m = WORT_RE.exec(stueck);
          if (m && m.index === i) {
            out.push({ roh: m[0], autor: tiefe > 0, ...schluessel(m[0]) });
            i += m[0].length;
            continue;
          }
        }
        i += 1;
      }
      return out;
    })
    .filter((s) => s.length > 0);
}

/** Gleicher Wortanfang ab vier Zeichen, beide Reste eine Flexionsendung. */
function endungGleich(a: string, b: string): boolean {
  if (a === b) return false;
  let p = 0;
  while (p < a.length && p < b.length && a[p] === b[p]) p++;
  return p >= 4 && ENDUNGEN.has(a.slice(p)) && ENDUNGEN.has(b.slice(p));
}

// Kosten der Ausrichtung, in drei Stufen, und die Stufen sind das Wesentliche.
// Weil die Lücke vor und hinter dem Zitat nichts kostet, gelten drei
// Ungleichungen, jede an einem Fall beobachtet (05.12.2026):
//
// - Ein fehlendes Verswort ist billig (0,5): Sonst richtete sich ein Zitat mit
//   einer längeren Auslassung Wort für Wort gegen spätere Verswörter aus oder
//   galt der Rest des Zitats als eingefügt (Joh 3,16 ohne sechs Wörter,
//   3. Mose 11,20 bei Menge ohne die eckige Gruppe).
// - Ein eingefügtes Zitatwort ist teurer als ein ersetztes (1,6 gegen 1,5):
//   Sonst gewann am Rand das Einfügen samt freier Lücke gegen den Ersatz
//   („So" statt „Also" am Versanfang).
// - Ein ersetztes Wort ist billiger als Einfügen plus Fehlen (1,5 gegen 2,1),
//   damit ein Ersatz als Paar erscheint.
//
// Angepasste Wörter (Endung, Artikel) liegen darunter, damit sie als Paar
// gesehen werden. Klammerwörter des Verses fallen am billigsten weg, damit eine
// übergangene Gruppe als Gruppe erkannt wird; welche Art sie ist, entscheidet
// danach die Einordnung, nicht der Preis.
//
// Eine runde Gruppe kostet als Ganzes K_FEHLT_RUND, jedes ihrer Wörter den
// entsprechenden Bruchteil. Mit einem Preis je Wort verlor jede Gruppe ab zehn
// Wörtern gegen ein ersetztes Wort am Zitatende, denn hinter dem Zitat ist der
// Vers frei: „dem Willen Gottes gedient“ gegen Apg 13,36 bei der Elberfelder
// richtete „gedient“ gegen das „O“ der 13 Wörter langen Anmerkung aus, statt
// sie zu übergehen. Das betraf 1212 von 9784 runden Gruppen der Elberfelder
// (längste 83 Wörter) und 49 von 12 339 bei Menge (gemessen 05.12.2026).
//
// Ein Wort in runden Klammern ist kein Gegenstück für ein ersetztes Zitatwort:
// Der Ersatz kostet dort mehr als Einfügen plus Übergehen einer Gruppe aus
// einem Wort (1,8 gegen 1,75). Sonst hieß es bei Jes 28,16 „ist“ statt „Eig“,
// wo das Zitat ein Wort hinzufügt, das im Vers nicht steht.
const K_ANGEPASST = 0.4;
const K_ERSETZT = 1.5;
const K_ERSETZT_RUND = 1.8;
const K_EINGEFUEGT = 1.6;
const K_AUTOR = 0.1;
const K_FEHLT = 0.5;
const K_FEHLT_RUND = 0.15;
const K_FEHLT_ECKIG = 0.45;
const EPS = 1e-9;

function kostenErsetzen(q: ZitatWort, v: VersWort): number {
  if (q.key === v.key) return 0;
  if (q.artikel && v.artikel) return K_ANGEPASST;
  if (endungGleich(q.fold, v.fold) || (q.fold === v.fold && q.key !== v.key)) return K_ANGEPASST;
  return v.rundAussen !== null ? K_ERSETZT_RUND : K_ERSETZT;
}
// Ein eingefügter oder fehlender Artikel kostet wie eine Anpassung: Sonst
// richtete sich „das ewige Leben" gegen „sondern ewiges Leben" aus, mit
// „das" als Ersatz für „sondern", statt den Artikel als eingefügt zu sehen
// (beobachtet 05.12.2026 an der Elberfelder, Joh 3,16).
const kostenEinfuegen = (q: ZitatWort) => (q.autor ? K_AUTOR : q.artikel ? K_ANGEPASST : K_EINGEFUEGT);
const kostenFehlt = (v: VersWort) =>
  v.rundAussen !== null ? K_FEHLT_RUND / v.rundGroesse : v.eckig !== null ? K_FEHLT_ECKIG : v.artikel ? K_ANGEPASST : K_FEHLT;

type Schritt =
  | { typ: "paar"; q: ZitatWort; v: VersWort; vi: number }
  | { typ: "ein"; q: ZitatWort }
  | { typ: "fehlt"; v: VersWort; vi: number };

/**
 * Ein Stück gegen `vers[ab..]` ausrichten. Liefert die Schritte und die
 * Spanne im Vers. Bei Gleichstand gewinnt das früheste Ende und beim
 * Zurückgehen das Paar vor dem fehlenden Wort, also die kürzeste Spanne, die
 * am weitesten links liegt: Dieselbe Eingabe bekommt so immer dieselbe Antwort.
 */
function richteAus(
  stueck: readonly ZitatWort[],
  vers: readonly VersWort[],
  ab: number
): { schritte: Schritt[]; start: number; ende: number; kosten: number } {
  const m = stueck.length;
  const n = vers.length - ab;
  const d: Float64Array[] = Array.from({ length: m + 1 }, () => new Float64Array(n + 1));
  for (let i = 1; i <= m; i++) d[i]![0] = d[i - 1]![0]! + kostenEinfuegen(stueck[i - 1]!);
  for (let i = 1; i <= m; i++) {
    const q = stueck[i - 1]!;
    const zeile = d[i]!;
    const vorige = d[i - 1]!;
    for (let j = 1; j <= n; j++) {
      const v = vers[ab + j - 1]!;
      zeile[j] = Math.min(
        vorige[j - 1]! + kostenErsetzen(q, v),
        vorige[j]! + kostenEinfuegen(q),
        zeile[j - 1]! + kostenFehlt(v)
      );
    }
  }
  let ende = 0;
  for (let j = 1; j <= n; j++) if (d[m]![j]! < d[m]![ende]! - EPS) ende = j;

  const schritte: Schritt[] = [];
  let i = m;
  let j = ende;
  while (i > 0) {
    const q = stueck[i - 1]!;
    const hier = d[i]![j]!;
    if (j > 0) {
      const v = vers[ab + j - 1]!;
      if (Math.abs(hier - (d[i - 1]![j - 1]! + kostenErsetzen(q, v))) < EPS) {
        schritte.push({ typ: "paar", q, v, vi: ab + j - 1 });
        i--;
        j--;
        continue;
      }
    }
    if (Math.abs(hier - (d[i - 1]![j]! + kostenEinfuegen(q))) < EPS) {
      schritte.push({ typ: "ein", q });
      i--;
      continue;
    }
    const v = vers[ab + j - 1]!;
    schritte.push({ typ: "fehlt", v, vi: ab + j - 1 });
    j--;
  }
  schritte.reverse();
  return { schritte, start: ab + j, ende: ab + ende, kosten: d[m]![ende]! };
}

/** Die Wörter einer Gruppe, die in dieser Spanne vorkommen. */
function gruppenGroesse(vers: readonly VersWort[], art: "rund" | "rundAussen" | "eckig", id: number): number {
  return vers.filter((w) => w[art] === id).length;
}

/** Aus den Schritten die Abweichungen, gleiche Arten nebeneinander zusammengefasst. */
function abweichungenAus(schritte: readonly Schritt[], vers: readonly VersWort[], offset: number): Abweichung[] {
  const out: Array<{ art: AbweichungsArt; zitat: string[]; text: string[]; klammer?: "rund" | "eckig"; nach: number }> = [];
  let nach = offset;
  // Zusammengefasst wird nur, was im unmittelbar vorigen Schritt entstand:
  // zwei ersetzte Wörter hintereinander sind eine Ersetzung, zwei durch ein
  // gleiches Wort getrennte sind zwei. Endung, Artikel und Klammergruppe
  // bleiben einzeln, sie benennen je ein Wort oder eine Gruppe.
  let schritt = 0;
  let zuletzt = -2;
  const haenge = (art: AbweichungsArt, z: string | null, t: string | null, klammer?: "rund" | "eckig") => {
    const letzte = out.at(-1);
    const zusammen =
      letzte !== undefined &&
      zuletzt === schritt - 1 &&
      letzte.art === art &&
      art !== "artikel" &&
      art !== "endung" &&
      art !== "klammer";
    if (zusammen) {
      if (z !== null) letzte.zitat.push(z);
      if (t !== null) letzte.text.push(t);
    } else {
      out.push({ art, zitat: z === null ? [] : [z], text: t === null ? [] : [t], nach, ...(klammer ? { klammer } : {}) });
    }
    zuletzt = schritt;
  };

  let k = 0;
  while (k < schritte.length) {
    const s = schritte[k]!;
    if (s.typ === "paar") {
      const kosten = kostenErsetzen(s.q, s.v);
      if (kosten > 0) {
        const art: AbweichungsArt =
          s.q.artikel && s.v.artikel ? "artikel" : kosten < K_ERSETZT ? "endung" : "ersetzt";
        haenge(art, s.q.roh, s.v.roh);
      }
      schritt++;
      nach++;
      k++;
      continue;
    }
    if (s.typ === "ein") {
      haenge(s.q.autor ? "einfuegung_autor" : s.q.artikel ? "artikel" : "eingefuegt", s.q.roh, null);
      schritt++;
      nach++;
      k++;
      continue;
    }
    // Ein Lauf fehlender Verswörter: ganze Klammergruppen herauslösen.
    const lauf: Array<{ v: VersWort; vi: number }> = [];
    while (k < schritte.length && schritte[k]!.typ === "fehlt") {
      const f = schritte[k] as { v: VersWort; vi: number };
      lauf.push({ v: f.v, vi: f.vi });
      k++;
    }
    // Die äußere runde Gruppe zuerst: Wer eine geschachtelte Anmerkung
    // übergeht, übergeht sie ganz; wer nur ihren inneren Teil weglässt, trifft
    // die innere Gruppe.
    let p = 0;
    weiter: while (p < lauf.length) {
      const w = lauf[p]!.v;
      for (const schicht of ["rundAussen", "rund", "eckig"] as const) {
        const id = w[schicht];
        if (id === null) continue;
        let q = p;
        while (q < lauf.length && lauf[q]!.v[schicht] === id) q++;
        if (q - p === gruppenGroesse(vers, schicht, id)) {
          haenge("klammer", null, lauf.slice(p, q).map((x) => x.v.roh).join(" "), schicht === "eckig" ? "eckig" : "rund");
          schritt++;
          p = q;
          continue weiter;
        }
      }
      haenge(w.artikel ? "artikel" : "ausgelassen", null, w.roh);
      schritt++;
      p++;
    }
  }
  return out.map((e) => ({
    art: e.art,
    ...(e.zitat.length > 0 ? { zitat: e.zitat.join(" ") } : {}),
    ...(e.text.length > 0 ? { text: e.text.join(" ") } : {}),
    ...(e.klammer ? { klammer: e.klammer } : {}),
    nach: e.nach,
  }));
}

const ANGEPASST: ReadonlySet<AbweichungsArt> = new Set(["endung", "artikel", "einfuegung_autor"]);

/**
 * Hält die Stücke eines Zitats gegen die Wörter einer Stelle. `woertlich` heißt
 * ohne jede Abweichung; `angepasst` heißt, es bleiben nur Endungen, Artikel,
 * Einfügungen des Autors und ganz übergangene runde Klammergruppen; alles
 * andere, auch eine übergangene eckige Gruppe, ist `abweichend`.
 */
export function gleicheAb(stuecke: readonly (readonly ZitatWort[])[], vers: readonly VersWort[]): AbgleichErgebnis {
  const abweichungen: Abweichung[] = [];
  let ab = 0;
  let offset = 0;
  let erster: number | null = null;
  let letzter = 0;
  let kosten = 0;
  for (const stueck of stuecke) {
    const { schritte, start, ende, kosten: k } = richteAus(stueck, vers, ab);
    kosten += k;
    abweichungen.push(...abweichungenAus(schritte, vers, offset));
    if (erster === null) erster = start;
    letzter = ende;
    ab = ende;
    offset += stueck.length;
  }
  const urteil: Urteil =
    abweichungen.length === 0
      ? "woertlich"
      : abweichungen.every((a) => ANGEPASST.has(a.art) || (a.art === "klammer" && a.klammer === "rund"))
        ? "angepasst"
        : "abweichend";
  return {
    urteil,
    abweichungen,
    teilzitat: { vorn: (erster ?? 0) > 0, hinten: letzter < vers.length },
    kosten,
  };
}
