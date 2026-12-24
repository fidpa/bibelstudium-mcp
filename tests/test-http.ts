/**
 * Regressionsprüfung des HTTP-Transports.
 *
 * Ergänzt `test-golden.ts`, das ausschließlich über stdio spricht und damit
 * alles prüft, was der Server *sagt*, aber nichts davon, wie er *antwortet*:
 * Statuscodes je Methode, `Allow`-Werte, Origin, die Kopfzeilen der
 * Vorabanfrage. Genau dort saßen am 03.08.2026 zwei Fehler, von denen einer
 * (GET mit 200 statt 405) rund 40 000 Anfragen am Tag erzeugte, weil ein
 * Client die Antwort als eröffneten Strom las und im Sekundentakt neu verband.
 *
 * Abgrenzung zum Guard in `.github/workflows/lint.yml`: Der prüft, dass
 * `bible_setup` im HTTP-Modus weder gelistet noch aufrufbar ist. Diese Datei
 * prüft das Transportverhalten und überschneidet sich damit nicht.
 *
 * **Datenunabhängig, also CI-tauglich.** Geprüft wird der Transport, nicht der
 * Inhalt; der einzige datenabhängige Punkt ist `/health`, und dort lautet die
 * Zusicherung „200 oder 503, Rumpf ist JSON mit Feld `status`". Anders als
 * `bun run test` braucht diese Datei deshalb keine gebaute Datenbank:
 *
 *   bun run test:http
 *
 * Zwei Fallstricke, beide bezahlt:
 *
 * - `curl -X HEAD` ohne `-I` wartet auf einen Rumpf, den es bei HEAD nie gibt,
 *   und läuft in den Timeout. Das sieht wie ein hängender Server aus und ist
 *   keiner. Hier wird mit `fetch` gemessen, wo das nicht auftritt; wer einen
 *   Fall von Hand nachstellt, sollte es wissen.
 * - `protocolSightings` in `server.ts` ist auf 20 gedeckelt. Prüfungen mit
 *   erfundenen Protokollrevisionen sind im selben Prozess deshalb nicht
 *   beliebig wiederholbar. Die wenigen hier bleiben weit darunter.
 */
import { networkInterfaces } from "node:os";
import { resolve, dirname } from "node:path";
// Geteilt mit den Golden-Tests. Der Kern hängt an nichts weiter: Diese Datei
// bleibt datenunabhängig und damit die einzige, die auch in der CI laufen kann.
import { abschluss, check, eq, has, lacks } from "./lib/zusicherungen.ts";
// Die Namensliste, unter der die Zähler geführt werden. Aus `metriken.ts` und
// nicht aus `server.ts`: Letzteres startet beim Import einen Server.
import { WERKZEUG_NAMEN } from "../src/metriken.ts";

const SERVER = resolve(dirname(import.meta.dirname), "src/server.ts");

/**
 * Bewusst nicht 8931: Diesen Port belegen der Dienst und der CI-Guard. Läuft
 * dort etwas, scheitert `Bun.serve` mit EADDRINUSE, und ein Test, der lediglich
 * auf eine Antwort pollt, bekäme sie vom fremden Prozess und prüfte das falsche
 * Programm. Deshalb wird unten auch nicht gepollt, sondern auf die Startzeile
 * dieses Prozesses gewartet.
 */
const PORT = 8939;
const BASE = `http://127.0.0.1:${PORT}`;

const JSON_HEADERS = {
  "content-type": "application/json",
  accept: "application/json, text/event-stream",
};

// --- Serverstart ------------------------------------------------------------

/** `stderr()` liefert, was der Server bis zu diesem Augenblick geschrieben hat. */
type Server = { proc: Bun.Subprocess; stop: () => void; stderr: () => string };

// `protocolSightings` und der Deckel liegen in `src/transport.ts` (bis zum
// 23.08.2026 in `server.ts`).
/**
 * Startet einen frischen Server und kehrt erst zurück, wenn **dieser** Prozess
 * seine Startzeile geschrieben hat.
 *
 * Auf stderr zu warten statt auf `/health` zu pollen, unterscheidet den eigenen
 * Prozess von einem fremden auf demselben Port und meldet einen Startfehler mit
 * dem Wortlaut des Servers, statt ihn als Zeitüberschreitung zu verkleiden.
 *
 * `env` wird vollständig gesetzt und nicht geerbt: Ein `MCP_HTTP_ALLOWED_ORIGINS`
 * oder `MCP_HTTP_HOST` aus der Arbeitsumgebung würde sonst genau die
 * Origin-Prüfungen unten kippen, und seit dem 03.08.2026 steht diese Variable
 * im Betrieb gesetzt.
 */
