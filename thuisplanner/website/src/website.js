// Thuisplanner-website: de twee voorbeelden op de homepage (de telefoon en de slimme +). Alles is fictief en leeft alleen
// in het geheugen van deze pagina: niets wordt bewaard, verstuurd of met de app verbonden. Wat iemand typt, komt alleen als
// tekst op het scherm (textContent), nooit als HTML.
(function () {
  'use strict';
  var telefoon = document.getElementById('phone');
  var scherm = document.getElementById('phonescreen');
  var plus = document.getElementById('quickadd');
  if (!telefoon || !scherm || !plus) return;
  var SVG = 'http://www.w3.org/2000/svg';
  var alle = function (kiezer, in_) { return Array.prototype.slice.call((in_ || document).querySelectorAll(kiezer)); };

  /** Een element met eigenschappen en inhoud (tekst of elementen). */
  function el(soort, eigenschappen) {
    var e = document.createElement(soort);
    Object.keys(eigenschappen || {}).forEach(function (k) {
      if (eigenschappen[k] !== null && eigenschappen[k] !== false) e.setAttribute(k, eigenschappen[k] === true ? '' : eigenschappen[k]);
    });
    Array.prototype.slice.call(arguments, 2).forEach(function (kind) { if (kind !== null && kind !== undefined) e.append(kind); });
    return e;
  }
  function icoon(naam) {
    var s = document.createElementNS(SVG, 'svg'), u = document.createElementNS(SVG, 'use');
    s.setAttribute('class', 'i'); s.setAttribute('aria-hidden', 'true'); u.setAttribute('href', '#i-' + naam);
    s.append(u);
    return s;
  }

  // ===== De telefoon =====
  var stand = { scherm: 'today', weergave: 'Overzicht', agenda: 'Dag' };
  var taken = [['Was opvouwen', 'Julia', false], ['Schooltas klaarzetten', 'Milan', false], ['Plant water geven', 'Samen', true]];
  var boodschappen = [['Melk', 'Zuivel', false], ['Brood', 'Bakkerij', false], ['Appels', 'Groente & fruit', true], ['Pasta', 'Voorraadkast', true], ['Yoghurt', 'Zuivel', true]];
  var afspraken = [['09:00', 'Sporten', 'Milan'], ['15:00', 'School ophalen', 'Julia'], ['17:30', 'Samen eten', 'Iedereen']];
  var LIJST = { taken: taken, boodschappen: boodschappen };
  var open = function (lijst) { return lijst.filter(function (x) { return !x[2]; }); };
  var aantal = function (n, een, meer) { return n + ' ' + (n === 1 ? een : meer); };

  function kaart(titel, toon) {
    var k = el('div', { class: 'phonecard' + (toon ? ' ' + toon : '') }, el('b', {}, titel));
    Array.prototype.slice.call(arguments, 2).forEach(function (r) { k.append(typeof r === 'string' ? el('small', {}, r) : r); });
    return k;
  }
  function telling(titel, toon, n, woord, regel) {
    var k = el('div', { class: 'phonecard' + (toon ? ' ' + toon : '') }, el('b', {}, titel), el('span', { class: 'large' }, String(n)), ' ' + woord);
    if (regel) k.append(el('hr'), el('small', {}, regel));
    return k;
  }
  function rij(tijd, titel, sub) {
    return el('div', { class: 'phone-row' }, el('span', { class: 'time' }, tijd), el('span', {}, el('b', {}, titel), el('small', {}, sub)));
  }
  function lijst(kinderen) { var l = el('div', { class: 'phone-list' }); kinderen.forEach(function (k) { l.append(k); }); return l; }
  function agendaRijen() { return lijst(afspraken.map(function (a) { return rij(a[0], a[1], a[2]); })); }
  function afvinklijst(soort) {
    return lijst(LIJST[soort].map(function (x, n) {
      return el('button', { type: 'button', class: 'phone-check' + (x[2] ? ' done' : ''), 'data-check': soort, 'data-index': n, 'data-focus': soort + n, 'aria-pressed': String(x[2]) },
        el('span', { class: 'checkmark' }, icoon('vinkje')), el('span', {}, el('b', {}, x[0]), el('small', {}, x[1])));
    }));
  }
  function titel(t) { return el('p', { class: 'phonetitle' }, t, el('span', { class: 'punt' }, '.')); }
  function uitleg(t) { return el('p', { class: 'phonedesc' }, t); }

  var SCHERMEN = {
    today: function () {
      var basis = [el('div', { class: 'phone-sublabel' }, 'Dinsdag 12 januari ', el('b', {}, stand.weergave)), titel('Ons overzicht'), uitleg('Goedemorgen, Julia. Dit hebben jullie vandaag gepland.')];
      var t = open(taken).length, b = open(boodschappen);
      if (stand.weergave === 'Tijdlijn') return basis.concat(agendaRijen(), kaart('Taken', 'peach', aantal(t, 'openstaande taak', 'openstaande taken')));
      if (stand.weergave === 'Gezinsfocus') return basis.concat(kaart('Julia', 'lavender', '15:00 · School ophalen'), kaart('Milan', 'blue', '09:00 · Sporten'), kaart('Samen', '', '17:30 · Samen eten'));
      if (stand.weergave === 'Compact') return basis.concat(lijst([rij(icoon('agenda'), 'Agenda', aantal(afspraken.length, 'afspraak', 'afspraken')), rij(icoon('taken'), 'Taken', t + ' open'),
        rij(icoon('boodschappen'), 'Boodschappen', b.length + ' te halen'), rij(icoon('verjaardag'), 'Verjaardagen', 'Oma over 4 dagen')]));
      return basis.concat(telling('Agenda', 'blue', afspraken.length, afspraken.length === 1 ? 'afspraak' : 'afspraken', afspraken[0][0] + ' · ' + afspraken[0][1]),
        telling('Boodschappen', '', b.length, 'te halen', b.length ? b[0][0] : 'Alles gehaald'), telling('Taken', 'peach', t, 'open'));
    },
    agenda: function () {
      var keuze = el('div', { class: 'phone-tabs', role: 'group', 'aria-label': 'Agendaweergave' });
      ['Dag', 'Week', 'Maand'].forEach(function (m) {
        keuze.append(el('button', { type: 'button', 'data-agenda': m, 'data-focus': 'agenda' + m, class: stand.agenda === m ? 'active' : null, 'aria-pressed': String(stand.agenda === m) }, m));
      });
      var basis = [el('div', { class: 'phone-sublabel' }, 'Januari 2027'), titel('Agenda'), keuze];
      if (stand.agenda === 'Dag') return basis.concat(uitleg('Dinsdag 12 januari'), agendaRijen());
      if (stand.agenda === 'Week') {
        return basis.concat(kaart('Ma 11', 'blue', 'Werkdag · Julia'),
          kaart.apply(null, ['Di 12', ''].concat(afspraken.map(function (a) { return a[0] + ' · ' + a[1]; }))), kaart('Za 16', 'lavender', 'Verjaardag oma'));
      }
      var maand = el('div', { class: 'maand' });
      ['Ma', 'Di', 'Wo', 'Do', 'Vr', 'Za', 'Zo'].forEach(function (d) { maand.append(el('b', {}, d)); });
      for (var leeg = 0; leeg < 4; leeg++) maand.append(el('span'));
      for (var dag = 1; dag <= 31; dag++) maand.append(el('span', { class: dag === 12 || dag === 16 ? 'bezet' : null }, String(dag)));
      return basis.concat(maand, kaart('Uitgelicht', '', '12 jan · ' + aantal(afspraken.length, 'afspraak', 'afspraken'), '16 jan · Verjaardag oma'));
    },
    tasks: function () { return [titel('Taken'), uitleg(aantal(open(taken).length, 'openstaande taak', 'openstaande taken') + ' · vink af wat klaar is.'), afvinklijst('taken')]; },
    groceries: function () { return [titel('Boodschappen'), uitleg((boodschappen.length - open(boodschappen).length) + ' van ' + boodschappen.length + ' gehaald · vink samen af.'), afvinklijst('boodschappen')]; },
    more: function () {
      return [titel('Meer'), uitleg('Alles wat thuis samenkomt.'), kaart('Verjaardagen', 'lavender', 'Oma · 16 januari · elk jaar in de agenda'), kaart('Vakanties', 'peach', 'Weekend weg · paklijst'),
        kaart('Spullen & documenten', 'blue', 'Fiets · garantie en gegevens'), kaart('Taken', '', aantal(open(taken).length, 'openstaande taak', 'openstaande taken')),
        el('button', { type: 'button', class: 'phone-row', 'data-screen': 'tasks' }, el('b', {}, 'Bekijk taken'))];
    },
  };

  /** Tekent het scherm. Bij een ander scherm begint het bovenaan met een korte overgang; na afvinken blijft de focus staan. */
  function teken(ander) {
    var focus = scherm.contains(document.activeElement) ? document.activeElement.getAttribute('data-focus') : null;
    var hadFocus = scherm.contains(document.activeElement);
    scherm.replaceChildren.apply(scherm, SCHERMEN[stand.scherm]());
    scherm.classList.remove('wissel');
    if (ander) { void scherm.offsetWidth; scherm.classList.add('wissel'); scherm.scrollTop = 0; }
    alle('.featuretab').forEach(function (b) {
      var aan = b.dataset.screen === stand.scherm;
      b.classList.toggle('active', aan); b.setAttribute('aria-selected', String(aan)); b.tabIndex = aan ? 0 : -1;
    });
    alle('.phonenav [data-screen]').forEach(function (b) {
      var aan = b.dataset.screen === stand.scherm;
      b.classList.toggle('selected', aan);
      if (aan) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
    });
    alle('[data-view]').forEach(function (b) {
      var aan = b.dataset.view === stand.weergave;
      b.classList.toggle('chosen', aan); b.setAttribute('aria-pressed', String(aan));
    });
    scherm.setAttribute('aria-labelledby', 'tab-' + stand.scherm);
    if (hadFocus) (focus && scherm.querySelector('[data-focus="' + focus + '"]') || scherm).focus({ preventScroll: true });
  }
  function naar(s) { sluitSnel(false); stand.scherm = s; teken(true); }

  // Snel toevoegen, in de telefoon.
  var snel = null;
  function sluitSnel(focus) { if (!snel) return; snel.remove(); snel = null; plus.setAttribute('aria-expanded', 'false'); if (focus) plus.focus(); }
  function openSnel() {
    var tekst = el('input', { id: 'quick-text', type: 'text', maxlength: 60, autocomplete: 'off', placeholder: 'Bijv. appels', 'aria-describedby': 'quick-error' });
    var soort = el('select', { id: 'quick-type' }, el('option', {}, 'Boodschappen'), el('option', {}, 'Taken'), el('option', {}, 'Agenda'));
    var fout = el('p', { id: 'quick-error', role: 'alert' });
    var klaar = el('button', { type: 'button' }, 'Toevoegen'), stop = el('button', { type: 'button', class: 'cancel' }, 'Annuleren');
    snel = el('div', { class: 'quickform', role: 'group', 'aria-label': 'Snel toevoegen' }, el('p', { class: 'phonetitle' }, 'Snel toevoegen'), el('p', {}, 'Probeer een voorbeelditem.'),
      el('label', { for: 'quick-text' }, 'Wat wil je toevoegen?'), tekst, el('label', { for: 'quick-type' }, 'Onderdeel'), soort, klaar, stop, fout);
    function bewaar() {
      var t = tekst.value.trim();
      if (!t) { fout.textContent = 'Vul eerst iets in.'; tekst.focus(); return; }
      if (soort.value === 'Boodschappen') { boodschappen.push([t, 'Overig', false]); stand.scherm = 'groceries'; }
      else if (soort.value === 'Taken') { taken.push([t, 'Samen', false]); stand.scherm = 'tasks'; }
      else { afspraken.push(['—', t, 'Tijd niet ingesteld']); stand.scherm = 'agenda'; stand.agenda = 'Dag'; }
      sluitSnel(true); teken(true); scherm.scrollTop = scherm.scrollHeight;
    }
    klaar.addEventListener('click', bewaar);
    stop.addEventListener('click', function () { sluitSnel(true); });
    tekst.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); bewaar(); } });
    snel.addEventListener('keydown', function (e) { if (e.key === 'Escape') sluitSnel(true); });
    telefoon.insertBefore(snel, telefoon.querySelector('.phonenav'));
    plus.setAttribute('aria-expanded', 'true');
    tekst.focus({ preventScroll: true });
  }
  plus.setAttribute('aria-expanded', 'false');
  plus.addEventListener('click', function () { if (snel) sluitSnel(true); else openSnel(); });

  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('button');
    if (!b) return;
    var d = b.dataset;
    if (d.screen) naar(d.screen);
    if (d.view) { stand.weergave = d.view; naar('today'); }
    if (d.agenda) { stand.agenda = d.agenda; teken(false); }
    if (d.check) { var x = LIJST[d.check][Number(d.index)]; x[2] = !x[2]; teken(false); }
    if (d.color) {
      alle('[data-color]').forEach(function (k) {
        telefoon.classList.toggle('kleur-' + k.dataset.color, k === b);
        k.classList.toggle('selected', k === b); k.setAttribute('aria-pressed', String(k === b));
      });
    }
  });
  // De tabs met de pijltjestoetsen, zoals een tablist hoort te werken.
  document.querySelector('.featuretabs').addEventListener('keydown', function (e) {
    var tabs = alle('.featuretab'), n = tabs.indexOf(document.activeElement);
    var stap = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    var doel = e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : stap ? (n + stap + tabs.length) % tabs.length : -1;
    if (n < 0 || doel < 0) return;
    e.preventDefault(); naar(tabs[doel].dataset.screen); tabs[doel].focus();
  });

  // ===== De slimme + : een eenvoudige, lokale herkenning ter illustratie. Niet de herkenning van de echte app. =====
  var invoer = document.getElementById('smartinput'), uitkomst = document.getElementById('smartresult');
  var chips = alle('[data-example]');
  var ONDERDELEN = ['Boodschappen', 'Taken', 'Agenda', 'Verjaardagen'];
  var DAG = /\b(vandaag|morgen|overmorgen|maandag|dinsdag|woensdag|donderdag|vrijdag|zaterdag|zondag)\b/i;
  var HERKEN = {
    Boodschappen: /\b(melk|brood|appels?|bananen?|yoghurt|pasta|eieren|kaas|boter|rijst|koffie)\b/i,
    Agenda: /\b(tandarts|dokter|afspraak|vergadering|sporten|school ophalen)\b/i,
    Taken: /\b(stofzuigen|afwassen|opruimen|wassen|was opvouwen|water geven|schoonmaken)\b/i,
    Verjaardagen: /\b(verjaardag|jarig)\b/i,
  };
  var UITLEG = {
    Boodschappen: 'Een item voor jullie gezamenlijke lijst.', Taken: 'Een taak voor het huishouden.',
    Agenda: 'Controleer de afspraak, datum en tijd.', Verjaardagen: 'Controleer de persoon en datum.',
  };
  function herken(t) {
    var soorten = ONDERDELEN.filter(function (o) { return HERKEN[o].test(t); });
    var soort = soorten.length === 1 ? soorten[0] : '';
    var tekst = soort ? UITLEG[soort] : 'De demo weet nog niet zeker waar dit bij hoort. Kies zelf een onderdeel.';
    if (soort === 'Boodschappen' && DAG.test(t)) tekst = 'Een boodschap met een dag vraagt een extra keuze. In deze demo blijft de dag in de tekst staan.';
    if (soort === 'Taken' && /\b(elke|iedere|wekelijks|dagelijks)\b/i.test(t)) tekst = 'Een herhaling vereist extra controle. De volledige tekst blijft intact.';
    return { soort: soort, uitleg: tekst, dag: (t.match(DAG) || [])[0], tijd: (t.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/) || [])[0] };
  }
  function toon(goed) {
    uitkomst.className = 'smartresult' + (goed ? ' good' : '');
    uitkomst.replaceChildren.apply(uitkomst, Array.prototype.slice.call(arguments, 1).filter(Boolean));
  }
  function voorstel() {
    var t = invoer.value.trim();
    if (!t) { toon(false, el('p', {}, 'Typ eerst iets dat je wilt toevoegen.')); return; }
    var h = herken(t), gelezen = null;
    if (h.soort === 'Agenda' && (h.dag || h.tijd)) {
      gelezen = el('div', { class: 'smartparsed' }, h.dag ? el('span', {}, 'Dag', el('b', {}, h.dag)) : null, h.tijd ? el('span', {}, 'Tijd', el('b', {}, h.tijd)) : null);
    }
    var keuze = el('select', { id: 'smartkind' }, el('option', { value: '' }, 'Kies onderdeel'));
    ONDERDELEN.forEach(function (o) { keuze.append(el('option', { selected: h.soort === o }, o)); });
    var knop = el('button', { type: 'button', class: 'knop knop-hoofd', id: 'smartconfirm', disabled: !h.soort }, 'Toevoegen in demo');
    keuze.addEventListener('change', function () { knop.disabled = !keuze.value; });
    knop.addEventListener('click', function () {
      toon(true, el('p', { class: 'sampletag' }, 'Voorbeeld afgerond'), el('p', { class: 'smarttitel' }, t), el('p', {}, 'Toegevoegd aan ' + keuze.value.toLowerCase() + ' in dit voorbeeld.'),
        el('p', {}, 'Er is niets opgeslagen. Probeer gerust een andere zin.'));
      invoer.focus({ preventScroll: true });
    });
    toon(false, el('p', { class: 'sampletag' }, h.soort ? 'Voorbeeldvoorstel' : 'Even checken'), el('p', { class: 'smarttitel' }, t), el('p', {}, h.uitleg), gelezen,
      el('div', { class: 'smarttype' }, el('label', { for: 'smartkind' }, 'Onderdeel'), keuze), knop);
  }
  function kiesChip(welke) { chips.forEach(function (c) { c.classList.toggle('selected', c === welke); c.setAttribute('aria-pressed', String(c === welke)); }); }
  chips.forEach(function (c) { c.addEventListener('click', function () { invoer.value = c.dataset.example; kiesChip(c); voorstel(); }); });
  document.getElementById('smartshow').addEventListener('click', voorstel);
  invoer.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); voorstel(); } });
  invoer.addEventListener('input', function () { kiesChip(null); toon(false, el('p', {}, 'Bekijk het voorstel voor je nieuwe invoer.')); });
  invoer.value = 'Melk';
  kiesChip(chips[0]);
  voorstel();
})();
