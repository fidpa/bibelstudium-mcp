/**
 * `bible_lookup_many`: mehrere Stellen in einem Abruf.
 *
 * Drei Dinge trägt dieses Bündel, und jedes ist eine Zusage, die ein einzelner
 * `bible_lookup` nicht machen muss. Die Wortlaut-Grenze gilt über den ganzen
 * Abruf und je Ausgabe einmal: Wer sie je Eintrag neu vergäbe, lieferte in
 * einem Abruf ein Vielfaches dessen aus, was die Zusage erlaubt, und kein
 * einzelner Eintrag sähe falsch aus. Ein Eintrag, der scheitert, reißt die
 * anderen nicht mit. Und was mehreren Einträgen gilt (Quellen, Nennung, gleiche
 * Hinweise), steht einmal oben.
 *
 * Erwartungswerte stammen aus Luther 1912, Elberfelder 1871 und Schlachter
 * 1951; die Grenze wird an der Schlachter 1951 geprüft, die dieselbe Zahl trägt
 * wie die lokal geführte zweite Ausgabe und frei lizenziert ist.
 *
 * Einzeln lauffähig: `bun run tests/golden/lookup-many.ts`
 */
import { buendel, fahre } from "../lib/buendel.ts";
import { check, eq, has, hint, lacks, abschluss, type Json } from "../lib/zusicherungen.ts";
import { MAX_STELLEN } from "../../src/handlers/lookup-many.ts";
import { parseStellenangabe } from "../../src/stellen-parser.ts";
import { BUCH_KUERZEL_LISTE, resolveBook } from "../../src/werkzeug-helfer.ts";
import { stmtAlias, stmtBooks } from "../../src/db.ts";

type Eintrag = Record<string, unknown>;
const eintraege = (j: Json | null): Eintrag[] => (j?.stellen ?? []) as Eintrag[];

