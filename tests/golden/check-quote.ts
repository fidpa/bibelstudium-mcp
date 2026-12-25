/**
 * `bible_check_quote`: ein Zitat Wort für Wort gegen den Wortlaut einer Stelle.
 *
 * Drei Zusagen trägt dieses Bündel. Jede Art von Abweichung wird als solche
 * benannt, und eine Auslassung mitten im Zitat ist `abweichend`, nicht
 * `angepasst`: genau diese Art lief bei einem Client zwischen erlaubten
 * Anpassungen durch. Die Kandidaten werden in Reihenfolge geprüft, bis einer
 * passt, und unter zwei abweichenden liefert der nähere die Abweichungen. Und
 * die Wortlaut-Grenze gilt für jeden geprüften Vers, ohne dass ein zu langer
 * Kandidat die folgenden sperrt.
 *
 * Erwartungswerte aus Luther 1912, Elberfelder 1871 und Menge 1939; die Grenze
 * wird an der Schlachter 1951 geprüft, nur über Zahlen und Status.
 *
 * Einzeln lauffähig: `bun run tests/golden/check-quote.ts`
 */
import { buendel, fahre } from "../lib/buendel.ts";
import { check, eq, has, hint, lacks, abschluss, type Json } from "../lib/zusicherungen.ts";
import { MAX_STELLEN } from "../../src/handlers/lookup-many.ts";
import { MAX_KANDIDATEN, MAX_WORTPAARE, MAX_ZITAT_LENGTH } from "../../src/handlers/check-quote.ts";

/** So viele Wörter, wie in ein Zitat passen. */
const LANGES_ZITAT = "q ".repeat(MAX_ZITAT_LENGTH / 2).trim();

type Eintrag = Record<string, unknown>;
const eintraege = (j: Json | null): Eintrag[] => (j?.pruefungen ?? []) as Eintrag[];
const status = (e: Eintrag | undefined) => ((e?.kandidaten ?? []) as Eintrag[]).map((k) => k.status).join(",");
const abw = (e: Eintrag | undefined) => JSON.stringify(e?.abweichungen ?? null);
const einzeln = (zitat: string, stelle: string) => ({ zitat, kandidaten: [{ stelle }] });

