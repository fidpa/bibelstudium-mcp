/**
 * `bible_search`: Volltextsuche über die deutschen Ausgaben.
 *
 * Drei Dinge stehen hier auf dem Spiel. Dass `treffer` Verse zählt und
 * `vorkommen_gesamt` Vorkommen, denn ohne diese Trennung wird die eine Zahl aus
 * der anderen geschätzt. Dass eine ausgelassene Zählung dasteht, statt einfach
 * zu fehlen. Und dass der Klammerhinweis aus den ausgelieferten Versen entsteht
 * und nicht aus allen Treffern.
 *
 * Hier liegt außerdem der Selbsttest des Schemaprüfers: Er braucht eine echte
 * Antwort, an der er fünf Arten von Abweichung erkennen muss, und die stellt
 * dieses Bündel ohnehin.
 *
 * Einzeln lauffähig: `bun run tests/golden/search.ts`
 */
import { buendel, fahre } from "../lib/buendel.ts";
import { check, eq, has, hint, lacks, abschluss, type Json } from "../lib/zusicherungen.ts";
import { BUCH_ZU_LANG } from "../lib/meldungen.ts";
import { MAX_BOOK_LENGTH, MAX_QUERY_LENGTH } from "../../src/werkzeug-helfer.ts";

// Drei Bedingungen an `query`, drei Meldungen. Gefaltet meldete auch ein zu
// langer Ausdruck "is required", obwohl er gesetzt und eine Zeichenkette war.
const QUERY_ZU_LANG = "a".repeat(MAX_QUERY_LENGTH + 1);
import { isRecord, schemaErrors } from "../schema-validator.ts";

const OVERLONG_NAME = "J".repeat(MAX_BOOK_LENGTH + 10);