export const lookupManyBuendel = buendel({
  name: "lookup-many",
  calls: {
    // Angaben, die bis zum 24.12.2026 still oder mit der falschen Begründung
    // beantwortet wurden.
    nachgezogen: ["bible_lookup_many", {
      translation: "LUT",
      stellen: [
        { stelle: "Joh 3,16-17a" }, // 1: Teilvers am zweiten Vers
        { stelle: "Joh 3,35-40" }, // 2: vier Verse gibt es nicht
        { stelle: "Jud 4.5" }, // 3: Verse eines einkapiteligen Buchs
        { stelle: "Jud 1.5" }, // 4: dort weiter mehrdeutig
        { stelle: "1. Mose 1-2,4a" }, // 5: Kapitelspanne
        { stelle: "Joh 3,16\u201118" }, // 6: geschützter Bindestrich
        { stelle: "Röm 8,28".normalize("NFD") }, // 7
        { stelle: "Tob 3,1" }, // 8: apokryph, nicht „Hiob"
        { stelle: "1 Thes 1,1" }, // 9: nicht „Hesekiel"
        { stelle: "3. Esra 1,1" }, // 10
        { book: "Joh", chapter: 3, verses: "", verse: 16 }, // 11: leeres Feld
        { stelle: "Joh 3,16", translation: "constructor" }, // 12
        { book: "Bar", chapter: 3, verses: "9" }, // 13: nicht „Offenbarung"
        { book: " ", chapter: 1, verses: "1" }, // 14: nicht 1. Mose
        { book: "Esra 3", chapter: 3, verses: "1" }, // 15: kanonisch
        { book: "Joh", chapter: 3, verses: "16–18" }, // 16: Halbgeviertstrich
        { book: "Kor", chapter: 13, verses: "13" }, // 17: die unscharfe Suche bleibt
      ],
    }],
    // Verse, die die Grenze zurückhält, gibt es: Sie dürfen nicht als fehlend gelten.
    grenzeFehltNicht: ["bible_lookup", { book: "Ps", chapter: 119, verses: "1-176", translation: "SCH" }],
    // Zwei Ausgaben, zwei Kapitel mit abweichender Zählung, zwei Fehlgriffe.
    vielGemischt: ["bible_lookup_many", {
      translation: "LUT",
      stellen: [
        { book: "Joh", chapter: 3, verses: "16" },
        { book: "Ps", chapter: 22, verses: "2" },
        { book: "Ps", chapter: 22, verses: "25" },
        { book: "Röm", chapter: 8, verses: "28", translation: "ELB" },
        { book: "Xyzbuch", chapter: 1 },
        { book: "Joh", chapter: 3, verses: "150" },
      ],
    }],
    // Dieselbe Stelle einzeln: Der Eintrag muss denselben Text tragen.
    einzelJoh316: ["bible_lookup", { book: "Joh", chapter: 3, verses: "16", translation: "LUT" }],
    // Die Grenze über den Abruf: 15 + 8 + 1 Verse gegen ein Budget von 20. Der
    // erste Eintrag geht ganz hinaus, der zweite mit 5 von 8 Versen, der dritte
    // gar nicht mehr.
    vielGrenze: ["bible_lookup_many", {
      translation: "SCH",
      stellen: [
        { book: "Ps", chapter: 119, verses: "1-15" },
        { book: "Joh", chapter: 3, verses: "14-21" },
        { book: "Röm", chapter: 8, verses: "28" },
      ],
    }],
    // Die Grenze je Ausgabe: Die Schlachter 1951 ist nach dem ersten Eintrag
    // verbraucht, Luther hat keine Grenze. Der dritte Eintrag ist der Fall, den
    // ein Budget je Eintrag statt je Abruf sofort verrät: Er bekäme Text.
    vielZweiAusgaben: ["bible_lookup_many", {
      stellen: [
        { book: "Ps", chapter: 119, verses: "1-20", translation: "SCH" },
        { book: "Joh", chapter: 3, verses: "16", translation: "LUT" },
        { book: "Joh", chapter: 3, verses: "16", translation: "SCH" },
      ],
    }],
    // Kein Eintrag liefert: Dann ist der Abruf als Ganzes ein Fehler.
    vielAlleFehler: ["bible_lookup_many", { stellen: [{ book: "Xyzbuch", chapter: 1 }, { chapter: 2 }] }],
    vielOhneStellen: ["bible_lookup_many", {}],
    vielLeereListe: ["bible_lookup_many", { stellen: [] }],
    vielZuViele: ["bible_lookup_many", {
      stellen: Array.from({ length: MAX_STELLEN + 1 }, () => ({ book: "Joh", chapter: 3, verses: "16" })),
    }],
    // Genau an der Grenze: 30 Einzelverse einer Ausgabe ohne Wortlaut-Grenze.
    vielGenauMax: ["bible_lookup_many", {
      translation: "LUT",
      stellen: Array.from({ length: MAX_STELLEN }, (_, i) => ({ book: "Joh", chapter: 3, verses: String(i + 1) })),
    }],
    // Eine Zeichenkette statt eines Objekts scheitert als Eintrag, nicht als Abruf.
    vielKeinObjekt: ["bible_lookup_many", {
      translation: "LUT",
      stellen: ["Joh 3,16", { book: "Joh", chapter: 3, verse: 16 }],
    }],
    // Der Apparat reist je Eintrag mit. Geprüft wird die Gestalt, nie der Text.
    vielApparat: ["bible_lookup_many", {
      translation: "SLT",
      stellen: [{ book: "Joh", chapter: 3, verses: "16" }, { book: "Joh", chapter: 3, verses: "17" }],
    }],
    // Das Feld `stelle`: jede angenommene Form und jede Abweisung, je ein
    // Eintrag. Die Nummern stehen unten in den Zusicherungen.
    vielStelle: ["bible_lookup_many", {
      translation: "LUT",
      stellen: [
        { stelle: "Joh 3,16" }, //  1 wie das Objekt
        { stelle: "Röm 8,28.31" }, //  2 Punkt = und
        { stelle: "Jud 3" }, //  3 einkapitelig: Zahl allein ist der Vers
        { stelle: "1Mose 1,1" }, //  4 Ziffer ohne Punkt und Leerzeichen
        { stelle: "Joh 3,16a" }, //  5 Teilvers
        { stelle: "Joh 3,16f" }, //  6 f = und der folgende
        { stelle: "Jo 3,16" }, //  7 kein Alias: kein Josua über die unscharfe Suche
        { stelle: "Joh 3,16ff" }, //  8 ff: offen, wie weit
        { stelle: "Joh 3.16" }, //  9 Punkt statt Komma
        { stelle: "2. Mose 13,1-15,2" }, // 10 über die Kapitelgrenze
        { stelle: "Ps 23-24" }, // 11 Kapitelspanne
        { stelle: "Joh 3,16; Röm 8,28" }, // 12 zwei Angaben
        { stelle: "Joh 3", verses: "16" }, // 13 stelle und verses zugleich
        { stelle: 42 }, // 14 keine Zeichenkette
        { stelle: "Joh 3,16", translation: "ELB" }, // 15 Ausgabe des Eintrags
        { stelle: "Ps 23" }, // 16 ganzes Kapitel
        { stelle: "Joh 3,16–18" }, // 17 Halbgeviertstrich
        { stelle: "Joh 21,25f" }, // 18 f am Kapitelende
      ],
    }],
    // Dieselben Stellen als Objekt: Das Ergebnis muss gleich sein.
    vielStelleObjekt: ["bible_lookup_many", {
      translation: "LUT",
      stellen: [
        { book: "Joh", chapter: 3, verses: "16" },
        { book: "Röm", chapter: 8, verses: "28,31" },
        { book: "Jud", chapter: 1, verses: "3" },
      ],
    }],
  },
  pruefe({ res }) {
    {
      const s = (res.nachgezogen.json?.stellen ?? []) as Array<{ reference?: string; fehler?: string }>;
      const h = hint(res.nachgezogen.json);
      has("Teilvers am Ende der Spanne: gesagt", h, "Zu Eintrag 1: Ein Teilvers");
      eq("fehlende Verse: die vorhandenen kommen", s[1]?.reference, "Johannes 3,35-36");
      has("fehlende Verse: genannt", h, "Zu Eintrag 2: Die Verse 37-40 führt diese Ausgabe (Luther 1912)");
      eq("„Jud 4.5“: die Verse 4 und 5", s[2]?.reference, "Judas 1,4-5");
      has("„Jud 1.5“: bleibt abgewiesen", s[3]?.fehler ?? "", "a dot directly after the chapter is ambiguous");
      has("„1-2,4a“: nennt die Kapitelgrenze", s[4]?.fehler ?? "", "must stay within one chapter");
      eq("geschützter Bindestrich: eine Spanne", s[5]?.reference, "Johannes 3,16-18");
      eq("zerlegter Umlaut im Buchnamen", s[6]?.reference, "Römer 8,28");
      has("Tob: apokryph", s[7]?.fehler ?? "", "apokryphen");
      has("1 Thes: der richtige Vorschlag", s[8]?.fehler ?? "", 'Am nächsten kommt "1 Thessalonicher"');
      has("3. Esra: apokryph", s[9]?.fehler ?? "", "gehört zu den apokryphen");
      eq("leeres verses mit verse: der eine Vers", s[10]?.reference, "Johannes 3,16");
      has("constructor: unbekannte Ausgabe, kein Absturz", s[11]?.fehler ?? "", "Unknown translation");
      has("Bar: apokryph, nicht Offenbarung", s[12]?.fehler ?? "", "gehört zu den apokryphen");
      check("Leerraum als Buch: abgewiesen", s[13]?.fehler !== undefined && s[13]?.reference === undefined);
      lacks("Esra 3: gilt nicht als apokryph", s[14]?.fehler ?? "", "gehört zu den apokryphen");
      has("Esra 3: der richtige Vorschlag", s[14]?.fehler ?? "", 'Am nächsten kommt "Esra"');
      eq("Halbgeviertstrich in verses: eine Spanne", s[15]?.reference, "Johannes 3,16-18");
      eq("Kor: weiter 1. Korinther", s[16]?.reference, "1 Korinther 13,13");
      check("Ps 119: die Grenze greift", res.grenzeFehltNicht.json?.gekuerzt !== undefined);
      lacks("Ps 119: zurückgehaltene Verse gelten nicht als fehlend", hint(res.grenzeFehltNicht.json), "in diesem Kapitel nicht");
    }
    const { vielGemischt, einzelJoh316, vielGrenze, vielZweiAusgaben } = res;

    // --- gemischter Abruf ---
    eq("gemischt: kein Fehler", vielGemischt.isError, false);
    const g = eintraege(vielGemischt.json);
    eq("gemischt: ein Eintrag je Anfrage", g.length, 6);
    check("gemischt: Reihenfolge der Anfrage", g.every((e, i) => e.nr === i + 1));
    eq("gemischt: angefragt", vielGemischt.json?.angefragt, 6);
    eq("gemischt: geliefert", vielGemischt.json?.geliefert, 4);
    eq("gemischt: fehlgeschlagen", vielGemischt.json?.fehlgeschlagen, 2);
    eq("gemischt: ohne_wortlaut", vielGemischt.json?.ohne_wortlaut, 0);
    eq("gemischt: Eintrag 1 trägt den Text des Einzelabrufs", g[0]?.text, einzelJoh316.json?.text);
    eq("gemischt: Eintrag 1 trägt dieselbe reference", g[0]?.reference, einzelJoh316.json?.reference);
    eq("gemischt: Eintrag 1 trägt dieselbe kurzref", g[0]?.kurzref, einzelJoh316.json?.kurzref);
    eq("gemischt: Vorgabe-Ausgabe gilt, wo der Eintrag keine nennt", g[0]?.translation, "Luther 1912");
    eq("gemischt: die Ausgabe des Eintrags geht vor", g[3]?.translation, "Elberfelder 1871");
    // Ein gescheiterter Eintrag trägt dieselbe Meldung wie der Einzelabruf und
    // keinen Text; die übrigen bleiben unberührt.
    check("gemischt: unbekanntes Buch als Eintragsfehler", String(g[4]?.fehler ?? "").includes("ist kein Buch dieser Bibel-Datenbank"));
    eq("gemischt: Eintragsfehler nennt die Anfrage", g[4]?.anfrage, "Xyzbuch 1");
    eq("gemischt: Vers gibt es nicht", g[5]?.fehler, "No verses found for Joh 3,150. Check chapter and verse numbers.");
    check("gemischt: gescheiterte Einträge ohne text", !("text" in (g[4] ?? {})) && !("text" in (g[5] ?? {})));
    has("gemischt: hinweis zählt die Fehlgriffe", hint(vielGemischt.json), "2 der 6 Stellen ließen sich nicht nachschlagen");
    // Derselbe Satz zur Verszählung gilt beiden Einträgen aus Psalm 22 und steht
    // einmal da, mit beiden Stellen davor.
    const hinweis = hint(vielGemischt.json);
    has("gemischt: Zählungssatz nennt beide Stellen", hinweis, "Zu Ps 22,2; Ps 22,25: Die geführten Ausgaben zählen dieses Kapitel verschieden");
    eq("gemischt: Zählungssatz steht einmal", hinweis.split("zählen dieses Kapitel verschieden").length - 1, 1);
    // Quellen als Vereinigung, jede Ausgabe einmal, keine für einen Fehlgriff.
    const werke = ((vielGemischt.json?.quellen ?? []) as Array<{ werk?: unknown }>).map((q) => q.werk);
    eq("gemischt: zwei Quellen", werke.join(" | "), "Luther 1912 | Elberfelder 1871");
    lacks("gemischt: gemeinfreie Ausgaben ohne Nennungssatz", hinweis, "Nennung");
    check("gemischt: kein gekuerzt ohne Grenze", !("gekuerzt" in (vielGemischt.json ?? {})));

    // --- die Grenze über den Abruf ---
    eq("Grenze: kein Fehler", vielGrenze.isError, false);
    const k = eintraege(vielGrenze.json);
    eq("Grenze: erster Eintrag ganz", k[0]?.reference, "Psalter 119,1-15");
    check("Grenze: erster Eintrag ungekürzt", !("gekuerzt" in (k[0] ?? {})));
    eq("Grenze: zweiter Eintrag nennt, was er enthält", k[1]?.reference, "Johannes 3,14-18");
    eq(
      "Grenze: zweiter Eintrag nennt beide Zahlen",
      JSON.stringify(k[1]?.gekuerzt),
      JSON.stringify({ verse_gefunden: 8, verse_enthalten: 5 })
    );
    eq("Grenze: dritter Eintrag ohne Wortlaut", k[2]?.ohne_wortlaut, true);
    check("Grenze: dritter Eintrag ohne text und ohne reference", !("text" in (k[2] ?? {})) && !("reference" in (k[2] ?? {})));
    eq("Grenze: dritter Eintrag nennt die Anfrage", k[2]?.anfrage, "Röm 8,28");
    eq("Grenze: geliefert zählt nur Einträge mit Text", vielGrenze.json?.geliefert, 2);
    eq("Grenze: ohne_wortlaut gezählt", vielGrenze.json?.ohne_wortlaut, 1);
    eq(
      "Grenze: gekuerzt je Ausgabe, mit den Zahlen des Abrufs",
      JSON.stringify(vielGrenze.json?.gekuerzt),
      JSON.stringify([{ translation: "Schlachter 1951", verse_max: 20, im_wortlaut: 20, ohne_wortlaut: 4 }])
    );
    const grenzHinweis = hint(vielGrenze.json);
    has("Grenze: Satz nennt die Grenze über den Abruf", grenzHinweis, "höchstens 20 Verse im Wortlaut aus, über alle Stellen eines Abrufs zusammen");
    has("Grenze: Satz nennt beide Zahlen", grenzHinweis, "Enthalten sind 20 Verse, 4 weitere nicht");
    // Die Nennung einmal, gleich wie viele Einträge sie trifft.
    eq("Grenze: Nennungssatz steht einmal", grenzHinweis.split("die Nennung aus 'quellen' mitführen").length - 1, 1);
    eq("Grenze: eine Quelle", ((vielGrenze.json?.quellen ?? []) as unknown[]).length, 1);

    // --- die Grenze je Ausgabe ---
    const z = eintraege(vielZweiAusgaben.json);
    eq("zwei Ausgaben: Schlachter-Eintrag voll", z[0]?.reference, "Psalter 119,1-20");
    eq("zwei Ausgaben: Luther bleibt unberührt", z[1]?.reference, "Johannes 3,16");
    eq("zwei Ausgaben: zweiter Schlachter-Eintrag ohne Wortlaut", z[2]?.ohne_wortlaut, true);
    check("zwei Ausgaben: zweiter Schlachter-Eintrag ohne text", !("text" in (z[2] ?? {})));
    eq(
      "zwei Ausgaben: gekuerzt nennt allein die Schlachter 1951",
      JSON.stringify(vielZweiAusgaben.json?.gekuerzt),
      JSON.stringify([{ translation: "Schlachter 1951", verse_max: 20, im_wortlaut: 20, ohne_wortlaut: 1 }])
    );

    // --- Abweisungen ---
    eq("alle gescheitert: isError", res.vielAlleFehler.isError, true);
    has("alle gescheitert: nennt die Zahl", res.vielAlleFehler.text, "Keine der 2 Stellen ließ sich nachschlagen.");
    has("alle gescheitert: nennt jeden Grund mit Nummer", res.vielAlleFehler.text, "(2) Error: every entry needs 'book' and 'chapter'");
    for (const [name, r] of [
      ["ohne stellen", res.vielOhneStellen],
      ["leere Liste", res.vielLeereListe],
    ] as const) {
      eq(`${name}: isError`, r.isError, true);
      eq(
        `${name}: Meldung nennt die Form`,
        r.text,
        `Error: 'stellen' is required: an array of 1 to ${MAX_STELLEN} passages, each ` +
          "{ book, chapter, verses?, translation? } or { stelle, translation? }"
      );
    }
    eq("zu viele: isError", res.vielZuViele.isError, true);
    eq("zu viele: Meldung nennt die Grenze", res.vielZuViele.text, `Error: 'stellen' must list at most ${MAX_STELLEN} passages per call`);
    eq("genau an der Grenze: kein Fehler", res.vielGenauMax.isError, false);
    eq("genau an der Grenze: alle geliefert", res.vielGenauMax.json?.geliefert, MAX_STELLEN);

    // --- Eintrag, der kein Objekt ist; `verse` statt `verses` ---
    const o = eintraege(res.vielKeinObjekt.json);
    eq("kein Objekt: der Abruf bleibt ein Erfolg", res.vielKeinObjekt.isError, false);
    eq(
      "kein Objekt: Eintragsfehler nennt die Form",
      o[0]?.fehler,
      "Error: each entry in 'stellen' must be an object { book, chapter, verses?, translation? } " +
        "or { stelle, translation? }, not a bare string"
    );
    eq("verse im Eintrag: der eine Vers", o[1]?.reference, "Johannes 3,16");

    // --- das Feld `stelle` ---
    const s = eintraege(res.vielStelle.json);
    const so = eintraege(res.vielStelleObjekt.json);
    eq("stelle: der Abruf bleibt ein Erfolg", res.vielStelle.isError, false);
    eq("stelle: wie das Objekt (Text)", s[0]?.text, so[0]?.text);
    eq("stelle: wie das Objekt (reference)", s[0]?.reference, so[0]?.reference);
    eq("stelle: Punkt = und", s[1]?.reference, so[1]?.reference);
    eq("stelle: einkapitelig, Zahl allein ist der Vers", s[2]?.reference, so[2]?.reference);
    eq("stelle: 1Mose ohne Punkt und Leerzeichen", s[3]?.kurzref, "1Mo 1,1");
    eq("stelle: Teilvers als ganzer Vers", s[4]?.kurzref, "Joh 3,16");
    eq("stelle: f = und der folgende", s[5]?.kurzref, "Joh 3,16-17");
    has("stelle: Jo ist kein Buch, auch nicht Josua", String(s[6]?.fehler ?? ""), "\"Jo\" ist kein Buch dieser Bibel-Datenbank");
    has("stelle: ff abgewiesen", String(s[7]?.fehler ?? ""), "does not accept \"ff\"");
    has("stelle: Punkt statt Komma abgewiesen", String(s[8]?.fehler ?? ""), "a dot directly after the chapter is ambiguous");
    has("stelle: Kapitelgrenze abgewiesen", String(s[9]?.fehler ?? ""), "must stay within one chapter");
    has("stelle: Kapitelspanne abgewiesen", String(s[10]?.fehler ?? ""), "not a range of chapters");
    has("stelle: zwei Angaben abgewiesen", String(s[11]?.fehler ?? ""), "holds exactly one reference");
    has("stelle: mit verses zugleich abgewiesen", String(s[12]?.fehler ?? ""), "either 'stelle' or 'book'/'chapter'/'verses', not both");
    has("stelle: keine Zeichenkette", String(s[13]?.fehler ?? ""), "'stelle' must be a string");
    eq("stelle: Ausgabe des Eintrags geht vor", s[14]?.translation, "Elberfelder 1871");
    eq("stelle: ganzes Kapitel", s[15]?.reference, "Psalter 23,1-6");
    eq("stelle: Halbgeviertstrich als Bis-Strich", s[16]?.kurzref, "Joh 3,16-18");
    eq("stelle: f am Kapitelende nennt nur den vorhandenen Vers", s[17]?.kurzref, "Joh 21,25");
    eq("stelle: Anfrage gibt die Zeichenkette wieder", s[6]?.anfrage, "Jo 3,16");
    const sh = hint(res.vielStelle.json);
    has("stelle: Teilvers-Satz nennt den Eintrag", sh, "Zu Eintrag 5: Ein Teilvers in 'stelle' wurde als ganzer Vers gelesen");
    has("stelle: einkapitelig-Satz nennt den Eintrag", sh, "Zu Eintrag 3: Bei einem Buch mit nur einem Kapitel");

    // Alle 66 Kurzformen, je in den vier Schreibungen einer führenden Ziffer.
    // Im Prozess gegen den Parser statt in 264 Aufrufen; derselbe Weg wie die
    // Kurzformenprüfung im Bündel `lookup`.
    const verfehlt: string[] = [];
    for (const [id, kurz] of BUCH_KUERZEL_LISTE) {
      const m = /^([1-5])(.+)$/.exec(kurz);
      const formen = m ? [`${m[1]}${m[2]}`, `${m[1]} ${m[2]}`, `${m[1]}.${m[2]}`, `${m[1]}. ${m[2]}`] : [kurz, `${kurz}.`];
      for (const f of formen) {
        const p = parseStellenangabe(`${f} 1,1`);
        if ("error" in p || stmtAlias.get(p.book)?.book_id !== id) verfehlt.push(f);
      }
    }
    eq("stelle: alle 66 Kurzformen in allen Schreibungen", verfehlt.join(", "), "");

    // Die vollen Buchnamen, wie jede Antwort sie in `book` zurückgibt. Zwei
    // davon („Psalter", „Zephania") führt die Aliastabelle nicht; bis 0.7.2
    // wies der Parser sie ab. Geprüft über `resolveBook`, denn dorthin geht die
    // getroffene Schreibung weiter.
    const nameVerfehlt: string[] = [];
    for (const { book_id, name } of stmtBooks.all()) {
      const p = parseStellenangabe(`${name} 1,1`);
      if ("error" in p || resolveBook(p.book) !== book_id) nameVerfehlt.push(name);
    }
    eq("stelle: alle 66 vollen Buchnamen", nameVerfehlt.join(", "), "");

    // --- Apparat je Eintrag ---
    // Nur mit der Ausgabe, die einen Apparat führt; ohne sie scheitern beide
    // Einträge an der nicht geladenen Ausgabe, und die Fälle entfallen.
    const mitApparat = res.vielApparat.isError === false;
    if (mitApparat) {
      const a = eintraege(res.vielApparat.json);
      check("Apparat: Eintrag mit Anmerkung trägt fussnoten", Array.isArray(a[0]?.fussnoten) && (a[0]?.fussnoten as unknown[]).length > 0);
      check("Apparat: Eintrag ohne Anmerkung trägt keine", !("fussnoten" in (a[1] ?? {})));
      has("Apparat: Nennungssatz einmal oben", hint(res.vielApparat.json), "die Nennung aus 'quellen' mitführen");
    }
  },
});

if (import.meta.main) {
  await fahre([lookupManyBuendel]);
  abschluss();
}
