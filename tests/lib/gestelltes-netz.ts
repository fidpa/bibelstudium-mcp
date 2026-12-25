/**
 * Ein gestelltes Netz für die Skripte des Datenaufbaus, eingehängt über
 * `bun --preload`.
 *
 * Ersetzt `fetch` durch erfundene Lieferungen in der Gestalt der echten Quellen
 * und kürzt die Pausen zwischen den Abrufen. Kein Bibeltext: Die Wörter sind
 * Platzhalter, geprüft wird nur, was die Skripte aus vollständigen und
 * unvollständigen Lieferungen machen. Eine unbekannte Adresse antwortet mit
 * 404, damit nie versehentlich eine echte Quelle angesprochen wird.
 *
 * `NETZ` wählt die Störung, mehrere durch Komma getrennt:
 *   html          alle Grundtextdateien als HTML-Seite mit Status 200
 *   johannes-leer das Johannesevangelium als HTML-Seite
 *   johannes-halb das Johannesevangelium nach der Hälfte abgeschnitten
 *   strongs-html  die Strong-Wörterbücher als HTML-Seite
 *   xref-kurz     ein Querverweis-Archiv mit einer lesbaren Zeile
 *   lut-lueckig   der Luther-Export ohne das letzte Kapitel der Offenbarung
 *   elb-berichtigt die zwei fehlerhaften Stellen der Elberfelder schon richtig
 *   elb-anders     dieselben Stellen in einer dritten Fassung
 *   tagnt          die Bezeugung ist da (sonst 404), mit zweiter Zählung in Klammern
 *   tagnt-form     dazu eine Zeile mit einer Stellenangabe in unbekannter Form
 */

const stoerung = new Set((process.env["NETZ"] ?? "").split(",").filter((s) => s !== ""));
const HTML = "<!doctype html><html><body>Service temporarily unavailable</body></html>";

/** Mehr als die Untergrenzen in den Skripten verlangen. Johannes trägt den
 *  Löwenanteil, damit seine halbe Datei die Edition unter die Grenze drückt. */
const WOERTER_JOHANNES = 20_000;
const WOERTER_NT = 4_700;
const WOERTER_AT = 7_800;

const strongs = (vorsatz: string, n: number) =>
  `var d = {${Array.from({ length: n }, (_, i) => `"${vorsatz}${i + 1}":{"lemma":"wort${i + 1}","translit":"w"}`).join(",")}};`;

/** `n` Wörter auf Verse zu je zwanzig verteilt, Kapitel zu je fünfzig Versen. */
function verse(n: number): Array<{ kapitel: number; vers: number; woerter: number }> {
  const out = [];
  for (let i = 0; i * 20 < n; i++) {
    out.push({ kapitel: Math.floor(i / 50) + 1, vers: (i % 50) + 1, woerter: Math.min(20, n - i * 20) });
  }
  return out;
}

function grundtext(johannes: boolean, inhalt: string): string {
  if (stoerung.has("html") || (johannes && stoerung.has("johannes-leer"))) return HTML;
  return johannes && stoerung.has("johannes-halb") ? inhalt.slice(0, inhalt.length / 2) : inhalt;
}

const KAPITEL: Record<number, number> = { 40: 28, 41: 16, 43: 21, 66: 22 };
const buecher = Array.from({ length: 66 }, (_, i) => ({
  bookid: i + 1,
  name: i + 1 === 43 ? "Johannes" : `Buch ${i + 1}`,
  chapters: KAPITEL[i + 1] ?? 2,
}));

