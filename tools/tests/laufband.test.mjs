// News-Laufband: Datumsformate, Ablauf, Ausschalten, HTML.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bisDatum, aktuelleMeldungen, laufband } from '../../lib/laufband.mjs';

test('Datumsformate', () => {
  assert.equal(bisDatum('24.12.2026'), '2026-12-24');
  assert.equal(bisDatum('1.2.27'), '2027-02-01');
  assert.equal(bisDatum('2026-12-24'), '2026-12-24');
  assert.equal(bisDatum(''), '');
  assert.equal(bisDatum('Weihnachten'), null);
  assert.equal(bisDatum('31.13.2026'), null);
});

test('abgelaufene, leere und ausgeschaltete Meldungen fallen weg', () => {
  const lb = { meldungen: [{ text: 'A', bis: '01.12.2026' }, { text: '' }, { text: 'B', bis: '13.12.2026' }, { text: 'C' }, { text: 'D', bis: 'bald' }] };
  const w = [];
  assert.deepEqual(aktuelleMeldungen(lb, '2026-12-13', (m) => w.push(m)).map((m) => m.text), ['B', 'C', 'D']);
  assert.equal(w.length, 1);
  assert.deepEqual(aktuelleMeldungen({ ...lb, anzeigen: false }, '2026-12-13'), []);
});

test('HTML: Titel, Link, Kopie für die Schleife; nichts ohne Meldungen', () => {
  const ctx = { heute: '2026-12-13', basisUrl: 'https://x', warn: () => {}, einst: { laufband: { meldungen: [{ text: 'Derby 9:5', link: 'mannschaften.html', bis: '20.12.2026' }, { text: 'Weihnachtsfeier <b>' }] } } };
  const h = laufband(ctx);
  assert.match(h, /class="lb-titel">News</);
  assert.match(h, /href="mannschaften\.html"[^>]*data-bis="2026-12-20">Derby 9:5/);
  assert.match(h, /Weihnachtsfeier &lt;b&gt;/);
  assert.equal((h.match(/class="lb-item lb-kopie"/g) || []).length, 2);
  assert.match(h, /aria-hidden="true"/);
  assert.equal(laufband({ ...ctx, einst: {} }), '');
});

test('Dia-Show: Klasse, Sekunden, erste Meldung sichtbar, keine Kopien', () => {
  const ctx = { heute: '2026-12-13', basisUrl: 'https://x', warn: () => {}, einst: { laufband: { art: 'dia', sekunden: '8', meldungen: [{ text: 'Eins' }, { text: 'Zwei' }] } } };
  const h = laufband(ctx);
  assert.match(h, /class="laufband lb-dia[^"]*"[^>]*data-sekunden="8"/);
  assert.match(h, /class="lb-item lb-aktiv"[^>]*>Eins/);
  assert.doesNotMatch(h, /class="lb-item lb-kopie"/);
});

test('Bericht und Bild: Meldung wird Knopf, Beitrag steht versteckt im Panel', () => {
  const ctx = { heute: '2026-12-15', basisUrl: 'https://x', warn: () => {}, ft: (x) => x || '', bild: (p) => ({ url: p, breite: 4, hoehe: 3 }),
    einst: { laufband: { meldungen: [{ text: 'Eins', bericht: '<p>Lang</p>', link: 'training.html', bis: '20.12.2026' }, { text: 'Zwei', bild: '/medien/bilder/a.jpg' }, { text: 'Drei' }] } } };
  const h = laufband(ctx);
  assert.match(h, /<button type="button" class="lb-item" data-news="1"[^>]*data-bis="2026-12-20">Eins/);
  assert.match(h, /<article class="lb-bericht" data-id="1" data-bis="2026-12-20" hidden>/);
  assert.match(h, /lb-mit-bild" data-id="2"[^>]* hidden>\s*<div class="lb-bild"><img src="\/medien\/bilder\/a\.jpg" alt="Zwei"/);
  assert.match(h, /Mehr dazu →/);
  assert.match(h, /data-news="3"[^>]*>Drei/);
  assert.match(h, /data-id="3" hidden>[\s\S]*noch keinen ausführlichen Bericht/);
  assert.match(h, /class="lb-wahl"/);
  const ohne = laufband({ ...ctx, einst: { laufband: { meldungen: [{ text: 'Drei', link: 'training.html' }] } } });
  assert.doesNotMatch(ohne, /id="lb-panel"|class="lb-auf"/);
  assert.match(ohne, /<a class="lb-item" href="training\.html"/);
});
