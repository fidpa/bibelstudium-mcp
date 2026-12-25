/**
 * Der Datenaufbau: die Download-Skripte, der atomare Tausch und `bible_setup`,
 * gegen ein gestelltes Netz (`lib/gestelltes-netz.ts`).
 *
 * Braucht weder eine Datenbank noch eine Verbindung und läuft deshalb auch in
 * der CI. Geprüft wird, was eine vollständige, eine unvollständige und eine
 * falsche Lieferung aus dem Bestand machen, nicht der Inhalt: Die Wörter sind
 * Platzhalter. Jeder Fall bekommt ein eigenes Verzeichnis unter dem temporären
 * Verzeichnis des Systems, und was unabhängig ist, läuft gleichzeitig.
 *
 * Aufruf: `bun run test:aufbau`
 */
import { Database } from "bun:sqlite";
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
  writeSync,
  closeSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { openAtomicDb } from "../scripts/atomic-db.ts";
import { holeText } from "../scripts/hole.ts";
import { ensureParallelPassagesSchema } from "../scripts/schema.ts";
import { SETUP_STEPS, exitCode } from "../scripts/setup.ts";
import { abschluss, check, eq, has, lacks, type Json } from "./lib/zusicherungen.ts";

const WURZEL = resolve(dirname(import.meta.dirname));
const NETZ = resolve(import.meta.dirname, "lib/gestelltes-netz.ts");
const ARBEIT = mkdtempSync(join(tmpdir(), "bibelstudium-aufbau-"));
/** Alles Gestartete. Ein Abbruch mittendrin ließe sonst einen Server zurück, der
 *  den Port hält und dem nächsten Lauf antwortet (gemessen 24.12.2026). */
const GESTARTET = new Set<Bun.Subprocess>();

/** Ein frisches Verzeichnis samt dem Pfad der Datenbank darin. */
function platz(name: string, vorlage?: string): string {
  const dir = join(ARBEIT, name);
  mkdirSync(dir);
  const db = join(dir, "bible.db");
  if (vorlage !== undefined) copyFileSync(vorlage, db);
  return db;
}

const umgebung = (db: string, netz = "", mehr: Record<string, string> = {}): Record<string, string> => ({
  PATH: process.env["PATH"] ?? "",
  HOME: process.env["HOME"] ?? "",
  BIBLE_DB_PATH: db,
  NETZ: netz,
  ...mehr,
});

async function skript(
  name: string,
  db: string,
  netz = "",
  mehr: Record<string, string> = {}
): Promise<{ code: number; aus: string }> {
  const p = Bun.spawn(["bun", "--preload", NETZ, resolve(WURZEL, "scripts", name)], {
    stdout: "pipe",
    stderr: "pipe",
    env: umgebung(db, netz, mehr),
  });
  GESTARTET.add(p);
  const [out, err] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text()]);
  return { code: await p.exited, aus: out + err };
}

const zahl = (db: string, sql: string): number => {
  const d = new Database(db, { readonly: true });
  try {
    return (d.query(sql).get() as { n: number }).n;
  } finally {
    d.close();
  }
};
const woerter = (db: string, edition: string) =>
  zahl(db, `SELECT COUNT(*) AS n FROM original_words WHERE edition = '${edition}'`);
/** Was außer der Datenbank im Verzeichnis liegt. */
const reste = (db: string) => readdirSync(dirname(db)).filter((n) => n !== "bible.db");

// --- Ein Server über stdio, dessen Zeilen einzeln geprüft werden -------------

/** Startet einen Server und sammelt jede Zeile von stdout; `ruf` wartet auf die
 *  Antwort mit der eigenen `id`, Aufrufe dürfen sich überlappen. */
