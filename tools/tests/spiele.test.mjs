// Tests für den Abruf der Spieltermine (tools/spiele-holen.mjs) und den Baustein „Nächste Spiele“ (lib/spiele.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spieleLesen, dekodieren, abrufUrl } from '../spiele-holen.mjs';
import { anstehend, eigeneMannschaft, ligaLesen, heuteBerlin, naechsteSpiele } from '../../lib/spiele.mjs';

const seite = dekodieren(readFileSync(new URL('./fixtures/click-tt-spiele.html', import.meta.url)));

test('liest die gespeicherte Verbandsseite', () => {
  const s = spieleLesen(seite);
  assert.ok(Array.isArray(s) && s.length > 10, `zu wenige Spiele: ${s && s.length}`);
  for (const x of s) {
    assert.match(x.datum, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(x.heim && x.gast && x.liga);
    assert.ok(x.heim.includes('ESV München-Ost') || x.gast.includes('ESV München-Ost'), `${x.heim} – ${x.gast}`);
  }
  assert.ok(s.some((x) => x.verlegt), 'verlegte Spiele erkannt');
});

test('unerwartete Seite ergibt null, nicht eine leere Liste', () => {
  assert.equal(spieleLesen('<html><body>Wartungsarbeiten</body></html>'), null);
  assert.equal(spieleLesen('<table class="result-set"><tr><th>Foo</th></tr></table>'), null);
});

test('Umlaute: UTF-8 und Latin-1', () => {
  assert.equal(dekodieren(new Uint8Array([0x4d, 0xc3, 0xbc])), 'Mü');
  assert.equal(dekodieren(new Uint8Array([0x4d, 0xfc])), 'Mü');
});

test('Abruf-Adresse: Verein und Zeitraum', () => {
  const u = abrufUrl(new Date('2026-12-02T10:00:00Z'));
  assert.match(u, /club=20725/);
  assert.match(u, /searchTimeRangeFrom=02\.12\.2026/);
  assert.match(u, /searchTimeRangeTo=31\.01\.2027/);
});

test('Mannschaft und Liga lesbar', () => {
  assert.equal(eigeneMannschaft('ESV München-Ost', 'BOL E'), 'Herren I');
  assert.equal(eigeneMannschaft('ESV München-Ost VI', 'BKB E'), 'Herren VI');
  assert.equal(eigeneMannschaft('ESV München-Ost', 'BOL D'), 'Damen');
  assert.equal(eigeneMannschaft('ESV München-Ost II', 'BKC MJ19'), 'Jugend 19 II');
  assert.deepEqual(ligaLesen('BKC MJ19'), { klasse: 'Bezirksklasse C', gruppe: 'Jugend 19' });
  assert.equal(ligaLesen('XYZ E').klasse, 'XYZ');
});

test('nur kommende Spiele ohne Ergebnis, sortiert, begrenzt', () => {
  const sp = [
    { datum: '2026-12-01', zeit: '20:00', heim: 'ESV München-Ost', gast: 'A', liga: 'BOL E', ergebnis: '' },
    { datum: '2026-12-05', zeit: '15:30', heim: 'ESV München-Ost', gast: 'B', liga: 'BOL E', ergebnis: '' },
    { datum: '2026-12-03', zeit: '20:00', heim: 'C', gast: 'ESV München-Ost VI', liga: 'BKB E', ergebnis: '' },
    { datum: '2026-12-03', zeit: '19:00', heim: 'ESV München-Ost V', gast: 'D', liga: 'BKA E', ergebnis: '6:4' },
    { datum: '2026-12-04', zeit: '19:00', heim: 'X', gast: 'Y', liga: 'BKA E', ergebnis: '' },
  ];
  assert.deepEqual(anstehend(sp, '2026-12-02', 8).map((x) => x.gast), ['ESV München-Ost VI', 'B']);
  assert.equal(anstehend(sp, '2026-12-02', 1).length, 1);
  assert.equal(heuteBerlin(new Date('2026-12-02T23:30:00Z')), '2026-12-03');
});

test('Baustein: Tabelle, Stand und Link; ohne Daten nur Satz und Link', () => {
  const ctx = { ft: (h) => h || '', hinweis: () => {}, warn: () => {}, heute: '2026-12-02', jetzt: '2026-12-02T12:00:00Z' };
  const daten = { abgerufen: '2026-12-02T05:15:00Z', spiele: [{ datum: '2026-12-05', zeit: '15:30', verlegt: true, heim: 'ESV München-Ost', gast: 'SpVgg Thalkirchen V', liga: 'BOL E', ergebnis: '' }] };
  const html = naechsteSpiele({ ueberschrift: 'Die nächsten Spiele' }, { ...ctx, spiele: daten });
  assert.match(html, /Sa 05\.12\./);
  assert.match(html, /Herren I/);
  assert.match(html, /SpVgg Thalkirchen V/);
  assert.match(html, /Bezirksoberliga/);
  assert.match(html, /verlegt/);
  assert.match(html, /Stand: 02\.12\.2026, 06:15 Uhr/);
  assert.match(html, /clubMeetings\?club=20725/);
  const leer = naechsteSpiele({}, { ...ctx, spiele: null });
  assert.match(leer, /stehen beim Bayerischen Tischtennis-Verband/);
  const keine = naechsteSpiele({}, { ...ctx, spiele: { ...daten, spiele: [] } });
  assert.match(keine, /Gerade stehen keine Spiele an\./);
  assert.doesNotMatch(leer, /<table/);
  assert.match(leer, /Alle Termine beim Verband/);
});

test('veraltete Termine werden nie gezeigt, nur Satz und Link', () => {
  const warnungen = [];
  const ctx = { ft: (h) => h || '', hinweis: () => {}, warn: (m) => warnungen.push(m), heute: '2026-12-02' };
  const daten = { abgerufen: '2026-11-25T05:15:00Z', spiele: [{ datum: '2026-12-05', zeit: '15:30', heim: 'ESV München-Ost', gast: 'X', liga: 'BOL E', ergebnis: '' }] };
  const alt = naechsteSpiele({}, { ...ctx, spiele: daten, jetzt: '2026-12-02T08:00:00Z' });
  assert.doesNotMatch(alt, /<table/);
  assert.doesNotMatch(alt, /Stand:/);
  assert.match(alt, /stehen beim Bayerischen Tischtennis-Verband/);
  assert.equal(warnungen.length, 1);
  const frisch = naechsteSpiele({}, { ...ctx, spiele: { ...daten, abgerufen: '2026-11-29T09:00:00Z' }, jetzt: '2026-12-02T08:00:00Z' });
  assert.match(frisch, /<table/);
});

test('Kopf-Karte: kurze Zeilen je Spiel, leer bei veralteten Daten', async () => {
  const { kopfZeilen } = await import('../../lib/spiele.mjs');
  const daten = { abgerufen: '2026-12-02T05:15:00Z', spiele: [
    { datum: '2026-12-05', zeit: '15:30', verlegt: false, heim: 'ESV München-Ost', gast: 'SpVgg Thalkirchen V', liga: 'BOL E', ergebnis: '' },
    { datum: '2026-12-04', zeit: '20:00', verlegt: true, heim: 'TSV München-Ost V', gast: 'ESV München-Ost VI', liga: 'BKB E', ergebnis: '' },
  ] };
  const ctx = { warn: () => {}, heute: '2026-12-02', jetzt: '2026-12-02T12:00:00Z', spiele: daten };
  assert.deepEqual(kopfZeilen(ctx, 4), [
    { datum: '2026-12-04', fett: 'Fr 04.12. · 20:00 · Herren VI', text: 'Auswärts gegen TSV München-Ost V · verlegt' },
    { datum: '2026-12-05', fett: 'Sa 05.12. · 15:30 · Herren I', text: 'Heim gegen SpVgg Thalkirchen V' },
  ]);
  assert.equal(kopfZeilen(ctx, 1).length, 1);
  assert.deepEqual(kopfZeilen({ ...ctx, jetzt: '2026-12-20T12:00:00Z' }, 4), []);
  assert.deepEqual(kopfZeilen({ ...ctx, spiele: null }, 4), []);
});