export const searchBuendel = buendel({
  name: "search",
  calls: {
    // Zwischen Vorgabe (10) und Obergrenze (50): Nur hier zeigt sich, ob die
    // gewöhnliche Kürzung gemeldet wird.
    sucheZwanzig: ["bible_search", { query: "Hirte", translation: "LUT" }],
    sucheLimitNull: ["bible_search", { query: "Hirte", translation: "LUT", limit: 0 }],
    sucheVerteilung: ["bible_search", { query: "Gnade", translation: "LUT", limit: 1 }],
    suchePhrasePraefix: ["bible_search", { query: '"Gnade um Gna*"', translation: "LUT" }],
    sucheDeutscheZeichen: ["bible_search", { query: "„Gnade um Gnade“", translation: "LUT" }],
    sucheSternInnen: ["bible_search", { query: '"Gna* um Gnade"', translation: "LUT" }],
    sucheNfd: ["bible_search", { query: "führte".normalize("NFD"), translation: "LUT", limit: 1 }],
    sucheNfc: ["bible_search", { query: "führte".normalize("NFC"), translation: "LUT", limit: 1 }],
    sucheImBuch: ["bible_search", { query: "und", book: "Psalm", translation: "LUT", limit: 2 }],
    sucheImBuchMax: ["bible_search", { query: "und", book: "Psalm", translation: "LUT", limit: 50 }],
    searchLieb: ["bible_search", { query: "lieb*", book: "1Joh" }],
    searchLongBook: ["bible_search", { query: "Gnade", book: OVERLONG_NAME }],
    searchQueryZahl: ["bible_search", { query: 123 }],
    searchQueryZuLang: ["bible_search", { query: QUERY_ZU_LANG }],
    searchQueryFehlt: ["bible_search", {}],
    // Oberhalb der Scan-Grenze entfallen die beiden gezählten Felder: das gehört gesagt
    searchOverLimit: ["bible_search", { query: "der", limit: 2 }],
    // Der Klammerhinweis der Suche, beide Richtungen. Er entsteht aus den
    // Versen, die die Antwort ausliefert, nicht aus allen Treffern: Wo die
    // Wortlaut-Grenze greift, tragen die übrigen Zeilen ihren Text weiterhin, und
    // ein Hinweis daraus warnte vor Klammern in Versen, die niemand zu sehen
    // bekommt. Die 2000er ist die einzige geführte Ausgabe mit beidem, Klammern
    // und Grenze (1925 Verse mit Klammerwort gegen 137 in der Menge-Bibel, die
    // keine Grenze hat); der Fall ist deshalb nur mit ihr zu stellen. Bei "Bund"
    // trägt keiner der ersten zwanzig Treffer Klammern, ein späterer schon.
    klammerSucheGrenze: ["bible_search", { query: "Bund", translation: "SLT", limit: 50 }],
    klammerSucheMb: ["bible_search", { query: "Bethlehem", book: "1. Mose", translation: "MB", limit: 30 }],
    // Der Phrasenzweig von `buildFtsQuery`. Er wird von der Fehlermeldung des
    // Werkzeugs ausdrücklich beworben ('"Gnade um Gnade"'), und bis zum
    // 06.08.2026 betrat ihn kein einziger Aufruf: geprüft war allein die
    // Präfixsuche. Eine Bewerbung ohne Absicherung ist die schlechtere Hälfte.
    searchPhrase: ["bible_search", { query: "Gnade um Gnade" }],
    // Eine Eingabe ohne durchsuchbares Wort und eine ohne Treffer. Beides sind
    // Ergebnisse, keine Pannen, und beide Meldungen nennen einen Ausweg.
    searchOhneWort: ["bible_search", { query: "???" }],
    searchOhneTreffer: ["bible_search", { query: "Xyzzyfoo" }],
    // Die beiden Längengrenzen an der Grenze selbst. Geprüft war bisher nur ein
    // Wert dahinter (60 bzw. 101), und ein Wechsel auf `>=` wiese gültige
    // Eingabe ab, ohne dass ein Lauf rot würde.
    searchBuchGrenze: ["bible_search", { query: "Gnade", book: "J".repeat(MAX_BOOK_LENGTH) }],
    searchBuchUeberGrenze: ["bible_search", { query: "Gnade", book: "J".repeat(MAX_BOOK_LENGTH + 1) }],
    searchQueryGrenze: ["bible_search", { query: "a".repeat(MAX_QUERY_LENGTH) }],
    searchQueryUeberGrenze: ["bible_search", { query: "a".repeat(MAX_QUERY_LENGTH + 1) }],
    // `limit` wird auf 50 geklemmt. Der Hinweis darf dann nicht mehr zum
    // Erhöhen auffordern: Am 06.08.2026 tat er es am laufenden Dienst
    // (`limit: 1000`, fünfzig Treffer, „limit erhöhen"), und das schickt den
    // Aufrufer in eine Wiederholung, die nichts ändert. Beide Richtungen, denn
    // unterhalb der Grenze ist das Erhöhen der richtige Ausweg.
    searchLimitUeber: ["bible_search", { query: "Gnade", limit: 1000 }],
    searchLimitUnter: ["bible_search", { query: "Gnade", limit: 5 }],
    // Seit dem 02.09.2026 filtert die Suche über rowid-Blöcke je Übersetzung und
    // Buch und sortiert nach rowid. Drei Pins ohne Zeitmessung: die Reihenfolge
    // (Melchisedek in Luther: 1 Mose 14,18, Hebräer 7,1, Hebräer 7,10), und die
    // beiden Grenzen des Luther-Blocks mit einem Wort, das der Nachbarvers
    // jenseits der Grenze ebenfalls trägt (rowid 31072 ist Elberfelder Offb 22,21
    // mit „Gnade", rowid 62175 Menge 1Mo 1,1 mit „Anfang"; gemessen 02.09.2026).
    searchMelchisedek: ["bible_search", { query: "Melchisedek" }],
    searchBlockUnten: ["bible_search", { query: "Gnade", book: "1. Mose", limit: 50 }],
    searchBlockOben: ["bible_search", { query: "Anfang", book: "Offenbarung", limit: 50 }],
    searchUebersetzungUnbekannt: ["bible_search", { query: "Gnade", translation: "XYZ" }],
    searchBuchZahl: ["bible_search", { query: "Gnade", book: 123 }],
    // Mehrere Suchbegriffe: Die Markierungen aller Begriffe zusammen sind keine
    // Häufigkeit. „Himmel Erde" markiert in 128 Versen 272 Stellen, „und der"
    // liegt über der Scan-Grenze (gemessen 25.12.2026).
    sucheZweiWoerter: ["bible_search", { query: "Hirte mangeln", translation: "LUT" }],
    sucheZweiVerteilt: ["bible_search", { query: "Himmel Erde", translation: "LUT", limit: 1 }],
    sucheZweiUeberGrenze: ["bible_search", { query: "und der", translation: "LUT", limit: 1 }],
    suchePhraseUndWort: ["bible_search", { query: '"Gnade um Gnade" Fülle', translation: "LUT" }],
    sucheDoppelt: ["bible_search", { query: "Hirte hirte", translation: "LUT" }],
  },
  pruefe({ res }, ctx) {
    {
      const zwei = res.sucheZweiWoerter.json;
      eq("Hirte mangeln: ein Vers", zwei?.treffer, 1);
      check("Hirte mangeln: kein vorkommen_gesamt", zwei !== null && !("vorkommen_gesamt" in zwei));
      lacks("Hirte mangeln: behauptet keinen Mehrfachtreffer", hint(zwei), "passt der Suchbegriff mehrfach");
      has("Hirte mangeln: sagt, was treffer zählt", hint(zwei), "in denen alle 2 Suchbegriffe stehen (1)");
      has("Hirte mangeln: nennt den Weg zur Häufigkeit", hint(zwei), "sucht es allein");
      check("Phrase und Wort: zwei Begriffe, kein vorkommen_gesamt", res.suchePhraseUndWort.json?.treffer === 1 && !("vorkommen_gesamt" in res.suchePhraseUndWort.json));

      const verteilt = (res.sucheZweiVerteilt.json?.verteilung ?? []) as Json[];
      eq("Himmel Erde: 128 Verse", res.sucheZweiVerteilt.json?.treffer, 128);
      check("Himmel Erde: verteilung besetzt", verteilt.length > 1);
      eq("Himmel Erde: verteilung ergibt die Verse", verteilt.reduce((s, b) => s + Number(b.treffer), 0), 128);
      check("Himmel Erde: verteilung ohne vorkommen", verteilt.every((b) => !("vorkommen" in b)));
      lacks("Himmel Erde: der Hinweis nennt kein Feld 'vorkommen'", hint(res.sucheZweiVerteilt.json), "'vorkommen'");

      const ueber = res.sucheZweiUeberGrenze.json;
      check("und der: über der Scan-Grenze", Number(ueber?.treffer) > 1000);
      has("und der: allein die Verteilung fehlt der Grenze wegen", hint(ueber), "'verteilung' fehlt deshalb hier");
      lacks("und der: verspricht kein vorkommen_gesamt", hint(ueber), "'vorkommen_gesamt'");

      // Dasselbe Wort zweimal bleibt ein Begriff.
      eq("Hirte hirte: Vorkommen wie bei Hirte", res.sucheDoppelt.json?.vorkommen_gesamt, res.sucheZwanzig.json?.vorkommen_gesamt);
      eq("Hirte: 22 Vorkommen", res.sucheZwanzig.json?.vorkommen_gesamt, 22);
    }
    {
      eq("Hirte: 20 Treffer", res.sucheZwanzig.json?.treffer, 20);
      has("Hirte: die Kürzung auf die Vorgabe steht da", hint(res.sucheZwanzig.json), "Nur die ersten 10 von 20 Treffern");
      eq("limit 0: ein Treffer, nicht keiner", (res.sucheLimitNull.json?.verse as unknown[] | undefined)?.length, 1);
      has("limit 0: und die Kürzung steht da", hint(res.sucheLimitNull.json), "Nur die ersten 1 von 20");

      const verteilung = (res.sucheVerteilung.json?.verteilung ?? []) as Array<{ treffer: number; vorkommen: number }>;
      const treffer = Number(res.sucheVerteilung.json?.treffer);
      const vorkommen = Number(res.sucheVerteilung.json?.vorkommen_gesamt);
      check("Gnade: mehr Vorkommen als Verse", vorkommen > treffer, `${vorkommen} gegen ${treffer}`);
      eq("Gnade: die Verteilung ergibt die Vorkommen", verteilung.reduce((s, b) => s + b.vorkommen, 0), vorkommen);
      eq("Gnade: die Verteilung ergibt die Treffer", verteilung.reduce((s, b) => s + b.treffer, 0), treffer);

      eq("Phrase mit offenem Ende: findet Joh 1,16", res.suchePhrasePraefix.json?.treffer, 1);
      eq("deutsche Anführungszeichen: eine Phrase", res.sucheDeutscheZeichen.json?.treffer, 1);
      eq("Stern mitten in der Phrase: kein Treffer", res.sucheSternInnen.json?.treffer, 0);
      has("Stern mitten in der Phrase: sagt, dass er entfiel", hint(res.sucheSternInnen.json), "blieb unberücksichtigt");
      lacks("Phrase mit offenem Ende: kein solcher Satz", hint(res.suchePhrasePraefix.json), "blieb unberücksichtigt");
      check("führte: es gibt Treffer", Number(res.sucheNfc.json?.treffer) > 0);
      eq("führte: zerlegter Umlaut findet dasselbe", res.sucheNfd.json?.treffer, res.sucheNfc.json?.treffer);

      for (const [name, r] of [["limit 2", res.sucheImBuch], ["limit 50", res.sucheImBuchMax]] as const) {
        lacks(`Suche im Buch, ${name}: rät nicht zum Einschränken auf ein Buch`, hint(r.json), "auf ein Buch");
        has(`Suche im Buch, ${name}: nennt einen gehbaren Weg`, hint(r.json), "den Suchausdruck verengen");
      }
    }
    {
      const stellen = (r: typeof res.searchMelchisedek) =>
        ((r.json?.verse ?? []) as Array<Record<string, unknown>>).map((v) => String(v["stelle"]));
      eq("Melchisedek (LUT): Reihenfolge nach Buch, Kapitel, Vers", JSON.stringify(stellen(res.searchMelchisedek)), JSON.stringify(["1 Mose 14,18", "Hebräer 7,1", "Hebräer 7,10"]));
      eq("Gnade in 1. Mose (LUT): 19 Treffer", res.searchBlockUnten.json?.treffer, 19);
      check("Gnade in 1. Mose (LUT): kein Treffer jenseits der unteren Blockgrenze", stellen(res.searchBlockUnten).length > 0 && stellen(res.searchBlockUnten).every((s) => s.startsWith("1 Mose ")), stellen(res.searchBlockUnten).join(", "));
      eq("Anfang in Offenbarung (LUT): 6 Treffer", res.searchBlockOben.json?.treffer, 6);
      check("Anfang in Offenbarung (LUT): kein Treffer jenseits der oberen Blockgrenze", stellen(res.searchBlockOben).length > 0 && stellen(res.searchBlockOben).every((s) => s.startsWith("Offenbarung ")), stellen(res.searchBlockOben).join(", "));
      // Ein vertauschter Block wäre an dieser Zahl unverwechselbar: ELB 197,
      // MB 292, SCH 338, SLT 373 (gemessen 02.09.2026).
      eq("Gnade (LUT), ganze Bibel: 244 Treffer", res.searchLimitUeber.json?.treffer, 244);
      has("bible_search translation=XYZ: abgewiesen", res.searchUebersetzungUnbekannt.text, 'Unknown translation "XYZ"');
      eq("bible_search book=123: nennt den Typ", res.searchBuchZahl.text, "Error: 'book' must be a German book name.");
      // `verteilung` gruppiert nach Buch ohne `book` und nach Kapitel mit; der
      // Schlüssel war bis zum 02.09.2026 von keiner Zusicherung beim Namen genannt.
      const vert = (r: typeof res.searchPhrase) => ((r.json?.verteilung ?? []) as Array<Record<string, unknown>>);
      check("Phrase ohne book: verteilung je Buch", vert(res.searchPhrase).length > 1 && vert(res.searchPhrase).every((e) => "buch" in e && !("kapitel" in e)), JSON.stringify(vert(res.searchPhrase)[0]));
      check("lieb* in 1Joh: verteilung je Kapitel", vert(res.searchLieb).length > 1 && vert(res.searchLieb).every((e) => "kapitel" in e && !("buch" in e)), JSON.stringify(vert(res.searchLieb)[0]));
    }
    // Schema gegen Verhalten: `default` und `max` aus der Beschreibung des
    // `limit`-Arguments müssen mit dem übereinstimmen, was der Handler tut.
    // Beide kommen seit dem 02.09.2026 aus einer Konstante; diese Zusicherung
    // hält fest, dass niemand wieder eine nackte Zahl daneben schreibt.
    {
      const tool = ctx.tools.find((t) => t["name"] === "bible_search") ?? {};
      const props = ((tool["inputSchema"] as Record<string, unknown> | undefined)?.["properties"] ?? {}) as Record<string, Record<string, unknown>>;
      const m = /\(default (\d+), max (\d+)\)/.exec(String(props["limit"]?.["description"] ?? ""));
      check("bible_search: limit-Beschreibung nennt default und max", m !== null, String(props["limit"]?.["description"]));
      eq("bible_search: default im Schema gleich der Beschreibung", props["limit"]?.["default"], Number(m?.[1]));
      eq("bible_search: max der Beschreibung gleich der Klemmung", (res.searchLimitUeber.json?.verse as unknown[] ?? []).length, Number(m?.[2]));
    }

    const {
      searchLieb, searchLongBook, searchOverLimit,
      searchQueryZahl, searchQueryZuLang, searchQueryFehlt,
      klammerSucheGrenze, klammerSucheMb,
      searchPhrase, searchOhneWort, searchOhneTreffer,
      searchBuchGrenze, searchBuchUeberGrenze, searchQueryGrenze, searchQueryUeberGrenze,
      searchLimitUeber, searchLimitUnter,
    } = res;

    // Die Klemmung selbst und der Ausweg, den sie übrig lässt.
    eq("limit=1000: auf 50 geklemmt", (searchLimitUeber.json?.verse as unknown[] ?? []).length, 50);
    has("limit=1000: Kürzung wird gemeldet", hint(searchLimitUeber.json), "Nur die ersten 50 von");
    lacks("limit=1000: fordert nicht zum Erhöhen auf", hint(searchLimitUeber.json), "limit erhöhen");
    has("limit=1000: nennt den gangbaren Ausweg", hint(searchLimitUeber.json), "auf ein Buch einschränken");
    has("limit=5: Erhöhen bleibt der Ausweg", hint(searchLimitUnter.json), "limit erhöhen");
    eq("limit=5: fünf Treffer gelistet", (searchLimitUnter.json?.verse as unknown[] ?? []).length, 5);

    // Ein Buchname genau an MAX_BOOK_LENGTH kommt durch die Längenprüfung und
    // scheitert erst an der Buchauflösung; eins darüber wird von der Länge
    // abgewiesen. Die Meldungen sind verschieden, und genau das ist die
    // Aussage: Eine Länge, die als „kein Buchname" gemeldet wird, schickt den
    // Aufrufer auf die falsche Suche.
    has(
      `book mit ${MAX_BOOK_LENGTH} Zeichen: Grenze noch gültig`,
      searchBuchGrenze.text,
      "ist kein Buch dieser Bibel-Datenbank"
    );
    eq(
      `book mit ${MAX_BOOK_LENGTH + 1} Zeichen: Grenze überschritten`,
      searchBuchUeberGrenze.text,
      BUCH_ZU_LANG
    );
    // Eine Anfrage an MAX_QUERY_LENGTH wird gesucht (und findet nichts), eins
    // darüber abgewiesen.
    has(
      `query mit ${MAX_QUERY_LENGTH} Zeichen: Grenze noch gültig`,
      searchQueryGrenze.text,
      "Keine Treffer für"
    );
    eq(
      `query mit ${MAX_QUERY_LENGTH + 1} Zeichen: Grenze überschritten`,
      searchQueryUeberGrenze.text,
      "Error: 'query' must be at most 100 characters"
    );

    // Die Phrase wird als Phrase gesucht, nicht als drei einzelne Wörter: Sonst
    // stiege die Trefferzahl um Größenordnungen, denn "um" allein steht in
    // Tausenden von Versen.
    eq("Phrasensuche: kein Fehler", searchPhrase.isError, false);
    eq("Phrasensuche: Treffer", searchPhrase.json?.treffer, 16);
    check(
      "Phrasensuche: jeder Treffer trägt die Phrase",
      ((searchPhrase.json?.verse ?? []) as Array<{ text?: string }>).length > 0 &&
      ((searchPhrase.json?.verse ?? []) as Array<{ text?: string }>).every((v) =>
        (v.text ?? "").includes("Gnade")
      )
    );

    eq("Suche ohne durchsuchbares Wort: isError", searchOhneWort.isError, true);
    eq(
      "Suche ohne durchsuchbares Wort: Meldung",
      searchOhneWort.text,
      "Error: 'query' enthält kein durchsuchbares Wort."
    );
    // Kein Treffer ist seit 0.6.34 ein Ergebnis und kein Fehler: Die Anfrage war
    // richtig gestellt, und die Antwort ist die Zahl null. Vorher stand ein
    // Viertel aller Suchaufrufe des Dienstes unter den Fehlern (89 von 358,
    // gemessen 13.11.2026).
    eq("Suche ohne Treffer: kein Fehler", searchOhneTreffer.isError, false);
    eq("Suche ohne Treffer: treffer ist 0", searchOhneTreffer.json?.treffer, 0);
    check("Suche ohne Treffer: leere Versliste", Array.isArray(searchOhneTreffer.json?.verse) && (searchOhneTreffer.json?.verse as unknown[]).length === 0);
    // Der Satz nennt Ausdruck UND Übersetzung: Trefferzahlen gelten je
    // Ausgabe, und „nichts gefunden" ohne diese Angabe verleitet dazu, das
    // Ergebnis für die Bibel überhaupt zu halten.
    has(
      "Suche ohne Treffer: nennt Ausdruck und Übersetzung",
      hint(searchOhneTreffer.json),
      'Keine Treffer für "Xyzzyfoo" (Luther 1912).'
    );
    has(
      "Suche ohne Treffer: nennt den Ausweg",
      searchOhneTreffer.text,
      "Präfixsuche"
    );

    // Drei Bedingungen, drei Meldungen, und jede nennt die verletzte. Der zu
    // lange Ausdruck ist der Fall, der vorher am irreführendsten war: Er hörte
    // "is required", obwohl er gesetzt war.
    eq("query=123: nennt den Typ", searchQueryZahl.text, "Error: 'query' must be a string");
    eq(
      "query 101 Zeichen: nennt die Länge",
      searchQueryZuLang.text,
      "Error: 'query' must be at most 100 characters"
    );
    has("query fehlt: nennt die Anwesenheit", searchQueryFehlt.text, "'query' is required");

    eq("lieb* in 1Joh: Verse", searchLieb.json?.treffer, 30);
    eq("lieb* in 1Joh: Vorkommen", searchLieb.json?.vorkommen_gesamt, 48);
    has("lieb* in 1Joh: Trennung benannt", String(searchLieb.json?.hinweis ?? ""), "zählt Verse");

    // Die drei Zahlen oben stammen sämtlich aus den Zähl- und Scan-Abfragen. Die
    // ausgelieferte Trefferliste kommt aus einer anderen Abfrage und war bis zum
    // 05.08.2026 von keiner Zusicherung gedeckt: Eine Verfälschung ihres
    // Buchfilters oder ihrer Hervorhebung blieb grün. Geprüft werden deshalb
    // beide Wege, mit Buchfilter (`searchLieb`) und ohne (`searchOverLimit`).
    {
      const liste = (searchLieb.json?.verse ?? []) as Array<Json>;
      eq("lieb* in 1Joh: gelistet bis zur Grenze", liste.length, 10);
      check("lieb* in 1Joh: jeder gelistete Vers steht im gesuchten Buch",
        liste.length > 0 && liste.every((v) => String(v.stelle).startsWith("1 Johannes ")));
      check("lieb* in 1Joh: jeder gelistete Vers trägt den Treffermarker",
        liste.length > 0 && liste.every((v) => String(v.text).includes("⟦")));
      const ohneBuch = (searchOverLimit.json?.verse ?? []) as Array<Json>;
      check("Suche ohne Buchfilter: jeder gelistete Vers trägt den Treffermarker",
        ohneBuch.length > 0 && ohneBuch.every((v) => String(v.text).includes("⟦")));
    }
    // Nannte früher die falsche Bedingung: sagte, es müsse ein deutscher
    // Buchname sein, obwohl es einer war, nur zu lang (26.07.2026).
    eq("bible_search: langer Buchname", searchLongBook.text, BUCH_ZU_LANG);

    {
      const j = searchOverLimit.json;
      check("über 1000 Treffer", ((j?.treffer as number) ?? 0) > 1000);
      check("vorkommen_gesamt entfällt", !("vorkommen_gesamt" in (j ?? {})));
      check("verteilung entfällt", !("verteilung" in (j ?? {})));
      // Was fehlt, wird geschätzt und liest sich trotzdem wie gezählt; deshalb muss
      // die Auslassung dastehen, samt ihrem Grund und dem Ausweg.
      has("Auslassung benannt", hint(j), "Ab 1000 Treffern werden die Vorkommen nicht ausgezählt");
      has("Grund benannt", hint(j), "weil nicht gezählt wurde");
      has("Ausweg benannt", hint(j), "auf ein Buch ein");
      // Der gezählte Fall muss frei von dem Hinweis bleiben.
      lacks("kleine Suche ohne den Hinweis", hint(searchLieb.json), "Ab 1000 Treffern");
    }

    // Dieselbe Frage wie beim Nachschlagen, hier für die Suche. Die zweite ist
    // die eigentliche: Ein Hinweis, der aus allen Treffern statt aus den
    // ausgelieferten Versen entsteht, sieht in der positiven Probe genauso
    // richtig aus.
    has("Suche (MB): Klammerhinweis am gelisteten Vers", hint(klammerSucheMb.json), "Wörter in eckigen Klammern");
    lacks("Suche über der Grenze: kein Klammerhinweis aus ungelisteten Versen",
      hint(klammerSucheGrenze.json), "Wörter in eckigen Klammern");

    // Der Prüfer wird geprüft, bevor ihm vertraut wird, und zwar gegen die echte
    // Antwort eines echten Aufrufs statt gegen eine Attrappe. Fünf Arten, wie ein
    // Handler von seinem Schema abweichen könnte; jede einzelne muss auffallen.
    {
      const eintrag = ctx.tools.find((t) => t.name === "bible_search");
      const schema = isRecord(eintrag?.outputSchema) ? eintrag.outputSchema : undefined;
      const proben: ReadonlyArray<readonly [string, (o: Json) => void]> = [
        ["Pflichtfeld entfernt", (o) => { delete o.treffer; }],
        ["Zahl als Zeichenkette", (o) => { o.treffer = String(o.treffer); }],
        ["verschachteltes Pflichtfeld entfernt", (o) => {
          delete (o.verteilung as Json[])[0]!.treffer;
        }],
        ["null-fähiges Pflichtfeld entfernt", (o) => {
          delete (o.quellen as Json[])[0]!.nennung;
        }],
        ["Array-Element falscher Form", (o) => {
          o.verse = (o.verse as Json[]).map((v) => String(v.stelle));
        }],
      ];
      check("Validator: Schema für bible_search vorhanden", schema !== undefined);
      check("Validator: gültige Antwort besteht", schema !== undefined && schemaErrors(schema, searchLieb.json).length === 0);
      for (const [name, kaputtmachen] of proben) {
        const kaputt = JSON.parse(JSON.stringify(searchLieb.json)) as Json;
        kaputtmachen(kaputt);
        check(
          `Validator erkennt: ${name}`,
          schema !== undefined && schemaErrors(schema, kaputt).length > 0
        );
      }
    }
  },
});

if (import.meta.main) {
  await fahre([searchBuendel]);
  abschluss();
}