function starteServer(db: string, netz = "") {
  const p = Bun.spawn(["bun", "--preload", NETZ, resolve(WURZEL, "src/server.ts")], {
    stdin: "pipe",
    stdout: "pipe",
    stderr: "pipe",
    env: umgebung(db, netz),
  });
  GESTARTET.add(p);
  const keinJson: string[] = [];
  const wartend = new Map<number, (j: Json) => void>();
  const stderr = new Response(p.stderr).text();
  void (async () => {
    const dec = new TextDecoder();
    let puffer = "";
    for await (const stueck of p.stdout) {
      puffer += dec.decode(stueck, { stream: true });
      let ende: number;
      while ((ende = puffer.indexOf("\n")) >= 0) {
        const zeile = puffer.slice(0, ende);
        puffer = puffer.slice(ende + 1);
        if (zeile.trim() === "") continue;
        try {
          const j = JSON.parse(zeile) as Json;
          wartend.get(Number(j["id"]))?.(j);
        } catch {
          keinJson.push(zeile);
        }
      }
    }
  })();
  let naechste = 1;
  const sende = (methode: string, params: Json, id?: number) => {
    p.stdin.write(JSON.stringify({ jsonrpc: "2.0", ...(id !== undefined ? { id } : {}), method: methode, params }) + "\n");
    p.stdin.flush();
  };
  const frage = (methode: string, params: Json): Promise<Json> => {
    const id = naechste++;
    const antwort = new Promise<Json>((ok, fehler) => {
      const frist = setTimeout(() => fehler(new Error(`keine Antwort auf ${methode} nach 60 s`)), 60_000);
      wartend.set(id, (j) => {
        clearTimeout(frist);
        ok(j);
      });
    });
    sende(methode, params, id);
    return antwort;
  };
  const bereit = frage("initialize", {
    protocolVersion: "2025-06-18",
    capabilities: {},
    clientInfo: { name: "test-aufbau", version: "0" },
  }).then(() => sende("notifications/initialized", {}));
  return {
    keinJson,
    async ruf(name: string, args: Json): Promise<{ text: string; isError: boolean }> {
      await bereit;
      const j = await frage("tools/call", { name, arguments: args });
      const r = j["result"] as { content: Array<{ text: string }>; isError?: boolean } | undefined;
      return { text: r?.content[0]?.text ?? JSON.stringify(j["error"]), isError: r?.isError === true };
    },
    async werkzeuge(): Promise<string[]> {
      await bereit;
      const r = (await frage("tools/list", {}))["result"] as { tools: Array<{ name: string }> };
      return r.tools.map((t) => t.name);
    },
    async lies(uri: string): Promise<Json> {
      await bereit;
      return frage("resources/read", { uri });
    },
    async ende(): Promise<string> {
      p.kill();
      await p.exited;
      return stderr;
    },
  };
}

const JOH316: Json = { book: "Johannes", chapter: 3, verses: "16", translation: "LUT" };

/** Überschreibt alles hinter den ersten Seiten: eine Datei, die sich öffnen
 *  lässt und beim Lesen scheitert. */
function zerstoere(db: string, abByte: number): void {
  const laenge = statSync(db).size - abByte;
  const fd = openSync(db, "r+");
  writeSync(fd, Buffer.alloc(laenge, 0xa5), 0, laenge, abByte);
  closeSync(fd);
}

// --- 1. Vollständige Lieferung: der Vergleichsstand ---------------------------
async function vollstaendig(): Promise<string> {
  const db = platz("voll");
  for (const [name, erwartet] of [
    ["download.ts", null],
    ["download-byz.ts", "byzantine"],
    ["download-morph.ts", "sblgnt"],
    ["download-tr.ts", "tr"],
    ["download-heb.ts", "wlc"],
    ["download-crossrefs.ts", null],
  ] as const) {
    const r = await skript(name, db);
    eq(`${name}: vollständige Lieferung endet mit 0`, r.code, 0);
    if (erwartet !== null) check(`${name}: Wörter gespeichert`, woerter(db, erwartet) > 100_000);
  }
  eq("vollständiger Aufbau: nichts bleibt daneben liegen", reste(db).length, 0);
  // Die Quelle des TR schreibt „0", wo sie keine Strong-Nummer hat.
  // Ohne Strong-Nummer nennt die hebräische Quelle nur die Vorsilbe („l").
  eq("WLC: der Quellverweis wird keine Grundform", zahl(db, "SELECT COUNT(*) AS n FROM original_words WHERE edition='wlc' AND lemma='l'"), 0);
  check("WLC: das Wort selbst bleibt, ohne Grundform", zahl(db, "SELECT COUNT(*) AS n FROM original_words WHERE edition='wlc' AND lemma='' AND strong=''") > 1000);
  eq("TR: „0“ wird keine Strong-Nummer", zahl(db, "SELECT COUNT(*) AS n FROM original_words WHERE edition='tr' AND strong='0'"), 0);
  check("TR: das Wort selbst bleibt", zahl(db, "SELECT COUNT(*) AS n FROM original_words WHERE edition='tr' AND strong=''") > 0);
  eq(
    "ELB: beide Lesart-Kürzel berichtigt",
    zahl(db, "SELECT COUNT(*) AS n FROM verses WHERE translation='ELB' AND text LIKE '%V. l.:%'"),
    2
  );
  return db;
}

