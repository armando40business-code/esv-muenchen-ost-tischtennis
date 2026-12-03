// Baustein „Nächste Spiele“: zeigt die anstehenden Punktspiele aus daten/spiele.json.
// Die Datei schreibt tools/spiele-holen.mjs (täglich im Veröffentlichen-Workflow).
// Fehlt sie oder stehen keine Spiele an, zeigt der Baustein einen Satz und den Link zum Verband.

import { esc, txt, leer } from './html.mjs';
import { ein, sektion, titelzeilen } from './abschnitt.mjs';

const VEREINSNAME = 'ESV München-Ost';
const ALLE_TERMINE = 'https://bttv.click-tt.de/cgi-bin/WebObjects/nuLigaTTDE.woa/wa/clubMeetings?club=20725';
/** Ab so vielen Tagen ohne erfolgreichen Abruf zeigt der Baustein keine Termine mehr, nur den Link (lieber leer als falsch). */
export const MAX_ALTER_TAGE = 4;
export const RESERVE = 8;

/** Im Browser: vergangene Spiele ausblenden, Reserve nachrücken; ohne Spiele oder bei zu altem Stand den Ersatz zeigen. */
export const SPIELE_SKRIPT = `<script>
(function(){
  var d=new Date(), heute=d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2);
  [].slice.call(document.querySelectorAll('[data-spiele-stand]')).forEach(function(box){
    var stand=Date.parse(box.getAttribute('data-spiele-stand'));
    var alt=!(Date.now()-stand<=${MAX_ALTER_TAGE}*864e5);
    var anz=parseInt(box.getAttribute('data-anzahl'),10)||8, n=0, erste=null;
    [].slice.call(box.querySelectorAll('[data-datum]')).forEach(function(z){
      var zeigen=!alt&&z.getAttribute('data-datum')>=heute&&n<anz;
      z.hidden=!zeigen; if(zeigen){n++; if(!erste) erste=z;}
    });
    if(erste&&erste.classList.contains('hc-item')){erste.style.borderTop='0';erste.style.paddingTop='0';}
    if(!n){
      var er=box.parentNode.querySelector('.sp-leer')||box.querySelector('.hc-ersatz');
      if(box.querySelector('.hc-spiele')) box.querySelector('.hc-spiele').hidden=true; else box.hidden=true;
      if(er) er.hidden=false;
    }
  });
})();
</script>`;

const WOCHENTAG = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
const KLASSE = { BOL: 'Bezirksoberliga', BL: 'Bezirksliga', BKA: 'Bezirksklasse A', BKB: 'Bezirksklasse B', BKC: 'Bezirksklasse C', BKD: 'Bezirksklasse D', LL: 'Landesliga', BYL: 'Bayernliga', VL: 'Verbandsliga', OL: 'Oberliga' };
const ALTER = { E: 'Herren', D: 'Damen', MJ19: 'Jugend 19', MJ15: 'Jugend 15', MJ13: 'Jugend 13', MJ11: 'Jugend 11' };

/** „BKC MJ19“ -> { klasse: "Bezirksklasse C", gruppe: "Jugend 19" } (unbekannt: Kürzel bleibt stehen). */
export function ligaLesen(kuerzel) {
  const [k = '', a = ''] = txt(kuerzel).trim().split(/\s+/);
  return { klasse: KLASSE[k] || k, gruppe: ALTER[a] || a };
}

/** Eigene Mannschaft aus Vereinsname + Liga: „ESV München-Ost VI“ in „BKB E“ -> „Herren VI“. */
export function eigeneMannschaft(name, liga) {
  const rest = txt(name).trim().slice(VEREINSNAME.length).trim();
  const { gruppe } = ligaLesen(liga);
  if (gruppe === 'Herren' && !rest) return 'Herren I';
  return `${gruppe}${rest ? ' ' + rest : ''}`.trim() || name;
}

const istEsv = (name) => txt(name).trim().startsWith(VEREINSNAME);

/** Heutiges Datum in Berlin als JJJJ-MM-TT (der Bau läuft auf GitHub in UTC). */
export function heuteBerlin(jetzt = new Date()) {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(jetzt);
}

function datumAnzeige(iso) {
  const [j, m, t] = iso.split('-').map(Number);
  const d = new Date(Date.UTC(j, m - 1, t));
  return `${WOCHENTAG[d.getUTCDay()]} ${String(t).padStart(2, '0')}.${String(m).padStart(2, '0')}.`;
}

function standText(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const f = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  return f.format(d).replace(',', ',') + ' Uhr';
}

/** Anstehende Spiele (ab heute, ohne Ergebnis), sortiert, höchstens `anzahl`. */
export function anstehend(spiele, heute, anzahl) {
  return (Array.isArray(spiele) ? spiele : [])
    .filter((s) => s && /^\d{4}-\d{2}-\d{2}$/.test(s.datum) && s.datum >= heute && !txt(s.ergebnis).trim())
    .filter((s) => istEsv(s.heim) || istEsv(s.gast))
    .sort((a, b) => (a.datum + a.zeit).localeCompare(b.datum + b.zeit))
    .slice(0, anzahl);
}

