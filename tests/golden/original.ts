/**
 * `bible_original`: der Grundtext, seine Morphologie und seine Grenzen.
 *
 * Geprüft wird an einem hebräischen Vers (OSHB-Codes samt Morphemtrenner) und
 * an einer griechischen Edition ohne Strong-Nummern. Die Morphologie ist der
 * Grund für den hebräischen Fall: Drei Schemata werden hier dekodiert, und ein
 * Nichtverb ist kein Sonderfall, sondern die Hälfte des Textes.
 *
 * Einzeln lauffähig: `bun run tests/golden/original.ts`
 */
import { buendel, fahre } from "../lib/buendel.ts";
import { MAX_BOOK_LENGTH } from "../../src/werkzeug-helfer.ts";
import { check, eq, has, lacks, abschluss, type Json } from "../lib/zusicherungen.ts";
import {
  BUCH_KEINE_ZEICHENKETTE,
  BUCH_ZU_LANG,
  KAPITEL_AUSSERHALB,
  VERSE_AUSSERHALB,
} from "../lib/meldungen.ts";
import { NO_ERROR } from "../lib/mcp-client.ts";

export const originalBuendel = buendel({
  name: "original",
  calls: {
    // Grenzen: Die Meldung muss die wirkliche Grenze nennen, nicht "positive integer"
    origVerse999: ["bible_original", { book: "Ps", chapter: 23, verse: 999 }],
    // 1. Mose 1,11 trägt an sechzehnter Stelle „in ihm" ohne Strong-Nummer. Die
    // Quelle verweist dort nur auf die Vorsilbe („b").
    origOhneStrong: ["bible_original", { book: "1. Mose", chapter: 1, verse: 11 }],
    // Mehrere Verse in einem Abruf (seit 0.7.0). Der 3. Johannesbrief, weil der
    // Mehrheitstext bei Vers 14 endet und Vers 15 dort fehlt: So lässt sich in
    // einem Fall prüfen, dass jedes Wort seinen Vers nennt und dass ein Vers
    // ohne Daten benannt wird, statt still zu fehlen.
    origBereich: ["bible_original", { book: "3. Johannes", chapter: 1, verses: "13-15" }],
    origEinzel13: ["bible_original", { book: "3. Johannes", chapter: 1, verse: 13 }],
    // Führt `verses` auf einen einzigen Vers, ist es die Antwort für einen Vers.
    origVersesEinzeln: ["bible_original", { book: "3. Johannes", chapter: 1, verses: "13" }],
    origBereichListe: ["bible_original", { book: "Ps", chapter: 23, verses: "1,3" }],
    // Die Grenze zählt Verse, nicht Zeichen: „1-11" ist kurz und einer zu viel.
    origZuViele: ["bible_original", { book: "Joh", chapter: 1, verses: "1-11" }],
    origGenauMax: ["bible_original", { book: "Joh", chapter: 1, verses: "1-10" }],
    origBereichUmgekehrt: ["bible_original", { book: "Joh", chapter: 1, verses: "10-5" }],
    origBereichOhneDaten: ["bible_original", { book: "3. Johannes", chapter: 1, verses: "15-16" }],
    origChap999: ["bible_original", { book: "Ps", chapter: 999, verse: 1 }],
    origBuchZahl: ["bible_original", { book: 123, chapter: 1, verse: 1 }],
    // Die drei Buchprüfungen liegen seit dem 06.08.2026 in `requireBookName`.
    // Gedeckt war davon hier nur der Typ: Ein Einbau, der die Länge aufhob oder
    // die werkzeugeigene „is required"-Meldung durch die eines anderen Werkzeugs
    // ersetzte, blieb in diesem Bündel grün (beides gemessen).
    origBuchFehlt: ["bible_original", { chapter: 1, verse: 1 }],
    origBuchZuLang: ["bible_original", { book: "J".repeat(MAX_BOOK_LENGTH + 10), chapter: 1, verse: 1 }],
    // Ein Nicht-String, dessen String()-Form die Längengrenze überschreitet
    // (26 Zahlen = 71 Zeichen). Er hält fest, dass der Typ vor der Länge geprüft
    // wird: Vertauscht meldet der Helfer hier die Länge statt des Typs, nennt
    // also die falsche Bedingung, und ohne diesen Fall blieb der Einbau in allen
    // vier Bündeln grün (gemessen 06.08.2026).
    origBuchListe: [
      "bible_original",
      { book: [1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26], chapter: 1, verse: 1 },
    ],
    ps231: ["bible_original", { book: "Psalm", chapter: 23, verse: 1 }],
    // Eine Edition ohne Strong-Nummern: das Feld fehlt dann, und das ist richtig.
    origSblgnt: ["bible_original", { book: "Joh", chapter: 3, verse: 16, texttyp: "sblgnt" }],
    // Ohne `texttyp` entscheidet das Buch. Für das NT war diese Vorgabe bis zum
    // 05.08.2026 von keiner Zusicherung gedeckt: Ein eingebauter Fehler, der sie
    // auf 'tr' umstellte, lieferte eine andere Textform und blieb grün.
    origNtVorgabe: ["bible_original", { book: "1Joh", chapter: 5, verse: 7 }],
    // Ein `texttyp` an einem AT-Buch ist kein Fehler, sondern gegenstandslos:
    // Geliefert wird der WLC, und der `hinweis` sagt, dass die Angabe übergangen
    // wurde. Ohne diesen Satz sähe die Antwort so aus, als hätte sie den
    // gewünschten Texttyp geliefert.
    origAtMitTexttyp: [
      "bible_original",
      { book: "Psalter", chapter: 23, verse: 1, texttyp: "sblgnt" },
    ],
    // Ein ungültiger `texttyp` am NT-Buch. Geprüft war bis zum 06.08.2026 allein
    // der Ressourcenweg, der die Meldung als JSON-RPC-Fehler führt: über das
    // Werkzeug ist sie ein `isError`-Ergebnis, also ein anderer Kanal.
    origTexttypUngueltig: [
      "bible_original",
      { book: "Joh", chapter: 3, verse: 16, texttyp: "quatsch" },
    ],
    // Robinson-Funktionsmarker, bis zum 02.09.2026 verworfen: der Komparativ an
    // μείζων (A-NSM-C), die Negation an οὐ (PRT-N), und das Possessivpronomen
    // ἐμόν (S-1SNSN), dessen Deklination hinter dem zweistelligen Besitzerblock
    // ganz wegfiel. Dieselbe Stelle in sblgnt (----NSMC) nannte den Komparativ
    // schon immer; beide Dekoder müssen dasselbe Wort liefern.
    origKomparativ: ["bible_original", { book: "Mt", chapter: 18, verse: 1 }],
    origKomparativSblgnt: ["bible_original", { book: "Mt", chapter: 18, verse: 1, texttyp: "sblgnt" }],
    origNegation: ["bible_original", { book: "Mt", chapter: 5, verse: 14 }],
    origPossessiv: ["bible_original", { book: "Joh", chapter: 4, verse: 34 }],
    // Ein unbekannter `texttyp` am AT-Buch: angenommen (das Ergebnis hängt nicht
    // an ihm), aber der Satz sagt „unbekannt"; bis zum 02.09.2026 hieß es „gilt
    // nur fürs NT" über einen Wert, der nirgends gilt.
    origAtTexttypUnbekannt: ["bible_original", { book: "Psalter", chapter: 23, verse: 1, texttyp: "quatsch" }],
    // Unbekanntes Buch: die Nachbarwerkzeuge prüften es, dieses bis zum 02.09.2026 nicht.
    origBuchUnbekannt: ["bible_original", { book: "Hesekiel-Zusatz", chapter: 1, verse: 1 }],
  },
  pruefe({ res }) {
    {
      const woerter = (res.origOhneStrong.json?.woerter ?? []) as Array<Record<string, unknown>>;
      const ohne = woerter.filter((w) => !("strong" in w));
      eq("1Mo 1,11: ein Wort ohne Strong-Nummer", ohne.length, 1);
      eq("1Mo 1,11: seine Grundform ist als fehlend gekennzeichnet", ohne[0]?.["grundform"], "—");
      check("1Mo 1,11: die übrigen Grundformen sind hebräisch", woerter.length > 10 && woerter.every((w) => "strong" in w === /[֐-׿]/.test(String(w["grundform"]))));
    }
    {
      const r = res.origAtTexttypUnbekannt;
      eq("Ps 23,1 mit unbekanntem texttyp: kein Fehler", r.isError, false);
      eq("Ps 23,1 mit unbekanntem texttyp: WLC", r.json?.texttyp, "wlc");
      has("Ps 23,1 mit unbekanntem texttyp: Satz sagt „unbekannt\"", String(r.json?.hinweis ?? ""), 'Der Texttyp "quatsch" ist unbekannt');
      lacks("Ps 23,1 mit unbekanntem texttyp: nicht „gilt nur fürs NT\"", String(r.json?.hinweis ?? ""), "gilt nur fürs NT");
      has("bible_original unbekanntes Buch: nennt das nächstliegende", res.origBuchUnbekannt.text, '"Hesekiel"');
    }
    {
      const morph = (r: typeof res.origKomparativ, wort: string): string => {
        const w = ((r.json?.woerter ?? []) as Array<Record<string, unknown>>).find((e) => Object.values(e).includes(wort));
        return String(w?.["morphologie"] ?? "");
      };
      has("Mt 18,1 byzantine: μειζων trägt den Komparativ", morph(res.origKomparativ, "μειζων"), "Komparativ");
      has("Mt 18,1 sblgnt: μείζων trägt denselben Komparativ", morph(res.origKomparativSblgnt, "μείζων"), "Komparativ");
      has("Mt 5,14 byzantine: οὐ trägt die Negation", morph(res.origNegation, "ου"), "Negation");
      has("Joh 4,34 byzantine: ἐμόν trägt Kasus und Besitzer", morph(res.origPossessiv, "εμον"), "Singular (Besitzer) Nominativ Singular neutrum");
    }
    const {
      origVerse999,
      origChap999,
      origBuchZahl,
      origBuchFehlt,
      origBuchZuLang,
      origBuchListe,
      ps231,
      origSblgnt,
      origNtVorgabe,
      origAtMitTexttyp,
      origTexttypUngueltig,
    } = res;

    // AT mit `texttyp`: geliefert wird der WLC, und der Hinweis sagt es.
    eq("AT mit texttyp: kein Fehler", origAtMitTexttyp.isError, false);
    eq("AT mit texttyp: liefert dennoch den WLC", origAtMitTexttyp.json?.texttyp, "wlc");
    has(
      "AT mit texttyp: der Hinweis benennt die übergangene Angabe",
      String(origAtMitTexttyp.json?.hinweis ?? ""),
      'Der Texttyp "sblgnt" gilt nur fürs NT; fürs AT wird der hebräische WLC verwendet.'
    );

    // Ungültiger texttyp am NT-Buch: über das Werkzeug ein `isError`-Ergebnis,
    // kein JSON-RPC-Fehler. Die Meldung zählt die drei erlaubten Werte auf, denn
    // ohne sie rät der Aufrufer.
    eq("ungültiger texttyp: isError", origTexttypUngueltig.isError, true);
    eq("ungültiger texttyp: kein JSON-RPC-Fehler", origTexttypUngueltig.code, NO_ERROR);
    has(
      "ungültiger texttyp: nennt den Wert",
      origTexttypUngueltig.text,
      'Unbekannter oder fürs NT ungültiger texttyp "quatsch"'
    );
    for (const erlaubt of ["byzantine", "sblgnt", "tr"]) {
      has(`ungültiger texttyp: nennt ${erlaubt}`, origTexttypUngueltig.text, `"${erlaubt}"`);
    }

    eq("bible_original verse: Text", origVerse999.text, VERSE_AUSSERHALB);
    eq("bible_original verse: isError", origVerse999.isError, true);

    // --- mehrere Verse ---
    {
      type Wort = Record<string, unknown>;
      const woerter = (j: typeof res.origBereich.json): Wort[] => (j?.woerter ?? []) as Wort[];
      const { origBereich, origEinzel13, origVersesEinzeln } = res;
      eq("Bereich: kein Fehler", origBereich.isError, false);
      eq("Bereich: reference nennt die Verse mit Daten", origBereich.json?.reference, "3 Johannes 1,13-14");
      eq("Bereich: Vers ohne Daten benannt", JSON.stringify(origBereich.json?.verse_ohne_daten), "[15]");
      has("Bereich: hinweis sagt es", String(origBereich.json?.hinweis ?? ""), "Für Vers 15 führt diese Edition keine Daten");
      check("Bereich: jedes Wort nennt seinen Vers", woerter(origBereich.json).every((w) => w.vers === 13 || w.vers === 14));
      // Die Wörter von Vers 13 sind dieselben wie im Einzelabruf, nur mit `vers`
      // davor. Gegen den Einzelabruf geprüft, nicht gegen ein Literal.
      const ohneVers = woerter(origBereich.json)
        .filter((w) => w.vers === 13)
        .map(({ vers: _vers, ...rest }) => rest);
      eq(
        "Bereich: Vers 13 trägt die Wörter des Einzelabrufs",
        JSON.stringify(ohneVers),
        JSON.stringify(woerter(origEinzel13.json))
      );
      check("Einzelvers: kein vers am Wort", woerter(origEinzel13.json).every((w) => !("vers" in w)));
      eq(
        "verses mit einem Vers: dieselbe Antwort wie verse",
        JSON.stringify(origVersesEinzeln.json),
        JSON.stringify(origEinzel13.json)
      );
      eq("Liste: reference in der Listenform", res.origBereichListe.json?.reference, "Psalter 23,1.3");
      check(
        "Liste: nur die genannten Verse",
        woerter(res.origBereichListe.json).every((w) => w.vers === 1 || w.vers === 3)
      );
      eq("elf Verse: isError", res.origZuViele.isError, true);
      eq(
        "elf Verse: Meldung nennt die Grenze",
        res.origZuViele.text,
        "Error: 'verses' may name at most 10 verses per call for this tool; split a longer passage into several calls"
      );
      eq("zehn Verse: kein Fehler", res.origGenauMax.isError, false);
      eq("zehn Verse: reference", res.origGenauMax.json?.reference, "Johannes 1,1-10");
      eq("umgekehrte Spanne: isError", res.origBereichUmgekehrt.isError, true);
      has("umgekehrte Spanne: nennt die Bedingung", res.origBereichUmgekehrt.text, "the first number must not be greater than the second");
      eq("kein Vers mit Daten: isError", res.origBereichOhneDaten.isError, true);
      eq(
        "kein Vers mit Daten: Meldung nennt Stelle und Edition",
        res.origBereichOhneDaten.text,
        "Keine Urtext-Daten für 3. Johannes 1,15-16 (Texttyp byzantine)."
      );
    }
    eq("bible_original chapter", origChap999.text, KAPITEL_AUSSERHALB);
    eq("bible_original book=123: nennt den Typ", origBuchZahl.text, BUCH_KEINE_ZEICHENKETTE);
    // Zeichengleich, nicht als Teilstring: Die Beispiele gehören zum Werkzeug,
    // und genau sie sind der Grund, warum die Meldung nicht in den Helfer wandert.
    eq(
      "bible_original book fehlt: eigene Meldung samt eigenen Beispielen",
      origBuchFehlt.text,
      "Error: 'book' is required (e.g. '1. Mose', 'Jesaja', 'Römer')."
    );
    eq("bible_original: langer Buchname", origBuchZuLang.text, BUCH_ZU_LANG);
    eq(
      "bible_original: langer Nicht-String nennt den Typ, nicht die Länge",
      origBuchListe.text,
      BUCH_KEINE_ZEICHENKETTE
    );

    const w = (ps231.json?.woerter ?? []) as Array<Json>;
    eq("Ps 23,1: Wortzahl", w.length, 6);
    eq("Ps 23,1: texttyp", ps231.json?.texttyp, "wlc");
    eq("Ps 23,1: Morphemtrenner erhalten", w[3]?.wort, "רֹ֝עִ֗/י");
    eq("Ps 23,1: Strong", w[3]?.strong, "H7462");
    eq("Ps 23,1: Code", w[3]?.code, "HVqrmsc/Sp1cs");
    has("Ps 23,1: Morphologie aufgelöst", String(w[3]?.morphologie ?? ""), "Partizip aktiv maskulin Singular konstrukt");
    eq("Ps 23,1: Nichtverb dekodiert", w[4]?.morphologie, "Partikel (Negation)");

    // Jedes bedingte Feld fehlt aus einem gemessenen Grund, und jedes zerbräche
    // einen prüfenden Client, wäre es als required deklariert.
    const sblgnt = (origSblgnt.json?.woerter ?? []) as Array<Json>;
    check("Joh 3,16 (sblgnt): Wörter vorhanden", sblgnt.length > 0);
    check("Joh 3,16 (sblgnt): ohne Strong-Nummern", sblgnt.every((x) => !("strong" in x)));

    // Die AT-Vorgabe deckt `ps231` oben mit ab (kein `texttyp`, Antwort 'wlc').
    // Hier die NT-Vorgabe, und zwar am schärfsten möglichen Vers: 1Joh 5,7 ist
    // die eine Stelle, an der die drei NT-Editionen weit auseinandergehen. Der
    // Mehrheitstext liest fünf Wörter, der Textus Receptus trägt hier das Comma
    // Johanneum und ist um ein Vielfaches länger. Eine verrutschte Vorgabe
    // bricht deshalb beide Zusicherungen und nicht nur die erste.
    eq("1Joh 5,7 ohne texttyp: Vorgabe byzantine", origNtVorgabe.json?.texttyp, "byzantine");
    eq("1Joh 5,7 ohne texttyp: Wortzahl des Mehrheitstextes",
      ((origNtVorgabe.json?.woerter ?? []) as Array<Json>).length, 5);
    // Die Kopiervorlage, hier aus dem AT: Der Datenbankname lautet „Psalter".
    eq("kurzref: Ps 23,1", ps231.json?.kurzref, "Ps 23,1");

  },
});

if (import.meta.main) {
  await fahre([originalBuendel]);
  abschluss();
}