// --- 2. Unvollständige Lieferungen: der Bestand bleibt ------------------------
async function unvollstaendig(voll: string): Promise<void> {
  const grundtext = [
    ["download-byz.ts", "byzantine"],
    ["download-morph.ts", "sblgnt"],
    ["download-tr.ts", "tr"],
    ["download-heb.ts", "wlc"],
  ] as const;
  // Gesucht wird nach eingesetzten Werten: Bun druckt bei einem Fehler auch die
  // Quellzeilen, und ein Stück der Vorlage stünde dort in jedem Fall.
  const faelle: Array<readonly [string, string, string, string]> = [
    ...grundtext.map(([s, e]) => [s, e, "html", `in edition '${e}'`] as const),
    ...grundtext.slice(0, 3).map(([s, e]) => [s, e, "johannes-leer", `in edition '${e}'`] as const),
    ...grundtext.slice(0, 3).map(([s, e]) => [s, e, "johannes-halb", `words for edition '${e}'`] as const),
    ["download-byz.ts", "byzantine", "strongs-html", "Only 0 Strong's G entries"],
    ["download-tr.ts", "tr", "strongs-html", "Only 0 Strong's G entries"],
    ["download-heb.ts", "wlc", "strongs-html", "Only 0 Strong's H entries"],
  ];
  // Vier zugleich: Jeder Fall trägt eine eigene Kopie der Datenbank.
  const offen = [...faelle];
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      for (let f = offen.shift(); f !== undefined; f = offen.shift()) {
        const [name, edition, netz, meldung] = f;
        const db = platz(`${edition}-${netz}`, voll);
        const vorher = woerter(db, edition);
        const r = await skript(name, db, netz);
        eq(`${name} (${netz}): endet mit 1`, r.code, 1);
        has(`${name} (${netz}): nennt den Grund`, r.aus, meldung);
        eq(`${name} (${netz}): die Edition bleibt, wie sie war`, woerter(db, edition), vorher);
        eq(`${name} (${netz}): keine Arbeitskopie bleibt liegen`, reste(db).join(), "");
        rmSync(dirname(db), { recursive: true });
      }
    })
  );

  const xref = platz("xref-kurz", voll);
  // Ein eigenes temporäres Verzeichnis: Im gemeinsamen lägen auch die Archive
  // gleichzeitiger Läufe.
  const temp = join(ARBEIT, "temp-xref");
  mkdirSync(temp);
  const r = await skript("download-crossrefs.ts", xref, "xref-kurz", { TMPDIR: temp });
  eq("Querverweise mit einer lesbaren Zeile: endet mit 1", r.code, 1);
  has("Querverweise: nennt Zahl und Untergrenze", r.aus, "Only 1 cross-references parsed (1 rows skipped)");
  check("Querverweise: der Bestand bleibt", zahl(xref, "SELECT COUNT(*) AS n FROM cross_references") > 300_000);
  eq("Querverweise: das Archiv ist weggeräumt", readdirSync(temp).join(), "");

  const luecke = platz("lut-lueckig", voll);
  const l = await skript("download.ts", luecke, "lut-lueckig");
  eq("Übersetzung mit fehlendem Kapitel: endet mit 1", l.code, 1);
  has("Übersetzung mit fehlendem Kapitel: nennt Buch und Zahlen", l.aus, '"Buch 66" has 21 chapters in the LUT export');
  eq(
    "Übersetzung mit fehlendem Kapitel: der Bestand bleibt",
    zahl(luecke, "SELECT COUNT(*) AS n FROM verses WHERE translation='LUT' AND book_id=66"),
    22
  );
}

// --- 3. Der atomare Tausch räumt auf, wenn er scheitert -----------------------
function atomar(): void {
  const kaputt = platz("atomar-kaputt");
  writeFileSync(kaputt, Buffer.alloc(50_000, 0x5a));
  let geworfen = false;
  try {
    openAtomicDb(kaputt);
  } catch {
    geworfen = true;
  }
  check("openAtomicDb auf einer kaputten Datei: wirft", geworfen);
  eq("openAtomicDb auf einer kaputten Datei: keine Kopie bleibt", reste(kaputt).join(), "");

  // Ein Verzeichnis am Zielpfad lässt rename() scheitern, wie eine volle Platte.
  const ziel = platz("atomar-commit");
  const sitzung = openAtomicDb(ziel);
  sitzung.db.exec("CREATE TABLE t (x)");
  mkdirSync(ziel);
  geworfen = false;
  try {
    sitzung.commit();
  } catch {
    geworfen = true;
  }
  check("commit() auf einen unmöglichen Zielpfad: wirft", geworfen);
  eq("commit() gescheitert: keine Kopie bleibt", reste(ziel).join(), "");

  // Das Verzeichnis kann anderen Diensten mitgehören; eng ist nur, was der
  // Aufbau selbst anlegt.
  const rechte = (pfad: string) => (statSync(pfad).mode & 0o777).toString(8);
  const schreibe = (db: string) => {
    const s = openAtomicDb(db);
    s.db.exec("CREATE TABLE t (x)");
    s.commit();
  };
  const geteilt = platz("atomar-geteilt");
  chmodSync(dirname(geteilt), 0o755);
  schreibe(geteilt);
  eq("commit(): ein bestehendes Verzeichnis behält seine Rechte", rechte(dirname(geteilt)), "755");
  eq("commit(): die Datenbank selbst ist beschränkt", rechte(geteilt), "600");
  const neu = join(ARBEIT, "atomar-neu", "bible.db");
  schreibe(neu);
  eq("openAtomicDb: ein neues Verzeichnis ist von Anfang an eng", rechte(dirname(neu)), "700");
}

