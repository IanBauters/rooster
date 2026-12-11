/*
  Roosterwijzer – beheer: overzicht van problemen, combinaties tussen domeinen,
  schooljaren & publiceren, gebruikers
*/
(function () {
  "use strict";
  const RW = window.RW, BH = window.BH;
  const { B, J, $, $$, esc, ic, bezettingHtml, wijzig, toast, vraag } = BH;

  // ---------- analyse ----------
  let cache = { sleutel: null, uit: null };
  function analyse(j) {
    const sleutel = JSON.stringify(j.lessen) + JSON.stringify(j.leerplan) + JSON.stringify(j.reistijd) + JSON.stringify(j.leerkrachten || []);
    if (cache.sleutel === sleutel) return cache.uit;
    const p = [];
    const naam = (l) => `${l.vak || "(geen vak)"}${l.instrument ? " " + l.instrument : ""}${l.groep ? " groep " + l.groep : ""}${RW.doelgroepVan(l) === "volwassenen" ? " (volwassenen)" : ""} · ${RW.DAGNAAM[l.dag] || "?"} ${l.van}`;
    // 1. Onvolledige lessen
    for (const l of j.lessen) {
      const v = RW.toMin(l.van), t = RW.toMin(l.tot);
      if (!l.vak) p.push({ ernst: "fout", groep: "Onvolledig", tekst: `${naam(l)}: geen vak ingevuld`, lessen: [l.id] });
      if (isNaN(v) || isNaN(t) || t <= v) p.push({ ernst: "fout", groep: "Onvolledig", tekst: `${naam(l)}: begin- of einduur klopt niet`, lessen: [l.id] });
      if (!(l.leerjaren || []).length) p.push({ ernst: "fout", groep: "Onvolledig", tekst: `${naam(l)}: geen leerjaar gekozen`, lessen: [l.id] });
      if (l.soort === "individueel" && !l.instrument) p.push({ ernst: "fout", groep: "Onvolledig", tekst: `${naam(l)}: individuele les zonder instrument`, lessen: [l.id] });
      if (!j.locaties[l.loc]) p.push({ ernst: "fout", groep: "Onvolledig", tekst: `${naam(l)}: onbekende locatie`, lessen: [l.id] });
      if (!l.lkr) p.push({ ernst: "let", groep: "Onvolledig", tekst: `${naam(l)}: geen leerkracht`, lessen: [l.id] });
      const jprNaam = RW.isJpr(l.soort === "individueel" ? l.instrument : l.vak) || RW.isJpr(l.vak);
      if (jprNaam && l.richting && l.richting !== "jpr") p.push({ ernst: "let", groep: "Onvolledig", tekst: `${naam(l)}: de naam eindigt op (JPR), maar de richting staat niet op Jazz-Pop-Rock`, lessen: [l.id] });
      if (!jprNaam && l.richting === "jpr" && l.soort === "individueel" && l.instrument) p.push({ ernst: "let", groep: "Onvolledig", tekst: `${naam(l)}: richting Jazz-Pop-Rock, maar het instrument eindigt niet op (JPR)`, lessen: [l.id] });
    }
    // 2. Leerkrachten: dubbel geboekt of te weinig reistijd
    const perLkr = {};
    for (const l of j.lessen) if (l.lkr && !isNaN(RW.toMin(l.van))) (perLkr[l.lkr + "|" + l.dag] = perLkr[l.lkr + "|" + l.dag] || []).push(l);
    for (const ls of Object.values(perLkr)) {
      ls.sort((a, b) => RW.toMin(a.van) - RW.toMin(b.van));
      for (let i = 0; i < ls.length; i++) for (let k = i + 1; k < ls.length; k++) {
        const a = ls[i], c = ls[k];
        const ta = RW.toMin(a.tot), vc = RW.toMin(c.van);
        // Eén lesmoment voor meerdere instrumenten of voor jongeren én volwassenen is geen dubbele boeking
        const zelfdeMoment = a.loc === c.loc && a.van === c.van && a.tot === c.tot && ((a.soort === "individueel" && c.soort === "individueel") || (a.vak === c.vak && RW.doelgroepVan(a) !== RW.doelgroepVan(c)));
        // Een groepsles binnen het aanwezigheidsblok van een individuele les, op dezelfde plek: nakijken, geen fout
        const inBlok = a.loc === c.loc && (a.soort === "individueel") !== (c.soort === "individueel");
        if (vc < ta && !zelfdeMoment && !(a.soort === "groep" && RW.reeksSleutel(a) === RW.reeksSleutel(c) && !RW.reeksSleutel(a).startsWith("l:"))) {
          if (inBlok) p.push({ ernst: "let", groep: "Leerkrachten", tekst: `${a.lkr}: ${naam(a.soort === "individueel" ? c : a)} valt binnen het blok voor ${naam(a.soort === "individueel" ? a : c)}; er blijft minder tijd over voor individuele lessen`, lessen: [a.id, c.id] });
          else p.push({ ernst: "fout", groep: "Leerkrachten", tekst: `${a.lkr} staat tegelijk in ${naam(a)} en ${naam(c)}`, lessen: [a.id, c.id] });
        }
        else if (k === i + 1 && a.loc !== c.loc && vc - ta < RW.reis(j, a.loc, c.loc, a.dag, ta)) p.push({ ernst: "let", groep: "Leerkrachten", tekst: `${a.lkr}: maar ${vc - ta} min tussen ${RW.locNaam(j, a.loc)} en ${RW.locNaam(j, c.loc)} (reistijd ±${RW.reis(j, a.loc, c.loc, a.dag, ta)} min)`, lessen: [a.id, c.id] });
      }
    }
    // 2b. Leerkrachten die niet in de lijst staan of iets geven dat niet bij hen staat
    const lijstLkr = j.leerkrachten || [];
    if (lijstLkr.length) for (const l of j.lessen) {
      if (!l.lkr) continue;
      const t = lijstLkr.find((x) => x.naam === l.lkr);
      const wat = l.soort === "individueel" ? l.instrument : l.vak;
      if (!t) p.push({ ernst: "let", groep: "Leerkrachten", tekst: `${naam(l)}: ${l.lkr} staat niet in de lijst met leerkrachten`, lessen: [l.id] });
      else if (!RW.werktOp(j, t, l.loc)) p.push({ ernst: "let", groep: "Leerkrachten", tekst: `${naam(l)}: ${l.lkr} werkt niet in ${RW.locNaam(j, l.loc)} (vestigingen: ${t.vestigingen.join(", ")})`, lessen: [l.id] });
      else if (wat && (t.vakken || []).length && !t.vakken.some((v) => v.toLowerCase() === wat.toLowerCase())) p.push({ ernst: "let", groep: "Leerkrachten", tekst: `${naam(l)}: bij ${l.lkr} staat ${wat} niet bij de vakken`, lessen: [l.id] });
    }
    // 3. Lessen die de publieke site niet zal tonen
    for (const l of j.lessen) {
      if (!l.vak || !(l.leerjaren || []).length) continue;
      const past = j.leerplan.graden.some((g) => g.domein === l.domein && g.doelgroep === RW.doelgroepVan(l) && g.leerjaren.some((x) => l.leerjaren.includes(x)) && g.richtingen.some((r) => r.onderdelen.some((o) => RW.lesPast(l, o, { domein: l.domein, doelgroep: g.doelgroep, lj: l.leerjaren.find((x) => g.leerjaren.includes(x)), richting: r.id, ookVolzet: true }))));
      if (!past) p.push({ ernst: "let", groep: "Niet zichtbaar", tekst: `${naam(l)}: past bij geen onderdeel van het leerplan (vak of leerjaar), dus leerlingen zien deze les niet`, lessen: [l.id] });
    }
    // 4. Gaten en botsingen in het leerplan (enkel voor domeinen waar al lessen in staan)
    const domeinenMetLessen = new Set(j.lessen.map((l) => l.domein));
    for (const g of j.leerplan.graden) {
      if (!domeinenMetLessen.has(g.domein)) continue;
      for (const r of g.richtingen) for (const lj of g.leerjaren) {
        const ctx = { domein: g.domein, doelgroep: g.doelgroep, lj, richting: r.id };
        const verplicht = r.onderdelen.filter((o) => !o.optioneel);
        const leeg = verplicht.filter((o) => !RW.opties(j, o, ctx).length);
        const titel = `${j.domeinen[g.domein].naam} ${lj}${g.richtingen.length > 1 ? " " + r.naam : ""}${g.doelgroep === "volwassenen" ? " (volwassenen)" : ""}`;
        if (leeg.length) { p.push({ ernst: "let", groep: "Leerplan nog niet gedekt", tekst: `${titel}: nog geen (open) les voor ${leeg.map((o) => o.label).join(", ")}`, graad: g.id }); continue; }
        const groep = verplicht.filter((o) => o.soort === "groep");
        if (groep.length > 1 && !RW.pakketten(j, ctx, verplicht, 1).length) p.push({ ernst: "fout", groep: "Botsingen", tekst: `${titel}: de groepslessen (${groep.map((o) => o.label).join(" + ")}) botsen altijd`, lessen: groep.flatMap((o) => RW.opties(j, o, ctx).flatMap((x) => x.sessies.map((s) => s.lesId))) });
      }
    }
    // 5. Volzet
    const vol = j.lessen.filter((l) => l.bezetting === "rood");
    if (vol.length) p.push({ ernst: "info", groep: "Volzet", tekst: `${vol.length} ${vol.length === 1 ? "les is" : "lessen zijn"} volzet en verschijnen niet op de publieke site`, lessen: vol.map((l) => l.id) });
    cache = { sleutel, uit: p };
    return p;
  }

  // ---------- overzicht ----------
  function overzicht(el) {
    const j = J();
    const p = analyse(j);
    const nF = p.filter((x) => x.ernst === "fout").length, nL = p.filter((x) => x.ernst === "let").length;
    const telD = (d) => j.lessen.filter((l) => l.domein === d).length;
    const f = B.ovFilter || "alles";
    const zicht = p.filter((x) => f === "alles" || x.ernst === f);
    const groepen = [...new Set(zicht.map((x) => x.groep))];
    el.innerHTML = `<header class="bkop"><div><h2>Overzicht ${esc(j.naam)}</h2><p>${j.status === "concept" ? "Dit schooljaar is een concept: niemand buiten het beheer ziet het." : j.status === "gepubliceerd" ? "Dit schooljaar staat op de publieke site." : "Dit schooljaar staat in het archief."}</p></div>
      <div class="acties"><button type="button" id="ov-voorbeeld" data-f="ov-voorbeeld">${ic("oog")} Voorbeeld publieke site</button><button type="button" id="ov-print" data-f="ov-print">${ic("print")} Afdrukken / PDF</button></div></header>
      <div class="kpis">
        ${Object.entries(j.domeinen).map(([k, d]) => `<div class="kpi"><b>${telD(k)}</b><span>lessen ${esc(d.naam.toLowerCase())}</span></div>`).join("")}
        <button type="button" class="kpi knop ${nF ? "fout" : "ok"} ${f === "fout" ? "gekozen" : ""}" data-kpi="fout" data-f="kpi-fout" aria-pressed="${f === "fout"}" ${nF ? "" : "disabled"}>${ic(nF ? "alarm" : "vink")}<b>${nF}</b><span>${nF === 1 ? "probleem" : "problemen"}${nF ? " · bekijk" : ""}</span></button>
        <button type="button" class="kpi knop ${nL ? "let" : "ok"} ${f === "let" ? "gekozen" : ""}" data-kpi="let" data-f="kpi-let" aria-pressed="${f === "let"}" ${nL ? "" : "disabled"}>${ic(nL ? "info" : "vink")}<b>${nL}</b><span>om na te kijken${nL ? " · bekijk" : ""}</span></button>
      </div>
      ${!j.lessen.length ? `<div class="leegstaat">${ic("kalender", "groot")}<div><b>Een leeg canvas</b><p>Er staan nog geen lessen in ${esc(j.naam)}. Begin in het <button type="button" class="linkknop" data-naar="weekrooster" data-f="ov-naar-week">weekrooster</button> of de <button type="button" class="linkknop" data-naar="lessen" data-f="ov-naar-lessen">lessentabel</button>, en kijk het <button type="button" class="linkknop" data-naar="leerplan" data-f="ov-naar-lp">leerplan</button> na.</p></div></div>` : `
      <div class="filters" role="group" aria-label="Toon">${[["alles", "Alles"], ["fout", "Problemen"], ["let", "Na te kijken"]].map(([k, t]) => `<button type="button" class="filterknop ${f === k ? "aan" : ""}" aria-pressed="${f === k}" data-ovf="${k}" data-f="ovf-${k}">${t}</button>`).join("")}</div>
      ${zicht.length ? groepen.sort((a, c) => (a === "Leerplan nog niet gedekt") - (c === "Leerplan nog niet gedekt")).map((g) => { const ls = zicht.filter((x) => x.groep === g); const inklap = g === "Leerplan nog niet gedekt" && ls.length > 5; return `<section class="probgroep">${inklap ? `<details ${f !== "alles" ? "open" : ""}><summary><h3>${esc(g)} <span class="teller">${ls.length}</span></h3><span class="uitleg">Graden en leerjaren waarvoor nog niet alle lessen bestaan. Normaal zolang je het rooster opbouwt.</span></summary>` : `<h3>${esc(g)} <span class="teller">${ls.length}</span></h3>`}<ul class="problemen">${ls.slice(0, 200).map((x, i) => `<li><button type="button" class="probleem ${x.ernst}" data-prob="${esc(g)}|${i}" data-f="pr-${esc(g)}-${i}">${ic(x.ernst === "fout" ? "alarm" : "info")}<span><span class="sr">${x.ernst === "fout" ? "Probleem: " : "Na te kijken: "}</span>${esc(x.tekst)}</span></button></li>`).join("")}</ul>${inklap ? "</details>" : ""}</section>`; }).join("") : `<p class="allesok">${ic("vink")} Niets te melden.</p>`}`}`;
    $$("[data-naar]", el).forEach((b) => (b.onclick = () => { B.weergave = b.dataset.naar; BH.render(); }));
    $$("[data-ovf]", el).forEach((b) => (b.onclick = () => { B.ovFilter = b.dataset.ovf; BH.render(); }));
    $$("[data-kpi]", el).forEach((b) => (b.onclick = () => {
      B.ovFilter = B.ovFilter === b.dataset.kpi ? "alles" : b.dataset.kpi; BH.render();
      const lijst = $(".probgroep"); if (lijst) lijst.scrollIntoView({ behavior: "smooth", block: "start" });
    }));
    $$("[data-prob]", el).forEach((b) => (b.onclick = () => {
      const [g, i] = b.dataset.prob.split("|"), x = zicht.filter((y) => y.groep === g)[+i];
      if (x.lessen && x.lessen.length === 1) BH.openPaneel(x.lessen[0], b);
      else if (x.lessen && x.lessen.length) { const ls = j.lessen.filter((l) => x.lessen.includes(l.id)); B.filters = { ...B.filters, domeinen: [...new Set(ls.map((l) => l.domein))], doelgroepen: [], richtingen: [], leerjaren: [], locaties: [], lkr: "", zoek: "", groep: true, individueel: true }; B.weergave = "weekrooster"; BH.render(); BH.openPaneel(x.lessen[0], null); }
      else if (x.graad) { const g2 = j.leerplan.graden.find((y) => y.id === x.graad); B.lpDomein = g2.domein; B.lpDoel = g2.doelgroep; B.weergave = "leerplan"; BH.render(); }
    }));
    const vb = $("#ov-voorbeeld"); if (vb) vb.onclick = () => voorbeeld(j);
    $("#ov-print").onclick = () => BH.afdrukken("Overzicht van problemen", p.length ? [...new Set(p.map((x) => x.groep))].map((g) => `<h2>${esc(g)}</h2><ul>${p.filter((x) => x.groep === g).map((x) => `<li>${x.ernst === "fout" ? "<b>Probleem:</b> " : ""}${esc(x.tekst)}</li>`).join("")}</ul>`).join("") : "<p>Niets te melden.</p>");
  }
  function voorbeeld(j) {
    try { localStorage.setItem("roosterwijzer-voorbeeld", JSON.stringify(j)); } catch (e) { toast("Voorbeeld openen lukte niet: " + e.message); return; }
    window.open("index.html?voorbeeld=" + encodeURIComponent(j.naam), "_blank", "noopener");
  }

  // ---------- combinaties tussen domeinen ----------
  function rijen(j, dom, doel) {
    const uit = [];
    for (const g of j.leerplan.graden.filter((x) => x.domein === dom && x.doelgroep === doel).sort((a, b) => a.graad - b.graad))
      for (const r of g.richtingen) for (const lj of g.leerjaren) {
        const ctx = { domein: dom, doelgroep: doel, lj, richting: r.id };
        const verplicht = r.onderdelen.filter((o) => !o.optioneel);
        uit.push({ sleutel: `${doel}|${g.id}|${r.id}|${lj}`, titel: lj, sub: g.richtingen.length > 1 ? r.naam : "", ctx, pak: RW.pakketten(j, ctx, verplicht, 30), heeftGroep: verplicht.some((o) => o.soort === "groep") });
      }
    return uit;
  }
  function combineer(j, a, b) {
    const paren = [];
    for (const pa of a.pak) for (const pb of b.pak) { const p = RW.plan(j, {}, [...pa, ...pb]); paren.push({ pa, pb, p }); }
    const ok = paren.filter((x) => x.p.ok);
    return { paren, ok: ok.length, totaal: paren.length, pa: new Set(ok.map((x) => x.pa)).size };
  }
  function combinaties(el) {
    const j = J();
    // Kinderen & jongeren of volwassenen: enkel domeinen met een leerplan voor die groep
    const doel = B.cDoel || "jongeren";
    const doms = Object.keys(j.domeinen).filter((d) => j.leerplan.graden.some((g) => g.domein === d && g.doelgroep === doel));
    const a = doms.includes(B.cA) ? B.cA : (doms.includes("muziek") ? "muziek" : doms[0]), b = B.cB && B.cB !== a && doms.includes(B.cB) ? B.cB : doms.find((d) => d !== a);
    const doelSeg = `<div class="segment" role="group" aria-label="Voor">${[["jongeren", "Kinderen &amp; jongeren"], ["volwassenen", "Volwassenen"]].map(([k, t]) => `<button type="button" class="${k === doel ? "aan" : ""}" aria-pressed="${k === doel}" data-cdoel="${k}" data-f="c-doel-${k}">${t}</button>`).join("")}</div>`;
    const voorTekst = doel === "volwassenen" ? " (volwassenen)" : "";
    if (!a || !b) {
      el.innerHTML = `<header class="bkop"><div><h2>Combinaties</h2><p>Hoe goed gaan twee domeinen samen?</p></div></header>
        <div class="balkje"><span class="filterkop">Voor</span>${doelSeg}</div>
        <div class="leegstaat">${ic("raster", "groot")}<div><b>Niets te combineren${voorTekst}</b><p>Er ${doms.length === 1 ? "is maar één domein" : "zijn geen domeinen"} met een leerplan voor ${doel === "volwassenen" ? "volwassenen" : "kinderen en jongeren"}. Voeg graden toe in Leerplan.</p></div></div>`;
      $$("[data-cdoel]", el).forEach((x) => (x.onclick = () => { B.cDoel = x.dataset.cdoel; B.cCel = null; BH.render(); }));
      return;
    }
    const alleA = rijen(j, a, doel), alleB = rijen(j, b, doel);
    const ra = B.cAlles ? alleA : alleA.filter((x) => x.pak.length), rb = B.cAlles ? alleB : alleB.filter((x) => x.pak.length);
    const res = {};
    for (const x of ra) for (const y of rb) if (x.pak.length && y.pak.length) res[x.sleutel + "#" + y.sleutel] = combineer(j, x, y);
    const kl = (r, n) => !r ? "cleeg" : r.pa === 0 ? "c0" : r.pa < n / 2 ? "c1" : "c2";
    const segment = (naam, w, uit) => `<div class="segment" role="group" aria-label="${naam}">${doms.filter((d) => d !== uit).map((d) => `<button type="button" class="${d === w ? "aan" : ""}" aria-pressed="${d === w}" data-c${naam === "Eerste domein" ? "a" : "b"}="${d}" data-f="c-${naam[0]}-${d}">${esc(j.domeinen[d].naam)}</button>`).join("")}</div>`;
    const gekozen = B.cCel && res[B.cCel] ? B.cCel : null;
    el.innerHTML = `<header class="bkop"><div><h2>Combinaties</h2><p>Hoe goed gaan twee domeinen samen? Voor elk leerjaar van het ene domein en elk leerjaar van het andere tellen we hoeveel groepen van het eerste domein met minstens één groep van het tweede te combineren zijn, zonder overlap en met genoeg reistijd.</p></div>
      <div class="acties"><button type="button" id="c-print" data-f="c-print">${ic("print")} Afdrukken / PDF</button></div></header>
      <div class="uitlegkaart"><p><b>Zo lees je de tabel.</b> Een rij is een leerjaar in ${esc(j.domeinen[a].naam.toLowerCase())}, een kolom een leerjaar in ${esc(j.domeinen[b].naam.toLowerCase())}. Het getal toont hoeveel lesgroepen van ${esc(j.domeinen[a].naam.toLowerCase())} nog een passende keuze in ${esc(j.domeinen[b].naam.toLowerCase())} hebben. Klik op een vakje voor de details. Individuele lessen (instrument) tellen niet mee: daarvoor spreekt de leerkracht een uur af.</p>
        <p>Volzette groepen tellen niet mee.</p><p class="legende"><i class="c2"></i> de meeste groepen passen <i class="c1"></i> weinig keuze <i class="c0"></i> geen enkele combinatie <i class="cleeg"></i> nog geen lessen</p></div>
      <div class="balkje"><span class="filterkop">Voor</span>${doelSeg}<span class="filterkop">Eerste domein</span>${segment("Eerste domein", a, null)}<span class="filterkop">met</span>${segment("Tweede domein", b, a)}
        <label class="vinkregel"><input type="checkbox" id="c-alles" data-f="c-alles" ${B.cAlles ? "checked" : ""}> Ook leerjaren zonder lessen tonen</label></div>
      ${ra.length && rb.length ? `<div class="matrixwrap"><table class="matrix combimatrix"><caption class="sr">Combinaties ${esc(j.domeinen[a].naam)} met ${esc(j.domeinen[b].naam)}${voorTekst}</caption>
        <thead><tr><th scope="col" class="hoek">${esc(j.domeinen[a].naam)} ↓ · ${esc(j.domeinen[b].naam)} →</th>${rb.map((y) => `<th scope="col"><span>${esc(y.titel)}${y.sub ? `<small>${esc(y.sub)}</small>` : ""}</span></th>`).join("")}</tr></thead>
        <tbody>${ra.map((x) => `<tr><th scope="row">${esc(j.domeinen[a].naam)} ${esc(x.titel)}${x.sub ? ` <small>${esc(x.sub)}</small>` : ""}<small>${x.pak.length ? x.pak.length + (x.pak.length === 1 ? " lesgroep" : " lesgroepen") : "nog geen lessen"}</small></th>${rb.map((y) => {
          const k = x.sleutel + "#" + y.sleutel, r = res[k];
          return `<td class="${kl(r, x.pak.length)} ${k === gekozen ? "gekozen" : ""}">${r ? `<button type="button" class="celknop" data-cel="${esc(k)}" data-f="cel-${esc(k)}" >${r.pa}/${x.pak.length}<span class="sr"> groepen passen: ${esc(j.domeinen[a].naam)} ${esc(x.titel)} met ${esc(j.domeinen[b].naam)} ${esc(y.titel)}, ${r.ok} combinaties</span></button>` : `<span aria-label="geen lessen">–</span>`}</td>`;
        }).join("")}</tr>`).join("")}</tbody></table></div>` : `<div class="leegstaat">${ic("raster", "groot")}<div><b>Nog niets om te vergelijken</b><p>Voeg groepslessen toe in beide domeinen en zorg dat het leerplan ze bevat.</p></div></div>`}
      <div id="celdetail" class="celdetail" aria-live="polite">${gekozen ? detail(j, gekozen, res[gekozen], ra, rb, a, b) : ""}</div>`;
    $$("[data-cdoel]", el).forEach((x) => (x.onclick = () => { B.cDoel = x.dataset.cdoel; B.cCel = null; BH.render(); }));
    $$("[data-ca]", el).forEach((x) => (x.onclick = () => { B.cA = x.dataset.ca; if (B.cB === B.cA) B.cB = null; B.cCel = null; BH.render(); }));
    $$("[data-cb]", el).forEach((x) => (x.onclick = () => { B.cB = x.dataset.cb; B.cCel = null; BH.render(); }));
    $("#c-alles").onchange = (e) => { B.cAlles = e.target.checked; BH.render(); };
    $$("[data-cel]", el).forEach((x) => (x.onclick = () => { B.cCel = x.dataset.cel; BH.render(); const d = $("#celdetail"); if (d) d.scrollIntoView({ block: "nearest", behavior: "smooth" }); }));
    $("#c-print").onclick = () => BH.afdrukken(`Combinaties ${j.domeinen[a].naam} × ${j.domeinen[b].naam}${voorTekst}`, $(".matrixwrap") ? $(".matrixwrap").innerHTML + (gekozen ? $("#celdetail").innerHTML : "") : "<p>Nog niets om te vergelijken.</p>");
  }
  function pakTekst(j, pak) { return pak.map((op) => `${esc(op.titel)} <span class="zacht">(${op.sessies.map((s) => `${RW.DAGNAAM[s.dag].slice(0, 2)} ${RW.fmt(s.van)}–${RW.fmt(s.tot)}`).join(", ")})</span>`).join(" + "); }
  function waarom(j, p) {
    const c = p.conflicten[0]; if (!c) return "";
    const d = RW.DAGNAAM[c.dag].toLowerCase();
    if (c.soort === "overlap") return `overlapt op ${d}: ${esc(c.a.vak)} en ${esc(c.c.vak)}`;
    if (c.soort === "reis") return `te weinig tijd op ${d} om van ${esc(RW.locNaam(j, c.a.loc))} naar ${esc(RW.locNaam(j, c.c.loc))} te gaan (±${c.nodig} min)`;
    return "past niet";
  }
  function detail(j, k, r, ra, rb, a, b) {
    const [ka, kb] = k.split("#"); const x = ra.find((q) => q.sleutel === ka), y = rb.find((q) => q.sleutel === kb);
    const perA = x.pak.map((pa) => ({ pa, paren: r.paren.filter((q) => q.pa === pa) }));
    return `<h3>${esc(j.domeinen[a].naam)} ${esc(x.titel)} met ${esc(j.domeinen[b].naam)} ${esc(y.titel)}${x.ctx.doelgroep === "volwassenen" ? " (volwassenen)" : ""}</h3>
      <p class="uitleg">${r.ok} van ${r.totaal} combinaties lukken. Per lesgroep van ${esc(j.domeinen[a].naam.toLowerCase())}:</p>
      <ul class="bloklijst">${perA.map(({ pa, paren }) => { const ok = paren.filter((q) => q.p.ok).sort((m, n) => m.p.score - n.p.score); return `<li class="${ok.length ? "ok" : "nok"}">
        <b>${pakTekst(j, pa)}</b>
        ${ok.length ? `<span>${ic("vink")} past met ${ok.length} ${ok.length === 1 ? "keuze" : "keuzes"}, bv. ${pakTekst(j, ok[0].pb)} · ${ok[0].p.nDagen} ${ok[0].p.nDagen === 1 ? "dag" : "dagen"}</span>`
          : `<span>${ic("kruis")} past met geen enkele keuze: ${waarom(j, paren[0].p)}</span>`}
      </li>`; }).join("")}</ul>`;
  }

  // ---------- schooljaren & publiceren ----------
  const volgendJaar = (namen) => { const m = Math.max(new Date().getFullYear(), ...namen.map((n) => +n.slice(0, 4))); const n = namen.length ? m + 1 : m; return `${n}-${n + 1}`; };
  async function laadBackups() { if (B.modus !== "server") return; try { B.backups = await vraag("/api/backups"); } catch (e) { B.backups = []; } }
  function schooljaren(el) {
    const s = B.store, namen = Object.keys(s.jaren).sort().reverse();
    el.innerHTML = `<header class="bkop"><div><h2>Schooljaren & publiceren</h2><p>Werk aan een nieuw schooljaar zonder dat iemand het ziet. Pas als je publiceert, komt het op de publieke site. Het jaar dat dan publiek stond, wordt eerst als back-up bewaard.</p></div>
      <div class="acties"><button type="button" id="sj-nieuw" class="donker" data-f="sj-nieuw">${ic("plus")} Nieuw schooljaar</button><button type="button" id="sj-export" data-f="sj-export">${ic("download")} Volledige back-up</button><button type="button" id="sj-import" data-f="sj-import">${ic("upload")} Back-up terugzetten</button></div></header>
      ${namen.length ? `<ul class="jarenlijst">${namen.map((n) => { const j = s.jaren[n]; const p = s.gepubliceerd === n; return `<li class="${n === B.jaar ? "huidig" : ""}">
        <div class="jaarinfo"><b>${esc(n)}</b><span class="statuslabel s-${j.status}">${BH.STATUS[j.status]}</span><span class="zacht">${j.lessen.length} ${j.lessen.length === 1 ? "les" : "lessen"}${p && s.gepubliceerdOp ? " · gepubliceerd op " + new Date(s.gepubliceerdOp).toLocaleDateString("nl-BE") : ""}</span></div>
        <div class="acties">
          ${n !== B.jaar ? `<button type="button" data-sjopen="${n}" data-f="sjo-${n}">Bewerken</button>` : `<span class="zacht">${ic("vink")} Je werkt hieraan</span>`}
          <button type="button" data-sjvb="${n}" data-f="sjv-${n}">${ic("oog")} Voorbeeld</button>
          <button type="button" data-sjdl="${n}" data-f="sjd-${n}">${ic("download")} Download</button>
          ${!p ? `<button type="button" class="donker" data-sjpub="${n}" data-f="sjp-${n}" ${B.modus === "server" && B.ik?.rol !== "beheerder" ? "disabled title='Enkel beheerders kunnen publiceren'" : ""}>${ic("raket")} Publiceren…</button>` : ""}
          ${!p ? `<button type="button" class="gevaar" data-sjweg="${n}" data-f="sjw-${n}">${ic("vuilbak")}<span class="sr">${n} verwijderen</span></button>` : ""}
        </div></li>`; }).join("")}</ul>` : `<div class="leegstaat">${ic("vlag", "groot")}<div><b>Nog geen schooljaar</b><p>Maak een eerste schooljaar aan. Het start als concept, met een leeg rooster.</p></div></div>`}
      ${B.laatsteBackup ? `<div class="melding ok backupmelding" role="status">${ic("vink")} <span>Back-up van ${esc(B.laatsteBackup.jaar)} gemaakt.</span><button type="button" id="sj-laatste" data-f="sj-laatste" class="donker">${ic("download")} Download back-up</button></div>` : ""}
      <h3 class="tussenkop">Back-ups</h3>
      ${B.modus === "server" ? (B.backups.length ? `<p class="uitleg">Er wordt een kopie bewaard bij elke publicatie en hoogstens om de 10 minuten tijdens het werken (de laatste 200).</p><ul class="backups">${B.backups.slice(0, 40).map((b) => `<li><span>${esc(b.naam)} <span class="zacht">· ${new Date(b.tijd).toLocaleString("nl-BE")} · ${Math.round(b.grootte / 1024)} kB</span></span><a class="knoplink" href="/api/backups/${encodeURIComponent(b.naam)}" download>${ic("download")} Download</a></li>`).join("")}</ul>` : `<p class="uitleg">Nog geen back-ups.</p>`)
        : `<p class="uitleg">In de lokale modus staat alles in deze browser. Download geregeld een <b>volledige back-up</b>: daarmee zet je alles later over naar de online versie (Back-up terugzetten). Bij publiceren krijg je automatisch een back-up van het vorige jaar.</p>`}
      <p class="uitleg">Een <b>volledige back-up</b> bevat alle schooljaren${B.modus === "server" ? " en gebruikers" : ""}. Daarmee verhuis je alles naar een ander Cloudflare-account of zet je werk uit de lokale modus over.</p>`;
    $("#sj-nieuw").onclick = () => nieuwJaarDialoog(namen);
    $("#sj-import").onclick = () => $("#importbestand").click();
    $("#sj-export").onclick = volledigeBackup;
    $$("[data-sjopen]", el).forEach((b) => (b.onclick = async () => { if (B.vuil) await BH.bewaar(); BH.kiesJaar(b.dataset.sjopen); B.weergave = "overzicht"; BH.render(); }));
    $$("[data-sjvb]", el).forEach((b) => (b.onclick = () => voorbeeld(s.jaren[b.dataset.sjvb])));
    $$("[data-sjdl]", el).forEach((b) => (b.onclick = () => BH.download(`roosterwijzer-${b.dataset.sjdl}.json`, JSON.stringify(s.jaren[b.dataset.sjdl], null, 1))));
    $$("[data-sjpub]", el).forEach((b) => (b.onclick = () => publiceerDialoog(b.dataset.sjpub)));
    $$("[data-sjweg]", el).forEach((b) => (b.onclick = () => verwijderJaar(b.dataset.sjweg)));
    const lb = $("#sj-laatste"); if (lb) lb.onclick = downloadLaatsteBackup;
    if (B.modus === "server" && !B.backupsGeladen) { B.backupsGeladen = true; laadBackups().then(() => { if (B.weergave === "schooljaren") BH.render(); }); }
  }

  async function downloadLaatsteBackup() {
    const b = B.laatsteBackup; if (!b) return;
    if (b.data) return BH.download(b.bestand, b.data);
    const a = document.createElement("a"); a.href = "/api/backups/" + encodeURIComponent(b.bestand); a.download = b.bestand; document.body.appendChild(a); a.click(); a.remove();
  }

  function nieuwJaarDialoog(namen) {
    const voorstel = volgendJaar(namen);
    BH.openDialoog(`<h2 id="dialoog-titel">Nieuw schooljaar</h2>
      <form id="nj-form" novalidate>
        <label for="nj-naam">Schooljaar</label><input id="nj-naam" value="${voorstel}" placeholder="2027-2028" autofocus aria-describedby="nj-fout">
        <fieldset><legend>Beginnen met</legend>
          <label class="keuze"><input type="radio" name="nj-basis" value="leeg" checked> <span><b>Leeg rooster</b><small>${namen.length ? "Leerplan, locaties en leerkrachten van " + esc(namen[0]) + " overnemen, zonder lessen" : "Standaard leerplan en locaties, zonder lessen"}</small></span></label>
          ${namen.map((n) => `<label class="keuze"><input type="radio" name="nj-basis" value="kopie:${n}"> <span><b>Kopie van ${esc(n)}</b><small>Alle lessen overnemen en aanpassen</small></span></label>`).join("")}
        </fieldset>
        <p id="nj-fout" class="veldfout" role="alert"></p>
        <p class="uitleg">Het nieuwe jaar is een concept: het blijft onzichtbaar tot je het publiceert.</p>
        <div class="dialoogacties"><button type="button" id="nj-annuleer">Annuleren</button><button type="submit" class="donker">Aanmaken</button></div>
      </form>`, (k) => {
      $("#nj-annuleer", k).onclick = BH.sluitDialoog;
      $("#nj-form", k).onsubmit = async (e) => {
        e.preventDefault();
        const naam = $("#nj-naam", k).value.trim(), basis = $('input[name="nj-basis"]:checked', k).value, fout = $("#nj-fout", k);
        if (!/^\d{4}-\d{4}$/.test(naam) || +naam.slice(5) !== +naam.slice(0, 4) + 1) { fout.textContent = "Schrijf het schooljaar als 2027-2028."; return; }
        if (B.store.jaren[naam]) { fout.textContent = "Dit schooljaar bestaat al."; return; }
        let j;
        if (basis.startsWith("kopie:")) { j = JSON.parse(JSON.stringify(B.store.jaren[basis.slice(6)])); j.lessen.forEach((l) => (l.id = RW.uid())); }
        else { j = RW.nieuwJaar(naam); if (namen.length) { const v = B.store.jaren[namen[0]]; Object.assign(j, JSON.parse(JSON.stringify({ domeinen: v.domeinen, locaties: v.locaties, reistijd: v.reistijd, standaardReistijd: v.standaardReistijd, leerplan: v.leerplan, leerkrachten: v.leerkrachten || [] }))); } }
        j.naam = naam; j.status = "concept";
        if (B.modus === "server") {
          try { await vraag("/api/jaren", { method: "POST", body: { naam } }); await vraag("/api/jaren/" + naam, { method: "PUT", body: j }); }
          catch (err) { fout.textContent = err.message; return; }
        }
        B.store.jaren[naam] = j; if (B.modus === "lokaal") BH.bewaarLokaal();
        BH.kiesJaar(naam); BH.sluitDialoog(); B.weergave = "overzicht"; BH.render(); toast(`Schooljaar ${naam} aangemaakt (concept).`);
      };
    });
  }

  async function verwijderJaar(naam) {
    if (!confirm(`Schooljaar ${naam} definitief verwijderen? ${B.modus === "server" ? "De server bewaart nog een back-up." : "Download het eerst als je het wil bewaren."}`)) return;
    if (B.modus === "server") { try { await vraag("/api/jaren/" + naam, { method: "DELETE" }); } catch (e) { toast(e.message); return; } }
    delete B.store.jaren[naam]; if (B.modus === "lokaal") BH.bewaarLokaal();
    if (B.jaar === naam) B.jaar = null;
    B.backupsGeladen = false; BH.render(); toast(`${naam} verwijderd.`);
  }

  // Publiceren: vijf bevestigingen na elkaar
  function publiceerDialoog(naam) {
    const s = B.store, j = s.jaren[naam], vorig = s.gepubliceerd;
    const p = analyse(j), nF = p.filter((x) => x.ernst === "fout").length, nL = p.filter((x) => x.ernst === "let").length;
    const stappen = [
      { t: `Je staat op het punt om <b>${esc(naam)}</b> te publiceren.`, u: "Leerlingen en ouders zien vanaf dan dit rooster op de publieke site.", k: "Ik wil dit schooljaar publiceren" },
      { t: vorig ? `<b>${esc(vorig)}</b> staat nu publiek en wordt vervangen.` : "Er staat nog geen schooljaar publiek.", u: vorig ? `${esc(vorig)} gaat naar het archief. Er wordt eerst een back-up gemaakt die je meteen kan downloaden.` : "De publieke site toont na het publiceren dit schooljaar.", k: vorig ? `Ik begrijp dat ${esc(vorig)} vervangen wordt` : "Begrepen" },
      { t: nF ? `Er ${nF === 1 ? "is" : "zijn"} nog <b>${nF} ${nF === 1 ? "probleem" : "problemen"}</b> in ${esc(naam)}.` : `Geen problemen gevonden in ${esc(naam)}.`, u: `${j.lessen.length} lessen${nL ? `, ${nL} punten om na te kijken` : ""}. Kijk ze na in het overzicht als je twijfelt.`, k: nF ? "Ik heb de problemen nagekeken en publiceer toch" : "Ik heb het overzicht nagekeken" },
      { t: "Heb je het voorbeeld van de publieke site bekeken?", u: `<button type="button" class="linkknop" id="pub-vb">${ic("oog")} Open het voorbeeld in een nieuw venster</button>`, k: "Ik heb het voorbeeld bekeken" },
      { t: "Laatste bevestiging", u: `Typ <b>${esc(naam)}</b> om te bevestigen.<label class="sr" for="pub-typ">Naam schooljaar</label><input id="pub-typ" autocomplete="off" placeholder="${esc(naam)}">`, k: `${esc(naam)} nu publiceren`, typ: true }
    ];
    let i = 0;
    const teken = () => {
      const st = stappen[i];
      BH.openDialoog(`<h2 id="dialoog-titel">Publiceren · stap ${i + 1} van ${stappen.length}</h2>
        <ol class="voortgang" aria-hidden="true">${stappen.map((_, n) => `<li class="${n < i ? "klaar" : n === i ? "nu" : ""}"></li>`).join("")}</ol>
        <p class="pubtitel">${st.t}</p><div class="pubuitleg">${st.u}</div>
        <p id="pub-fout" class="veldfout" role="alert"></p>
        <div class="dialoogacties"><button type="button" id="pub-stop">Annuleren</button><button type="button" id="pub-ok" class="${i === stappen.length - 1 ? "rood" : "donker"}" ${st.typ ? "disabled" : ""}>${st.k}</button></div>`, (k) => {
        $("#pub-stop", k).onclick = BH.sluitDialoog;
        const vb = $("#pub-vb", k); if (vb) vb.onclick = () => voorbeeld(j);
        const typ = $("#pub-typ", k);
        if (typ) { typ.oninput = () => ($("#pub-ok", k).disabled = typ.value.trim() !== naam); typ.focus(); }
        $("#pub-ok", k).onclick = async () => {
          if (i < stappen.length - 1) { i++; teken(); $("#pub-ok").focus(); return; }
          $("#pub-ok", k).disabled = true;
          try { await publiceer(naam, vorig); BH.sluitDialoog(); }
          catch (e) { $("#pub-fout", k).textContent = e.message; $("#pub-ok", k).disabled = false; }
        };
        if (!typ) $("#pub-ok", k).focus();
      });
    };
    teken();
  }
  async function publiceer(naam, vorig) {
    const s = B.store;
    if (B.vuil) await BH.bewaar();
    if (B.modus === "server") {
      const r = await vraag("/api/publiceer/" + naam, { method: "POST", body: { bevestigingen: [true, true, true, true, true] } });
      B.store = await vraag("/api/store");
      B.laatsteBackup = r.backup ? { jaar: vorig, bestand: r.backup } : null;
      B.backupsGeladen = false;
      if (r.backup) downloadLaatsteBackup();
    } else {
      if (vorig && s.jaren[vorig]) {
        const bestand = `back-up-${vorig}-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-")}.json`;
        B.laatsteBackup = { jaar: vorig, bestand, data: JSON.stringify(s.jaren[vorig], null, 1) };
        if (vorig !== naam) s.jaren[vorig].status = "archief";
        downloadLaatsteBackup();
      }
      s.jaren[naam].status = "gepubliceerd"; s.gepubliceerd = naam; s.gepubliceerdOp = new Date().toISOString();
      BH.bewaarLokaal();
      setTimeout(() => BH.download("rooster.js", window.roosterNaarJs(RW.publiek(s.jaren[naam])), "text/javascript"), 600);
    }
    BH.render();
    toast(B.modus === "server" ? `${naam} staat nu op de publieke site.` : `${naam} is gepubliceerd. Zet het gedownloade rooster.js in de map data/ van de website.`);
  }

  // Back-up of los schooljaar terugzetten
  $("#importbestand").addEventListener("change", async (e) => {
    const f = e.target.files[0]; e.target.value = ""; if (!f) return;
    let j; try { j = JSON.parse(await f.text()); } catch (err) { toast("Dit is geen geldig bestand."); return; }
    if (j && j.soort === "roosterwijzer-volledig") return zetVolledigTerug(j);
    if (!j || !Array.isArray(j.lessen) || !j.leerplan) { toast("Dit bestand bevat geen schooljaar."); return; }
    const fj = RW.controleerJaar(j); if (fj.length) { toast("Dit bestand kan niet teruggezet worden: " + fj.join(", ")); return; }
    let naam = prompt("Onder welk schooljaar wil je dit terugzetten? Een bestaand concept met die naam wordt overschreven.", j.naam || "");
    if (!naam) return; naam = naam.trim();
    if (!/^\d{4}-\d{4}$/.test(naam)) { toast("Schrijf het schooljaar als 2027-2028."); return; }
    if (B.store.gepubliceerd === naam) { toast("Je kan het publieke jaar niet overschrijven. Kies een andere naam en publiceer daarna."); return; }
    j.naam = naam; j.status = "concept";
    if (B.modus === "server") { try { if (!B.store.jaren[naam]) await vraag("/api/jaren", { method: "POST", body: { naam } }); await vraag("/api/jaren/" + naam, { method: "PUT", body: j }); } catch (err) { toast(err.message); return; } }
    B.store.jaren[naam] = j; if (B.modus === "lokaal") BH.bewaarLokaal();
    BH.kiesJaar(naam); B.weergave = "overzicht"; BH.render(); toast(`${naam} teruggezet als concept.`);
  });

  // ---------- volledige back-up ----------
  async function volledigeBackup() {
    if (B.vuil) await BH.bewaar();
    let data;
    if (B.modus === "server") { try { data = await vraag("/api/export"); } catch (e) { toast(e.message); return; } }
    else { const s = B.store; data = { soort: "roosterwijzer-volledig", versie: 2, gemaakt: new Date().toISOString(), meta: { versie: 2, gepubliceerd: s.gepubliceerd, gepubliceerdOp: s.gepubliceerdOp || null, jaren: Object.keys(s.jaren) }, jaren: s.jaren, gebruikers: [] }; }
    BH.download(`roosterwijzer-volledig-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(data, null, 1));
  }
  async function zetVolledigTerug(d) {
    const namen = Object.keys(d.jaren || {});
    if (!namen.length) { toast("Deze back-up bevat geen schooljaren."); return; }
    const fout = namen.find((n) => !/^\d{4}-\d{4}$/.test(n) || RW.controleerJaar(d.jaren[n]).length);
    if (fout) { toast(`Deze back-up kan niet teruggezet worden: schooljaar ${String(fout).slice(0, 20)} is ongeldig.`); return; }
    const bestaand = namen.filter((n) => B.store.jaren[n]);
    if (!confirm(`Volledige back-up van ${new Date(d.gemaakt).toLocaleString("nl-BE")} terugzetten?\n\nSchooljaren: ${namen.join(", ")}${bestaand.length ? `\n\nLet op: ${bestaand.join(", ")} bestaat al en wordt vervangen${B.modus === "server" ? " (er wordt eerst een kopie bewaard)" : ""}.` : ""}`)) return;
    if (B.modus === "server") {
      try { await vraag("/api/import", { method: "POST", body: d }); B.store = await vraag("/api/store"); B.gebruikersGeladen = false; B.backupsGeladen = false; }
      catch (e) { toast(e.message); return; }
    } else {
      for (const n of namen) B.store.jaren[n] = d.jaren[n];
      if (d.meta && d.meta.gepubliceerd && d.jaren[d.meta.gepubliceerd]) B.store.gepubliceerd = d.meta.gepubliceerd;
      BH.bewaarLokaal();
    }
    BH.kiesJaar(namen.sort().reverse()[0]); B.weergave = "overzicht"; BH.render();
    toast(`Teruggezet: ${namen.join(", ")}.`);
  }

  // ---------- gebruikers ----------
  function gebruikers(el) {
    if (B.modus !== "server") {
      el.innerHTML = `<header class="bkop"><div><h2>Gebruikers</h2><p>Wie toegang heeft tot het beheer.</p></div></header>
        <div class="uitlegkaart"><p>Je werkt in de <b>lokale modus</b> (bv. via GitHub Pages): alles staat in deze browser en er is geen aanmelding. Gebruikers en aanmelden met je e-mailadres werken in de online versie op Cloudflare.</p></div>`;
      return;
    }
    const beheerder = B.ik.rol === "beheerder";
    el.innerHTML = `<header class="bkop"><div><h2>Gebruikers</h2><p>Wie toegang heeft tot het beheer. Iedereen meldt aan met zijn of haar e-mailadres.</p></div></header>
      <div class="uitlegkaart"><p>${ic("slot")} <b>Aanmelden met een link per e-mail</b> is ingebouwd ${B.magicLink ? "en staat <b>aan</b>." : "maar staat nog <b>uit</b>. Voorlopig volstaat een e-mailadres dat hieronder staat. Zet de instelling <code>MAGIC_LINK</code> op <code>aan</code> in Cloudflare zodra het versturen van e-mails ingesteld is."}</p>
        <p><b>Beheerders</b> kunnen publiceren en gebruikers beheren. <b>Redacteurs</b> kunnen roosters maken en aanpassen, maar niet publiceren.</p></div>
      ${beheerder ? `<form id="g-form" class="gebruikerform" novalidate>
        <div><label for="g-email">E-mailadres</label><input id="g-email" type="email" autocomplete="off" required></div>
        <div><label for="g-naam">Naam</label><input id="g-naam" autocomplete="off"></div>
        <div><label for="g-rol">Rol</label><div class="select licht"><select id="g-rol"><option value="redacteur">Redacteur</option><option value="beheerder">Beheerder</option></select>${ic("pijl", "draai")}</div></div>
        <button type="submit" class="donkereknop">${ic("plus")} Toevoegen</button>
        <p id="g-fout" class="veldfout" role="alert"></p>
      </form>` : ""}
      <div class="tabelwrap"><table class="data gebruikerstabel"><caption class="sr">Gebruikers</caption>
        <thead><tr><th scope="col">Naam</th><th scope="col">E-mailadres</th><th scope="col">Rol</th><th scope="col">Toegevoegd</th><th scope="col"><span class="sr">Acties</span></th></tr></thead>
        <tbody>${B.gebruikers.map((u) => `<tr><td>${esc(u.naam || "–")}</td><td>${esc(u.email)}${u.email === B.ik.email ? ' <span class="zacht">(jij)</span>' : ""}</td>
          <td>${beheerder && u.email !== B.ik.email ? `<select data-grol="${esc(u.email)}" data-f="gr-${esc(u.email)}" aria-label="Rol van ${esc(u.email)}"><option value="redacteur" ${u.rol === "redacteur" ? "selected" : ""}>Redacteur</option><option value="beheerder" ${u.rol === "beheerder" ? "selected" : ""}>Beheerder</option></select>` : esc(u.rol)}</td>
          <td>${u.aangemaakt ? new Date(u.aangemaakt).toLocaleDateString("nl-BE") : ""}</td>
          <td>${beheerder && u.email !== B.ik.email ? `<button type="button" class="ikoon" data-gweg="${esc(u.email)}" data-f="gw-${esc(u.email)}">${ic("vuilbak")}<span class="sr">${esc(u.email)} verwijderen</span></button>` : ""}</td></tr>`).join("")}</tbody></table></div>`;
    if (!B.gebruikersGeladen) { B.gebruikersGeladen = true; vraag("/api/gebruikers").then((g) => { B.gebruikers = g; if (B.weergave === "gebruikers") BH.render(); }).catch((e) => toast(e.message)); }
    const f = $("#g-form", el);
    if (f) f.onsubmit = async (e) => {
      e.preventDefault();
      try { B.gebruikers = await vraag("/api/gebruikers", { method: "POST", body: { email: $("#g-email").value, naam: $("#g-naam").value, rol: $("#g-rol").value } }); BH.render(); toast("Gebruiker toegevoegd."); $("#g-email").focus(); }
      catch (err) { $("#g-fout").textContent = err.message; }
    };
    $$("[data-grol]", el).forEach((s) => (s.onchange = async () => { try { B.gebruikers = await vraag("/api/gebruikers/" + encodeURIComponent(s.dataset.grol), { method: "PUT", body: { rol: s.value } }); toast("Rol aangepast."); } catch (e) { toast(e.message); } BH.render(); }));
    $$("[data-gweg]", el).forEach((b) => (b.onclick = async () => {
      if (!confirm(`${b.dataset.gweg} verwijderen? Deze persoon kan dan niet meer aanmelden.`)) return;
      try { B.gebruikers = await vraag("/api/gebruikers/" + encodeURIComponent(b.dataset.gweg), { method: "DELETE" }); toast("Gebruiker verwijderd."); } catch (e) { toast(e.message); }
      BH.render();
    }));
  }

  BH.analyse = analyse;
  Object.assign(BH.weergaven, { overzicht, combinaties, schooljaren, gebruikers });
})();