async function start(extraEnv: Record<string, string> = {}): Promise<Server> {
  const proc = Bun.spawn(["bun", "run", SERVER], {
    stdin: "ignore",
    stdout: "pipe",
    stderr: "pipe",
    env: {
      PATH: process.env["PATH"] ?? "",
      HOME: process.env["HOME"] ?? "",
      MCP_HTTP_PORT: String(PORT),
      // Durchgereicht, damit sich die Lage ohne Datenbank auch dort herstellen
      // lässt, wo eine daliegt: `BIBLE_DB_PATH=/gibt/es/nicht bun run test:http`.
      // Ohne diese Zeile startete der Server mit leerer Umgebung und fand die
      // Datenbank des Arbeitsbaums; ein Fehlereinbau an der Sperre ohne
      // Datenbank blieb lokal grün und wäre erst in der CI rot geworden
      // (gemessen 17.11.2026).
      ...(process.env["BIBLE_DB_PATH"] !== undefined
        ? { BIBLE_DB_PATH: process.env["BIBLE_DB_PATH"] }
        : {}),
      ...extraEnv,
    },
  });
  const stop = () => {
    try {
      proc.kill();
    } catch {
      // Schon beendet. Kein Grund, den Testlauf daran scheitern zu lassen.
    }
  };

  const reader = proc.stderr.getReader();
  const decoder = new TextDecoder();
  let seen = "";
  const deadline = Date.now() + 20_000;

  while (Date.now() < deadline) {
    const { value, done } = await reader.read();
    if (done) break;
    seen += decoder.decode(value, { stream: true });
    if (seen.includes("running on")) {
      // Den Rest von stderr laufen lassen, sonst blockiert der Server, sobald
      // die Puffer volllaufen.
      void (async () => {
        try {
          while (true) {
            const { value: v, done: d } = await reader.read();
            if (d) break;
            seen += decoder.decode(v, { stream: true });
          }
        } catch {
          // Prozess beendet, nichts weiter zu tun.
        }
      })();
      return { proc, stop, stderr: () => seen };
    }
  }

  stop();
  throw new Error(
    `Server startete nicht auf Port ${PORT}. Ausgabe war:\n${seen.trim() || "(nichts)"}`
  );
}

type Probe = {
  status: number;
  allow: string | null;
  corsMethods: string | null;
  contentType: string | null;
  corsOrigin: string | null;
  vary: string | null;
  cacheControl: string | null;
  corsHeaders: string | null;
  body: string;
};

/**
 * Jede Antwort wird vollständig gelesen. POST antwortet als `text/event-stream`;
 * ein ungelesener Rumpf hielte die Verbindung offen, und der Testprozess endete
 * erst mit dem `idleTimeout` von 120 Sekunden.
 */
async function probe(path: string, init: RequestInit = {}, basis = BASE): Promise<Probe> {
  const res = await fetch(`${basis}${path}`, init);
  const body = await res.text();
  return {
    status: res.status,
    allow: res.headers.get("allow"),
    corsMethods: res.headers.get("access-control-allow-methods"),
    contentType: res.headers.get("content-type"),
    corsOrigin: res.headers.get("access-control-allow-origin"),
    vary: res.headers.get("vary"),
    cacheControl: res.headers.get("cache-control"),
    corsHeaders: res.headers.get("access-control-allow-headers"),
    body,
  };
}

// --- Lauf 1: Voreinstellung, keine erlaubten Herkünfte -----------------------

const server = await start();

