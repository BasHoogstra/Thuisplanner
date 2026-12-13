/* Agenda-prototypes A/B/C (13 december 2026): gedeelde gegevens, regels en vensters.
   Alleen een ontwerpproef: fictief gezin (Familie De Boer), niets wordt opgeslagen of verstuurd.
   Alle drie de varianten gebruiken exact dezelfde afspraken, taken en boodschappen (relatief aan vandaag). */
'use strict';
const TP = (() => {
  // ---------- Datums ----------
  const pad = n => String(n).padStart(2, '0');
  const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const van = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const plus = (s, n) => { const d = van(s); d.setDate(d.getDate() + n); return iso(d); };
  const wd = s => ((van(s).getDay() + 6) % 7) + 1; // 1 = maandag … 7 = zondag
  const maandag = s => plus(s, 1 - wd(s));
  const plusMaand = (s, n) => { const d = van(s); return iso(new Date(d.getFullYear(), d.getMonth() + n, 1)); };
  const nuD = new Date();
  const VANDAAG = iso(nuD);
  const nuMin = () => { const n = new Date(); return n.getHours() * 60 + n.getMinutes(); };
  const WD_KORT = ['', 'ma', 'di', 'wo', 'do', 'vr', 'za', 'zo'];
  const WD_LANG = ['', 'maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag', 'zondag'];
  const MAANDEN = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'];
  const hoofd = s => s.charAt(0).toUpperCase() + s.slice(1);
  const langeDatum = s => `${WD_LANG[wd(s)]} ${van(s).getDate()} ${MAANDEN[van(s).getMonth()]}`;
  const dagNaam = s => {
    const n = Math.round((van(s) - van(VANDAAG)) / 864e5);
    return n === 0 ? 'Vandaag' : n === 1 ? 'Morgen' : n === -1 ? 'Gisteren' : hoofd(langeDatum(s));
  };
  const kortDag = s => s === VANDAAG ? 'Vandaag' : s === plus(VANDAAG, 1) ? 'Morgen' : `${WD_KORT[wd(s)]} ${van(s).getDate()}`;
  const min = t => t ? Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5)) : null;
  const tijd = m => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
  const weekNr = s => { const d = van(s); d.setDate(d.getDate() + 4 - (wd(s))); const j = new Date(d.getFullYear(), 0, 1); return Math.ceil(((d - j) / 864e5 + 1) / 7); };

  // ---------- Het fictieve gezin ----------
  const LEDEN = [
    { id: 'eva', naam: 'Eva', k: 'var(--lid-1)', soort: 'ouder' },
    { id: 'thomas', naam: 'Thomas', k: 'var(--lid-2)', soort: 'ouder' },
    { id: 'lotte', naam: 'Lotte', k: 'var(--lid-3)', soort: 'kind' },
    { id: 'daan', naam: 'Daan', k: 'var(--lid-4)', soort: 'kind' },
  ];
  const IK = 'eva';
  const lid = id => LEDEN.find(l => l.id === id);
  const T = n => plus(VANDAAG, n);
  let volg = 1; const id = p => `${p}${volg++}`;
  // Afspraken: wie [] = het hele gezin. prive + eigenaar ≠ ik → "Bezet" (in de app dwingt de server dit af).
  const A = (titel, datum, start, eind, wie, extra = {}) => ({ id: id('a'), soort: 'afspraak', titel, datum, start, eind, wie, plek: '', ...extra });
  const items = [
    A('Tandarts', T(0), '08:30', '09:00', ['daan', 'eva'], { plek: 'Tandartspraktijk De Linde' }),
    A('Lunch met Femke', T(0), '12:30', '13:30', ['eva'], { plek: 'Café Zuid' }),
    A('Overleg', T(0), '15:00', '16:00', ['thomas'], { prive: true, eigenaar: 'thomas' }),
    A('Zwemles', T(0), '16:00', '16:45', ['daan'], { plek: 'Sportfondsenbad', herhaal: 'week' }),
    A('Pizza bakken met de buren', T(0), '18:00', '20:00', [], {}),
    A('Yoga', T(-1), '20:00', '21:00', ['eva'], { plek: 'Studio Licht' }),
    A('Kerstviering school', T(-3), '17:30', '19:00', ['lotte', 'daan'], { plek: 'De Regenboog' }),
    A('Voetbaltraining', T(1), '15:30', '16:45', ['lotte'], { plek: 'Sportpark Noord', herhaal: 'week' }),
    A('Ouderavond groep 4', T(1), '19:30', '20:30', ['eva', 'thomas'], { plek: 'De Regenboog' }),
    A('Oud papier aan de straat', T(2), null, null, [], { heleDag: true }),
    A('Overleg', T(2), '10:00', '12:00', ['thomas'], { prive: true, eigenaar: 'thomas' }),
    A('Pianoles', T(2), '16:15', '16:45', ['lotte'], { plek: 'Muziekschool', herhaal: 'week' }),
    A('Kapper', T(2), '16:00', '16:30', ['daan', 'thomas'], { plek: 'Knipkamer' }),
    A('Verjaardag Noor', T(3), null, null, ['lotte'], { heleDag: true }),
    A('Eten bij oma', T(3), '17:30', '20:00', [], { plek: 'Oma Ria' }),
    A('Voetbalwedstrijd', T(4), '09:30', '11:00', ['lotte', 'thomas'], { plek: 'Sportpark Noord', herhaal: 'week' }),
    A('Kinderfeestje Noor', T(4), '13:00', '16:00', ['lotte'], { plek: 'Speelparadijs' }),
    A('Brunch bij opa en oma', T(5), '11:00', '13:00', [], {}),
    A('Hardlopen', T(6), '19:30', '20:30', ['eva'], { herhaal: 'week' }),
    A('Tandarts', T(8), '10:15', '10:45', ['thomas'], {}),
    A('Kerst op Texel', T(9), null, null, [], { heleDag: true, tot: T(13), vakantie: true, plek: 'De Koog' }),
    A('Kerstdiner', T(12), '17:00', '21:00', [], { plek: 'Huisje 12' }),
    A('Oma Ria jarig', T(16), null, null, [], { heleDag: true }),
    A('Schoolstart', T(20), '08:30', '09:00', ['lotte', 'daan'], {}),
  ];
  const K = (titel, datum, voor, extra = {}) => ({ id: id('t'), soort: 'taak', titel, datum, voor, klaar: false, ...extra });
  items.push(
    K('Toestemmingsformulier schoolreis', T(-1), null),
    K('Groene container buiten zetten', T(0), 'thomas'),
    K('Cadeautje voor Noor kopen', T(0), 'eva'),
    K('Plantenbak water geven', T(0), 'lotte', { klaar: true }),
    K('Fietsband Lotte plakken', T(2), 'thomas'),
    K('Gymtas wassen', T(4), 'eva'),
    K('Kattenoppas vragen voor Texel', null, 'eva', { vakantie: 'Kerst op Texel' }),
    K('Aanslag gemeentebelasting nakijken', null, null),
    K('Dakgoot schoonmaken', null, 'thomas', { plan: 'Huis winterklaar' }),
  );
  const boodschappen = ['Melk', 'Pizzadeeg', 'Mozzarella', 'Tomaten', 'Bananen', 'Cadeaupapier'].map(n => ({ id: id('b'), naam: n, klaar: false }));

  // ---------- Toestand (alleen in het geheugen) ----------
  const opgeslagen = (() => { try { return JSON.parse(sessionStorage.getItem('tp-proef-vk') || 'null'); } catch { return null; } })();
  const S = {
    scherm: 'overzicht',
    filter: new Set(),            // leeg = iedereen
    datum: VANDAAG,
    vk: Object.assign({
      startscherm: 'overzicht', agendaWeergave: null, wie: 'iedereen', takenInAgenda: true, tekst: 'normaal',
      overzicht: { afspraken: true, taken: true, boodschappen: true, verder: true },
    }, opgeslagen || {}),
    weggeklikt: false,
  };
  const bewaarVk = () => { try { sessionStorage.setItem('tp-proef-vk', JSON.stringify(S.vk)); } catch { /* proef */ } };

  // ---------- Regels ----------
  const isBezet = a => a.prive && a.eigenaar !== IK;
  const titelVan = a => isBezet(a) ? 'Bezet' : a.titel;
  const kleurVan = wie => !wie || wie.length === 0 ? 'var(--lid-0)' : wie.length === 1 ? lid(wie[0]).k : 'var(--lid-0)';
  const kleurAfspraak = a => a.wie.length === 1 ? lid(a.wie[0]).k : a.wie.length === 0 ? 'var(--lid-0)' : lid(a.wie[0]).k;
  const wieTekst = wie => !wie || wie.length === 0 ? 'Iedereen' : wie.map(w => lid(w).naam).join(', ');
  const pastA = a => S.filter.size === 0 || a.wie.length === 0 || a.wie.some(w => S.filter.has(w));
  // O7 (besluit 26 oktober): een taak zonder persoon is gezamenlijk en blijft bij elk filter zichtbaar.
  const pastT = t => S.filter.size === 0 || !t.voor || S.filter.has(t.voor);
  const opDag = (a, d) => {
    if (a.tot) return d >= a.datum && d <= a.tot;
    if (a.herhaal === 'week') return d >= a.datum && wd(d) === wd(a.datum) && !(a.uitz || []).includes(d);
    return a.datum === d;
  };
  const afsprakenOp = (d, metFilter = true) => items.filter(i => i.soort === 'afspraak' && opDag(i, d) && (!metFilter || pastA(i)))
    .map(a => ({ ...a, op: d, bron: a }))
    .sort((x, y) => (x.heleDag ? -1 : 0) - (y.heleDag ? -1 : 0) || (min(x.start) ?? 0) - (min(y.start) ?? 0));
  const takenOp = (d, metFilter = true) => items.filter(i => i.soort === 'taak' && i.datum === d && (!metFilter || pastT(i)));
  const takenZonder = () => items.filter(i => i.soort === 'taak' && !i.datum && pastT(i));
  const teLaat = () => items.filter(i => i.soort === 'taak' && i.datum && i.datum < VANDAAG && !i.klaar && pastT(i));
  const voorbij = (a) => a.op < VANDAAG || (a.op === VANDAAG && !a.heleDag && min(a.eind || a.start) <= nuMin());
  const loopt = a => a.op === VANDAAG && !a.heleDag && min(a.start) <= nuMin() && min(a.eind || a.start) > nuMin();
  const drukte = d => afsprakenOp(d).length + takenOp(d).filter(t => !t.klaar).length;

  // ---------- Hulpmiddelen ----------
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const $ = (sel, r = document) => r.querySelector(sel);
  const ICOON = {
    overzicht: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/></svg>',
    agenda: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>',
    boodschappen: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M5 8h14l-1.2 11.2a2 2 0 0 1-2 1.8H8.2a2 2 0 0 1-2-1.8L5 8Z"/><path d="M9 8V6.5a3 3 0 0 1 6 0V8"/></svg>',
    meer: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="1.9"/><circle cx="12" cy="12" r="1.9"/><circle cx="19" cy="12" r="1.9"/></svg>',
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
    links: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>',
    rechts: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg>',
    lijst: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/></svg>',
    mensen: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><circle cx="9" cy="8" r="3.2"/><path d="M3 19c.8-3.2 3.2-5 6-5s5.2 1.8 6 5"/><circle cx="17" cy="9" r="2.4"/><path d="M16.5 14.2c2.3.2 3.9 1.8 4.5 4.3"/></svg>',
    weergave: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><rect x="3.5" y="4" width="17" height="16" rx="3"/><path d="M3.5 9.5h17M9 9.5V20"/></svg>',
    zoek: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>',
    koffer: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3.5" y="7" width="17" height="12.5" rx="2.5"/><path d="M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7"/></svg>',
  };
  const SLOT = '<svg class="slot" viewBox="0 0 12 13" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="1.5" y="5.5" width="9" height="6.5" rx="1.5"/><path d="M3.5 5.5V4a2.5 2.5 0 0 1 5 0v1.5"/></svg>';

  // ---------- Venster (bottom sheet) met vegen om te sluiten ----------
  let vensterStapel = [];
  function venster(html, { opSluit } = {}) {
    const dek = document.createElement('div'); dek.className = 'dek';
    const v = document.createElement('div'); v.className = 'venster'; v.setAttribute('role', 'dialog'); v.setAttribute('aria-modal', 'true');
    v.innerHTML = `<div class="greep" aria-hidden="true"></div>${html}`;
    document.body.append(dek, v);
    requestAnimationFrame(() => { dek.classList.add('open'); v.classList.add('open'); });
    const sluit = () => { dek.classList.remove('open'); v.classList.remove('open'); v.style.transform = ''; setTimeout(() => { dek.remove(); v.remove(); }, 260); vensterStapel = vensterStapel.filter(x => x !== api); opSluit && opSluit(); };
    dek.onclick = sluit;
    let y0 = null, dy = 0;
    v.addEventListener('touchstart', e => { if (v.scrollTop <= 0) { y0 = e.touches[0].clientY; dy = 0; } }, { passive: true });
    v.addEventListener('touchmove', e => { if (y0 === null) return; dy = e.touches[0].clientY - y0; if (dy > 0) { v.style.transition = 'none'; v.style.transform = `translateY(${dy}px)`; } }, { passive: true });
    v.addEventListener('touchend', () => { if (y0 === null) return; v.style.transition = ''; if (dy > 110) sluit(); else v.style.transform = ''; y0 = null; });
    const api = { el: v, sluit }; vensterStapel.push(api);
    return api;
  }
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && vensterStapel.length) vensterStapel[vensterStapel.length - 1].sluit(); });

  let toastTimer;
  function toast(tekst, ongedaan) {
    document.querySelectorAll('.toast').forEach(t => t.remove());
    const t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status');
    t.innerHTML = `<span>${esc(tekst)}</span>${ongedaan ? '<button type="button">Ongedaan maken</button>' : ''}`;
    document.body.append(t); requestAnimationFrame(() => t.classList.add('open'));
    if (ongedaan) t.querySelector('button').onclick = () => { ongedaan(); t.remove(); render(); };
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.classList.remove('open'); setTimeout(() => t.remove(), 250); }, 4200);
  }

  // ---------- Rijen (één vorm voor een afspraak, overal gelijk) ----------
  function afspraakRij(a, { dag = null, compact = false } = {}) {
    const bez = isBezet(a);
    const tijdHtml = a.heleDag ? '<span class="tijd">hele dag</span>' : `<span class="tijd">${a.start}${compact ? '' : `<small>${a.eind || ''}</small>`}</span>`;
    return `<button type="button" class="rij${voorbij(a) ? ' voorbij' : ''}" data-open="${a.bron.id}" data-op="${a.op}">
      ${dag ? `<span class="tijd">${esc(dag)}<small>${a.heleDag ? 'hele dag' : a.start}</small></span>` : tijdHtml}
      <span class="streep" style="--k:${kleurAfspraak(a)}"></span>
      <span class="tekst"><span class="titel">${bez ? SLOT : ''}${esc(titelVan(a))}${a.herhaal && !bez ? '<span class="herhaal" aria-label="herhaalt">↻</span>' : ''}</span>
      ${!compact && !bez && a.plek ? `<span class="onder">${esc(a.plek)}</span>` : ''}</span>
      <span class="wie">${esc(wieTekst(a.wie))}</span></button>`;
  }
  function taakRij(t, { label = '' } = {}) {
    const k = t.voor ? lid(t.voor).k : 'var(--lijn-sterk)';
    const laat = t.datum && t.datum < VANDAAG && !t.klaar;
    const onder = [laat ? `<span class="label-laat">te laat · ${t.datum === plus(VANDAAG, -1) ? 'sinds gisteren' : kortDag(t.datum)}</span>` : label ? esc(label) : '',
      t.voor ? esc(lid(t.voor).naam) : 'Wie pakt het op?', t.plan ? `plan: ${esc(t.plan)}` : '', t.vakantie ? esc(t.vakantie) : ''].filter(Boolean).join(' · ');
    return `<div class="rij${t.klaar ? ' taak-klaar' : ''}"><button type="button" class="vink-knop" data-vink="${t.id}" aria-label="${t.klaar ? 'Niet afgerond' : 'Afvinken'}: ${esc(t.titel)}"><span class="rondje${t.klaar ? ' klaar' : ''}" style="--k:${k}"></span></button>
      <button type="button" class="tekst" data-open="${t.id}" style="text-align:left"><span class="titel">${esc(t.titel)}</span><span class="onder">${onder}</span></button></div>`;
  }

  // ---------- Tijdlijn (dagraster), met lang drukken + slepen om te verplaatsen ----------
  function tijdlijn(d, { kolommen = null, uurH = 54, van: vanUur = 6, tot: totUur = 23 } = {}) {
    const lijst = afsprakenOp(d).filter(a => !a.heleDag);
    const uren = []; for (let u = vanUur; u <= totUur; u++) uren.push(`<div class="uur"><span>${pad(u)}:00</span></div>`);
    const kol = kolommen || [{ id: '*', past: () => true }];
    const breedte = 100 / kol.length;
    let blokken = '';
    // In banen (variant C): een afspraak voor het hele gezin loopt als één brede band achter alle kolommen.
    if (kolommen) lijst.filter(a => a.wie.length === 0).forEach(a => {
      const s = min(a.start), e = min(a.eind) || s + 45; const top = (s - vanUur * 60) / 60 * uurH, h = Math.max(22, (e - s) / 60 * uurH - 2);
      blokken += `<button type="button" class="blok gezin" data-open="${a.bron.id}" data-op="${a.op}" style="--k:var(--lid-0);top:${top}px;height:${h}px;left:1px;width:calc(100% - 3px)"><b>${esc(titelVan(a))}</b><small>${a.start} · iedereen</small></button>`;
    });
    kol.forEach((k, ki) => {
      const hier = lijst.filter(a => k.past(a));
      // Overlap: verdeel in kolommetjes binnen deze kolom.
      const sporen = [];
      hier.forEach(a => {
        const s = min(a.start), e = min(a.eind) || s + 45;
        let i = sporen.findIndex(sp => sp.every(x => x.e <= s || x.s >= e)); if (i < 0) { sporen.push([]); i = sporen.length - 1; }
        sporen[i].push({ a, s, e });
      });
      sporen.forEach((sp, si) => sp.forEach(({ a, s, e }) => {
        const n = sporen.filter(o => o.some(x => !(x.e <= s || x.s >= e))).length;
        const w = breedte / Math.max(1, n), links = ki * breedte + w * Math.min(si, n - 1);
        const top = (s - vanUur * 60) / 60 * uurH, h = Math.max(22, (e - s) / 60 * uurH - 2);
        const bez = isBezet(a);
        blokken += `<button type="button" class="blok${bez ? ' bezet' : ''}" data-open="${a.bron.id}" data-op="${a.op}" data-sleep="${a.bron.id}" data-start="${s}" data-duur="${e - s}" style="--k:${kleurAfspraak(a)};top:${top}px;height:${h}px;left:calc(${links}% + 1px);width:calc(${w}% - 3px)">
          <b>${bez ? SLOT : ''}${esc(titelVan(a))}</b>${h > 34 ? `<small>${a.start}${kolommen ? '' : ` · ${esc(wieTekst(a.wie))}`}</small>` : ''}</button>`;
      }));
    });
    const nu = d === VANDAAG ? `<div class="nu-lijn" style="top:${(nuMin() - vanUur * 60) / 60 * uurH}px"></div>` : '';
    return `<div class="tijdlijn" style="--uur-h:${uurH}px" data-van="${vanUur}" data-uurh="${uurH}">${uren.join('')}${blokken}${nu}</div>`;
  }
  // Lang drukken (0,4 s) en slepen verplaatst een afspraak per kwartier; loslaten toont "Ongedaan maken".
  function activeerSlepen(root) {
    root.querySelectorAll('[data-sleep]').forEach(b => {
      let timer = null, actief = false, y0 = 0, top0 = 0;
      const lijn = b.closest('.tijdlijn'); const uurH = Number(lijn.dataset.uurh), vanU = Number(lijn.dataset.van);
      b.addEventListener('touchstart', e => {
        y0 = e.touches[0].clientY; top0 = parseFloat(b.style.top);
        timer = setTimeout(() => { actief = true; b.classList.add('sleep'); navigator.vibrate && navigator.vibrate(10); }, 420);
      }, { passive: true });
      b.addEventListener('touchmove', e => {
        const dy = e.touches[0].clientY - y0;
        if (!actief) { if (Math.abs(dy) > 8) clearTimeout(timer); return; }
        e.preventDefault();
        const kwartier = uurH / 4; b.style.top = `${Math.round((top0 + dy) / kwartier) * kwartier}px`;
      }, { passive: false });
      b.addEventListener('touchend', e => {
        clearTimeout(timer); if (!actief) return; actief = false; b.classList.remove('sleep'); e.preventDefault();
        const a = items.find(i => i.id === b.dataset.sleep); if (!a) return;
        const nieuw = Math.round(parseFloat(b.style.top) / uurH * 60 + vanU * 60), duur = Number(b.dataset.duur);
        if (nieuw === Number(b.dataset.start)) return;
        const oud = { start: a.start, eind: a.eind };
        if (isBezet(a)) { toast('Een afspraak van een ander kun je niet verplaatsen'); render(); return; }
        a.start = tijd(nieuw); a.eind = tijd(nieuw + duur); b.dataset.geklikt = '1';
        toast(`${a.titel} naar ${a.start}${a.herhaal ? ' (alleen deze keer in de echte app)' : ''}`, () => Object.assign(a, oud));
        render();
      });
    });
  }

  // ---------- Detailvenster: Wijzig en Verwijder direct zichtbaar ----------
  function openItem(idv, op) {
    const it = items.find(i => i.id === idv); if (!it) return;
    if (it.soort === 'taak') return openTaak(it);
    const bez = isBezet(it);
    const rij = (n, w) => w ? `<div class="veld"><span class="naam stil">${n}</span><span>${w}</span></div>` : '';
    const dag = op || it.datum;
    const v = venster(`
      <div class="venster-kop"><button class="link" data-x>Sluit</button><h2>Afspraak</h2><button class="link rechts" data-wijzig ${bez ? 'disabled style="visibility:hidden"' : ''}>Wijzig</button></div>
      <h3 style="font:700 24px/1.2 var(--font-kop);margin:4px 2px 4px">${bez ? SLOT : ''}${esc(titelVan(it))}</h3>
      <p class="stil" style="margin:0 2px 10px">${hoofd(langeDatum(dag))}${it.heleDag ? (it.tot ? ` t/m ${langeDatum(it.tot)}` : ' · hele dag') : ` · ${it.start}–${it.eind || ''}`}</p>
      <div class="groep">
        ${rij('Voor wie', `<span style="display:inline-flex;gap:6px;align-items:center">${(it.wie.length ? it.wie : ['']).map(w => w ? `<span class="stip" style="--k:${lid(w).k}"></span>${lid(w).naam}` : 'Iedereen').join(' &nbsp;')}</span>`)}
        ${bez ? rij('Inhoud', 'Privé-afspraak van ' + lid(it.eigenaar).naam) : rij('Waar', esc(it.plek))}
        ${!bez && it.herhaal ? rij('Herhaalt', `↻ Elke week op ${WD_LANG[wd(it.datum)]}`) : ''}
        ${rij('Zichtbaar', it.prive ? 'Alleen ' + (it.eigenaar === IK ? 'jij' : lid(it.eigenaar).naam) + '; anderen zien "Bezet"' : 'Het hele huishouden')}
      </div>
      ${bez ? '' : '<button class="knop rood breed" data-weg style="margin-top:8px">Verwijder afspraak</button>'}
    `);
    v.el.querySelector('[data-x]').onclick = v.sluit;
    const w = v.el.querySelector('[data-wijzig]'); if (w && !bez) w.onclick = () => { v.sluit(); formulier(it); };
    const weg = v.el.querySelector('[data-weg]');
    if (weg) weg.onclick = () => {
      const verwijder = alleen => {
        const idx = items.indexOf(it);
        if (alleen && it.herhaal) { it.uitz = [...(it.uitz || []), dag]; toast('Alleen deze keer verwijderd', () => { it.uitz = it.uitz.filter(x => x !== dag); }); }
        else { items.splice(idx, 1); toast(it.herhaal ? 'Hele reeks verwijderd' : 'Afspraak verwijderd', () => items.splice(idx, 0, it)); }
        v.sluit(); render();
      };
      if (!it.herhaal) return verwijder(false);
      const k = venster(`<div class="venster-kop"><span></span><h2>Herhalende afspraak</h2><span></span></div>
        <p class="stil" style="text-align:center;margin:0 0 8px">Deze afspraak herhaalt elke week.</p>
        <div class="actie-lijst"><button class="knop rood" data-een>Alleen deze keer verwijderen</button><button class="knop rood" data-alle>Hele reeks verwijderen</button><button class="knop zacht" data-terug>Annuleer</button></div>`);
      k.el.querySelector('[data-een]').onclick = () => { k.sluit(); verwijder(true); };
      k.el.querySelector('[data-alle]').onclick = () => { k.sluit(); verwijder(false); };
      k.el.querySelector('[data-terug]').onclick = k.sluit;
    };
  }
  function openTaak(t) {
    const v = venster(`<div class="venster-kop"><button class="link" data-x>Sluit</button><h2>Taak</h2><button class="link rechts" data-wijzig>Wijzig</button></div>
      <h3 style="font:700 22px/1.2 var(--font-kop);margin:4px 2px 10px">${esc(t.titel)}</h3>
      <div class="groep">
        <div class="veld"><span class="stil">Wanneer</span><span>${t.datum ? hoofd(langeDatum(t.datum)) : 'Zonder datum'}</span></div>
        <div class="veld"><span class="stil">Wie</span><span>${t.voor ? lid(t.voor).naam : 'Nog niemand (gezamenlijk)'}</span></div>
        ${t.plan ? `<div class="veld"><span class="stil">Plan</span><span>${esc(t.plan)}</span></div>` : ''}
      </div>
      <div class="actie-lijst"><button class="knop" data-vink>${t.klaar ? 'Toch niet af' : 'Afvinken'}</button><button class="knop rood" data-weg>Verwijder taak</button></div>`);
    v.el.querySelector('[data-x]').onclick = v.sluit;
    v.el.querySelector('[data-wijzig]').onclick = () => { v.sluit(); formulier(t); };
    v.el.querySelector('[data-vink]').onclick = () => { v.sluit(); vink(t.id); };
    v.el.querySelector('[data-weg]').onclick = () => { const i = items.indexOf(t); items.splice(i, 1); v.sluit(); toast('Taak verwijderd', () => items.splice(i, 0, t)); render(); };
  }
  function vink(idv) {
    const t = items.find(i => i.id === idv); if (!t) return;
    t.klaar = !t.klaar; render();
    toast(t.klaar ? 'Afgevinkt' : 'Weer open', () => { t.klaar = !t.klaar; });
  }

  // ---------- Formulier (volledig, voor wie geen zin wil typen of wil wijzigen) ----------
  function formulier(bestaand, voorstel = {}) {
    const it = bestaand || { soort: voorstel.soort || 'afspraak', titel: voorstel.titel || '', datum: voorstel.datum ?? S.datum, start: voorstel.start || '09:00', eind: voorstel.eind || '', wie: voorstel.wie || [], voor: (voorstel.wie || [])[0] || null, herhaal: voorstel.herhaal || null, prive: false, heleDag: false };
    const isA = it.soort === 'afspraak';
    const v = venster(`<div class="venster-kop"><button class="link" data-x>Annuleer</button><h2>${bestaand ? 'Wijzig' : 'Nieuw'}</h2><button class="link rechts" data-ok>${bestaand ? 'Gereed' : 'Voeg toe'}</button></div>
      ${bestaand ? '' : `<div class="segment" style="margin-bottom:8px"><button data-soort="afspraak" aria-pressed="${isA}">Afspraak</button><button data-soort="taak" aria-pressed="${!isA}">Taak</button></div>`}
      <div class="groep"><div class="veld"><input class="links" type="text" name="titel" placeholder="Titel" value="${esc(it.titel)}" style="flex:1"></div>
      ${isA ? `<div class="veld"><input class="links" type="text" name="plek" placeholder="Locatie" value="${esc(it.plek || '')}" style="flex:1"></div>` : ''}</div>
      <div class="groep">
        <div class="veld"><span>Datum</span><input type="date" name="datum" value="${it.datum || ''}"></div>
        ${isA ? `<div class="veld"><span>Begint</span><input type="time" name="start" value="${it.start || ''}"></div><div class="veld"><span>Eindigt</span><input type="time" name="eind" value="${it.eind || ''}"></div>
        <div class="veld"><span>Herhaal</span><select name="herhaal"><option value="">Nooit</option><option value="week" ${it.herhaal ? 'selected' : ''}>Elke week</option></select></div>` : ''}
      </div>
      <div class="groep-titel">${isA ? 'Voor wie' : 'Wie doet het'}</div>
      <div class="keuzes" style="padding:4px 2px">${LEDEN.map(l => `<button type="button" class="pil${(isA ? it.wie.includes(l.id) : it.voor === l.id) ? ' aan' : ''}" data-lid="${l.id}"><span class="stip" style="--k:${l.k}"></span>${l.naam}</button>`).join('')}</div>
      ${isA ? `<div class="groep"><div class="veld"><span>Privé (anderen zien "Bezet")</span><input type="checkbox" class="schakel" name="prive" ${it.prive ? 'checked' : ''}></div></div>` : ''}
      <p class="stil" style="font-size:13.5px;margin:10px 2px 0">Proef: wijzigingen blijven alleen tot je de pagina sluit.</p>`);
    const f = n => v.el.querySelector(`[name=${n}]`);
    v.el.querySelectorAll('[data-soort]').forEach(b => b.onclick = () => { v.sluit(); formulier(null, { ...voorstel, titel: f('titel').value, soort: b.dataset.soort }); });
    v.el.querySelectorAll('[data-lid]').forEach(b => b.onclick = () => {
      if (!isA) v.el.querySelectorAll('[data-lid]').forEach(x => x !== b && x.classList.remove('aan'));
      b.classList.toggle('aan');
    });
    v.el.querySelector('[data-x]').onclick = v.sluit;
    v.el.querySelector('[data-ok]').onclick = () => {
      const gekozen = [...v.el.querySelectorAll('[data-lid].aan')].map(b => b.dataset.lid);
      const doel = bestaand || { id: id(isA ? 'a' : 't'), soort: it.soort, klaar: false };
      doel.titel = f('titel').value.trim() || (isA ? 'Nieuwe afspraak' : 'Nieuwe taak');
      doel.datum = f('datum').value || (isA ? S.datum : null);
      if (isA) { doel.start = f('start').value || null; doel.eind = f('eind').value || null; doel.heleDag = !doel.start; doel.plek = f('plek').value; doel.herhaal = f('herhaal').value || null; doel.wie = gekozen; doel.prive = f('prive').checked; doel.eigenaar = IK; }
      else doel.voor = gekozen[0] || null;
      if (!bestaand) { items.push(doel); toast(`${isA ? 'Afspraak' : 'Taak'} toegevoegd`, () => items.splice(items.indexOf(doel), 1)); } else toast('Opgeslagen');
      v.sluit(); render();
    };
  }

  // ---------- Snelle invoer: één zin, live herkend (Nederlands) ----------
  const DAGWOORD = { maandag: 1, ma: 1, dinsdag: 2, di: 2, woensdag: 3, wo: 3, donderdag: 4, do: 4, vrijdag: 5, vr: 5, zaterdag: 6, za: 6, zondag: 7, zo: 7 };
  const MAANDWOORD = Object.fromEntries(MAANDEN.flatMap((m, i) => [[m, i], [m.slice(0, 3), i]]));
  const AFSPRAAKWOORD = /\b(les|training|tandarts|huisarts|arts|dokter|feest|feestje|verjaardag|jarig|wedstrijd|afspraak|etentje|eten|diner|lunch|ontbijt|bioscoop|kapper|ouderavond|vergadering|overleg|bezoek|logeren|zwemles|pianoles|voetbal|hockey|gym|yoga|concert|uitje)\b/i;
  function herken(zin) {
    let rest = ` ${zin.trim()} `; const r = { soort: null, titel: '', datum: null, start: null, eind: null, wie: [], herhaal: null, prive: false, tokens: [] };
    const neem = (re, f, label) => { const m = rest.match(re); if (!m) return false; const uit = f(m); if (uit === false) return false; rest = rest.replace(m[0], ' '); if (label) r.tokens.push(label(m)); return true; };
    if (/^\s*(koop|boodschappen?:?)\s/i.test(rest)) {
      const lijst = rest.replace(/^\s*(koop|boodschappen?:?)\s/i, '').split(/,|\sen\s/).map(s => s.trim()).filter(Boolean);
      return { soort: 'boodschap', lijst, tokens: ['Boodschappen'], titel: lijst.join(', ') };
    }
    neem(/\s(privé|prive)\s/i, () => { r.prive = true; }, () => 'Privé');
    neem(/\s(elke|iedere)\s(week|maandag|dinsdag|woensdag|donderdag|vrijdag|zaterdag|zondag)\s/i, m => {
      r.herhaal = 'week'; if (m[2] !== 'week') { const n = DAGWOORD[m[2].toLowerCase()]; let d = VANDAAG; while (wd(d) !== n) d = plus(d, 1); r.datum = d; }
    }, m => `Elke ${m[2].toLowerCase()}`);
    neem(/\s(vandaag|vanavond|vanmiddag|morgen|overmorgen)\s/i, m => {
      const w = m[1].toLowerCase(); r.datum = w === 'morgen' ? T(1) : w === 'overmorgen' ? T(2) : T(0);
      if (w === 'vanavond' && !r.start) r.start = '19:00';
    }, m => hoofd(m[1].toLowerCase()));
    neem(/\s(?:op\s)?(\d{1,2})\s(jan|feb|mrt|maart|apr|mei|jun|jul|aug|sep|okt|nov|dec)[a-z]*\.?\s/i, m => {
      const mi = m[2].toLowerCase() === 'mrt' ? 2 : MAANDWOORD[m[2].toLowerCase().slice(0, 3)] ?? MAANDWOORD[m[2].toLowerCase()];
      if (mi === undefined) return false; let y = van(VANDAAG).getFullYear(); let d = iso(new Date(y, mi, Number(m[1]))); if (d < VANDAAG) d = iso(new Date(y + 1, mi, Number(m[1]))); r.datum = d;
    }, m => `${m[1]} ${m[2]}`);
    neem(/\s(?:op\s)?(\d{1,2})[/-](\d{1,2})\s/, m => { let y = van(VANDAAG).getFullYear(); let d = iso(new Date(y, Number(m[2]) - 1, Number(m[1]))); if (d < VANDAAG) d = iso(new Date(y + 1, Number(m[2]) - 1, Number(m[1]))); r.datum = d; }, m => `${m[1]}-${m[2]}`);
    if (!r.datum) neem(/\s(volgende week\s)?(?:op\s)?(maandag|dinsdag|woensdag|donderdag|vrijdag|zaterdag|zondag|ma|di|wo|do|vr|za|zo)\s/i, m => {
      const n = DAGWOORD[m[2].toLowerCase()]; let d = plus(VANDAAG, 1); while (wd(d) !== n) d = plus(d, 1); if (m[1]) d = plus(d, 7); r.datum = d;
    }, m => `${m[1] ? 'Volgende week ' : ''}${m[2].toLowerCase()}`);
    neem(/\s(?:van\s|om\s)?(\d{1,2})[:.](\d{2})\s?(?:-|–|tot)\s?(\d{1,2})[:.](\d{2})\s/i, m => { r.start = `${pad(m[1])}:${m[2]}`; r.eind = `${pad(m[3])}:${m[4]}`; }, m => `${pad(m[1])}:${m[2]}–${pad(m[3])}:${m[4]}`)
      || neem(/\s(?:om\s)?(\d{1,2})[:.](\d{2})(?:\s?uur)?\s/i, m => { if (Number(m[1]) > 23) return false; r.start = `${pad(m[1])}:${m[2]}`; }, m => `${pad(m[1])}:${m[2]}`)
      || neem(/\s(?:om\s)(\d{1,2})(?:\s?uur|u)?\s/i, m => { let u = Number(m[1]); if (u > 23) return false; if (u < 8) u += 12; r.start = `${pad(u)}:00`; }, m => `${pad(Number(m[1]) < 8 ? Number(m[1]) + 12 : m[1])}:00`)
      || neem(/\s(\d{1,2})u\s/i, m => { r.start = `${pad(m[1])}:00`; }, m => `${pad(m[1])}:00`);
    if (r.start && !r.eind) r.eind = tijd(Math.min(min(r.start) + 60, 23 * 60 + 59));
    neem(/\s(met\s)?(iedereen|het gezin|gezin)\s/i, () => { r.wie = []; r.iedereen = true; }, () => 'Iedereen');
    LEDEN.forEach(l => neem(new RegExp(`\\s(?:met\\s|voor\\s)?${l.naam}\\s`, 'i'), () => { r.wie.push(l.id); }, () => l.naam));
    rest = rest.replace(/\s(om|op|met|voor|van)\s*$/i, ' ').replace(/^\s*(om|op)\s/i, ' ');
    r.titel = hoofd(rest.replace(/\s+/g, ' ').trim());
    r.soort = (r.start || AFSPRAAKWOORD.test(zin)) ? 'afspraak' : 'taak';
    if (r.soort === 'afspraak' && !r.datum) r.datum = r.start ? T(0) : S.datum;
    if (r.soort === 'afspraak' && !r.start) r.heleDag = true;
    return r;
  }
  function samenvat(r) {
    if (r.soort === 'boodschap') return `${r.lijst.length} ${r.lijst.length === 1 ? 'boodschap' : 'boodschappen'}`;
    const delen = [];
    if (r.datum) delen.push(dagNaam(r.datum));
    else delen.push('Zonder datum');
    if (r.start) delen.push(`${r.start}–${r.eind}`); else if (r.soort === 'afspraak') delen.push('hele dag');
    if (r.herhaal) delen.push('elke week');
    delen.push(r.wie.length ? (r.soort === 'taak' ? 'voor ' : 'met ') + r.wie.map(w => lid(w).naam).join(' en ') : r.soort === 'taak' ? 'nog niemand' : 'iedereen');
    return delen.join(' · ');
  }
  /** opties.stijl: 'apple' (titel bovenaan, rustig), 'live' (herkende woorden lichten op in de zin). */
  function snelleInvoer(opties = {}) {
    const stijl = opties.stijl || 'live';
    const v = venster(`<div class="venster-kop"><button class="link" data-x>Annuleer</button><h2>Nieuw</h2><button class="link rechts" data-ok disabled style="opacity:.4">Voeg toe</button></div>
      <textarea class="invoer-veld" rows="2" placeholder="Bijv. morgen 16:00 zwemles Daan" aria-label="Wat wil je vastleggen?" enterkeyhint="done"></textarea>
      ${stijl === 'live' ? '<div class="zin-live stil" aria-hidden="true" style="font-size:15px;margin:6px 4px 0;min-height:20px"></div>' : ''}
      <div class="herkend" hidden></div>
      <div class="voorbeelden">${['morgen 16:00 zwemles Daan', 'elke vrijdag stofzuigen Thomas', 'koop melk, brood en eieren', 'za 9:30-11:00 voetbalwedstrijd Lotte'].map(z => `<button type="button">${z}</button>`).join('')}</div>
      <div style="display:flex;gap:8px;margin-top:14px"><button class="knop zacht" data-form style="flex:1">Formulier</button></div>`);
    const veld = v.el.querySelector('textarea'), kaart = v.el.querySelector('.herkend'), ok = v.el.querySelector('[data-ok]'), live = v.el.querySelector('.zin-live');
    let r = null;
    const werk = () => {
      const zin = veld.value.trim();
      if (!zin) { kaart.hidden = true; ok.disabled = true; ok.style.opacity = .4; if (live) live.innerHTML = ''; return; }
      r = herken(zin);
      if (stijl === 'live') {
        let html = esc(veld.value); r.tokens.forEach(() => {});
        const woorden = zin.match(/(vandaag|vanavond|morgen|overmorgen|volgende week|elke \w+|iedere \w+|\d{1,2}[:.]\d{2}(?:\s?[-–]\s?\d{1,2}[:.]\d{2})?|om \d{1,2}|\b(?:maandag|dinsdag|woensdag|donderdag|vrijdag|zaterdag|zondag|ma|di|wo|do|vr|za|zo)\b|privé|iedereen|Eva|Thomas|Lotte|Daan|\d{1,2} (?:jan|feb|mrt|apr|mei|jun|jul|aug|sep|okt|nov|dec)\w*)/gi) || [];
        [...new Set(woorden)].forEach(w => { html = html.replace(new RegExp(`(^|[^\\w>])(${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})(?![\\w<])`, 'i'), '$1<mark class="tk">$2</mark>'); });
        live.innerHTML = html;
      }
      const soortNaam = { afspraak: 'Afspraak', taak: 'Taak', boodschap: 'Boodschappen' }[r.soort];
      kaart.hidden = false;
      kaart.innerHTML = `<div style="display:flex;justify-content:space-between;gap:8px"><span class="token">${soortNaam}</span>${r.soort !== 'boodschap' ? `<button type="button" class="link" data-wissel style="min-height:28px;font-size:14px">${r.soort === 'afspraak' ? 'Maak er een taak van' : 'Maak er een afspraak van'}</button>` : ''}</div>
        <div class="h-titel" style="margin-top:6px">${esc(r.titel || '…')}</div><div class="h-sub">${esc(samenvat(r))}${r.prive ? ' · privé' : ''}</div>`;
      const ws = kaart.querySelector('[data-wissel]'); if (ws) ws.onclick = () => { r.soort = r.soort === 'afspraak' ? 'taak' : 'afspraak'; if (r.soort === 'afspraak' && !r.datum) r.datum = S.datum; veld.dispatchEvent(new Event('keep')); toonHandmatig(); };
      ok.disabled = !r.titel; ok.style.opacity = r.titel ? 1 : .4;
    };
    const toonHandmatig = () => { const s = r.soort; werk(); r.soort = s; const t = kaart.querySelector('.token'); t.textContent = s === 'afspraak' ? 'Afspraak' : 'Taak'; kaart.querySelector('.h-sub').textContent = samenvat(r); };
    veld.addEventListener('input', werk);
    veld.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); ok.click(); } });
    v.el.querySelectorAll('.voorbeelden button').forEach(b => b.onclick = () => { veld.value = b.textContent; werk(); veld.focus(); });
    v.el.querySelector('[data-x]').onclick = v.sluit;
    v.el.querySelector('[data-form]').onclick = () => { v.sluit(); formulier(null, r && r.soort !== 'boodschap' ? r : { datum: opties.datum || S.datum }); };
    ok.onclick = () => {
      if (!r || !r.titel) return;
      if (r.soort === 'boodschap') { const nieuw = r.lijst.map(n => ({ id: id('b'), naam: hoofd(n), klaar: false })); boodschappen.push(...nieuw); toast(`${nieuw.length} op de boodschappenlijst`, () => nieuw.forEach(n => boodschappen.splice(boodschappen.indexOf(n), 1))); }
      else if (r.soort === 'afspraak') { const a = { id: id('a'), soort: 'afspraak', titel: r.titel, datum: r.datum, start: r.start, eind: r.eind, heleDag: !r.start, wie: r.wie, plek: '', herhaal: r.herhaal, prive: r.prive, eigenaar: IK }; items.push(a); S.datum = r.datum; toast(`${a.titel} · ${dagNaam(a.datum)}${a.start ? ' ' + a.start : ''}`, () => items.splice(items.indexOf(a), 1)); }
      else { const t = { id: id('t'), soort: 'taak', titel: r.titel, datum: r.datum, voor: r.wie[0] || null, klaar: false }; items.push(t); toast(`Taak: ${t.titel}`, () => items.splice(items.indexOf(t), 1)); }
      v.sluit(); render();
    };
    if (opties.datum && opties.datum !== VANDAAG) veld.placeholder = `Bijv. 16:00 zwemles Daan (op ${kortDag(opties.datum)})`;
    setTimeout(() => veld.focus(), 280);
  }

  // ---------- Gezinsfilter ----------
  const filterNaam = () => S.filter.size === 0 ? 'Iedereen' : [...S.filter].map(f => lid(f).naam).join(', ');
  function zetFilter(set) { S.filter = new Set(set); render(); }
  /** Apple-stijl: een lijst met vinkjes (zoals "Agenda's"), meerdere tegelijk. */
  function filterVenster() {
    const v = venster(`<div class="venster-kop"><span style="min-width:72px"></span><h2>Gezin</h2><button class="link rechts" data-ok>Gereed</button></div>
      <div class="groep">${LEDEN.map(l => `<label class="veld"><span style="display:flex;align-items:center;gap:10px"><span class="avatar" style="--k:${l.k}">${l.naam[0]}</span>${l.naam}</span><input type="checkbox" class="schakel" data-lid="${l.id}" ${S.filter.size === 0 || S.filter.has(l.id) ? 'checked' : ''}></label>`).join('')}</div>
      <p class="stil" style="font-size:13.5px;margin:6px 4px">Afspraken voor het hele gezin en taken die nog niemand heeft opgepakt blijven altijd zichtbaar.</p>
      <div class="actie-lijst"><button class="knop zacht" data-alle>Toon iedereen</button></div>`);
    const lees = () => { const aan = [...v.el.querySelectorAll('[data-lid]')].filter(c => c.checked).map(c => c.dataset.lid); zetFilter(aan.length === LEDEN.length || aan.length === 0 ? [] : aan); };
    v.el.querySelectorAll('[data-lid]').forEach(c => c.onchange = lees);
    v.el.querySelector('[data-alle]').onclick = () => { v.el.querySelectorAll('[data-lid]').forEach(c => { c.checked = true; }); lees(); };
    v.el.querySelector('[data-ok]').onclick = v.sluit;
  }
  /** Eén tik: chips met Iedereen, Kinderen (een set) en elk gezinslid. */
  function filterChips() {
    const sets = [{ id: 'alle', naam: 'Iedereen', leden: [] }, { id: 'kind', naam: 'Kinderen', leden: ['lotte', 'daan'] }, ...LEDEN.map(l => ({ id: l.id, naam: l.naam, leden: [l.id], k: l.k }))];
    const gelijk = s => s.leden.length === S.filter.size && s.leden.every(x => S.filter.has(x));
    return `<div class="filterrij" role="group" aria-label="Wiens agenda">${sets.map(s => `<button type="button" class="pil${gelijk(s) ? ' aan' : ''}" data-set="${s.leden.join(',')}" aria-pressed="${gelijk(s)}">${s.k ? `<span class="stip" style="--k:${s.k}"></span>` : ''}${s.naam}</button>`).join('')}</div>`;
  }

  // ---------- Persoonlijke voorkeuren (per account; proef: alleen in deze sessie) ----------
  function voorkeuren(variant) {
    const vk = S.vk; const wg = variant.weergaven;
    const v = venster(`<div class="venster-kop"><span style="min-width:72px"></span><h2>Persoonlijk</h2><button class="link rechts" data-ok>Gereed</button></div>
      <p class="stil" style="margin:0 4px 6px">Dit verandert alleen jouw weergave. De rest van het gezin merkt er niets van.</p>
      <div class="groep-titel">Openen op</div>
      <div class="segment" data-vk="startscherm">${[['overzicht', 'Overzicht'], ['agenda', 'Agenda'], ['taken', 'Taken'], ['boodschappen', 'Boodschappen']].map(([k, n]) => `<button data-w="${k}" aria-pressed="${vk.startscherm === k}">${n}</button>`).join('')}</div>
      <div class="groep-titel">Agenda opent in</div>
      <div class="segment" data-vk="agendaWeergave">${wg.map(([k, n]) => `<button data-w="${k}" aria-pressed="${(vk.agendaWeergave || variant.standaard) === k}">${n}</button>`).join('')}</div>
      <div class="groep-titel">Wiens agenda bij openen</div>
      <div class="segment" data-vk="wie"><button data-w="iedereen" aria-pressed="${vk.wie === 'iedereen'}">Iedereen</button><button data-w="ik" aria-pressed="${vk.wie === 'ik'}">Alleen ik (en gezin)</button></div>
      <div class="groep-titel">Op mijn Overzicht</div>
      <div class="groep">${[['afspraken', 'Afspraken'], ['taken', 'Te doen'], ['boodschappen', 'Boodschappen'], ['verder', 'Vakantie en suggestie']].map(([k, n]) => `<label class="veld"><span>${n}</span><input type="checkbox" class="schakel" data-ov="${k}" ${vk.overzicht[k] ? 'checked' : ''}></label>`).join('')}</div>
      <div class="groep-titel">Weergave</div>
      <div class="groep"><label class="veld"><span>Taken in de agenda tonen</span><input type="checkbox" class="schakel" data-bool="takenInAgenda" ${vk.takenInAgenda ? 'checked' : ''}></label>
      <label class="veld"><span>Grotere tekst</span><input type="checkbox" class="schakel" data-groot ${vk.tekst === 'groot' ? 'checked' : ''}></label></div>
      <p class="stil" style="font-size:13.5px;margin:10px 4px 0">Nieuw in deze proef: "Taken in de agenda tonen" en "Grotere tekst". De rest bestaat al (besluit 20).</p>`);
    v.el.querySelectorAll('[data-vk]').forEach(g => g.querySelectorAll('button').forEach(b => b.onclick = () => {
      vk[g.dataset.vk] = b.dataset.w; g.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b));
      if (g.dataset.vk === 'wie') S.filter = new Set(b.dataset.w === 'ik' ? [IK] : []);
      if (g.dataset.vk === 'agendaWeergave') variant.zetWeergave && variant.zetWeergave(b.dataset.w);
      bewaarVk(); render();
    }));
    v.el.querySelectorAll('[data-ov]').forEach(c => c.onchange = () => { vk.overzicht[c.dataset.ov] = c.checked; bewaarVk(); render(); });
    v.el.querySelectorAll('[data-bool]').forEach(c => c.onchange = () => { vk[c.dataset.bool] = c.checked; bewaarVk(); render(); });
    v.el.querySelector('[data-groot]').onchange = e => { vk.tekst = e.target.checked ? 'groot' : 'normaal'; document.documentElement.classList.toggle('groot', e.target.checked); bewaarVk(); render(); };
    v.el.querySelector('[data-ok]').onclick = v.sluit;
  }

  // ---------- Gedeelde schermen ----------
  function takenLijst() {
    const open = items.filter(i => i.soort === 'taak' && i.datum && !i.klaar && pastT(i)).sort((a, b) => a.datum.localeCompare(b.datum));
    const groep = (kop, l, metDag) => l.length ? `<section class="sectie"><div class="sectie-kop"><h2>${kop}</h2></div><div class="kaart lijst">${l.map(t => taakRij(t, { label: metDag ? kortDag(t.datum) : '' })).join('')}</div></section>` : '';
    const klaar = items.filter(i => i.soort === 'taak' && i.klaar && pastT(i));
    return groep('Te laat', open.filter(t => t.datum < VANDAAG), false) + groep('Vandaag', open.filter(t => t.datum === VANDAAG), false)
      + groep('Komende dagen', open.filter(t => t.datum > VANDAAG), true) + groep('Zonder datum', takenZonder().filter(t => !t.klaar), false)
      + (klaar.length ? `<p class="leeg-tekst">${klaar.length} afgerond</p>` : '');
  }
  function boodschappenScherm() {
    const open = boodschappen.filter(b => !b.klaar), klaar = boodschappen.filter(b => b.klaar);
    return `<header class="kop"><h1>Boodschappen</h1><p class="sub">${open.length} op de lijst</p></header>
      <section class="sectie"><div class="kaart lijst">${open.map(b => `<div class="rij"><button class="vink-knop" data-bvink="${b.id}" aria-label="Afvinken: ${esc(b.naam)}"><span class="rondje"></span></button><span class="tekst"><span class="titel">${esc(b.naam)}</span></span></div>`).join('') || '<p class="leeg-tekst">Alles is binnen.</p>'}</div>
      ${klaar.length ? `<p class="leeg-tekst">In het mandje: ${klaar.map(b => esc(b.naam)).join(', ')}</p>` : ''}</section>
      <p class="proef-uitleg">Boodschappen valt buiten deze agendaproef en werkt hier eenvoudig. Toevoegen kan via de + ("koop melk en brood").</p>`;
  }
  function meerScherm(variant) {
    return `<header class="kop"><h1>Meer</h1></header>
      <section class="sectie"><div class="kaart lijst">
        <button class="rij" data-actie="voorkeuren"><span class="tekst"><span class="titel">Persoonlijk</span><span class="onder">Startscherm, agendaweergave, Overzicht</span></span>›</button>
        <button class="rij" data-actie="stub"><span class="tekst"><span class="titel">Vakanties</span><span class="onder">Kerst op Texel · over 9 dagen</span></span>›</button>
        <button class="rij" data-actie="stub"><span class="tekst"><span class="titel">Plannen</span><span class="onder">Huis winterklaar</span></span>›</button>
        <button class="rij" data-actie="stub"><span class="tekst"><span class="titel">Mijn spullen & Documenten</span></span>›</button>
        <button class="rij" data-actie="stub"><span class="tekst"><span class="titel">Huishouden</span><span class="onder">Eva, Thomas, Lotte, Daan</span></span>›</button>
      </div></section>
      <section class="sectie"><div class="kaart lijst"><a class="rij" href="index.html" style="color:inherit;text-decoration:none"><span class="tekst"><span class="titel">Naar de andere varianten</span><span class="onder">Je bekijkt nu ${esc(variant.naam)}</span></span>›</a></div></section>`;
  }

  // ---------- Start en weergave ----------
  let V = null;
  function render() {
    const app = $('#app'); if (!app) return;
    const sc = $('.scherm', app); const scrollTop = sc ? sc.scrollTop : 0; const zelfde = app.dataset.scherm === S.scherm + (V.sub ? V.sub() : '');
    let inhoud = '';
    if (S.scherm === 'overzicht') inhoud = V.overzicht();
    else if (S.scherm === 'agenda') inhoud = V.agenda();
    else if (S.scherm === 'boodschappen') inhoud = boodschappenScherm();
    else inhoud = meerScherm(V);
    const vast = S.scherm === 'agenda' && V.vastScherm && V.vastScherm();
    app.innerHTML = `<div class="proefbalk"><b>PROEF ${V.letter}</b><span>${esc(V.naam)} · fictief gezin</span><a href="index.html">Varianten</a></div>
      <main class="scherm${vast ? ' vast' : ''}">${inhoud}</main>
      <nav class="tabbalk" aria-label="Hoofdnavigatie">
        ${[['overzicht', 'Overzicht'], ['agenda', 'Agenda']].map(([k, n]) => `<button class="tab" data-tab="${k}" aria-current="${S.scherm === k ? 'page' : 'false'}">${ICOON[k]}<span>${n}</span></button>`).join('')}
        <button class="tab-plus" data-plus aria-label="Toevoegen">${ICOON.plus}</button>
        ${[['boodschappen', 'Boodschappen'], ['meer', 'Meer']].map(([k, n]) => `<button class="tab" data-tab="${k}" aria-current="${S.scherm === k ? 'page' : 'false'}">${ICOON[k]}<span>${n}</span></button>`).join('')}
      </nav>`;
    app.dataset.scherm = S.scherm + (V.sub ? V.sub() : '');
    const nieuwSc = $('.scherm', app);
    if (zelfde) nieuwSc.scrollTop = scrollTop; else V.naRender && V.naRender(nieuwSc, true);
    if (zelfde && V.naRender) V.naRender(nieuwSc, false);
    activeerSlepen(app);
  }
  function klik(e) {
    const t = e.target.closest('button, a'); if (!t || t.dataset.geklikt) { if (t) delete t.dataset.geklikt; return; }
    if (t.closest('.venster')) return;
    if (t.dataset.tab) { S.scherm = t.dataset.tab; if (t.dataset.tab === 'agenda' && V.opAgenda) V.opAgenda(); render(); return; }
    if (t.dataset.plus !== undefined) { V.plus ? V.plus() : snelleInvoer({ datum: S.scherm === 'agenda' ? S.datum : VANDAAG }); return; }
    if (t.dataset.vink) { vink(t.dataset.vink); return; }
    if (t.dataset.bvink) { const b = boodschappen.find(x => x.id === t.dataset.bvink); b.klaar = true; toast(`${b.naam} in het mandje`, () => { b.klaar = false; }); render(); return; }
    if (t.dataset.open) { openItem(t.dataset.open, t.dataset.op); return; }
    if (t.dataset.set !== undefined) { zetFilter(t.dataset.set ? t.dataset.set.split(',') : []); return; }
    if (t.dataset.actie === 'voorkeuren') { voorkeuren(V); return; }
    if (t.dataset.actie === 'stub') { toast('Valt buiten deze agendaproef'); return; }
    if (t.dataset.actie === 'filter') { filterVenster(); return; }
    if (t.dataset.actie && V.actie) V.actie(t.dataset.actie, t, e);
  }
  function start(variant) {
    V = variant;
    if (S.vk.tekst === 'groot') document.documentElement.classList.add('groot');
    if (S.vk.wie === 'ik') S.filter = new Set([IK]);
    S.scherm = S.vk.startscherm === 'taken' ? 'agenda' : S.vk.startscherm;
    if (S.vk.startscherm === 'taken' && V.zetWeergave) V.zetWeergave('taken');
    else if (V.zetWeergave) V.zetWeergave(S.vk.agendaWeergave || V.standaard);
    document.addEventListener('click', klik);
    render();
  }
  /** Horizontaal vegen op een element: links = volgende, rechts = vorige. */
  function veeg(el, opVolgende, opVorige) {
    if (!el) return; let x0 = null, y0 = 0;
    el.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
    el.addEventListener('touchend', e => { if (x0 === null) return; const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0; x0 = null; if (Math.abs(dx) > 55 && Math.abs(dy) < 45) (dx < 0 ? opVolgende : opVorige)(); }, { passive: true });
  }

  return {
    S, LEDEN, IK, VANDAAG, items, boodschappen, lid,
    iso, van, plus, wd, maandag, plusMaand, weekNr, WD_KORT, WD_LANG, MAANDEN, hoofd, langeDatum, dagNaam, kortDag, min, tijd, nuMin,
    isBezet, titelVan, kleurAfspraak, kleurVan, wieTekst, afsprakenOp, takenOp, takenZonder, teLaat, voorbij, loopt, drukte, pastT,
    esc, ICOON, SLOT, venster, toast, afspraakRij, taakRij, tijdlijn, openItem, formulier, snelleInvoer, herken,
    filterVenster, filterChips, filterNaam, zetFilter, voorkeuren, takenLijst, render, start, veeg,
  };
})();
