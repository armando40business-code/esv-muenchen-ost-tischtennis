#!/usr/bin/env node
// Alarm für den Veröffentlichen-Workflow: Sind die Spieltermine zu alt, endet dieses Skript mit Code 1.
// Der Lauf wird dann rot und GitHub schickt eine E-Mail – die Website ist zu dem Zeitpunkt aber schon
// veröffentlicht (dieser Schritt kommt nach dem Veröffentlichen, damit Pflege-Änderungen nie blockiert werden).
//
//   node tools/spiele-pruefen.mjs [--max-stunden 36]
//
// 36 Stunden = drei Läufe in Folge (zweimal täglich) ohne erfolgreichen Abruf.

import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const datei = join(dirname(fileURLToPath(import.meta.url)), '..', 'daten', 'spiele.json');
const i = process.argv.indexOf('--max-stunden');
const maxStunden = i > 0 ? Number(process.argv[i + 1]) : 36;

function fehler(text) {
  console.log(`::error title=Spieltermine veraltet::${text} Bitte prüfen, ob https://bttv.click-tt.de erreichbar ist und tools/spiele-holen.mjs die Seite noch lesen kann (Lauf-Protokoll, Schritt „Spieltermine holen“). Die Website zeigt nach 4 Tagen ohne Abruf nur noch den Link zum Verband.`);
  process.exitCode = 1;
}

if (!existsSync(datei)) {
  fehler('daten/spiele.json fehlt.');
} else {
  let daten;
  try { daten = JSON.parse(readFileSync(datei, 'utf8')); } catch (e) { daten = null; fehler(`daten/spiele.json ist kein gültiges JSON (${e.message}).`); }
  if (daten) {
    const stunden = (Date.now() - new Date(daten.abgerufen).getTime()) / 3600000;
    if (!(stunden <= maxStunden)) fehler(`Letzter erfolgreicher Abruf vor ${Number.isFinite(stunden) ? Math.round(stunden) + ' Stunden' : 'unbekannter Zeit'} (Grenze ${maxStunden} h).`);
    else console.log(`Spieltermine aktuell: letzter Abruf vor ${Math.round(stunden * 10) / 10} h, ${Array.isArray(daten.spiele) ? daten.spiele.length : 0} Spiele.`);
  }
}