try {
  console.log("Methoden auf /mcp");
  {
    const post = await probe("/mcp", {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
    });
    eq("POST /mcp: 200", post.status, 200);
    eq("POST /mcp: nennt die Methoden des Pfads", post.corsMethods, "POST, OPTIONS");
    // Der Inhaltstyp und der Rumpf, nicht nur die 200. Bis zum 06.08.2026 war
    // der Statuscode die ganze Aussage dieser Datei über `/mcp`: Eine 200, die
    // einen JSON-RPC-Fehler oder gar nichts trägt, bestand jede Prüfung hier.
    eq("POST /mcp: antwortet als Ereignisstrom", post.contentType, "text/event-stream");
    has("POST /mcp: Rumpf ist ein SSE-Ereignis", post.body, "event: message");
    has("POST /mcp: Rumpf trägt ein Ergebnis", post.body, '"result"');
    lacks("POST /mcp: Rumpf trägt keinen Fehler", post.body, '"error"');
    has("POST /mcp: die Werkzeugliste steht darin", post.body, '"name":"bible_lookup"');
    // Der Endpunkt ist öffentlich und authlos, aber schreibende Werkzeuge gibt
    // es dort nicht. Die Liste ist kein Schutz, sie ist die Zusage.
    lacks("POST /mcp: bible_setup wird nicht angeboten", post.body, "bible_setup");

    // Der Wert von `Allow`, nicht nur der Statuscode. Vor dem 03.08.2026 kam
    // die 405 für diese fünf Methoden aus dem SDK und trug dessen eigene Liste
    // `GET, POST, DELETE`, also die Auskunft eines anderen Servers als dieser.
    for (const method of ["GET", "HEAD", "PUT", "PATCH", "DELETE"]) {
      const r = await probe("/mcp", { method });
      eq(`${method} /mcp: 405`, r.status, 405);
      eq(`${method} /mcp: Allow`, r.allow, "POST, OPTIONS");
    }
  }

  console.log("Vorschriften der Spezifikation");
  {
    const note = await probe("/mcp", {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }),
    });
    eq("Benachrichtigung: 202", note.status, 202);
    eq("Benachrichtigung: ohne Rumpf", note.body, "");

    const noAccept = await probe("/mcp", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
    });
    eq("POST ohne Accept: 406", noAccept.status, 406);

    // Mit `tools/list`, nicht mit `initialize`: Das SDK prüft die Kopfzeile nur
    // ausserhalb der Initialisierung (`if (!isInitializationRequest)`), ein
    // `initialize` mit unbekannter Revision ergäbe also kein 400 und der Fall
    // wäre stillschweigend ungeprüft.
    const badVersion = await probe("/mcp", {
      method: "POST",
      headers: { ...JSON_HEADERS, "mcp-protocol-version": "1999-01-01" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
    });
    eq("unbekannte Protokollrevision: 400", badVersion.status, 400);

    const goodVersion = await probe("/mcp", {
      method: "POST",
      headers: { ...JSON_HEADERS, "mcp-protocol-version": "2025-06-18" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
    });
    eq("bekannte Protokollrevision: 200", goodVersion.status, 200);

    // Sammelanfragen: Die Grenze gilt der Zahl der Nachrichten, nicht der Form.
    const sammel = (n: number) =>
      probe("/mcp", {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify(Array.from({ length: n }, (_, id) => ({ jsonrpc: "2.0", id, method: "ping" }))),
      });
    eq("Sammelanfrage mit zehn Nachrichten: 200", (await sammel(10)).status, 200);
    const elf = await sammel(11);
    eq("Sammelanfrage mit elf Nachrichten: 400", elf.status, 400);
    has("Sammelanfrage mit elf Nachrichten: nennt die Grenze", elf.body, "at most 10 messages per batch, got 11");

    // Beide Kopfzeilen korrekt, sonst greift die Accept-Prüfung (406) oder die
    // des Inhaltstyps (415) vorher und der Parser wird nie erreicht.
    const badJson = await probe("/mcp", {
      method: "POST",
      headers: JSON_HEADERS,
      body: "{kaputt",
    });
    eq("fehlerhaftes JSON: 400", badJson.status, 400);
  }

  console.log("Origin-Pruefung");
  {
    const fremd = { origin: "https://boese.example" };

    const mcp = await probe("/mcp", {
      method: "POST",
      headers: { ...JSON_HEADERS, ...fremd },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
    });
    eq("fremder Origin auf /mcp: 403", mcp.status, 403);
    // Ohne CORS-Freigabe: Mit `access-control-allow-origin: *` auf der 403
    // konnte eine fremde Seite die Abweisung lesen und daran erkennen, dass
    // hier ein Server läuft (bis 02.09.2026).
    eq("fremder Origin: die 403 trägt keine CORS-Freigabe", mcp.corsOrigin, null);
    // Aber `vary` und `no-store`: Gerade die vom Origin abhängige Antwort muss
    // es dem Zwischenspeicher sagen, sonst bekäme der nächste Aufrufer ohne
    // Origin die gespeicherte 403 (bis 02.09.2026 fehlten beide auf der 403).
    has("fremder Origin: die 403 nennt origin in vary", mcp.vary ?? "", "origin");
    eq("fremder Origin: die 403 ist no-store", mcp.cacheControl, "no-store");

    // Der Befund vom 03.08.2026: Diese Prüfung lag hinter /health, der Pfad war
    // also für jede Webseite abfragbar.
    const health = await probe("/health", { headers: fremd });
    eq("fremder Origin auf /health: 403", health.status, 403);

    const fremdpfad = await probe("/", { headers: fremd });
    eq("fremder Origin auf unbekanntem Pfad: 403", fremdpfad.status, 403);

    const vorab = await probe("/mcp", { method: "OPTIONS", headers: fremd });
    eq("fremder Origin bei der Vorabanfrage: 403", vorab.status, 403);
    check(
      "abgewiesene Antwort nennt keine Methodenliste",
      vorab.corsMethods === null,
      `war ${JSON.stringify(vorab.corsMethods)}`
    );

    const ohne = await probe("/mcp", {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
    });
    eq("ohne Origin: Durchlass", ohne.status, 200);
  }

  console.log("Vorabanfrage");
  {
    const mcp = await probe("/mcp", { method: "OPTIONS" });
    eq("OPTIONS /mcp: 204", mcp.status, 204);
    eq("OPTIONS /mcp: Methoden", mcp.corsMethods, "POST, OPTIONS");

    const health = await probe("/health", { method: "OPTIONS" });
    eq("OPTIONS /health: 204", health.status, 204);
    eq("OPTIONS /health: Methoden", health.corsMethods, "GET, HEAD, OPTIONS");

    // Vor dem 03.08.2026 wurde jede Adresse mit 204 samt Methodenliste
    // beantwortet, auch eine, die anschliessend 404 lieferte.
    const unbekannt = await probe("/gibtesnicht", { method: "OPTIONS" });
    eq("OPTIONS auf unbekanntem Pfad: 404", unbekannt.status, 404);
  }

  console.log("Zustandsauskunft");
  {
    const get = await probe("/health");
    check(
      "GET /health: 200 oder 503",
      get.status === 200 || get.status === 503,
      `war ${get.status}`
    );
    const parsed: unknown = JSON.parse(get.body);
    check(
      "GET /health: Rumpf nennt einen Status",
      typeof parsed === "object" && parsed !== null && "status" in parsed,
      get.body.slice(0, 120)
    );
    eq("GET /health: Methoden", get.corsMethods, "GET, HEAD, OPTIONS");
    eq("GET /health: Inhaltstyp", get.contentType, "application/json");

    // Die Werte aus CORS_HEADERS, zeichengleich. Sie stehen an genau einer
    // Stelle im Server und gelten für jede Antwort; ungeprüft war bisher jeder
    // einzelne von ihnen. Ein verlorenes `accept` in der Kopfzeilenliste
    // brächte jeden Browser-Client zu Fall, und zwar erst beim Nutzer.
    eq("GET /health: erlaubte Herkunft", get.corsOrigin, "*");
    eq(
      "GET /health: erlaubte Kopfzeilen",
      get.corsHeaders,
      "content-type, accept, mcp-session-id, mcp-protocol-version, last-event-id"
    );

    const head = await probe("/health", { method: "HEAD" });
    eq("HEAD /health: gleicher Status wie GET", head.status, get.status);
    // HEAD ist GET ohne Rumpf. Geprüft war bisher nur der Status, und ein
    // mitgeschickter Rumpf verletzte die Spezifikation, ohne aufzufallen.
    eq("HEAD /health: ohne Rumpf", head.body, "");

    // Bis zum 03.08.2026 beantwortete die Zustandsauskunft jede Methode mit
    // 200, ein DELETE eingeschlossen.
    for (const method of ["POST", "DELETE", "PUT"]) {
      const r = await probe("/health", { method });
      eq(`${method} /health: 405`, r.status, 405);
      eq(`${method} /health: Allow`, r.allow, "GET, HEAD, OPTIONS");
    }
  }

  console.log("Unbekannte Pfade");
  {
    for (const path of ["/", "/mcp/", "/MCP", "/.well-known/oauth-authorization-server", "/metrics"]) {
      const r = await probe(path);
      eq(`GET ${path}: 404`, r.status, 404);
    }
  }
} finally {
  server.stop();
}