export const checkQuoteBuendel = buendel({
  name: "check-quote",
  calls: {
    // Lücken aus dem Fehlereinbau vom 24.12.2026, je Eintrag eine.
    nachgezogen: ["bible_check_quote", {
      translation: "LUT",
      pruefungen: [
        { zitat: "Ach HERR, wie sind meiner Feinde so viel", kandidaten: [{ stelle: "Ps 3,3" }] }, // 1: zwei Verse davor
        { zitat: "Da ward aus Abend und Morgen der erste Tage", kandidaten: [{ stelle: "1Mo 1,5" }] }, // 2: nur drei gleiche Buchstaben
        { zitat: "Der HERR ist mein Hirte; mir wird nichts", kandidaten: [{ stelle: "Ps 23,1" }] }, // 3: ein Wort fehlt am Ende
        { zitat: "mir wird nichts mangeln", kandidaten: [{ stelle: "Ps 23,1" }] }, // 4: bis zum Ende
        { zitat: "Also hat Gott die Welt geliebt … auf daß alle, die an ihn denken, nicht verloren werden", kandidaten: [{ stelle: "Joh 3,16" }] }, // 5: Zählung über Stücke
        { zitat: "Ihr seid Götter".normalize("NFD"), kandidaten: [{ stelle: "Ps 82,6" }] }, // 6: zerlegter Umlaut
        { zitat: "die Welt ge\u00ADliebt", kandidaten: [{ stelle: "Joh 3,16" }] }, // 7: weiches Trennzeichen
        { zitat: "die Welt gehasst", kandidaten: [{ stelle: "Joh 3,16a" }, { stelle: "Joh 3,17a" }] }, // 8: derselbe Hinweis zweimal
        { zitat: "Also hat Gott die Welt geliebt", kandidaten: [{ book: "Joh", chapter: 3, verses: "16,99" }] }, // 9: ein Vers fehlt
      ],
    }],
    // Die Arten, je ein Eintrag; die Nummern stehen unten in den Zusicherungen.
    arten: ["bible_check_quote", {
      translation: "LUT",
      pruefungen: [
        // 1 wörtlich, Teilzitat vorn und hinten
        einzeln("die Welt geliebt", "Joh 3,16"),
        // 2 ersetzt, am Anfang
        einzeln("So hat Gott die Welt geliebt", "Joh 3,16"),
        // 3 eingefügt
        einzeln("daß er seinen einzigen eingeborenen Sohn gab", "Joh 3,16"),
        // 4 Einfügung des Autors in eckigen Klammern
        einzeln("daß er [Gott] seinen eingeborenen Sohn gab", "Joh 3,16"),
        // 5 Auslassungszeichen: zwei Stücke, beide wörtlich
        einzeln("Also hat Gott die Welt geliebt, … auf daß alle, die an ihn glauben", "Joh 3,16"),
        // 6 ß = ss
        einzeln("dass er seinen eingeborenen Sohn gab", "Joh 3,16"),
        // 7 Teilvers in der Angabe
        einzeln("die Welt geliebt", "Joh 3,16a"),
        // 8 längere Auslassung ohne Auslassungszeichen: als Auslassung, nicht
        //   als Ersatz der Wörter davor
        einzeln("Also hat Gott die Welt geliebt, auf daß alle, die an ihn glauben", "Joh 3,16"),
      ],
    }],
    elb: ["bible_check_quote", {
      translation: "ELB",
      pruefungen: [
        // 1 ein Wort mitten im Zitat ausgelassen, dazu ein ferner Kandidat vorn
        { zitat: "daß sie das Doppelte an Bestand", kandidaten: [{ stelle: "Hi 11,5" }, { stelle: "Hi 11,6" }] },
        // 2 Anmerkung in runden Klammern übergangen
        einzeln("das Doppelte ist an Bestand! Dann müßtest du erkennen", "Hi 11,6"),
        // 3 Anmerkung mitzitiert
        einzeln("an Bestand! (O. Wirklichkeit, Zuverlässigkeit) Dann müßtest", "Hi 11,6"),
        // 4 Klammergruppe über die Versgrenze, ganz übergangen
        einzeln("Laß uns gehen und anderen Göttern dienen, so sollst du ihm nicht zu Willen sein", "5Mo 13,6-8"),
        // 5 Artikel eingefügt, zwei Endungen; wörtlich steht es bei Luther
        einzeln("das ewige Leben haben", "Joh 3,16"),
        // 6 lange, geschachtelte Anmerkung (13 Wörter) vor dem letzten Zitatwort übergangen
        einzeln("zu seiner Zeit dem Willen Gottes gedient", "Apg 13,36"),
        // 7 nur die innere Anmerkung übergangen, die äußere mitzitiert
        einzeln("dem Willen Gottes (O. als er seinem Geschlecht durch den Willen Gottes) gedient hatte", "Apg 13,36"),
        // 8 ein Wort am Zitatende, das im Vers fehlt, vor einer Anmerkung
        einzeln("einen kostbaren Eckstein, aufs Festeste gegründet ist", "Jes 28,16"),
      ],
    }],
    mb: ["bible_check_quote", {
      translation: "MB",
      pruefungen: [
        // 1 eckige Gruppe übergangen: gehört zum Wortlaut
        einzeln("Alle kleinen geflügelten Tiere sollen euch ein Greuel sein", "3Mo 11,20"),
        // 2 eckige Gruppe mitzitiert
        einzeln("Alle kleinen geflügelten Tiere [die auf vier Beinen gehen,] sollen euch ein Greuel sein", "3Mo 11,20"),
      ],
    }],
    // Abbruch: Der erste Kandidat passt, die übrigen werden nicht gelesen.
    abbruch: ["bible_check_quote", {
      translation: "LUT",
      pruefungen: [
        { zitat: "Also hat Gott die Welt geliebt", kandidaten: [{ stelle: "Joh 3,16" }, { stelle: "Joh 3,17" }, { stelle: "Joh 3,18" }] },
        { zitat: "Also hat Gott die Welt geliebt", kandidaten: [{ stelle: "Joh 3,17" }, { stelle: "Joh 3,16" }, { stelle: "Joh 3,18" }] },
        // angepasst bricht ebenso ab
        { zitat: "das ewige Leben habe", kandidaten: [{ stelle: "Joh 3,16" }, { stelle: "Joh 3,15" }] },
      ],
    }],
    // Psalmüberschrift: In dieser Datenbank steht sie bei Luther im ersten Vers,
    // der gedruckte Vers 3 ist hier Vers 2.
    nachbar: ["bible_check_quote", {
      translation: "LUT",
      pruefungen: [einzeln("Viele sagen von meiner Seele: Sie hat keine Hilfe bei Gott", "Ps 3,3")],
    }],
    // Die Rechengrenze: Jedes Zitat gegen fünfmal dasselbe lange Kapitel ist
    // mehr, als ein Abruf vergleicht. Der kleine Eintrag am Ende passt noch.
    rechengrenze: ["bible_check_quote", {
      translation: "LUT",
      pruefungen: [
        ...Array.from({ length: 8 }, () => ({
          zitat: LANGES_ZITAT,
          kandidaten: Array.from({ length: MAX_KANDIDATEN }, () => ({ stelle: "Ps 119" })),
        })),
        einzeln("Also hat Gott die Welt geliebt", "Joh 3,16"),
      ],
    }],
    // Die Grenze: 21 Einzelverse der Schlachter 1951 gegen ein Budget von 20.
    grenze: ["bible_check_quote", {
      translation: "SCH",
      pruefungen: Array.from({ length: 21 }, (_, i) => einzeln("und Gott sprach", `Ps 119,${i + 1}`)),
    }],
    // Ein Kandidat über der Grenze ist nie prüfbar und sperrt nichts.
    grenzeLang: ["bible_check_quote", {
      translation: "SCH",
      pruefungen: [
        { zitat: "und Gott sprach", kandidaten: [{ stelle: "Ps 119" }, { stelle: "Ps 119,1" }] },
        einzeln("und Gott sprach", "Ps 119,2"),
      ],
    }],
    // Budget vorn verbraucht: Der zweite Eintrag bleibt ungeprüft, der Abruf ist
    // trotzdem ein Erfolg.
    grenzeVoll: ["bible_check_quote", {
      translation: "SCH",
      pruefungen: [einzeln("und Gott sprach", "Ps 119,1-20"), einzeln("und Gott sprach", "Ps 119,21")],
    }],
    // Nach einer Ablehnung wird nicht gesperrt: 15 Verse, dann 8 (passen nicht
    // mehr), dann 1 (passt noch). Mit Sperre bliebe der dritte ungeprüft.
    grenzeLuecke: ["bible_check_quote", {
      translation: "SCH",
      pruefungen: [
        einzeln("und Gott sprach", "Ps 119,1-15"),
        einzeln("und Gott sprach", "Ps 119,16-23"),
        einzeln("und Gott sprach", "Ps 119,24"),
      ],
    }],
    // Eingaben, je eine Bedingung; ein gültiger Eintrag hält den Abruf am Leben.
    eingaben: ["bible_check_quote", {
      translation: "LUT",
      pruefungen: [
        einzeln("die Welt geliebt", "Joh 3,16"), //  1 gültig
        { kandidaten: [{ stelle: "Joh 3,16" }] }, //  2 zitat fehlt
        { zitat: 42, kandidaten: [{ stelle: "Joh 3,16" }] }, //  3 zitat kein Text
        { zitat: "x".repeat(MAX_ZITAT_LENGTH + 1), kandidaten: [{ stelle: "Joh 3,16" }] }, //  4 zu lang
        { zitat: "… ...", kandidaten: [{ stelle: "Joh 3,16" }] }, //  5 ohne Wort
        { zitat: "die Welt geliebt" }, //  6 kandidaten fehlen
        { zitat: "die Welt geliebt", kandidaten: Array.from({ length: MAX_KANDIDATEN + 1 }, () => ({ stelle: "Joh 3,16" })) }, //  7 zu viele
        { zitat: "die Welt geliebt", kandidaten: [{ stelle: "Joh 3,16", translation: "ELB" }] }, //  8 Ausgabe am Kandidaten
        { zitat: "die Welt geliebt", kandidaten: [{ stelle: "Joh 3,16", book: "Joh" }] }, //  9 stelle und book
        "die Welt geliebt", // 10 kein Objekt
      ],
    }],
    ohnePruefungen: ["bible_check_quote", {}],
    zuViele: ["bible_check_quote", { pruefungen: Array.from({ length: MAX_STELLEN + 1 }, () => einzeln("x y", "Joh 3,16")) }],
    alleFehler: ["bible_check_quote", { pruefungen: [{ zitat: "die Welt geliebt" }, { kandidaten: [{ stelle: "Joh 3,16" }] }] }],
  },
  pruefe({ res }) {
    {
      type E = { urteil: string; nachbarvers?: string; abweichungen: Json[]; teilzitat: { vorn: boolean; hinten: boolean } };
      const e = (res.nachgezogen.json?.pruefungen ?? []) as E[];
      eq("Zitat zwei Verse daneben: Nachbarvers gefunden", e[0]?.nachbarvers, "Ps 3,1");
      eq("Tag/Tage: kein Endungswechsel, sondern ersetzt", e[1]?.abweichungen[0]?.art, "ersetzt");
      eq("Tag/Tage: Urteil", e[1]?.urteil, "abweichend");
      eq("ein fehlendes Schlusswort: der Vers geht weiter", e[2]?.teilzitat.hinten, true);
      eq("ein fehlendes Schlusswort: Urteil", e[2]?.urteil, "woertlich");
      eq("bis zum Versende zitiert: der Vers geht nicht weiter", e[3]?.teilzitat.hinten, false);
      eq("zweites Stück: die Wörter des ersten zählen mit", e[4]?.abweichungen[0]?.nach, 12);
      eq("zerlegter Umlaut: wörtlich", e[5]?.urteil, "woertlich");
      eq("weiches Trennzeichen: wörtlich", e[6]?.urteil, "woertlich");
      const h = hint(res.nachgezogen.json);
      has("zwei Kandidaten, ein Hinweis: der Eintrag einmal genannt", h, "Zu Eintrag 8: Ein Teilvers");
      has("Kandidat mit fehlendem Vers: sagt es", h, "Zu Eintrag 9: Kandidat 1 ist ohne die fehlenden Verse geprüft. Vers 99");
    }
    // --- die Arten an Luther ---
    const a = eintraege(res.arten.json);
    eq("arten: kein Fehler", res.arten.isError, false);
    eq("wörtlich: Urteil", a[0]?.urteil, "woertlich");
    eq("wörtlich: keine Abweichung", abw(a[0]), "[]");
    eq("wörtlich: Teilzitat vorn und hinten", JSON.stringify(a[0]?.teilzitat), JSON.stringify({ vorn: true, hinten: true }));
    eq("wörtlich: Stelle", a[0]?.kurzref, "Joh 3,16");
    eq("wörtlich: Treffer ist Kandidat 1", a[0]?.treffer, 1);
    eq("wörtlich: ein Vers gelesen", a[0]?.verse_geprueft, 1);
    check("wörtlich: kein passt_zu", !("passt_zu" in (a[0] ?? {})));
    eq("ersetzt", abw(a[1]), JSON.stringify([{ art: "ersetzt", zitat: "So", text: "Also", nach: 0 }]));
    eq(
      "längere Auslassung",
      abw(a[7]),
      JSON.stringify([{ art: "ausgelassen", text: "daß er seinen eingeborenen Sohn gab", nach: 6 }])
    );
    eq("ersetzt: Urteil", a[1]?.urteil, "abweichend");
    eq("ersetzt: Teilzitat beginnt am Versanfang", (a[1]?.teilzitat as Eintrag | undefined)?.vorn, false);
    eq("eingefügt", abw(a[2]), JSON.stringify([{ art: "eingefuegt", zitat: "einzigen", nach: 3 }]));
    eq("eingefügt: Urteil", a[2]?.urteil, "abweichend");
    eq("Autor-Einfügung", abw(a[3]), JSON.stringify([{ art: "einfuegung_autor", zitat: "Gott", nach: 2 }]));
    eq("Autor-Einfügung: Urteil", a[3]?.urteil, "angepasst");
    eq("Auslassungszeichen: wörtlich", a[4]?.urteil, "woertlich");
    eq("ß = ss: wörtlich", a[5]?.urteil, "woertlich");
    eq("Teilvers: geprüft wird der ganze Vers", a[6]?.kurzref, "Joh 3,16");
    has("Teilvers: Satz nennt den Eintrag", hint(res.arten.json), "Zu Eintrag 7: Ein Teilvers in 'stelle' wurde als ganzer Vers gelesen");
    const werke = ((res.arten.json?.quellen ?? []) as Array<{ werk?: unknown }>).map((q) => q.werk);
    eq("Quellen: die geprüfte Ausgabe", werke.join(" | "), "Luther 1912");

    // --- Elberfelder: Auslassung, Klammern, Kandidaten ---
    const e = eintraege(res.elb.json);
    eq("Auslassung im Zitat: abweichend", e[0]?.urteil, "abweichend");
    eq("Auslassung im Zitat: das eine Wort", abw(e[0]), JSON.stringify([{ art: "ausgelassen", text: "ist", nach: 4 }]));
    eq("Kandidaten: der nähere liefert die Abweichungen", e[0]?.treffer, 2);
    eq("Kandidaten: beide geprüft", status(e[0]), "abweichend,abweichend");
    eq("Kandidaten: zwei Verse gelesen", e[0]?.verse_geprueft, 2);
    eq("runde Klammer übergangen: angepasst", e[1]?.urteil, "angepasst");
    eq(
      "runde Klammer übergangen: als Gruppe",
      abw(e[1]),
      JSON.stringify([{ art: "klammer", text: "O Wirklichkeit Zuverlässigkeit", klammer: "rund", nach: 5 }])
    );
    eq("runde Klammer mitzitiert: wörtlich", e[2]?.urteil, "woertlich");
    eq("Klammer über die Versgrenze: angepasst", e[3]?.urteil, "angepasst");
    eq("Klammer über die Versgrenze: eine Gruppe", ((e[3]?.abweichungen ?? []) as Eintrag[]).map((x) => x.art).join(","), "klammer");
    eq("Klammer über die Versgrenze: drei Verse gelesen", e[3]?.verse_geprueft, 3);
    eq("Artikel und Endungen: angepasst", e[4]?.urteil, "angepasst");
    eq(
      "Artikel und Endungen: je eine Abweichung",
      ((e[4]?.abweichungen ?? []) as Eintrag[]).map((x) => x.art).join(","),
      "artikel,endung,endung"
    );
    eq("passt_zu: wörtlich bei Luther", JSON.stringify(e[4]?.passt_zu), JSON.stringify(["LUT"]));
    eq(
      "lange geschachtelte Anmerkung: als eine Gruppe übergangen",
      abw(e[5]),
      JSON.stringify([
        {
          art: "klammer",
          text: "O als er seinem Geschlecht d h seinen Zeitgenossen durch den Willen Gottes",
          klammer: "rund",
          nach: 6,
        },
      ])
    );
    eq("lange geschachtelte Anmerkung: angepasst", e[5]?.urteil, "angepasst");
    eq(
      "innere Anmerkung allein übergangen: als Gruppe",
      abw(e[6]),
      JSON.stringify([{ art: "klammer", text: "d h seinen Zeitgenossen", klammer: "rund", nach: 8 }])
    );
    eq(
      "Zitatwort vor einer Anmerkung: eingefügt, nicht gegen die Anmerkung ersetzt",
      abw(e[7]),
      JSON.stringify([{ art: "eingefuegt", zitat: "ist", nach: 6 }])
    );

    // --- Menge: eckige Klammern gehören zum Wortlaut ---
    const m = eintraege(res.mb.json);
    eq("eckige Klammer übergangen: abweichend", m[0]?.urteil, "abweichend");
    eq("eckige Klammer übergangen: als Gruppe", ((m[0]?.abweichungen ?? []) as Eintrag[])[0]?.klammer, "eckig");
    eq("eckige Klammer mitzitiert: wörtlich", m[1]?.urteil, "woertlich");
    has("eckige Klammer: Grenze der Erkennung im hinweis", hint(res.mb.json), "Wörter in eckigen Klammern gehören zum Wortlaut");

    // --- Abbruch ---
    const r = eintraege(res.rechengrenze.json);
    eq("Rechengrenze: kein Fehler", res.rechengrenze.isError, false);
    eq("Rechengrenze: der erste Eintrag ist geprüft", r[0]?.urteil, "abweichend");
    check("Rechengrenze: ein späterer ist es nicht und sagt es", r[7]?.ohne_pruefung === true && !("urteil" in (r[7] ?? {})), JSON.stringify(r[7]).slice(0, 200));
    has("Rechengrenze: hinweis nennt die Grenze", hint(res.rechengrenze.json), `höchstens ${MAX_WORTPAARE} Wortpaare`);
    lacks("Rechengrenze: schiebt es nicht auf die Wortlaut-Grenze", hint(res.rechengrenze.json), "prüft dieser Server je Abruf höchstens");
    has("Rechengrenze: ausgelassene Proben stehen da", hint(res.rechengrenze.json), "seine Rechengrenze erreicht");
    lacks("übliche Prüfung: kein Satz zur Rechengrenze", hint(res.arten.json), "Rechengrenze");
    lacks("Wortlaut-Grenze: kein Satz zu Wortpaaren", hint(res.grenze.json), "Wortpaare");

    const b = eintraege(res.abbruch.json);
    eq("Abbruch: erster passt, Rest nicht gelesen", status(b[0]), "woertlich,nicht_geprueft,nicht_geprueft");
    eq("Abbruch: ein Vers gelesen", b[0]?.verse_geprueft, 1);
    eq("Abbruch: passender zweiter Kandidat", status(b[1]), "abweichend,woertlich,nicht_geprueft");
    eq("Abbruch: Treffer ist der passende", b[1]?.treffer, 2);
    eq("Abbruch: zwei Verse gelesen", b[1]?.verse_geprueft, 2);
    eq("Abbruch auch bei angepasst", status(b[2]), "angepasst,nicht_geprueft");

    // --- Nachbarvers ---
    const n = eintraege(res.nachbar.json);
    eq("Nachbarvers: angefragter Vers weicht ab", n[0]?.urteil, "abweichend");
    eq("Nachbarvers: nennt den Vers, in dem das Zitat steht", n[0]?.nachbarvers, "Ps 3,2");
    has("Nachbarvers: Satz zur Zählung der Datenquelle", hint(res.nachbar.json), "Zählung der Datenquelle");

    // --- die Grenze, nur über Zahlen ---
    eq("Grenze: kein Fehler", res.grenze.isError, false);
    eq("Grenze: 20 geprüft", res.grenze.json?.geprueft, 20);
    eq("Grenze: einer ohne Prüfung", res.grenze.json?.ohne_pruefung, 1);
    eq("Grenze: nennt ihn", JSON.stringify(res.grenze.json?.ohne_pruefung_nr), "[21]");
    const g = eintraege(res.grenze.json);
    eq("Grenze: Eintrag 21 ohne Urteil", g[20]?.ohne_pruefung, true);
    check("Grenze: Eintrag 21 trägt kein urteil", !("urteil" in (g[20] ?? {})));
    const gh = hint(res.grenze.json);
    has("Grenze: Satz nennt die Grenze", gh, "prüft dieser Server je Abruf höchstens 20 Verse");
    has("Grenze: Nachbarverse entfallen, und das steht da", gh, "nicht in den Nachbarversen");
    check("Grenze: kein nachbarvers bei der Schlachter 1951", g.every((x) => !("nachbarvers" in x)));
    has("Grenze: Nennungssatz", gh, "die Nennung aus 'quellen' mitführen");
    const l = eintraege(res.grenzeLang.json);
    eq("zu langer Kandidat: Fehler, nächster geprüft", status(l[0]), "fehler,abweichend");
    has("zu langer Kandidat: Meldung nennt die Grenze", String(((l[0]?.kandidaten ?? []) as Eintrag[])[0]?.fehler ?? ""), "more than 20 verses");
    eq("zu langer Kandidat: sperrt nicht", l[1]?.urteil, "abweichend");
    eq("Budget verbraucht: Erfolg", res.grenzeVoll.isError, false);
    eq("Budget verbraucht: zweiter ohne Prüfung", eintraege(res.grenzeVoll.json)[1]?.ohne_pruefung, true);
    eq("Budget verbraucht: kein Fehler gezählt", res.grenzeVoll.json?.fehlgeschlagen, 0);
    const lu = eintraege(res.grenzeLuecke.json);
    eq("keine Sperre: mittlerer Eintrag ohne Prüfung", lu[1]?.ohne_pruefung, true);
    eq("keine Sperre: kleiner Eintrag danach geprüft", lu[2]?.urteil, "abweichend");

    // --- Eingaben ---
    const f = eintraege(res.eingaben.json);
    eq("Eingaben: Abruf bleibt Erfolg", res.eingaben.isError, false);
    eq("Eingaben: der gültige Eintrag", f[0]?.urteil, "woertlich");
    eq("zitat fehlt", f[1]?.fehler, "Error: every entry needs 'zitat', the quoted wording to check");
    eq("zitat kein Text", f[2]?.fehler, "Error: 'zitat' must be a string");
    eq("zitat zu lang", f[3]?.fehler, `Error: 'zitat' must be at most ${MAX_ZITAT_LENGTH} characters`);
    eq("zitat ohne Wort", f[4]?.fehler, "Error: 'zitat' contains no words once punctuation and ellipses are removed");
    has("kandidaten fehlen", String(f[5]?.fehler ?? ""), "every entry needs 'kandidaten'");
    eq("kandidaten zu viele", f[6]?.fehler, `Error: 'kandidaten' must list at most ${MAX_KANDIDATEN} passages per entry`);
    has("Ausgabe am Kandidaten", String(f[7]?.fehler ?? ""), "a candidate takes no 'translation'");
    has("stelle und book", String(f[8]?.fehler ?? ""), "either 'stelle' or 'book'/'chapter'/'verses', not both");
    has("kein Objekt", String(f[9]?.fehler ?? ""), "must be an object { zitat, kandidaten, translation? }");
    eq("Eingaben: fehlgeschlagen gezählt", res.eingaben.json?.fehlgeschlagen, 9);
    has("Eingaben: hinweis zählt sie", hint(res.eingaben.json), "9 der 10 Einträge ließen sich nicht prüfen");

    eq("ohne pruefungen: isError", res.ohnePruefungen.isError, true);
    has("ohne pruefungen: Meldung nennt die Form", res.ohnePruefungen.text, "'pruefungen' is required");
    eq("zu viele: isError", res.zuViele.isError, true);
    eq("zu viele: Meldung nennt die Grenze", res.zuViele.text, `Error: 'pruefungen' must list at most ${MAX_STELLEN} entries per call`);
    eq("alle gescheitert: isError", res.alleFehler.isError, true);
    has("alle gescheitert: nennt die Zahl", res.alleFehler.text, "None of the 2 entries could be checked.");
  },
});

if (import.meta.main) {
  await fahre([checkQuoteBuendel]);
  abschluss();
}
