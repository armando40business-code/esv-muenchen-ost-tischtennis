// News-Laufband unter dem Seitenkopf jeder Seite. Inhalt: einstellungen.json → laufband.
// Ein Klick auf eine Meldung klappt darunter den Beitrag auf (Bericht und Bild, falls eingetragen).
// Meldungen mit einem „Anzeigen bis“-Datum verschwinden danach von selbst (beim Bau und im Browser).

import { esc, escAttr, txt, leer, liste, obj, janein, linkAttr } from './html.mjs';
import { heuteBerlin } from './spiele.mjs';
import { bildTag } from './bildtag.mjs';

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
    aus.push({ text, ziel: txt(m.link).trim(), bis, bericht: m.bericht, bild: m.bild });
  });
  return aus;
}

const SKRIPT = `<script>
(function(){
  var d=new Date(),h=d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2);
  var lb=document.querySelector('.laufband'); if(!lb) return;
  [].slice.call(lb.querySelectorAll('[data-bis]')).forEach(function(e){ if(e.getAttribute('data-bis')<h) e.remove(); });
  var items=[].slice.call(lb.querySelectorAll('.lb-band > .lb-item:not(.lb-kopie)'));
  if(!items.length){ lb.remove(); return; }
  // Aufklappen: ausführlicher Beitrag unter dem Balken
  var panel=lb.querySelector('.lb-panel'), mehr=lb.querySelector('.lb-auf');
  var berichte=[].slice.call(lb.querySelectorAll('.lb-bericht')), offen=null, vorher=null;
  function knoepfe(){ [].slice.call(lb.querySelectorAll('[data-news]')).forEach(function(b){
    b.setAttribute('aria-expanded',offen===b.getAttribute('data-news')?'true':'false'); });
    if(mehr) mehr.setAttribute('aria-expanded',offen!==null?'true':'false'); }
  function zu(){ if(offen===null) return; offen=null; panel.hidden=true; lb.classList.remove('lb-offen'); knoepfe(); if(vorher&&vorher.focus) vorher.focus({preventScroll:true}); }
  function auf(id){ offen=id; berichte.forEach(function(b){ b.hidden=b.getAttribute('data-id')!==id; });
    panel.hidden=false; lb.classList.add('lb-offen'); knoepfe(); }
  if(panel&&!berichte.length){ panel.remove(); if(mehr) mehr.remove(); panel=null; }
  if(panel){
    var wahl=lb.querySelector('.lb-wahl'); if(wahl&&berichte.length<2) wahl.remove();
    lb.addEventListener('click',function(e){
      if(e.target.closest('.lb-zu')) return zu();
      var k=e.target.closest('[data-news]');
      if(k){ var id=k.getAttribute('data-news'); if(offen===id&&!k.closest('.lb-wahl')) return zu(); if(offen===null) vorher=k.classList.contains('lb-kopie')?mehr:k; return auf(id); }
      if(e.target.closest('a')||e.target.closest('.lb-panel')) return;
      if(offen!==null) return zu();
      vorher=mehr; auf(berichte[0].getAttribute('data-id'));
    });
    document.addEventListener('keydown',function(e){ if(e.key==='Escape') zu(); });
  }
  if(!lb.classList.contains('lb-dia')) return;
  // Dia-Show: eine Meldung nach der anderen, Pause bei Maus/Fokus
  var i=0, pause=false, sek=parseInt(lb.getAttribute('data-sekunden'),10)||6;
  function zeige(n){ items.forEach(function(e,k){ e.classList.toggle('lb-aktiv',k===n); }); }
  zeige(0);
  if(items.length<2) return;
  lb.addEventListener('mouseenter',function(){pause=true;}); lb.addEventListener('mouseleave',function(){pause=false;});
  lb.addEventListener('focusin',function(){pause=true;}); lb.addEventListener('focusout',function(){pause=false;});
  setInterval(function(){ if(!pause&&!document.hidden&&!lb.classList.contains('lb-offen')){ i=(i+1)%items.length; zeige(i); } }, sek*1000);
})();
</script>`;