// --- Lauf 2: mit ausdrücklich erlaubter Herkunft -----------------------------

// Eigener Prozess, weil die erlaubten Herkünfte beim Start gelesen werden.
// Prüft die andere Richtung derselben Weiche: Ohne diesen Lauf wäre allein
// belegt, dass die Prüfung ablehnt, nicht dass sie jemanden durchlässt.
const erlaubt = "https://erlaubt.example";
const server2 = await start({ MCP_HTTP_ALLOWED_ORIGINS: erlaubt });

try {
  console.log("Erlaubte Herkunft");
  {
    const r = await probe("/mcp", {
      method: "POST",
      headers: { ...JSON_HEADERS, origin: erlaubt },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
    });
    eq("erlaubter Origin auf /mcp: Durchlass", r.status, 200);

    const health = await probe("/health", { headers: { origin: erlaubt } });
    check(
      "erlaubter Origin auf /health: Durchlass",
      health.status === 200 || health.status === 503,
      `war ${health.status}`
    );

    const fremd = await probe("/mcp", {
      method: "POST",
      headers: { ...JSON_HEADERS, origin: "https://boese.example" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
    });
    eq("fremder Origin bleibt abgewiesen: 403", fremd.status, 403);
  }
} finally {
  server2.stop();
}

// --- Lauf 3: der Metrik-Endpunkt ---------------------------------------------

/**
 * Warum ein eigener Lauf und ein eigener Port.
 *
 * Der Zähler-Endpunkt entsteht nur mit gesetztem `MCP_METRICS_PORT`, und die
 * eigentliche Zusage ist nicht, dass es ihn gibt, sondern **wo es ihn nicht
 * gibt**: Wo ein Tunnel einen ganzen Hostnamen auf den MCP-Port leitet, wäre
 * ein `/metrics` an jenem Port öffentlich. Die 404 dort steht schon in
 * „Unbekannte Pfade" oben, aber ohne laufenden Zähler-Listener beweist sie
 * nichts über den Fall, um den es geht.
 *
 * Eigener Port aus demselben Grund wie 8939 oben: Der Server schaltet
 * `reusePort` ab, ein anderweitig belegter Port ergäbe hier also gar keinen
 * Listener, und die Prüfungen fielen mit einer Meldung aus, die auf den
 * falschen Punkt zeigt.
 */
const METRIK_PORT = 9469;
const METRIK_BASIS = `http://127.0.0.1:${METRIK_PORT}`;
// Vor dem Start genommen, damit die Prüfung der gemeldeten Startzeit unten eine
// echte untere Schranke hat: Dieser Prozess wird danach geboren, seine Startzeit
// muss also größer sein. Eine Zahl aus der Bauzeit oder aus dem Import dieser
// Datei fiele damit durch.
const VOR_SERVER3 = Date.now() / 1000;
const server3 = await start({ MCP_METRICS_PORT: String(METRIK_PORT) });

try {
  console.log("Metrik-Endpunkt");
  {
    const fremd = await probe("/metrics");
    eq("/metrics am MCP-Port: 404, auch mit laufendem Zähler", fremd.status, 404);

    const m = await probe("/metrics", {}, METRIK_BASIS);
    eq("GET /metrics: 200", m.status, 200);
    has("GET /metrics: Textformat", m.contentType ?? "", "text/plain");
    has("GET /metrics: Werkzeugzähler", m.body, "bibelstudium_mcp_werkzeug_aufrufe_total");
    has("GET /metrics: Fehlerklassenzähler", m.body, "bibelstudium_mcp_werkzeug_fehler_total");
    has(
      "GET /metrics: Ausgang leer steht in Grundstellung",
      m.body,
      'bibelstudium_mcp_werkzeug_aufrufe_total{werkzeug="bible_search",ergebnis="leer"} 0'
    );
    has("GET /metrics: Promptzähler", m.body, "bibelstudium_mcp_prompt_aufrufe_total");
    has("GET /metrics: Ressourcenzähler", m.body, "bibelstudium_mcp_ressource_aufrufe_total");

    // Weder Bibelstelle noch Suchbegriff noch URI: Was hier auftauchte, wäre
    // Abfrageinhalt, und den hält dieser Server nirgends fest.
    lacks("GET /metrics: keine Ressourcen-URI", m.body, "bible://");
    lacks("GET /metrics: keine lokalen Pfade", m.body, "/home/");

    // Die Gegenrichtung: Jeder registrierte Name muss dastehen. Ohne diese
    // Prüfung bliebe ein neues Werkzeug ohne Zähler unbemerkt.
    for (const name of WERKZEUG_NAMEN) {
      has(`GET /metrics: Zähler für ${name}`, m.body, `werkzeug="${name}"`);
    }
    has("GET /metrics: Auffangzähler", m.body, 'werkzeug="unbekannt"');

    // Die beiden Prozessangaben. Geprüft wird der Wert, nicht bloß die Zeile:
    // Millisekunden statt Sekunden, die Bauzeit oder der Importzeitpunkt ergäben
    // ebenfalls eine Zahl, und die Kachel im Dashboard zeigte dann eine Dauer,
    // nur die falsche.
    const startZeile = m.body.match(/^bibelstudium_mcp_prozess_start_zeit_sekunden (\S+)$/m);
    check("GET /metrics: Startzeit vorhanden", startZeile !== null);
    const start = Number(startZeile?.[1]);
    check("Startzeit liegt nach dem Beginn dieses Laufs", start >= VOR_SERVER3);
    check("Startzeit liegt nicht in der Zukunft", start <= Date.now() / 1000);
    check(
      "GET /metrics: Version in Semver-Form",
      /^bibelstudium_mcp_prozess_info\{version="\d+\.\d+\.\d+"\} 1$/m.test(m.body)
    );

    // Dass die Zähler dastehen, sagt nichts darüber, dass sie zählen. Deshalb
    // wird hier wirklich aufgerufen und die Summe davor mit der danach
    // verglichen.
    //
    // Gemessen wird über die Summe je Werkzeug, nicht über ein einzelnes
    // Ergebnis-Label: Ob ein Aufruf als `ok` oder als `fehler` endet, hängt
    // daran, ob eine Datenbank daliegt, und diese Datei bleibt datenunabhängig.
    // Ein unbekannter Werkzeugname endet aus demselben Grund einmal als
    // `abgewiesen` und einmal als `fehler`, landet aber immer unter `unbekannt`.
    //
    // Die Fehlerfamilie bleibt aus der Summe heraus: Sie trägt dasselbe
    // `werkzeug`-Label, und ein Aufruf, der an der Sperre ohne Datenbank endet,
    // zählte sonst zweimal (einmal als `fehler`, einmal mit seiner Klasse). Mit
    // Datenbank fiele das nicht auf, in der CI wäre jede Summe um eins zu hoch.
    const summe = (text: string, label: string): number =>
      text
        .split("\n")
        .filter(
          (z) =>
            z.startsWith("bibelstudium_mcp_") &&
            !z.startsWith("bibelstudium_mcp_werkzeug_fehler_total") &&
            z.includes(label)
        )
        .reduce((acc, z) => acc + Number(z.slice(z.lastIndexOf(" ") + 1)), 0);

    const vorher = m.body;
    await probe("/mcp", {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { name: "bible_lookup", arguments: { book: "Johannes", chapter: 3, verses: "16" } },
      }),
    });
    await probe("/mcp", {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 2,
        method: "tools/call",
        params: { name: "bible_gibtsnicht", arguments: {} },
      }),
    });
    await probe("/mcp", {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 3,
        method: "prompts/get",
        params: { name: "word-study", arguments: { word: "agape" } },
      }),
    });
    const nachher = (await probe("/metrics", {}, METRIK_BASIS)).body;

    eq(
      "Werkzeugaufruf wird gezählt",
      summe(nachher, 'werkzeug="bible_lookup"') - summe(vorher, 'werkzeug="bible_lookup"'),
      1
    );
    eq(
      "unbekanntes Werkzeug landet im Auffangzähler",
      summe(nachher, 'werkzeug="unbekannt"') - summe(vorher, 'werkzeug="unbekannt"'),
      1
    );
    eq(
      "Prompt-Abruf wird gezählt",
      summe(nachher, 'prompt="word-study"') - summe(vorher, 'prompt="word-study"'),
      1
    );
    eq(
      "ein fremder Werkzeugname legt keine eigene Zeitreihe an",
      nachher.includes("bible_gibtsnicht"),
      false
    );

    // Die beiden Ausgänge, die sich ohne Wissen über den Datenbestand festnageln
    // lassen, und damit die einzige Stelle, an der die Einordnung selbst geprüft
    // wird und nicht nur die Summe: `bible_server_info` steht vor der Sperre und
    // antwortet immer, ein `bible_lookup` ohne Argumente endet immer mit
    // `isError` (mit Datenbank an der fehlenden Buchangabe, ohne sie an der
    // Sperre davor).
    const zaehle = (text: string, zeile: string): number => {
      const treffer = text.split("\n").find((z) => z.startsWith(zeile + " "));
      return treffer === undefined ? -1 : Number(treffer.slice(treffer.lastIndexOf(" ") + 1));
    };
    await probe("/mcp", {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 4,
        method: "tools/call",
        params: { name: "bible_server_info", arguments: {} },
      }),
    });
    await probe("/mcp", {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 5,
        method: "tools/call",
        params: { name: "bible_compare", arguments: {} },
      }),
    });
    const zuletzt = (await probe("/metrics", {}, METRIK_BASIS)).body;
    eq(
      "geglückter Aufruf zählt als ok",
      zaehle(
        zuletzt,
        'bibelstudium_mcp_werkzeug_aufrufe_total{werkzeug="bible_server_info",ergebnis="ok"}'
      ),
      1
    );
    eq(
      "Werkzeugfehler zählt als fehler",
      zaehle(
        zuletzt,
        'bibelstudium_mcp_werkzeug_aufrufe_total{werkzeug="bible_compare",ergebnis="fehler"}'
      ),
      1
    );
    // Die Klasse desselben Fehlers. Welche es ist, hängt an der Datenbank: Mit
    // ihr scheitert der Aufruf an der fehlenden Buchangabe (`eingabe`), ohne sie
    // an der Sperre davor (`bestand`). Datenunabhängig steht fest, dass genau
    // eine der beiden gezählt wurde und keine andere; ohne Datenbank, also in
    // der CI, ist das die einzige Stelle, an der die Klasse der Sperre geprüft
    // wird.
    const klasse = (k: string): number =>
      zaehle(zuletzt, `bibelstudium_mcp_werkzeug_fehler_total{werkzeug="bible_compare",klasse="${k}"}`);
    eq("Fehlerklasse: genau eine von eingabe und bestand", klasse("eingabe") + klasse("bestand"), 1);
    eq(
      "Fehlerklasse: keine andere Klasse gezählt",
      klasse("buch") + klasse("stelle") + klasse("ausgabe") + klasse("betrieb"),
      0
    );

    const gepostet = await probe("/metrics", { method: "POST" }, METRIK_BASIS);
    eq("POST /metrics: 405", gepostet.status, 405);
    eq("POST /metrics: Allow", gepostet.allow, "GET, HEAD");

    const anderer = await probe("/health", {}, METRIK_BASIS);
    eq("Metrikport kennt nur /metrics", anderer.status, 404);
  }
} finally {
  server3.stop();
}

