/*
  Roosterwijzer – beheer: lessentabel, leerplan en locaties
*/
(function () {
  "use strict";
  const RW = window.RW, BH = window.BH;
  const { B, J, $, $$, esc, ic, bezettingHtml, wijzig, toast } = BH;

  // ---------- lessen als tabel ----------
  const KOLOMMEN = [
    { v: "domein", t: "Domein", k: "kol-kort" }, { v: "soort", t: "Soort", k: "kol-kort" }, { v: "vak", t: "Vak", k: "kol-tekst" },
    { v: "instrument", t: "Instrument", k: "kol-mid" }, { v: "leerjaren", t: "Leerjaren", k: "kol-mid" }, { v: "groep", t: "Groep", k: "kol-smal" },
    { v: "reeks", t: "Reeks", k: "kol-smal" }, { v: "dag", t: "Dag", k: "kol-smal" }, { v: "van", t: "Van", k: "kol-smal" }, { v: "tot", t: "Tot", k: "kol-smal" },
    { v: "loc", t: "Locatie", k: "kol-mid" }, { v: "lkr", t: "Leerkracht", k: "kol-tekst" }, { v: "bezetting", t: "Bezetting", k: "kol-mid" }
  ];
  function sorteer(lessen) {
    const s = B.sorteer || { v: "dag", r: 1 };
    const w = (l) => s.v === "dag" ? RW.DAGEN.indexOf(l.dag) * 2000 + (RW.toMin(l.van) || 0) : s.v === "van" || s.v === "tot" ? RW.toMin(l[s.v]) || 0 : s.v === "leerjaren" ? (l.leerjaren || []).join(",") : s.v === "bezetting" ? RW.BEZETTING[l.bezetting]?.niveau || 0 : String(l[s.v] || "").toLowerCase();
    return [...lessen].sort((a, b) => { const x = w(a), y = w(b); return (x < y ? -1 : x > y ? 1 : 0) * s.r; });
  }
  function lessenTabel(el) {
    const j = J();
    const lessen = sorteer(j.lessen.filter((l) => BH.filterLes(l)));
    const s = B.sorteer || { v: "dag", r: 1 };
    const opt = (lijst, w) => lijst.map(([v, t]) => `<option value="${esc(v)}" ${v === w ? "selected" : ""}>${esc(t)}</option>`).join("");
    const cel = (l, k) => {
      const id = `t-${l.id}-${k.v}`, lab = `${k.t} van ${l.vak || "les"} ${l.dag} ${l.van}`;
      const sel = (lijst) => `<select data-id="${l.id}" data-v="${k.v}" data-f="${id}" aria-label="${esc(lab)}">${opt(lijst, l[k.v])}</select>`;
      switch (k.v) {
        case "domein": return sel(Object.entries(j.domeinen).map(([x, d]) => [x, d.naam]));
        case "soort": return sel([["groep", "Groep"], ["individueel", "Individueel"]]);
        case "dag": return sel(RW.DAGEN.map((d) => [d, RW.DAGNAAM[d].slice(0, 2)]));
        case "loc": return sel(Object.entries(j.locaties).map(([x, d]) => [x, d.naam]));
        case "bezetting": return `<span class="celbez">${bezettingHtml(l.bezetting, false)}${sel(Object.entries(RW.BEZETTING).map(([x, d]) => [x, d.naam]))}</span>`;
        case "leerjaren": return `<input data-id="${l.id}" data-v="leerjaren" data-f="${id}" aria-label="${esc(lab)}" value="${esc((l.leerjaren || []).join(", "))}">`;
        case "instrument": return l.soort === "individueel" ? `<input data-id="${l.id}" data-v="instrument" data-f="${id}" aria-label="${esc(lab)}" value="${esc(l.instrument)}">` : `<span class="zacht">–</span>`;
        default: return `<input data-id="${l.id}" data-v="${k.v}" data-f="${id}" aria-label="${esc(lab)}" value="${esc(l[k.v])}" ${k.v === "van" || k.v === "tot" ? 'inputmode="numeric" maxlength="5"' : ""}>`;
      }
    };
    const fouten = new Set(BH.analyse(j).filter((p) => p.ernst === "fout").flatMap((p) => p.lessen || []));
    el.innerHTML = `<header class="bkop"><div><h2>Lessen</h2><p>Alle lessen van ${esc(j.naam)} in één tabel. Pas een veld aan en druk Enter of Tab; elke wijziging kan je ongedaan maken.</p></div>
      <div class="acties"><button type="button" id="t-nieuw" class="donker" data-f="t-nieuw">${ic("plus")} Nieuwe les</button><button type="button" id="t-print" data-f="t-print">${ic("print")} Afdrukken / PDF</button></div></header>
      ${BH.filterHtml(j)}
      <p class="resultaat" aria-live="polite"><b>${lessen.length}</b> van ${j.lessen.length} lessen · ${esc(BH.filterSamenvatting(j))}</p>
      ${lessen.length ? `<div class="tabelwrap"><table class="data lessentabel">
        <caption class="sr">Lessen, ${lessen.length} rijen</caption>
        <colgroup><col class="kol-actie">${KOLOMMEN.map((k) => `<col class="${k.k}">`).join("")}<col class="kol-actie2"></colgroup>
        <thead><tr><th scope="col"><span class="sr">Openen</span></th>${KOLOMMEN.map((k) => `<th scope="col" aria-sort="${s.v === k.v ? (s.r > 0 ? "ascending" : "descending") : "none"}"><button type="button" class="sorteer" data-sorteer="${k.v}" data-f="s-${k.v}">${k.t}${s.v === k.v ? (s.r > 0 ? " ▲" : " ▼") : ""}</button></th>`).join("")}<th scope="col"><span class="sr">Acties</span></th></tr></thead>
        <tbody>${lessen.map((l) => `<tr class="${fouten.has(l.id) ? "metfout" : ""}">
          <td class="midden">${fouten.has(l.id)
            ? `<button type="button" class="ikoon fout" data-open="${l.id}" data-f="o-${l.id}" title="Deze les heeft een probleem. Openen om na te kijken.">${ic("alarm")}<span class="sr">Probleem, openen: ${esc(l.vak || "les zonder vak")}</span></button>`
            : `<button type="button" class="ikoon" data-open="${l.id}" data-f="o-${l.id}" title="Openen in het paneel">${ic("oog")}<span class="sr">Openen: ${esc(l.vak || "les zonder vak")}</span></button>`}</td>
          ${KOLOMMEN.map((k) => `<td class="veld-${k.v}">${cel(l, k)}</td>`).join("")}
          <td class="rijacties"><button type="button" class="ikoon" data-kopie="${l.id}" data-f="k-${l.id}" title="Dupliceren">${ic("kopie")}<span class="sr">Dupliceren: ${esc(l.vak)}</span></button><button type="button" class="ikoon" data-weg="${l.id}" data-f="w-${l.id}" title="Verwijderen">${ic("vuilbak")}<span class="sr">Verwijderen: ${esc(l.vak)}</span></button></td>
        </tr>`).join("")}</tbody></table></div>` : `<div class="leegstaat">${ic("lijst", "groot")}<div><b>${j.lessen.length ? "Geen lessen met deze filters" : "Nog geen lessen"}</b><p>${j.lessen.length ? "Wis een paar filters." : "Begin met een eerste les. Elke les maak je zelf aan."}</p></div></div>`}`;
    BH.bindFilters(el, j);
    $("#t-nieuw").onclick = () => BH.nieuweLes({});
    $("#t-print").onclick = () => BH.afdrukken("Lessen", BH.printLijst(lessen, j));
    $$("[data-sorteer]", el).forEach((b) => (b.onclick = () => { const v = b.dataset.sorteer; B.sorteer = { v, r: s.v === v ? -s.r : 1 }; BH.render(); }));
    $$("[data-id]", el).forEach((v) => (v.onchange = () => {
      const l = j.lessen.find((x) => x.id === v.dataset.id);
      let w = v.value.trim();
      if (v.dataset.v === "leerjaren") w = w.split(/[,;\s]+/).map((x) => x.trim()).filter(Boolean);
      if (v.dataset.v === "van" || v.dataset.v === "tot") { const m = w.match(/^(\d{1,2})[:.u]?(\d{2})?$/); if (m) w = RW.fmt(+m[1] * 60 + +(m[2] || 0)); }
      wijzig(`${v.dataset.v} van ${l.vak || "les"}`, (jj) => { jj.lessen.find((x) => x.id === l.id)[v.dataset.v] = w; });
    }));
    $$("[data-open]", el).forEach((b) => (b.onclick = () => BH.openPaneel(b.dataset.open, b)));
    $$("[data-kopie]", el).forEach((b) => (b.onclick = () => { const l = j.lessen.find((x) => x.id === b.dataset.kopie); const k = { ...JSON.parse(JSON.stringify(l)), id: RW.uid() }; wijzig("les gedupliceerd", (jj) => jj.lessen.push(k)); toast("Kopie gemaakt."); }));
    $$("[data-weg]", el).forEach((b) => (b.onclick = () => { const l = j.lessen.find((x) => x.id === b.dataset.weg); wijzig(`${l.vak || "les"} verwijderd`, (jj) => { jj.lessen = jj.lessen.filter((x) => x.id !== l.id); }); toast("Les verwijderd. Ongedaan maken kan."); $("#t-nieuw").focus(); }));
  }

  // ---------- leerplan ----------
  function leerplan(el) {
    const j = J();
    const dom = B.lpDomein || "muziek";
    const doel = B.lpDoel || "jongeren";
    const graden = j.leerplan.graden.filter((g) => g.domein === dom && g.doelgroep === doel).sort((a, b) => a.graad - b.graad);
    const veld = (pad, waarde, label, extra = "") => `<label class="lpveld"><span>${label}</span><input data-lp="${pad}" data-f="lp-${pad}" value="${esc(waarde)}" ${extra}></label>`;
    const tel = (g, r, o) => j.lessen.filter((l) => g.leerjaren.some((x) => (l.leerjaren || []).includes(x)) && RW.lesPast(l, o, { domein: g.domein, lj: (l.leerjaren || []).find((x) => g.leerjaren.includes(x)), richting: r.id, ookVolzet: true })).length;
    el.innerHTML = `<header class="bkop"><div><h2>Leerplan</h2><p>Wat een leerling per graad volgt. De publieke site zoekt per onderdeel de lessen met hetzelfde domein, een vak uit de lijst en het juiste leerjaar. Dit is een voorbeeld: pas het aan naar het echte leerplan.</p></div>
      <div class="acties"><button type="button" id="lp-nieuw" class="donker" data-f="lp-nieuw">${ic("plus")} Graad toevoegen</button></div></header>
      <div class="balkje">
        <div class="segment" role="group" aria-label="Domein">${Object.entries(j.domeinen).map(([k, d]) => `<button type="button" class="${k === dom ? "aan" : ""}" aria-pressed="${k === dom}" data-lpdom="${k}" data-f="lpd-${k}">${esc(d.naam)}</button>`).join("")}</div>
        <div class="segment" role="group" aria-label="Doelgroep">${[["jongeren", "Kinderen & jongeren"], ["volwassenen", "Volwassenen"]].map(([k, t]) => `<button type="button" class="${k === doel ? "aan" : ""}" aria-pressed="${k === doel}" data-lpdoel="${k}" data-f="lpg-${k}">${t}</button>`).join("")}</div>
      </div>
      ${graden.length ? graden.map((g) => `<section class="lpgraad" aria-labelledby="lpt-${g.id}">
        <header><h3 id="lpt-${g.id}">${esc(g.naam)}</h3><button type="button" class="tekstknop gevaar" data-lpweg="${g.id}" data-f="lpw-${g.id}">${ic("vuilbak")} Graad verwijderen</button></header>
        <div class="lprij">${veld(`${g.id}|naam`, g.naam, "Naam")}${veld(`${g.id}|graad`, g.graad, "Graad (getal)", 'inputmode="numeric" class="smal"')}${veld(`${g.id}|leerjaren`, g.leerjaren.join(", "), "Leerjaren", 'placeholder="2.1, 2.2, 2.3"')}</div>
        <div class="lprij">${veld(`${g.id}|info`, g.info, "Uitleg voor leerlingen", 'class="breed"')}</div>
        ${g.richtingen.map((r) => `<div class="lprichting">
          <div class="lprij">${veld(`${g.id}|${r.id}|naam`, r.naam, "Richting")}${g.richtingen.length > 1 ? `<button type="button" class="tekstknop" data-rweg="${g.id}|${r.id}" data-f="rw-${g.id}-${r.id}">${ic("kruis")} Richting weg</button>` : ""}</div>
          <div class="lptabelwrap"><table class="data lptabel"><caption class="sr">Onderdelen van ${esc(g.naam)} ${esc(r.naam)}</caption>
            <thead><tr><th scope="col">Onderdeel</th><th scope="col">Soort</th><th scope="col">Vakken (lesnamen, met komma's)</th><th scope="col">Duur (min)</th><th scope="col">Optioneel</th><th scope="col">Lessen</th><th scope="col"><span class="sr">Acties</span></th></tr></thead>
            <tbody>${r.onderdelen.map((o) => { const p = `${g.id}|${r.id}|${o.id}`; const n = tel(g, r, o); return `<tr>
              <td><input data-lp="${p}|label" data-f="lp-${p}|label" value="${esc(o.label)}" aria-label="Naam onderdeel"></td>
              <td><select data-lp="${p}|soort" data-f="lp-${p}|soort" aria-label="Soort ${esc(o.label)}"><option value="groep" ${o.soort === "groep" ? "selected" : ""}>Groepsles</option><option value="individueel" ${o.soort === "individueel" ? "selected" : ""}>Individueel</option></select></td>
              <td><input data-lp="${p}|vakken" data-f="lp-${p}|vakken" value="${esc(o.vakken.join(", "))}" aria-label="Vakken ${esc(o.label)}" placeholder="${o.soort === "individueel" ? "leeg = alle instrumenten" : "bv. MCV"}"></td>
              <td><input data-lp="${p}|duur" data-f="lp-${p}|duur" value="${o.duur}" inputmode="numeric" aria-label="Duur ${esc(o.label)}" class="smal"></td>
              <td class="midden"><input type="checkbox" data-lp="${p}|optioneel" data-f="lp-${p}|optioneel" ${o.optioneel ? "checked" : ""} aria-label="${esc(o.label)} is optioneel"></td>
              <td class="midden"><span class="${n ? "" : "zacht"}">${n}</span></td>
              <td class="midden"><button type="button" class="ikoon" data-oweg="${p}" data-f="ow-${p}" title="Onderdeel verwijderen">${ic("vuilbak")}<span class="sr">${esc(o.label)} verwijderen</span></button></td></tr>`; }).join("")}</tbody></table></div>
          <button type="button" class="tekstknop" data-onieuw="${g.id}|${r.id}" data-f="on-${g.id}-${r.id}">${ic("plus")} Onderdeel toevoegen</button>
        </div>`).join("")}
        <button type="button" class="tekstknop" data-rnieuw="${g.id}" data-f="rn-${g.id}">${ic("plus")} Richting toevoegen</button>
      </section>`).join("") : `<div class="leegstaat">${ic("boek", "groot")}<div><b>Nog geen graden</b><p>Voeg een graad toe voor ${esc(j.domeinen[dom].naam.toLowerCase())}.</p></div></div>`}`;
    $$("[data-lpdom]", el).forEach((b) => (b.onclick = () => { B.lpDomein = b.dataset.lpdom; BH.render(); }));
    $$("[data-lpdoel]", el).forEach((b) => (b.onclick = () => { B.lpDoel = b.dataset.lpdoel; BH.render(); }));
    const zoek = (jj, pad) => { const [gi, ri, oi] = pad.split("|"); const g = jj.leerplan.graden.find((x) => x.id === gi); const r = ri && g.richtingen.find((x) => x.id === ri); const o = oi && r.onderdelen.find((x) => x.id === oi); return { g, r, o }; };
    $$("[data-lp]", el).forEach((v) => (v.onchange = () => {
      const delen = v.dataset.lp.split("|"), sleutel = delen.pop(), pad = delen.join("|");
      let w = v.type === "checkbox" ? v.checked : v.value.trim();
      if (sleutel === "leerjaren" || sleutel === "vakken") w = w.split(",").map((x) => x.trim()).filter(Boolean);
      if (sleutel === "graad" || sleutel === "duur") w = Math.max(sleutel === "duur" ? 15 : 1, parseInt(w, 10) || 0);
      wijzig(`leerplan: ${sleutel}`, (jj) => { const { g, r, o } = zoek(jj, pad); (o || r || g)[sleutel] = w; });
    }));
    $("#lp-nieuw").onclick = () => {
      const n = Math.max(0, ...graden.map((g) => g.graad)) + 1;
      wijzig("graad toegevoegd", (jj) => jj.leerplan.graden.push({ id: dom[0] + doel[0] + RW.uid(), doelgroep: doel, domein: dom, graad: n, naam: `Graad ${n}`, leerjaren: [`${n}.1`], info: "", richtingen: [{ id: "algemeen", naam: jj.domeinen[dom].naam, onderdelen: [{ id: RW.uid(), label: "Nieuw onderdeel", soort: "groep", vakken: [], duur: 60, optioneel: false }] }] }));
    };
    $$("[data-lpweg]", el).forEach((b) => (b.onclick = () => wijzig("graad verwijderd", (jj) => { jj.leerplan.graden = jj.leerplan.graden.filter((g) => g.id !== b.dataset.lpweg); })));
    $$("[data-rnieuw]", el).forEach((b) => (b.onclick = () => wijzig("richting toegevoegd", (jj) => zoek(jj, b.dataset.rnieuw).g.richtingen.push({ id: "r" + RW.uid(), naam: "Nieuwe richting", onderdelen: [] }))));
    $$("[data-rweg]", el).forEach((b) => (b.onclick = () => wijzig("richting verwijderd", (jj) => { const { g, r } = zoek(jj, b.dataset.rweg); g.richtingen = g.richtingen.filter((x) => x !== r); })));
    $$("[data-onieuw]", el).forEach((b) => (b.onclick = () => wijzig("onderdeel toegevoegd", (jj) => zoek(jj, b.dataset.onieuw).r.onderdelen.push({ id: RW.uid(), label: "Nieuw onderdeel", soort: "groep", vakken: [], duur: 60, optioneel: false }))));
    $$("[data-oweg]", el).forEach((b) => (b.onclick = () => wijzig("onderdeel verwijderd", (jj) => { const { r, o } = zoek(jj, b.dataset.oweg); r.onderdelen = r.onderdelen.filter((x) => x !== o); })));
  }

  // ---------- locaties ----------
  function locaties(el) {
    const j = J();
    const ids = Object.keys(j.locaties);
    const paren = []; for (let a = 0; a < ids.length; a++) for (let b = a + 1; b < ids.length; b++) paren.push([ids[a], ids[b]]);
    const gebruik = (id) => j.lessen.filter((l) => l.loc === id).length;
    el.innerHTML = `<header class="bkop"><div><h2>Locaties</h2><p>Lesplaatsen en de reistijd ertussen. De planner laat genoeg tijd tussen twee lessen op verschillende plaatsen.</p></div>
      <div class="acties"><button type="button" id="loc-nieuw" class="donker" data-f="loc-nieuw">${ic("plus")} Locatie toevoegen</button></div></header>
      <ul class="loclijst">${ids.map((id) => `<li><input data-locnaam="${id}" data-f="ln-${id}" value="${esc(j.locaties[id].naam)}" aria-label="Naam locatie"><span class="zacht">${gebruik(id)} lessen</span>
        <button type="button" class="ikoon" data-locweg="${id}" data-f="lw-${id}" ${gebruik(id) ? "disabled" : ""} title="${gebruik(id) ? "Er staan nog lessen op deze locatie" : "Verwijderen"}">${ic("vuilbak")}<span class="sr">${esc(j.locaties[id].naam)} verwijderen</span></button></li>`).join("")}</ul>
      <h3 class="tussenkop">Reistijden</h3>
      <p class="uitleg"><label for="loc-std">Reistijd als er niets ingevuld is</label> <input id="loc-std" class="smal" inputmode="numeric" value="${j.standaardReistijd}" data-f="loc-std"> minuten</p>
      <ul class="reislijst">${paren.map(([a, b]) => { const k = j.reistijd[a + "-" + b] !== undefined ? a + "-" + b : b + "-" + a; const w = j.reistijd[k]; return `<li><span>${esc(j.locaties[a].naam)} ⇄ ${esc(j.locaties[b].naam)}</span><input data-reis="${a}-${b}" data-f="r-${a}-${b}" value="${w ?? ""}" placeholder="${j.standaardReistijd}" inputmode="numeric" class="smal" aria-label="Reistijd ${esc(j.locaties[a].naam)} – ${esc(j.locaties[b].naam)} in minuten"><span class="zacht">min</span></li>`; }).join("")}</ul>`;
    $("#loc-nieuw").onclick = () => wijzig("locatie toegevoegd", (jj) => { jj.locaties["loc" + RW.uid()] = { naam: "Nieuwe locatie" }; });
    $$("[data-locnaam]", el).forEach((v) => (v.onchange = () => wijzig("naam locatie", (jj) => { jj.locaties[v.dataset.locnaam].naam = v.value.trim() || "Locatie"; })));
    $$("[data-locweg]", el).forEach((b) => (b.onclick = () => wijzig("locatie verwijderd", (jj) => { delete jj.locaties[b.dataset.locweg]; })));
    $("#loc-std").onchange = (e) => wijzig("standaardreistijd", (jj) => { jj.standaardReistijd = Math.max(0, parseInt(e.target.value, 10) || 0); });
    $$("[data-reis]", el).forEach((v) => (v.onchange = () => wijzig("reistijd", (jj) => {
      const [a, b] = v.dataset.reis.split("-"); delete jj.reistijd[b + "-" + a];
      if (v.value.trim() === "") delete jj.reistijd[a + "-" + b]; else jj.reistijd[a + "-" + b] = Math.max(0, parseInt(v.value, 10) || 0);
    })));
  }


  // ---------- leerkrachten ----------
  function leerkrachten(el) {
    const j = J();
    if (!j.leerkrachten) j.leerkrachten = [];
    const lijst = [...j.leerkrachten].sort((a, b) => a.naam.localeCompare(b.naam));
    const lessenVan = (n) => j.lessen.filter((l) => l.lkr && l.lkr === n);
    const uren = (ls) => ls.reduce((s, l) => s + Math.max(0, (RW.toMin(l.tot) - RW.toMin(l.van)) || 0), 0);
    const fmtUren = (m) => (m / 60).toLocaleString("nl-BE", { maximumFractionDigits: 2 }) + " u";
    const onbekend = [...new Set(j.lessen.map((l) => l.lkr).filter((n) => n && !j.leerkrachten.some((t) => t.naam === n)))];
    const sugg = [...new Set([...j.leerplan.graden.flatMap((g) => g.richtingen.flatMap((r) => r.onderdelen.flatMap((o) => o.vakken))), ...j.lessen.map((l) => l.instrument), ...j.lessen.map((l) => l.vak)].filter(Boolean))].sort((a, b) => a.localeCompare(b));
    el.innerHTML = `<header class="bkop"><div><h2>Leerkrachten</h2><p>Wie lesgeeft en wat. Bij een les stelt het bewerkpaneel dan eerst de leerkrachten voor die dat vak of instrument geven.</p></div>
      <div class="acties"><button type="button" id="lk-nieuw" class="donker" data-f="lk-nieuw">${ic("plus")} Leerkracht toevoegen</button>${onbekend.length ? `<button type="button" id="lk-uitlessen" data-f="lk-uitlessen">${ic("download")} ${onbekend.length} uit de lessen overnemen</button>` : ""}<button type="button" id="lk-print" data-f="lk-print">${ic("print")} Afdrukken / PDF</button></div></header>
      ${lijst.length ? `<div class="tabelwrap"><table class="data lktabel"><caption class="sr">Leerkrachten</caption>
        <colgroup><col class="kol-naam"><col class="kol-dom"><col class="kol-vak"><col class="kol-mail"><col class="kol-info"><col class="kol-act"></colgroup>
        <thead><tr><th scope="col">Naam</th><th scope="col">Domeinen</th><th scope="col">Geeft les in (met komma's)</th><th scope="col">E-mail (enkel intern)</th><th scope="col">Lessen</th><th scope="col"><span class="sr">Acties</span></th></tr></thead>
        <tbody>${lijst.map((t) => { const ls = lessenVan(t.naam); const locs = [...new Set(ls.map((l) => RW.locNaam(j, l.loc)))]; return `<tr>
          <td><input data-lk="${t.id}" data-v="naam" data-f="lk-${t.id}-naam" value="${esc(t.naam)}" aria-label="Naam"></td>
          <td class="tekst"><span class="minichips">${Object.entries(j.domeinen).map(([d, x]) => `<button type="button" class="chip klein ${(t.domeinen || []).includes(d) ? "aan" : ""}" aria-pressed="${(t.domeinen || []).includes(d)}" data-lkdom="${t.id}|${d}" data-f="lkd-${t.id}-${d}">${esc(x.naam)}</button>`).join("")}</span></td>
          <td><input data-lk="${t.id}" data-v="vakken" data-f="lk-${t.id}-vakken" value="${esc((t.vakken || []).join(", "))}" placeholder="bv. Cello, MCV" aria-label="Vakken en instrumenten van ${esc(t.naam)}" list="lk-vakken"></td>
          <td><input data-lk="${t.id}" data-v="email" data-f="lk-${t.id}-email" value="${esc(t.email || "")}" type="email" aria-label="E-mail van ${esc(t.naam)}"></td>
          <td class="tekst"><span>${ls.length ? `${ls.length} ${ls.length === 1 ? "les" : "lessen"} · ${fmtUren(uren(ls))}<small class="zacht"> · ${esc(locs.join(", "))}</small>` : '<span class="zacht">geen</span>'}</span></td>
          <td class="midden rijacties"><button type="button" class="ikoon" data-lkweek="${esc(t.naam)}" data-f="lkw-${t.id}" title="Weekrooster van ${esc(t.naam)}">${ic("kalender")}<span class="sr">Weekrooster van ${esc(t.naam)}</span></button><button type="button" class="ikoon" data-lkweg="${t.id}" data-f="lkx-${t.id}" title="Verwijderen">${ic("vuilbak")}<span class="sr">${esc(t.naam)} verwijderen</span></button></td>
        </tr>`; }).join("")}</tbody></table></div>
        <p class="uitleg">De e-mailadressen komen niet op de publieke site. Lessen en uren tellen het hele blok, ook bij individuele lessen.</p>`
      : `<div class="leegstaat">${ic("persoon", "groot")}<div><b>Nog geen leerkrachten</b><p>Voeg leerkrachten toe${onbekend.length ? `, of neem de ${onbekend.length} namen over die al in de lessen staan` : ""}.</p></div></div>`}`;
    $("#lk-nieuw").onclick = () => { const t = { id: RW.uid(), naam: "Nieuwe leerkracht", email: "", domeinen: [], vakken: [] }; wijzig("leerkracht toegevoegd", (jj) => { (jj.leerkrachten = jj.leerkrachten || []).push(t); }); const v = document.querySelector(`[data-f="lk-${t.id}-naam"]`); if (v) { v.focus(); v.select(); } };
    const ul = $("#lk-uitlessen");
    if (ul) ul.onclick = () => wijzig(`${onbekend.length} leerkrachten overgenomen`, (jj) => {
      jj.leerkrachten = jj.leerkrachten || [];
      for (const n of onbekend) {
        const ls = jj.lessen.filter((l) => l.lkr === n);
        jj.leerkrachten.push({ id: RW.uid(), naam: n, email: "", domeinen: [...new Set(ls.map((l) => l.domein))], vakken: [...new Set(ls.map((l) => l.soort === "individueel" ? l.instrument : l.vak).filter(Boolean))] });
      }
    });
    $("#lk-print").onclick = () => BH.afdrukken("Leerkrachten", `<table><thead><tr><th>Naam</th><th>Domeinen</th><th>Geeft les in</th><th>Lessen</th></tr></thead><tbody>${lijst.map((t) => { const ls = lessenVan(t.naam); return `<tr><td><b>${esc(t.naam)}</b></td><td>${esc((t.domeinen || []).map((d) => j.domeinen[d]?.naam).join(", "))}</td><td>${esc((t.vakken || []).join(", "))}</td><td>${ls.length} ${ls.length === 1 ? "les" : "lessen"} · ${fmtUren(uren(ls))}</td></tr>`; }).join("")}</tbody></table>`);
    $$("[data-lk]", el).forEach((v) => (v.onchange = () => {
      const id = v.dataset.lk, veld = v.dataset.v, oud = j.leerkrachten.find((x) => x.id === id);
      let w = v.value.trim();
      if (veld === "vakken") w = w.split(",").map((x) => x.trim()).filter(Boolean);
      if (veld === "naam") {
        if (!w) { v.value = oud.naam; return; }
        if (j.leerkrachten.some((x) => x.id !== id && x.naam === w)) { toast("Er is al een leerkracht met die naam."); v.value = oud.naam; return; }
        const n = j.lessen.filter((l) => l.lkr === oud.naam).length;
        // Hernoemen past ook de lessen aan, zodat de koppeling blijft
        return wijzig(`naam ${oud.naam} → ${w}`, (jj) => { jj.leerkrachten.find((x) => x.id === id).naam = w; jj.lessen.forEach((l) => { if (l.lkr === oud.naam) l.lkr = w; }); }), n && toast(`Ook aangepast in ${n} ${n === 1 ? "les" : "lessen"}.`);
      }
      wijzig(`${veld} van ${oud.naam}`, (jj) => { jj.leerkrachten.find((x) => x.id === id)[veld] = w; });
    }));
    $$("[data-lkdom]", el).forEach((b) => (b.onclick = () => {
      const [id, d] = b.dataset.lkdom.split("|");
      wijzig("domeinen leerkracht", (jj) => { const t = jj.leerkrachten.find((x) => x.id === id); const s = new Set(t.domeinen || []); s.has(d) ? s.delete(d) : s.add(d); t.domeinen = [...s]; });
    }));
    $$("[data-lkweek]", el).forEach((b) => (b.onclick = () => { Object.assign(B.filters, { domeinen: [], leerjaren: [], locaties: [], groep: true, individueel: true, lkr: b.dataset.lkweek, zoek: "" }); B.weergave = "weekrooster"; BH.render(); }));
    $$("[data-lkweg]", el).forEach((b) => (b.onclick = () => {
      const t = j.leerkrachten.find((x) => x.id === b.dataset.lkweg), n = lessenVan(t.naam).length;
      wijzig(`${t.naam} verwijderd`, (jj) => { jj.leerkrachten = jj.leerkrachten.filter((x) => x.id !== t.id); });
      toast(n ? `${t.naam} verwijderd uit de lijst. De ${n} lessen houden de naam; ongedaan maken kan.` : `${t.naam} verwijderd.`);
    }));
    // suggesties voor "geeft les in" (datalist wordt niet getoond in Safari, maar typen werkt altijd)
    if (!$("#lk-vakken")) { const dl = document.createElement("datalist"); dl.id = "lk-vakken"; document.body.appendChild(dl); }
    $("#lk-vakken").innerHTML = sugg.map((v) => `<option value="${esc(v)}">`).join("");
  }

  Object.assign(BH.weergaven, { lessen: lessenTabel, leerplan, locaties, leerkrachten });
})();