/** Die Bezeugung: zweite Zählung in Klammern, eine ältere Tabelle, eine
 *  unbekannte Form. */
async function bezeugung(voll: string): Promise<void> {
  const db = platz("tagnt", voll);
  // Eine Tabelle von vor der Spalte `andere_zaehlung`, mit einer Zeile.
  const d = new Database(db);
  d.exec(
    "CREATE TABLE tagnt_words (book_id INTEGER, chapter INTEGER, verse INTEGER, word_index INTEGER, surface TEXT, " +
      "translit TEXT DEFAULT '', word_type TEXT, strong TEXT DEFAULT '', grammar TEXT DEFAULT '', editions TEXT, " +
      "meaning_variant TEXT DEFAULT '', spelling_variant TEXT DEFAULT '')"
  );
  d.exec("INSERT INTO tagnt_words (book_id, chapter, verse, word_index, surface, word_type, editions) VALUES (43, 1, 1, 1, 'λογος', 'K', 'TR')");
  d.close();
  const vorher = starteServer(db);
  const alt = JSON.parse((await vorher.ruf("bible_compare", { book: "Johannes", chapter: 1, verse: 1 })).text) as Json;
  check("TAGNT: eine ältere Tabelle bleibt lesbar", "bezeugung" in alt);
  await vorher.ende();

  const r = await skript("download-tagnt.ts", db, "tagnt");
  eq("TAGNT: vollständige Lieferung endet mit 0", r.code, 0);
  eq("TAGNT: die drei Klammerformen sind gespeichert", zahl(db, "SELECT COUNT(*) AS n FROM tagnt_words WHERE book_id=43 AND chapter=3 AND verse=16"), 4);
  const n = starteServer(db);
  const j = JSON.parse((await n.ruf("bible_compare", { book: "Johannes", chapter: 3, verse: 16 })).text) as Json;
  await n.ende();
  const woerterListe = ((j["bezeugung"] as Json)["abweichend"] ?? []) as Json[];
  eq("TAGNT: jedes Wort nennt seine zweite Zählung", woerterListe.map((w) => w["andere_zaehlung"] ?? "-").join(" "), "3,15 3,17 4,1 -");
  has("TAGNT: der Hinweis nennt sie", String(j["hinweis"]), "3 der 4 Wörter in 'bezeugung' führt ein Teil von ihnen unter 3,15 und 3,17 und 4,1");
  eq("TAGNT: abgeglichen wird nur das gleich gezählte Wort", woerterListe.map((w) => "in_dieser_db" in w).join(" "), "false false false true");

  const stand = zahl(db, "SELECT COUNT(*) AS n FROM tagnt_words");
  const f = await skript("download-tagnt.ts", db, "tagnt,tagnt-form");
  eq("TAGNT mit unbekannter Stellenform: endet mit 1", f.code, 1);
  has("TAGNT mit unbekannter Stellenform: nennt die Zeile", f.aus, 'TAGNT row "Jhn.3.17|3.18|#01=NKO" has an unknown reference form');
  eq("TAGNT mit unbekannter Stellenform: der Bestand bleibt", zahl(db, "SELECT COUNT(*) AS n FROM tagnt_words"), stand);
}

/** Parallelstellen ohne Querverweise: eine Instanz, der ein Schritt fehlt. */
async function ohneQuerverweise(voll: string): Promise<void> {
  const db = platz("ohne-xref", voll);
  const d = new Database(db);
  d.exec("DROP TABLE cross_references");
  ensureParallelPassagesSchema(d);
  d.exec(
    "INSERT INTO parallel_passages VALUES (1, 0, 0, 43, 3, 16, 16, 'GRK', 'JHN 3:16'), (1, 1, 0, 40, 1, 1, 1, 'GRK', 'MAT 1:1')"
  );
  d.close();
  const s = starteServer(db);
  const mit = await s.ruf("bible_crossrefs", { book: "Johannes", chapter: 3, verse: 16, translation: "LUT" });
  eq("ohne Querverweise: die Parallelstellen kommen", mit.isError, false);
  const j = JSON.parse(mit.text) as Json;
  check("ohne Querverweise: keine gezählte Null", !("gesamt" in j) && "parallelen" in j, mit.text.slice(0, 200));
  has("ohne Querverweise: der Hinweis sagt, dass sie nicht geladen sind", String(j["hinweis"]), "Querverweise sind auf diesem Server nicht geladen");
  const leer = await s.ruf("bible_crossrefs", { book: "Johannes", chapter: 5, verse: 16, translation: "LUT" });
  eq("ohne Querverweise und Parallelstelle: Fehler", leer.isError, true);
  has("ohne Querverweise und Parallelstelle: nennt den Weg", leer.text, "bun run download:crossrefs");
  await s.ende();
}