// --- Schlussbilanz bei SIGTERM ----------------------------------------------

/**
 * Der Prozess schreibt beim Beenden eine Bilanzzeile und **endet dann auch**.
 *
 * Zwei Aussagen in einem Fall, und die zweite ist die wichtigere. Ein
 * registrierter Signalhandler ersetzt in Bun die Standardbeendigung: Ohne ein
 * ausdrückliches `process.exit` liefe der Prozess nach `SIGTERM` weiter, und
 * jeder folgende Lauf dieser Datei fände Port 8939 belegt. Der Ausfall zeigte
 * sich dann nicht hier, sondern beim übernächsten Aufruf, und sähe aus wie ein
 * fremder Prozess auf dem Port.
 *
 * Eigener Start statt `start()`: Dieser Fall braucht das vollständige stderr,
 * während der gemeinsame Helfer es nach der Startzeile ins Leere laufen lässt,
 * damit die Puffer nicht volllaufen. Eigener Port aus demselben Grund, aus dem
 * es überhaupt 8939 statt 8931 ist.
 */
{
  const BILANZ_PORT = 8942;
  const proc = Bun.spawn(["bun", "run", SERVER], {
    stdin: "ignore",
    stdout: "pipe",
    stderr: "pipe",
    env: {
      PATH: process.env["PATH"] ?? "",
      HOME: process.env["HOME"] ?? "",
      MCP_HTTP_PORT: String(BILANZ_PORT),
    },
  });
  // Auf die Startzeile im stderr warten, nicht auf `/health` pollen. Der Grund
  // ist derselbe wie bei `start()` oben, und er ist hier gemessen worden: Lag
  // ein Prozess eines früheren Laufs auf diesem Port, antwortete **der** auf
  // `/health`, der eigene Prozess starb still, und dieser Fall wurde grün,
  // obwohl er nichts geprüft hatte (23.08.2026).
  const leser = proc.stderr.getReader();
  const decoder = new TextDecoder();
  let ausgabe = "";
  const frist = Date.now() + 20_000;
  let bereit = false;
  while (Date.now() < frist) {
    const { value, done } = await leser.read();
    if (done) break;
    ausgabe += decoder.decode(value, { stream: true });
    if (ausgabe.includes("running on")) {
      bereit = true;
      break;
    }
  }
  check("Bilanz-Server ist gestartet", bereit, ausgabe.trim() || "(nichts auf stderr)");

  // Den Rest erst nach dem Signal einsammeln: Der Strom endet mit dem Prozess.
  const stderrGelesen = (async () => {
    try {
      while (true) {
        const { value, done } = await leser.read();
        if (done) break;
        ausgabe += decoder.decode(value, { stream: true });
      }
    } catch {
      // Prozess beendet, nichts weiter zu tun.
    }
    return ausgabe;
  })();

  // Ein echter Werkzeugaufruf, damit die Bilanz eine Zahl trägt und nicht nur
  // ihre eigene Form beweist.
  const antwort = await fetch(`http://127.0.0.1:${BILANZ_PORT}/mcp`, {
    method: "POST",
    headers: JSON_HEADERS,
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: { name: "bible_server_info", arguments: {} },
    }),
  });
  await antwort.text();
  // Und einer, der scheitert: Die Bilanz nennt auch einen einzelnen Fehler mit
  // seiner Klasse. Mit Datenbank ist das `eingabe`, ohne sie `bestand`.
  await fetch(`http://127.0.0.1:${BILANZ_PORT}/mcp`, {
    method: "POST",
    headers: JSON_HEADERS,
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 2,
      method: "tools/call",
      params: { name: "bible_lookup", arguments: { chapter: 3 } },
    }),
  }).then((r) => r.text());

  proc.kill("SIGTERM");
  const beendet = await Promise.race([
    proc.exited.then(() => true),
    Bun.sleep(8000).then(() => false),
  ]);
  check("nach SIGTERM endet der Prozess", beendet, "läuft nach 8 s noch");
  if (!beendet) proc.kill("SIGKILL");

  const gesamt = await stderrGelesen;
  has("die Schlussbilanz steht auf stderr", gesamt, "Schlussbilanz (Version ");
  has("die Bilanz nennt den gezählten Aufruf", gesamt, "bible_server_info/ok=1");
  check(
    "die Bilanz nennt einen einzelnen Fehler mit seiner Klasse",
    /fehler:bible_lookup\/(eingabe|bestand)=1/.test(gesamt),
    gesamt.slice(-300)
  );
  lacks("die Bilanz nennt keine Argumente", gesamt, "arguments");
}

