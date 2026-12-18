/* Overzicht (startscherm) voor de drie varianten. Dezelfde onderdelen als de huidige app (besluit 19 en 20):
   kop met samenvatting, Straks, afspraken, Te doen, boodschappen, vakantie en één suggestie; een leeg onderdeel verdwijnt.
   Varianten verschillen alleen in het gezinsfilter, de invoerbalk en (C) "wie is waar". */
'use strict';
function TPOverzicht({ filter = 'knop', invoerBalk = false, wieIsWaar = false } = {}) {
  const { S, VANDAAG, esc, afsprakenOp, takenOp, takenZonder, teLaat, voorbij, loopt, titelVan, wieTekst, afspraakRij, taakRij, kortDag, plus, lid, LEDEN, boodschappen, ICOON, isBezet, min, nuMin } = TP;
  const vk = S.vk.overzicht;
  const uur = new Date().getHours();
  const groet = uur < 12 ? 'Goedemorgen' : uur < 18 ? 'Goedemiddag' : 'Goedenavond';
  const vandaag = afsprakenOp(VANDAAG);
  const nogTe = vandaag.filter(a => !a.heleDag && !voorbij(a));
  const laat = teLaat();
  const samenvatting = [nogTe.length ? `Nog ${nogTe.length} ${nogTe.length === 1 ? 'afspraak' : 'afspraken'} vandaag` : 'Geen afspraken meer vandaag', laat.length ? `<span class="label-laat">${laat.length} ${laat.length === 1 ? 'taak' : 'taken'} te laat</span>` : ''].filter(Boolean).join(' · ');

  // Komende afspraken met een tijd: vandaag en de komende 7 dagen, de eerste van vandaag als nadruk.
  const komend = [];
  for (let n = 0; n < 8 && komend.length < 6; n++) { const d = plus(VANDAAG, n); afsprakenOp(d).filter(a => !a.heleDag && !voorbij(a)).forEach(a => komend.push(a)); }
  const nadruk = komend[0] && komend[0].op === VANDAAG ? komend[0] : null;
  const rijen = (nadruk ? komend.slice(1) : komend).slice(0, 3);
  const heleDag = vandaag.filter(a => a.heleDag);

  const kop = `<header class="kop" style="display:flex;align-items:flex-start;gap:8px"><div style="flex:1;min-width:0">
      <p class="datum">${TP.hoofd(TP.langeDatum(VANDAAG))}</p><h1>${groet}, Eva</h1><p class="sub">${samenvatting}</p></div>
      ${filter === 'knop' ? `<button class="icoon vlak" data-actie="filter" aria-label="Gezin: ${esc(TP.filterNaam())}" style="margin-top:22px;${S.filter.size ? 'background:var(--accent);color:var(--accent-inkt)' : ''}">${ICOON.mensen}</button>` : ''}
    </header>`;
  const chips = filter === 'chips' ? TP.filterChips() : '';
  const filterMelding = filter === 'knop' && S.filter.size ? `<p class="stil" style="margin:0 20px">Alleen: ${esc(TP.filterNaam())} · <button class="link" data-set="" style="min-height:30px;font-size:15px">toon iedereen</button></p>` : '';
  const balk = invoerBalk ? `<div style="margin:12px 16px 0"><button type="button" data-plus class="invoer-veld" style="text-align:left;color:var(--inkt-3);display:flex;align-items:center;gap:8px;background:var(--vlak)">${ICOON.plus.replace('<svg', '<svg width="20" height="20"')}Wat moet er gebeuren?</button></div>` : '';

  let wie = '';
  if (wieIsWaar) {
    const regels = LEDEN.filter(l => S.filter.size === 0 || S.filter.has(l.id)).map(l => {
      const van = vandaag.filter(a => !a.heleDag && (a.wie.includes(l.id) || a.wie.length === 0));
      const nu = van.find(loopt), straks = van.find(a => !voorbij(a) && !loopt(a));
      const tekst = nu ? `<b>Nu</b> ${esc(titelVan(nu))} <span class="stil">tot ${nu.eind}</span>` : straks ? `<b>${straks.start}</b> ${esc(titelVan(straks))}` : '<span class="stil">Niets meer vandaag</span>';
      return `<button class="rij" ${nu || straks ? `data-open="${(nu || straks).bron.id}" data-op="${VANDAAG}"` : ''}><span class="avatar" style="--k:${l.k}">${l.naam[0]}</span><span class="tekst"><span class="titel" style="font-weight:600">${l.naam}</span><span class="onder" style="color:var(--inkt)">${tekst}</span></span></button>`;
    }).join('');
    wie = `<section class="sectie"><div class="sectie-kop"><h2>Wie is waar</h2><button data-tab="agenda">Agenda ›</button></div><div class="kaart lijst">${regels}</div></section>`;
  }

  let afspraken = '';
  if (vk.afspraken && !wieIsWaar && (komend.length || heleDag.length)) {
    afspraken = `<section class="sectie"><div class="sectie-kop"><h2>Afspraken</h2><button data-tab="agenda">Agenda ›</button></div>
      ${nadruk ? `<button class="straks" data-open="${nadruk.bron.id}" data-op="${nadruk.op}"><div class="lbl">${loopt(nadruk) ? 'Nu' : 'Straks'} · ${nadruk.start}–${nadruk.eind || ''}</div><div class="t">${isBezet(nadruk) ? TP.SLOT : ''}${esc(titelVan(nadruk))}</div><div class="s">${esc(wieTekst(nadruk.wie))}${!isBezet(nadruk) && nadruk.plek ? ' · ' + esc(nadruk.plek) : ''}</div></button>` : ''}
      ${rijen.length ? `<div class="kaart lijst">${rijen.map(a => afspraakRij(a, { dag: kortDag(a.op), compact: true })).join('')}</div>` : ''}
      ${heleDag.length ? `<p class="stil" style="margin:8px 4px 0">Hele dag: ${heleDag.map(a => esc(titelVan(a))).join(', ')}</p>` : ''}</section>`;
  } else if (vk.afspraken && wieIsWaar && heleDag.length) {
    afspraken = `<p class="stil" style="margin:8px 20px 0">Hele dag: ${heleDag.map(a => esc(titelVan(a))).join(', ')}</p>`;
  }

  let taken = '';
  if (vk.taken) {
    const open = [...laat, ...takenOp(VANDAAG).filter(t => !t.klaar), ...takenZonder().filter(t => !t.klaar)];
    const klaar = takenOp(VANDAAG).filter(t => t.klaar);
    if (open.length || klaar.length) taken = `<section class="sectie"><div class="sectie-kop"><h2>Te doen</h2><button data-actie="alle-taken">Alle taken ›</button></div>
      <div class="kaart lijst">${open.slice(0, 5).map(t => taakRij(t, { label: t.datum ? '' : 'geen datum' })).join('')}</div>
      ${open.length > 5 ? `<p class="stil" style="margin:8px 4px 0">Nog ${open.length - 5} · <button class="link" data-actie="alle-taken" style="min-height:30px;font-size:15px">alle taken</button></p>` : ''}
      ${klaar.length ? `<p class="stil" style="margin:6px 4px 0">${klaar.length} afgerond vandaag</p>` : ''}</section>`;
  }
  const open = boodschappen.filter(b => !b.klaar);
  const bood = vk.boodschappen && open.length ? `<section class="sectie"><div class="sectie-kop"><h2>Boodschappen</h2><button data-tab="boodschappen">Lijst ›</button></div><p style="margin:0 4px">${open.slice(0, 4).map(b => esc(b.naam)).join(', ')}${open.length > 4 ? ` <span class="stil">en nog ${open.length - 4}</span>` : ''}</p></section>` : '';
  const verder = vk.verder ? `<section class="sectie">
      ${!S.weggeklikt ? `<div class="meedenker"><p>Morgen 19:30 Ouderavond. <b>Oppas regelen?</b></p><button class="knop" data-actie="meedenk-ja">Op mijn lijst</button><button class="knop zacht" data-actie="meedenk-nee" aria-label="Niet nodig">Nee</button></div>` : ''}
      <button class="kaart rij" data-actie="stub" style="margin-top:10px;border:0">${ICOON.koffer.replace('<svg', '<svg width="22" height="22"')}<span class="tekst"><span class="titel">Kerst op Texel · over 9 dagen</span><span class="onder">1 voorbereiding open</span></span>›</button></section>` : '';
  return kop + chips + filterMelding + balk + wie + afspraken + taken + bood + verder
    + `<p class="proef-uitleg">Pas aan wat hier staat via <button class="link" data-actie="voorkeuren" style="min-height:30px;font-size:13.5px">Persoonlijk</button>. Alle namen en afspraken zijn verzonnen.</p>`;
}
/** Acties die alle varianten op het Overzicht delen. */
function TPOverzichtActie(actie, zetTaken) {
  if (actie === 'meedenk-ja') { TP.items.push({ id: 'tx' + Date.now(), soort: 'taak', titel: 'Oppas regelen voor de ouderavond', datum: TP.VANDAAG, voor: TP.IK, klaar: false }); TP.S.weggeklikt = true; TP.toast('Op je lijst voor vandaag gezet'); TP.render(); return true; }
  if (actie === 'meedenk-nee') { TP.S.weggeklikt = true; TP.render(); return true; }
  if (actie === 'alle-taken') { TP.S.scherm = 'agenda'; zetTaken(); TP.render(); return true; }
  return false;
}
