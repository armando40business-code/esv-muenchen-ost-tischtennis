// News-Laufband unter dem Seitenkopf jeder Seite. Inhalt: einstellungen.json → laufband.
// Meldungen mit einem „Anzeigen bis“-Datum verschwinden danach von selbst (beim Bau und im Browser).

import { esc, escAttr, txt, leer, liste, obj, janein, linkAttr } from './html.mjs';
import { heuteBerlin } from './spiele.mjs';

/** „24.12.2026“, „24.12.26“ oder „2026-12-24“ → „2026-12-24“; leer → ''; ungültig → null. */
export function bisDatum(wert) {
  const s = txt(wert).trim();
  if (!s) return '';
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{2}|\d{4})$/);
  if (!m) return null;
  const j = m[3].length === 2 ? `20${m[3]}` : m[3];
  const t = m[1].padStart(2, '0');
  const mo = m[2].padStart(2, '0');
  if (Number(mo) < 1 || Number(mo) > 12 || Number(t) < 1 || Number(t) > 31) return null;
  return `${j}-${mo}-${t}`;
}

/** Aktuelle Meldungen: { text, ziel, bis } – leere und abgelaufene fallen weg. */
export function aktuelleMeldungen(laufband, heute, warn = () => {}) {
  const lb = obj(laufband);
  if (!janein(lb.anzeigen, true)) return [];
  const aus = [];
  liste(lb.meldungen).forEach((m, i) => {
    const text = txt(m && m.text).trim();
    if (!text) return;
    let bis = bisDatum(m.bis);
    if (bis === null) {
      warn(`News-Laufband, Meldung ${i + 1}: „Anzeigen bis“ = "${txt(m.bis)}" ist kein Datum (z. B. 24.12.2026) – Meldung bleibt ohne Ablaufdatum stehen.`);
      bis = '';
    }
    if (bis && bis < heute) return;
    aus.push({ text, ziel: txt(m.link).trim(), bis });
  });
  return aus;
}

const SKRIPT = `<script>
(function(){
  var d=new Date(),h=d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2);
  var lb=document.querySelector('.laufband'); if(!lb) return;
  [].slice.call(lb.querySelectorAll('[data-bis]')).forEach(function(e){ if(e.getAttribute('data-bis')<h) e.remove(); });
  if(!lb.querySelector('.lb-band > .lb-item')) lb.remove();
})();
</script>`;

/** HTML des Laufbands oder ''. */
export function laufband(ctx) {
  const lb = obj(ctx.einst.laufband);
  const meldungen = aktuelleMeldungen(lb, ctx.heute || heuteBerlin(), ctx.warn || (() => {}));
  if (!meldungen.length) return '';
  const titel = leer(lb.titel) ? 'News' : txt(lb.titel);
  const items = meldungen.map((m) => {
    const bis = m.bis ? ` data-bis="${escAttr(m.bis)}"` : '';
    const la = m.ziel ? linkAttr(m.ziel, ctx.basisUrl) : '';
    return la ? `<a class="lb-item" ${la}${bis}>${esc(m.text)}</a>` : `<span class="lb-item"${bis}>${esc(m.text)}</span>`;
  });
  // Geschwindigkeit nach Textlänge, damit lange Meldungen nicht rasen (etwa 6 Zeichen je Sekunde).
  const zeichen = meldungen.reduce((n, m) => n + m.text.length + 6, 0);
  const sekunden = Math.max(18, Math.round(zeichen / 6));
  const zweite = items.map((x) => x.replace(/^<(a|span) /, '<$1 aria-hidden="true" tabindex="-1" '));
  return [
    `<div class="laufband" role="region" aria-label="${escAttr(titel)}">`,
    `  <div class="lb-in"><span class="lb-titel">${esc(titel)}</span>`,
    `    <div class="lb-fenster"><div class="lb-band" style="--lb-dauer:${sekunden}s">`,
    ...items.map((x) => '      ' + x),
    ...zweite.map((x) => '      ' + x.replace('class="lb-item"', 'class="lb-item lb-kopie"')),
    '    </div></div>',
    '  </div>',
    '</div>',
    SKRIPT,
  ].join('\n');
}