// Die Telemetrie liest den Rumpf seit dem 02.09.2026 nicht mehr selbst, sondern
// bekommt ihn vom Aufrufer geparst (ein Parse je Anfrage statt zwei). Dass sie
// dabei nichts verliert, zeigt ein kopfloses `initialize` mit einer noch nicht
// gesehenen alten Revision nach 51 kopflosen Anfragen: Die Zeile muss weiter
// erscheinen. Eigener Prozess mit vollem stderr, `start()` verwirft es.
// Die Host-Weißliste ist ein Opt-in und wird gegen den Wert geprüft, den der
// Client tatsächlich schickt (`127.0.0.1:<port>`): erlaubt heißt 200 oder 503
// (keine Datenbank), fremd heißt 421 ohne CORS-Freigabe. Zwei Prozesse, weil
// eine Liste je Prozess gilt; eigener Port, der Hauptserver läuft noch.
console.log("Host-Weisliste");
{
  const HOST_PORT = 8944;
  const fremd = await start({ MCP_HTTP_PORT: String(HOST_PORT), MCP_HTTP_ALLOWED_HOSTS: `localhost:${HOST_PORT}` });
  try {
    const health = await fetch(`http://127.0.0.1:${HOST_PORT}/health`);
    eq("fremder Host auf /health: 421", health.status, 421);
    eq("fremder Host: keine CORS-Freigabe", health.headers.get("access-control-allow-origin"), null);
    has("fremder Host: die 421 nennt host in vary", health.headers.get("vary") ?? "", "host");
    eq("fremder Host: die 421 ist no-store", health.headers.get("cache-control"), "no-store");
    const mcp = await fetch(`http://127.0.0.1:${HOST_PORT}/mcp`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
    });
    eq("fremder Host auf /mcp: 421", mcp.status, 421);
  } finally {
    fremd.stop();
  }
  await Bun.sleep(300);
  const erlaubt = await start({ MCP_HTTP_PORT: String(HOST_PORT), MCP_HTTP_ALLOWED_HOSTS: `127.0.0.1:${HOST_PORT}` });
  try {
    const health = await fetch(`http://127.0.0.1:${HOST_PORT}/health`);
    check("erlaubter Host: /health antwortet 200 oder 503, nicht 421", health.status === 200 || health.status === 503, String(health.status));
    const mcp = await fetch(`http://127.0.0.1:${HOST_PORT}/mcp`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
    });
    eq("erlaubter Host auf /mcp: 200", mcp.status, 200);
  } finally {
    erlaubt.stop();
  }
}

