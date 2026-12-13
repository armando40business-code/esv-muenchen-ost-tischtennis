#!/usr/bin/env node
// Holt die anstehenden Punktspiele des ESV München-Ost vom Ergebnisdienst des Bayerischen
// Tischtennis-Verbands (click-TT) und schreibt sie nach daten/spiele.json.
//
//   node tools/spiele-holen.mjs            -> abrufen und speichern
//   node tools/spiele-holen.mjs --datei x  -> statt Abruf eine gespeicherte HTML-Seite lesen (Tests)
//
// Läuft im Veröffentlichen-Workflow vor dem Bau (täglich und bei jeder Änderung). Schlägt der Abruf
// fehl oder sieht die Seite unerwartet aus, bleibt die alte daten/spiele.json unverändert und das
// Skript endet trotzdem mit Code 0 – die Website wird dann mit dem letzten Stand gebaut.
// Keine npm-Abhängigkeiten (Node >= 20).

import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const WURZEL = join(dirname(fileURLToPath(import.meta.url)), '..');
const ZIEL = join(WURZEL, 'daten', 'spiele.json');
export const VEREIN = '20725';
export const BASIS = 'https://bttv.click-tt.de/cgi-bin/WebObjects/nuLigaTTDE.woa/wa/';
const TAGE_VORAUS = 60;

const ENTITAETEN = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", auml: 'ä', ouml: 'ö', uuml: 'ü', Auml: 'Ä', Ouml: 'Ö', Uuml: 'Ü', szlig: 'ß' };
function entschluesseln(s) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') return String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
    return ENTITAETEN[e] ?? m;
  });
}
const text = (html) => entschluesseln(html.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();

function datumText(d) {
  return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()}`;
}

/** Abruf-Adresse für die nächsten TAGE_VORAUS Tage ab heute. */
export function abrufUrl(heute = new Date()) {
  const bis = new Date(heute.getTime() + TAGE_VORAUS * 86400000);
  return `${BASIS}clubMeetings?club=${VEREIN}&searchType=1&searchTimeRangeFrom=${datumText(heute)}&searchTimeRangeTo=${datumText(bis)}`;
}

/** Bytes -> Text: UTF-8, bei ungültigen Zeichen Latin-1 (die Seite meldet UTF-8, liefert aber nicht immer). */
export function dekodieren(bytes) {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { return new TextDecoder('latin1').decode(bytes); }
}

/**
 * Liest die Spieltabelle der Seite „Spielbetrieb und Ergebnisse" eines Vereins.
 * Spalten werden über die Kopfzeile gefunden, nicht über ihre Position.
 * Rückgabe: Liste { datum: "2026-12-05", zeit: "15:30", verlegt, liga, heim, gast, ergebnis } oder null,
 * wenn die Tabelle fehlt oder die Kopfzeile nicht passt.
 */
export function spieleLesen(html) {
  const tabelle = html.match(/<table[^>]*class="result-set"[^>]*>([\s\S]*?)<\/table>/);
  if (!tabelle) return null;
  const zeilen = [...tabelle[1].matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map((m) => m[1]);
  const kopfIdx = zeilen.findIndex((z) => /<th/i.test(z));
  if (kopfIdx < 0) return null;
  const kopf = [...zeilen[kopfIdx].matchAll(/<th[^>]*>([\s\S]*?)<\/th>/g)].map((m) => text(m[1]).toLowerCase());
  const sp = (name) => kopf.findIndex((k) => k.startsWith(name));
  const s = { datum: sp('datum'), zeit: sp('zeit'), liga: sp('liga'), heim: sp('heim'), gast: sp('gast'), spiele: sp('spiele') };
  if ([s.datum, s.zeit, s.liga, s.heim, s.gast].some((i) => i < 0)) return null;

  const spiele = [];
  let letztesDatum = '';
  for (const z of zeilen.slice(kopfIdx + 1)) {
    const roh = [...z.matchAll(/<td([^>]*)>([\s\S]*?)<\/td>/g)];
    if (roh.length < kopf.length - 1) continue;
    const zellen = roh.map((m) => text(m[2]));
    // Mehrere Spiele am selben Tag: das Datum steht nur in der ersten Zeile
    const d = (zellen[s.datum] || '').match(/(\d{2})\.(\d{2})\.(\d{4})/);
    if (d) letztesDatum = `${d[3]}-${d[2]}-${d[1]}`;
    if (!letztesDatum) continue;
    const zeit = (zellen[s.zeit] || '').match(/\d{1,2}:\d{2}/);
    const heim = zellen[s.heim] || '';
    const gast = zellen[s.gast] || '';
    if (!heim || !gast) continue;
    spiele.push({
      datum: letztesDatum,
      zeit: zeit ? zeit[0].padStart(5, '0') : '',
      verlegt: /\bv\b/.test(zellen[s.zeit] || '') || /verlegt/i.test(roh[s.zeit][1]),
      liga: zellen[s.liga] || '',
      heim,
      gast,
      ergebnis: s.spiele >= 0 ? (zellen[s.spiele] || '').replace(/\s/g, '') : '',
    });
  }
  return spiele;
}

async function main() {
  const i = process.argv.indexOf('--datei');
  let html;
  let quelle;
  try {
    if (i > 0) {
      quelle = process.argv[i + 1];
      html = dekodieren(readFileSync(quelle));
    } else {
      quelle = abrufUrl();
      const antwort = await fetch(quelle, { signal: AbortSignal.timeout(30000), headers: { 'User-Agent': 'ESV-Muenchen-Ost-Tischtennis-Website/1.0 (+https://esv-tischtennis.pages.dev)' } });
      if (!antwort.ok) throw new Error(`HTTP ${antwort.status}`);
      html = dekodieren(new Uint8Array(await antwort.arrayBuffer()));
    }
  } catch (e) {
    console.log(`::warning title=Spieltermine::Abruf fehlgeschlagen (${e.message}) – der letzte Stand bleibt.`);
    return;
  }
  const spiele = spieleLesen(html);
  if (!spiele) {
    console.log('::warning title=Spieltermine::Die Seite des Verbands sieht anders aus als erwartet – der letzte Stand bleibt.');
    return;
  }
  const daten = {
    abgerufen: new Date().toISOString(),
    quelle: `${BASIS}clubMeetings?club=${VEREIN}`,
    hinweis: 'Automatisch erzeugt von tools/spiele-holen.mjs – nicht von Hand bearbeiten.',
    spiele,
  };
  mkdirSync(dirname(ZIEL), { recursive: true });
  const vorher = existsSync(ZIEL) ? readFileSync(ZIEL, 'utf8') : '';
  writeFileSync(ZIEL, JSON.stringify(daten, null, 2) + '\n', 'utf8');
  console.log(`Spieltermine: ${spiele.length} Spiele gelesen${vorher ? '' : ' (erste Datei angelegt)'} -> daten/spiele.json`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
