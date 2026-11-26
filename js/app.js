/* Roosterwijzer – logica en weergave. Geen externe bibliotheken nodig. */
(function () {
  "use strict";

  // Voorbeeld van een concept uit de beheerpagina: index.html?concept
  let D = window.ROOSTER;
  if (/[?&]concept\b/.test(location.search)) {
    try { const c = JSON.parse(localStorage.getItem("roosterwijzer-concept") || "null"); if (c) { D = c; document.documentElement.classList.add("concept"); } } catch (e) { /* geen concept */ }
  }
  const LP = window.LEERPLAN;
  const DAGEN = ["ma", "di", "wo", "do", "vr", "za"];
  const STAP = 15;            // minuten, voor het plaatsen van individuele lessen
  const DUUR = LP.LESDUUR_INSTRUMENT || 60;

  // ---------- hulpfuncties ----------
  const toMin = (s) => { const [h, m] = String(s).replace(".", ":").split(":").map(Number); return h * 60 + (m || 0); };
  const fmt = (m) => String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const $ = (sel, el = document) => el.querySelector(sel);
  const locNaam = (id) => (D.LOCATIES[id] || { naam: id }).naam;
  const reis = (a, b) => {
    if (a === b) return 0;
    return D.REISTIJD[a + "-" + b] ?? D.REISTIJD[b + "-" + a] ?? D.STANDAARD_REISTIJD;
  };

  // ---------- taal ----------
  let taal = "nl";
  const t = (k) => (window.TEKSTEN[taal] && window.TEKSTEN[taal][k]) ?? window.TEKSTEN.nl[k] ?? k;

  // ---------- toestand ----------
  const standaardBeschikbaar = () => ({
    jongeren: {
      ma: { aan: true, van: "15:30", tot: "21:00" }, di: { aan: true, van: "15:30", tot: "21:00" },
      wo: { aan: true, van: "12:30", tot: "21:00" }, do: { aan: true, van: "15:30", tot: "21:00" },
      vr: { aan: true, van: "15:30", tot: "21:00" }, za: { aan: true, van: "08:30", tot: "17:00" }
    },
    volwassenen: {
      ma: { aan: true, van: "17:30", tot: "22:00" }, di: { aan: true, van: "17:30", tot: "22:00" },
      wo: { aan: true, van: "17:30", tot: "22:00" }, do: { aan: true, van: "17:30", tot: "22:00" },
      vr: { aan: true, van: "17:30", tot: "22:00" }, za: { aan: true, van: "08:30", tot: "17:00" }
    }
  });

  const S = {
    traject: "jongeren",
    graadIdx: 1,
    lj: "2.1",
    richting: "klassiek",
    instrument: "",
    leerkracht: "",
    locaties: Object.keys(D.LOCATIES),
    voorkeurLoc: "",
    beschikbaar: standaardBeschikbaar().jongeren,
    marge: 0,
    keuzes: {},      // onderdeel-id -> optie-id
    extra: [],       // optie-id's van keuzevakken
    gekozenVoorstel: -1
  };

  // ---------- leerplan opvragen ----------
  const graden = () => LP[S.traject].graden;
  const graad = () => graden()[S.graadIdx] || graden()[0];
  const richtingen = () => {
    const g = graad();
    return Object.entries(g.richtingen).filter(([, r]) => !r.leerjaren || r.leerjaren.includes(S.lj));
  };
  const richting = () => {
    const lijst = richtingen();
    const r = lijst.find(([k]) => k === S.richting) || lijst[0];
    return r ? { id: r[0], ...r[1] } : null;
  };
  const onderdelen = () => (richting() ? richting().onderdelen : []);
  const instrumentOnderdeel = () => onderdelen().find((o) => o.soort === "instrument" || o.soort === "prelude");

  // ---------- opties per onderdeel ----------
  const sessie = (x, extra = {}) => {
    const van = toMin(x.van), tot = toMin(x.tot);
    const blok = !!x.blok || extra.blok;
    return { dag: x.dag, van, tot, loc: x.loc, vak: x.vak, lkr: x.lkr, blok, duur: blok ? DUUR : tot - van, controleren: !!x.controleren, ...extra };
  };
  const tupel = (r) => Array.isArray(r) ? ({ les: r[0], loc: r[1], dag: r[2], van: r[3], tot: r[4], lkr: r[5] }) : r;
  const okLoc = (loc) => S.locaties.includes(loc);

  function instrumentLessen() {
    const o = instrumentOnderdeel();
    if (!o || o.soort !== "instrument") return [];
    const key = o.vast || S.instrument;
    const lijst = D.INSTRUMENTEN[o.stijl] || {};
    return lijst[key] ? lijst[key].lessen : [];
  }

  function opties(o) {
    const lj = S.lj;
    const res = [];
    if (o.soort === "groepsvak") {
      D.GROEPSVAKKEN.forEach((g, i) => {
        if (g.vak === o.vak && g.lj.includes(lj) && okLoc(g.loc) && !g.reeks)
          res.push({ id: "g" + i, titel: g.vak + (g.groep ? " · " + t("groep") + " " + g.groep : ""), sessies: [sessie(g)] });
      });
    } else if (o.soort === "reeks") {
      const groepen = new Map();
      D.GROEPSVAKKEN.forEach((g, i) => {
        if (g.vak !== o.vak || !g.lj.includes(lj) || !okLoc(g.loc)) return;
        const k = g.reeks || "los" + i;
        if (!groepen.has(k)) groepen.set(k, []);
        groepen.get(k).push(g);
      });
      for (const [k, lijst] of groepen) {
        const g = lijst[0];
        res.push({ id: "r" + k, titel: g.vak + " · " + locNaam(g.loc) + (g.groep ? " · " + t("groep") + " " + g.groep : ""), sessies: lijst.map((x) => sessie(x)) });
      }
    } else if (o.soort === "instrument") {
      const lessen = instrumentLessen();
      D.INSTRUMENT_BLOKKEN.forEach((r, i) => {
        const x = tupel(r);
        if (!lessen.includes(x.les) || !okLoc(x.loc)) return;
        if (S.leerkracht && x.lkr !== S.leerkracht) return;
        const lang = toMin(x.tot) - toMin(x.van) > DUUR;
        res.push({ id: "i" + i, titel: x.les + " · " + x.lkr, sessies: [sessie({ ...x, vak: x.les }, { blok: lang, individueel: true })] });
      });
    } else if (o.soort === "groepsmusiceren") {
      const g = graad().graad;
      const instr = (instrumentOnderdeel() && (instrumentOnderdeel().vast || S.instrument)) || "";
      const pas = (e) => e.richting === o.stijl && okLoc(e.loc) &&
        (!e.graad || e.graad.includes(g)) &&
        (S.traject === "volwassenen" || e.traject !== "volwassenen") && !e.enkelCreerend;
      let kandidaten = D.GROEPSMUSICEREN.map((e, i) => [e, i]).filter(([e]) => pas(e));
      const specifiek = kandidaten.filter(([e]) => !instr || !e.voor.length || e.voor.includes(instr));
      if (specifiek.length) kandidaten = specifiek;
      kandidaten.forEach(([e, i]) => res.push({ id: "m" + i, titel: e.vak + " · " + e.lkr, sessies: [sessie(e)] }));
    } else if (o.soort === "carrousel") {
      D.CARROUSEL.forEach((r, i) => {
        const x = tupel(r);
        if (okLoc(x.loc)) res.push({ id: "c" + i, titel: "Carrousel " + x.les + " · " + x.lkr, sessies: [sessie({ ...x, vak: "Instrumentencarrousel " + x.les })] });
      });
    } else if (o.soort === "pad") {
      D.PAD_INDIVIDUEEL.forEach((r, i) => {
        const x = tupel(r);
        if (okLoc(x.loc)) res.push({ id: "p" + i, titel: x.les + " · " + x.lkr, sessies: [sessie({ ...x, vak: x.les }, { blok: toMin(x.tot) - toMin(x.van) > DUUR, individueel: true })] });
      });
    } else if (o.soort === "prelude") {
      D.PRELUDE.forEach((r, i) => {
        const x = tupel(r);
        if (S.instrument && x.les !== S.instrument) return;
        if (okLoc(x.loc)) res.push({ id: "pr" + i, titel: "Prelude " + x.les + " · " + x.lkr, sessies: [sessie({ ...x, vak: "Prelude " + x.les }, { blok: toMin(x.tot) - toMin(x.van) > DUUR })] });
      });
    } else if (o.soort === "volw-mcv" || o.soort === "volw-lab") {
      const lijst = o.soort === "volw-mcv" ? D.VOLWASSENEN_MCV : D.VOLWASSENEN_MUZIEKLAB;
      lijst.forEach((e, i) => {
        if (e.richting === o.richting && e.lj.includes(lj) && okLoc(e.loc))
          res.push({ id: (o.soort === "volw-mcv" ? "vm" : "vl") + i, titel: e.vak + " · " + e.lkr, sessies: [sessie(e)] });
      });
    }
    return res;
  }

  function keuzeOpties() {
    const r = richting();
    if (!r || !r.keuze) return [];
    if (S.traject === "volwassenen")
      return D.VOLWASSENEN_KEUZE.map((e, i) => ({ id: "vk" + i, titel: e.vak, sessies: [sessie(e)] })).filter((x) => okLoc(x.sessies[0].loc));
    return D.KEUZEVAKKEN.map((e, i) => ({ id: "k" + i, titel: e.vak, sessies: [sessie(e)], lj: e.lj }))
      .filter((x) => x.lj.includes(S.lj) && okLoc(x.sessies[0].loc))
      .sort((a, b) => DAGEN.indexOf(a.sessies[0].dag) - DAGEN.indexOf(b.sessies[0].dag) || a.sessies[0].van - b.sessies[0].van);
  }

  // ---------- planning ----------
  function beschik(dag) {
    const b = S.beschikbaar[dag];
    if (!b || !b.aan) return null;
    return { van: toMin(b.van), tot: toMin(b.tot) };
  }

  // Past één sessie op zich binnen de beschikbaarheid?
  function pastAlleen(s) {
    const b = beschik(s.dag);
    if (!b) return false;
    const van = Math.max(s.van, b.van), tot = Math.min(s.tot, b.tot);
    return s.blok ? tot - van >= s.duur : (s.van >= b.van && s.tot <= b.tot);
  }

  // Plant één dag. Geeft { ok, items, wacht, reden } terug.
  function planDag(dag, sessies) {
    const b = beschik(dag);
    if (!b) return { ok: false, reden: { soort: "beschik", s: sessies[0] } };
    const vast = sessies.filter((s) => !s.blok).map((s) => ({ ...s, start: s.van, eind: s.tot }));
    const blokken = sessies.filter((s) => s.blok);
    for (const s of vast) if (s.start < b.van || s.eind > b.tot) return { ok: false, reden: { soort: "beschik", s } };

    const check = (items) => {
      const z = [...items].sort((a, c) => a.start - c.start);
      let wacht = 0;
      for (let i = 1; i < z.length; i++) {
        const a = z[i - 1], c = z[i];
        if (c.start < a.eind) return { ok: false, reden: { soort: "overlap", a, c } };
        const nodig = a.loc === c.loc ? 0 : reis(a.loc, c.loc) + S.marge;
        if (c.start - a.eind < nodig) return { ok: false, reden: { soort: "reis", a, c, nodig } };
        wacht += c.start - a.eind - (a.loc === c.loc ? 0 : reis(a.loc, c.loc));
      }
      return { ok: true, items: z, wacht };
    };

    const basis = check(vast);
    if (!basis.ok) return basis;
    if (!blokken.length) return basis;

    let best = null, laatsteReden = null;
    const zoek = (i, gekozen) => {
      if (i === blokken.length) {
        const r = check(gekozen);
        if (r.ok) { if (!best || r.wacht < best.wacht) best = r; } else laatsteReden = r.reden;
        return;
      }
      const s = blokken[i];
      const van = Math.max(s.van, b.van), tot = Math.min(s.tot, b.tot);
      for (let st = van; st + s.duur <= tot; st += STAP) {
        zoek(i + 1, [...gekozen, { ...s, start: st, eind: st + s.duur }]);
        if (best && best.wacht === 0) return;
      }
    };
    zoek(0, vast);
    if (best) return best;
    return { ok: false, reden: laatsteReden && laatsteReden.soort !== "overlap" ? laatsteReden : { soort: "blok", s: blokken[0] } };
  }

  function plan(gekozenOpties) {
    const perDag = {};
    for (const o of gekozenOpties) for (const s of o.sessies) (perDag[s.dag] = perDag[s.dag] || []).push({ ...s, optie: o.id });
    const dagen = {}; let wacht = 0; const conflicten = [];
    for (const d of DAGEN) {
      if (!perDag[d]) continue;
      const r = planDag(d, perDag[d]);
      if (!r.ok) { conflicten.push({ dag: d, ...r.reden }); dagen[d] = { items: perDag[d].map((s) => ({ ...s, start: s.van, eind: s.blok ? s.van + s.duur : s.tot, fout: true })) }; }
      else { dagen[d] = r; wacht += r.wacht; }
    }
    const locs = new Set(gekozenOpties.flatMap((o) => o.sessies.map((s) => s.loc)));
    const nDagen = Object.keys(dagen).length;
    let laat = 0;
    for (const d in dagen) for (const it of dagen[d].items) laat = Math.max(laat, it.eind);
    let score = nDagen * 100 + locs.size * 25 + wacht * 0.5;
    if (S.voorkeurLoc) for (const l of locs) if (l !== S.voorkeurLoc) score += 40;
    if (laat > 20 * 60) score += (laat - 20 * 60) / 3;
    // Instrumentblok: hoe minder vrije tijd binnen het blok, hoe kleiner de kans op een lesuur
    for (const d in dagen) for (const it of dagen[d].items) if (it.blok) {
      let bezet = 0;
      for (const x of dagen[d].items) if (!x.blok) bezet += Math.max(0, Math.min(x.eind, it.tot) - Math.max(x.start, it.van));
      const vrij = it.tot - it.van - bezet;
      if (vrij < 120) score += (120 - vrij) * 0.6;
    }
    return { ok: conflicten.length === 0, dagen, conflicten, score, nDagen, nLocs: locs.size, wacht };
  }

  function voorstellen() {
    const ond = onderdelen();
    const lijsten = ond.map((o) => opties(o).filter((x) => x.sessies.every(pastAlleen)));
    if (!ond.length || lijsten.some((l) => !l.length)) return [];
    const top = [];
    const MAX = 8;
    let teller = 0;
    const rec = (i, gekozen) => {
      if (teller > 150000) return;
      if (i === lijsten.length) {
        teller++;
        const p = plan(gekozen);
        if (!p.ok) return;
        const sleutel = gekozen.map((g) => g.id).join("|");
        top.push({ keuzes: gekozen.map((g) => g.id), p, sleutel });
        top.sort((a, b) => a.p.score - b.p.score);
        if (top.length > MAX * 6) top.length = MAX * 6;
        return;
      }
      for (const o of lijsten[i]) {
        const tussen = plan([...gekozen, o]);
        if (!tussen.ok) continue;
        rec(i + 1, [...gekozen, o]);
      }
    };
    rec(0, []);
    // Verscheidenheid: niet acht keer hetzelfde voorstel met enkel een andere leerkracht.
    const gezien = new Set(); const uit = [];
    for (const v of top) {
      const vorm = Object.entries(v.p.dagen).map(([d, r]) => d + r.items.map((x) => x.loc + x.start).join(",")).join(";");
      if (gezien.has(vorm)) continue;
      gezien.add(vorm); uit.push(v);
      if (uit.length >= MAX) break;
    }
    return uit;
  }

  // ---------- URL-toestand (deelbare link) ----------
  function bewaar() {
    const o = { t: S.traject, g: S.graadIdx, l: S.lj, r: S.richting, i: S.instrument, k: S.leerkracht, loc: S.locaties, v: S.voorkeurLoc, b: S.beschikbaar, m: S.marge, c: S.keuzes, x: S.extra, taal };
    try { history.replaceState(null, "", "#" + encodeURIComponent(JSON.stringify(o))); } catch (e) { /* file:// in sommige browsers */ }
  }
  function laad() {
    if (!location.hash || location.hash.length < 3) return;
    try {
      const o = JSON.parse(decodeURIComponent(location.hash.slice(1)));
      Object.assign(S, { traject: o.t, graadIdx: o.g, lj: o.l, richting: o.r, instrument: o.i || "", leerkracht: o.k || "", locaties: o.loc, voorkeurLoc: o.v || "", beschikbaar: o.b, marge: o.m || 0, keuzes: o.c || {}, extra: o.x || [] });
      if (o.taal && window.TALEN_ACTIEF.includes(o.taal)) taal = o.taal;
    } catch (e) { /* ongeldige link: standaardwaarden */ }
  }

  // =====================================================================
  //  WEERGAVE
  // =====================================================================

  // ---------- iconen (lijntekeningen, 24x24) ----------
  const ICOON = {
    kalender: '<path d="M8 2v4M16 2v4M3 10h18"/><rect x="3" y="4" width="18" height="18" rx="3"/>',
    klok: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    pin: '<path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
    persoon: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>',
    links: '<path d="M15 18l-6-6 6-6"/>',
    rechts: '<path d="M9 18l6-6-6-6"/>',
    neer: '<path d="M6 9l6 6 6-6"/>',
    vink: '<path d="M5 12.5l4.5 4.5L19 7"/>',
    kruis: '<path d="M6 6l12 12M18 6L6 18"/>',
    print: '<path d="M7 9V3h10v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M7 14h10v7H7z"/>',
    deel: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4"/>',
    auto: '<path d="M5 17h14M6 17l1.5-6h9L18 17M7 17v2M17 17v2"/><circle cx="8" cy="14" r=".6"/><circle cx="16" cy="14" r=".6"/>',
    noot: '<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
    lijst: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
    raster: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    wissel: '<path d="M7 7h11l-3-3M17 17H6l3 3"/>',
    let: '<path d="M12 3l10 18H2L12 3z"/><path d="M12 10v5M12 18v.5"/>',
    kind: '<circle cx="12" cy="7" r="3.5"/><path d="M6 21v-3a6 6 0 0 1 12 0v3"/>',
    volw: '<circle cx="9" cy="7" r="3.5"/><path d="M3 21v-2a6 6 0 0 1 12 0v2"/><circle cx="17.5" cy="8.5" r="2.5"/><path d="M16 14.2a5 5 0 0 1 6 4.8v2"/>'
  };
  const ic = (n, cls = "") => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICOON[n]}</svg>`;

  // ---------- kleuren per soort les ----------
  const SOORT_KLEUR = { groepsvak: "paars", reeks: "paars", "volw-mcv": "paars", "volw-lab": "paars", instrument: "blauw", pad: "blauw", prelude: "groen", carrousel: "groen", groepsmusiceren: "geel", keuze: "roze" };
  const initialen = (n) => n.replace(/^nog te bepalen$/i, "?").split(/[\s.-]+/).filter(Boolean).map((x) => x[0]).join("").slice(0, 2).toUpperCase();
  const avatarKleur = (n) => { let h = 0; for (const c of n) h = (h * 31 + c.charCodeAt(0)) % 360; return `hsl(${h} 55% 78%)`; };
  const avatar = (n) => `<span class="avatar" style="background:${avatarKleur(n)}">${esc(initialen(n))}</span>`;

  // ---------- UI-toestand ----------
  const U = { stap: 0, bezocht: new Set([0]), weergave: window.matchMedia("(max-width: 760px)").matches ? "lijst" : "week", eigen: false, pop: null };
  let laatsteVoorstellen = [];

  // Welke opties zijn gekozen, en bij welk onderdeel horen ze?
  function gekozenOpties() {
    const uit = [];
    for (const o of onderdelen()) {
      const id = S.keuzes[o.id];
      if (!id) continue;
      const opt = opties(o).find((x) => x.id === id);
      if (opt) uit.push({ ...opt, ond: o });
    }
    const ko = keuzeOpties();
    for (const id of S.extra) { const opt = ko.find((x) => x.id === id); if (opt) uit.push({ ...opt, ond: { id: "extra", soort: "keuze", label: t("keuzevakken") } }); }
    return uit;
  }

  const instrumentNodig = () => { const io = instrumentOnderdeel(); return io && !io.vast && io.soort === "instrument" && !S.instrument; };
  const klaarVoorPlanning = () => !instrumentNodig() && S.locaties.length > 0;

  // ---------- stappen (linkerkolom) ----------
  function stappen() {
    const g = graad(), r = richting(), io = instrumentOnderdeel();
    const instrNaam = () => {
      if (!io) return "";
      if (io.vast) return D.INSTRUMENTEN[io.stijl][io.vast].naam;
      if (io.soort === "prelude") return S.instrument ? S.instrument[0].toUpperCase() + S.instrument.slice(1) : "";
      return S.instrument ? D.INSTRUMENTEN[io.stijl][S.instrument].naam : "";
    };
    const dagenAan = DAGEN.filter((d) => S.beschikbaar[d].aan).map((d) => t(d + "_k")).join(", ");
    return [
      { id: "wie", titel: t("stap_wie"), samenvatting: S.traject === "jongeren" ? t("jongeren") : t("volwassenen"), klaar: true },
      { id: "graad", titel: t("stap_graad"), samenvatting: g.naam + (S.lj === "Prelude" ? "" : " · " + S.lj), klaar: true },
      { id: "wat", titel: t("stap_wat"), samenvatting: instrumentNodig() ? [richtingen().length > 1 ? r.naam : "", t("nog_instrument")].filter(Boolean).join(" · ") : ([richtingen().length > 1 ? r.naam : "", instrNaam()].filter(Boolean).join(" · ") || r.naam), klaar: !instrumentNodig(), nodig: instrumentNodig() },
      { id: "wanneer", titel: t("stap_wanneer"), samenvatting: dagenAan || "—", klaar: true },
      { id: "waar", titel: t("stap_locaties"), samenvatting: S.locaties.length === Object.keys(D.LOCATIES).length ? t("alle_locaties") : S.locaties.map(locNaam).join(", ") || "—", klaar: S.locaties.length > 0 }
    ];
  }

  function tegels(name, items, waarde, opts = {}) {
    return `<div class="${opts.groot ? "tegels" : "pillen"}" role="${opts.multi ? "group" : "radiogroup"}">` + items.map(([v, label, extra]) => {
      const aan = opts.multi ? waarde.includes(v) : waarde === v;
      return `<label class="${opts.groot ? "tegel" : "pil"} ${aan ? "aan" : ""}"><input type="${opts.multi ? "checkbox" : "radio"}" name="${name}" value="${esc(v)}" ${aan ? "checked" : ""}>${extra || ""}<span>${esc(label)}</span></label>`;
    }).join("") + `</div>`;
  }

  function stapInhoud(id) {
    const g = graad(), r = richting(), io = instrumentOnderdeel();
    if (id === "wie") {
      return tegels("traject", [["jongeren", t("jongeren"), ic("kind")], ["volwassenen", t("volwassenen"), ic("volw")]], S.traject, { groot: true });
    }
    if (id === "graad") {
      let h = tegels("graad", graden().map((gr, gi) => [String(gi), gr.naam]), String(S.graadIdx));
      if (g.leerjaren.length > 1) h += `<p class="veldlabel">${t("leerjaar")}</p>` + tegels("leerjaar", g.leerjaren.map((l) => [l, l]), S.lj);
      h += `<p class="uitleg">${esc(g.info)}</p>`;
      if (g.aanname) h += `<p class="waarschuwing">${ic("info")} ${t("aanname")}</p>`;
      return h;
    }
    if (id === "wat") {
      let h = "";
      const rs = richtingen();
      if (rs.length > 1) h += `<p class="veldlabel">${t("stap_richting")}</p>` + tegels("richting", rs.map(([k, v]) => [k, v.naam]), r.id);
      if (r.aanname) h += `<p class="waarschuwing">${ic("info")} ${t("aanname")}</p>`;
      if (io && io.soort === "instrument" && !io.vast) {
        h += `<p class="veldlabel">${t("stap_instrument")}</p>` + tegels("instrument", Object.entries(D.INSTRUMENTEN[io.stijl]).map(([k, v]) => [k, v.naam.replace(/ \(JPR\)$/, "")]), S.instrument);
        if (S.instrument) {
          const lk = leerkrachtenVoorInstrument();
          if (lk.length > 1) {
            h += `<label class="veldlabel" for="leerkracht">${t("leerkracht")}</label><div class="select"><select id="leerkracht"><option value="">${t("geen_voorkeur")}</option>` +
              lk.map(([n, l]) => `<option value="${esc(n)}" ${n === S.leerkracht ? "selected" : ""}>${esc(n)} · ${esc(l)}</option>`).join("") + `</select>${ic("neer")}</div><p class="uitleg">${t("leerkracht_uitleg")}</p>`;
          }
        }
      } else if (io && io.soort === "prelude") {
        h += `<p class="veldlabel">${t("stap_instrument")}</p>` + tegels("instrument", [...new Set(D.PRELUDE.map((x) => tupel(x).les))].sort().map((k) => [k, k[0].toUpperCase() + k.slice(1)]), S.instrument);
      }
      if (!h) h += `<p class="uitleg boven">${t("niets_te_kiezen")}</p><ul class="volgt">${onderdelen().map((o) => `<li>${esc(o.label)}</li>`).join("")}</ul>`;
      const ko = keuzeOpties();
      if (ko.length) {
        h += `<p class="veldlabel">${t("keuzevakken")}</p><div class="vinkjes">` + ko.map((x) => {
          const s = x.sessies[0];
          return `<label class="vinkje"><input type="checkbox" name="extra" value="${x.id}" ${S.extra.includes(x.id) ? "checked" : ""}><span class="box">${ic("vink")}</span><span>${esc(x.titel)}<small>${t(s.dag + "_k")} ${fmt(s.van)}–${fmt(s.tot)}</small></span></label>`;
        }).join("") + `</div>`;
      }
      return h;
    }
    if (id === "waar") {
      let h = tegels("loc", Object.entries(D.LOCATIES).map(([k, v]) => [k, v.naam]), S.locaties, { multi: true });
      h += `<label class="veldlabel" for="voorkeur">${t("liefst_in")}</label><div class="select"><select id="voorkeur"><option value="">${t("om_het_even")}</option>` +
        S.locaties.map((k) => `<option value="${k}" ${k === S.voorkeurLoc ? "selected" : ""}>${esc(locNaam(k))}</option>`).join("") + `</select>${ic("neer")}</div>`;
      h += `<label class="veldlabel" for="marge">${t("extra_marge")}</label><div class="select"><select id="marge">${[0, 5, 10, 15, 30].map((m) => `<option value="${m}" ${m === S.marge ? "selected" : ""}>+ ${m} ${t("min")}</option>`).join("")}</select>${ic("neer")}</div><p class="uitleg">${t("reistijd_uitleg")}</p>`;
      return h;
    }
    if (id === "wanneer") {
      return `<p class="uitleg boven">${t("wanneer_uitleg")}</p><div class="beschik">` + DAGEN.map((d) => {
        const b = S.beschikbaar[d];
        return `<div class="brij ${b.aan ? "" : "uit"}"><label class="schakel"><input type="checkbox" data-dag="${d}" class="baan" ${b.aan ? "checked" : ""}><span class="knop"></span><span>${t(d)}</span></label>
          <span class="uren"><input type="time" step="900" data-dag="${d}" class="bvan" value="${b.van}" ${b.aan ? "" : "disabled"} aria-label="${t(d)} ${t("van")}"><i>–</i><input type="time" step="900" data-dag="${d}" class="btot" value="${b.tot}" ${b.aan ? "" : "disabled"} aria-label="${t(d)} ${t("tot")}"></span></div>`;
      }).join("") + `</div>`;
    }
    return "";
  }

  function leerkrachtenVoorInstrument() {
    const lessen = instrumentLessen();
    const set = new Map();
    D.INSTRUMENT_BLOKKEN.forEach((r) => {
      const x = tupel(r);
      if (lessen.includes(x.les) && okLoc(x.loc)) { if (!set.has(x.lkr)) set.set(x.lkr, new Set()); set.get(x.lkr).add(locNaam(x.loc)); }
    });
    return [...set.entries()].map(([n, l]) => [n, [...l].join(", ")]).sort((a, b) => a[0].localeCompare(b[0]));
  }

  // Onthoudt welk veld de focus had, zodat die na het hertekenen terugkomt (toetsenbord, schermlezer)
  function focusSleutel() {
    const a = document.activeElement;
    if (!a || !a.closest || !a.closest("#stappen")) return null;
    if (a.name && a.type === "radio" || a.type === "checkbox") return a.name ? `input[name="${a.name}"][value="${CSS.escape(a.value)}"]` : null;
    if (a.id) return "#" + CSS.escape(a.id);
    if (a.dataset.dag) return `.${[...a.classList][0]}[data-dag="${a.dataset.dag}"]`;
    if (a.classList.contains("stapkop")) return `.stap[data-i="${a.parentElement.dataset.i}"] .stapkop`;
    if (a.classList.contains("volgende")) return ".volgende";
    return null;
  }
  function herstelFocus(sleutel) {
    if (!sleutel) return;
    const el = document.querySelector(sleutel);
    if (el) el.focus({ preventScroll: false });
  }

  function renderStappen() {
    const sleutel = focusSleutel();
    renderStappenInhoud();
    herstelFocus(sleutel);
  }

  function renderStappenInhoud() {
    const st = stappen();
    $("#stappen").innerHTML = st.map((s, i) => {
      const open = U.stap === i;
      return `<section class="stap ${open ? "open" : ""} ${s.nodig ? "nodig" : ""}" data-i="${i}">
        <button type="button" class="stapkop" aria-expanded="${open}" aria-controls="stap-${s.id}">
          <span class="nr ${s.klaar && U.bezocht.has(i) ? "klaar" : ""}">${s.klaar && U.bezocht.has(i) && !open ? ic("vink") + `<span class="sr">${t("klaar")}</span>` : i + 1}</span>
          <span class="stapteksten"><span class="staptitel">${esc(s.titel)}</span><span class="stapsam">${esc(s.samenvatting)}</span></span>
          ${ic("neer", "pijl")}
        </button>
        ${open ? `<div class="stapinhoud" id="stap-${s.id}">${stapInhoud(s.id)}
          ${i < st.length - 1 ? `<button type="button" class="volgende" data-naar="${i + 1}">${t("volgende")} ${ic("rechts")}</button>` : `<button type="button" class="volgende" data-naar="-1">${t("klaar")} ${ic("vink")}</button>`}
        </div>` : ""}
      </section>`;
    }).join("");
  }

  function bindStappen() {
    const el = $("#stappen");
    el.addEventListener("click", (e) => {
      const kop = e.target.closest(".stapkop");
      if (kop) { const i = +kop.parentElement.dataset.i; U.stap = U.stap === i ? -1 : i; if (U.stap >= 0) U.bezocht.add(U.stap); renderStappen(); return; }
      const v = e.target.closest(".volgende");
      if (v) {
        U.stap = +v.dataset.naar; if (U.stap >= 0) U.bezocht.add(U.stap); renderStappenInhoud();
        const kop = document.querySelector(`.stap[data-i="${U.stap}"] .stapkop`) || $("#hoofd h2");
        if (kop) kop.focus();
        if (U.stap === -1 && window.matchMedia("(max-width: 760px)").matches) $("#hoofd").scrollIntoView({ behavior: "smooth" });
      }
    });
    el.addEventListener("change", (e) => {
      const x = e.target;
      let opnieuw = true;
      if (x.name === "traject") {
        S.traject = x.value; S.graadIdx = 1; S.lj = graden()[1].leerjaren[0];
        S.beschikbaar = standaardBeschikbaar()[S.traject]; S.instrument = ""; S.leerkracht = ""; S.richting = "klassiek";
      } else if (x.name === "graad") { S.graadIdx = +x.value; S.lj = graad().leerjaren[0]; if (!richtingen().some(([k]) => k === S.richting)) S.richting = richtingen()[0][0]; S.instrument = ""; S.leerkracht = ""; }
      else if (x.name === "leerjaar") { S.lj = x.value; }
      else if (x.name === "richting") { S.richting = x.value; S.instrument = ""; S.leerkracht = ""; }
      else if (x.name === "instrument") { S.instrument = x.value; S.leerkracht = ""; }
      else if (x.id === "leerkracht") { S.leerkracht = x.value; }
      else if (x.name === "extra") { S.extra = [...el.querySelectorAll('input[name="extra"]:checked')].map((y) => y.value); opnieuw = false; }
      else if (x.name === "loc") { S.locaties = [...el.querySelectorAll('input[name="loc"]:checked')].map((y) => y.value); if (!S.locaties.includes(S.voorkeurLoc)) S.voorkeurLoc = ""; }
      else if (x.id === "voorkeur") { S.voorkeurLoc = x.value; }
      else if (x.id === "marge") { S.marge = +x.value; }
      else if (x.classList.contains("baan")) { S.beschikbaar[x.dataset.dag].aan = x.checked; }
      else if (x.classList.contains("bvan")) { if (x.value) S.beschikbaar[x.dataset.dag].van = x.value; }
      else if (x.classList.contains("btot")) { if (x.value) S.beschikbaar[x.dataset.dag].tot = x.value; }
      if (opnieuw) { S.keuzes = {}; U.eigen = false; S.gekozenVoorstel = -1; }
      // Na het kiezen van een instrument meteen naar de volgende stap
      renderStappen();
      renderHoofd(opnieuw);
    });
  }

  // ---------- hoofdvenster ----------
  function pasVoorstelToe(i) {
    const v = laatsteVoorstellen[i];
    if (!v) return;
    S.keuzes = {};
    onderdelen().forEach((o, j) => { S.keuzes[o.id] = v.keuzes[j]; });
    S.gekozenVoorstel = i; U.eigen = false;
  }

  function renderHoofd(herbereken = true) {
    sluitPop();
    if (herbereken) {
      laatsteVoorstellen = klaarVoorPlanning() ? voorstellen() : [];
      if (!Object.keys(S.keuzes).length && laatsteVoorstellen.length) pasVoorstelToe(0);
    }
    const gekozen = gekozenOpties();
    const p = gekozen.length ? plan(gekozen) : null;

    // Kop
    const sub = [graad().naam + (S.lj === "Prelude" ? "" : " · " + S.lj), richtingen().length > 1 ? richting().naam : ""].filter(Boolean).join(" · ");
    $("#subtitel").textContent = sub;
    const nv = laatsteVoorstellen.length;
    const nav = $("#voorstelnav");
    if (nv) {
      nav.hidden = false;
      $("#vlabel").innerHTML = U.eigen ? t("eigen_keuze") : `${t("voorstel")} <b>${S.gekozenVoorstel + 1}</b> ${t("van_de")} ${nv}`;
      $("#vprev").disabled = !U.eigen && S.gekozenVoorstel <= 0;
      $("#vnext").disabled = !U.eigen && S.gekozenVoorstel >= nv - 1;
    } else nav.hidden = true;
    $("#hoofdacties").hidden = !gekozen.length;
    document.querySelector(".tip").hidden = !gekozen.length;

    // Statistiek
    $("#statistiek").innerHTML = p ? [
      [p.nDagen, p.nDagen === 1 ? t("dag") : t("dagen")],
      [p.nLocs, p.nLocs === 1 ? t("locatie_kort") : t("locaties_kort")],
      [gekozen.reduce((a, o) => a + o.sessies.length, 0), gekozen.reduce((a, o) => a + o.sessies.length, 0) === 1 ? t("les") : t("lessen")]
    ].map(([n, l]) => `<span class="stat"><b>${n}</b> ${esc(l)}</span>`).join("") : "";

    // Meldingen
    const m = [];
    if (p) for (const c of p.conflicten) m.push(`<div class="melding fout">${ic("let")}<span>${esc(conflictTekst(c))}</span></div>`);
    $("#meldingen").innerHTML = m.join("");

    // Daghoofden
    $("#daghoofden").innerHTML = DAGEN.map((d) => {
      const n = p && p.dagen[d] ? p.dagen[d].items.length : 0;
      return (d === "za" ? `<div class="dagtussen" aria-hidden="true"></div>` : "") +
        `<div class="daghoofd ${n ? "aan" : ""}"><span>${n ? `${n} ${n === 1 ? t("les") : t("lessen")}` : t("vrij")}</span><b>${t(d)}</b></div>`;
    }).join("");

    // Inhoud
    const doel = $("#kalender");
    doel.classList.toggle("lijstweergave", U.weergave === "lijst");
    document.querySelector(".kalenderwrap").classList.toggle("lijst", U.weergave === "lijst");
    document.querySelectorAll("[data-weergave]").forEach((b) => { const aan = b.dataset.weergave === U.weergave; b.classList.toggle("aan", aan); b.setAttribute("aria-pressed", aan); });
    if (!gekozen.length) { doel.innerHTML = legeStaat(); return; }
    U.scrollTop = doel.scrollTop;
    doel.innerHTML = U.weergave === "lijst" ? lijst(p) : week(p);
    // Scrollpositie enkel terugzetten als de tijdas verandert
    const as = U.weergave + ":" + (U.weergave === "week" ? JSON.stringify(tijdas(p)) : "");
    if (as !== U.laatsteAs) { doel.scrollTop = 0; doel.scrollLeft = 0; $("#daghoofden").scrollLeft = 0; U.laatsteAs = as; }
    else { doel.scrollTop = U.scrollTop || 0; }
    bewaar();
  }

  function legeStaat() {
    let titel = t("leeg_titel"), tekst = t("leeg_tekst"), stap = 0;
    if (instrumentNodig()) { titel = t("leeg_instrument_titel"); tekst = t("leeg_instrument_tekst"); stap = 2; }
    else if (!S.locaties.length) { titel = t("leeg_locatie_titel"); tekst = t("leeg_locatie_tekst"); stap = 4; }
    else if (klaarVoorPlanning() && !laatsteVoorstellen.length) { titel = t("geen_voorstellen_titel"); tekst = t("geen_voorstellen"); stap = 3; }
    return `<div class="leeg"><div class="leegkaart">${ic("noot", "groot")}<h3>${esc(titel)}</h3><p>${esc(tekst)}</p><button type="button" class="naarstap" data-stap="${stap}">${t("naar_stap")} ${stap + 1} ${ic("rechts")}</button></div></div>`;
  }

  function lesKaart(it, extraStijl = "", extraKlasse = "") {
    const kleur = it.fout ? "rood" : SOORT_KLEUR[it.soort] || "paars";
    return `<button type="button" class="les k-${kleur} ${it.blok ? "flex" : ""} ${extraKlasse}" data-optie="${esc(it.optie)}" data-dag="${it.dag}" style="${extraStijl}" ">
      <span class="lestitel">${esc(it.vak)}</span><span class="sr">${t(it.dag)}, </span>
      <span class="lestijd">${it.blok ? fmt(it.van) + " – " + fmt(it.tot) : fmt(it.start) + " – " + fmt(it.eind)}<span class="kortloc"> · ${esc(locNaam(it.loc))}</span></span>
      ${it.blok ? `<span class="lesblok">${t("blok_kort")}</span>` : ""}
      <span class="lesvoet">${avatar(it.lkr)}<span class="sr">${esc(it.lkr)}, </span><span class="lesloc">${esc(locNaam(it.loc))}</span></span>
    </button>`;
  }

  function verrijk(p, gekozen) {
    const soortVan = {};
    for (const o of gekozen) soortVan[o.id] = o.ond.soort;
    for (const d in p.dagen) for (const it of p.dagen[d].items) { it.soort = soortVan[it.optie]; it.dag = d; }
    return p;
  }

  // Vaste tijdassen: één voor maandag–vrijdag, één voor zaterdag.
  // Ze veranderen niet bij het bladeren door voorstellen; enkel als een les
  // buiten het standaardbereik valt, wordt de as verlengd.
  const AS_WEEK = { min: 13 * 60, max: 22 * 60 };
  const AS_ZAT = { min: 8 * 60, max: 17 * 60 };
  function tijdas(p) {
    const w = { ...AS_WEEK }, z = { ...AS_ZAT };
    const neem = (d, it) => {
      const as = d === "za" ? z : w;
      as.min = Math.min(as.min, it.blok ? it.van : it.start);
      as.max = Math.max(as.max, it.blok ? it.tot : it.eind);
    };
    for (const v of laatsteVoorstellen) for (const d in v.p.dagen) v.p.dagen[d].items.forEach((it) => neem(d, it));
    for (const d in p.dagen) p.dagen[d].items.forEach((it) => neem(d, it));
    for (const a of [w, z]) { a.min = Math.floor(a.min / 60) * 60; a.max = Math.ceil(a.max / 60) * 60; }
    return { w, z };
  }

  function dagKolom(p, d, as, PX) {
    let h = "";
    const min = as.min;
    const dag = p.dagen[d];
    if (dag) {
      const items = [...dag.items].sort((a, b) => (a.blok ? a.van : a.start) - (b.blok ? b.van : b.start));
      const vast = items.filter((x) => !x.blok), blokken = items.filter((x) => x.blok);
      blokken.forEach((it, j) => {
        // Staat er een groepsles bovenaan het blok, dan de tekst van het blok onderaan zetten
        const onder = vast.some((x) => x.start < it.tot && x.eind > it.van && x.start - it.van < 50);
        h += lesKaart(it, `left:${j * 6}px;top:${(it.van - min) * PX + 3}px;height:${Math.max((it.tot - it.van) * PX - 6, 52)}px`, onder ? "onder" : "");
      });
      const inBlok = (x) => blokken.some((b) => x.start < b.tot && x.eind > b.van);
      vast.forEach((it, i) => {
        const breed = inBlok(it) ? "left:22px;right:4px;" : "";
        const hoogte = Math.max((it.eind - it.start) * PX - 6, 52);
        h += lesKaart(it, `${breed}top:${(it.start - min) * PX + 3}px;height:${hoogte}px`, hoogte < 84 ? "kort" : "");
        const nx = vast[i + 1];
        if (!it.fout && nx && nx.loc !== it.loc) h += `<span class="reis" style="top:${(it.eind - min) * PX - 2}px">${ic("auto")} ±${reis(it.loc, nx.loc)} ${t("min")}</span>`;
      });
    }
    return `<div class="kol" style="background-size:100% ${60 * PX}px">${h}</div>`;
  }

  function urenKolom(as, PX, klasse = "") {
    let u = "";
    for (let m = as.min; m <= as.max; m += 60) u += `<span class="uur" style="top:${(m - as.min) * PX}px">${Math.floor(m / 60)} u</span>`;
    return `<div class="urenkol ${klasse}">${u}</div>`;
  }

  function week(p) {
    verrijk(p, gekozenOpties());
    const { w, z } = tijdas(p);
    // Beide delen even hoog: ze vullen de beschikbare hoogte (anders scrollt de kalender)
    const kal = $("#kalender");
    const beschikbaar = kal.clientHeight - 40;
    const langste = Math.max(w.max - w.min, z.max - z.min);
    const H = Math.max(langste * 1, Math.min(langste * 3, beschikbaar));
    const PXw = H / (w.max - w.min), PXz = H / (z.max - z.min);
    const dagen = DAGEN.filter((d) => d !== "za").map((d) => dagKolom(p, d, w, PXw)).join("");
    return `<div class="week" style="height:${H + 12}px">${urenKolom(w, PXw)}${dagen}${urenKolom(z, PXz, "zat")}${dagKolom(p, "za", z, PXz)}</div>`;
  }

  function lijst(p) {
    verrijk(p, gekozenOpties());
    return DAGEN.filter((d) => p.dagen[d]).map((d) => {
      const items = [...p.dagen[d].items].sort((a, b) => (a.blok ? a.van : a.start) - (b.blok ? b.van : b.start));
      return `<section class="lijstdag"><h3>${t(d)}</h3>` + items.map((it, i) => {
        const nx = items[i + 1];
        return lesKaart(it) + (!it.fout && !it.blok && nx && !nx.blok && nx.loc !== it.loc ? `<span class="reis los">${ic("auto")} ${t("verplaatsing")} ±${reis(it.loc, nx.loc)} ${t("min")}</span>` : "");
      }).join("") + `</section>`;
    }).join("");
  }

  function conflictTekst(c) {
    const naam = (s) => s.vak + " (" + locNaam(s.loc) + ")";
    if (c.soort === "overlap") return `${t(c.dag)}: ${naam(c.a)} ${t("conflict_overlap")} ${naam(c.c)}.`;
    if (c.soort === "reis") return `${t(c.dag)}: ${t("conflict_reis")} ${locNaam(c.c.loc)} ${t("conflict_reis2")} (${c.nodig} ${t("min")}).`.replace(/\s+\(/, " (");
    if (c.soort === "blok") return `${t(c.dag)}: ${t("conflict_blok")} ${naam(c.s)}.`;
    return `${t(c.dag)}: ${naam(c.s)} ${t("buiten_beschikbaarheid")}.`;
  }

  // ---------- detailvenster (klik op een les) ----------
  function sluitPop(terugFocus) {
    const p = $("#pop");
    const hadFocus = p && p.contains(document.activeElement);
    if (p) { p.hidden = true; p.innerHTML = ""; }
    U.pop = null; document.querySelectorAll(".les.actief").forEach((x) => x.classList.remove("actief"));
    // Focus terug naar de les waarvan het venster kwam
    if ((terugFocus || hadFocus) && U.popTerug) { const k = document.querySelector(`.les[data-optie="${CSS.escape(U.popTerug)}"]`); if (k) k.focus(); }
  }

  function openPop(kaart) {
    const optieId = kaart.dataset.optie, dag = kaart.dataset.dag;
    const gekozen = gekozenOpties();
    const optie = gekozen.find((o) => o.id === optieId);
    if (!optie) return;
    const p = plan(gekozen);
    const it = p.dagen[dag].items.find((x) => x.optie === optieId);
    const ond = optie.ond;
    U.pop = optieId;
    kaart.classList.add("actief");

    // Alternatieven voor hetzelfde onderdeel
    let alt = "";
    if (ond.id !== "extra") {
      const anderen = gekozen.filter((g) => g.ond.id !== ond.id);
      const lijst = opties(ond).filter((x) => x.id !== optieId).map((x) => {
        const past = x.sessies.every(pastAlleen);
        const pl = past ? plan([...anderen, x]) : null;
        return { x, ok: past && pl.ok, score: pl ? pl.score : 1e9, reden: !past ? t("buiten_beschikbaarheid") : (!pl.ok ? t("botst") : "") };
      }).sort((a, b) => (b.ok - a.ok) || (a.score - b.score));
      const MAX = 5;
      const knop = ({ x, ok, reden }, i) =>
        `<button type="button" class="alt ${ok ? "" : "nee"}" data-ond="${ond.id}" data-id="${x.id}" ${i >= MAX && !U.alles ? "hidden" : ""}>
          <span>${x.sessies.map((s) => `<b>${t(s.dag + "_k")}</b> ${fmt(s.van)}–${fmt(s.tot)}`).join(" + ")}<small>${esc(locNaam(x.sessies[0].loc))} · ${esc(x.sessies[0].lkr)}</small></span>
          ${ok ? ic("rechts") : `<em>${esc(reden)}</em>`}</button>`;
      alt = `<div class="alts"><p class="alttitel">${ic("wissel")} ${t("ander_moment")}</p>` +
        (lijst.length ? lijst.map(knop).join("") + (lijst.length > MAX && !U.alles ? `<button type="button" class="meer">${t("toon_alle")} (${lijst.length})</button>` : "")
          : `<p class="uitleg">${t("geen_alternatief")}</p>`) + `</div>`;
    }

    const pop = $("#pop");
    pop.innerHTML = `<div class="pophoofd"><h3 id="pop-titel" tabindex="-1">${esc(it.vak)}</h3><button type="button" class="sluit" aria-label="${t("sluiten")}">${ic("kruis")}</button></div>
      <ul class="popinfo">
        <li>${ic("kalender")}<span>${t(dag)}${optie.sessies.length > 1 ? ` <small>(${t("samen_met")} ${optie.sessies.filter((s) => s.dag !== dag).map((s) => t(s.dag).toLowerCase()).join(", ")})</small>` : ""}</span></li>
        <li>${ic("klok")}<span>${it.blok ? `${fmt(it.van)} – ${fmt(it.tot)}<small><b>${t("blok_titel")}</b> ${t("blok_uitleg")}</small>` : `${fmt(it.start)} – ${fmt(it.eind)}`}</span></li>
        <li>${ic("pin")}<span>Conservatorium ${esc(locNaam(it.loc))}</span></li>
        <li>${ic("persoon")}<span>${avatar(it.lkr)} ${esc(it.lkr)}</span></li>
      </ul>
      <span class="label k-${SOORT_KLEUR[ond.soort] || "paars"}">${esc(ond.label)}</span>
      ${it.controleren ? `<p class="waarschuwing licht">${ic("info")} ${t("controleren")}</p>` : ""}
      ${alt}
      ${ond.id === "extra" ? `<button type="button" class="verwijder" data-extra="${optieId}">${t("verwijderen")}</button>` : ""}`;
    pop.hidden = false;
    pop.setAttribute("aria-labelledby", "pop-titel");
    U.popTerug = optieId;
    setTimeout(() => { const kopje = $("#pop-titel"); if (kopje) kopje.focus(); }, 0);

    // Plaatsen naast de kaart (op gsm: onderaan als blad)
    if (window.matchMedia("(max-width: 760px)").matches) { pop.style.left = ""; pop.style.top = ""; return; }
    const r = kaart.getBoundingClientRect(), w = pop.offsetWidth, h = pop.offsetHeight;
    let left = r.right + 12; if (left + w > window.innerWidth - 12) left = r.left - w - 12;
    let top = Math.min(Math.max(12, r.top), window.innerHeight - h - 12);
    pop.style.left = Math.max(12, left) + "px"; pop.style.top = top + "px";
  }

  function bindHoofd() {
    $("#kalender").addEventListener("scroll", (e) => { $("#daghoofden").scrollLeft = e.target.scrollLeft; if (U.pop && !window.matchMedia("(max-width: 760px)").matches) sluitPop(); }, { passive: true });
    $("#kalender").addEventListener("click", (e) => {
      const ns = e.target.closest(".naarstap");
      if (ns) { U.stap = +ns.dataset.stap; U.bezocht.add(U.stap); renderStappen(); const st = document.querySelector(`.stap[data-i="${U.stap}"]`); if (st) { st.scrollIntoView({ behavior: "smooth", block: "nearest" }); const f = st.querySelector("input, select"); if (f) f.focus({ preventScroll: true }); } return; }
      const k = e.target.closest(".les");
      if (!k) return;
      if (U.pop === k.dataset.optie) { sluitPop(); return; }
      sluitPop(); openPop(k);
    });
    $("#pop").addEventListener("click", (e) => {
      if (e.target.closest(".sluit")) { sluitPop(true); return; }
      const a = e.target.closest(".alt");
      if (a) { S.keuzes[a.dataset.ond] = a.dataset.id; U.eigen = true; U.popTerug = a.dataset.id; renderHoofd(false); const k = document.querySelector(`.les[data-optie="${CSS.escape(a.dataset.id)}"]`); if (k) k.focus(); return; }
      if (e.target.closest(".meer")) { $("#pop").querySelectorAll(".alt[hidden]").forEach((x) => (x.hidden = false)); e.target.closest(".meer").remove(); return; }
      const v = e.target.closest(".verwijder");
      if (v) { S.extra = S.extra.filter((x) => x !== v.dataset.extra); renderStappen(); renderHoofd(false); }
    });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && U.pop) sluitPop(true); });
    document.addEventListener("click", (e) => { if (U.pop && !e.target.closest("#pop") && !e.target.closest(".les")) sluitPop(); });
    let rt; window.addEventListener("resize", () => { sluitPop(); clearTimeout(rt); rt = setTimeout(() => renderHoofd(false), 150); });
    $("#vprev").addEventListener("click", () => { pasVoorstelToe(U.eigen ? Math.max(S.gekozenVoorstel, 0) : S.gekozenVoorstel - 1); renderHoofd(false); });
    $("#vnext").addEventListener("click", () => { pasVoorstelToe(U.eigen ? Math.max(S.gekozenVoorstel, 0) : S.gekozenVoorstel + 1); renderHoofd(false); });
    document.querySelectorAll("[data-weergave]").forEach((b) => b.addEventListener("click", () => { U.weergave = b.dataset.weergave; renderHoofd(false); }));
    $("#print").addEventListener("click", () => window.print());
    $("#ics").addEventListener("click", downloadIcs);
    $("#link").addEventListener("click", async () => {
      bewaar();
      const lbl = $("#link span");
      try { await navigator.clipboard.writeText(location.href); lbl.textContent = t("link_gekopieerd"); setTimeout(() => (lbl.textContent = t("delen")), 2000); }
      catch (e) { prompt(t("link_kopieren"), location.href); }
    });
  }

  // ---------- agenda-export ----------
  function downloadIcs() {
    const p = plan(gekozenOpties());
    const [j1] = D.schooljaar.split("-").map(Number);
    const eerste = new Date(j1, 8, 1);
    const einde = `${j1 + 1}0630T235900`;
    const dagIdx = { ma: 1, di: 2, wo: 3, do: 4, vr: 5, za: 6 };
    const p2 = (n) => String(n).padStart(2, "0");
    const lijnen = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Conservatorium Kortrijk//Roosterwijzer//NL", "CALSCALE:GREGORIAN"];
    let n = 0;
    for (const d in p.dagen) for (const it of p.dagen[d].items) {
      const dt = new Date(eerste);
      while (dt.getDay() !== dagIdx[d]) dt.setDate(dt.getDate() + 1);
      const datum = `${dt.getFullYear()}${p2(dt.getMonth() + 1)}${p2(dt.getDate())}`;
      const tijd = (m) => `${p2(Math.floor(m / 60))}${p2(m % 60)}00`;
      const van = it.blok ? it.van : it.start, tot = it.blok ? it.tot : it.eind;
      lijnen.push("BEGIN:VEVENT", `UID:roosterwijzer-${Date.now()}-${n++}@conservatorium-kortrijk`, `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, "").slice(0, 15)}Z`,
        `DTSTART;TZID=Europe/Brussels:${datum}T${tijd(van)}`, `DTEND;TZID=Europe/Brussels:${datum}T${tijd(tot)}`,
        `RRULE:FREQ=WEEKLY;UNTIL=${einde}`, `SUMMARY:${it.vak}${it.blok ? " (" + t("blok_kort") + ")" : ""}`, `LOCATION:Conservatorium ${locNaam(it.loc)}`,
        `DESCRIPTION:${it.lkr}${it.blok ? " – " + t("blok_uitleg") : ""}`, ...(it.blok ? ["TRANSP:TRANSPARENT"] : []), "END:VEVENT");
    }
    lijnen.push("END:VCALENDAR");
    const blob = new Blob([lijnen.join("\r\n")], { type: "text/calendar" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = "lessenrooster-conservatorium.ics"; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  // ---------- teksten en opstart ----------
  function renderTeksten() {
    document.documentElement.lang = taal;
    document.querySelectorAll("[data-t]").forEach((el) => { el.textContent = t(el.dataset.t); });
    $("#schooljaar").textContent = `${t("schooljaar")} ${D.schooljaar}`;
    $("#bron").innerHTML = `${t("bron")} <a href="${D.bronUrl}" target="_blank" rel="noopener">${D.bronDatum}</a>. ${t("bron2")}`;
    const v = $("#vertaling"); v.textContent = t("vertaling"); v.hidden = !t("vertaling");
    const tk = $("#taalkeuze");
    if (window.TALEN_ACTIEF.length > 1) {
      tk.hidden = false;
      tk.innerHTML = window.TALEN_ACTIEF.map((l) => `<button type="button" data-taal="${l}" class="${l === taal ? "aan" : ""}" aria-pressed="${l === taal}">${l.toUpperCase()}</button>`).join("");
    } else tk.hidden = true;
  }

  function renderAlles() { renderTeksten(); renderStappen(); renderHoofd(true); }

  document.addEventListener("DOMContentLoaded", () => {
    const hadLink = location.hash.length > 3;
    laad();
    if (hadLink) { U.stap = -1; [0, 1, 2, 3, 4].forEach((i) => U.bezocht.add(i)); if (Object.keys(S.keuzes).length) U.eigen = true; }
    bindStappen();
    bindHoofd();
    $("#taalkeuze").addEventListener("click", (e) => { const b = e.target.closest("[data-taal]"); if (b) { taal = b.dataset.taal; renderAlles(); } });
    renderAlles();
  });

  // Voor tests
  window.__RW = { S, U, opties, onderdelen, plan, voorstellen, gekozenOpties };
})();
