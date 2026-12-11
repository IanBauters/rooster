/*
  Roosterwijzer – beheer: filters, weekrooster (slepen) en het bewerkpaneel van een les
*/
(function () {
  "use strict";
  const RW = window.RW, BH = window.BH;
  const { B, J, $, $$, esc, ic, bezettingHtml, wijzig, toast } = BH;

  const KLEUR = { muziek: "k-blauw", dans: "k-roze", woord: "k-paars" };
  const PX = 1.4;              // pixels per minuut
  const SNAP = 5;              // minuten
  const AS = { week: { min: 13 * 60, max: 22 * 60 }, za: { min: 8 * 60, max: 17 * 60 } };

  // ---------- leerjaren ----------
  function alleLeerjaren(j, domeinen, doelgroepen) {
    const set = new Set();
    const okD = (d) => !domeinen || !domeinen.length || domeinen.includes(d);
    const okG = (g) => !doelgroepen || !doelgroepen.length || doelgroepen.includes(g);
    for (const g of j.leerplan.graden) if (okD(g.domein) && okG(g.doelgroep)) g.leerjaren.forEach((x) => set.add(x));
    for (const l of j.lessen) if (okD(l.domein) && okG(RW.doelgroepVan(l))) (l.leerjaren || []).forEach((x) => set.add(x));
    return [...set].sort((a, b) => a.localeCompare(b, "nl", { numeric: true }));
  }
  const graadVan = (lj) => String(lj).split(".")[0];

  // ---------- filters ----------
  // Richting van een les: zoals ingesteld, anders "(JPR)" in de naam = Jazz-Pop-Rock, en een individuele muziekles zonder (JPR) = klassiek.
  // "_" betekent: geldt voor alle richtingen (bv. MCV voor klassiek én JPR).
  function richtingVan(l) {
    if (l.richting) return l.richting;
    if (RW.isJpr(l.soort === "individueel" ? l.instrument : l.vak) || RW.isJpr(l.vak)) return "jpr";
    if (l.domein === "muziek" && l.soort === "individueel" && l.instrument) return "klassiek";
    return "_";
  }
  function filterLes(l, f = B.filters) {
    if (f.domeinen.length && !f.domeinen.includes(l.domein)) return false;
    if ((f.richtingen || []).length && !f.richtingen.includes(richtingVan(l))) return false;
    if ((f.doelgroepen || []).length && !f.doelgroepen.includes(RW.doelgroepVan(l))) return false;
    if (f.leerjaren.length && !(l.leerjaren || []).some((x) => f.leerjaren.includes(x))) return false;
    if (f.locaties.length && !f.locaties.includes(l.loc)) return false;
    if (!f.groep && l.soort === "groep") return false;
    if (!f.individueel && l.soort === "individueel") return false;
    if (f.lkr && (l.lkr || "") !== f.lkr) return false;
    if (f.zoek) {
      const z = f.zoek.toLowerCase();
      if (![l.vak, l.lkr, l.groep, l.instrument, l.reeks, l.notitie].some((x) => String(x || "").toLowerCase().includes(z))) return false;
    }
    return true;
  }
  const actieveFilters = (f = B.filters) => f.domeinen.length + (f.richtingen || []).length + (f.doelgroepen || []).length + f.leerjaren.length + f.locaties.length + (!f.groep || !f.individueel ? 1 : 0) + (f.lkr ? 1 : 0) + (f.zoek ? 1 : 0);

  function filterHtml(j) {
    const f = B.filters;
    const chip = (soort, waarde, tekst, aan) => `<button type="button" class="chip ${aan ? "aan" : ""}" aria-pressed="${aan}" data-filter="${soort}" data-waarde="${esc(waarde)}" data-f="f-${soort}-${esc(waarde)}">${tekst}</button>`;
    f.doelgroepen = f.doelgroepen || []; f.richtingen = f.richtingen || [];
    // Richtingen uit het leerplan (Klassiek en Jazz-Pop-Rock eerst), voor de gekozen domeinen
    const rMap = new Map();
    for (const g of j.leerplan.graden) if (!f.domeinen.length || f.domeinen.includes(g.domein)) for (const r of g.richtingen) if (r.id !== "algemeen" && !rMap.has(r.id)) rMap.set(r.id, r.naam);
    const volgorde = (x) => (x === "klassiek" ? 0 : x === "jpr" ? 1 : 2);
    const richtingen = [...rMap.entries()].sort((a, b) => volgorde(a[0]) - volgorde(b[0]) || a[1].localeCompare(b[1]));
    const ljn = alleLeerjaren(j, f.domeinen, f.doelgroepen);
    const graden = [...new Set(ljn.map(graadVan))];
    const lkrs = [...new Set([...(j.leerkrachten || []).map((x) => x.naam), ...j.lessen.map((l) => l.lkr)].filter(Boolean))].sort((a, b) => a.localeCompare(b));
    const n = actieveFilters();
    return `<section class="filterpaneel" aria-label="Filters">
      <div class="filterrij"><span class="filterkop" id="fk-dom">Domein</span><div class="chips" role="group" aria-labelledby="fk-dom">${Object.entries(j.domeinen).map(([id, d]) => chip("domein", id, esc(d.naam), f.domeinen.includes(id))).join("")}</div>
        <span class="filtergroep"><span class="filterkop" id="fk-doel">Voor</span><span class="chips" role="group" aria-labelledby="fk-doel">${chip("doelgroep", "jongeren", "Kinderen &amp; jongeren", f.doelgroepen.includes("jongeren"))}${chip("doelgroep", "volwassenen", "Volwassenen", f.doelgroepen.includes("volwassenen"))}</span></span></div>
      <div class="filterrij"><span class="filterkop" id="fk-lj">Graad + leerjaar</span><div class="chips" role="group" aria-labelledby="fk-lj">${graden.map((g) => {
        const inG = ljn.filter((x) => graadVan(x) === g);
        const alle = inG.every((x) => f.leerjaren.includes(x));
        return `<span class="chipgroep">${chip("graad", g, `${g}e graad`, alle)}${inG.map((x) => chip("leerjaar", x, x, f.leerjaren.includes(x))).join("")}</span>`;
      }).join("") || '<span class="uitleg">Nog geen leerjaren in het leerplan.</span>'}</div></div>
      <div class="filterrij"><span class="filterkop" id="fk-loc">Locatie</span><div class="chips" role="group" aria-labelledby="fk-loc">${Object.entries(j.locaties).map(([id, l]) => chip("locatie", id, esc(l.naam), f.locaties.includes(id))).join("")}</div></div>
      <div class="filterrij"><span class="filterkop" id="fk-soort">Soort les</span><div class="chips" role="group" aria-labelledby="fk-soort">${chip("groep", "1", "Groepslessen", f.groep)}${chip("individueel", "1", "Individuele lessen", f.individueel)}</div></div>
      ${richtingen.length ? `<div class="filterrij"><span class="filterkop" id="fk-richting">Richting</span><div class="chips" role="group" aria-labelledby="fk-richting">${richtingen.map(([id, naam]) => chip("richting", id, esc(naam), f.richtingen.includes(id))).join("")}${chip("richting", "_", "Voor alle richtingen", f.richtingen.includes("_"))}</div></div>` : ""}
      <div class="filterrij"><label class="filterkop" for="f-lkr">Leerkracht</label>
        <span class="select licht"><select id="f-lkr" data-f="f-lkr"><option value="">Alle leerkrachten</option>${lkrs.map((x) => `<option ${x === f.lkr ? "selected" : ""}>${esc(x)}</option>`).join("")}</select>${ic("pijl", "draai")}</span>
        <span class="filtergroep"><label class="filterkop" for="f-zoek">Zoeken</label><input id="f-zoek" class="zoekveld" type="search" value="${esc(f.zoek)}" placeholder="vak, groep, instrument…" data-f="f-zoek"></span>
        ${n ? `<button type="button" class="tekstknop" id="f-wis" data-f="f-wis">${ic("kruis")} Filters wissen (${n})</button>` : ""}
      </div>
    </section>`;
  }
  function bindFilters(el, j) {
    const f = B.filters;
    const wissel = (lijst, w) => { const i = lijst.indexOf(w); if (i >= 0) lijst.splice(i, 1); else lijst.push(w); };
    $$("[data-filter]", el).forEach((b) => (b.onclick = () => {
      const w = b.dataset.waarde;
      switch (b.dataset.filter) {
        case "domein": wissel(f.domeinen, w); break;
        case "doelgroep": f.doelgroepen = f.doelgroepen || []; wissel(f.doelgroepen, w); break;
        case "richting": f.richtingen = f.richtingen || []; wissel(f.richtingen, w); break;
        case "locatie": wissel(f.locaties, w); break;
        case "leerjaar": wissel(f.leerjaren, w); break;
        case "graad": {
          const inG = alleLeerjaren(j, f.domeinen, f.doelgroepen).filter((x) => graadVan(x) === w);
          const alle = inG.every((x) => f.leerjaren.includes(x));
          f.leerjaren = f.leerjaren.filter((x) => !inG.includes(x));
          if (!alle) f.leerjaren.push(...inG);
          break;
        }
        case "groep": f.groep = !f.groep; if (!f.groep && !f.individueel) f.individueel = true; break;
        case "individueel": f.individueel = !f.individueel; if (!f.groep && !f.individueel) f.groep = true; break;
      }
      BH.render();
    }));
    const lk = $("#f-lkr", el); if (lk) lk.onchange = () => { f.lkr = lk.value; BH.render(); };
    const z = $("#f-zoek", el);
    if (z) { let t; z.oninput = () => { clearTimeout(t); t = setTimeout(() => { f.zoek = z.value.trim(); BH.render(); }, 250); }; }
    const w = $("#f-wis", el); if (w) w.onclick = () => { Object.assign(f, { domeinen: [], doelgroepen: [], richtingen: [], leerjaren: [], locaties: [], groep: true, individueel: true, lkr: "", zoek: "" }); BH.render(); };
  }
  function filterSamenvatting(j) {
    const f = B.filters, d = [];
    if (f.domeinen.length) d.push(f.domeinen.map((x) => j.domeinen[x]?.naam).join(", "));
    if ((f.richtingen || []).length) d.push(f.richtingen.map((x) => x === "_" ? "voor alle richtingen" : (j.leerplan.graden.flatMap((g) => g.richtingen).find((r) => r.id === x) || { naam: x }).naam).join(", "));
    if ((f.doelgroepen || []).length === 1) d.push(f.doelgroepen[0] === "volwassenen" ? "volwassenen" : "kinderen en jongeren");
    if (f.leerjaren.length) d.push("leerjaar " + f.leerjaren.join(", "));
    if (f.locaties.length) d.push(f.locaties.map((x) => RW.locNaam(j, x)).join(", "));
    if (!f.groep) d.push("enkel individuele lessen"); if (!f.individueel) d.push("enkel groepslessen");
    if (f.lkr) d.push(f.lkr); if (f.zoek) d.push(`“${f.zoek}”`);
    return d.length ? d.join(" · ") : "alle lessen";
  }

  // ---------- weekrooster ----------
  function tijdas(lessen) {
    const w = { ...AS.week }, z = { ...AS.za };
    for (const l of lessen) {
      const a = l.dag === "za" ? z : w, v = RW.toMin(l.van), t = RW.toMin(l.tot);
      if (!isNaN(v)) a.min = Math.min(a.min, Math.floor(v / 60) * 60);
      if (!isNaN(t)) a.max = Math.max(a.max, Math.ceil(t / 60) * 60);
    }
    return { w, z };
  }
  // Lessen die tegelijk vallen naast elkaar zetten (banen)
  function banen(lessen) {
    const z = lessen.map((l) => ({ l, v: RW.toMin(l.van), t: RW.toMin(l.tot) })).filter((x) => !isNaN(x.v) && !isNaN(x.t)).sort((a, b) => a.v - b.v || b.t - a.t);
    let cluster = [], eind = -1, max = 1;
    const sluit = () => { const n = Math.max(...cluster.map((x) => x.baan)) + 1; cluster.forEach((x) => (x.n = n)); max = Math.max(max, n); cluster = []; };
    for (const x of z) {
      if (cluster.length && x.v >= eind) sluit();
      const bezet = new Set(cluster.filter((c) => c.t > x.v).map((c) => c.baan));
      let b = 0; while (bezet.has(b)) b++;
      x.baan = b; cluster.push(x); eind = Math.max(eind, x.t);
    }
    if (cluster.length) sluit();
    return { items: z, max };
  }
  function lesKaart(x, as) {
    const l = x.l, j = J();
    const top = (x.v - as.min) * PX, h = Math.max((x.t - x.v) * PX - 2, 22);
    const breed = 100 / x.n;
    const titel = l.vak || "(geen vak)";
    const sub = [l.soort === "individueel" ? l.instrument : (l.groep ? "groep " + l.groep : ""), (l.leerjaren || []).join(", "), RW.doelgroepVan(l) === "volwassenen" ? "volw." : ""].filter(Boolean).join(" · ");
    const kort = h < 60;
    return `<button type="button" class="bles ${KLEUR[l.domein] || "k-blauw"} ${l.soort === "individueel" ? "indiv" : ""} ${l.bezetting === "rood" ? "volzet" : ""} ${kort ? "kort" : ""} ${B.paneelLes === l.id ? "actief" : ""}"
      data-les="${esc(l.id)}" data-f="les-${esc(l.id)}" style="top:${top}px;height:${h}px;left:calc(${breed * x.baan}% + 2px);width:calc(${breed}% - 4px)"
      aria-describedby="sleeptip">
      <span class="lestitel">${esc(titel)}</span>
      <span class="lestijd">${esc(l.van)}–${esc(l.tot)}${sub ? " · " + esc(sub) : ""}</span>
      ${kort ? "" : `<span class="lesinfo">${esc(l.lkr || "geen leerkracht")} · ${esc(RW.locNaam(j, l.loc))}</span>`}
      ${kort ? `<span class="sr">${esc(l.lkr || "")} · ${esc(RW.locNaam(j, l.loc))}</span>` : ""}
      ${bezettingHtml(l.bezetting, false)}
      <span class="sr">${esc(j.domeinen[l.domein]?.naam || "")}, ${l.soort === "individueel" ? "individuele les" : "groepsles"}</span>
      <span class="greep" data-greep aria-hidden="true"></span>
    </button>`;
  }
  function weekrooster(el) {
    const j = J();
    const lessen = j.lessen.filter((l) => filterLes(l));
    const { w, z } = tijdas(lessen);
    const perDag = {}; for (const d of RW.DAGEN) perDag[d] = banen(lessen.filter((l) => l.dag === d));
    const kolBreedte = (d) => `minmax(${Math.max(130, perDag[d].max * 78)}px, 1fr)`;
    const sjabloon = `54px ${RW.DAGEN.filter((d) => d !== "za").map(kolBreedte).join(" ")} 54px ${kolBreedte("za")}`;
    const H = Math.max(w.max - w.min, z.max - z.min) * PX;
    const uren = (as, k = "") => { let u = ""; for (let m = as.min; m <= as.max; m += 60) u += `<span class="uur" style="top:${(m - as.min) * PX}px">${m / 60} u</span>`; return `<div class="urenkol ${k}" style="height:${H}px">${u}</div>`; };
    const kol = (d, as) => `<div class="kol bkol" data-dag="${d}" data-min="${as.min}" style="height:${(as.max - as.min) * PX}px;background-size:100% ${60 * PX}px" aria-label="${RW.DAGNAAM[d]}">${perDag[d].items.map((x) => lesKaart(x, as)).join("")}</div>`;
    const kop = (d) => `<div class="daghoofd"><b>${RW.DAGNAAM[d]}</b><span>${perDag[d].items.length} ${perDag[d].items.length === 1 ? "les" : "lessen"}</span></div>`;
    const n = lessen.length;
    el.innerHTML = `<header class="bkop"><div><h2>Weekrooster</h2><p>Sleep een les om ze te verplaatsen, sleep de onderrand om de duur te wijzigen. Dubbelklik op een lege plek om er een les te maken.</p></div>
      <div class="acties"><button type="button" id="w-nieuw" data-f="w-nieuw" class="donker">${ic("plus")} Nieuwe les</button><button type="button" id="w-print" data-f="w-print">${ic("print")} Afdrukken / PDF</button></div></header>
      ${filterHtml(j)}
      <p class="resultaat" aria-live="polite"><b>${n}</b> ${n === 1 ? "les" : "lessen"} · ${esc(filterSamenvatting(j))}</p>
      <p id="sleeptip" class="sr">Enter opent de les. Alt + pijltjes verplaatst een kwartier of een dag, Alt + Shift + pijltjes wijzigt de duur.</p>
      ${j.lessen.length ? "" : `<div class="leegstaat">${ic("kalender", "groot")}<div><b>Een leeg canvas</b><p>Er staan nog geen lessen in ${esc(j.naam)}. Dubbelklik in het rooster of kies <b>Nieuwe les</b>.</p></div></div>`}
      <div class="kalenderwrap bweek" style="--sjabloon:${sjabloon}">
        <div class="daghoofden" id="b-daghoofden"><span></span>${RW.DAGEN.filter((d) => d !== "za").map(kop).join("")}<span></span>${kop("za")}</div>
        <div class="kalender" id="b-kalender"><div class="week" style="height:${H + 8}px">${uren(w)}${RW.DAGEN.filter((d) => d !== "za").map((d) => kol(d, w)).join("")}${uren(z, "zat")}${kol("za", z)}</div></div>
      </div>`;
    bindFilters(el, j);
    $("#w-nieuw").onclick = () => nieuweLes({});
    $("#w-print").onclick = () => BH.afdrukken("Weekrooster", printKalender(lessen, j));
    const kal = $("#b-kalender"), koppen = $("#b-daghoofden");
    kal.onscroll = () => { koppen.scrollLeft = kal.scrollLeft; B.kalScroll = { x: kal.scrollLeft, y: kal.scrollTop }; };
    if (B.kalScroll) { kal.scrollLeft = B.kalScroll.x; kal.scrollTop = B.kalScroll.y; koppen.scrollLeft = kal.scrollLeft; }
    bindSlepen(kal, j);
  }

  // Afdrukken als kalender (A4 liggend): dagen naast elkaar, lessen als blokken op hun uur
  function printKalender(lessen, j) {
    const { w, z } = tijdas(lessen);
    const H = 600; // hoogte van de kalender in px op papier
    const kol = (d, as) => {
      const PXp = H / (as.max - as.min);
      const { items } = banen(lessen.filter((l) => l.dag === d));
      const blokken = items.map((x) => {
        const l = x.l, br = 100 / x.n;
        const wat = l.soort === "individueel" ? (l.instrument || l.vak) : l.vak;
        return `<div class="pk-les ${KLEUR[l.domein] || "k-blauw"} ${l.soort === "individueel" ? "pk-indiv" : ""}" style="top:${(x.v - as.min) * PXp}px;height:${Math.max((x.t - x.v) * PXp - 1, 10)}px;left:calc(${br * x.baan}% + 1px);width:calc(${br}% - 2px)">
          <b>${esc(wat || "?")}</b> <span>${esc(l.van)}–${esc(l.tot)}</span>${l.groep ? ` <span>gr. ${esc(l.groep)}</span>` : ""}
          <span class="pk-sub">${esc((l.leerjaren || []).join(", "))}${l.lkr ? " · " + esc(l.lkr) : ""} · ${esc(RW.locNaam(j, l.loc))}</span></div>`;
      }).join("");
      let lijnen = ""; for (let m = as.min; m <= as.max; m += 60) lijnen += `<div class="pk-lijn" style="top:${(m - as.min) * PXp}px"></div>`;
      return `<div class="pk-kol">${lijnen}${blokken}</div>`;
    };
    const uren = (as) => { const PXp = H / (as.max - as.min); let u = ""; for (let m = as.min; m <= as.max; m += 60) u += `<span style="top:${(m - as.min) * PXp}px">${m / 60} u</span>`; return `<div class="pk-uren">${u}</div>`; };
    const dagen = RW.DAGEN.filter((d) => d !== "za");
    return `<p class="afdrukfilter">Filter: ${esc(filterSamenvatting(j))} · ${lessen.length} lessen</p>
      <div class="pk">
        <div class="pk-kop"><span></span>${dagen.map((d) => `<b>${RW.DAGNAAM[d]}</b>`).join("")}<span></span><b>${RW.DAGNAAM.za}</b></div>
        <div class="pk-raster" style="height:${H}px">${uren(w)}${dagen.map((d) => kol(d, w)).join("")}${uren(z)}${kol("za", z)}</div>
      </div>
      <p class="pk-legende"><span class="pk-stip k-blauw"></span> Muziek <span class="pk-stip k-roze"></span> Dans <span class="pk-stip k-paars"></span> Woord · gestreept = individuele les (periode waarin de leerkracht lesgeeft)</p>`;
  }

  function printLijst(lessen, j) {
    const rij = (l) => `<tr><td>${esc(l.van)}–${esc(l.tot)}</td><td>${esc(j.domeinen[l.domein]?.naam || "")}</td><td><b>${esc(l.vak)}</b>${l.instrument ? " · " + esc(l.instrument) : ""}${l.groep ? " · groep " + esc(l.groep) : ""}</td><td>${esc((l.leerjaren || []).join(", "))}${RW.doelgroepVan(l) === "volwassenen" ? " (volw.)" : ""}</td><td>${esc(l.lkr)}</td><td>${esc(RW.locNaam(j, l.loc))}</td><td>${esc(RW.BEZETTING[l.bezetting]?.naam || "")}</td></tr>`;
    return `<p class="afdrukfilter">Filter: ${esc(filterSamenvatting(j))} · ${lessen.length} lessen</p>` + RW.DAGEN.map((d) => {
      const ls = lessen.filter((l) => l.dag === d).sort((a, b) => RW.toMin(a.van) - RW.toMin(b.van) || String(a.vak).localeCompare(b.vak));
      if (!ls.length) return "";
      return `<section class="afdrukdag"><h2>${RW.DAGNAAM[d]}</h2><table><thead><tr><th>Uur</th><th>Domein</th><th>Les</th><th>Leerjaren</th><th>Leerkracht</th><th>Locatie</th><th>Bezetting</th></tr></thead><tbody>${ls.map(rij).join("")}</tbody></table></section>`;
    }).join("");
  }

  // ---------- slepen ----------
  function bindSlepen(kal, j) {
    const kolommen = () => $$(".bkol", kal).map((k) => ({ k, r: k.getBoundingClientRect(), dag: k.dataset.dag, min: +k.dataset.min }));
    const snap = (m) => Math.round(m / SNAP) * SNAP;
    let s = null;
    kal.addEventListener("pointerdown", (e) => {
      const kaart = e.target.closest(".bles"); if (!kaart || e.button !== 0) return;
      const l = j.lessen.find((x) => x.id === kaart.dataset.les); if (!l) return;
      const r = kaart.getBoundingClientRect();
      s = { kaart, l, x0: e.clientX, y0: e.clientY, grijpY: e.clientY - r.top, rand: !!e.target.closest("[data-greep]"), bezig: false, id: e.pointerId };
    });
    kal.addEventListener("pointermove", (e) => {
      if (!s || e.pointerId !== s.id) return;
      if (!s.bezig) {
        if (Math.hypot(e.clientX - s.x0, e.clientY - s.y0) < 5) return;
        s.bezig = true; s.kaart.setPointerCapture(e.pointerId); s.kaart.classList.add("sleept"); document.body.classList.add("bezig-slepen");
        s.kols = kolommen(); s.duur = RW.toMin(s.l.tot) - RW.toMin(s.l.van);
        s.label = document.createElement("span"); s.label.className = "sleeplabel"; s.kaart.appendChild(s.label);
      }
      e.preventDefault();
      if (s.rand) {
        const k = s.kols.find((c) => c.dag === s.l.dag);
        const eind = snap(k.min + (e.clientY - k.r.top) / PX);
        const van = RW.toMin(s.l.van);
        s.nieuw = { van, tot: Math.max(van + 15, eind), dag: s.l.dag };
        s.kaart.style.height = (s.nieuw.tot - van) * PX - 2 + "px";
      } else {
        const k = s.kols.find((c) => e.clientX >= c.r.left && e.clientX <= c.r.right) || s.kols.reduce((a, c) => Math.abs(c.r.left + c.r.width / 2 - e.clientX) < Math.abs(a.r.left + a.r.width / 2 - e.clientX) ? c : a);
        let van = snap(k.min + (e.clientY - s.grijpY - k.r.top) / PX);
        van = Math.max(6 * 60, Math.min(23 * 60 - s.duur, van));
        s.nieuw = { van, tot: van + s.duur, dag: k.dag };
        if (s.kaart.parentElement !== k.k) { k.k.appendChild(s.kaart); s.kaart.style.left = "2px"; s.kaart.style.width = "calc(100% - 4px)"; }
        s.kaart.style.top = (van - k.min) * PX + "px";
      }
      s.label.textContent = `${RW.DAGNAAM[s.nieuw.dag].slice(0, 2)} ${RW.fmt(s.nieuw.van)}–${RW.fmt(s.nieuw.tot)}`;
    });
    const los = (e) => {
      if (!s || e.pointerId !== s.id) return;
      const t = s; s = null;
      document.body.classList.remove("bezig-slepen");
      if (!t.bezig) { openPaneel(t.l.id, t.kaart); return; }
      t.kaart.classList.remove("sleept");
      if (!t.nieuw) return BH.render();
      const { dag, van, tot } = t.nieuw;
      if (dag === t.l.dag && RW.fmt(van) === t.l.van && RW.fmt(tot) === t.l.tot) return BH.render();
      wijzig(t.rand ? `duur van ${t.l.vak || "les"}` : `${t.l.vak || "les"} verplaatst`, (jj) => {
        const l = jj.lessen.find((x) => x.id === t.l.id); Object.assign(l, { dag, van: RW.fmt(van), tot: RW.fmt(tot) });
      });
      toast(`${t.l.vak || "Les"}: ${RW.DAGNAAM[dag]} ${RW.fmt(van)}–${RW.fmt(tot)}`);
    };
    kal.addEventListener("pointerup", los);
    kal.addEventListener("pointercancel", (e) => { if (s && s.bezig) { s = null; document.body.classList.remove("bezig-slepen"); BH.render(); } else s = null; });
    // Klik met het toetsenbord (Enter/spatie) geeft geen pointer-events
    kal.addEventListener("click", (e) => { const k = e.target.closest(".bles"); if (k && e.detail === 0) openPaneel(k.dataset.les, k); });
    kal.addEventListener("dblclick", (e) => {
      const k = e.target.closest(".bkol"); if (!k || e.target.closest(".bles")) return;
      const r = k.getBoundingClientRect();
      const van = Math.floor((+k.dataset.min + (e.clientY - r.top) / PX) / 15) * 15;
      nieuweLes({ dag: k.dataset.dag, van: RW.fmt(van), tot: RW.fmt(van + 60) });
    });
    kal.addEventListener("keydown", (e) => {
      const k = e.target.closest(".bles"); if (!k || !e.altKey || !e.key.startsWith("Arrow")) return;
      e.preventDefault();
      const l = j.lessen.find((x) => x.id === k.dataset.les);
      let van = RW.toMin(l.van), tot = RW.toMin(l.tot), di = RW.DAGEN.indexOf(l.dag);
      if (e.shiftKey) { if (e.key === "ArrowDown") tot += 15; if (e.key === "ArrowUp") tot = Math.max(van + 15, tot - 15); }
      else {
        if (e.key === "ArrowDown") { van += 15; tot += 15; } if (e.key === "ArrowUp") { van -= 15; tot -= 15; }
        if (e.key === "ArrowRight") di = Math.min(5, di + 1); if (e.key === "ArrowLeft") di = Math.max(0, di - 1);
      }
      wijzig(`${l.vak || "les"} verplaatst`, (jj) => { Object.assign(jj.lessen.find((x) => x.id === l.id), { dag: RW.DAGEN[di], van: RW.fmt(van), tot: RW.fmt(tot) }); });
      BH.toast(`${RW.DAGNAAM[RW.DAGEN[di]]} ${RW.fmt(van)}–${RW.fmt(tot)}`);
    });
  }

  // ---------- nieuwe les ----------
  function nieuweLes(extra) {
    const f = B.filters;
    const basis = {
      domein: f.domeinen.length === 1 ? f.domeinen[0] : (B.laatsteDomein || "muziek"),
      soort: !f.groep ? "individueel" : "groep",
      doelgroep: (f.doelgroepen || []).length === 1 ? f.doelgroepen[0] : "jongeren",
      leerjaren: [...f.leerjaren], loc: f.locaties.length === 1 ? f.locaties[0] : (B.laatsteLoc || "kortrijk"), lkr: f.lkr || ""
    };
    const l = RW.nieuweLes({ ...basis, ...extra });
    wijzig("nieuwe les", (j) => j.lessen.push(l));
    openPaneel(l.id, null);
    return l;
  }

  // ---------- bewerkpaneel ----------
  function openPaneel(id, terug) {
    B.paneelLes = id; B.paneelTerug = terug || B.paneelTerug;
    $$(".bles").forEach((x) => x.classList.toggle("actief", x.dataset.les === id));
    tekenPaneel(true);
  }
  function tekenPaneel(focus) {
    const p = $("#paneel"), j = J();
    const l = j && j.lessen.find((x) => x.id === B.paneelLes);
    if (!l) { BH.sluitPaneel(false); return; }
    const k = document.activeElement && p.contains(document.activeElement) ? document.activeElement.dataset.f : null;
    p.hidden = false; document.body.classList.add("paneel-open");
    const doel = RW.doelgroepVan(l);
    const graden = j.leerplan.graden.filter((g) => g.domein === l.domein && g.doelgroep === doel);
    const ljn = alleLeerjaren(j, [l.domein], [doel]);
    const richtingen = [...new Map(graden.flatMap((g) => g.richtingen).filter((r) => r.id !== "algemeen").map((r) => [r.id, r])).values()];
    const vakken = [...new Set(graden.flatMap((g) => g.richtingen.flatMap((r) => r.onderdelen.filter((o) => o.soort === l.soort).flatMap((o) => o.vakken))))].filter(Boolean);
    const bestaand = [...new Set(j.lessen.filter((x) => x.domein === l.domein && x.soort === l.soort && x.vak).map((x) => x.vak))];
    const lijstVakken = (j.vakken || []).filter((v) => v.domein === l.domein);
    const sugg = [...new Set([...vakken, ...lijstVakken.filter((v) => (v.soort === "groep") === (l.soort === "groep")).map((v) => v.naam), ...bestaand])].sort((a, b) => a.localeCompare(b));
    const instr = [...new Set([...lijstVakken.filter((v) => v.soort !== "groep").map((v) => v.naam), ...j.lessen.filter((x) => x.instrument).map((x) => x.instrument)])].sort((a, b) => a.localeCompare(b));
    // Leerkrachten: eerst wie dit vak of instrument geeft, dan de rest
    const lijstLkr = j.leerkrachten || [];
    const geeft = (t) => (t.vakken || []).some((v) => v.toLowerCase() === String(l.soort === "individueel" ? l.instrument : l.vak).toLowerCase());
    // Wie volgens DKO3 niet op deze locatie werkt, valt weg
    const elders = new Set(lijstLkr.filter((t) => !RW.werktOp(j, t, l.loc)).map((t) => t.naam));
    const passend = lijstLkr.filter((t) => geeft(t) && !elders.has(t.naam) && (!t.domeinen || !t.domeinen.length || t.domeinen.includes(l.domein))).map((t) => t.naam);
    const lkrs = [...new Set([...passend, ...lijstLkr.map((t) => t.naam), ...j.lessen.map((x) => x.lkr)].filter((x) => x && !elders.has(x)))];
    const sel = (naam, opties, waarde) => `<div class="select licht"><select id="p-${naam}" data-veld="${naam}" data-f="p-${naam}">${opties.map(([v, t]) => `<option value="${esc(v)}" ${v === waarde ? "selected" : ""}>${esc(t)}</option>`).join("")}</select>${ic("pijl", "draai")}</div>`;
    const tekst = (naam, label, waarde, extra = "") => `<label for="p-${naam}">${label}</label><input id="p-${naam}" data-veld="${naam}" data-f="p-${naam}" value="${esc(waarde)}" ${extra} autocomplete="off">`;
    const ongeldigeTijd = isNaN(RW.toMin(l.van)) || isNaN(RW.toMin(l.tot)) || RW.toMin(l.tot) <= RW.toMin(l.van);
    p.innerHTML = `<header class="paneelkop"><h2 id="paneel-titel">${esc(l.vak || "Nieuwe les")}</h2><button type="button" class="rond" id="p-sluit" data-f="p-sluit">${ic("kruis")}<span class="sr">Sluiten</span></button></header>
      <form class="paneelform" novalidate>
        <div class="veldrij">
          <div><label for="p-domein">Domein</label>${sel("domein", Object.entries(j.domeinen).map(([k, d]) => [k, d.naam]), l.domein)}</div>
          <div><span class="labelachtig" id="p-soort-l">Soort</span><div class="segment klein" role="radiogroup" aria-labelledby="p-soort-l">
            <button type="button" role="radio" aria-checked="${l.soort === "groep"}" class="${l.soort === "groep" ? "aan" : ""}" data-soort="groep" data-f="p-soort-groep">Groepsles</button>
            <button type="button" role="radio" aria-checked="${l.soort === "individueel"}" class="${l.soort === "individueel" ? "aan" : ""}" data-soort="individueel" data-f="p-soort-indiv">Individueel</button></div></div>
        </div>
        <div><span class="labelachtig" id="p-doel-l">Voor</span><div class="segment klein" role="radiogroup" aria-labelledby="p-doel-l">
          <button type="button" role="radio" aria-checked="${doel === "jongeren"}" class="${doel === "jongeren" ? "aan" : ""}" data-doel="jongeren" data-f="p-doel-j">Kinderen &amp; jongeren</button>
          <button type="button" role="radio" aria-checked="${doel === "volwassenen"}" class="${doel === "volwassenen" ? "aan" : ""}" data-doel="volwassenen" data-f="p-doel-v">Volwassenen</button></div></div>
        <div>${tekst("vak", "Vak", l.vak, 'aria-describedby="p-vak-uitleg"')}
          ${sugg.length ? `<div class="suggesties" id="p-vak-uitleg" data-filter-voor="p-vak"><span>Kies:</span>${sugg.map((v, i) => `<button type="button" class="chip klein ${v === l.vak ? "aan" : ""}" data-vak="${esc(v)}" data-f="p-sug-${esc(v)}" ${i >= 12 ? "hidden" : ""}>${esc(v)}</button>`).join("")}${sugg.length > 12 ? `<span class="zacht meer-tip">typ om te zoeken in ${sugg.length} vakken</span>` : ""}</div>` : `<p class="uitleg" id="p-vak-uitleg">De vaknaam moet overeenkomen met een vak in het leerplan, anders verschijnt de les niet op de publieke site.</p>`}</div>
        ${l.soort === "individueel" ? `<div>${tekst("instrument", "Instrument / zang", l.instrument, 'list="" placeholder="bv. Cello"')}${instr.length ? `<div class="suggesties" data-filter-voor="p-instrument">${instr.map((v, i) => `<button type="button" class="chip klein ${v === l.instrument ? "aan" : ""}" data-instr="${esc(v)}" data-f="p-ins-${esc(v)}" ${i >= 12 ? "hidden" : ""}>${esc(v)}</button>`).join("")}${instr.length > 12 ? `<span class="zacht meer-tip">typ om te zoeken in ${instr.length} instrumenten</span>` : ""}</div>` : ""}</div>`
          : `<div>${tekst("voor", "Enkel voor deze instrumenten <span class='zacht'>(optioneel, met komma's)</span>", (l.voor || []).join(", "), 'placeholder="bv. Viool, Altviool"')}</div>`}
        <div><span class="labelachtig" id="p-lj-l">Leerjaren</span><div class="chips" role="group" aria-labelledby="p-lj-l">${ljn.map((x) => `<button type="button" class="chip klein ${(l.leerjaren || []).includes(x) ? "aan" : ""}" aria-pressed="${(l.leerjaren || []).includes(x)}" data-lj="${esc(x)}" data-f="p-lj-${esc(x)}">${esc(x)}</button>`).join("") || '<span class="uitleg">Voeg eerst leerjaren toe in het leerplan.</span>'}</div></div>
        <div class="veldrij">
          ${richtingen.length ? `<div><label for="p-richting">Richting</label>${sel("richting", [["", "Alle richtingen"], ...richtingen.map((r) => [r.id, r.naam])], l.richting || "")}</div>` : ""}
          <div>${tekst("groep", "Groep", l.groep, 'placeholder="bv. A"')}</div>
          <div>${tekst("reeks", "Reeks", l.reeks, 'aria-describedby="p-reeks-uitleg"')}</div>
        </div>
        <p class="uitleg" id="p-reeks-uitleg"><b>Groep</b> is de letter die leerlingen zien (A, B …). Lessen met hetzelfde vak, dezelfde groep en locatie horen vanzelf samen: MCV groep A op maandag én donderdag kiest een leerling samen. <b>Reeks</b> heb je enkel nodig als lessen samen horen zonder dezelfde groepsletter, of met een ander vak (bv. Dramastudio + Woordstudio).</p>
        <div class="veldrij">
          <div><label for="p-dag">Dag</label>${sel("dag", RW.DAGEN.map((d) => [d, RW.DAGNAAM[d]]), l.dag)}</div>
          <div>${tekst("van", "Van", l.van, 'inputmode="numeric" placeholder="16:00" maxlength="5" class="tijdveld"')}</div>
          <div>${tekst("tot", "Tot", l.tot, 'inputmode="numeric" placeholder="17:00" maxlength="5" class="tijdveld"')}</div>
        </div>
        ${ongeldigeTijd ? `<p class="veldfout" role="alert">${ic("alarm")} Schrijf de uren als 16:00 en zorg dat het einde na het begin valt.</p>` : ""}
        ${l.soort === "individueel" ? `<p class="uitleg">Voor een individuele les is dit de periode waarin de leerkracht lesgeeft. Leerlingen zien het hele blok; het precieze uur spreek je later af.</p>` : ""}
        <div class="veldrij">
          <div><label for="p-loc">Locatie</label>${sel("loc", Object.entries(j.locaties).map(([k, x]) => [k, x.naam]), l.loc)}</div>
          <div>${tekst("lkr", "Leerkracht", l.lkr)}${lkrs.length ? `<div class="suggesties" data-filter-voor="p-lkr">${passend.length ? `<span class="meer-tip-vast">Geeft ${esc(l.soort === "individueel" ? l.instrument : l.vak)} in ${esc(RW.locNaam(j, l.loc))}:</span>` : ""}${lkrs.filter((x) => x !== l.lkr).map((v, i) => `<button type="button" class="chip klein ${passend.includes(v) ? "sterk" : ""}" data-lkr="${esc(v)}" data-f="p-lk-${esc(v)}" ${i >= 8 ? "hidden" : ""}>${esc(v)}</button>`).join("")}${lkrs.length > 8 ? `<span class="zacht meer-tip">typ om te zoeken in ${lkrs.length} leerkrachten</span>` : ""}</div>` : ""}</div>
        </div>
        <fieldset class="bezettingkeuze"><legend>Hoe vol is deze les?</legend>
          ${Object.entries(RW.BEZETTING).map(([k, z]) => `<label class="bkeuze ${l.bezetting === k ? "aan" : ""}"><input type="radio" name="p-bez" value="${k}" ${l.bezetting === k ? "checked" : ""} data-f="p-bez-${k}">${bezettingHtml(k)}</label>`).join("")}
          <p class="uitleg">Volzet sluit de les: ze verschijnt niet meer op de publieke site.</p>
        </fieldset>
        <div><label for="p-notitie">Notitie <span class="zacht">(enkel intern)</span></label><textarea id="p-notitie" data-veld="notitie" data-f="p-notitie" rows="2">${esc(l.notitie)}</textarea></div>
        <div class="paneelacties">
          <button type="button" id="p-dupliceer" data-f="p-dupliceer">${ic("kopie")} Dupliceren</button>
          <button type="button" id="p-verwijder" data-f="p-verwijder" class="gevaar">${ic("vuilbak")} Verwijderen</button>
        </div>
        <div class="paneelvoet">
          <button type="button" id="p-bewaar" data-f="p-bewaar" class="donkereknop">${ic("vink")} ${J().status === "gepubliceerd" && B.modus === "server" ? "Bewaren (meteen publiek)" : "Bewaren en sluiten"}</button>
          <span class="zacht">Ongedaan maken kan altijd</span>
        </div>
      </form>`;
    const vulVakIn = (naam) => {
      const t = (j.leerkrachten || []).find((x) => x.naam === naam);
      if (!t) return null;
      const wat = l.soort === "individueel" ? "instrument" : "vak";
      if (l[wat]) return null;
      const kat = j.vakken || [];
      const mogelijk = (t.vakken || []).filter((v) => { const k = kat.find((y) => y.naam.toLowerCase() === v.toLowerCase()); return !k || (k.domein === l.domein && (k.soort === "groep") === (l.soort === "groep")); });
      return mogelijk.length === 1 ? { wat, waarde: mogelijk[0] } : null;
    };
    const zet = (veld, waarde, label) => {
      const extra = veld === "lkr" ? vulVakIn(waarde) : null;
      if (extra) {
        wijzig(`leerkracht ${waarde}`, (jj) => { const x = jj.lessen.find((y) => y.id === l.id); x.lkr = waarde; x[extra.wat] = extra.waarde; if (extra.wat === "instrument" && !x.vak) x.vak = extra.waarde; });
        toast(`${extra.wat === "vak" ? "Vak" : "Instrument"} ingevuld: ${extra.waarde} (enige dat ${waarde} geeft).`);
        return;
      }
      const naarJpr = (veld === "vak" || veld === "instrument") && RW.isJpr(waarde) && l.richting !== "jpr" && richtingen.some((r) => r.id === "jpr");
      wijzig(label || `${veld} van ${l.vak || "les"}`, (jj) => { const x = jj.lessen.find((y) => y.id === l.id); x[veld] = waarde; if (naarJpr) x.richting = "jpr"; if (veld === "domein") B.laatsteDomein = waarde; if (veld === "loc") B.laatsteLoc = waarde; });
      if (naarJpr) toast("Richting op Jazz-Pop-Rock gezet (de naam eindigt op JPR).");
    };
    $(".paneelform", p).onsubmit = (e) => e.preventDefault();
    $("#p-sluit").onclick = () => BH.sluitPaneel();
    $$("[data-veld]", p).forEach((v) => (v.onchange = () => {
      let w = v.value;
      if (v.dataset.veld === "voor") w = w.split(",").map((x) => x.trim()).filter(Boolean);
      if (v.dataset.veld === "van" || v.dataset.veld === "tot") { const m = w.trim().match(/^(\d{1,2})[:.u]?(\d{2})?$/); if (m) w = RW.fmt(+m[1] * 60 + +(m[2] || 0)); }
      else if (typeof w === "string") w = w.trim();
      zet(v.dataset.veld, w);
    }));
    $$("[data-soort]", p).forEach((b) => (b.onclick = () => zet("soort", b.dataset.soort, "soort les")));
    // Andere doelgroep: leerjaren die daar niet bestaan vallen weg
    $$("[data-doel]", p).forEach((b) => (b.onclick = () => {
      const nieuw = b.dataset.doel; if (nieuw === doel) return;
      const geldig = new Set(j.leerplan.graden.filter((g) => g.domein === l.domein && g.doelgroep === nieuw).flatMap((g) => g.leerjaren));
      wijzig(nieuw === "volwassenen" ? "les voor volwassenen" : "les voor kinderen en jongeren", (jj) => { const x = jj.lessen.find((y) => y.id === l.id); x.doelgroep = nieuw; x.leerjaren = (x.leerjaren || []).filter((lj) => geldig.has(lj)); });
    }));
    // Aanvullen terwijl je typt: de rest van de eerste naam die begint met wat je typt, geselecteerd.
    // Tab of Enter neemt de naam over; verder typen of Backspace overschrijft.
    const aanvullen = (veld, kandidaten) => {
      if (!veld) return;
      let wis = false;
      veld.addEventListener("keydown", (e) => { wis = e.key === "Backspace" || e.key === "Delete"; if (e.key === "Enter") { e.preventDefault(); veld.setSelectionRange(veld.value.length, veld.value.length); veld.dispatchEvent(new Event("change")); } });
      veld.addEventListener("input", () => {
        if (wis || veld.selectionStart !== veld.value.length) return;
        const q = veld.value; if (q.length < 2) return;
        const hit = kandidaten.find((k) => k.toLowerCase().startsWith(q.toLowerCase())) || kandidaten.find((k) => k.toLowerCase().split(/\s+/).some((w) => w.startsWith(q.toLowerCase())));
        if (!hit || hit.toLowerCase() === q.toLowerCase()) return;
        if (hit.toLowerCase().startsWith(q.toLowerCase())) { veld.value = hit; veld.setSelectionRange(q.length, hit.length); }
      });
    };
    // Klikken op een suggestie mag het veld niet eerst laten "afronden" (anders bewaart het de half getypte tekst
    // en verdwijnt de knop onder je muis): focus in het veld houden, de klik vult de keuze in.
    $$(".suggesties .chip", p).forEach((c) => c.addEventListener("mousedown", (e) => e.preventDefault()));
    aanvullen($("#p-vak", p), sugg);
    aanvullen($("#p-instrument", p), instr);
    aanvullen($("#p-lkr", p), lkrs);
    // Suggesties filteren terwijl je typt (hoogstens 12 tegelijk)
    $$("[data-filter-voor]", p).forEach((box) => {
      const veld = $("#" + box.dataset.filterVoor, p); if (!veld) return;
      veld.addEventListener("input", () => {
        const q = veld.value.trim().toLowerCase(); let n = 0;
        const max = box.dataset.filterVoor === "p-lkr" ? 8 : 12;
        // bij aanvullen staat de rest van de naam geselecteerd: filter op wat echt getypt is
        const getypt = veld.selectionStart < veld.value.length ? veld.value.slice(0, veld.selectionStart).toLowerCase() : q;
        $$(".chip", box).forEach((c) => { const t = c.textContent.toLowerCase(); const ok = !getypt || t.includes(getypt) || t.split(/\s+/).some((w) => w.startsWith(getypt)); c.hidden = !ok || n >= max; if (ok) n++; });
        const tip = $(".meer-tip", box); if (tip) tip.hidden = !!q;
      });
    });
    // Bij een klik op een suggestie: het veld zelf niet meer laten bewaren (anders wint de half getypte tekst)
    const kies = (veldId, veld, waarde) => { const v = $("#" + veldId, p); if (v) { v.onchange = null; v.value = waarde; } zet(veld, waarde); };
    $$("[data-vak]", p).forEach((b) => (b.onclick = () => kies("p-vak", "vak", b.dataset.vak)));
    $$("[data-instr]", p).forEach((b) => (b.onclick = () => kies("p-instrument", "instrument", b.dataset.instr)));
    $$("[data-lkr]", p).forEach((b) => (b.onclick = () => kies("p-lkr", "lkr", b.dataset.lkr)));
    $$("[data-lj]", p).forEach((b) => (b.onclick = () => {
      const x = b.dataset.lj, lj = new Set(l.leerjaren || []);
      lj.has(x) ? lj.delete(x) : lj.add(x);
      zet("leerjaren", [...lj].sort((a, c) => a.localeCompare(c, "nl", { numeric: true })), "leerjaren");
    }));
    $$('input[name="p-bez"]', p).forEach((r) => (r.onchange = () => zet("bezetting", r.value, "bezetting")));
    $("#p-bewaar").onclick = () => {
      // Een veld dat nog open staat eerst afronden, dan meteen bewaren en sluiten
      if (document.activeElement && p.contains(document.activeElement) && document.activeElement.matches("input, textarea, select")) document.activeElement.blur();
      setTimeout(async () => {
        if (J().status === "gepubliceerd" && B.modus === "server" && B.vuil && !confirm("Dit schooljaar is publiek. Je wijzigingen zijn meteen zichtbaar voor iedereen. Bewaren?")) return;
        if (B.vuil) await BH.bewaar();
        BH.sluitPaneel();
        toast(B.fout ? "Niet bewaard: " + B.fout : `${l.vak || "Les"} bewaard.`);
      }, 0);
    };
    $("#p-dupliceer").onclick = () => {
      const kopie = { ...JSON.parse(JSON.stringify(l)), id: RW.uid() };
      wijzig("les gedupliceerd", (jj) => jj.lessen.push(kopie));
      openPaneel(kopie.id, null); toast("Kopie gemaakt. Pas ze aan of sleep ze naar een andere plek.");
    };
    $("#p-verwijder").onclick = () => {
      wijzig(`${l.vak || "les"} verwijderd`, (jj) => { jj.lessen = jj.lessen.filter((x) => x.id !== l.id); });
      BH.sluitPaneel(false); toast("Les verwijderd. Ongedaan maken kan met Ctrl/Cmd+Z.");
      $("#hoofd").focus();
    };
    BH.geenSpelling(p);
    if (k) { const el = p.querySelector(`[data-f="${CSS.escape(k)}"]`); if (el) el.focus(); }
    else if (focus) $("#p-vak").focus();
  }
  BH.naRender = () => { if (B.paneelLes) tekenPaneel(false); };

  Object.assign(BH, { KLEUR, filterLes, filterHtml, bindFilters, filterSamenvatting, alleLeerjaren, openPaneel, nieuweLes, printLijst });
  BH.weergaven.weekrooster = weekrooster;
})();
