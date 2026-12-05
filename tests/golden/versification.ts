/**
 * `bible_versification`: wie die geladenen Übersetzungen ein Buch zählen.
 *
 * Die Bücher sind nach den Lagen gewählt, die das Werkzeug unterscheiden muss
 * (gemessen 05.12.2026):
 *
 * - **Joel:** Kapitel 4 führen nur Menge und Schlachter 2000. Es darf in den
 *   übrigen drei nicht als 0 Verse erscheinen, sondern nur in `fehlt_in`.
 * - **Maleachi:** umgekehrt, Kapitel 4 fehlt in Menge und Schlachter 2000. Die
 *   drei Ausgaben, die es führen, zählen dort gleich (6 Verse); abweichend ist
 *   das Kapitel allein, weil es fehlt.
 * - **Hiob 39/40:** Kapitel 39 zählt überall 30 Verse, Kapitel 40 nicht
 *   (Elberfelder 24, Menge 32). Kapitel 39 trägt deshalb die Marke für das
 *   Folgekapitel, obwohl es selbst nicht abweicht.
 * - **Lukas 17:** Elberfelder und Menge führen Vers 36 nicht, das Kapitel
 *   endet trotzdem überall bei 37. Eine Lücke, keine Abweichung.
 * - **Judas:** ein Kapitel, also kein Folgekapitel.
 *
 * Verszahlen der Schlachter 2000 stehen hier als Zahl, nie ihr Wortlaut.
 *
 * Einzeln lauffähig: `bun run tests/golden/versification.ts`
 */
import { buendel, fahre } from "../lib/buendel.ts";
import { check, eq, has, hint, abschluss, type Json } from "../lib/zusicherungen.ts";
import { BUCH_KEINE_ZEICHENKETTE, BUCH_ZU_LANG } from "../lib/meldungen.ts";
import { MAX_BOOK_LENGTH } from "../../src/werkzeug-helfer.ts";

type Kapitel = {
  kapitel: number;
  verse: Record<string, number>;
  luecken?: Record<string, number>;
  fehlt_in?: string[];
  abweichend: boolean;
  folgekapitel_abweichend?: boolean;
};
const kapitel = (j: Json | null): Kapitel[] => (j?.kapitel ?? []) as Kapitel[];
const kap = (j: Json | null, nr: number): Kapitel | undefined => kapitel(j).find((k) => k.kapitel === nr);
const json = (v: unknown): string => JSON.stringify(v);

/** Was für jede Antwort gilt, gleich welches Buch: Die Felder oben folgen aus
 *  der Liste, und jedes Urteil folgt aus den Zahlen daneben. */
function stimmig(name: string, j: Json | null): void {
  const liste = kapitel(j);
  // Sonst bestünden die Prüfungen unten auf einer Fehlerantwort leer
  // (Fehlereinbau 05.12.2026: drei davon blieben grün).
  check(`${name}: Liste nicht leer`, liste.length > 0);
  eq(`${name}: kapitel_anzahl = Länge der Liste`, j?.kapitel_anzahl, liste.length);
  eq(
    `${name}: kapitel_abweichend = die abweichenden Kapitel`,
    json(j?.kapitel_abweichend),
    json(liste.filter((k) => k.abweichend).map((k) => k.kapitel))
  );
  check(`${name}: Kapitel aufsteigend`, liste.every((k, i) => i === 0 || liste[i - 1]!.kapitel < k.kapitel));
  const alle = (j?.uebersetzungen ?? []) as string[];
  const falsch = liste.filter((k) => {
    const fehlt = k.fehlt_in ?? [];
    const zahlen = new Set(Object.values(k.verse));
    const vollstaendig = [...Object.keys(k.verse), ...fehlt].sort().join() === [...alle].sort().join();
    return !vollstaendig || k.abweichend !== (zahlen.size > 1 || fehlt.length > 0);
  });
  eq(`${name}: jedes Urteil folgt aus den Zahlen`, falsch.map((k) => k.kapitel).join(), "");
  const letztes = liste[liste.length - 1];
  check(`${name}: letztes Kapitel ohne Folgekapitel-Marke`, letztes !== undefined && !("folgekapitel_abweichend" in letztes));
  const folgeFalsch = liste.slice(0, -1).filter((k) => {
    const naechstes = liste.find((x) => x.kapitel === k.kapitel + 1);
    return k.folgekapitel_abweichend !== (!k.abweichend && naechstes?.abweichend === true);
  });
  eq(`${name}: Folgekapitel-Marke folgt aus dem nächsten Kapitel`, folgeFalsch.map((k) => k.kapitel).join(), "");
  has(`${name}: hinweis nennt die Zählung der Datenquelle`, hint(j), "Zählung der Datenquelle");
}

