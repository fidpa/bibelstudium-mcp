/**
 * `bible_concordance`: alle Stellen zu einer Strong-Nummer oder einem Lemma.
 *
 * Zwei Themen: die Grenzen und die Abweisungen. `lemma` hat eine eigene
 * Längengrenze, weil es ein eigenes Feld ist; eine vollständig gelistete Ausgabe
 * darf keinen Kürzungshinweis tragen, eine gekürzte muss einen tragen. Seit
 * 0.6.13 trägt `hinweis` zwei Sätze, die einander nicht ausschließen: die
 * Kürzung und die Herkunft von `kjv_woerter`. Geprüft wird deshalb der
 * Kürzungssatz für sich, nicht das ganze Feld. Die fünf
 * Abweisungen stehen dabei, weil sie je einen eigenen Ausweg nennen: Bis zum
 * 06.08.2026 hatte dieses Werkzeug zwölf Verzweigungen und zwei Zusicherungen,
 * und keine davon berührte eine Fehlermeldung.
 *
 * Einzeln lauffähig: `bun run tests/golden/concordance.ts`
 */
import { buendel, fahre } from "../lib/buendel.ts";
import { originalBuendel } from "./original.ts";
import { db } from "../../src/db.ts";
import { fasseNamenZusammen } from "../../src/handlers/concordance.ts";
import { MAX_LEMMA_LENGTH } from "../../src/werkzeug-helfer.ts";
import { check, eq, has, hint, lacks, abschluss } from "../lib/zusicherungen.ts";

