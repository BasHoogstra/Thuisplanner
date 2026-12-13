/* Nagebootste claude.ai-omgeving voor lokale tests van het regiebord.
   Bootst alleen na wat de pagina gebruikt: claude.use("db" | "assets" | "user" | "dictation" | "sample") met
   doc()/collection()/where()/onSnapshot()/get()/set()/update()/add(). Gegevens komen uit window.__REGIE_FIXTURE
   (een fictieve testset, of lokaal een eigen momentopname); elke schrijfactie komt in window.__writes. */
(() => {
  const fixture = window.__REGIE_FIXTURE || { meta: {} };
  const opties = window.__REGIE_OPTIES || {};
  const store = new Map(); // "collectie/id" -> data
  for (const [col, docs] of Object.entries(fixture)) for (const [id, data] of Object.entries(docs)) store.set(col + "/" + id, structuredClone(data));
  const writes = (window.__writes = []);
  const docListeners = new Map(); // pad -> Set(cb)
  const colListeners = new Set(); // {col, filter, cb}
  let teller = 0;
  const kopie = (v) => (v === undefined ? undefined : structuredClone(v));
  const docSnap = (pad) => ({ id: pad.split("/").pop(), exists: store.has(pad), data: () => kopie(store.get(pad)) });
  const colSnap = (col, filter) => ({
    docs: [...store.keys()]
      .filter((k) => k.startsWith(col + "/") && k.split("/").length === col.split("/").length + 1)
      .map((k) => ({ id: k.split("/").pop(), data: () => kopie(store.get(k)) }))
      .filter((d) => !filter || filter(d.data())),
  });
  const melding = (pad) => {
    setTimeout(() => {
      for (const cb of docListeners.get(pad) || []) cb(docSnap(pad));
      const col = pad.split("/").slice(0, -1).join("/");
      for (const l of colListeners) if (l.col === col) l.cb(colSnap(col, l.filter));
    }, 0);
  };
  const vergelijk = { ">=": (a, b) => a >= b, "<=": (a, b) => a <= b, "==": (a, b) => a === b, ">": (a, b) => a > b, "<": (a, b) => a < b };
  function samenvoegen(doel, bron) {
    for (const [k, v] of Object.entries(bron)) {
      if (v && typeof v === "object" && !Array.isArray(v) && doel[k] && typeof doel[k] === "object" && !Array.isArray(doel[k])) samenvoegen(doel[k], v);
      else doel[k] = kopie(v);
    }
    return doel;
  }
  /* Foutgedrag zoals claude.ai: `schrijfFout` (altijd deze code, bv. "invalid_argument" voor een niet-eigenaar),
     `eenmaalFout` (eerste schrijfactie faalt met deze code, bv. "unavailable" of "revoked"),
     `schrijfVertraging` (ms per schrijfactie, om dubbelklikken te testen). */
  let eenmaalGebruikt = false;
  async function schrijfControle() {
    if (opties.schrijfVertraging) await new Promise((r) => setTimeout(r, opties.schrijfVertraging));
    if (opties.schrijfFout) throw Object.assign(new Error(opties.schrijfFout), { code: opties.schrijfFout });
    if (opties.eenmaalFout && !eenmaalGebruikt) { eenmaalGebruikt = true; throw Object.assign(new Error(opties.eenmaalFout), { code: opties.eenmaalFout }); }
  }
  function docRef(pad) {
    return {
      id: pad.split("/").pop(),
      get: async () => docSnap(pad),
      onSnapshot(cb) {
        if (!docListeners.has(pad)) docListeners.set(pad, new Set());
        docListeners.get(pad).add(cb);
        setTimeout(() => cb(docSnap(pad)), opties.vertraging || 0);
        return () => docListeners.get(pad).delete(cb);
      },
      async set(data) {
        if (opties.weigerSchrijven) throw Object.assign(new Error("geweigerd"), { code: "invalid_argument" });
        await schrijfControle();
        writes.push({ op: "set", pad, data: kopie(data) });
        store.set(pad, kopie(data));
        melding(pad);
      },
      async update(data) {
        if (opties.weigerSchrijven) throw Object.assign(new Error("geweigerd"), { code: "invalid_argument" });
        await schrijfControle();
        if (!store.has(pad)) throw Object.assign(new Error("bestaat niet"), { code: "invalid_argument" });
        writes.push({ op: "update", pad, data: kopie(data) });
        store.set(pad, samenvoegen(store.get(pad), data));
        melding(pad);
      },
      async delete() { writes.push({ op: "delete", pad }); store.delete(pad); melding(pad); },
    };
  }
  function colRef(col, filter) {
    return {
      doc: (id) => docRef(col + "/" + (id || "auto" + ++teller)),
      async add(data) { const r = docRef(col + "/auto" + ++teller); await r.set(data); return r; },
      where(veld, op, waarde) { const f = (d) => vergelijk[op](d[veld], waarde); return colRef(col, filter ? (d) => filter(d) && f(d) : f); },
      onSnapshot(cb) {
        const l = { col, filter, cb };
        colListeners.add(l);
        setTimeout(() => cb(colSnap(col, filter)), opties.vertraging || 0);
        return () => colListeners.delete(l);
      },
    };
  }
  const db = { doc: docRef, collection: (c) => colRef(c) };
  /* Testhulp: de regie (of een andere kijker) wijzigt een document buiten de pagina om. */
  window.__zetDoc = (pad, data) => { store.set(pad, samenvoegen(store.get(pad) || {}, data)); melding(pad); };
  /* `uploadWacht`: elke upload wacht tot de test window.__laatUploadsGaan() aanroept (een trage verbinding). */
  const uploadWachters = [];
  window.__laatUploadsGaan = () => { while (uploadWachters.length) uploadWachters.shift()(); };
  window.__uploadsWachtend = () => uploadWachters.length;
  const assets = { upload: async (f) => { if (opties.uploadWacht) await new Promise((r) => uploadWachters.push(r)); const id = "a" + ++teller; writes.push({ op: "upload", naam: f.name }); return { id, url: "/_blob/" + id, contentType: f.type }; } };
  const user = { isOwner: async () => opties.eigenaar !== false, canEdit: async () => true };
  /* Projectassistent: een vast testantwoord; elke vraag komt in window.__samples. `geenSample` = niet beschikbaar,
     `sampleFout` = de aanroep wordt geweigerd met deze code. */
  const samples = (window.__samples = []);
  const sample = async (invoer, opts = {}) => {
    samples.push(kopie(invoer));
    if (opties.sampleFout) throw Object.assign(new Error(opties.sampleFout), { code: opties.sampleFout });
    /* `sampleHulpmiddel` = {name, input}: de nagebootste Claude roept dat hulpmiddel van de pagina aan.
       `sampleAntwoord` = eigen antwoordtekst; `sampleZonderHulpmiddelen` = een aanroep met tools wordt geweigerd. */
    if (opties.sampleZonderHulpmiddelen && opts.tools) throw Object.assign(new Error("tools"), { code: "tools_unavailable" });
    if (opties.sampleHulpmiddel && opts.tools) { const h = opts.tools.find((x) => x.name === opties.sampleHulpmiddel.name); if (h) await h.execute(opties.sampleHulpmiddel.input || {}); }
    window.__sampleOpties = (window.__sampleOpties || []).concat([{ tools: (opts.tools || []).map((x) => x.name), cache: opts.cache }]);
    const text = opties.sampleAntwoord || "Testantwoord van de assistent.";
    opts.onText?.({ text, delta: text });
    return { text, truncated: false };
  };
  const namen = { db, assets, user, dictation: null, sample: opties.geenSample ? null : sample };
  if (opties.geenClaude) return;
  window.claude = { use: (naam) => new Promise((res, rej) => setTimeout(() => {
    if (opties.dbFout && naam === "db") return rej(Object.assign(new Error("geweigerd"), { code: "not_granted" }));
    res(opties.geenDb && naam === "db" ? null : namen[naam] ?? null);
  }, 0)) };
})();