/** Die Fristen beim Abholen, gegen einen echten Server mit gedrosseltem Rumpf. */
async function abholen(): Promise<void> {
  const STUECKE = 10;
  const drossel = (pause: number, stuecke = STUECKE) =>
    new Response(
      new ReadableStream({
        async start(c) {
          for (let i = 0; i < stuecke; i++) {
            try {
              c.enqueue(new TextEncoder().encode("ä"));
            } catch {
              return; // Der Leser hat abgebrochen.
            }
            await Bun.sleep(pause);
          }
          c.close();
        },
      })
    );
  const s = Bun.serve({
    port: 0,
    hostname: "127.0.0.1",
    fetch: (r) => {
      const pfad = new URL(r.url).pathname;
      return pfad === "/stetig" ? drossel(100) : pfad === "/troepfelt" ? drossel(50, 60) : drossel(2_000);
    },
  });
  const url = (pfad: string) => `http://127.0.0.1:${s.port}${pfad}`;
  const fehler = (p: Promise<unknown>) => p.then(() => "gelungen", (e: unknown) => String(e));
  try {
    const [stetig, stockt, troepfelt] = await Promise.all([
      // Eine Sekunde Übertragung bei 500 ms Frist: Entscheidend ist die Stille.
      holeText(url("/stetig"), { versuche: 1, stilleMs: 500 }),
      fehler(holeText(url("/stockt"), { versuche: 1, stilleMs: 300 })),
      fehler(holeText(url("/troepfelt"), { versuche: 1, stilleMs: 500, gesamtMs: 400 })),
    ]);
    eq("Abholen: eine langsame, stetige Übertragung gelingt", stetig, "ä".repeat(STUECKE));
    has("Abholen: eine stockende bricht ab", stockt, "No data received for 300 ms");
    has("Abholen: eine zu lange bricht an der Obergrenze ab", troepfelt, "took longer than 400 ms");
  } finally {
    await s.stop(true);
  }
}

// --- 4. bible_setup: zwei überlappende Aufrufe, danach der Neustart -----------
async function setup(): Promise<void> {
  // Parallelstellen, Bezeugung und Lexika kennt das gestellte Netz nicht (404):
  // So entsteht der Teilausfall, den ein Nutzer mit einer gestörten Quelle hat.
  const db = platz("setup");
  const s = starteServer(db);
  const erster = s.ruf("bible_setup", { bestaetigung: true });
  await Bun.sleep(300);
  const zweiter = s.ruf("bible_setup", { bestaetigung: true });
  const [a, b] = await Promise.all([erster, zweiter]);
  const gleichzeitig = JSON.parse(a.text) as { status: string; geladen: string[] };
  eq("bible_setup: Teilausfall heißt teilweise_fertig", gleichzeitig.status, "teilweise_fertig");
  eq("bible_setup: sechs Schritte geladen", gleichzeitig.geladen.length, 6);
  eq("bible_setup: der zweite Aufruf bekommt denselben Bericht", b.text, a.text);
  eq("bible_setup: stdout bleibt JSON-RPC", s.keinJson.join(" | "), "");
  for (const e of ["byzantine", "sblgnt", "tr", "wlc"]) {
    check(`bible_setup: Edition ${e} ist da`, woerter(db, e) > 100_000);
  }

  // Die Daten liegen da, dieser Prozess liest sie aber noch nicht.
  const danach = await s.ruf("bible_lookup", JOH316);
  eq("nach dem Aufbau: Nachschlagen bleibt ein Fehler", danach.isError, true);
  has("nach dem Aufbau: verlangt den Neustart", danach.text, "erst nach einem Neustart");
  lacks("nach dem Aufbau: fordert keinen Download mehr", danach.text, "bestaetigung=true");
  await s.ende();

  // Nach dem Neustart: Der Bestand ist da, und Lücken werden beim Namen genannt.
  const neu = starteServer(db);
  eq("nach dem Neustart: Nachschlagen geht", (await neu.ruf("bible_lookup", JOH316)).isError, false);
  // Aus den Aliasen dieses Aufbaus, eine ältere Datenbank kennt ihn noch nicht.
  const lied = await neu.ruf("bible_lookup", { book: "Lied", chapter: 1, verses: "1", translation: "LUT" });
  has("„Lied“ ist das Hohelied", lied.text, "Hld 1,1");
  const davor = readFileSync(db);
  const nochmal = await neu.ruf("bible_setup", { bestaetigung: true });
  eq("nichts ließ sich nachladen: Fehler", nochmal.isError, true);
  has("nichts ließ sich nachladen: nennt die Parallelstellen", nochmal.text, "Parallelstellen");
  lacks("nichts ließ sich nachladen: nennt nichts Geladenes", nochmal.text, "Mehrheitstext");
  lacks("nichts ließ sich nachladen: verlangt keinen Neustart", nochmal.text, "Neustart");
  check("nichts ließ sich nachladen: die Datei ist unverändert", readFileSync(db).equals(davor));
  await neu.ende();
}