console.log("Protokoll-Telemetrie ohne Kopfzeile");
{
  const TELEMETRIE_PORT = 8943;
  const proc = Bun.spawn(["bun", "run", SERVER], {
    stdin: "ignore",
    stdout: "pipe",
    stderr: "pipe",
    env: {
      PATH: process.env["PATH"] ?? "",
      HOME: process.env["HOME"] ?? "",
      MCP_HTTP_PORT: String(TELEMETRIE_PORT),
    },
  });
  const leser = proc.stderr.getReader();
  const decoder = new TextDecoder();
  let ausgabe = "";
  const lies = async (bis: (s: string) => boolean, ms: number): Promise<boolean> => {
    const frist = Date.now() + ms;
    while (Date.now() < frist && !bis(ausgabe)) {
      const rest = frist - Date.now();
      const chunk = await Promise.race([
        leser.read(),
        new Promise<"frist">((res) => setTimeout(() => res("frist"), rest).unref()),
      ]);
      if (chunk === "frist" || chunk.done) break;
      ausgabe += decoder.decode(chunk.value, { stream: true });
    }
    return bis(ausgabe);
  };
  check("Telemetrie-Server ist gestartet", await lies((s) => s.includes("running on"), 20_000), ausgabe.trim());
  const post = (body: unknown) =>
    fetch(`http://127.0.0.1:${TELEMETRIE_PORT}/mcp`, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
      body: JSON.stringify(body),
    });
  for (let i = 0; i < 51; i++) await post({ jsonrpc: "2.0", id: i + 1, method: "tools/list" });
  const antwort = await post({
    jsonrpc: "2.0", id: 99, method: "initialize",
    params: { protocolVersion: "2024-11-05", capabilities: {}, clientInfo: { name: "telemetrie", version: "0" } },
  });
  eq("kopfloses initialize wird beantwortet", antwort.status, 200);
  check(
    "kopfloses initialize einer neuen alten Revision wird weiterhin protokolliert",
    await lies((s) => s.includes("MCP-Protokoll: 2024-11-05"), 5_000),
    ausgabe.split("\n").filter((z) => z.includes("MCP-Protokoll")).join(" | ")
  );
  proc.kill();
}

/**
 * Eine Anfrage Byte für Byte, für Kopfzeilen, die `fetch` nicht durchlässt.
 * Liefert den Statuscode, 0 bei verweigerter Verbindung.
 */