export const concordanceBuendel = buendel({
  name: "concordance",
  calls: {
    konkG26: ["bible_concordance", { strong: "G26", limit: 1 }],
    konkLemmaGriech: ["bible_concordance", { lemma: "ἀγάπη", limit: 1 }],
    konkLemmaHebr: ["bible_concordance", { lemma: "רֵאשִׁית", limit: 1 }],
    // Mehrteilige Namen: Bethlehem steht im WLC auf zwei Zeilen, Merib-Baal in
    // 1. Chronik 8,34 zweimal hintereinander, Maher-Schalal-Hasch-Bas auf vier,
    // Nergal-Sarezer auf drei bei zwei Lemmateilen, Immanuel auf zwei bei einem.
    konkBethlehem: ["bible_concordance", { strong: "H1035", limit: 200 }],
    konkMeribBaal: ["bible_concordance", { strong: "H4807" }],
    konkMaher: ["bible_concordance", { strong: "H4122" }],
    konkNergal: ["bible_concordance", { strong: "H5371" }],
    konkImmanuel: ["bible_concordance", { strong: "H6005" }],
    // Dasselbe Wort zweimal hintereinander ist kein Name: „Mose, Mose!"
    konkMose: ["bible_concordance", { strong: "H4872", limit: 200 }],
    // Eine Schreibung, vier Wörter: „zu" und „Gott".
    konkMehrdeutig: ["bible_concordance", { lemma: "אֵל", limit: 1 }],
    konkWiderspruch: ["bible_concordance", { strong: "G26", lemma: "λόγος", limit: 1 }],
    konkEinig: ["bible_concordance", { strong: "G26", lemma: "ἀγάπη", limit: 1 }],
    concordanceLongLemma: ["bible_concordance", { lemma: "α".repeat(MAX_LEMMA_LENGTH + 10) }],
    // Alles aufgelistet: kein Kürzungshinweis.
    concordVollstaendig: ["bible_concordance", { strong: "G26", limit: 200 }],
    // Das Gegenstück dazu, und der wichtigere Fall: Wo gekürzt wird, MUSS es
    // dastehen. Die Abwesenheit des Hinweises allein zu prüfen, deckt gerade den
    // Hausfehler nicht ab, gegen den sie gerichtet ist: Eine Bedingung, die nie
    // zutrifft, kürzt still und bleibt dabei grün.
    concordGekuerzt: ["bible_concordance", { strong: "G26", limit: 5 }],
    concordFormat: ["bible_concordance", { strong: "26" }],
    concordOhneAngabe: ["bible_concordance", {}],
    concordLemmaLatein: ["bible_concordance", { lemma: "Liebe" }],
    concordTexttyp: ["bible_concordance", { strong: "G26", texttyp: "quatsch" }],
    concordOhneTreffer: ["bible_concordance", { strong: "G99999" }],
    // Null Vorkommen als Zahl, in den zwei Lagen, in denen sie eine ist: eine
    // Strong-Nummer, die das Lexikon führt, der Mehrheitstext aber nicht (143
    // solche Nummern, G168 steht im Textus Receptus), und ein Lemma, das nur
    // eine andere Edition führt (638 Lemmata des SBLGNT fehlen im
    // Mehrheitstext; gemessen 17.11.2026).
    concordLeerStrong: ["bible_concordance", { strong: "G168" }],
    concordLeerLemma: ["bible_concordance", { lemma: "Βελιάρ" }],
    // `sblgnt` führt in 0 von 137 554 Wörtern eine Strong-Nummer, eine Suche
    // danach kann dort also nie etwas finden. Bis zum 06.08.2026 kam dieselbe
    // Meldung wie bei einer ergebnislosen Suche, und die riet, „im Zweifel
    // Strong-Nummer verwenden", also zu genau dem, was gerade gescheitert war.
    // Die Lemma-Suche funktioniert dort und muss unberührt bleiben.
    concordStrongOhneDaten: ["bible_concordance", { strong: "G26", texttyp: "sblgnt" }],
    concordLemmaSblgnt: ["bible_concordance", { lemma: "ἀγάπη", texttyp: "sblgnt", limit: 2 }],
    concordStrongMitDaten: ["bible_concordance", { strong: "G26", texttyp: "tr", limit: 2 }],
    // Die hebräische Hälfte des Werkzeugs. Sie fährt einen eigenen Zweig: Edition
    // 'wlc' statt einer NT-Edition, Strong-Präfix 'H', und den vollständigen
    // Abbott-Smith-Artikel gibt es nur fürs Griechische. Bis zum 07.08.2026 fuhr
    // kein Golden-Fall eine hebräische Nummer, geprüft war allein die griechische
    // Seite; ein Einbau, der die Edition dieses Zweigs auf 'byzantine' umstellte,
    // blieb grün (gemessen 07.08.2026).
    concordHebraeisch: ["bible_concordance", { strong: "H7225", limit: 3 }],
    // Eine NT-Edition zu einer hebräischen Nummer ist kein Fehler, sondern
    // gegenstandslos: Gesucht wird im WLC, und seit dem 07.08.2026 sagt die
    // Antwort das. Bis dahin wurde die Angabe stillschweigend übergangen,
    // während `bible_original` im gleichgelagerten Fall seit je darauf hinweist.
    concordHebTexttyp: ["bible_concordance", { strong: "H7225", texttyp: "sblgnt", limit: 2 }],
    // Die Gegenprobe: Wer den zutreffenden Texttyp schickt, hat nichts
    // übergangen bekommen und darf den Satz nicht lesen.
    concordHebTexttypWlc: ["bible_concordance", { strong: "H7225", texttyp: "wlc", limit: 2 }],
    // Ein unbekannter Wert am hebräischen Zweig: angenommen, aber der Satz sagt
    // „unbekannt" statt „gilt nur fürs NT" (bis zum 02.09.2026 letzteres, also
    // eine Erklärung für einen Wert, der nirgends gilt).
    concordHebTexttypUnbekannt: ["bible_concordance", { strong: "H7225", texttyp: "quatsch", limit: 1 }],
    // Die Obergrenze: λόγος hat 331 Vorkommen im Mehrheitstext (gemessen
    // 02.09.2026). Bis dahin klemmte der Handler auf 200 und nannte die
    // Obergrenze nicht; der Ausweg „limit erhöhen" wäre keiner gewesen.
    concordLimitUeber: ["bible_concordance", { strong: "G3056", limit: 1000 }],
    // Der Vorgabefall ohne `limit`: 50 von 116 (ἀγάπη), fuhr bis dahin kein Test.
    concordVorgabe: ["bible_concordance", { strong: "G26" }],
    // Falscher Typ ist etwas anderes als eine falsche Schrift.
    concordLemmaZahl: ["bible_concordance", { lemma: 123 }],
    // Der NFC-Rückfall (`findStoredLemma`): dasselbe Lemma dekomponiert
    // geschickt muss dieselbe Gesamtzahl liefern. Bis zum 02.09.2026 fuhr kein
    // Aufruf eine NFD-Form; ein Einbau, der den Rückfall auf null festnagelte,
    // blieb grün.
    concordLemmaNfd: ["bible_concordance", { lemma: "ἀγάπη".normalize("NFD"), texttyp: "sblgnt", limit: 2 }],
  },
  pruefe({ res }, ctx) {
    {
      // Nachgerechnet statt hingeschrieben: verschiedene Verse, nicht Kapitel-
      // und Versnummern ohne Buch.
      const verse = (
        db
          .query(
            "SELECT COUNT(DISTINCT book_id || '-' || chapter || '-' || verse) AS n FROM original_words " +
              "WHERE edition = 'byzantine' AND strong = '26'"
          )
          .get() as { n: number }
      ).n;
      eq("G26: Zahl der Verse", res.konkG26.json?.verse, verse);
      check("G26: weniger Verse als Vorkommen", Number(res.konkG26.json?.gesamt) > verse);

      eq("Lemma ἀγάπη: findet seine Nummer", res.konkLemmaGriech.json?.strong, "G26");
      eq("Lemma ἀγάπη: Umschrift dazu", res.konkLemmaGriech.json?.umschrift, "agápē");
      eq("Lemma רֵאשִׁית: findet seine Nummer", res.konkLemmaHebr.json?.strong, "H7225");
      // Nur die Kurzbedeutung stammt hier aus STEPBible, und schon sie verlangt
      // die Nennung (CC BY 4.0).
      check("H7225: Kurzbedeutung da, kein Lexikonartikel", "kurzbedeutung" in (res.konkLemmaHebr.json ?? {}) && !("lexikon" in (res.konkLemmaHebr.json ?? {})));
      const nennungen = (r: typeof res.konkG26) => JSON.stringify(r.json?.quellen ?? []);
      has("H7225: STEPBible ist genannt", nennungen(res.konkLemmaHebr), "TBESG/TBESH");

      // Gestellt, weil der Bestand den Fall nicht enthält: Zwei Namensteile, die
      // im Vers nicht nebeneinander stehen, sind zwei Vorkommen.
      const teil = (word_index: number, surface: string) => ({
        book_id: 1, chapter: 1, verse: 1, word_index, surface, lemma: "בֵּית לֶחֶם", strong: "1035",
      });
      eq("Namensteile nebeneinander: ein Vorkommen", fasseNamenZusammen([teil(3, "בֵּית"), teil(4, "לָחֶם")]).length, 1);
      eq("Namensteile getrennt: zwei Vorkommen", fasseNamenZusammen([teil(3, "בֵּית"), teil(7, "לָחֶם")]).length, 2);

      for (const [name, r, gesamt] of [
        ["Bethlehem", res.konkBethlehem, 41],
        ["Merib-Baal", res.konkMeribBaal, 3],
        ["Maher-Schalal-Hasch-Bas", res.konkMaher, 2],
        ["Nergal-Sarezer", res.konkNergal, 3],
        ["Immanuel", res.konkImmanuel, 2],
      ] as const) {
        eq(`${name}: jedes Vorkommen einmal gezählt`, r.json?.gesamt, gesamt);
        eq(`${name}: so viele stehen in der Liste`, (r.json?.vorkommen as unknown[] | undefined)?.length, gesamt);
      }
      const summe = ((res.konkBethlehem.json?.buecher ?? []) as Array<{ anzahl: number }>).reduce((s, b) => s + b.anzahl, 0);
      eq("Bethlehem: die Bücher ergeben die Summe", summe, 41);
      const erste = (res.konkBethlehem.json?.vorkommen as Array<{ wort: string }> | undefined)?.[0]?.wort ?? "";
      eq("Bethlehem: beide Namensteile im Wort", erste.split(" ").length, 2);
      const mose = (db.query("SELECT COUNT(*) AS n FROM original_words WHERE edition='wlc' AND strong='4872'").get() as { n: number }).n;
      eq("„Mose, Mose“ bleibt zwei Vorkommen", res.konkMose.json?.gesamt, mose);

      const h = hint(res.konkMehrdeutig.json);
      has("אֵל: nennt alle vier Einträge", h, "steht für 4 verschiedene Einträge: H413 5510");
      has("אֵל: darunter Gott mit seiner Zahl", h, "H410 245 (God)");
      has("אֵל: sagt, wem die Lexikonfelder gelten", h, "die Lexikonfelder gelten H413");
      lacks("רֵאשִׁית: eindeutig, kein solcher Satz", hint(res.konkLemmaHebr.json), "verschiedene Einträge");

      has("strong und fremdes lemma: sagt es", hint(res.konkWiderspruch.json), "blieb unberücksichtigt");
      eq("strong und fremdes lemma: gezählt ist strong", res.konkWiderspruch.json?.strong, "G26");
      lacks("strong und passendes lemma: kein Satz", hint(res.konkEinig.json), "blieb unberücksichtigt");
    }
    {
      const { concordHebTexttypUnbekannt, concordLimitUeber, concordVorgabe, concordHebTexttyp, concordTexttyp } = res;
      eq("H7225 mit unbekanntem texttyp: kein Fehler", concordHebTexttypUnbekannt.isError, false);
      eq("H7225 mit unbekanntem texttyp: WLC", concordHebTexttypUnbekannt.json?.texttyp, "wlc");
      has("H7225 mit unbekanntem texttyp: Satz sagt „unbekannt\"", String(concordHebTexttypUnbekannt.json?.hinweis ?? ""), 'Der Texttyp "quatsch" ist unbekannt');
      lacks("H7225 mit unbekanntem texttyp: nicht „gilt nur fürs NT\"", String(concordHebTexttypUnbekannt.json?.hinweis ?? ""), "gilt nur fürs NT");
      // Wortgleich mit bible_original: beide Werkzeuge nehmen den Satz aus demselben
      // Helfer, und der Test hält fest, dass das so bleibt.
      const satzOriginal = /\(Der Texttyp "sblgnt"[^)]*\)/.exec(String(ctx.fremd("original.origAtMitTexttyp").json?.hinweis ?? ""))?.[0] ?? "";
      check("übergangener texttyp: Satz wortgleich mit bible_original", satzOriginal.length > 2 && String(concordHebTexttyp.json?.hinweis ?? "").includes(satzOriginal.slice(1, -1)), satzOriginal);
      has("ungültiger texttyp: Langform mit Erklärung je Wert", concordTexttyp.text, '"tr" (Textus Receptus)');
      eq("limit=1000: auf 200 geklemmt", (concordLimitUeber.json?.vorkommen as unknown[] ?? []).length, 200);
      has("limit=1000: nennt beide Zahlen", String(concordLimitUeber.json?.hinweis ?? ""), "Nur die ersten 200 von 331");
      has("limit=1000: nennt die Obergrenze als Grenze", String(concordLimitUeber.json?.hinweis ?? ""), "mehr als 200 listet dieses Werkzeug je Abruf nicht");
      eq("ohne limit: Vorgabe 50", (concordVorgabe.json?.vorkommen as unknown[] ?? []).length, 50);
      has("ohne limit: nennt 50 von 116", String(concordVorgabe.json?.hinweis ?? ""), "Nur die ersten 50 von 116");
      eq("lemma=123: nennt den Typ", res.concordLemmaZahl.text, "Error: 'lemma' must be a Greek or Hebrew word.");
      eq("NFD-Lemma: kein Fehler", res.concordLemmaNfd.isError, false);
      eq("NFD-Lemma: dieselbe Gesamtzahl wie NFC", res.concordLemmaNfd.json?.gesamt, res.concordLemmaSblgnt.json?.gesamt);
    }
    // Schema gegen Verhalten: `default` und `max` aus der Beschreibung des
    // `limit`-Arguments müssen mit dem übereinstimmen, was der Handler tut.
    // Beide kommen seit dem 02.09.2026 aus einer Konstante; diese Zusicherung
    // hält fest, dass niemand wieder eine nackte Zahl daneben schreibt.
    {
      const tool = ctx.tools.find((t) => t["name"] === "bible_concordance") ?? {};
      const props = ((tool["inputSchema"] as Record<string, unknown> | undefined)?.["properties"] ?? {}) as Record<string, Record<string, unknown>>;
      const m = /\(default (\d+), max (\d+)\)/.exec(String(props["limit"]?.["description"] ?? ""));
      check("bible_concordance: limit-Beschreibung nennt default und max", m !== null, String(props["limit"]?.["description"]));
      eq("bible_concordance: default im Schema gleich der Beschreibung", props["limit"]?.["default"], Number(m?.[1]));
      eq("bible_concordance: max der Beschreibung gleich der Klemmung", (res.concordLimitUeber.json?.vorkommen as unknown[] ?? []).length, Number(m?.[2]));
    }

    const { concordanceLongLemma, concordVollstaendig, concordGekuerzt } = res;
    const { concordFormat, concordOhneAngabe, concordLemmaLatein } = res;
    const { concordTexttyp, concordOhneTreffer } = res;
    const { concordStrongOhneDaten, concordLemmaSblgnt, concordStrongMitDaten } = res;
    const { concordHebraeisch, concordHebTexttyp, concordHebTexttypWlc } = res;

    // Der übergangene Texttyp, beide Richtungen. Die zweite ist die eigentliche:
    // Ein Satz, der immer erschiene, sagte über den einzelnen Abruf nichts.
    eq("H7225 mit NT-Texttyp: kein Fehler", concordHebTexttyp.isError, false);
    eq("H7225 mit NT-Texttyp: durchsucht wird dennoch der WLC",
      concordHebTexttyp.json?.texttyp, "wlc");
    has("H7225 mit NT-Texttyp: der Hinweis benennt die übergangene Angabe",
      String(concordHebTexttyp.json?.hinweis ?? ""),
      'Der Texttyp "sblgnt" gilt nur fürs NT; fürs AT wird der hebräische WLC verwendet.');
    lacks("H7225 mit texttyp=wlc: kein Satz über eine übergangene Angabe",
      String(concordHebTexttypWlc.json?.hinweis ?? ""), "gilt nur fürs NT");
    lacks("H7225 ohne texttyp: kein Satz über eine übergangene Angabe",
      String(concordHebraeisch.json?.hinweis ?? ""), "gilt nur fürs NT");
    // Die Suche selbst bleibt von der übergangenen Angabe unberührt.
    eq("H7225 mit NT-Texttyp: dieselbe Gesamtzahl wie ohne",
      concordHebTexttyp.json?.gesamt, concordHebraeisch.json?.gesamt);

    // Der hebräische Zweig, an den Stellen, an denen er sich vom griechischen
    // unterscheidet. Die Umschrift wird auf beiden Seiten geprüft: Sie ist ein
    // bedingtes Feld, das nur aus dem Lexikoneintrag entsteht, und ihr Wegfall
    // blieb bis zum 07.08.2026 auf beiden Seiten grün (gemessen).
    eq("H7225: kein Fehler", concordHebraeisch.isError, false);
    eq("H7225: Edition ist der WLC, nicht eine NT-Edition", concordHebraeisch.json?.texttyp, "wlc");
    eq("H7225: Strong-Nummer mit hebräischem Präfix", concordHebraeisch.json?.strong, "H7225");
    eq("H7225: Umschrift", concordHebraeisch.json?.umschrift, "rêʼshîyth");
    eq("G26: Umschrift", concordVollstaendig.json?.umschrift, "agápē");
    // Der Abbott-Smith-Artikel ist griechisch und hat kein hebräisches
    // Gegenstück: Stünde er hier, käme er aus dem falschen Lexikon.
    check("H7225: kein griechischer Lexikonartikel", !("lexikon" in (concordHebraeisch.json ?? {})));
    check("G26: griechischer Lexikonartikel vorhanden", "lexikon" in (concordVollstaendig.json ?? {}));
    // Die Vorkommen liegen im Alten Testament. Ohne diese Prüfung bliebe offen,
    // ob die Edition bloß richtig heißt oder auch durchsucht wurde.
    const hebBuecher = (concordHebraeisch.json?.buecher ?? []) as Array<{ buch: string; anzahl: number }>;
    check("H7225: Verteilung besetzt", hebBuecher.length > 0);
    eq("H7225: erstes Buch der Verteilung", hebBuecher[0]?.buch, "1 Mose");
    eq("H7225: Gesamtzahl der Vorkommen", concordHebraeisch.json?.gesamt, 51);
    const hebVor = (concordHebraeisch.json?.vorkommen ?? []) as Array<{ stelle: string }>;
    eq("H7225: gelistet bis zur Grenze", hebVor.length, 3);
    eq("H7225: erste Stelle", hebVor[0]?.stelle, "1 Mose 1,1");
    // Die Quellennennung folgt der benutzten Edition, nicht der griechischen.
    const hebWerke = ((concordHebraeisch.json?.quellen ?? []) as Array<{ werk: string }>).map((q) => q.werk);
    check("H7225: der WLC ist als Quelle genannt",
      hebWerke.some((w) => w.includes("Westminster Leningrad Codex")),
      hebWerke.join(" | "));

    // Die verletzte Bedingung wird benannt, und der Ausweg ist einer, den der
    // Aufrufer gehen kann.
    eq("Strong gegen sblgnt: isError", concordStrongOhneDaten.isError, true);
    has("Strong gegen sblgnt: nennt die Bedingung",
      concordStrongOhneDaten.text, 'Die Edition "sblgnt" führt keine Strong-Nummern');
    has("Strong gegen sblgnt: nennt Editionen mit Strong-Nummern",
      concordStrongOhneDaten.text, "byzantine");
    has("Strong gegen sblgnt: nennt den gangbaren Weg",
      concordStrongOhneDaten.text, "'lemma'");
    // Der alte Rat darf gerade hier nicht mehr stehen, er führte im Kreis.
    check("Strong gegen sblgnt: rät nicht zur Strong-Nummer",
      !concordStrongOhneDaten.text.includes("im Zweifel Strong-Nummer verwenden"));
    // Zwei Gegenproben, damit die neue Sperre nicht zu weit greift.
    eq("Lemma gegen sblgnt: unberührt", concordLemmaSblgnt.isError, false);
    eq("Strong gegen tr: unberührt", concordStrongMitDaten.isError, false);
    eq(
      "bible_concordance: langes lemma hat eigene Grenze",
      concordanceLongLemma.text,
      "Error: 'lemma' must be at most 50 characters"
    );
    // Nicht mehr „kein hinweis": Das Feld trägt jetzt auch den Satz zum englischen
    // Lexikon. Gemeint war immer die Kürzung, und genau die darf hier fehlen.
    lacks(
      "G26 vollständig gelistet: kein Kürzungshinweis",
      String(concordVollstaendig.json?.hinweis ?? ""),
      "Nur die ersten"
    );
    // Die Wiedergabe der King James ist keine Bedeutungsangabe, und das Feld sagt
    // es nicht von selbst: „charity" für ἀγάπη färbt das Wort im Deutschen falsch.
    check(
      "G26: kjv_woerter vorhanden",
      typeof concordVollstaendig.json?.kjv_woerter === "string"
    );
    has(
      "G26: kjv_woerter wird als KJV-Wiedergabe gekennzeichnet",
      String(concordVollstaendig.json?.hinweis ?? ""),
      "King James Version"
    );

    // Gekürzt wird gemeldet, und zwar mit beiden Zahlen. Zeichengleich, weil der
    // gesamte Informationsgehalt des Satzes in ihnen liegt: „die ersten 5 von
    // 116" hält sowohl die Klemmung als auch die Gesamtzahl fest, und eine
    // vertauschte Zahl läse sich unverdächtig.
    check(
      "G26 mit limit=5: Kürzung wird gemeldet",
      String(concordGekuerzt.json?.hinweis ?? "").startsWith(
        "Nur die ersten 5 von 116 Vorkommen gelistet; 'buecher' zeigt die vollständige Verteilung."
      ),
      `war "${String(concordGekuerzt.json?.hinweis ?? "")}"`
    );
    check(
      "G26 mit limit=5: genau fünf Vorkommen",
      Array.isArray(concordGekuerzt.json?.vorkommen) && concordGekuerzt.json.vorkommen.length === 5
    );
    // Die Verteilung bleibt vollständig, auch wenn die Liste es nicht ist: Sie
    // ist der Ausweg, auf den der Hinweis verweist.
    check(
      "G26 mit limit=5: 'buecher' bleibt vollständig",
      Array.isArray(concordGekuerzt.json?.buecher) && concordGekuerzt.json.buecher.length > 5
    );
    // Die Lizenznennung folgt den tatsächlich benutzten Feldern. Eine behauptete
    // Attribution ist derselbe Fehler wie eine weggelassene, und beide Lexika
    // stehen unter Bedingungen, die eine Nennung verlangen.
    const werke = ((concordGekuerzt.json?.quellen ?? []) as Array<{ werk: string }>).map((q) => q.werk);
    check("G26: Strong-Wörterbuch genannt", werke.some((w) => w.includes("Strong-Wörterbücher")));
    check("G26: STEPBible-Glossen genannt", werke.some((w) => w.includes("STEPBible TBESG/TBESH")));

    // Die fünf Abweisungen. Zeichengleich, weil jede von ihnen einen anderen
    // Ausweg nennt und die Meldung genau deshalb dasteht.
    eq(
      "bible_concordance: Strong ohne Präfix",
      concordFormat.text,
      'Error: \'strong\' muss eine Strong-Nummer mit Präfix sein, z. B. "G26" (NT) oder "H7225" (AT).'
    );
    eq(
      "bible_concordance: weder strong noch lemma",
      concordOhneAngabe.text,
      'Error: entweder \'strong\' (z. B. "G26") oder \'lemma\' angeben.'
    );
    has(
      "bible_concordance: lateinisch geschriebenes lemma",
      concordLemmaLatein.text,
      "'lemma' muss griechisch oder hebräisch geschrieben sein"
    );
    has(
      "bible_concordance: ungültiger texttyp",
      concordTexttyp.text,
      'Unbekannter oder fürs NT ungültiger texttyp "quatsch"'
    );
    // Ein unbekanntes Wort bleibt ein Fehler: Hinter der Null stünde sonst
    // womöglich bloß eine Schreibweise, die nicht getroffen hat, und die Meldung
    // sagt, was zu tun ist.
    eq("bible_concordance: unbekanntes Wort ist isError", concordOhneTreffer.isError, true);
    has(
      "bible_concordance: keine Vorkommen nennt Edition und Ausweg",
      concordOhneTreffer.text,
      'Keine Vorkommen für "G99999" in Edition "byzantine" gefunden.'
    );
    // Ein bekanntes Wort ohne Vorkommen ist dagegen eine Zahl.
    const { concordLeerStrong, concordLeerLemma } = res;
    eq("G168 im Mehrheitstext: kein Fehler", concordLeerStrong.isError, false);
    eq("G168 im Mehrheitstext: gesamt 0", concordLeerStrong.json?.gesamt, 0);
    eq("G168 im Mehrheitstext: verse 0", concordLeerStrong.json?.verse, 0);
    check("G168 im Mehrheitstext: leere Liste", Array.isArray(concordLeerStrong.json?.vorkommen) && (concordLeerStrong.json?.vorkommen as unknown[]).length === 0);
    eq("G168 im Mehrheitstext: Lexikon trägt die Nummer", concordLeerStrong.json?.strong, "G168");
    check(
      "G168 im Mehrheitstext: Grundform aus dem Lexikon",
      typeof concordLeerStrong.json?.grundform === "string" && concordLeerStrong.json.grundform !== "—",
      `war ${JSON.stringify(concordLeerStrong.json?.grundform)}`
    );
    has("G168 im Mehrheitstext: Satz nennt die Edition", hint(concordLeerStrong.json), 'in der Edition "byzantine"');
    eq("Lemma nur im SBLGNT: kein Fehler", concordLeerLemma.isError, false);
    eq("Lemma nur im SBLGNT: gesamt 0", concordLeerLemma.json?.gesamt, 0);
    has("Lemma nur im SBLGNT: Satz nennt, wer es führt", hint(concordLeerLemma.json), "sblgnt");
  },
});

if (import.meta.main) {
  // Das Original-Bündel zuerst: eine Zusicherung liest über ctx.fremd daraus.
  await fahre([originalBuendel, concordanceBuendel]);
  abschluss();
}