/** Aufklappbarer Bereich mit den ausführlichen Beiträgen (Bild, Überschrift, Text, Link) oder []. */
function panelHtml(berichte, ctx) {
  if (!berichte.length) return [];
  const z = ['  <div class="lb-panel" id="lb-panel" hidden>', '    <div class="lb-panel-in">',
    '      <button type="button" class="lb-zu" aria-label="Beitrag schließen">×</button>'];
  for (const b of berichte) {
    const la = b.m.ziel ? linkAttr(b.m.ziel, ctx.basisUrl) : '';
    z.push(`      <article class="lb-bericht${b.bild ? ' lb-mit-bild' : ''}" data-id="${b.id}"${b.bis} hidden>`);
    if (b.bild) z.push(`        <div class="lb-bild">${bildTag(b.bild, b.m.text, '')}</div>`);
    z.push('        <div class="lb-text">', `          <h2>${esc(b.m.text)}</h2>`);
    if (b.text) z.push(`          <div class="prose">${b.text}</div>`);
    else if (!b.bild) z.push('          <p class="muted">Zu dieser Meldung gibt es noch keinen ausführlichen Bericht.</p>');
    if (la) z.push(`          <p class="lb-link"><a class="textlink" ${la}>Mehr dazu →</a></p>`);
    z.push('        </div>', '      </article>');
  }
  if (berichte.length > 1) {
    z.push('      <div class="lb-wahl"><span>Alle Meldungen</span>',
      ...berichte.map((b) => `        <button type="button" data-news="${b.id}" aria-expanded="false"${b.bis}>${esc(b.m.text)}</button>`),
      '      </div>');
  }
  z.push('    </div>', '  </div>');
  return z;
}

/** HTML des Laufbands oder ''. */
export function laufband(ctx) {
  const lb = obj(ctx.einst.laufband);
  const meldungen = aktuelleMeldungen(lb, ctx.heute || heuteBerlin(), ctx.warn || (() => {}));
  if (!meldungen.length) return '';
  const titel = leer(lb.titel) ? 'News' : txt(lb.titel);
  const berichte = [];
  const items = meldungen.map((m, i) => {
    const bis = m.bis ? ` data-bis="${escAttr(m.bis)}"` : '';
    const text = ctx.ft ? ctx.ft(m.bericht) : '';
    const bild = ctx.bild && !leer(m.bild) ? ctx.bild(m.bild, `News-Laufband, Meldung ${i + 1}`) : null;
    const la = m.ziel ? linkAttr(m.ziel, ctx.basisUrl) : '';
    // Jede Meldung lässt sich aufklappen; nur eine reine Link-Meldung führt direkt zum Ziel.
    if (text || bild || !la) {
      berichte.push({ id: String(i + 1), m, bis, text, bild });
      return `<button type="button" class="lb-item" data-news="${i + 1}" aria-expanded="false" aria-controls="lb-panel"${bis}>${esc(m.text)}</button>`;
    }
    return `<a class="lb-item" ${la}${bis}>${esc(m.text)}</a>`;
  });
  // Geschwindigkeit nach Textlänge, damit lange Meldungen nicht rasen (etwa 6 Zeichen je Sekunde).
  const zeichen = meldungen.reduce((n, m) => n + m.text.length + 6, 0);
  const sekunden = Math.max(18, Math.round(zeichen / 6));
  const dia = txt(lb.art) === 'dia';
  const zweite = dia ? [] : items.map((x) => x.replace(/^<(a|span|button) /, '<$1 aria-hidden="true" tabindex="-1" '));
  const sek = Math.max(3, Math.min(20, Number(txt(lb.sekunden)) || 6));
  return [
    `<div class="laufband${dia ? ' lb-dia' : ''}${berichte.length ? ' lb-klickbar' : ''}" role="region" aria-label="${escAttr(titel)}"${dia ? ` data-sekunden="${sek}" aria-live="polite"` : ''}>`,
    `  <div class="lb-in"><span class="lb-titel">${esc(titel)}</span>`,
    `    <div class="lb-fenster"><div class="lb-band" style="--lb-dauer:${sekunden}s">`,
    ...items.map((x, i) => '      ' + (dia && i === 0 ? x.replace('class="lb-item"', 'class="lb-item lb-aktiv"') : x)),
    ...zweite.map((x) => '      ' + x.replace('class="lb-item"', 'class="lb-item lb-kopie"')),
    '    </div></div>',
    ...(berichte.length ? ['    <button type="button" class="lb-auf" aria-expanded="false" aria-controls="lb-panel"><span class="lb-zu-text">Mehr lesen</span><span class="lb-offen-text">Schließen</span></button>'] : []),
    '  </div>',
    ...panelHtml(berichte, ctx),
    '</div>',
    SKRIPT,
  ].join('\n');
}