function uebersetzung(code: string): string {
  const zeilen = buecher.flatMap((b) =>
    Array.from({ length: b.chapters }, (_, k) => ({
      // Lang, damit sich eine Ausgabe über viele Datenbankseiten verteilt: Auf
      // wenigen läge sie nach dem ersten Lesen ganz im Seiten-Cache, und ein
      // Schaden an der Datei bliebe unbemerkt.
      book: b.bookid, chapter: k + 1, verse: b.bookid === 43 ? 16 : 1, text: `Platzhalter ${code} ${"x ".repeat(500)}`,
    }))
  );
  // Die beiden Stellen, die download.ts in der Elberfelder berichtigt.
  const kuerzel = stoerung.has("elb-berichtigt") ? "V. l." : stoerung.has("elb-anders") ? "v. I." : "v 1.";
  zeilen.push({ book: 40, chapter: 27, verse: 34, text: `Platz (${kuerzel}: Wein) halter` });
  zeilen.push({ book: 41, chapter: 3, verse: 20, text: `Platz Haus. ${kuerzel}: er kommt` });
  return JSON.stringify(
    code === "LUT" && stoerung.has("lut-lueckig") ? zeilen.filter((z) => !(z.book === 66 && z.chapter === 22)) : zeilen
  );
}

/** Ein unkomprimiertes ZIP mit einer Datei; Bun bringt keinen Schreiber mit. */
function zip(name: string, inhalt: string): Uint8Array<ArrayBuffer> {
  const daten = Buffer.from(inhalt);
  const n = Buffer.from(name);
  const crc = Bun.hash.crc32(daten);
  const kopf = Buffer.alloc(30);
  kopf.writeUInt32LE(0x04034b50, 0);
  kopf.writeUInt16LE(20, 4);
  kopf.writeUInt32LE(crc, 14);
  kopf.writeUInt32LE(daten.length, 18);
  kopf.writeUInt32LE(daten.length, 22);
  kopf.writeUInt16LE(n.length, 26);
  const zentral = Buffer.alloc(46);
  zentral.writeUInt32LE(0x02014b50, 0);
  zentral.writeUInt16LE(20, 4);
  zentral.writeUInt16LE(20, 6);
  zentral.writeUInt32LE(crc, 16);
  zentral.writeUInt32LE(daten.length, 20);
  zentral.writeUInt32LE(daten.length, 24);
  zentral.writeUInt16LE(n.length, 28);
  const ende = Buffer.alloc(22);
  ende.writeUInt32LE(0x06054b50, 0);
  ende.writeUInt16LE(1, 8);
  ende.writeUInt16LE(1, 10);
  ende.writeUInt32LE(zentral.length + n.length, 12);
  ende.writeUInt32LE(kopf.length + n.length + daten.length, 16);
  return new Uint8Array(Buffer.concat([kopf, n, daten, zentral, n, ende]));
}

function querverweise(): string {
  const zeilen = ["From Verse\tTo Verse\tVotes", "Gen.1.1\tJohn.1.1\t10"];
  if (stoerung.has("xref-kurz")) zeilen.push("Genesis 1:2\tJohn 1:2\t5");
  else for (let i = 0; i < 300_000; i++) zeilen.push(`Gen.${(i % 50) + 1}.${(i % 30) + 1}\tJohn.1.1\t${i % 9}`);
  return zeilen.join("\n");
}

/** Die Bezeugung: Kopf- und Anzeigezeilen wie in der Quelle, dazu die drei
 *  Klammerformen der zweiten Zählung in Johannes 3,16. */
function bezeugung(evangelien: boolean): string {
  const zeile = (stelle: string, wort: string) =>
    `${stelle}=NKO\t${wort} (${wort})\tword\tG3056=N-NSM\tλόγος=word\tNA28+NA27+Tyn+SBL+WH+Treg\tπλην (x) but - G1=X in: TR+Byz\t`;
  const zeilen = ["TAGNT Kopfzeile", "", "# Jhn.3.16\tλογος"];
  if (evangelien) {
    zeilen.push(zeile("Jhn.3.16[3.15]#01", "λογος"), zeile("Jhn.3.16(3.17)#02", "λογος"));
    zeilen.push(zeile("Jhn.3.16{4.1}#03", "λογος"), zeile("Jhn.3.16#04", "λογος"));
    if (stoerung.has("tagnt-form")) zeilen.push(zeile("Jhn.3.17|3.18|#01", "δελτα"));
  }
  const buch = evangelien ? "Mat" : "Act";
  for (let i = 0; i < 70_000; i++) zeilen.push(zeile(`${buch}.${Math.floor(i / 1000) + 1}.${(Math.floor(i / 50) % 20) + 1}#${(i % 50) + 1}`, "λογος"));
  return zeilen.join("\r\n");
}

