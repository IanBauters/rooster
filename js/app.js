/* Roosterwijzer – publieke site. Rekenwerk in js/kern.js, geen externe bibliotheken. */
(function () {
  "use strict";
  const RW = window.RW;
  const { DAGEN, toMin, fmt } = RW;
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  // Voorbeeld van een concept uit het beheer: index.html?voorbeeld=2027-2028
  let J = window.ROOSTER;
  let voorbeeld = null;
  const vb = new URLSearchParams(location.search).get("voorbeeld");
  if (vb) { try { const c = JSON.parse(localStorage.getItem("roosterwijzer-voorbeeld") || "null"); if (c && c.naam === vb) { J = c; voorbeeld = vb; } } catch (e) { /* geen voorbeeld */ } }
  // Het voorbeeld volgt het beheer: na elke wijziging daar laden we opnieuw (je keuzes staan in de link)
  if (vb) window.addEventListener("storage", (e) => { if (e.key === "roosterwijzer-voorbeeld" && e.newValue && e.newValue.includes('"naam":' + JSON.stringify(vb))) location.reload(); });

  let taal = "nl";
  // t(sleutel, Nederlandse tekst): nieuwe teksten hebben nog geen Franse vertaling (Frans staat uit)
  const t = (k, nl) => (window.TEKSTEN[taal] && window.TEKSTEN[taal][k]) ?? (window.TEKSTEN.nl && window.TEKSTEN.nl[k]) ?? nl ?? k;
  const locNaam = (id) => RW.locNaam(J, id);

  // ---------- toestand ----------
  const BESCHIKBAAR = {
    jongeren: { ma: ["15:30", "21:00"], di: ["15:30", "21:00"], wo: ["12:30", "21:00"], do: ["15:30", "21:00"], vr: ["15:30", "21:00"], za: ["08:30", "17:00"] },
    volwassenen: { ma: ["17:30", "22:00"], di: ["17:30", "22:00"], wo: ["17:30", "22:00"], do: ["17:30", "22:00"], vr: ["17:30", "22:00"], za: ["08:30", "17:00"] }
  };
  const standaardBeschikbaar = (d) => Object.fromEntries(Object.entries(BESCHIKBAAR[d]).map(([k, [van, tot]]) => [k, { aan: true, van, tot }]));
  const S = { doelgroep: "jongeren", domeinen: [], combi: false, combi2: false, d: {}, locaties: J ? Object.keys(J.locaties) : [], voorkeurLoc: "", beschikbaar: standaardBeschikbaar("jongeren"), marge: 0, keuzes: {}, gekozen: 0 };
  const U = { handDagen: false, handLocs: false, stap: 0, bezocht: new Set([0]), weergave: window.matchMedia("(max-width: 760px)").matches ? "lijst" : "week", eigen: false, pop: null };
  let laatsteVoorstellen = [];

  // ---------- leerplan per domein ----------
  const domeinenVoorDoelgroep = () => Object.keys(J.domeinen).filter((d) => RW.gradenVoor(J, S.doelgroep, d).length);
  const graden = (dom) => RW.gradenVoor(J, S.doelgroep, dom).sort((a, b) => a.graad - b.graad);
  function keuzeVan(dom) {
    if (!S.d[dom]) S.d[dom] = {};
    const k = S.d[dom], gs = graden(dom);
    if (!gs.some((g) => g.id === k.graad)) { k.graad = (gs.find((g) => g.graad === 2) || gs[0] || {}).id; k.lj = null; k.richting = null; }
    const g = gs.find((x) => x.id === k.graad);
    if (g) {
      if (!g.leerjaren.includes(k.lj)) k.lj = g.leerjaren[0];
      if (!g.richtingen.some((r) => r.id === k.richting)) k.richting = g.richtingen[0] && g.richtingen[0].id;
    }
    k.instrument = k.instrument || ""; k.lkr = k.lkr || ""; k.opt = k.opt || [];
    return { k, g, r: g && g.richtingen.find((r) => r.id === k.richting) };
  }
  // Alle onderdelen die de leerling volgt, over de gekozen domeinen heen
  function onderdelen() {
    const uit = [];
    for (const dom of S.domeinen) {
      const { k, g, r } = keuzeVan(dom);
      if (!g || !r) continue;
      for (const o of r.onderdelen) {
        if (o.optioneel && !k.opt.includes(o.id)) continue;
        uit.push({ sleutel: dom + "|" + o.id, dom, o, g, r, ctx: { domein: dom, doelgroep: S.doelgroep, lj: k.lj, richting: r.id, instrument: k.instrument, locaties: S.locaties } });
      }
    }
    return uit;
  }
  function optiesVoor(od) {
    let l = RW.opties(J, od.o, od.ctx);
    const lkr = S.d[od.dom].lkr;
    if (od.o.soort === "individueel" && lkr) { const m = l.filter((x) => x.sessies[0].lkr === lkr); if (m.length) l = m; }
    return l;
  }
  const instrumentNodig = (dom) => { const { k, r } = keuzeVan(dom); return r && r.onderdelen.some((o) => o.soort === "individueel" && (!o.optioneel || k.opt.includes(o.id))) && !k.instrument; };
  const ontbrekendInstrument = () => S.domeinen.filter(instrumentNodig);
  const klaarVoorPlanning = () => S.domeinen.length && !ontbrekendInstrument().length && S.locaties.length;
  const planCtx = () => ({ beschikbaar: S.beschikbaar, marge: S.marge, voorkeurLoc: S.voorkeurLoc });

  // Op welke dagen en locaties is er les voor wat je kiest? Die staan standaard aan, de rest uit,
  // tot je zelf iets aanpast bij "Wanneer" of "Waar".
  function pasStandaardToe() {
    const dagen = new Set(), locs = new Set();
    for (const od of onderdelen()) for (const x of RW.opties(J, od.o, { ...od.ctx, locaties: null }))
      for (const s of x.sessies) { dagen.add(s.dag); locs.add(s.loc); }
    if (!U.handDagen) for (const d of DAGEN) S.beschikbaar[d].aan = dagen.size ? dagen.has(d) : true;
    if (!U.handLocs) { S.locaties = locs.size ? Object.keys(J.locaties).filter((l) => locs.has(l)) : Object.keys(J.locaties); if (!S.locaties.includes(S.voorkeurLoc)) S.voorkeurLoc = ""; }
  }

  function gekozenOpties() {
    const uit = [];
    for (const od of onderdelen()) {
      const id = S.keuzes[od.sleutel]; if (!id) continue;
      const op = optiesVoor(od).find((x) => x.id === id);
      if (op) uit.push({ ...op, od });
    }
    return uit;
  }
  function pasVoorstelToe(i) {
    const v = laatsteVoorstellen[i]; if (!v) return;
    S.keuzes = {}; onderdelen().forEach((od, j) => { S.keuzes[od.sleutel] = v.keuzes[j]; });
    S.gekozen = i; U.eigen = false;
  }

  // ---------- bewaren in de link ----------
  function bewaar() {
    const o = { g: S.doelgroep, dm: S.domeinen, cb: S.combi ? 1 : 0, cb2: S.combi2 ? 1 : 0, hd: U.handDagen ? 1 : 0, hl: U.handLocs ? 1 : 0, d: S.d, loc: S.locaties, v: S.voorkeurLoc, b: S.beschikbaar, m: S.marge, c: S.keuzes, taal };
    try { history.replaceState(null, "", location.search + "#" + encodeURIComponent(JSON.stringify(o))); } catch (e) { /* file:// */ }
  }
  function laad() {
    if (!location.hash || location.hash.length < 3) return false;
    try {
      const o = JSON.parse(decodeURIComponent(location.hash.slice(1)));
      if (!o.dm) return false;
      Object.assign(S, { doelgroep: o.g || "jongeren", domeinen: (o.dm || []).filter((d) => J.domeinen[d]).slice(0, 3), d: o.d || {}, locaties: (o.loc || S.locaties).filter((l) => J.locaties[l]), voorkeurLoc: o.v || "", beschikbaar: o.b || S.beschikbaar, marge: o.m || 0, keuzes: o.c || {} });
      S.combi = S.domeinen.length > 1 || !!o.cb; S.combi2 = S.domeinen.length > 2 || !!o.cb2;
      // Zonder de vlaggen (oudere link) gaan we ervan uit dat dagen en locaties bewust gekozen zijn
      U.handDagen = o.hd === undefined ? true : !!o.hd; U.handLocs = o.hl === undefined ? true : !!o.hl;
      if (o.taal && window.TALEN_ACTIEF.includes(o.taal)) taal = o.taal;
      return true;
    } catch (e) { return false; }
  }

  // ---------- iconen ----------
  const ICOON = {
    kalender: '<path d="M8 2v4M16 2v4M3 10h18"/><rect x="3" y="4" width="18" height="18" rx="3"/>',
    klok: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    pin: '<path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
    persoon: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>',
    rechts: '<path d="M9 18l6-6-6-6"/>', neer: '<path d="M6 9l6 6 6-6"/>',
    vink: '<path d="M5 12.5l4.5 4.5L19 7"/>', kruis: '<path d="M6 6l12 12M18 6L6 18"/>',
    auto: '<path d="M5 17h14M6 17l1.5-6h9L18 17M7 17v2M17 17v2"/><circle cx="8" cy="14" r=".6"/><circle cx="16" cy="14" r=".6"/>',
    noot: '<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
    wissel: '<path d="M7 7h11l-3-3M17 17H6l3 3"/>', let: '<path d="M12 3l10 18H2L12 3z"/><path d="M12 10v5M12 18v.5"/>',
    kind: '<circle cx="12" cy="7" r="3.5"/><path d="M6 21v-3a6 6 0 0 1 12 0v3"/>',
    volw: '<circle cx="9" cy="7" r="3.5"/><path d="M3 21v-2a6 6 0 0 1 12 0v2"/><circle cx="17.5" cy="8.5" r="2.5"/><path d="M16 14.2a5 5 0 0 1 6 4.8v2"/>',
    muziek: '<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>',
    dans: '<circle cx="13" cy="4" r="2"/><path d="M8 21l3-6 3 2v4M11 15l-1-5 4-2 3 3 3 1M10 10l-4 2"/>',
    woord: '<path d="M4 5h16v11H9l-5 4z"/><path d="M8 9h8M8 12h5"/>',
    combi: '<circle cx="9" cy="12" r="6"/><circle cx="15" cy="12" r="6"/>'
  };
  const ic = (n, cls = "") => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICOON[n] || ""}</svg>`;
  const KLEUR = { muziek: "blauw", dans: "roze", woord: "paars" };
  const initialen = (n) => String(n || "?").split(/[\s.-]+/).filter(Boolean).map((x) => x[0]).join("").slice(0, 2).toUpperCase();
  const avatarKleur = (n) => { let h = 0; for (const c of String(n)) h = (h * 31 + c.charCodeAt(0)) % 360; return `hsl(${h} 55% 78%)`; };
  const avatar = (n) => `<span class="avatar" style="background:${avatarKleur(n)}">${esc(initialen(n))}</span>`;

  // NMBS-achtige bezettingsaanduiding
  function bezetting(b, metTekst = false) {
    const z = RW.BEZETTING[b] || RW.BEZETTING.groen;
    const persoon = (aan) => `<svg viewBox="0 0 10 16" class="${aan ? "aan" : ""}" aria-hidden="true"><circle cx="5" cy="3.2" r="2.6"/><path d="M1 15.5V9.5a4 4 0 018 0v6z"/></svg>`;
    return `<span class="bezetting b-${b || "groen"}" title="${esc(t("bez_" + b, z.naam))}"><span class="poppetjes">${[1, 2, 3, 4].map((i) => persoon(i <= z.niveau)).join("")}</span>${metTekst ? `<span class="bezettingtekst">${esc(t("bez_" + b, z.naam))}</span>` : `<span class="sr">${esc(t("bez_" + b, z.naam))}</span>`}</span>`;
  }

  // ---------- stappen ----------
  function stappen() {
    const dagenAan = DAGEN.filter((d) => S.beschikbaar[d].aan).map((d) => t(d + "_k")).join(", ");
    const jaren = S.domeinen.map((d) => { const { k, g } = keuzeVan(d); return g ? `${J.domeinen[d].naam} ${k.lj}` : ""; }).filter(Boolean).join(" · ");
    const ontbreekt = ontbrekendInstrument();
    const keuzes = S.domeinen.map((d) => { const { k, r, g } = keuzeVan(d); return [g && g.richtingen.length > 1 ? r.naam : "", k.instrument].filter(Boolean).join(" "); }).filter(Boolean).join(" · ");
    return [
      { id: "wie", titel: t("stap_wie"), sam: S.doelgroep === "jongeren" ? t("jongeren") : t("volwassenen"), klaar: true },
      { id: "domein", titel: t("stap_domein", "Wat wil je volgen?"), sam: S.domeinen[0] ? S.domeinen.map((d) => J.domeinen[d].naam).join(" + ") + (S.combi && S.domeinen.length < 2 ? " + " + t("combinatie", "combinatie") : "") : t("kies_domein", "Kies muziek, woord of dans"), klaar: S.domeinen.length > 0, nodig: !S.domeinen.length },
      ...(S.combi ? [{ id: "domein2", nr: "2b", titel: t("stap_domein2", "Wat wil je erbij volgen?"), sam: S.domeinen[1] ? J.domeinen[S.domeinen[1]].naam : t("kies_tweede", "Kies een tweede domein"), klaar: S.domeinen.length > 1, nodig: S.domeinen.length < 2 }] : []),
      ...(S.combi && S.combi2 ? [{ id: "domein3", nr: "2c", titel: t("stap_domein3", "En nog een derde domein?"), sam: S.domeinen[2] ? J.domeinen[S.domeinen[2]].naam : t("kies_derde", "Kies een derde domein"), klaar: S.domeinen.length > 2, nodig: S.domeinen.length < 3 }] : []),
      { id: "graad", titel: t("stap_graad"), sam: jaren || "—", klaar: S.domeinen.length > 0 },
      { id: "wat", titel: t("stap_wat"), sam: ontbreekt.length ? t("nog_instrument") : (keuzes || t("alles_vast", "Alles ligt vast")), klaar: S.domeinen.length > 0 && !ontbreekt.length, nodig: ontbreekt.length > 0 },
      { id: "wanneer", titel: t("stap_wanneer"), sam: dagenAan || "—", klaar: true },
      { id: "waar", titel: t("stap_locaties"), sam: S.locaties.length === Object.keys(J.locaties).length ? t("alle_locaties") : S.locaties.map(locNaam).join(", ") || "—", klaar: S.locaties.length > 0 }
    ];
  }
  function tegels(name, items, waarde, opts = {}) {
    return `<div class="${opts.groot ? "tegels" : "pillen"}" role="${opts.multi ? "group" : "radiogroup"}"${opts.label ? ` aria-label="${esc(opts.label)}"` : ""}>` + items.map(([v, label, extra]) => {
      const aan = opts.multi ? waarde.includes(v) : waarde === v, uit = opts.uit && opts.uit.has(v);
      return `<label class="${opts.groot ? "tegel" : "pil"} ${aan ? "aan" : ""} ${uit ? "volzet" : ""}"><input type="${opts.multi ? "checkbox" : "radio"}" name="${name}" value="${esc(v)}" ${aan ? "checked" : ""} ${uit ? "disabled" : ""}>${extra || ""}<span>${esc(label)}${uit ? `<em class="volzettekst">${bezetting("rood")} ${t("bez_rood", "Volzet")}</em>` : ""}</span></label>`;
    }).join("") + `</div>`;
  }
  function stapInhoud(id) {
    if (id === "wie") return tegels("doelgroep", [["jongeren", t("jongeren"), ic("kind")], ["volwassenen", t("volwassenen"), ic("volw")]], S.doelgroep, { groot: true });
    if (id === "domein") {
      const doms = domeinenVoorDoelgroep();
      const combi = doms.length > 1 ? `<div class="tegels enkel"><label class="tegel ${S.combi ? "aan" : ""}"><input type="checkbox" name="combi" ${S.combi ? "checked" : ""}>${ic("combi")}<span>${t("combinatie_tegel", "Combinatie")}</span></label></div>` : "";
      return `<p class="uitleg boven">${t("domein_uitleg2", "Kies wat je wil volgen. Wil je er een tweede domein bij? Kies dan ook Combinatie.")}</p>` +
        tegels("domein", doms.map((d) => [d, J.domeinen[d].naam, ic(d)]), S.domeinen[0] || "", { groot: true }) + combi;
    }
    if (id === "domein2") {
      const rest = domeinenVoorDoelgroep().filter((d) => d !== S.domeinen[0]);
      const nogEen = rest.length > 1 ? `<div class="tegels enkel"><label class="tegel ${S.combi2 ? "aan" : ""}"><input type="checkbox" name="combi2" ${S.combi2 ? "checked" : ""}>${ic("combi")}<span>${t("combinatie_tegel", "Combinatie")}</span></label></div>` : "";
      return `<p class="uitleg boven">${t("domein2_uitleg2", "We zoeken een week waarin alles past. Wil je er nog een derde domein bij? Kies dan ook Combinatie.")}</p>` + tegels("domein2", rest.map((d) => [d, J.domeinen[d].naam, ic(d)]), S.domeinen[1] || "", { groot: true }) + nogEen;
    }
    if (id === "domein3") {
      const rest = domeinenVoorDoelgroep().filter((d) => d !== S.domeinen[0] && d !== S.domeinen[1]);
      return `<p class="uitleg boven">${t("domein3_uitleg", "We zoeken een week waarin alle drie de domeinen passen.")}</p>` + tegels("domein3", rest.map((d) => [d, J.domeinen[d].naam, ic(d)]), S.domeinen[2] || "", { groot: true });
    }
    if (!S.domeinen.length) return `<p class="uitleg boven">${t("eerst_domein", "Kies eerst wat je wil volgen.")}</p>`;
    if (id === "graad") return S.domeinen.map((dom) => {
      const { k, g } = keuzeVan(dom), gs = graden(dom);
      let h = `<div class="domblok"><p class="domkop">${ic(dom)} ${esc(J.domeinen[dom].naam)}</p>`;
      h += tegels("graad-" + dom, gs.map((x) => [x.id, x.naam]), k.graad, { label: J.domeinen[dom].naam + " " + t("graad", "graad") });
      if (g && g.leerjaren.length > 1) h += `<p class="veldlabel">${t("leerjaar")}</p>` + tegels("lj-" + dom, g.leerjaren.map((l) => [l, l]), k.lj, { label: J.domeinen[dom].naam + " " + t("leerjaar") });
      if (g && g.info) h += `<p class="uitleg">${esc(g.info)}</p>`;
      return h + `</div>`;
    }).join("");
    if (id === "wat") return S.domeinen.map((dom) => {
      const { k, g, r } = keuzeVan(dom);
      if (!g) return "";
      let h = `<div class="domblok"><p class="domkop">${ic(dom)} ${esc(J.domeinen[dom].naam)} ${esc(k.lj)}</p>`;
      if (g.richtingen.length > 1) h += `<p class="veldlabel">${t("stap_richting")}</p>` + tegels("richting-" + dom, g.richtingen.map((x) => [x.id, x.naam]), k.richting);
      const indiv = r.onderdelen.find((o) => o.soort === "individueel" && (!o.optioneel || k.opt.includes(o.id)));
      const opt = r.onderdelen.filter((o) => o.optioneel);
      if (opt.length) h += `<p class="veldlabel">${t("keuzevakken")}</p><div class="vinkjes">` + opt.map((o) => `<label class="vinkje"><input type="checkbox" name="opt-${dom}" value="${esc(o.id)}" ${k.opt.includes(o.id) ? "checked" : ""}><span class="box">${ic("vink")}</span><span>${esc(o.label)}</span></label>`).join("") + `</div>`;
      if (indiv) {
        const ins = RW.instrumentenVoor(J, indiv, { domein: dom, doelgroep: S.doelgroep, lj: k.lj, richting: r.id });
        // Een instrument waarvan alle lessen volzet zijn, blijft zichtbaar maar kan je niet kiezen
        const ctxI = { domein: dom, doelgroep: S.doelgroep, lj: k.lj, richting: r.id };
        const vol = new Set(ins.filter((x) => !RW.opties(J, indiv, { ...ctxI, instrument: x }).length));
        h += `<p class="veldlabel">${esc(indiv.label)}</p>` + (ins.length ? tegels("instrument-" + dom, ins.map((x) => [x, x]), k.instrument, { label: indiv.label, uit: vol }) : `<p class="uitleg">${t("geen_instrumenten", "Er zijn nog geen lessen voor dit leerjaar.")}</p>`);
        if (k.instrument) {
          const lk = [...new Map(RW.opties(J, indiv, { domein: dom, doelgroep: S.doelgroep, lj: k.lj, richting: r.id, instrument: k.instrument, locaties: S.locaties }).map((x) => [x.sessies[0].lkr, locNaam(x.sessies[0].loc)])).entries()].filter(([n]) => n);
          if (lk.length > 1) h += `<label class="veldlabel" for="lkr-${dom}">${t("leerkracht")}</label><div class="select"><select id="lkr-${dom}" data-dom="${dom}" class="lkrkeuze"><option value="">${t("geen_voorkeur")}</option>${lk.map(([n, l]) => `<option value="${esc(n)}" ${n === k.lkr ? "selected" : ""}>${esc(n)} · ${esc(l)}</option>`).join("")}</select>${ic("neer")}</div><p class="uitleg">${t("leerkracht_uitleg")}</p>`;
        }
      }
      const vast = r.onderdelen.filter((o) => !o.optioneel && o.soort === "groep");
      if (vast.length) h += `<p class="veldlabel">${t("je_volgt", "Je volgt")}</p><ul class="volgt">${vast.map((o) => `<li>${esc(o.label)}</li>`).join("")}</ul>`;
      return h + `</div>`;
    }).join("");
    if (id === "waar") {
      let h = tegels("loc", Object.entries(J.locaties).map(([k, v]) => [k, v.naam]), S.locaties, { multi: true });
      h += `<label class="veldlabel" for="voorkeur">${t("liefst_in")}</label><div class="select"><select id="voorkeur"><option value="">${t("om_het_even")}</option>` + S.locaties.map((k) => `<option value="${k}" ${k === S.voorkeurLoc ? "selected" : ""}>${esc(locNaam(k))}</option>`).join("") + `</select>${ic("neer")}</div>`;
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

  function focusSleutel() {
    const a = document.activeElement;
    if (!a || !a.closest || !a.closest("#stappen")) return null;
    if (a.name && (a.type === "radio" || a.type === "checkbox")) return `input[name="${a.name}"][value="${CSS.escape(a.value)}"]`;
    if (a.id) return "#" + CSS.escape(a.id);
    if (a.dataset.dag) return `.${[...a.classList][0]}[data-dag="${a.dataset.dag}"]`;
    if (a.classList.contains("stapkop")) return `.stap[data-i="${a.parentElement.dataset.i}"] .stapkop`;
    if (a.classList.contains("volgende")) return ".volgende";
    return null;
  }
  // Combinatie: hoogstens zoveel domeinen als er gekozen zijn; blijft er maar één over, dan kiezen we die meteen
  function schikDomeinen() {
    const alle = domeinenVoorDoelgroep();
    let d = [...new Set(S.domeinen)].filter((x) => alle.includes(x));
    const max = S.combi ? (S.combi2 ? 3 : 2) : 1;
    d = d.slice(0, max);
    if (d[0] && d.length < max) { const rest = alle.filter((x) => !d.includes(x)); if (rest.length === 1 && (max - d.length === 1)) d.push(rest[0]); }
    S.domeinen = d;
  }
  // Stapnummers: de extra stappen bij een combinatie heten 2b en 2c, de rest telt gewoon door
  const stapNr = (st, i) => st[i].nr || String(st.slice(0, i + 1).filter((x) => !x.nr).length);
  const stapIndex = (id) => Math.max(0, stappen().findIndex((s) => s.id === id));
  function renderStappen() {
    const sleutel = focusSleutel();
    const st = stappen();
    $("#stappen").innerHTML = st.map((s, i) => {
      const open = U.stap === i, klaar = s.klaar && U.bezocht.has(i);
      return `<section class="stap ${open ? "open" : ""} ${s.nodig ? "nodig" : ""}" data-i="${i}">
        <button type="button" class="stapkop" aria-expanded="${open}" aria-controls="stap-${s.id}">
          <span class="nr ${klaar ? "klaar" : ""}">${klaar && !open ? ic("vink") + `<span class="sr">${t("klaar")}</span>` : stapNr(st, i)}</span>
          <span class="stapteksten"><span class="staptitel">${esc(s.titel)}</span><span class="stapsam">${esc(s.sam)}</span></span>
          ${ic("neer", "pijl")}
        </button>
        ${open ? `<div class="stapinhoud" id="stap-${s.id}">${stapInhoud(s.id)}
          ${i < st.length - 1 ? `<button type="button" class="volgende" data-naar="${i + 1}">${t("volgende")} ${ic("rechts")}</button>` : `<button type="button" class="volgende" data-naar="-1">${t("klaar")} ${ic("vink")}</button>`}
        </div>` : ""}
      </section>`;
    }).join("");
    if (sleutel) { const el = document.querySelector(sleutel); if (el) el.focus(); }
  }
  function bindStappen() {
    const el = $("#stappen");
    el.addEventListener("click", (e) => {
      const kop = e.target.closest(".stapkop");
      if (kop) { const i = +kop.parentElement.dataset.i; U.stap = U.stap === i ? -1 : i; if (U.stap >= 0) U.bezocht.add(U.stap); renderStappen(); return; }
      const v = e.target.closest(".volgende");
      if (v) {
        U.stap = +v.dataset.naar; if (U.stap >= 0) U.bezocht.add(U.stap); renderStappen();
        const k = document.querySelector(`.stap[data-i="${U.stap}"] .stapkop`) || $("#hoofd h2"); if (k) k.focus();
        if (U.stap === -1 && window.matchMedia("(max-width: 760px)").matches) $("#hoofd").scrollIntoView({ behavior: "smooth" });
      }
    });
    el.addEventListener("change", (e) => {
      const x = e.target, n = x.name || "";
      const dom = n.includes("-") ? n.slice(n.indexOf("-") + 1) : x.dataset.dom;
      if (n === "doelgroep") { S.doelgroep = x.value; S.beschikbaar = standaardBeschikbaar(S.doelgroep); S.d = {}; S.domeinen = S.domeinen.filter((d) => domeinenVoorDoelgroep().includes(d)); }
      else if (n === "domein") S.domeinen = [x.value, ...S.domeinen.slice(1).filter((d) => d !== x.value)];
      else if (n === "combi") { S.combi = x.checked; if (!S.combi) S.combi2 = false; }
      else if (n === "domein2") S.domeinen = [S.domeinen[0], x.value, ...S.domeinen.slice(2).filter((d) => d !== x.value)].filter(Boolean);
      else if (n === "combi2") S.combi2 = x.checked;
      else if (n === "domein3") S.domeinen = [S.domeinen[0], S.domeinen[1], x.value].filter(Boolean);
      else if (n.startsWith("graad-")) { S.d[dom] = { graad: x.value }; }
      else if (n.startsWith("lj-")) S.d[dom].lj = x.value;
      else if (n.startsWith("richting-")) { S.d[dom].richting = x.value; S.d[dom].instrument = ""; S.d[dom].lkr = ""; }
      else if (n.startsWith("instrument-")) { S.d[dom].instrument = x.value; S.d[dom].lkr = ""; }
      else if (n.startsWith("opt-")) S.d[dom].opt = [...el.querySelectorAll(`input[name="${n}"]:checked`)].map((y) => y.value);
      else if (x.classList.contains("lkrkeuze")) S.d[dom].lkr = x.value;
      else if (n === "loc") { U.handLocs = true; S.locaties = [...el.querySelectorAll('input[name="loc"]:checked')].map((y) => y.value); if (!S.locaties.includes(S.voorkeurLoc)) S.voorkeurLoc = ""; }
      else if (x.id === "voorkeur") S.voorkeurLoc = x.value;
      else if (x.id === "marge") S.marge = +x.value;
      else if (x.classList.contains("baan")) { U.handDagen = true; S.beschikbaar[x.dataset.dag].aan = x.checked; }
      else if (x.classList.contains("bvan")) { if (x.value) S.beschikbaar[x.dataset.dag].van = x.value; }
      else if (x.classList.contains("btot")) { if (x.value) S.beschikbaar[x.dataset.dag].tot = x.value; }
      if (n === "doelgroep") { U.handDagen = false; }
      if (["domein", "combi", "domein2", "combi2", "domein3"].includes(n)) schikDomeinen();
      if (["doelgroep", "domein", "combi", "domein2", "combi2", "domein3"].includes(n) || /^(graad|lj|richting|instrument|opt)-/.test(n)) pasStandaardToe();
      S.keuzes = {}; U.eigen = false; S.gekozen = 0;
      renderStappen(); renderHoofd(true);
    });
  }

  // ---------- hoofdvenster ----------
  function renderHoofd(herbereken = true) {
    sluitPop();
    if (herbereken) {
      const ods = onderdelen();
      laatsteVoorstellen = klaarVoorPlanning() ? RW.voorstellen(J, planCtx(), ods.map(optiesVoor), 6) : [];
      if (!Object.keys(S.keuzes).length && laatsteVoorstellen.length) pasVoorstelToe(0);
    }
    const gekozen = gekozenOpties();
    const p = gekozen.length ? RW.plan(J, planCtx(), gekozen) : null;
    // Bij een combinatie krijgt elk domein zijn kleur, met een legende in de ondertitel
    $("#subtitel").innerHTML = S.domeinen.map((d) => { const { k } = keuzeVan(d); return `<span class="domlabel">${S.domeinen.length > 1 ? `<i class="legendestip k-${KLEUR[d] || "paars"}" aria-hidden="true"></i>` : ""}${esc(J.domeinen[d].naam)} ${esc(k.lj || "")}</span>`; }).join(" · ");
    tekenVoorstellen(gekozen);
    $("#hoofdacties").hidden = !gekozen.length;
    document.querySelector(".tip").hidden = !gekozen.length;
    $("#statistiek").innerHTML = p ? [[p.nDagen, p.nDagen === 1 ? t("dag") : t("dagen")], [p.nLocs, p.nLocs === 1 ? t("locatie_kort") : t("locaties_kort")]]
      .map(([n, l]) => `<span class="stat"><b>${n}</b> ${esc(l)}</span>`).join("") : "";
    $("#meldingen").innerHTML = p ? p.conflicten.map((c) => `<div class="melding fout">${ic("let")}<span>${esc(conflictTekst(c))}</span></div>`).join("") : "";
    $("#daghoofden").innerHTML = DAGEN.map((d) => {
      const n = p && p.dagen[d] ? p.dagen[d].items.length : 0;
      return (d === "za" ? `<div class="dagtussen" aria-hidden="true"></div>` : "") + `<div class="daghoofd ${n ? "aan" : ""}"><span>${n ? `${n} ${n === 1 ? t("les") : t("lessen")}` : t("vrij")}</span><b>${t(d)}</b></div>`;
    }).join("");
    const doel = $("#kalender");
    doel.classList.toggle("lijstweergave", U.weergave === "lijst");
    document.querySelector(".kalenderwrap").classList.toggle("lijst", U.weergave === "lijst");
    document.querySelectorAll("[data-weergave]").forEach((b) => { const aan = b.dataset.weergave === U.weergave; b.classList.toggle("aan", aan); b.setAttribute("aria-pressed", aan); });
    if (!gekozen.length) { doel.innerHTML = legeStaat(); bewaar(); return; }
    U.scrollTop = doel.scrollTop;
    doel.innerHTML = U.weergave === "lijst" ? lijst(p, gekozen) : week(p, gekozen);
    const as = U.weergave + ":" + (U.weergave === "week" ? JSON.stringify(tijdas(p)) : "");
    if (as !== U.laatsteAs) { doel.scrollTop = 0; doel.scrollLeft = 0; $("#daghoofden").scrollLeft = 0; U.laatsteAs = as; } else doel.scrollTop = U.scrollTop || 0;
    bewaar();
  }

  // Voorstellen staan zichtbaar bovenaan als kaartjes
  function tekenVoorstellen(gekozen) {
    const el = $("#voorstellen");
    if (!laatsteVoorstellen.length) { el.hidden = true; el.innerHTML = ""; return; }
    el.hidden = false;
    const dagenVan = (p) => DAGEN.filter((d) => p.dagen[d]).map((d) => t(d + "_k")).join(" · ");
    // Komt je eigen keuze overeen met een voorstel? Dan is dat voorstel gewoon gekozen, zonder extra kaart.
    const ods = onderdelen();
    const zelfde = U.eigen ? laatsteVoorstellen.findIndex((v) => ods.every((od, j) => (S.keuzes[od.sleutel] || null) === (v.keuzes[j] || null))) : -1;
    const kaart = (v, i) => {
      const aan = zelfde >= 0 ? zelfde === i : !U.eigen && S.gekozen === i;
      return `<button type="button" class="voorstel ${aan ? "aan" : ""}" data-voorstel="${i}" aria-pressed="${aan}">
        <span class="vnr">${t("voorstel")} ${i + 1}</span>
        <span class="vdagen">${esc(dagenVan(v.p))}</span>
        <span class="vinfo">${v.p.nDagen} ${v.p.nDagen === 1 ? t("dag") : t("dagen")} · ${v.p.nLocs} ${v.p.nLocs === 1 ? t("locatie_kort") : t("locaties_kort")}</span>
        ${bezetting(v.p.bezetting)}
      </button>`;
    };
    const eigen = U.eigen && zelfde < 0 && gekozen.length ? (() => { const p = RW.plan(J, planCtx(), gekozen); return `<button type="button" class="voorstel aan" aria-pressed="true" data-eigen><span class="vnr">${t("eigen_keuze")}</span><span class="vdagen">${esc(dagenVan(p))}</span><span class="vinfo">${p.nDagen} ${p.nDagen === 1 ? t("dag") : t("dagen")} · ${p.nLocs} ${p.nLocs === 1 ? t("locatie_kort") : t("locaties_kort")}</span>${bezetting(p.bezetting)}</button>`; })() : "";
    el.innerHTML = `<h3 class="sr">${t("voorstellen", "Voorstellen")}</h3><div class="voorstelrij" role="group" aria-label="${t("voorstellen", "Voorstellen")}">${eigen}${laatsteVoorstellen.map(kaart).join("")}</div>`;
  }

  function legeStaat() {
    let titel = t("leeg_titel"), tekst = t("leeg_tekst"), stap = stapIndex("domein");
    if (!S.domeinen.length) { titel = t("leeg_domein_titel", "Wat wil je volgen?"); tekst = t("leeg_domein_tekst", "Kies muziek, woord, dans of een combinatie. Je rooster verschijnt hier meteen."); stap = stapIndex("domein"); }
    else if (S.combi && S.domeinen.length < 2) { titel = t("stap_domein2", "Wat wil je erbij volgen?"); tekst = t("leeg_domein2_tekst", "Kies het tweede domein van je combinatie."); stap = stapIndex("domein2"); }
    else if (S.combi2 && S.domeinen.length < 3) { titel = t("stap_domein3", "En nog een derde domein?"); tekst = t("leeg_domein3_tekst", "Kies het derde domein van je combinatie."); stap = stapIndex("domein3"); }
    else if (ontbrekendInstrument().length) { titel = t("leeg_instrument_titel"); tekst = t("leeg_instrument_tekst"); stap = stapIndex("wat"); }
    else if (!S.locaties.length) { titel = t("leeg_locatie_titel"); tekst = t("leeg_locatie_tekst"); stap = stapIndex("waar"); }
    else if (klaarVoorPlanning() && !laatsteVoorstellen.length) {
      const leeg = onderdelen().filter((od) => !RW.opties(J, od.o, { ...od.ctx, locaties: null }).length);
      if (leeg.length) { titel = t("geen_lessen_titel", "Nog geen lessen beschikbaar"); tekst = t("geen_lessen", "Voor dit leerjaar staan (nog) niet alle lessen open: ") + leeg.map((od) => od.o.label).join(", ") + ". " + t("vraag_secretariaat", "Neem contact op met het secretariaat."); stap = stapIndex("graad"); }
      else { titel = t("geen_voorstellen_titel"); tekst = t("geen_voorstellen"); stap = stapIndex("wanneer"); }
    }
    return `<div class="leeg"><div class="leegkaart">${ic("noot", "groot")}<h3>${esc(titel)}</h3><p>${esc(tekst)}</p><button type="button" class="naarstap" data-stap="${stap}">${t("naar_stap")} ${stapNr(stappen(), stap)} ${ic("rechts")}</button></div></div>`;
  }

  function lesKaart(it, stijl = "", klasse = "") {
    const kleur = it.fout ? "rood" : KLEUR[it.domein] || "paars";
    const titel = it.blok || it.instrument ? (it.instrument || it.vak) : it.vak;
    return `<button type="button" class="les k-${kleur} ${it.blok ? "flex" : ""} ${klasse}" data-optie="${esc(it.optie)}" data-dag="${it.dag}" style="${stijl}">
      <span class="lestitel">${esc(titel)}</span><span class="sr">${t(it.dag)}, </span>
      <span class="lestijd">${it.blok ? fmt(it.van) + " – " + fmt(it.tot) : fmt(it.start) + " – " + fmt(it.eind)}<span class="kortloc"> · ${esc(locNaam(it.loc))}</span></span>
      ${it.blok ? `<span class="lesblok">${t("blok_kort")}</span>` : ""}
      <span class="lesvoet">${avatar(it.lkr)}<span class="sr">${esc(it.lkr)}, </span><span class="lesloc">${esc(locNaam(it.loc))}</span></span>
      ${bezetting(it.bezetting)}
    </button>`;
  }
  function verrijk(p) { for (const d in p.dagen) for (const it of p.dagen[d].items) it.dag = d; return p; }
  const AS_WEEK = { min: 13 * 60, max: 22 * 60 }, AS_ZAT = { min: 8 * 60, max: 17 * 60 };
  function tijdas(p) {
    const w = { ...AS_WEEK }, z = { ...AS_ZAT };
    const neem = (d, it) => { const a = d === "za" ? z : w; a.min = Math.min(a.min, it.blok ? it.van : it.start); a.max = Math.max(a.max, it.blok ? it.tot : it.eind); };
    for (const v of laatsteVoorstellen) for (const d in v.p.dagen) v.p.dagen[d].items.forEach((it) => neem(d, it));
    for (const d in p.dagen) p.dagen[d].items.forEach((it) => neem(d, it));
    for (const a of [w, z]) { a.min = Math.floor(a.min / 60) * 60; a.max = Math.ceil(a.max / 60) * 60; }
    return { w, z };
  }
  function dagKolom(p, d, as, PX) {
    let h = "";
    const dag = p.dagen[d];
    if (dag) {
      const items = [...dag.items].sort((a, b) => (a.blok ? a.van : a.start) - (b.blok ? b.van : b.start));
      const vast = items.filter((x) => !x.blok), blokken = items.filter((x) => x.blok);
      blokken.forEach((it, j) => {
        const onder = vast.some((x) => x.start < it.tot && x.eind > it.van && x.start - it.van < 50);
        h += lesKaart(it, `left:${j * 6}px;top:${(it.van - as.min) * PX + 3}px;height:${Math.max((it.tot - it.van) * PX - 6, 52)}px`, onder ? "onder" : "");
      });
      const inBlok = (x) => blokken.some((b) => x.start < b.tot && x.eind > b.van);
      vast.forEach((it, i) => {
        const hoogte = Math.max((it.eind - it.start) * PX - 6, 52);
        h += lesKaart(it, `${inBlok(it) ? "left:22px;right:4px;" : ""}top:${(it.start - as.min) * PX + 3}px;height:${hoogte}px`, hoogte < 84 ? "kort" : "");
        const nx = vast[i + 1];
        if (!it.fout && nx && nx.loc !== it.loc) h += `<span class="reis" style="top:${(it.eind - as.min) * PX - 2}px">${ic("auto")} ±${RW.reis(J, it.loc, nx.loc, d, it.eind)} ${t("min")}</span>`;
      });
    }
    return `<div class="kol" style="background-size:100% ${60 * PX}px">${h}</div>`;
  }
  function urenKolom(as, PX, klasse = "") {
    let u = ""; for (let m = as.min; m <= as.max; m += 60) u += `<span class="uur" style="top:${(m - as.min) * PX}px">${Math.floor(m / 60)} u</span>`;
    return `<div class="urenkol ${klasse}">${u}</div>`;
  }
  function week(p) {
    verrijk(p);
    const { w, z } = tijdas(p);
    const kal = $("#kalender");
    const langste = Math.max(w.max - w.min, z.max - z.min);
    const H = Math.max(langste, Math.min(langste * 3, kal.clientHeight - 40));
    const PXw = H / (w.max - w.min), PXz = H / (z.max - z.min);
    return `<div class="week" style="height:${H + 12}px">${urenKolom(w, PXw)}${DAGEN.filter((d) => d !== "za").map((d) => dagKolom(p, d, w, PXw)).join("")}${urenKolom(z, PXz, "zat")}${dagKolom(p, "za", z, PXz)}</div>`;
  }
  function lijst(p) {
    verrijk(p);
    return DAGEN.filter((d) => p.dagen[d]).map((d) => {
      const items = [...p.dagen[d].items].sort((a, b) => (a.blok ? a.van : a.start) - (b.blok ? b.van : b.start));
      return `<section class="lijstdag"><h3>${t(d)}</h3>` + items.map((it, i) => {
        const nx = items[i + 1];
        return lesKaart(it) + (!it.fout && !it.blok && nx && !nx.blok && nx.loc !== it.loc ? `<span class="reis los">${ic("auto")} ${t("verplaatsing")} ±${RW.reis(J, it.loc, nx.loc, d, it.eind)} ${t("min")}</span>` : "");
      }).join("") + `</section>`;
    }).join("");
  }
  function conflictTekst(c) {
    const naam = (s) => (s.instrument || s.vak) + " (" + locNaam(s.loc) + ")";
    if (c.soort === "overlap") return `${t(c.dag)}: ${naam(c.a)} ${t("conflict_overlap")} ${naam(c.c)}.`;
    if (c.soort === "reis") return `${t(c.dag)}: ${t("conflict_reis")} ${locNaam(c.c.loc)} ${t("conflict_reis2")} (${c.nodig} ${t("min")}).`.replace(/\s+\(/, " (");
    if (c.soort === "blok") return `${t(c.dag)}: ${t("conflict_blok")} ${naam(c.s)}.`;
    return `${t(c.dag)}: ${naam(c.s)} ${t("buiten_beschikbaarheid")}.`;
  }

  // ---------- detailvenster ----------
  function sluitPop(terugFocus) {
    const p = $("#pop"); const hadFocus = p && p.contains(document.activeElement);
    if (p) { p.hidden = true; p.innerHTML = ""; }
    U.pop = null; document.querySelectorAll(".les.actief").forEach((x) => x.classList.remove("actief"));
    if ((terugFocus || hadFocus) && U.popTerug) { const k = document.querySelector(`.les[data-optie="${CSS.escape(U.popTerug)}"]`); if (k) k.focus(); }
  }
  function openPop(kaart) {
    const optieId = kaart.dataset.optie, dag = kaart.dataset.dag;
    const gekozen = gekozenOpties();
    const optie = gekozen.find((o) => o.id === optieId); if (!optie) return;
    const p = RW.plan(J, planCtx(), gekozen);
    const it = p.dagen[dag].items.find((x) => x.optie === optieId);
    const od = optie.od;
    U.pop = optieId; kaart.classList.add("actief");
    const anderen = gekozen.filter((g) => g.od.sleutel !== od.sleutel);
    const lijstAlt = optiesVoor(od).filter((x) => x.id !== optieId).map((x) => {
      const past = x.sessies.every((s) => RW.pastAlleen(planCtx(), s));
      const pl = past ? RW.plan(J, planCtx(), [...anderen, x]) : null;
      return { x, ok: past && pl.ok, score: pl ? pl.score : 1e9, reden: !past ? t("buiten_beschikbaarheid") : (!pl.ok ? t("botst") : "") };
    }).sort((a, b) => (b.ok - a.ok) || (a.score - b.score));
    // Volzette momenten blijven zichtbaar, grijs en niet klikbaar
    const volzet = RW.opties(J, od.o, { ...od.ctx, ookVolzet: true }).filter((x) => x.bezetting === "rood" && x.id !== optieId && (!S.d[od.dom].lkr || od.o.soort !== "individueel" || x.sessies[0].lkr === S.d[od.dom].lkr));
    const MAX = 5;
    const knop = ({ x, ok, reden }, i) => `<button type="button" class="alt ${ok ? "" : "nee"}" data-ond="${esc(od.sleutel)}" data-id="${esc(x.id)}" ${i >= MAX ? "hidden" : ""}>
      <span>${x.sessies.map((s) => `<b>${t(s.dag + "_k")}</b> ${fmt(s.van)}–${fmt(s.tot)}`).join(" + ")}<small>${esc(locNaam(x.sessies[0].loc))} · ${esc(x.sessies[0].lkr)}</small>${bezetting(x.bezetting, true)}</span>
      ${ok ? ic("rechts") : `<em>${esc(reden)}</em>`}</button>`;
    const alt = `<div class="alts"><p class="alttitel">${ic("wissel")} ${t("ander_moment")}</p>` +
      (lijstAlt.length ? lijstAlt.map(knop).join("") + (lijstAlt.length > MAX ? `<button type="button" class="meer">${t("toon_alle")} (${lijstAlt.length})</button>` : "") : (volzet.length ? "" : `<p class="uitleg">${t("geen_alternatief")}</p>`)) +
      volzet.map((x) => `<div class="alt vol" aria-disabled="true"><span>${x.sessies.map((s) => `<b>${t(s.dag + "_k")}</b> ${fmt(s.van)}–${fmt(s.tot)}`).join(" + ")}<small>${esc(locNaam(x.sessies[0].loc))} · ${esc(x.sessies[0].lkr)}</small>${bezetting("rood", true)}</span></div>`).join("") + `</div>`;
    const pop = $("#pop");
    pop.innerHTML = `<div class="pophoofd"><h3 id="pop-titel" tabindex="-1">${esc(it.instrument || it.vak)}</h3><button type="button" class="sluit" aria-label="${t("sluiten")}">${ic("kruis")}</button></div>
      <ul class="popinfo">
        <li>${ic("kalender")}<span>${t(dag)}${optie.sessies.length > 1 ? ` <small>(${t("samen_met")} ${optie.sessies.filter((s) => s.dag !== dag).map((s) => t(s.dag).toLowerCase()).join(", ")})</small>` : ""}</span></li>
        <li>${ic("klok")}<span>${it.blok ? `${fmt(it.van)} – ${fmt(it.tot)}<small><b>${t("blok_titel")}</b> ${t("blok_uitleg")}</small>` : `${fmt(it.start)} – ${fmt(it.eind)}`}</span></li>
        <li>${ic("pin")}<span>Conservatorium ${esc(locNaam(it.loc))}</span></li>
        <li>${ic("persoon")}<span>${avatar(it.lkr)} ${esc(it.lkr)}</span></li>
      </ul>
      <div class="poprij"><span class="label k-${KLEUR[od.dom] || "paars"}">${esc(J.domeinen[od.dom].naam)} · ${esc(od.o.label)}</span>${bezetting(it.bezetting, true)}</div>
      ${alt}`;
    pop.hidden = false; pop.setAttribute("aria-labelledby", "pop-titel");
    U.popTerug = optieId;
    setTimeout(() => { const k = $("#pop-titel"); if (k) k.focus(); }, 0);
    if (window.matchMedia("(max-width: 760px)").matches) { pop.style.left = ""; pop.style.top = ""; return; }
    const r = kaart.getBoundingClientRect(), w = pop.offsetWidth, h = pop.offsetHeight;
    let left = r.right + 12; if (left + w > window.innerWidth - 12) left = r.left - w - 12;
    pop.style.left = Math.max(12, left) + "px"; pop.style.top = Math.min(Math.max(12, r.top), window.innerHeight - h - 12) + "px";
  }

  function bindHoofd() {
    $("#kalender").addEventListener("scroll", (e) => { $("#daghoofden").scrollLeft = e.target.scrollLeft; if (U.pop && !window.matchMedia("(max-width: 760px)").matches) sluitPop(); }, { passive: true });
    $("#kalender").addEventListener("click", (e) => {
      const ns = e.target.closest(".naarstap");
      if (ns) { U.stap = +ns.dataset.stap; U.bezocht.add(U.stap); renderStappen(); const st = document.querySelector(`.stap[data-i="${U.stap}"]`); if (st) { st.scrollIntoView({ behavior: "smooth", block: "nearest" }); const f = st.querySelector("input, select"); if (f) f.focus({ preventScroll: true }); } return; }
      const k = e.target.closest(".les"); if (!k) return;
      if (U.pop === k.dataset.optie) { sluitPop(); return; }
      sluitPop(); openPop(k);
    });
    $("#voorstellen").addEventListener("click", (e) => {
      const b = e.target.closest("[data-voorstel]"); if (!b) return;
      pasVoorstelToe(+b.dataset.voorstel); renderHoofd(false);
      const n = document.querySelector(`[data-voorstel="${b.dataset.voorstel}"]`); if (n) n.focus();
    });
    $("#pop").addEventListener("click", (e) => {
      if (e.target.closest(".sluit")) { sluitPop(true); return; }
      const a = e.target.closest(".alt");
      if (a) { S.keuzes[a.dataset.ond] = a.dataset.id; U.eigen = true; U.popTerug = a.dataset.id; renderHoofd(false); const k = document.querySelector(`.les[data-optie="${CSS.escape(a.dataset.id)}"]`); if (k) k.focus(); return; }
      if (e.target.closest(".meer")) { $("#pop").querySelectorAll(".alt[hidden]").forEach((x) => (x.hidden = false)); e.target.closest(".meer").remove(); }
    });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && U.pop) sluitPop(true); });
    document.addEventListener("click", (e) => { if (U.pop && !e.target.closest("#pop") && !e.target.closest(".les")) sluitPop(); });
    let rt; window.addEventListener("resize", () => { sluitPop(); clearTimeout(rt); rt = setTimeout(() => renderHoofd(false), 150); });
    document.querySelectorAll("[data-weergave]").forEach((b) => b.addEventListener("click", () => { U.weergave = b.dataset.weergave; renderHoofd(false); }));
    $("#print").addEventListener("click", () => window.print());
    $("#link").addEventListener("click", async () => {
      bewaar(); const lbl = $("#link span");
      try { await navigator.clipboard.writeText(location.href); lbl.textContent = t("link_gekopieerd"); setTimeout(() => (lbl.textContent = t("delen")), 2000); }
      catch (e) { prompt(t("link_kopieren"), location.href); }
    });
  }

  // ---------- teksten en opstart ----------
  function renderTeksten() {
    document.documentElement.lang = taal;
    document.querySelectorAll("[data-t]").forEach((el) => { el.textContent = t(el.dataset.t); });
    $(".weetje .klein").textContent = J ? `${t("schooljaar")} ${J.naam}` : "";
    const v = $("#vertaling"); v.textContent = t("vertaling", ""); v.hidden = !t("vertaling", "");
    const tk = $("#taalkeuze");
    if (window.TALEN_ACTIEF.length > 1) { tk.hidden = false; tk.innerHTML = window.TALEN_ACTIEF.map((l) => `<button type="button" data-taal="${l}" class="${l === taal ? "aan" : ""}" aria-pressed="${l === taal}">${l.toUpperCase()}</button>`).join(""); }
    else tk.hidden = true;
  }
  function renderAlles() { renderTeksten(); renderStappen(); renderHoofd(true); }

  document.addEventListener("DOMContentLoaded", () => {
    if (!J || !J.lessen) {
      $("#stappen").innerHTML = `<p class="uitleg boven">${t("niet_gepubliceerd_kort", "Het lessenrooster is nog niet beschikbaar.")}</p>`;
      $("#kalender").innerHTML = `<div class="leeg"><div class="leegkaart">${ic("kalender", "groot")}<h3>${t("niet_gepubliceerd_titel", "Nog geen lessenrooster")}</h3><p>${t("niet_gepubliceerd", "Het rooster voor het nieuwe schooljaar wordt nog voorbereid. Kom later terug of neem contact op met het secretariaat.")}</p></div></div>`;
      $(".weetje .klein").hidden = true; document.querySelector(".tip").hidden = true; document.querySelector(".segment").hidden = true;
      document.querySelectorAll("[data-t]").forEach((el) => { el.textContent = t(el.dataset.t); });
      return;
    }
    if (voorbeeld) { const b = $("#voorbeeldbalk"); b.hidden = false; b.innerHTML = `${ic("info")} <span><b>Voorbeeld van ${esc(voorbeeld)}</b> · dit concept is nog niet publiek.</span>`; }
    const hadLink = laad();
    if (hadLink) { U.stap = -1; stappen().forEach((_, i) => U.bezocht.add(i)); if (Object.keys(S.keuzes).length) U.eigen = true; }
    else if (domeinenVoorDoelgroep().length === 1) S.domeinen = domeinenVoorDoelgroep();
    pasStandaardToe();
    bindStappen(); bindHoofd();
    $("#taalkeuze").addEventListener("click", (e) => { const b = e.target.closest("[data-taal]"); if (b) { taal = b.dataset.taal; renderAlles(); } });
    renderAlles();
  });

  window.__RW = { S, U, onderdelen, gekozenOpties, get voorstellen() { return laatsteVoorstellen; } };
})();