/** Spieldaten nur, wenn der letzte Abruf höchstens MAX_ALTER_TAGE alt ist (sonst Warnung, daten = null). */
export function gueltigeDaten(ctx) {
  const daten = ctx.spiele && typeof ctx.spiele === 'object' ? ctx.spiele : null;
  const jetzt = ctx.jetzt ? new Date(ctx.jetzt) : new Date();
  const alterTage = daten ? (jetzt - new Date(daten.abgerufen)) / 86400000 : Infinity;
  const veraltet = !!daten && !(alterTage <= MAX_ALTER_TAGE);
  if (veraltet && !ctx._spieleGewarnt) {
    ctx._spieleGewarnt = true;
    ctx.warn(`Spieltermine sind ${Number.isFinite(alterTage) ? Math.floor(alterTage) + ' Tage' : 'unbekannt'} alt (Abruf schlägt fehl?) – es werden keine Termine gezeigt.`);
  }
  return { daten: veraltet ? null : daten, veraltet };
}

/**
 * Zeilen für die Info-Karte im Kopf der Startseite: je Spiel { fett, text }.
 * Leere Liste, wenn keine gültigen Daten da sind oder nichts ansteht (dann zeigt der Kopf seine eigenen Zeilen).
 */
export function kopfZeilen(ctx, anzahl = 4) {
  const { daten } = gueltigeDaten(ctx);
  return anstehend(daten?.spiele, ctx.heute || heuteBerlin(), anzahl).map((s) => {
    const heim = istEsv(s.heim);
    const team = eigeneMannschaft(heim ? s.heim : s.gast, s.liga);
    const gegner = heim ? s.gast : s.heim;
    const zeit = s.zeit ? ` · ${s.zeit}` : '';
    return { datum: s.datum, fett: `${datumAnzeige(s.datum)}${zeit} · ${team}`, text: `${heim ? 'Heim' : 'Auswärts'} gegen ${gegner}${s.verlegt ? ' · verlegt' : ''}` };
  });
}

export const ALLE_TERMINE_URL = ALLE_TERMINE;

/** Abrufzeitpunkt der gültigen Spieldaten (für data-spiele-stand) oder ''. */
export function spieleStand(ctx) {
  const { daten } = gueltigeDaten(ctx);
  return daten ? txt(daten.abgerufen) : '';
}

export function naechsteSpiele(b, ctx) {
  const z = titelzeilen(b);
  const text = ctx.ft(b.text);
  if (text) z.push(z.length ? `<div class="block-text">\n${ein(text, 2)}\n</div>` : text);

  const { daten, veraltet } = gueltigeDaten(ctx);
  const anzahl = Math.max(1, Math.min(30, Number(txt(b.anzahl)) || 8));
  // RESERVE weitere Spiele stehen versteckt dabei: das Skript im Browser blendet vergangene Spiele aus und rückt sie nach.
  const liste = anstehend(daten?.spiele, ctx.heute || heuteBerlin(), anzahl + RESERVE);

  if (liste.length) {
    ctx.brauchtSpieleSkript = true;
    const zeilen = liste.map((s, i) => {
      const heim = istEsv(s.heim);
      const esvName = heim ? s.heim : s.gast;
      const gegner = heim ? s.gast : s.heim;
      const { klasse } = ligaLesen(s.liga);
      const zeit = s.zeit ? `${esc(s.zeit)}${s.verlegt ? ' <span class="spiel-verlegt">verlegt</span>' : ''}` : '–';
      return `<tr data-datum="${esc(s.datum)}"${i >= anzahl ? ' hidden' : ''}><td class="year sp-datum">${esc(datumAnzeige(s.datum))}</td><td class="sp-zeit">${zeit}</td><td class="win sp-team">${esc(eigeneMannschaft(esvName, s.liga))}</td>`
        + `<td class="sp-ort">${heim ? 'Heim' : 'Auswärts'}</td><td class="sp-gegner">${esc(gegner)}</td><td class="sp-liga">${esc(klasse)}</td></tr>`;
    });
    z.push(
      `<div class="table-wrap sp-tabelle" data-spiele-stand="${esc(txt(daten.abgerufen))}" data-anzahl="${anzahl}">`,
      '  <table class="data spiele">',
      '    <thead><tr><th scope="col">Datum</th><th scope="col">Uhrzeit</th><th scope="col">Mannschaft</th><th scope="col">Ort</th><th scope="col">Gegner</th><th scope="col">Liga</th></tr></thead>',
      '    <tbody>',
      ...zeilen.map((r) => '      ' + r),
      '    </tbody>',
      '  </table>',
      '</div>',
      '<p class="muted sp-leer" hidden>Die aktuellen Termine aller Mannschaften stehen beim Bayerischen Tischtennis-Verband.</p>',
    );
  } else {
    if (!daten && !veraltet) ctx.hinweis('daten/spiele.json fehlt – „Nächste Spiele“ zeigt nur den Link zum Verband.');
    const satz = veraltet || !ctx.spiele ? 'Die aktuellen Termine aller Mannschaften stehen beim Bayerischen Tischtennis-Verband.'
      : (leer(b.leer_text) ? 'Gerade stehen keine Spiele an.' : txt(b.leer_text));
    z.push(`<p class="muted">${esc(satz)}</p>`);
  }

  const stand = daten ? standText(daten.abgerufen) : '';
  const linkText = leer(b.link_text) ? 'Alle Termine beim Verband →' : txt(b.link_text);
  const teile = [];
  if (stand) teile.push(`Stand: ${esc(stand)} · Quelle: click-TT des Bayerischen Tischtennis-Verbands`);
  teile.push(`<a class="textlink" href="${ALLE_TERMINE}" target="_blank" rel="noopener">${esc(linkText)}</a>`);
  z.push(`<p class="hint">${teile.join(' · ')}</p>`);
  return sektion(b, z.join('\n'));
}