export const versificationBuendel = buendel({
  name: "versification",
  calls: {
    joel: ["bible_versification", { book: "Joel" }],
    maleachi: ["bible_versification", { book: "Mal" }],
    hiob: ["bible_versification", { book: "Hi" }],
    lukas: ["bible_versification", { book: "Lk" }],
    judas: ["bible_versification", { book: "Jud" }],
    // Der volle Name, wie ihn jede Antwort in `book` zurückgibt; die
    // Aliastabelle führt ihn nicht.
    psalter: ["bible_versification", { book: "Psalter" }],
    ersteMose: ["bible_versification", { book: "1Mose" }],
    // Kein Alias: Die unscharfe Suche führte „Jo" zu Josua.
    jo: ["bible_versification", { book: "Jo" }],
    ohneBuch: ["bible_versification", {}],
    buchZahl: ["bible_versification", { book: 123 }],
    buchZuLang: ["bible_versification", { book: "x".repeat(MAX_BOOK_LENGTH + 1) }],
  },
  pruefe({ res }) {
    // --- Joel: Kapitel 4 nur in zwei Ausgaben ---
    const joel = res.joel.json;
    eq("Joel: kein Fehler", res.joel.isError, false);
    eq("Joel: Buch", joel?.book, "Joel");
    eq("Joel: fünf Übersetzungen in Registry-Reihenfolge", json(joel?.uebersetzungen), json(["LUT", "SCH", "ELB", "MB", "SLT"]));
    eq("Joel: vier Kapitel", joel?.kapitel_anzahl, 4);
    eq("Joel: Kapitel 2 bis 4 weichen ab", json(joel?.kapitel_abweichend), "[2,3,4]");
    eq("Joel 4: nur Menge und Schlachter 2000 zählen", json(kap(joel, 4)?.verse), json({ MB: 21, SLT: 21 }));
    eq("Joel 4: fehlt in den übrigen drei", json(kap(joel, 4)?.fehlt_in), json(["LUT", "SCH", "ELB"]));
    eq("Joel 3: 21 gegen 5 Verse", json(kap(joel, 3)?.verse), json({ LUT: 21, SCH: 21, ELB: 21, MB: 5, SLT: 5 }));
    check("Joel 3: kein fehlt_in, wo alle das Kapitel führen", !("fehlt_in" in (kap(joel, 3) ?? {})));
    eq("Joel 1: gleich gezählt, Folgekapitel weicht ab", kap(joel, 1)?.folgekapitel_abweichend, true);
    stimmig("Joel", joel);

    // --- Maleachi: Kapitel 4 fehlt, die übrigen zählen dort gleich ---
    const mal = res.maleachi.json;
    eq("Maleachi 4: drei Ausgaben, je 6 Verse", json(kap(mal, 4)?.verse), json({ LUT: 6, SCH: 6, ELB: 6 }));
    eq("Maleachi 4: fehlt in Menge und Schlachter 2000", json(kap(mal, 4)?.fehlt_in), json(["MB", "SLT"]));
    eq("Maleachi 4: abweichend, weil es fehlt", kap(mal, 4)?.abweichend, true);
    eq("Maleachi: Kapitel 3 und 4 weichen ab", json(mal?.kapitel_abweichend), "[3,4]");
    stimmig("Maleachi", mal);

    // --- Hiob 39/40: gleiche Zahl, verschobenes Folgekapitel ---
    const hiob = res.hiob.json;
    eq("Hiob 39: nicht abweichend", kap(hiob, 39)?.abweichend, false);
    eq("Hiob 39: Folgekapitel weicht ab", kap(hiob, 39)?.folgekapitel_abweichend, true);
    eq("Hiob 40: Elberfelder 24, Menge 32", `${kap(hiob, 40)?.verse.ELB} ${kap(hiob, 40)?.verse.MB}`, "24 32");
    eq("Hiob 38: Folgekapitel gleich gezählt", kap(hiob, 38)?.folgekapitel_abweichend, false);
    eq("Hiob: 42 Kapitel", hiob?.kapitel_anzahl, 42);
    stimmig("Hiob", hiob);

    // --- Lukas 17: Lücke ohne Abweichung ---
    const lk = res.lukas.json;
    eq("Lukas 17: Lücke in Elberfelder und Menge", json(kap(lk, 17)?.luecken), json({ ELB: 1, MB: 1 }));
    eq("Lukas 17: nicht abweichend", kap(lk, 17)?.abweichend, false);
    check("Lukas 16: keine Lücke, kein Feld", !("luecken" in (kap(lk, 16) ?? {})));
    stimmig("Lukas", lk);

    // --- Judas: ein Kapitel ---
    const jud = res.judas.json;
    eq("Judas: ein Kapitel", jud?.kapitel_anzahl, 1);
    eq("Judas: nichts weicht ab", json(jud?.kapitel_abweichend), "[]");
    stimmig("Judas", jud);

    // --- Psalter: voller Name, viele Kapitel ---
    const ps = res.psalter.json;
    eq("Psalter: voller Name aufgelöst", ps?.book, "Psalter");
    eq("Psalter: 150 Kapitel", ps?.kapitel_anzahl, 150);
    eq("Psalm 3: Luther 8, Menge 9 Verse", `${kap(ps, 3)?.verse.LUT} ${kap(ps, 3)?.verse.MB}`, "8 9");
    stimmig("Psalter", ps);

    eq("1Mose: aufgelöst", res.ersteMose.json?.book, "1 Mose");
    eq("1Mose: 50 Kapitel", res.ersteMose.json?.kapitel_anzahl, 50);

    // --- Abweisungen ---
    eq("Jo: isError", res.jo.isError, true);
    has("Jo: kein Buch, kein Josua", res.jo.text, '"Jo" ist kein Buch dieser Bibel-Datenbank.');
    eq("ohne Buch: isError", res.ohneBuch.isError, true);
    eq("ohne Buch: eigene Meldung", res.ohneBuch.text, "Error: 'book' is required (e.g. 'Joel', 'Ps', '1. Mose')");
    eq("Buch als Zahl: Meldung nennt den Typ", res.buchZahl.text, BUCH_KEINE_ZEICHENKETTE);
    eq("Buch zu lang: Meldung nennt die Grenze", res.buchZuLang.text, BUCH_ZU_LANG);
  },
});

if (import.meta.main) {
  await fahre([versificationBuendel]);
  abschluss();
}
