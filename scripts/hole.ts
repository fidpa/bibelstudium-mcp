/**
 * Das eine Abholen für alle Download-Skripte: Wiederholung mit wachsender
 * Pause, und zwei Zeitgrenzen je Versuch: eine für ausbleibende Daten, eine
 * weite für die ganze Übertragung.
 *
 * Bis zum 02.09.2026 stand diese Schleife neunmal im Baum, dreimal byteweise
 * gleich, sechsmal um je eine Zeile verschieden, und keine der neun Kopien
 * hatte eine Zeitgrenze: Eine Gegenstelle, die die Verbindung annimmt und dann
 * schweigt, hing den Lauf unbegrenzt, und über `bible_setup` damit einen
 * Werkzeugaufruf des Servers. Die Wiederholung griff dabei nie, weil nichts
 * fehlschlug.
 *
 * Bis zum 25.12.2026 galt die eine Frist von 60 Sekunden der ganzen Übertragung.
 * Eine langsame, aber stetige Leitung brach damit in jedem Versuch ab, und der
 * Pflichtschritt mit der größten Datei gelang dort nie.
 *
 * Drei Leseformen, weil die Quellen drei Gestalten haben: Text (die meisten
 * Rohdateien), Bytes (die beiden ZIP-Archive) und JSON samt Rohtext (bolls.life,
 * dessen Rohtext in die Prüfsumme geht). Das Parsen liegt bei JSON innerhalb des
 * Versuchs, damit eine abgeschnittene Antwort oder eine HTML-Fehlerseite
 * wiederholt wird wie ein Netzwerkfehler, statt unbehandelt zu entkommen.
 */

export interface HoleOptionen {
  /** Versuche insgesamt; Vorgabe 3. */
  readonly versuche?: number;
  /** Wie lange nichts ankommen darf, in Millisekunden; Vorgabe 60 000. */
  readonly stilleMs?: number;
  /** Obergrenze je Versuch, damit eine tröpfelnde Gegenstelle den Lauf nicht
   *  endlos hält; Vorgabe 15 Minuten. Die größte Datei (TAGNT, 16 MB) braucht
   *  dafür rund 150 kbit/s. */
  readonly gesamtMs?: number;
  /** Jede Wiederholung auf stderr melden (download.ts tat das seit je). */
  readonly meldeWiederholung?: boolean;
}

export function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

/** Ein Versuch: die Antwort mit vollständig gelesenem Rumpf. */
async function holeEinmal(url: string, opt: HoleOptionen): Promise<Response> {
  const stilleMs = opt.stilleMs ?? 60_000;
  const gesamtMs = opt.gesamtMs ?? 15 * 60_000;
  const abbruch = new AbortController();
  const brichAb = (grund: string) => () => abbruch.abort(new Error(`${grund}: ${url}`));
  const gesamt = setTimeout(brichAb(`Transfer took longer than ${gesamtMs} ms`), gesamtMs);
  const wache = () => setTimeout(brichAb(`No data received for ${stilleMs} ms`), stilleMs);
  let stille = wache();
  try {
    const res = await fetch(url, { signal: abbruch.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
    const teile: Uint8Array[] = [];
    for await (const teil of res.body ?? []) {
      clearTimeout(stille);
      stille = wache();
      teile.push(teil);
    }
    return new Response(Buffer.concat(teile));
  } finally {
    clearTimeout(stille);
    clearTimeout(gesamt);
  }
}

async function hole<T>(url: string, lese: (res: Response) => Promise<T>, opt: HoleOptionen): Promise<T> {
  const versuche = opt.versuche ?? 3;
  for (let versuch = 0; versuch < versuche; versuch++) {
    try {
      return await lese(await holeEinmal(url, opt));
    } catch (err) {
      if (versuch === versuche - 1) throw err;
      const pause = Math.pow(2, versuch) * 1000;
      if (opt.meldeWiederholung) console.warn(`  Retry ${versuch + 1}/${versuche} after ${pause}ms: ${err}`);
      await sleep(pause);
    }
  }
  throw new Error(`Failed after ${versuche} attempts: ${url}`);
}

export function holeText(url: string, opt: HoleOptionen = {}): Promise<string> {
  return hole(url, (res) => res.text(), opt);
}

export function holeBytes(url: string, opt: HoleOptionen = {}): Promise<ArrayBuffer> {
  return hole(url, (res) => res.arrayBuffer(), opt);
}

export function holeJson<T>(
  url: string,
  opt: HoleOptionen = {}
): Promise<{ readonly data: T; readonly raw: string }> {
  return hole(
    url,
    async (res) => {
      const raw = await res.text();
      return { data: JSON.parse(raw) as T, raw };
    },
    opt
  );
}