interface Plan {
  schritte: Array<{ schritt: string }>;
}
const schritte = (text: string): string[] => (JSON.parse(text) as Plan).schritte.map((s) => s.schritt);

/** Jeder Bestandteil, den ein Setup-Schritt lädt, wird als Lücke erkannt und
 *  nachgeladen; was sonst in der Datei steht, bleibt. */
async function luecken(voll: string): Promise<void> {
  const db = platz("luecken", voll);
  const d = new Database(db);
  d.exec("DELETE FROM original_words; DROP TABLE cross_references; DELETE FROM verses WHERE translation = 'MB'");
  // Eine Ausgabe, die kein Download wiederbringt.
  d.exec("INSERT INTO verses (translation, book_id, chapter, verse, text) VALUES ('SLT', 43, 3, 16, 'Platzhalter')");
  d.close();
  const s = starteServer(db);
  check("lückenhafter Bestand: bible_setup wird angeboten", (await s.werkzeuge()).includes("bible_setup"));
  const plan = schritte((await s.ruf("bible_setup", {})).text);
  for (const { label } of SETUP_STEPS) check(`Lücke erkannt: ${label}`, plan.includes(label), plan.join());

  const r = JSON.parse((await s.ruf("bible_setup", { bestaetigung: true })).text) as { status: string; geladen: string[] };
  eq("Nachladen: sechs Schritte geladen", r.geladen.length, 6);
  check("Nachladen: der Grundtext ist wieder da", woerter(db, "tr") > 100_000);
  check("Nachladen: die Übersetzung ist wieder da", zahl(db, "SELECT COUNT(*) AS n FROM verses WHERE translation='MB'") > 0);
  eq("Nachladen: die eigene Ausgabe bleibt", zahl(db, "SELECT COUNT(*) AS n FROM verses WHERE translation='SLT'"), 1);
  eq(
    "Nachladen: der nächste Plan nennt nur noch die gescheiterten Schritte",
    schritte((await s.ruf("bible_setup", {})).text).length,
    3
  );
  await s.ende();
}

/** Scheitern beim Nachladen die Übersetzungen, laufen die übrigen Schritte weiter:
 *  Anders als beim ersten Aufbau gibt es ja schon eine Datenbank. */
async function nachladenOhneUebersetzung(voll: string): Promise<void> {
  const db = platz("nachladen", voll);
  const d = new Database(db);
  d.exec("DELETE FROM original_words WHERE edition = 'tr'; DELETE FROM verses WHERE translation = 'MB'");
  d.close();
  const s = starteServer(db, "lut-lueckig");
  const { text } = await s.ruf("bible_setup", { bestaetigung: true });
  has("Nachladen mit gescheiterten Übersetzungen: der Textus Receptus kommt", text, '"teilweise_fertig"');
  check("Nachladen mit gescheiterten Übersetzungen: er steht in der Datei", woerter(db, "tr") > 100_000);
  await s.ende();
}

/** Der Aufbau über die Kommandozeile statt über das Werkzeug. */
async function setupKommando(db: string): Promise<{ code: number; aus: string }> {
  const p = Bun.spawn(["bun", "--preload", NETZ, resolve(WURZEL, "src/server.ts"), "--setup"], {
    stdin: "ignore",
    stdout: "pipe",
    stderr: "pipe",
    env: umgebung(db),
  });
  GESTARTET.add(p);
  const [out, err] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text()]);
  return { code: await p.exited, aus: out + err };
}

/** Auch dieser Weg legt eine beschädigte Datei beiseite, statt an ihr zu scheitern. */
async function setupUeberKommandozeile(): Promise<void> {
  const db = platz("setup-kommando");
  writeFileSync(db, Buffer.alloc(100_000, 0x5a));
  const { aus, code } = await setupKommando(db);
  eq("--setup mit ausgefallenen Quellen: endet mit 2", code, 2);
  has("--setup auf einer beschädigten Datei: lädt die Übersetzungen", aus, "ok   Deutsche Übersetzungen");
  check("--setup auf einer beschädigten Datei: der Bestand ist da", woerter(db, "wlc") > 100_000);
  eq("--setup: die alte Datei liegt daneben", reste(db).filter((n) => n.startsWith("bible.db.beschaedigt-")).length, 1);
}

