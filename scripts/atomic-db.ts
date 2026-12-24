import { Database } from "bun:sqlite";
import { dirname, resolve, basename } from "path";
import {
  copyFileSync, existsSync, renameSync, unlinkSync, chmodSync, mkdirSync, readdirSync } from "fs";

/**
 * Atomarer Schreiber für die geteilte bible.db.
 *
 * Ein Download darf die laufende Datenbankdatei niemals an Ort und Stelle
 * ändern: Der nur lesende MCP-Server einer anderen Sitzung hält sie womöglich
 * offen, und sie mitten im Betrieb zu überschreiben oder ihre WAL-Sidecars zu
 * löschen erzeugt dort einen „disk I/O error".
 *
 * Gearbeitet wird deshalb auf einer eigenen temporären Kopie, die ein einzelnes
 * rename(2) einwechselt, auf demselben Dateisystem atomar. Ein gleichzeitiger
 * Leser behält über seinen offenen Dateideskriptor eine in sich stimmige Sicht
 * auf die alte Datei, bis er neu öffnet; neue Verbindungen sehen die fertig
 * geschriebene neue Datei. Einen Zwischenzustand sieht niemand.
 *
 * Die veröffentlichte Datei bleibt im Rollback-Journalmodus (DELETE): Sie ist
 * damit selbstgenügsam, braucht keine -wal/-shm-Sidecars, und nur lesende Leser
 * müssen gar keine solchen Dateien anlegen.
 *
 * ACHTUNG: Die Download-Skripte ergänzen dieselbe Datei und müssen nacheinander
 * laufen, denn jedes startet von einer Kopie der aktuellen Datenbank. Bei zwei
 * gleichzeitigen Läufen überschreibt das spätere rename die Edition des
 * früheren.
 */
export interface AtomicDb {
  db: Database;
  /** Abschluss: Checkpoint, WAL zurückfalten, laufende Datei atomar ersetzen. */
  commit(): void;
  /** Temporäre Kopie verwerfen, die laufende Datei bleibt unberührt. */
  abort(): void;
}

function removeSidecars(path: string): void {
  for (const suffix of ["-wal", "-shm"]) {
    try { unlinkSync(path + suffix); } catch { /* gibt es womöglich nicht */ }
  }
}

/**
 * Öffnet eine temporäre Kopie von `dbPath` zum Schreiben. Mit `fresh: true`
 * (oder wenn die Datei noch nicht existiert) beginnt sie mit einer leeren
 * Datenbank, statt zu kopieren.
 */
export function openAtomicDb(dbPath: string, opts: { fresh?: boolean } = {}): AtomicDb {
  const dir = dirname(dbPath);
  // Datenverzeichnis sicherstellen: Es ist gitignored, ein frischer Klon hat
  // also kein data/, bis der erste Download läuft.
  // Eng von Anfang an, nicht erst in commit(): Beim allerersten Aufbau lag die
  // vollständige Kopie sonst rund eine Minute mit Vorgaberechten offen
  // (02.09.2026). Ein bestehendes Verzeichnis behält seine Rechte.
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const tmpPath = resolve(dir, `.${basename(dbPath)}.${process.pid}.tmp`);

  // Reste früherer, abgestürzter Läufe wegräumen: den eigenen Pfad und die
  // Kopien fremder PIDs, deren Prozess nicht mehr lebt (ein SIGKILL mitten in
  // bible_setup ließ bis zu 160 MB je Schritt dauerhaft liegen).
  removeSidecars(tmpPath);
  try { unlinkSync(tmpPath); } catch { /* keine da */ }
  for (const name of readdirSync(dir)) {
    const m = new RegExp(`^\\.${basename(dbPath).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\.(\\d+)\\.tmp$`).exec(name);
    if (m === null || Number(m[1]) === process.pid) continue;
    try { process.kill(Number(m[1]), 0); continue; } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "ESRCH") continue;
    }
    const fremd = resolve(dir, name);
    removeSidecars(fremd);
    try { unlinkSync(fremd); } catch { /* schon weg */ }
  }

  // Die Kopie verwerfen, geschlossen oder nicht. Gebraucht auch dort, wo der
  // Aufrufer noch kein `abort()` hat oder es nichts mehr tut: Bei voller Platte
  // blieben sonst bis zu 160 MB als versteckte Datei liegen (24.12.2026).
  const verwerfe = (offen?: Database): void => {
    try { offen?.close(); } catch { /* schon geschlossen */ }
    removeSidecars(tmpPath);
    try { unlinkSync(tmpPath); } catch { /* keine da */ }
  };

  let geoeffnet: Database | undefined;
  try {
    if (!opts.fresh && existsSync(dbPath)) {
      copyFileSync(dbPath, tmpPath);
    }
    geoeffnet = new Database(tmpPath, { create: true });
    try { chmodSync(tmpPath, 0o600); } catch { /* Kopie liegt in einem fremden Verzeichnis */ }
    geoeffnet.exec("PRAGMA journal_mode = WAL"); // schnelles Massenladen auf der eigenen Kopie
    geoeffnet.exec("PRAGMA synchronous = NORMAL");
  } catch (err) {
    verwerfe(geoeffnet);
    throw err;
  }
  const db = geoeffnet;

  let finalized = false;

  const abort = (): void => {
    if (finalized) return;
    finalized = true;
    verwerfe(db);
  };

  const commit = (): void => {
    if (finalized) throw new Error("atomic db already finalized");
    finalized = true;
    try {
      db.exec("PRAGMA wal_checkpoint(TRUNCATE)");
      db.exec("PRAGMA journal_mode = DELETE"); // selbstgenügsame Datei veröffentlichen
      db.close();
      removeSidecars(tmpPath); // gefahrlos: die Kopie ist privat, kein zweiter Leser
      // Kein fsync vor oder nach dem Tausch, bewusst: Bei Stromausfall genau hier
      // kann eine halbe Datei zurückbleiben, und die ist aus den Quellen
      // reproduzierbar (02.09.2026); bible_setup legt sie vorher beiseite.
      renameSync(tmpPath, dbPath); // atomarer Tausch
    } catch (err) {
      verwerfe(db);
      throw err;
    }
    chmodSync(dbPath, 0o600); // die Datenbankdatei selbst beschränken (sicherheitsrelevant)
    try { chmodSync(dir, 0o700); } catch { /* nach Möglichkeit; das Elternverzeichnis gehört uns womöglich nicht */ }
  };

  return { db, commit, abort };
}
