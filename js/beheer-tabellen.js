/*
  Roosterwijzer – beheer: lessentabel, leerplan en locaties
*/
(function () {
  "use strict";
  const RW = window.RW, BH = window.BH;
  const { B, J, $, $$, esc, ic, bezettingHtml, wijzig, toast } = BH;

  // ---------- lessen als tabel ----------
  const KOLOMMEN = [
    { v: "domein", t: "Domein", k: "kol-kort" }, { v: "soort", t: "Soort", k: "kol-kort" }, { v: "doelgroep", t: "Voor", k: "kol-kort" }, { v: "vak", t: "Vak", k: "kol-tekst" },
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
        case "doelgroep": return `<select data-id="${l.id}" data-v="doelgroep" data-f="${id}" aria-label="${esc(lab)}">${opt([["jongeren", "Jongeren"], ["volwassenen", "Volwassenen"]], RW.doelgroepVan(l))}</select>`;
        case "dag": return sel(RW.DAGEN.map((d) => [d, RW.DAGNAAM[d].slice(0, 2)]));
        case "loc": return sel(Object.entries(j.locaties).map(([x, d]) => [x, d.naam]));
        // Leerkracht: keuzelijst die pas bij openen gevuld wordt (anders honderden opties per rij)
        case "lkr": return `<select class="lkrkeuze" data-id="${l.id}" data-v="lkr" data-f="${id}" aria-label="${esc(lab)}"><option value="${esc(l.lkr || "")}" selected>${esc(l.lkr || "— geen —")}</option></select>`;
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
      const naarJpr = (v.dataset.v === "vak" || v.dataset.v === "instrument") && RW.isJpr(w) && l.richting !== "jpr" && j.leerplan.graden.some((g) => g.domein === l.domein && g.richtingen.some((r) => r.id === "jpr"));
      wijzig(`${v.dataset.v} van ${l.vak || "les"}`, (jj) => { const x = jj.lessen.find((y) => y.id === l.id); x[v.dataset.v] = w; if (naarJpr) x.richting = "jpr"; });
      if (naarJpr) toast("Richting op Jazz-Pop-Rock gezet (de naam eindigt op JPR).");
    }));
    // Leerkrachtenlijst: eerst wie dit vak geeft op deze locatie, daarna de rest
    const vulLkr = (sel) => {
      if (sel.dataset.gevuld) return;
      const l = j.lessen.find((x) => x.id === sel.dataset.id); if (!l) return;
      const wat = String(l.soort === "individueel" ? l.instrument : l.vak).toLowerCase();
      const kaart = new Map(j.lessen.filter((x) => x.lkr).map((x) => [x.lkr, null]));
      for (const t of j.leerkrachten || []) kaart.set(t.naam, t);
      const alle = [...kaart.entries()]
        .filter(([n, t]) => n && (!t || RW.werktOp(j, t, l.loc))).sort((a, b) => a[0].localeCompare(b[0]));
      const past = alle.filter(([, t]) => t && (t.vakken || []).some((v) => v.toLowerCase() === wat) && (!(t.domeinen || []).length || t.domeinen.includes(l.domein))).map(([n]) => n);
      const rest = alle.map(([n]) => n).filter((n) => !past.includes(n));
      const o = (n) => `<option value="${esc(n)}" ${n === (l.lkr || "") ? "selected" : ""}>${esc(n)}</option>`;
      const titel = `Geeft ${l.soort === "individueel" ? l.instrument || "dit instrument" : l.vak || "dit vak"} in ${RW.locNaam(j, l.loc)}`;
      sel.innerHTML = `<option value="" ${!l.lkr ? "selected" : ""}>— geen —</option>` + (l.lkr && !alle.some(([n]) => n === l.lkr) ? o(l.lkr) : "") +
        (past.length ? `<optgroup label="${esc(titel)}">${past.map(o).join("")}</optgroup>` : "") +
        (rest.length ? `<optgroup label="${past.length ? "Andere leerkrachten" : "Leerkrachten"}">${rest.map(o).join("")}</optgroup>` : "");
      sel.dataset.gevuld = "1";
    };
    $$(".lkrkeuze", el).forEach((sel) => { sel.addEventListener("mousedown", () => vulLkr(sel)); sel.addEventListener("focus", () => vulLkr(sel)); sel.addEventListener("keydown", () => vulLkr(sel)); });
    $$("[data-open]", el).forEach((b) => (b.onclick = () => BH.openPaneel(b.dataset.open, b)));
    $$("[data-kopie]", el).forEach((b) => (b.onclick = () => { const l = j.lessen.find((x) => x.id === b.dataset.kopie); const k = { ...JSON.parse(JSON.stringify(l)), id: RW.uid() }; wijzig("les gedupliceerd", (jj) => jj.lessen.push(k)); toast("Kopie gemaakt."); }));
    $$("[data-weg]", el).forEach((b) => (b.onclick = () => { const l = j.lessen.find((x) => x.id === b.dataset.weg); wijzig(`${l.vak || "les"} verwijderd`, (jj) => { jj.lessen = jj.lessen.filter((x) => x.id !== l.id); }); toast("Les verwijderd. Ongedaan maken kan."); $("#t-nieuw").focus(); }));
  }

  // ---------- leerplan ----------
  // Vakken en instrumenten (bv. uit DKO3): welke zitten al in een onderdeel, en snel toevoegen
  function vakkenSectie(j, dom, doel) {
    const lijst = (j.vakken || []).filter((v) => v.domein === dom);
    const onderdelen = j.leerplan.graden.filter((g) => g.domein === dom && g.doelgroep === doel).flatMap((g) => g.richtingen.flatMap((r) => r.onderdelen.map((o) => ({ g, r, o, pad: `${g.id}|${r.id}|${o.id}` }))));
    const gebruiktIn = (v) => onderdelen.filter((x) => x.o.vakken.some((y) => y.toLowerCase() === v.naam.toLowerCase()));
    const lessen = (v) => j.lessen.filter((l) => l.domein === dom && [l.vak, l.instrument].some((y) => String(y || "").toLowerCase() === v.naam.toLowerCase())).length;
    const label = (x) => `${x.g.naam}${x.g.richtingen.length > 1 ? " · " + x.r.naam : ""} · ${x.o.label}`;
    const groep = lijst.filter((v) => v.soort === "groep"), indiv = lijst.filter((v) => v.soort !== "groep");
    const nietGebruikt = groep.filter((v) => !gebruiktIn(v).length).length;
    const rij = (v) => { const g = gebruiktIn(v); const i = (j.vakken || []).indexOf(v); return `<tr>
      <td><input data-vk="${i}" data-v="naam" data-f="vk-${i}-naam" value="${esc(v.naam)}" aria-label="Naam vak"></td>
      <td><select data-vk="${i}" data-v="soort" data-f="vk-${i}-soort" aria-label="Soort ${esc(v.naam)}"><option value="groep" ${v.soort === "groep" ? "selected" : ""}>Groepsvak</option><option value="individueel" ${v.soort !== "groep" ? "selected" : ""}>Instrument</option></select></td>
      <td><select data-vk="${i}" data-v="domein" data-f="vk-${i}-domein" aria-label="Domein ${esc(v.naam)}">${Object.entries(j.domeinen).map(([k, d]) => `<option value="${k}" ${k === v.domein ? "selected" : ""}>${esc(d.naam)}</option>`).join("")}</select></td>
      <td class="tekst" title="${esc(v.soort === "groep" ? g.map(label).join(", ") : "Keuze bij individuele lessen")}">${v.soort === "groep" ? (g.length ? esc(g.map(label).join(", ")) : '<span class="zacht">nog in geen enkel onderdeel</span>') : '<span class="zacht">keuze bij individuele lessen</span>'}</td>
      <td>${v.soort === "groep" ? `<select data-vktoe="${i}" data-f="vkt-${i}" aria-label="${esc(v.naam)} toevoegen aan een onderdeel"><option value="">Toevoegen aan…</option>${onderdelen.filter((x) => x.o.soort === "groep" && !g.includes(x)).map((x) => `<option value="${esc(x.pad)}">${esc(label(x))}</option>`).join("")}</select>` : ""}</td>
      <td class="tekst">${lessen(v) || '<span class="zacht">0</span>'}</td>
      <td class="midden"><button type="button" class="ikoon" data-vkweg="${i}" data-f="vkw-${i}" title="Uit de lijst halen">${ic("vuilbak")}<span class="sr">${esc(v.naam)} uit de lijst halen</span></button></td></tr>`; };
    const tabel = (titel, rijen) => rijen.length ? `<div class="tabelwrap vakkenwrap"><table class="data vakkentabel"><caption class="sr">${titel}</caption>
      <thead><tr><th scope="col">${titel}</th><th scope="col">Soort</th><th scope="col">Domein</th><th scope="col">Zit in</th><th scope="col"><span class="sr">Toevoegen</span></th><th scope="col">Lessen</th><th scope="col"><span class="sr">Acties</span></th></tr></thead>
      <tbody>${rijen.map(rij).join("")}</tbody></table></div>` : "";
    return `<section class="vakkensectie" aria-labelledby="vk-titel">
      <h3 class="tussenkop" id="vk-titel">Vakken en instrumenten · ${esc(j.domeinen[dom].naam)}</h3>
      <p class="uitleg">${lijst.length ? `De vakken die leerkrachten geven (bv. uit DKO3). Ze worden voorgesteld bij het maken van een les, zodat de namen overal gelijk zijn.${nietGebruikt ? ` <b>${nietGebruikt} groepsvakken zitten nog in geen enkel onderdeel</b>: lessen met die naam verschijnen niet op de publieke site. Voeg ze toe aan een onderdeel.` : ""}` : "Nog geen vakken. Importeer de leerkrachten uit DKO3 (bij Leerkrachten), of voeg een vak toe."}</p>
      ${tabel("Groepsvakken", groep)}${tabel("Instrumenten", indiv)}
      <button type="button" class="tekstknop" id="vk-nieuw" data-f="vk-nieuw">${ic("plus")} Vak toevoegen</button>
    </section>`;
  }

  function leerplan(el) {
    const j = J(), j0 = j;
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
      </section>`).join("") : `<div class="leegstaat">${ic("boek", "groot")}<div><b>Nog geen graden</b><p>Voeg een graad toe voor ${esc(j.domeinen[dom].naam.toLowerCase())}.</p></div></div>`}
      ${vakkenSectie(j0, dom, doel)}`;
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
    $$("[data-vk]", el).forEach((v) => (v.onchange = () => {
      const i = +v.dataset.vk, w = v.value.trim();
      if (v.dataset.v === "naam" && !w) { v.value = j.vakken[i].naam; return; }
      wijzig(`vak: ${v.dataset.v}`, (jj) => { jj.vakken[i][v.dataset.v] = w; });
    }));
    $$("[data-vktoe]", el).forEach((v) => (v.onchange = () => {
      if (!v.value) return;
      const vak = j.vakken[+v.dataset.vktoe].naam, [gi, ri, oi] = v.value.split("|");
      wijzig(`${vak} toegevoegd aan onderdeel`, (jj) => { const o = jj.leerplan.graden.find((x) => x.id === gi).richtingen.find((x) => x.id === ri).onderdelen.find((x) => x.id === oi); if (!o.vakken.includes(vak)) o.vakken.push(vak); });
      toast(`${vak} toegevoegd.`);
    }));
    $$("[data-vkweg]", el).forEach((b2) => (b2.onclick = () => { const v = j.vakken[+b2.dataset.vkweg]; wijzig(`${v.naam} uit de vakkenlijst`, (jj) => { jj.vakken.splice(+b2.dataset.vkweg, 1); }); }));
    $("#vk-nieuw").onclick = () => { wijzig("vak toegevoegd", (jj) => { (jj.vakken = jj.vakken || []).push({ naam: "Nieuw vak", domein: dom, soort: "groep" }); }); const n = (J().vakken || []).length - 1; const v = document.querySelector(`[data-f="vk-${n}-naam"]`); if (v) { v.focus(); v.select(); } };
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
    const paren = []; for (let x = 0; x < ids.length; x++) for (let y = x + 1; y < ids.length; y++) paren.push([ids[x], ids[y]]);
    const gebruik = (id) => j.lessen.filter((l) => l.loc === id).length;
    const P = j.reisProfiel;
    const momenten = P ? Object.keys(P.slots).sort((m, n) => RW.DAGEN.indexOf(m.split("-")[0]) - RW.DAGEN.indexOf(n.split("-")[0]) || +m.split("-")[1] - +n.split("-")[1]) : [];
    const moment = P && momenten.includes(B.reisMoment) ? B.reisMoment : momenten.find((m) => m === "di-17") || momenten[0];
    const metAdres = ids.filter((id) => (j.locaties[id].adres || "").trim()).length;
    const aantal = Object.values(RW.REIS_MOMENTEN).reduce((s2, u) => s2 + u.length, 0);
    const mNaam = (m) => { const [d, u] = m.split("-"); return `${RW.DAGNAAM[d]} ${u}:00`; };
    const g = (a2, b2) => P && moment && P.slots[moment] ? P.slots[moment][a2 + ">" + b2] : null;
    // Bereik over de hele week (snelste en traagste moment)
    const bereik = (a2, b2) => { if (!P) return null; const v = momenten.map((m) => P.slots[m][a2 + ">" + b2]).filter((x) => x != null); return v.length ? [Math.min(...v), Math.max(...v)] : null; };
    el.innerHTML = `<header class="bkop"><div><h2>Locaties</h2><p>Lesplaatsen en de reistijd ertussen. De planner laat genoeg tijd tussen twee lessen op verschillende plaatsen.</p></div>
      <div class="acties"><button type="button" id="loc-nieuw" class="donker" data-f="loc-nieuw">${ic("plus")} Locatie toevoegen</button></div></header>
      <div class="tabelwrap"><table class="data loctabel"><caption class="sr">Locaties</caption>
        <colgroup><col class="kol-naam"><col><col class="kol-info"><col class="kol-act"></colgroup>
        <thead><tr><th scope="col">Naam</th><th scope="col">Adres (voor de reistijden met verkeer)</th><th scope="col">Lessen</th><th scope="col"><span class="sr">Acties</span></th></tr></thead>
        <tbody>${ids.map((id) => `<tr>
          <td><input data-locnaam="${id}" data-f="ln-${id}" value="${esc(j.locaties[id].naam)}" aria-label="Naam locatie"></td>
          <td><input data-locadres="${id}" data-f="la-${id}" value="${esc(j.locaties[id].adres || "")}" placeholder="straat en nummer, gemeente" aria-label="Adres van ${esc(j.locaties[id].naam)}"></td>
          <td class="tekst"><span class="${gebruik(id) ? "" : "zacht"}">${gebruik(id)}</span></td>
          <td class="midden"><button type="button" class="ikoon" data-locweg="${id}" data-f="lw-${id}" ${gebruik(id) ? "disabled" : ""} title="${gebruik(id) ? "Er staan nog lessen op deze locatie" : "Verwijderen"}">${ic("vuilbak")}<span class="sr">${esc(j.locaties[id].naam)} verwijderen</span></button></td>
        </tr>`).join("")}</tbody></table></div>

      <h3 class="tussenkop">Reistijden met verkeer</h3>
      <div class="uitlegkaart">
        <p>Op zaterdag om 9 uur rij je sneller dan op dinsdag om 17 uur. Google voorspelt per dag en uur hoe lang de rit met de auto duurt, op basis van het gewone verkeer. De planner gebruikt dan het uur waarop de leerling vertrekt.</p>
        ${P ? `<p>${ic("vink")} Opgehaald op ${new Date(P.opgehaald).toLocaleString("nl-BE", { dateStyle: "long", timeStyle: "short" })} voor ${P.locaties.length} locaties en ${momenten.length} momenten per week.${P.fouten && P.fouten.length ? ` <b>${P.fouten.length} momenten lukten niet.</b>` : ""}</p>` : ""}
        <div class="balkje">
          <button type="button" id="reis-google" class="donkereknop" data-f="reis-google" ${B.modus !== "server" || metAdres < 2 ? "disabled" : ""}>${ic("download")} ${P ? "Opnieuw ophalen" : "Ophalen bij Google"}</button>
          ${P ? `<label class="vinkregel"><input type="checkbox" id="reis-actief" data-f="reis-actief" ${P.actief !== false ? "checked" : ""}> Reistijden met verkeer gebruiken</label>` : ""}
        </div>
        <p class="uitleg">${B.modus !== "server" ? "Ophalen kan enkel in de online versie (Cloudflare), met een Google-sleutel." : metAdres < 2 ? "Vul eerst bij de locaties een adres in." : `Eén keer ophalen vraagt ${aantal * metAdres * metAdres} ritten op bij Google (${aantal} momenten × ${metAdres} × ${metAdres} locaties). Google rekent per rit; de gratis hoeveelheid per maand volstaat voor één keer ophalen.`}</p>
      </div>

      ${P ? `<div class="balkje"><label class="filterkop" for="reis-moment">Toon reistijden op</label><div class="select licht"><select id="reis-moment" data-f="reis-moment">${momenten.map((m) => `<option value="${m}" ${m === moment ? "selected" : ""}>${mNaam(m)}</option>`).join("")}</select>${ic("pijl", "draai")}</div></div>` : ""}
      <div class="tabelwrap"><table class="data reistabel"><caption class="sr">Reistijden tussen de locaties</caption><colgroup><col class="kol-rit"></colgroup>
        <thead><tr><th scope="col">Rit</th>${P ? `<th scope="col">${esc(mNaam(moment))} heen</th><th scope="col">terug</th><th scope="col">Hele week</th>` : ""}<th scope="col" title="Gebruikt als er geen tijd met verkeer is">Vaste reistijd</th></tr></thead>
        <tbody>${paren.map(([a2, b2]) => { const k = j.reistijd[a2 + "-" + b2] !== undefined ? a2 + "-" + b2 : b2 + "-" + a2; const w = j.reistijd[k]; const br = bereik(a2, b2); return `<tr>
          <th scope="row" class="tekst">${esc(j.locaties[a2].naam)} ⇄ ${esc(j.locaties[b2].naam)}</th>
          ${P ? `<td class="tekst">${g(a2, b2) != null ? g(a2, b2) + " min" : '<span class="zacht">–</span>'}</td><td class="tekst">${g(b2, a2) != null ? g(b2, a2) + " min" : '<span class="zacht">–</span>'}</td><td class="tekst">${br ? `${br[0]}–${br[1]} min` : '<span class="zacht">–</span>'}</td>` : ""}
          <td><input data-reis="${a2}-${b2}" data-f="r-${a2}-${b2}" value="${w ?? ""}" placeholder="${j.standaardReistijd} min" inputmode="numeric" aria-label="Vaste reistijd ${esc(j.locaties[a2].naam)} – ${esc(j.locaties[b2].naam)} in minuten"></td>
        </tr>`; }).join("")}</tbody></table></div>
      <p class="uitleg">${P ? "De vaste reistijd geldt enkel voor ritten waar Google niets voor gaf, of als je de tijden met verkeer uitzet. " : ""}<label for="loc-std">Vaste reistijd als er niets ingevuld is:</label> <input id="loc-std" class="smal" inputmode="numeric" value="${j.standaardReistijd}" data-f="loc-std"> minuten</p>`;
    $("#loc-nieuw").onclick = () => wijzig("locatie toegevoegd", (jj) => { jj.locaties["loc" + RW.uid()] = { naam: "Nieuwe locatie", adres: "" }; });
    $$("[data-locnaam]", el).forEach((v) => (v.onchange = () => wijzig("naam locatie", (jj) => { jj.locaties[v.dataset.locnaam].naam = v.value.trim() || "Locatie"; })));
    $$("[data-locadres]", el).forEach((v) => (v.onchange = () => wijzig("adres locatie", (jj) => { jj.locaties[v.dataset.locadres].adres = v.value.trim(); })));
    $$("[data-locweg]", el).forEach((b2) => (b2.onclick = () => wijzig("locatie verwijderd", (jj) => { delete jj.locaties[b2.dataset.locweg]; })));
    $("#loc-std").onchange = (e) => wijzig("standaardreistijd", (jj) => { jj.standaardReistijd = Math.max(0, parseInt(e.target.value, 10) || 0); });
    $$("[data-reis]", el).forEach((v) => (v.onchange = () => wijzig("reistijd", (jj) => {
      const [a2, b2] = v.dataset.reis.split("-"); delete jj.reistijd[b2 + "-" + a2];
      if (v.value.trim() === "") delete jj.reistijd[a2 + "-" + b2]; else jj.reistijd[a2 + "-" + b2] = Math.max(0, parseInt(v.value, 10) || 0);
    })));
    const rm = $("#reis-moment"); if (rm) rm.onchange = () => { B.reisMoment = rm.value; BH.render(); };
    const ra = $("#reis-actief"); if (ra) ra.onchange = () => wijzig(ra.checked ? "reistijden met verkeer aan" : "reistijden met verkeer uit", (jj) => { jj.reisProfiel.actief = ra.checked; });
    $("#reis-google").onclick = async () => {
      if (!confirm(`Reistijden met verkeer ophalen bij Google voor ${metAdres} locaties?\n\nDit vraagt ${aantal * metAdres * metAdres} ritten op. Dat duurt even.`)) return;
      const knop = $("#reis-google"); knop.disabled = true; knop.textContent = "Bezig met ophalen…";
      try {
        if (B.vuil) await BH.bewaar();
        const r = await BH.vraag("/api/reistijden/" + j.naam, { method: "POST", body: {} });
        wijzig("reistijden met verkeer opgehaald", (jj) => { jj.reisProfiel = r; });
        toast(r.fouten && r.fouten.length ? `Opgehaald, maar ${r.fouten.length} momenten lukten niet.` : "Reistijden met verkeer opgehaald.");
      } catch (e) { toast(e.message); BH.render(); }
    };
  }

  // ---------- leerkrachten ----------
  function leerkrachten(el) {
    const j = J();
    if (!j.leerkrachten) j.leerkrachten = [];
    const alle = [...j.leerkrachten].sort((a, b) => a.naam.localeCompare(b.naam, "nl", { numeric: true }));
    // Zoeken en filters
    const F = B.lkFilter = B.lkFilter || { zoek: "", domeinen: [], vestigingen: [], lessen: "" };
    const vestigingen = [...new Set(alle.flatMap((t) => t.vestigingen || []))].sort((a, b) => a.localeCompare(b));
    const zoekNorm = (x) => String(x || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    const lijst = alle.filter((t) => {
      if (F.zoek) { const q = zoekNorm(F.zoek); if (![t.naam, ...(t.vakken || [])].some((x) => zoekNorm(x).includes(q))) return false; }
      if (F.domeinen.length && !(t.domeinen || []).some((d) => F.domeinen.includes(d))) return false;
      if (F.vestigingen.length && !(t.vestigingen || []).some((v) => F.vestigingen.includes(v))) return false;
      const n = j.lessen.filter((l) => l.lkr === t.naam).length;
      if (F.lessen === "met" && !n) return false;
      if (F.lessen === "zonder" && n) return false;
      return true;
    });
    const nF = (F.zoek ? 1 : 0) + F.domeinen.length + F.vestigingen.length + (F.lessen ? 1 : 0);
    const chip = (soort, w, tekst, aan) => `<button type="button" class="chip ${aan ? "aan" : ""}" aria-pressed="${aan}" data-lkf="${soort}" data-waarde="${esc(w)}" data-f="lkf-${soort}-${esc(w)}">${tekst}</button>`;
    const filterbalk = alle.length ? `<section class="filterpaneel" aria-label="Zoeken en filters">
        <div class="filterrij"><label class="filterkop" for="lk-zoek">Zoeken</label><input id="lk-zoek" class="zoekveld" type="search" value="${esc(F.zoek)}" placeholder="naam of vak, bv. cello" data-f="lk-zoek">
          ${nF ? `<button type="button" class="tekstknop" id="lk-wis" data-f="lk-wis">${ic("kruis")} Filters wissen (${nF})</button>` : ""}</div>
        <div class="filterrij"><span class="filterkop" id="lkf-d">Domein</span><div class="chips" role="group" aria-labelledby="lkf-d">${Object.entries(j.domeinen).map(([d, x]) => chip("domein", d, esc(x.naam), F.domeinen.includes(d))).join("")}</div>
          <span class="filtergroep"><span class="filterkop" id="lkf-l">Lessen</span><span class="chips" role="group" aria-labelledby="lkf-l">${chip("lessen", "met", "Met lessen", F.lessen === "met")}${chip("lessen", "zonder", "Nog geen lessen", F.lessen === "zonder")}</span></span></div>
        ${vestigingen.length ? `<div class="filterrij"><span class="filterkop" id="lkf-v">Vestiging</span><div class="chips" role="group" aria-labelledby="lkf-v">${vestigingen.map((v) => chip("vestiging", v, esc(v), F.vestigingen.includes(v))).join("")}</div></div>` : ""}
      </section>
      <p class="resultaat" aria-live="polite"><b>${lijst.length}</b> van ${alle.length} leerkrachten</p>` : "";
    const lessenVan = (n) => j.lessen.filter((l) => l.lkr && l.lkr === n);
    const uren = (ls) => ls.reduce((s, l) => s + Math.max(0, (RW.toMin(l.tot) - RW.toMin(l.van)) || 0), 0);
    const fmtUren = (m) => (m / 60).toLocaleString("nl-BE", { maximumFractionDigits: 2 }) + " u";
    const onbekend = [...new Set(j.lessen.map((l) => l.lkr).filter((n) => n && !j.leerkrachten.some((t) => t.naam === n)))];
    const sugg = [...new Set([...j.leerplan.graden.flatMap((g) => g.richtingen.flatMap((r) => r.onderdelen.flatMap((o) => o.vakken))), ...j.lessen.map((l) => l.instrument), ...j.lessen.map((l) => l.vak)].filter(Boolean))].sort((a, b) => a.localeCompare(b));
    el.innerHTML = `<header class="bkop"><div><h2>Leerkrachten</h2><p>Wie lesgeeft en wat. Bij een les stelt het bewerkpaneel dan eerst de leerkrachten voor die dat vak of instrument geven.</p></div>
      <div class="acties"><button type="button" id="lk-dko3" class="donker" data-f="lk-dko3">${ic("upload")} Importeren uit DKO3</button><button type="button" id="lk-nieuw" data-f="lk-nieuw">${ic("plus")} Leerkracht toevoegen</button>${onbekend.length ? `<button type="button" id="lk-uitlessen" data-f="lk-uitlessen">${ic("download")} ${onbekend.length} uit de lessen overnemen</button>` : ""}<button type="button" id="lk-print" data-f="lk-print">${ic("print")} Afdrukken / PDF</button></div></header>
      ${filterbalk}
      ${lijst.length ? `<div class="tabelwrap"><table class="data lktabel"><caption class="sr">Leerkrachten</caption>
        <colgroup><col class="kol-naam"><col class="kol-dom"><col class="kol-vak"><col class="kol-info"><col class="kol-act"></colgroup>
        <thead><tr><th scope="col">Naam</th><th scope="col">Domeinen</th><th scope="col">Geeft les in (met komma's)</th><th scope="col">Lessen</th><th scope="col"><span class="sr">Acties</span></th></tr></thead>
        <tbody>${lijst.map((t) => { const ls = lessenVan(t.naam); const locs = [...new Set(ls.map((l) => RW.locNaam(j, l.loc)))]; return `<tr>
          <td><input data-lk="${t.id}" data-v="naam" data-f="lk-${t.id}-naam" value="${esc(t.naam)}" aria-label="Naam"></td>
          <td class="tekst"><span class="minichips">${Object.entries(j.domeinen).map(([d, x]) => `<button type="button" class="chip klein ${(t.domeinen || []).includes(d) ? "aan" : ""}" aria-pressed="${(t.domeinen || []).includes(d)}" data-lkdom="${t.id}|${d}" data-f="lkd-${t.id}-${d}">${esc(x.naam)}</button>`).join("")}</span></td>
          <td><input data-lk="${t.id}" data-v="vakken" data-f="lk-${t.id}-vakken" value="${esc((t.vakken || []).join(", "))}" placeholder="bv. Cello, MCV" aria-label="Vakken en instrumenten van ${esc(t.naam)}"></td>
          <td class="tekst" title="${esc(ls.length ? `${ls.length} ${ls.length === 1 ? "les" : "lessen"} · ${fmtUren(uren(ls))} · ${locs.join(", ")}` : `Nog geen lessen${(t.vestigingen || []).length ? ` · vestigingen: ${t.vestigingen.join(", ")}` : ""}`)}">${ls.length ? `${ls.length} ${ls.length === 1 ? "les" : "lessen"} · ${fmtUren(uren(ls))}<span class="zacht"> · ${esc(locs.join(", "))}</span>` : `<span class="zacht">geen${(t.vestigingen || []).length ? ` · ${esc(t.vestigingen.join(", "))}` : ""}</span>`}</td>
          <td class="midden rijacties"><button type="button" class="ikoon" data-lkweek="${esc(t.naam)}" data-f="lkw-${t.id}" title="Weekrooster van ${esc(t.naam)}">${ic("kalender")}<span class="sr">Weekrooster van ${esc(t.naam)}</span></button><button type="button" class="ikoon" data-lkweg="${t.id}" data-f="lkx-${t.id}" title="Verwijderen">${ic("vuilbak")}<span class="sr">${esc(t.naam)} verwijderen</span></button></td>
        </tr>`; }).join("")}</tbody></table></div>
        <p class="uitleg">Lessen en uren tellen het hele blok, ook bij individuele lessen.</p>`
      : alle.length ? `<div class="leegstaat">${ic("persoon", "groot")}<div><b>Geen leerkrachten met deze filters</b><p>Wis een paar filters.</p></div></div>`
      : `<div class="leegstaat">${ic("persoon", "groot")}<div><b>Nog geen leerkrachten</b><p>Voeg leerkrachten toe${onbekend.length ? `, of neem de ${onbekend.length} namen over die al in de lessen staan` : ""}.</p></div></div>`}`;
    $("#lk-dko3").onclick = () => dko3Dialoog();
    const zk = $("#lk-zoek", el);
    if (zk) { let tm; zk.oninput = () => { clearTimeout(tm); tm = setTimeout(() => { F.zoek = zk.value.trim(); BH.render(); }, 200); }; }
    const wis = $("#lk-wis", el); if (wis) wis.onclick = () => { Object.assign(F, { zoek: "", domeinen: [], vestigingen: [], lessen: "" }); BH.render(); };
    $$("[data-lkf]", el).forEach((b2) => (b2.onclick = () => {
      const w = b2.dataset.waarde, lijstF = b2.dataset.lkf === "domein" ? F.domeinen : b2.dataset.lkf === "vestiging" ? F.vestigingen : null;
      if (lijstF) { const i = lijstF.indexOf(w); if (i >= 0) lijstF.splice(i, 1); else lijstF.push(w); }
      else F.lessen = F.lessen === w ? "" : w;
      BH.render();
    }));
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
  }

  // ---------- importeren uit DKO3 ----------
  function dko3Dialoog() {
    BH.openDialoog(`<h2 id="dialoog-titel">Leerkrachten importeren uit DKO3</h2>
      <ol class="stappenlijst">
        <li>Open in DKO3 <b>Personeel › Alle personeelsleden</b>.</li>
        <li>Vink alles uit behalve <b>Leerkrachten</b>.</li>
        <li>Klik rechts bovenaan op het <b>exporteer-icoon</b> (pijl naar beneden).</li>
        <li>Kies bij Exporteren naar <b>Microsoft Excel 2007 (xlsx)</b>. Vink bij Kolommen <b>(alle kolommen)</b> uit en vink enkel deze aan:
          <span class="kolomlijst"><b>naam</b>, <b>rol(len)</b>, <b>actieve opdrachten</b>, <b>e-mailadres account</b>, <b>vestigingsplaatsen</b>, <b>vakken (huidig schooljaar)</b> en <b>e-mailadressen transactioneel (gescheiden door komma)</b>.</span>
          <span class="zacht">Zo komen gevoelige gegevens zoals het rijksregisternummer en het rekeningnummer niet in het bestand.</span></li>
        <li>Klik <b>Exporteren</b> en kies hieronder het bestand dat je kreeg (bv. <i>personeelsleden.xlsx</i>).</li>
      </ol>
      <p class="privacy">${ic("slot")} <span>Het bestand wordt enkel in deze browser gelezen. We nemen alleen <b>naam, e-mailadres, vakken en vestigingsplaatsen</b> over. Heb je toch alle kolommen geëxporteerd, dan worden de andere genegeerd en nergens bewaard. Gooi het bestand daarna weg.</span></p>
      <label class="bestandknop"><input type="file" id="dko3-bestand" accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"> ${ic("upload")} Bestand kiezen…</label>
      <p id="dko3-fout" class="veldfout" role="alert"></p>
      <div id="dko3-voorbeeld"></div>
      <div class="dialoogacties"><button type="button" id="dko3-stop">Annuleren</button><button type="button" id="dko3-ok" class="donker" disabled>Importeren</button></div>`, (k) => {
      k.closest(".dialoog").classList.add("breed");
      let lijst = [], ontbreekt = [];
      $("#dko3-stop", k).onclick = BH.sluitDialoog;
      const toon = () => {
        const tel = (a) => lijst.filter((x) => x.actie === a && x.kies).length;
        const n = tel("nieuw") + tel("bijwerken");
        const bekend = new Set((J().vakken || []).map((v) => v.naam.toLowerCase()));
        const nieuweVakken = [...new Set(lijst.filter((x) => x.actie !== "overslaan").flatMap((x) => x.vakken))].filter((v) => !bekend.has(v.toLowerCase())).length;
        $("#dko3-ok", k).disabled = !n && !nieuweVakken;
        $("#dko3-ok", k).textContent = n ? `${n} importeren` : nieuweVakken ? `${nieuweVakken} vakken toevoegen` : "Importeren";
        $("#dko3-voorbeeld", k).innerHTML = `${ontbreekt.length ? `<p class="melding let">${ic("info")} <span>Deze kolommen zaten niet in het bestand: <b>${esc(ontbreekt.join(", "))}</b>. De rest wordt wel ingelezen${ontbreekt.includes("rol(len)") ? "; iedereen in de lijst wordt als leerkracht gezien" : ""}.</span></p>` : ""}<p class="dko3tel"><b>${lijst.filter((x) => x.actie === "nieuw").length}</b> nieuw · <b>${lijst.filter((x) => x.actie === "bijwerken").length}</b> aan te vullen · ${lijst.filter((x) => x.actie === "ongewijzigd").length} al aanwezig · ${lijst.filter((x) => x.actie === "overslaan").length} overgeslagen</p>
          <div class="tabelwrap dko3wrap"><table class="data dko3tabel"><caption class="sr">Voorbeeld van de import</caption>
          <thead><tr><th scope="col"><span class="sr">Importeren</span></th><th scope="col">Naam</th><th scope="col">Vakken</th><th scope="col">Domeinen</th><th scope="col">E-mail</th><th scope="col">Wat gebeurt er</th></tr></thead>
          <tbody>${lijst.map((x, i) => `<tr class="${x.actie === "overslaan" || x.actie === "ongewijzigd" ? "grijs" : ""}">
            <td class="midden">${x.actie === "nieuw" || x.actie === "bijwerken" ? `<input type="checkbox" data-dk="${i}" ${x.kies ? "checked" : ""} aria-label="${esc(x.naam)} importeren">` : ""}</td>
            <td class="tekst"><span>${esc(x.naam)}</span></td>
            <td class="tekst" title="${esc(x.vakken.join(", "))}">${esc(x.vakken.join(", ")) || '<span class="zacht">–</span>'}</td>
            <td class="tekst"><span>${esc(x.domeinen.map((d) => J().domeinen[d]?.naam || d).join(", "))}</span></td>
            <td class="tekst"><span>${esc(x.email)}</span></td>
            <td class="tekst"><span>${x.actie === "nieuw" ? "Nieuw" : x.actie === "bijwerken" ? `Aanvullen${x.extraVakken && x.extraVakken.length ? ": " + esc(x.extraVakken.join(", ")) : ""}` : x.actie === "ongewijzigd" ? "Al aanwezig" : "Overgeslagen: " + esc(x.overslaan)}</span></td>
          </tr>`).join("")}</tbody></table></div>
          <p class="uitleg">Vakken zonder stijl ("Cello (klassiek)" wordt "Cello"), zodat ze overeenkomen met de instrumenten in de lessen. Alle vakken komen ook in de lijst <b>Vakken en instrumenten</b> bij Leerplan. Het domein is een gok op basis van de vakken: kijk het na.</p>`;
        $$("[data-dk]", k).forEach((c) => (c.onchange = () => { lijst[+c.dataset.dk].kies = c.checked; toon(); }));
      };
      $("#dko3-bestand", k).onchange = async (e) => {
        const f = e.target.files[0]; e.target.value = ""; if (!f) return;
        $("#dko3-fout", k).textContent = "";
        try {
          const rijen = await window.DKO3.leesBestand(f);
          const gelezen = window.DKO3.naarLeerkrachten(rijen);
          ontbreekt = gelezen.ontbreekt || [];
          lijst = window.DKO3.vergelijk(J().leerkrachten || [], gelezen).map((x) => ({ ...x, kies: x.actie === "nieuw" || x.actie === "bijwerken" }));
          lijst.sort((a, b) => ["nieuw", "bijwerken", "ongewijzigd", "overslaan"].indexOf(a.actie) - ["nieuw", "bijwerken", "ongewijzigd", "overslaan"].indexOf(b.actie) || a.naam.localeCompare(b.naam));
          toon();
        } catch (err) { lijst = []; $("#dko3-voorbeeld", k).innerHTML = ""; $("#dko3-ok", k).disabled = true; $("#dko3-fout", k).textContent = "Dit bestand kon niet gelezen worden. " + err.message; }
      };
      $("#dko3-ok", k).onclick = () => {
        const kies = lijst.filter((x) => x.kies && (x.actie === "nieuw" || x.actie === "bijwerken"));
        wijzig(`${kies.length} leerkrachten uit DKO3`, (jj) => {
          jj.leerkrachten = jj.leerkrachten || [];
          for (const x of kies) {
            const b = x.bestaand && jj.leerkrachten.find((t) => t.id === x.bestaand.id);
            if (b) {
              b.vakken = [...new Set([...(b.vakken || []), ...x.vakken])];
              b.domeinen = [...new Set([...(b.domeinen || []), ...x.domeinen])];
              b.vestigingen = [...new Set([...(b.vestigingen || []), ...x.vestigingen])];
              if (!b.email) b.email = x.email;
            } else jj.leerkrachten.push({ id: RW.uid(), naam: x.naam, email: x.email, domeinen: x.domeinen, vakken: x.vakken, vestigingen: x.vestigingen });
          }
          // Vakken en instrumenten uit DKO3 in de vakkenlijst (voor de suggesties en het leerplan)
          jj.vakken = jj.vakken || [];
          for (const x of lijst.filter((y) => y.actie !== "overslaan")) for (const v of x.vakken) if (!jj.vakken.some((y) => y.naam.toLowerCase() === v.toLowerCase())) jj.vakken.push({ naam: v, domein: window.DKO3.domeinVan(v), soort: window.DKO3.soortVan(v) });
          jj.vakken.sort((a, b) => a.naam.localeCompare(b.naam));
        });
        BH.sluitDialoog();
        toast(`${kies.length ? kies.length + " leerkrachten geïmporteerd. " : ""}De vakken staan bij Leerplan › Vakken en instrumenten. Ongedaan maken kan.`);
      };
    });
  }

  Object.assign(BH.weergaven, { lessen: lessenTabel, leerplan, locaties, leerkrachten });
})();