function antwort(url: string): Response {
  const datei = url.slice(url.lastIndexOf("/") + 1);
  if (url.includes("/get-books/")) return Response.json(buecher);
  const code = /\/translations\/([A-Z]+)\.json$/.exec(url)?.[1] ?? /\/([A-Z]{2,3})\.json$/.exec(url)?.[1];
  if (code !== undefined && url.includes("bolls.life")) return new Response(uebersetzung(code));
  if (datei === "strongs-greek-dictionary.js") {
    return new Response(stoerung.has("strongs-html") ? HTML : strongs("G", 5_500));
  }
  if (datei === "strongs-hebrew-dictionary.js") {
    return new Response(stoerung.has("strongs-html") ? HTML : strongs("H", 8_600));
  }
  if (url.includes("byzantine-majority-text")) {
    const joh = datei === "JOH.csv";
    const zeilen = verse(joh ? WOERTER_JOHANNES : WOERTER_NT).map(
      (v) => `${v.kapitel},${v.vers},${"λογος 3056 {N-NSM} ".repeat(v.woerter)}`
    );
    return new Response(grundtext(joh, ["chapter,verse,text", ...zeilen].join("\n")));
  }
  if (url.includes("morphgnt/sblgnt")) {
    const joh = datei.startsWith("64-");
    const buch = String(Number(datei.slice(0, 2)) - 60).padStart(2, "0");
    const zwei = (n: number) => String(n).padStart(2, "0");
    const zeilen = verse(joh ? WOERTER_JOHANNES : WOERTER_NT).flatMap((v) =>
      Array.from({ length: v.woerter }, () => `${buch}${zwei(v.kapitel)}${zwei(v.vers)} N- ----NSM- λόγος λόγος λόγος λόγος`)
    );
    return new Response(grundtext(joh, zeilen.join("\n")));
  }
  if (url.includes("textus-receptus")) {
    const joh = datei === "JOH.UTR";
    // Das erste Wort jedes Verses ohne Strong-Nummer: Die Quelle schreibt „0".
    const zeilen = verse(joh ? WOERTER_JOHANNES : WOERTER_NT).map(
      (v) => `${v.kapitel}:${v.vers} eanper 0 {COND} ${"logov 3056 {N-NSM} ".repeat(v.woerter - 1)}`
    );
    return new Response(grundtext(joh, zeilen.join("\r\n")));
  }
  if (url.includes("morphhb")) {
    const buch = datei.replace(".xml", "");
    const zeilen = verse(WOERTER_AT).map(
      (v) =>
        `<verse osisID="${buch}.${v.kapitel}.${v.vers}">` +
        // Das erste Wort jedes Verses ohne Strong-Nummer: Die Quelle nennt dann nur die Vorsilbe.
        '<w lemma="l" morph="HR/Sp3ms">ל/ו</w>' +
        '<w lemma="1" morph="HNcmsa">אָב</w>'.repeat(v.woerter - 1) + "</verse>"
    );
    return new Response(grundtext(false, zeilen.join("\n")));
  }
  if (datei.startsWith("TAGNT") && stoerung.has("tagnt")) return new Response(bezeugung(datei.includes("Mat-Jhn")));
  if (datei === "cross-references.zip") return new Response(zip("cross_references.txt", querverweise()));
  return new Response("Not found", { status: 404 });
}

globalThis.fetch = (async (eingabe: string | URL | Request) =>
  antwort(eingabe instanceof Request ? eingabe.url : String(eingabe))) as typeof fetch;

// Pausen und Wiederholungen der Skripte auf ein Hundertstel; die Reihenfolge
// der Ereignisse bleibt dieselbe.
const echtesTimeout = globalThis.setTimeout;
globalThis.setTimeout = ((f: (...a: unknown[]) => void, ms?: number, ...a: unknown[]) =>
  echtesTimeout(f, (ms ?? 0) / 100, ...a)) as typeof setTimeout;
