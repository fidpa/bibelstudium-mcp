/**
 * Registry der deutschen Bibelübersetzungen, die dieser Server führt.
 *
 * Das Feld `license` erscheint in THIRD_PARTY_LICENSES.md und im README;
 * Schlachter 1951 verlangt eine Nennung (CC BY 4.0, Genfer Bibelgesellschaft,
 * Lizenzangabe unter https://ebible.org/deu1951/copyright.htm).
 */

/**
 * `attribution` ist die Nennung, die die Lizenz beim Weitergeben verlangt, und
 * `null` dort, wo sie keine verlangt (Public Domain). Sie steht hier und nicht
 * nur in THIRD_PARTY_LICENSES.md, weil ein gehosteter Server die Texte
 * öffentlich verfügbar macht: CC BY zählt genau das als „Share", und wer den
 * Server nur über MCP benutzt, sieht keine Repository-Datei und keine Website.
 * Der Server hängt die Nennung deshalb an jede betroffene Antwort (Feld
 * `quellen`). Beim Ergänzen einer Übersetzung: `null` ist eine Aussage, kein
 * vergessener Wert.
 *
 * `quelle` sagt, woher der Text kommt, und das ist keine Beschreibung, sondern
 * eine Weiche: `scripts/download.ts` leitet seine Arbeitsliste aus dieser
 * Registry ab, und `scripts/setup.ts` führt diesen Schritt als `required`, bricht
 * also den ganzen Erstaufbau ab, wenn eine Übersetzung nicht lädt. Ein Eintrag
 * mit `quelle: "lokal"` liegt nicht bei bolls.life; stünde er ohne dieses Feld
 * hier, versuchte jeder `bun run setup` und jedes `bible_setup` einen Abruf, der
 * mit 404 endet, und die sieben folgenden Datensätze fielen mit aus.
 *
 * `verseMax` ist die Höchstzahl Verse, die eine Antwort aus dieser Ausgabe im
 * Wortlaut tragen darf, und `null` dort, wo es keine Grenze gibt. Sie steht hier
 * aus demselben Grund wie `license` und `attribution`: Es ist eine Bedingung,
 * die am Text hängt und nicht am Server, und ein globaler Schalter beschnitte
 * die gemeinfreien Ausgaben mit. Auch hier ist `null` eine Aussage und kein
 * vergessener Wert; `satisfies` unten erzwingt sie bei jedem neuen Eintrag.
 */

/**
 * Verse im Wortlaut je Abruf, für beide Schlachter-Ausgaben zugesagt. Eine
 * einzige Zahl, weil es im Code dieselbe Regel ist; die Rechtsgründe der beiden
 * Ausgaben unterscheiden sich, ihr Verhalten nicht. Wer die Grenze ändern oder
 * aufheben will, ändert diese Zeile und die Registry-Einträge darunter: Kein
 * Handler kennt den Wert, alle fragen `verseBudget()` in `verse-budget.ts`.
 */
const VERSE_MAX_GBG = 20;

export const TRANSLATIONS = {
  LUT: {
    name: "Luther 1912",
    license: "Public Domain",
    attribution: null,
    quelle: "bolls",
    verseMax: null,
  },
  SCH: {
    name: "Schlachter 1951",
    license: "CC BY 4.0 (Genfer Bibelgesellschaft / ebible.org)",
    // Zwei Adressen, und beide sind Auflage, nicht Freundlichkeit: CC BY 4.0
    // verlangt in Ziffer 3.a.1.C, die Lizenz zu benennen **und** ihren Text
    // oder eine URI darauf beizugeben, und in 3.a.1.A die Herkunftsangabe der
    // Quelle. Bis 0.6.31 stand hier allein die Quellseite; die Lizenz war
    // benannt, aber nur mittelbar erreichbar. Die Quellseite selbst schreibt
    // den Rechteinhaber „Genfer Bibelgeschellschaft"; das ist ein Tippfehler
    // dort und wird hier berichtigt, denn die Namensnennung soll den
    // Rechteinhaber nennen und nicht seine Verschreibung.
    attribution:
      "Die Heilige Schrift, Schlachter 1951, © 1951 Genfer Bibelgesellschaft " +
      "(Geneva Bible Society), bereitgestellt unter CC BY 4.0, " +
      "https://creativecommons.org/licenses/by/4.0/, Lizenzerklärung " +
      "https://ebible.org/deu1951/copyright.htm",
    quelle: "bolls",
    verseMax: VERSE_MAX_GBG,
  },
  ELB: {
    name: "Elberfelder 1871",
    license: "Public Domain",
    attribution: null,
    quelle: "bolls",
    verseMax: null,
  },
  MB: {
    name: "Menge 1939",
    license: "Public Domain",
    attribution: null,
    quelle: "bolls",
    verseMax: null,
  },
  SLT: {
    name: "Schlachter 2000",
    // Was das Feld beantwortet, ist „unter welchen Bedingungen", nicht „aufgrund
    // welcher Vereinbarung": Der Umfang eines Vertrags geht den Aufrufer nichts
    // an. Bis 0.6.8 stand hier dessen Reichweite, und zwar in jeder Antwort.
    license: "Mit Genehmigung der Genfer Bibelgesellschaft",
    // Der Wortlaut ist vorgeschrieben, nicht gewählt: Der Lizenzvertrag mit der
    // Genfer Bibelgesellschaft gibt ihn in seiner Ziffer 5.a wörtlich vor
    // („gibt den Copyrightvermerk wie folgt an"). Er steht dort
    // dreizeilig; die Zeilenumbrüche werden hier zu Satzzeichen, weil das Feld
    // eine Zeichenkette in einer JSON-Nutzlast ist. Bis 0.6.30 stand hier der
    // Kurzvermerk „© 2000 Genfer Bibelgesellschaft", der weder dem vollen noch
    // dem kurzen Vermerk der Rahmenbedingungen von 2023 entsprach. Wer ihn
    // ändert, ändert eine Vertragspflicht: erst fragen, dann tippen.
    attribution:
      "Bibeltext der Schlachter, Copyright 2000 © Genfer Bibelgesellschaft. " +
      "Wiedergegeben mit freundlicher Genehmigung. Alle Rechte vorbehalten.",
    quelle: "lokal",
    verseMax: VERSE_MAX_GBG,
  },
} as const satisfies Record<string, TranslationMeta>;

