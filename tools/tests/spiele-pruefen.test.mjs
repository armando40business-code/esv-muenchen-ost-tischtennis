// Alarm-Skript: Code 1 bei zu alten Spielterminen, sonst 0 (läuft in einer Wegwerf-Kopie).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, copyFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const skript = join(dirname(fileURLToPath(import.meta.url)), '..', 'spiele-pruefen.mjs');

function lauf(inhalt) {
  const dir = mkdtempSync(join(tmpdir(), 'esv-pruefen-'));
  try {
    mkdirSync(join(dir, 'tools'));
    copyFileSync(skript, join(dir, 'tools', 'spiele-pruefen.mjs'));
    if (inhalt !== undefined) { mkdirSync(join(dir, 'daten')); writeFileSync(join(dir, 'daten', 'spiele.json'), inhalt); }
    return spawnSync(process.execPath, [join(dir, 'tools', 'spiele-pruefen.mjs'), '--max-stunden', '36'], { encoding: 'utf8' });
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

test('frisch = 0, alt/fehlend/kaputt = 1', () => {
  assert.equal(lauf(JSON.stringify({ abgerufen: new Date().toISOString(), spiele: [] })).status, 0);
  const alt = lauf(JSON.stringify({ abgerufen: new Date(Date.now() - 40 * 3600000).toISOString(), spiele: [] }));
  assert.equal(alt.status, 1);
  assert.match(alt.stdout, /::error title=Spieltermine veraltet::/);
  assert.equal(lauf(undefined).status, 1);
  assert.equal(lauf('{kaputt').status, 1);
});