async function roh(port: number, zeilen: readonly string[], adresse = "127.0.0.1"): Promise<number> {
  let empfangen = "";
  const fertig = Promise.withResolvers<void>();
  const frist = setTimeout(() => fertig.resolve(), 5_000);
  try {
    await Bun.connect({
      hostname: adresse,
      port,
      socket: {
        open: (s) => void s.write(zeilen.join("\r\n") + "\r\n\r\n"),
        data: (s, d) => {
          empfangen += d.toString();
          s.end();
          fertig.resolve();
        },
        close: () => fertig.resolve(),
        error: () => fertig.resolve(),
      },
    });
    await fertig.promise;
  } catch {
    return 0;
  } finally {
    clearTimeout(frist);
  }
  return Number(/^HTTP\/1\.[01] (\d{3})/.exec(empfangen)?.[1] ?? 0);
}

// Entscheidet auch über die Mindestzahl unten.
const hatIpv6 = Object.values(networkInterfaces()).some((n) => n?.some((a) => a.address === "::1"));

console.log("Bindung und unlesbare Anfragen");
{
  const BIND_PORT = 8945;
  const BIND_METRIK = 9471;
  // Leer gesetzt gilt wie ungesetzt. 127.0.0.2 antwortet nur, wenn an alle
  // Schnittstellen gebunden ist (unter Linux; macOS kennt die Adresse nicht,
  // dort trägt allein die Startzeile).
  const leer = await start({
    MCP_HTTP_PORT: String(BIND_PORT),
    MCP_HTTP_HOST: "",
    MCP_METRICS_PORT: String(BIND_METRIK),
    MCP_METRICS_HOST: "",
    BIBLE_DB_PATH: "/gibt/es/nicht",
  });
  try {
    const get = (pfad: string, host = "Host: x") => [`GET ${pfad} HTTP/1.1`, host, "Connection: close"];
    eq("leeres MCP_HTTP_HOST: von außen nicht erreichbar", await roh(BIND_PORT, get("/health"), "127.0.0.2"), 0);
    eq("leeres MCP_METRICS_HOST: von außen nicht erreichbar", await roh(BIND_METRIK, get("/metrics"), "127.0.0.2"), 0);
    has("leeres MCP_HTTP_HOST: die Startzeile nennt 127.0.0.1", leer.stderr(), `running on http://127.0.0.1:${BIND_PORT}/mcp`);
    has("leeres MCP_METRICS_HOST: ebenso", leer.stderr(), `http://127.0.0.1:${BIND_METRIK}/metrics`);

    // Dieselbe Instanz hat keine Datenbank, und die Überwachung sieht es.
    const health = await fetch(`http://127.0.0.1:${BIND_PORT}/health`);
    eq("/health ohne Datenbank: 503", health.status, 503);
    eq("/health ohne Datenbank: Rumpf sagt fehler", ((await health.json()) as { status: string }).status, "fehler");

    // Ein Host, der sich nicht lesen lässt, ist ein Fehler der Anfrage, und sein
    // Wert gehört nicht ins Protokoll.
    eq("unlesbarer Host: 400", await roh(BIND_PORT, get("/health", "Host: Frau-Muster[1")), 400);
    eq("unlesbarer Host am Metrikport: 400", await roh(BIND_METRIK, get("/metrics", "Host: Frau-Muster[1")), 400);
    eq("HTTP/1.0 ohne Host: /health antwortet", await roh(BIND_PORT, ["GET /health HTTP/1.0"]), 503);
    await Bun.sleep(100);
    lacks("unlesbarer Host: steht nicht im Protokoll", leer.stderr(), "Frau-Muster");
  } finally {
    leer.stop();
    await leer.proc.exited;
  }

  // Hostnamen unterscheiden Groß- und Kleinschreibung nicht. Die Weißliste geht
  // vor: Was sie nicht nennt, bekommt 421, auch wenn es unlesbar ist.
  const liste = await start({ MCP_HTTP_PORT: String(BIND_PORT), MCP_HTTP_ALLOWED_HOSTS: "mcp.example.org" });
  try {
    const mit = (host: string) => roh(BIND_PORT, ["GET /health HTTP/1.1", `Host: ${host}`, "Connection: close"]);
    const status = await mit("MCP.Example.org");
    check("Weißliste: Großschreibung im Host zählt nicht", status === 200 || status === 503, String(status));
    eq("Weißliste: fremder Host", await mit("mcp.example.com"), 421);
    eq("Weißliste: unlesbarer Host", await mit("Frau-Muster[1"), 421);
  } finally {
    liste.stop();
    await liste.proc.exited;
  }

  if (hatIpv6) {
    const v6 = await start({ MCP_HTTP_PORT: String(BIND_PORT), MCP_HTTP_HOST: "::1" });
    has("::1: die Adresse steht in Klammern", v6.stderr(), `http://[::1]:${BIND_PORT}/mcp`);
    await Bun.sleep(100);
    lacks("::1: keine Warnung vor Erreichbarkeit von außen", v6.stderr(), "WARNUNG");
    v6.stop();
    await v6.proc.exited;
  } else {
    console.log("  (übersprungen: kein ::1 auf diesem Rechner, zwei Prüfungen)");
  }
}

// Mindestzahl wie in test-golden.ts: Fällt ein Block dieser Datei weg, sinkt die
// Summe, ohne dass eine Prüfung rot würde. Gemessen 24.12.2026, beim Ergänzen
// mitziehen.
abschluss(hatIpv6 ? 132 : 130);