/**
 * Der Bauplan eines Registry-Eintrags. Er steht hier, damit `satisfies` oben
 * jeden neuen Eintrag auf Vollständigkeit prüft: `attribution` und `quelle`
 * lassen sich sonst vergessen, und beide fallen erst im Betrieb auf.
 */
interface TranslationMeta {
  readonly name: string;
  readonly license: string;
  readonly attribution: string | null;
  readonly quelle: "bolls" | "lokal";
  readonly verseMax: number | null;
}

export type TranslationCode = keyof typeof TRANSLATIONS;

/**
 * Die eingebaute Voreinstellung. Sie ist bewusst eine gemeinfreie Ausgabe:
 * Jeder Klon führt sie, während `SLT` nur dort existiert, wo der Betreiber sie
 * eingespielt hat. Eine hier eingetragene Ausgabe, die eine Installation nicht
 * hat, ließe jeden Abruf ohne `translation` in eine Fehlermeldung laufen.
 *
 * Ein Endpunkt kann davon abweichen, ohne diese Zahl anzufassen: siehe
 * `EFFECTIVE_DEFAULT_TRANSLATION` in `werkzeug-helfer.ts`. Diese Konstante bleibt der
 * Rückfallwert und behält ihre **zweite** Bedeutung im Datenaufbau, wo
 * `download.ts` an ihr festmacht, welcher Lauf die Tabellen `books` und
 * `aliases` schreibt. Beides auseinanderzuhalten ist der Grund, warum die
 * Abweichung nicht hier steht: Eine Umgebungsvariable des Servers darf nicht
 * bestimmen, woher die Buchnamen stammen.
 */
export const DEFAULT_TRANSLATION: TranslationCode = "LUT";

/** Kleingeschriebene Eingabe → kanonisches Kürzel (die Kürzel selbst gelten auch). */
const TRANSLATION_ALIASES: Record<string, TranslationCode> = {
  lut: "LUT", luther: "LUT", luther1912: "LUT",
  sch: "SCH", schlachter: "SCH", schlachter1951: "SCH",
  elb: "ELB", elberfelder: "ELB", elberfelder1871: "ELB",
  mb: "MB", menge: "MB", menge1939: "MB",
  // „schlachter" allein bleibt bei der 1951er: Das Kürzel SCH und dieser Alias
  // sind seit 0.1 veröffentlicht, und eine stillschweigende Umleitung auf eine
  // andere Ausgabe wäre eine Breaking Change im Gewand einer Ergänzung.
  slt: "SLT", sch2000: "SLT", schlachter2000: "SLT",
};

/**
 * Löst ein Werkzeugargument zu einem Übersetzungskürzel auf. Fehlende oder
 * leere Eingabe fällt auf `fallback` zurück; unbekannte Eingabe liefert null,
 * die Meldung gibt der Aufrufer aus.
 *
 * `fallback` ist ein Parameter und keine feste Konstante, weil ein Endpunkt
 * eine andere Voreinstellung führen darf als ein Klon. Wer ihn wegläßt, bekommt
 * die eingebaute; das gilt für den Datenaufbau, der von der Umgebung des
 * Servers nichts wissen soll.
 */
export function resolveTranslation(
  input: unknown,
  fallback: TranslationCode = DEFAULT_TRANSLATION
): TranslationCode | null {
  if (input === undefined || input === null || input === "") return fallback;
  if (typeof input !== "string") return null;
  // `hasOwn`, weil ein gewöhnliches Objekt auch Geerbtes findet: „constructor"
  // galt als bekanntes Kürzel und endete als TypeError (gemessen 24.12.2026).
  const alias = input.trim().toLowerCase();
  return Object.hasOwn(TRANSLATION_ALIASES, alias) ? TRANSLATION_ALIASES[alias]! : null;
}