/** `bun run setup` und die Rückgabewerte. */
async function rueckgabewerte(): Promise<void> {
  const bericht = { complete: true, aborted: false, steps: [], seconds: 0 };
  eq("Rückgabewert: vollständig", exitCode(bericht), 0);
  eq("Rückgabewert: unvollständig", exitCode({ ...bericht, complete: false }), 2);
  eq("Rückgabewert: ohne Übersetzungen", exitCode({ ...bericht, complete: false, aborted: true }), 1);
  // Der Abbruch am ersten Schritt ist zugleich der schnellste ganze Lauf.
  const r = await skript("setup.ts", platz("setup-abbruch"), "lut-lueckig");
  eq("bun run setup ohne Übersetzungen: endet mit 1", r.code, 1);
}

/** Die zwei berichtigten Stellen der Elberfelder, wenn die Quelle sich ändert. */
async function korrekturen(): Promise<void> {
  const db = platz("elb-berichtigt");
  const r = await skript("download.ts", db, "elb-berichtigt");
  eq("Quelle hat selbst berichtigt: der Lauf geht weiter", r.code, 0);
  has("Quelle hat selbst berichtigt: der Lauf sagt es", r.aus, "Correction ELB 40 27:34: already fixed at the source");
  eq(
    "Quelle hat selbst berichtigt: der Text bleibt richtig",
    zahl(db, "SELECT COUNT(*) AS n FROM verses WHERE translation='ELB' AND text LIKE '%V. l.:%'"),
    2
  );
  const a = await skript("download.ts", platz("elb-anders"), "elb-anders");
  eq("Quelle schreibt etwas Drittes: Abbruch", a.code, 1);
  has("Quelle schreibt etwas Drittes: nennt die Stelle", a.aus, "Correction ELB 40 27:34:");
}

// --- 5. Eine beschädigte und eine unlesbare Datei -----------------------------
async function beschaedigt(voll: string): Promise<void> {
  const db = platz("beschaedigt");
  const muell = Buffer.alloc(100_000, 0x5a);
  writeFileSync(db, muell);
  const s = starteServer(db);
  const vorher = await s.ruf("bible_lookup", JOH316);
  has("beschädigte Datei: wird so genannt", vorher.text, "ist beschädigt");
  lacks("beschädigte Datei: heißt nicht fehlend", vorher.text, "noch keine Bibeldatenbank");
  const r = JSON.parse((await s.ruf("bible_setup", { bestaetigung: true })).text) as { status: string };
  eq("beschädigte Datei: der Aufbau gelingt trotzdem", r.status, "teilweise_fertig");
  // Nach einem Teilausfall versucht derselbe Prozess nur noch das Fehlende, und
  // die inzwischen gesunde Datei wird dabei nicht ein zweites Mal beiseitegelegt.
  const w = await s.ruf("bible_setup", { bestaetigung: true });
  has("nach einem Teilausfall: ein erneuter Aufruf versucht das Fehlende", w.text, "Parallelstellen");
  has("nach einem Teilausfall: der Neustart bleibt nötig", w.text, "erst nach einem Neustart");
  await s.ende();
  const alt = reste(db).filter((n) => n.startsWith("bible.db.beschaedigt-"));
  eq("beschädigte Datei: liegt umbenannt daneben", alt.length, 1);
  check(
    "beschädigte Datei: unverändert aufgehoben",
    alt.length === 1 && readFileSync(join(dirname(db), alt[0]!)).equals(muell)
  );

  // Ohne Leserecht kann die Datei gesund sein: nicht anfassen. Als root gilt
  // das Recht nicht, dort lässt sich der Fall nicht herstellen.
  if (process.getuid?.() !== 0) {
    const zu = platz("unlesbar", voll);
    chmodSync(zu, 0o000);
    const u = starteServer(zu);
    has("unlesbare Datei: nennt die Zugriffsrechte", (await u.ruf("bible_lookup", JOH316)).text, "Zugriffsrechte");
    const ab = await u.ruf("bible_setup", { bestaetigung: true });
    eq("unlesbare Datei: bible_setup lehnt ab", ab.isError, true);
    await u.ende();
    const kommando = await setupKommando(zu);
    eq("--setup auf einer unlesbaren Datei: endet mit 1", kommando.code, 1);
    has("--setup auf einer unlesbaren Datei: nennt den Pfad", kommando.aus, `(Zugriffsrechte prüfen). (${zu})`);
    chmodSync(zu, 0o600);
    eq("unlesbare Datei: nichts umbenannt", reste(zu).join(), "");
    check("unlesbare Datei: unverändert", readFileSync(zu).equals(readFileSync(voll)));
  }

  // Eine einzelne kaputte Tabelle, die der Start liest, beendet ihn nicht.
  const teil = platz("teilschaden", voll);
  const seite = zahl(teil, "SELECT rootpage AS n FROM sqlite_master WHERE name = 'provenance'");
  const groesse = zahl(teil, "SELECT page_size AS n FROM pragma_page_size");
  const fd = openSync(teil, "r+");
  writeSync(fd, Buffer.alloc(groesse), 0, groesse, (seite - 1) * groesse);
  closeSync(fd);
  const t = starteServer(teil);
  has("kaputte Tabelle beim Start: der Server antwortet", (await t.ruf("bible_lookup", JOH316)).text, "ist beschädigt");
  await t.ende();
}

