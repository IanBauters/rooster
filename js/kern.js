/*
  Roosterwijzer – rekenkern
  Gedeeld door de publieke site (js/app.js), de beheerpagina (js/beheer.js) en de server.
  Bevat: datamodel, standaard leerplan, opties zoeken, plannen, voorstellen, combinaties.

  Datamodel van één schooljaar:
  {
    naam: "2027-2028", status: "concept" | "gepubliceerd" | "archief",
    domeinen: { muziek: {naam}, woord: {naam}, dans: {naam} },
    locaties: { id: {naam, adres} }, standaardReistijd: 20, reistijd: { "a-b": minuten },
    reisProfiel: { actief, opgehaald, slots: { "di-17": { "a>b": minuten } } }   (reistijden met verkeer, Google)
    leerplan: { graden: [ { id, doelgroep, domein, graad, naam, leerjaren[], info,
                 richtingen: [ { id, naam, onderdelen: [ { id, label, soort, vakken[], duur, optioneel } ] } ] } ] },
    leerkrachten: [ { id, naam, email, domeinen[], vakken[] (vakken én instrumenten), vestigingen[] } ],
    vakken: [ { naam, domein, soort } ]   (lijst van vakken en instrumenten, bv. uit DKO3; voor suggesties)
    lessen: [ { id, domein, doelgroep: "jongeren" | "volwassenen", vak, soort: "groep" | "individueel", leerjaren[], richting, groep, reeks,
                instrument, voor[], loc, dag, van, tot, lkr, bezetting, notitie } ]
  }
  bezetting: "groen" (veel plaats) | "geel" (enkele plaatsen bezet) | "oranje" (bijna volzet) | "rood" (volzet, gesloten)
*/
(function (root) {
  "use strict";

  const DAGEN = ["ma", "di", "wo", "do", "vr", "za"];
  const DAGNAAM = { ma: "Maandag", di: "Dinsdag", wo: "Woensdag", do: "Donderdag", vr: "Vrijdag", za: "Zaterdag" };
  const DOMEINEN = { muziek: { naam: "Muziek" }, woord: { naam: "Woord" }, dans: { naam: "Dans" } };
  const BEZETTING = {
    groen: { naam: "Veel plaats", niveau: 1, kleur: "#009a4e" },
    geel: { naam: "Enkele plaatsen bezet", niveau: 2, kleur: "#f3bf41" },
    oranje: { naam: "Bijna volzet", niveau: 3, kleur: "#ea5b1b" },
    rood: { naam: "Volzet", niveau: 4, kleur: "#e30613" }
  };

  const toMin = (s) => { const m = String(s || "").match(/^(\d{1,2})[:.](\d{2})$/); return m ? +m[1] * 60 + +m[2] : NaN; };
  const fmt = (m) => String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");
  const uid = () => Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);

  const LOCATIES = {
    kortrijk: { naam: "Kortrijk" }, aalbeke: { naam: "Aalbeke" }, bellegem: { naam: "Bellegem" }, marke: { naam: "Marke (VCS)" },
    bissegem: { naam: "Bissegem" }, heule: { naam: "Heule" }, gullegem: { naam: "Gullegem (Poststraat)" }, avelgem: { naam: "Avelgem" },
    sintpaulus: { naam: "Sint-Paulus" }, theoria: { naam: "Theoria" }
  };
  const REISTIJD = {
    "kortrijk-heule": 10, "kortrijk-bissegem": 10, "kortrijk-marke": 10, "kortrijk-aalbeke": 15, "kortrijk-bellegem": 15,
    "kortrijk-gullegem": 15, "kortrijk-avelgem": 25, "aalbeke-bellegem": 10, "aalbeke-marke": 10, "bellegem-marke": 10,
    "heule-bissegem": 10, "heule-gullegem": 10, "bissegem-gullegem": 10, "avelgem-aalbeke": 25, "avelgem-bellegem": 20,
    "avelgem-marke": 20, "avelgem-heule": 30, "avelgem-bissegem": 30, "avelgem-gullegem": 35
  };

  // Standaard leerplan: vertrekpunt, volledig aan te passen in de beheerpagina (Leerplan).
  const o = (id, label, soort, vakken, extra = {}) => ({ id, label, soort, vakken, duur: 60, optioneel: false, ...extra });
  const JPR_VOLWASSENEN = () => ({ id: "jpr", naam: "Jazz-Pop-Rock", onderdelen: [o("mcv", "MCV JPR", "groep", ["MCV JPR"], { duur: 120 }), o("instrument", "Instrument / zang JPR", "individueel", [])] });
  function standaardLeerplan() {
    return { graden: [
      // Muziek
      { id: "m1", doelgroep: "jongeren", domein: "muziek", graad: 1, naam: "Eerste graad", leerjaren: ["1.1", "1.2"], info: "Eén uur muziek per week.",
        richtingen: [{ id: "algemeen", naam: "Muziek", onderdelen: [o("opmaatjes", "Opmaatjes", "groep", ["Opmaatjes"])] }] },
      { id: "m2", doelgroep: "jongeren", domein: "muziek", graad: 2, naam: "Tweede graad", leerjaren: ["2.1", "2.2", "2.3", "2.4"], info: "Twee uur MCV in dezelfde groep en één uur instrument of zang.",
        richtingen: [
          { id: "klassiek", naam: "Klassiek", onderdelen: [o("mcv", "MCV", "groep", ["MCV"]), o("instrument", "Instrument / zang", "individueel", [])] },
          { id: "jpr", naam: "Jazz-Pop-Rock", onderdelen: [o("mcv", "MCV", "groep", ["MCV"]), o("instrument", "Instrument / zang JPR", "individueel", [])] }
        ] },
      { id: "m3", doelgroep: "jongeren", domein: "muziek", graad: 3, naam: "Derde graad", leerjaren: ["3.1", "3.2", "3.3"], info: "Muzieklab, groepsmusiceren en instrument of zang.",
        richtingen: [
          { id: "klassiek", naam: "Klassiek", onderdelen: [o("muzieklab", "Muzieklab", "groep", ["Muzieklab Klassiek"]), o("groepsmusiceren", "Groepsmusiceren", "groep", ["Groepsmusiceren"]), o("instrument", "Instrument / zang", "individueel", [])] },
          { id: "jpr", naam: "Jazz-Pop-Rock", onderdelen: [o("muzieklab", "Muzieklab", "groep", ["Muzieklab JPR"]), o("groepsmusiceren", "Combo", "groep", ["Combo"]), o("instrument", "Instrument / zang JPR", "individueel", [])] }
        ] },
      { id: "m4", doelgroep: "jongeren", domein: "muziek", graad: 4, naam: "Vierde graad", leerjaren: ["4.1", "4.2", "4.3"], info: "Groepsmusiceren en instrument of zang.",
        richtingen: [{ id: "klassiek", naam: "Klassiek", onderdelen: [o("groepsmusiceren", "Groepsmusiceren", "groep", ["Groepsmusiceren"]), o("instrument", "Instrument / zang", "individueel", [])] }] },
      // Dans
      { id: "d1", doelgroep: "jongeren", domein: "dans", graad: 1, naam: "Eerste graad", leerjaren: ["1.1", "1.2"], info: "Eén uur dans per week.",
        richtingen: [{ id: "algemeen", naam: "Dans", onderdelen: [o("dans1", "Springveertjes", "groep", ["Springveertjes"])] }] },
      { id: "d2", doelgroep: "jongeren", domein: "dans", graad: 2, naam: "Tweede graad", leerjaren: ["2.1", "2.2", "2.3", "2.4"], info: "Twee uur per week: één uur klassiek, één uur hedendaags.",
        richtingen: [{ id: "algemeen", naam: "Dans", onderdelen: [o("klassiek", "Klassiek", "groep", ["Klassiek"]), o("hedendaags", "Hedendaags", "groep", ["Hedendaags"])] }] },
      { id: "d3", doelgroep: "jongeren", domein: "dans", graad: 3, naam: "Derde graad", leerjaren: ["3.1", "3.2", "3.3"], info: "",
        richtingen: [{ id: "algemeen", naam: "Dans", onderdelen: [o("dans", "Dans", "groep", ["Dans"])] }] },
      // Woord
      { id: "w1", doelgroep: "jongeren", domein: "woord", graad: 1, naam: "Eerste graad", leerjaren: ["1.1", "1.2"], info: "Eén uur woord per week.",
        richtingen: [{ id: "algemeen", naam: "Woord", onderdelen: [o("plankgastjes", "Plankgastjes", "groep", ["Plankgastjes"])] }] },
      { id: "w2", doelgroep: "jongeren", domein: "woord", graad: 2, naam: "Tweede graad", leerjaren: ["2.1", "2.2", "2.3", "2.4"], info: "Eén uur woord per week.",
        richtingen: [{ id: "algemeen", naam: "Woord", onderdelen: [o("woordatelier", "Woordatelier", "groep", ["Woordatelier"])] }] },
      { id: "w3", doelgroep: "jongeren", domein: "woord", graad: 3, naam: "Derde graad", leerjaren: ["3.1", "3.2", "3.3"], info: "",
        richtingen: [{ id: "algemeen", naam: "Woord", onderdelen: [o("dramastudio", "Dramastudio", "groep", ["Dramastudio"])] }] },
      // Volwassenen
      { id: "vm2", doelgroep: "volwassenen", domein: "muziek", graad: 2, naam: "Muziek volwassenen", leerjaren: ["2.1", "2.2", "2.3"], info: "Lessen 's avonds of op zaterdag.",
        richtingen: [{ id: "klassiek", naam: "Klassiek", onderdelen: [o("mcv", "MCV", "groep", ["MCV Klassiek"], { duur: 120 }), o("instrument", "Instrument", "individueel", [])] }, JPR_VOLWASSENEN()] },
      { id: "vw2", doelgroep: "volwassenen", domein: "woord", graad: 2, naam: "Woord volwassenen", leerjaren: ["2.1", "2.2", "2.3"], info: "",
        richtingen: [{ id: "algemeen", naam: "Woord", onderdelen: [o("woord", "Woord", "groep", ["Woord volwassenen"])] }] }
    ] };
  }

  // Bestaande schooljaren bijwerken met nieuwe standaarden. Elke stap gebeurt één keer per jaar
  // (bijgehouden in j.bijgewerkt), zodat wat je daarna zelf weghaalt ook weg blijft.
  const BIJWERKEN = {
    "locatie-sint-paulus": (j) => { if (!Object.values(j.locaties).some((l) => /sint.?paulus/i.test(l.naam))) j.locaties.sintpaulus = { naam: "Sint-Paulus" }; },
    "locatie-theoria": (j) => { if (!Object.values(j.locaties).some((l) => /theoria/i.test(l.naam))) j.locaties.theoria = { naam: "Theoria" }; },
    "jpr-volwassenen": (j) => { for (const g of j.leerplan.graden) if (g.doelgroep === "volwassenen" && g.domein === "muziek" && g.graad === 2 && !g.richtingen.some((r) => r.id === "jpr")) g.richtingen.push(JPR_VOLWASSENEN()); }
  };
  function bijwerken(j) {
    if (!j || !j.locaties || !j.leerplan) return false;
    const gedaan = j.bijgewerkt || []; let veranderd = false;
    for (const [k, f] of Object.entries(BIJWERKEN)) if (!gedaan.includes(k)) { f(j); gedaan.push(k); veranderd = true; }
    j.bijgewerkt = gedaan;
    return veranderd;
  }
  function nieuwJaar(naam) {
    return { naam, status: "concept", domeinen: JSON.parse(JSON.stringify(DOMEINEN)), locaties: JSON.parse(JSON.stringify(LOCATIES)),
      standaardReistijd: 20, reistijd: { ...REISTIJD }, leerplan: standaardLeerplan(), leerkrachten: [], lessen: [], bijgewerkt: Object.keys(BIJWERKEN) };
  }

  function nieuweLes(extra = {}) {
    return { id: uid(), domein: "muziek", doelgroep: "jongeren", vak: "", soort: "groep", leerjaren: [], richting: "", groep: "", reeks: "",
      instrument: "", voor: [], loc: "kortrijk", dag: "wo", van: "16:00", tot: "17:00", lkr: "", bezetting: "groen", notitie: "", ...extra };
  }

  // Momenten waarop we de reistijd met verkeer opvragen (uur van vertrek), per dag
  const REIS_MOMENTEN = { ma: [13, 15, 16, 17, 18, 19, 21], di: [13, 15, 16, 17, 18, 19, 21], wo: [12, 13, 15, 16, 17, 18, 19, 21], do: [13, 15, 16, 17, 18, 19, 21], vr: [13, 15, 16, 17, 18, 19, 21], za: [8, 9, 10, 12, 14, 16] };

  // Reistijd tussen twee locaties. Met dag en vertrekuur (minuten) gebruiken we, als ze er zijn,
  // de tijden met verkeer (Google) van het dichtstbijzijnde gemeten uur op die dag.
  const vasteReis = (J, a, b) => J.reistijd[a + "-" + b] ?? J.reistijd[b + "-" + a] ?? J.standaardReistijd ?? 20;
  function reis(J, a, b, dag, tijd) {
    if (a === b) return 0;
    const P = J.reisProfiel;
    if (P && P.actief !== false && P.slots && dag && tijd != null && !isNaN(tijd)) {
      let best = null;
      for (const k in P.slots) {
        const [d, u] = k.split("-");
        if (d !== dag) continue;
        const afstand = Math.abs(+u * 60 - tijd);
        if (P.slots[k][a + ">" + b] != null && (!best || afstand < best.afstand)) best = { afstand, v: P.slots[k][a + ">" + b] };
      }
      if (best) return best.v;
    }
    return vasteReis(J, a, b);
  }
  const locNaam = (J, id) => (J.locaties[id] || { naam: id || "?" }).naam;
  const ergste = (lijst) => lijst.reduce((a, b) => (BEZETTING[b]?.niveau || 1) > (BEZETTING[a]?.niveau || 1) ? b : a, "groen");

  // ---------- leerplan opvragen ----------
  const gradenVoor = (J, doelgroep, domein) => J.leerplan.graden.filter((g) => g.doelgroep === doelgroep && g.domein === domein);

  // Werkt een leerkracht op deze locatie? Vestigingen komen uit DKO3 (bv. "Bellegem bis", "Vrije Centrumschool Marke")
  // en worden op naam vergeleken met de locaties ("Bellegem", "Marke (VCS)"). Zonder vestigingen: alles kan.
  const ALGEMEEN = new Set(["vrije", "school", "basisschool", "centrumschool", "college", "instituut", "campus"]);
  const woorden = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\(.*?\)/g, " ").replace(/sint[\s-]+/g, "sint").split(/[^a-z0-9]+/).filter((w) => w.length >= 4 && !ALGEMEEN.has(w));
  function werktOp(J, lkr, locId) {
    const v = (lkr && lkr.vestigingen) || [];
    if (!v.length || !locId) return true;
    const sleutelsVan = (id) => new Set([...woorden(J.locaties[id] ? J.locaties[id].naam : ""), ...woorden(id)]);
    const hier = sleutelsVan(locId), alle = Object.keys(J.locaties).map(sleutelsVan);
    // "sintpaulusschool" hoort bij "sintpaulus": een woord mag met de locatienaam beginnen
    const past = (x, s) => woorden(x).some((w) => [...s].some((k) => w === k || (k.length >= 5 && w.startsWith(k))));
    // Een vestiging die bij geen enkele locatie hoort (bv. een schoolnaam): dan kunnen we het niet uitsluiten
    return v.some((x) => past(x, hier) || !alle.some((s) => past(x, s)));
  }

  // Doelgroep van een les (oudere lessen zonder veld zijn voor jongeren)
  const doelgroepVan = (les) => les.doelgroep === "volwassenen" ? "volwassenen" : "jongeren";
  // Jazz-Pop-Rock herken je aan "(JPR)" achter de naam, bv. "Zang (JPR)"
  const isJpr = (naam) => /\(\s*jpr\s*\)\s*$/i.test(String(naam || ""));

  // Past een les bij een onderdeel?
  function lesPast(les, onderdeel, ctx) {
    if (les.domein !== ctx.domein) return false;
    if (ctx.doelgroep && doelgroepVan(les) !== ctx.doelgroep) return false;
    if (onderdeel.soort !== les.soort) return false;
    if (onderdeel.vakken && onderdeel.vakken.length && !onderdeel.vakken.includes(les.vak)) return false;
    if (!(les.leerjaren || []).includes(ctx.lj)) return false;
    // Richting: een naam met "(JPR)" hoort bij Jazz-Pop-Rock, ook als de richting leeg staat
    const jpr = isJpr(les.soort === "individueel" ? les.instrument : les.vak) || isJpr(les.vak);
    const richting = les.richting || (jpr ? "jpr" : "");
    if (richting && ctx.richting && ctx.richting !== "algemeen" && richting !== ctx.richting) return false;
    // Individuele lessen voor JPR-leerlingen: enkel instrumenten met "(JPR)"
    if (ctx.richting === "jpr" && les.soort === "individueel" && richting !== "jpr") return false;
    if (ctx.locaties && !ctx.locaties.includes(les.loc)) return false;
    if (les.bezetting === "rood" && !ctx.ookVolzet) return false;
    if (onderdeel.soort === "individueel" && ctx.instrument && les.instrument !== ctx.instrument) return false;
    return true;
  }

  // Instrumenten die voor een individueel onderdeel beschikbaar zijn
  function instrumentenVoor(J, onderdeel, ctx) {
    const set = new Set();
    for (const l of J.lessen) if (lesPast(l, onderdeel, { ...ctx, instrument: "", locaties: null, ookVolzet: true }) && l.instrument) set.add(l.instrument);
    return [...set].sort((a, b) => a.localeCompare(b));
  }

  const sessieVan = (J, l, onderdeel) => {
    const van = toMin(l.van), tot = toMin(l.tot);
    const duur = onderdeel && onderdeel.soort === "individueel" ? (onderdeel.duur || 60) : tot - van;
    return { lesId: l.id, dag: l.dag, van, tot, loc: l.loc, vak: l.vak || "?", lkr: l.lkr || "", blok: l.soort === "individueel" && tot - van > duur,
      duur, bezetting: l.bezetting || "groen", domein: l.domein, instrument: l.instrument || "" };
  };

  // Alle mogelijke keuzes voor één onderdeel
  // Welke groepslessen horen samen? Dezelfde reeks, of anders: hetzelfde vak, dezelfde groep (A, B ...) en dezelfde locatie.
  // Zo is MCV groep A op maandag én donderdag vanzelf één keuze; Reeks is enkel nodig voor uitzonderingen.
  function reeksSleutel(l) {
    // Een zelf gekozen reeks mag verschillende vakken samenbrengen (bv. Dramastudio + Woordstudio)
    if (l.reeks) return "r:" + [l.domein, doelgroepVan(l), l.reeks].join("|");
    if (l.groep) return "g:" + [l.domein, doelgroepVan(l), l.vak, l.groep, l.loc].join("|");
    return "l:" + l.id;
  }
  function opties(J, onderdeel, ctx) {
    const uit = [];
    const lessen = J.lessen.filter((l) => lesPast(l, onderdeel, ctx) && DAGEN.includes(l.dag) && !isNaN(toMin(l.van)) && !isNaN(toMin(l.tot)));
    // Groepsmusiceren e.d.: als er een instrument gekozen is, eerst de ensembles "voor" dat instrument
    let kandidaten = lessen;
    if (onderdeel.soort === "groep" && ctx.instrument) {
      const spec = lessen.filter((l) => !l.voor || !l.voor.length || l.voor.includes(ctx.instrument));
      if (spec.length) kandidaten = spec;
    }
    if (onderdeel.soort === "groep") {
      const reeksen = new Map();
      for (const l of kandidaten) {
        const k = reeksSleutel(l);
        if (!reeksen.has(k)) reeksen.set(k, []);
        reeksen.get(k).push(l);
      }
      // Een reeks telt enkel als al haar lesmomenten mee mogen (bv. niet volzet)
      for (const [k, ls] of reeksen) {
        if (!k.startsWith("l:")) {
          const alle = J.lessen.filter((x) => x.soort === "groep" && reeksSleutel(x) === k && (x.leerjaren || []).includes(ctx.lj));
          if (alle.some((x) => x.bezetting === "rood" && !ctx.ookVolzet)) continue;
          if (alle.some((x) => ctx.locaties && !ctx.locaties.includes(x.loc))) continue;
        }
        const s = ls.map((l) => sessieVan(J, l, onderdeel));
        const g = ls[0];
        uit.push({ id: k, onderdeel: onderdeel.id, domein: ctx.domein,
          titel: `${g.vak}${g.groep ? " · groep " + g.groep : ""} · ${locNaam(J, g.loc)}`, sessies: s, bezetting: ergste(s.map((x) => x.bezetting)) });
      }
    } else {
      for (const l of kandidaten) {
        const s = sessieVan(J, l, onderdeel);
        uit.push({ id: "l:" + l.id, onderdeel: onderdeel.id, domein: ctx.domein, titel: `${l.vak}${l.instrument && l.instrument !== l.vak ? " (" + l.instrument + ")" : ""} · ${l.lkr}`, sessies: [s], bezetting: s.bezetting });
      }
    }
    return uit;
  }

  // ---------- plannen ----------
  function beschik(ctx, dag) {
    if (!ctx.beschikbaar) return { van: 0, tot: 24 * 60 };
    const b = ctx.beschikbaar[dag];
    if (!b || !b.aan) return null;
    return { van: toMin(b.van), tot: toMin(b.tot) };
  }

  function pastAlleen(ctx, s) {
    const b = beschik(ctx, s.dag);
    if (!b) return false;
    const van = Math.max(s.van, b.van), tot = Math.min(s.tot, b.tot);
    return s.blok ? tot - van >= s.duur : (s.van >= b.van && s.tot <= b.tot);
  }

  function planDag(J, ctx, dag, sessies) {
    const b = beschik(ctx, dag);
    if (!b) return { ok: false, reden: { soort: "beschik", s: sessies[0] } };
    const marge = ctx.marge || 0;
    const vast = sessies.filter((s) => !s.blok).map((s) => ({ ...s, start: s.van, eind: s.tot }));
    const blokken = sessies.filter((s) => s.blok);
    for (const s of vast) if (s.start < b.van || s.eind > b.tot) return { ok: false, reden: { soort: "beschik", s } };
    const check = (items) => {
      const z = [...items].sort((a, c) => a.start - c.start);
      let wacht = 0;
      for (let i = 1; i < z.length; i++) {
        const a = z[i - 1], c = z[i];
        if (c.start < a.eind) return { ok: false, reden: { soort: "overlap", a, c } };
        const nodig = a.loc === c.loc ? 0 : reis(J, a.loc, c.loc, dag, a.eind) + marge;
        if (c.start - a.eind < nodig) return { ok: false, reden: { soort: "reis", a, c, nodig } };
        wacht += c.start - a.eind - (a.loc === c.loc ? 0 : reis(J, a.loc, c.loc, dag, a.eind));
      }
      return { ok: true, items: z, wacht };
    };
    const basis = check(vast);
    if (!basis.ok || !blokken.length) return basis;
    let best = null, reden = null;
    const zoek = (i, gekozen) => {
      if (best && best.wacht === 0) return;
      if (i === blokken.length) { const r = check(gekozen); if (r.ok) { if (!best || r.wacht < best.wacht) best = r; } else reden = r.reden; return; }
      const s = blokken[i], van = Math.max(s.van, b.van), tot = Math.min(s.tot, b.tot);
      for (let st = van; st + s.duur <= tot; st += 15) zoek(i + 1, [...gekozen, { ...s, start: st, eind: st + s.duur }]);
    };
    zoek(0, vast);
    return best || { ok: false, reden: reden && reden.soort !== "overlap" ? reden : { soort: "blok", s: blokken[0] } };
  }

  function plan(J, ctx, gekozen) {
    const perDag = {};
    for (const op of gekozen) for (const s of op.sessies) (perDag[s.dag] = perDag[s.dag] || []).push({ ...s, optie: op.id });
    const dagen = {}; let wacht = 0; const conflicten = [];
    for (const d of DAGEN) {
      if (!perDag[d]) continue;
      const r = planDag(J, ctx, d, perDag[d]);
      if (!r.ok) { conflicten.push({ dag: d, ...r.reden }); dagen[d] = { items: perDag[d].map((s) => ({ ...s, start: s.van, eind: s.blok ? s.van + s.duur : s.tot, fout: true })) }; }
      else { dagen[d] = r; wacht += r.wacht; }
    }
    const locs = new Set(gekozen.flatMap((op) => op.sessies.map((s) => s.loc)));
    const nDagen = Object.keys(dagen).length;
    let laat = 0, score = 0;
    for (const d in dagen) for (const it of dagen[d].items) {
      laat = Math.max(laat, it.blok ? it.tot : it.eind);
      score += ((BEZETTING[it.bezetting]?.niveau || 1) - 1) * 15; // drukke lessen minder hoog
      if (it.blok) {
        let bezet = 0;
        for (const x of dagen[d].items) if (!x.blok) bezet += Math.max(0, Math.min(x.eind, it.tot) - Math.max(x.start, it.van));
        const vrij = it.tot - it.van - bezet;
        if (vrij < 120) score += (120 - vrij) * 0.6;
      }
    }
    score += nDagen * 100 + locs.size * 25 + wacht * 0.5;
    if (ctx.voorkeurLoc) for (const l of locs) if (l !== ctx.voorkeurLoc) score += 40;
    if (laat > 20 * 60) score += (laat - 20 * 60) / 3;
    return { ok: conflicten.length === 0, dagen, conflicten, score, nDagen, nLocs: locs.size, wacht, bezetting: ergste(gekozen.map((x) => x.bezetting)) };
  }

  // lijsten: per verplicht onderdeel een lijst opties.
  // Snel: eerst de kortste lijsten, en bij elke stap enkel de dagen controleren die veranderen
  // (met een geheugen per dag). De volledige score rekenen we pas uit voor complete voorstellen.
  function voorstellen(J, ctx, lijsten, max = 8) {
    const filt = lijsten.map((l) => l.filter((op) => op.sessies.every((s) => pastAlleen(ctx, s))));
    if (!filt.length || filt.some((l) => !l.length)) return [];
    const volgorde = filt.map((_, i) => i).sort((a, b) => filt[a].length - filt[b].length);
    const geheugen = new Map();
    const dagOk = (dag, sessies) => {
      const sleutel = dag + "|" + sessies.map((s) => s.optie + ":" + s.lesId).sort().join(",");
      let r = geheugen.get(sleutel);
      if (r === undefined) { r = planDag(J, ctx, dag, sessies).ok; if (geheugen.size < 200000) geheugen.set(sleutel, r); }
      return r;
    };
    const top = []; let bladeren = 0;
    const gekozen = new Array(filt.length);
    const rec = (k, perDag) => {
      if (bladeren > 40000) return;
      if (k === volgorde.length) {
        bladeren++;
        const p = plan(J, ctx, gekozen);
        if (!p.ok) return;
        top.push({ keuzes: gekozen.map((g) => g.id), p });
        if (top.length > max * 8) { top.sort((a, b) => a.p.score - b.p.score); top.length = max * 6; }
        return;
      }
      const i = volgorde[k];
      for (const op of filt[i]) {
        const nieuw = { ...perDag }; let ok = true;
        const dagen = new Set(op.sessies.map((s) => s.dag));
        for (const s of op.sessies) nieuw[s.dag] = [...(nieuw[s.dag] === perDag[s.dag] ? (perDag[s.dag] || []) : nieuw[s.dag]), { ...s, optie: op.id }];
        for (const d of dagen) if (!dagOk(d, nieuw[d])) { ok = false; break; }
        if (!ok) continue;
        gekozen[i] = op;
        rec(k + 1, nieuw);
      }
    };
    rec(0, {});
    top.sort((a, b) => a.p.score - b.p.score);
    const gezien = new Set(), uit = [];
    for (const v of top) {
      const vorm = Object.entries(v.p.dagen).map(([d, r]) => d + r.items.map((x) => x.loc + x.start).join(",")).join(";");
      if (gezien.has(vorm)) continue;
      gezien.add(vorm); uit.push(v);
      if (uit.length >= max) break;
    }
    return uit;
  }

  // ---------- combinaties tussen domeinen (beheer) ----------
  // Pakketten van één domein/leerjaar: alle combinaties van de groepsonderdelen (zonder individuele lessen)
  function pakketten(J, ctx, onderdelen, limiet = 60) {
    const groep = onderdelen.filter((x) => x.soort === "groep" && !x.optioneel);
    const lijsten = groep.map((od) => opties(J, od, ctx)); // volzette groepen tellen niet mee
    if (!lijsten.length || lijsten.some((l) => !l.length)) return [];
    const uit = [];
    const rec = (i, gekozen) => {
      if (uit.length >= limiet) return;
      if (i === lijsten.length) { if (plan(J, {}, gekozen).ok) uit.push(gekozen); return; }
      for (const op of lijsten[i]) rec(i + 1, [...gekozen, op]);
    };
    rec(0, []);
    return uit;
  }

  // Controle van een schooljaar dat binnenkomt (back-up terugzetten, bewaren op de server).
  // Id's mogen enkel letters, cijfers, - en _ bevatten: zo kan een bestand geen HTML in het beheer smokkelen.
  const veiligeId = (x) => typeof x === "string" && /^[\w-]{1,64}$/.test(x);
  function controleerJaar(j) {
    const f = [];
    if (!j || typeof j !== "object") return ["Geen geldig schooljaar"];
    if (!Array.isArray(j.lessen)) f.push("lessen ontbreekt");
    if (!j.leerplan || !Array.isArray(j.leerplan.graden)) f.push("leerplan ontbreekt");
    if (!j.locaties || typeof j.locaties !== "object") f.push("locaties ontbreekt");
    if (f.length) return f;
    if (!Object.keys(j.locaties).every(veiligeId)) f.push("ongeldige id bij een locatie");
    if (!j.lessen.every((l) => l && veiligeId(l.id) && (!l.loc || veiligeId(l.loc)) && (!l.dag || DAGEN.includes(l.dag)))) f.push("ongeldige gegevens bij een les");
    if (!j.leerplan.graden.every((g) => veiligeId(g.id) && (g.richtingen || []).every((r) => veiligeId(r.id) && (r.onderdelen || []).every((o) => veiligeId(o.id))))) f.push("ongeldige id in het leerplan");
    if ((j.leerkrachten || []).some((t) => !veiligeId(t.id))) f.push("ongeldige id bij een leerkracht");
    if (j.domeinen && !Object.keys(j.domeinen).every(veiligeId)) f.push("ongeldig domein");
    return f;
  }

  // Publieke versie: zonder interne notities
  function publiek(J) { const k = JSON.parse(JSON.stringify(J)); delete k._backupOp; delete k.leerkrachten; delete k.vakken; k.lessen.forEach((l) => delete l.notitie); return k; }

  if (typeof module !== "undefined" && module.exports) module.exports = { DAGEN, DAGNAAM, DOMEINEN, BEZETTING, toMin, fmt, uid, standaardLeerplan, nieuwJaar, nieuweLes, reis, vasteReis, REIS_MOMENTEN, locNaam, gradenVoor, doelgroepVan, isJpr, werktOp, reeksSleutel, bijwerken, lesPast, instrumentenVoor, opties, pastAlleen, plan, voorstellen, pakketten, ergste, publiek, controleerJaar };
  else root.RW = { DAGEN, DAGNAAM, DOMEINEN, BEZETTING, toMin, fmt, uid, standaardLeerplan, nieuwJaar, nieuweLes, reis, vasteReis, REIS_MOMENTEN, locNaam, gradenVoor, doelgroepVan, isJpr, werktOp, reeksSleutel, bijwerken, lesPast, instrumentenVoor, opties, pastAlleen, plan, voorstellen, pakketten, ergste, publiek, controleerJaar };
})(typeof window !== "undefined" ? window : globalThis);