// --- 6. Ein Schaden im laufenden HTTP-Betrieb ---------------------------------
async function schadenImBetrieb(voll: string): Promise<void> {
  const db = platz("betrieb", voll);
  const port = 8946;
  const p = Bun.spawn(["bun", "run", resolve(WURZEL, "src/server.ts")], {
    stdout: "ignore",
    stderr: "pipe",
    env: umgebung(db, "", { MCP_HTTP_PORT: String(port) }),
  });
  GESTARTET.add(p);
  let protokoll = "";
  const gelesen = (async () => {
    const dec = new TextDecoder();
    for await (const stueck of p.stderr) protokoll += dec.decode(stueck, { stream: true });
  })();
  // Auf die eigene Startzeile und nicht auf den Port: Dort könnte ein fremder
  // Server antworten.
  for (let i = 0; i < 200 && !protokoll.includes("running on") && p.exitCode === null; i++) await Bun.sleep(100);
  has("Server für den Schaden im Betrieb: ist gestartet", protokoll, "running on");
  const health = () => fetch(`http://127.0.0.1:${port}/health`).then((r) => r.status);
  eq("/health vor dem Schaden: 200", await health(), 200);
  // Ein zweiter Server für die Ressourcen: Je Prozess und Code steht nur eine
  // Zeile im Protokoll, und die schriebe hier schon der Werkzeugaufruf.
  const ressourcen = starteServer(db);
  await ressourcen.lies("bible://buecher");
  zerstoere(db, 8192);
  const vers = await ressourcen.lies("bible://vers/MB/Johannes/3/16");
  check("Schaden im Betrieb: die Ressource meldet einen Fehler", vers["error"] !== undefined, JSON.stringify(vers).slice(0, 200));
  has(
    "Schaden im Betrieb: auch die Ressource steht im Protokoll",
    await ressourcen.ende(),
    "Fehler beim Zugriff auf die Datenbank: SQLITE_"
  );
  const rufe = (methode: string, params: Json) =>
    fetch(`http://127.0.0.1:${port}/mcp`, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: methode, params }),
    }).then((r) => r.text());
  // Eine Stelle, die noch nicht im Seiten-Cache liegt.
  const lookup = { name: "bible_search", arguments: { query: "Platzhalter", translation: "MB" } };
  has("Schaden im Betrieb: der Aufrufer bekommt einen Fehler", await rufe("tools/call", lookup), "-32603");
  await rufe("tools/call", lookup);
  await rufe("resources/read", { uri: "bible://vers/MB/Johannes/3/16" });
  // Die Probe wandert durch die Kapitel und trifft eine Seite, die nicht im
  // Cache liegt, spätestens nach den Versen, die sich eine Seite teilen.
  let status = 200;
  for (let i = 0; i < 12 && status === 200; i++) status = await health();
  eq("/health nach dem Schaden: 503 binnen zwölf Proben", status, 503);
  p.kill();
  await p.exited;
  await gelesen;
  const zeilen = protokoll.split("\n").filter((z) => z.startsWith("Fehler beim Zugriff auf die Datenbank:"));
  check("Schaden im Betrieb: steht im Protokoll", zeilen.length > 0, protokoll.slice(0, 300));
  eq("Schaden im Betrieb: je Code eine Zeile", new Set(zeilen).size, zeilen.length);
  check("Schaden im Betrieb: nur der Code", zeilen.every((z) => /: SQLITE_[A-Z_]+$/.test(z)), zeilen.join(" | "));
  lacks("Schaden im Betrieb: kein Suchausdruck im Protokoll", protokoll, "Platzhalter");
}

try {
  const voll = await vollstaendig();
  atomar();
  // Allein: Die übrigen Fälle kopieren Datenbanken und halten dabei die Uhr an.
  await abholen();
  await Promise.all([bezeugung(voll), ohneQuerverweise(voll), unvollstaendig(voll), setup(), setupUeberKommandozeile(), luecken(voll), nachladenOhneUebersetzung(voll), rueckgabewerte(), korrekturen(), beschaedigt(voll), schadenImBetrieb(voll)]);
} finally {
  for (const p of GESTARTET) p.kill();
  rmSync(ARBEIT, { recursive: true, force: true });
}
// Mindestzahl wie in test-golden.ts. Als root entfallen die sechs Prüfungen zur
// unlesbaren Datei. Gemessen 25.12.2026, beim Ergänzen mitziehen.
abschluss(process.getuid?.() === 0 ? 165 : 171);
