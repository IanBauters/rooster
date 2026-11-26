/* Roosterwijzer – beheerpagina: roosters bouwen en controleren. */
(function () {
  "use strict";

  // ---------- hulpfuncties ----------
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const toMin = (s) => { const m = String(s || "").match(/^(\d{1,2})[:.](\d{2})$/); return m ? +m[1] * 60 + +m[2] : NaN; };
  const fmt = (m) => String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");
  const kopie = (o) => JSON.parse(JSON.stringify(o));
  const DAGEN = ["ma", "di", "wo", "do", "vr", "za"];
  const DAGNAAM = { ma: "Maandag", di: "Dinsdag", wo: "Woensdag", do: "Donderdag", vr: "Vrijdag", za: "Zaterdag" };
  const ICOON = {
    fout: '<circle cx="12" cy="12" r="9"/><path d="M15 9l-6 6M9 9l6 6"/>',
    let: '<path d="M12 3l10 18H2L12 3z"/><path d="M12 10v5M12 18v.5"/>',
    ok: '<circle cx="12" cy="12" r="9"/><path d="M8 12.5l3 3 5-6"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    prullenbak: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
    kopie: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
    zoek: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
    oog: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    download: '<path d="M12 3v12M7 10l5 5 5-5M4 21h16"/>',
    upload: '<path d="M12 21V9M7 14l5-5 5 5M4 3h16"/>',
    bewaar: '<path d="M5 3h11l3 3v15H5z"/><path d="M8 3v6h8V3M8 21v-7h8v7"/>',
    terug: '<path d="M9 14L4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>'
  };
  const ic = (n) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICOON[n]}</svg>`;

  // ---------- gegevens ----------
  let R = kopie(window.ROOSTER);
  let modus = "lokaal";              // "lokaal" of "server"
  let gewijzigd = false, bewaardOp = null, conceptGeladen = false;
  const V = { tab: "overzicht", zoek: "", markeer: null, matrixLj: "2.1", matrixStijl: "klassiek", weekSoort: "lkr", weekWaarde: "", filter: "alles" };

  const locIds = () => Object.keys(R.LOCATIES);
  const locNaam = (id) => (R.LOCATIES[id] || { naam: id }).naam;
  const reis = (a, b) => a === b ? 0 : (R.REISTIJD[a + "-" + b] ?? R.REISTIJD[b + "-" + a] ?? R.STANDAARD_REISTIJD);

  // ---------- tabellen ----------
  const RICHTING = ["", "klassiek", "jpr", "pad"];
  const V_TIJD = [{ k: "loc", l: "Locatie", type: "loc" }, { k: "dag", l: "Dag", type: "dag" }, { k: "van", l: "Van", type: "tijd" }, { k: "tot", l: "Tot", type: "tijd" }, { k: "lkr", l: "Leerkracht", type: "lkr" }];
  const COLLECTIES = {
    GROEPSVAKKEN: { naam: "Groepsvakken", uitleg: "Vaste groepslessen (Opmaatjes, MCV, Muzieklab, PAD). Lesmomenten met dezelfde reeks horen samen, zoals MCV 2 x per week.", velden: [{ k: "vak", l: "Vak", type: "tekst" }, { k: "lj", l: "Leerjaren", type: "lijst" }, { k: "groep", l: "Groep", type: "tekst", smal: true }, { k: "richting", l: "Richting", type: "keuze", opties: RICHTING }, ...V_TIJD, { k: "reeks", l: "Reeks", type: "tekst" }] },
    INSTRUMENT_BLOKKEN: { naam: "Instrumentblokken", uitleg: "Periodes waarin een instrumentleerkracht aanwezig is. Leerlingen krijgen binnen dit blok een lesuur dat de leerkracht vastlegt.", velden: [{ k: "les", l: "Les (zoals in de pdf)", type: "les" }, ...V_TIJD], blok: true },
    GROEPSMUSICEREN: { naam: "Groepsmusiceren", uitleg: "Ensembles en combo's. \"Voor\" = instrumenten waarvoor het ensemble bedoeld is (leeg = iedereen).", velden: [{ k: "vak", l: "Ensemble", type: "tekst" }, { k: "richting", l: "Richting", type: "keuze", opties: ["klassiek", "jpr"] }, ...V_TIJD, { k: "voor", l: "Voor", type: "lijst" }, { k: "graad", l: "Graad", type: "getallen", smal: true }, { k: "blok", l: "Blok", type: "vink" }, { k: "controleren", l: "Nakijken", type: "vink" }] },
    KEUZEVAKKEN: { naam: "Keuzevakken", uitleg: "Optionele vakken in de derde en vierde graad.", velden: [{ k: "vak", l: "Vak", type: "tekst" }, { k: "lj", l: "Leerjaren", type: "lijst" }, ...V_TIJD, { k: "blok", l: "Blok", type: "vink" }] },
    CARROUSEL: { naam: "Instrumentencarrousel", velden: [{ k: "les", l: "Instrument", type: "tekst" }, ...V_TIJD] },
    PAD_INDIVIDUEEL: { naam: "PAD individueel", uitleg: "Live/Studio Electronics: periodes waarin individuele lessen gepland worden.", velden: [{ k: "les", l: "Les", type: "tekst" }, ...V_TIJD], blok: true },
    PRELUDE: { naam: "Prelude", velden: [{ k: "les", l: "Instrument", type: "tekst" }, ...V_TIJD] },
    VOLWASSENEN_MCV: { naam: "Volwassenen · MCV", velden: [{ k: "vak", l: "Vak", type: "tekst" }, { k: "richting", l: "Richting", type: "keuze", opties: ["klassiek", "jpr", "vocaal"] }, { k: "lj", l: "Leerjaren", type: "lijst" }, ...V_TIJD] },
    VOLWASSENEN_MUZIEKLAB: { naam: "Volwassenen · Muzieklab", velden: [{ k: "vak", l: "Vak", type: "tekst" }, { k: "richting", l: "Richting", type: "keuze", opties: ["klassiek", "jpr"] }, { k: "lj", l: "Leerjaren", type: "lijst" }, ...V_TIJD] },
    VOLWASSENEN_KEUZE: { naam: "Volwassenen · keuzevakken", velden: [{ k: "vak", l: "Vak", type: "tekst" }, ...V_TIJD] }
  };

  // ---------- alle lessen als één lijst ----------
  function alleLessen() {
    const uit = [];
    for (const [col, def] of Object.entries(COLLECTIES)) {
      (R[col] || []).forEach((r, i) => {
        const van = toMin(r.van), tot = toMin(r.tot);
        uit.push({ col, i, r, vak: r.vak || r.les || "", loc: r.loc, dag: r.dag, van, tot, lkr: (r.lkr || "").trim(), blok: !!def.blok || !!r.blok, lj: r.lj || [] });
      });
    }
    return uit;
  }
  const naamSleutel = (n) => n.toLowerCase().replace(/[^a-zà-ÿ]/g, "");
  const omschrijf = (l) => `${l.vak} · ${DAGNAAM[l.dag] || l.dag} ${isNaN(l.van) ? "?" : fmt(l.van)}–${isNaN(l.tot) ? "?" : fmt(l.tot)} · ${locNaam(l.loc)}`;

  function lev(a, b) {
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[a.length][b.length];
  }

  // Past een uur (60 min) in het blok naast de vaste lessen, rekening houdend met reistijd?
  function pastSamen(vast, flex) {
    for (let i = 0; i < vast.length; i++) for (let j = i + 1; j < vast.length; j++) {
      const a = vast[i], b = vast[j];
      if (a.dag !== b.dag) continue;
      const [x, y] = a.van <= b.van ? [a, b] : [b, a];
      if (y.van < x.tot + reis(x.loc, y.loc)) return false;
    }
    const plaats = (k, gekozen) => {
      if (k === flex.length) return true;
      const f = flex[k];
      for (let st = f.van; st + 60 <= f.tot; st += 15) {
        const s = { dag: f.dag, van: st, tot: st + 60, loc: f.loc };
        const ok = gekozen.every((v) => v.dag !== s.dag || s.tot + reis(s.loc, v.loc) <= v.van || v.tot + reis(v.loc, s.loc) <= s.van);
        if (ok && plaats(k + 1, [...gekozen, s])) return true;
      }
      return false;
    };
    return plaats(0, vast);
  }

  // ---------- matchanalyse ----------
  const sessie = (r, blok) => ({ dag: r.dag, van: toMin(r.van), tot: toMin(r.tot), loc: r.loc, blok: blok ?? !!r.blok, lkr: r.lkr, vak: r.vak || r.les });

  function groepOpties(lj, stijl) {
    const g = +lj[0];
    const uit = [];
    if (g === 2) {
      const reeksen = new Map();
      R.GROEPSVAKKEN.forEach((r, i) => {
        if (r.vak !== "MCV" || !(r.lj || []).includes(lj)) return;
        const k = r.reeks || "los" + i;
        if (!reeksen.has(k)) reeksen.set(k, { naam: `MCV · ${locNaam(r.loc)}${r.groep ? " · groep " + r.groep : ""}`, sessies: [], refs: [] });
        reeksen.get(k).sessies.push(sessie(r, false)); reeksen.get(k).refs.push({ col: "GROEPSVAKKEN", i });
      });
      uit.push(...reeksen.values());
    } else if (g === 3) {
      const vak = stijl === "jpr" ? "Muzieklab JPR" : "Muzieklab Klassiek";
      R.GROEPSVAKKEN.forEach((r, i) => {
        if (r.vak === vak && (r.lj || []).includes(lj)) uit.push({ naam: `${vak} · ${locNaam(r.loc)}${r.groep ? " · groep " + r.groep : ""}`, sessies: [sessie(r, false)], refs: [{ col: "GROEPSVAKKEN", i }] });
      });
    }
    for (const o of uit) o.sessies.forEach((s) => (o.label = o.label || ""));
    return uit;
  }

  function instrumentBlokken(stijl, key) {
    const def = (R.INSTRUMENTEN[stijl] || {})[key];
    if (!def) return [];
    return R.INSTRUMENT_BLOKKEN.map((r, i) => ({ r, i })).filter(({ r }) => def.lessen.includes(r.les)).map(({ r, i }) => ({ ...sessie(r, true), ref: { col: "INSTRUMENT_BLOKKEN", i } }));
  }

  function ensembles(stijl, graad, instr) {
    const pas = R.GROEPSMUSICEREN.map((e, i) => ({ e, i })).filter(({ e }) => e.richting === stijl && (!e.graad || !e.graad.length || e.graad.includes(graad)) && e.traject !== "volwassenen" && !e.enkelCreerend);
    const spec = pas.filter(({ e }) => !e.voor || !e.voor.length || e.voor.includes(instr));
    return (spec.length ? spec : pas).map(({ e, i }) => ({ ...sessie(e), ref: { col: "GROEPSMUSICEREN", i } }));
  }

  // Matrix: groepsoptie x instrument = aantal instrumentblokken dat combineert
  function matrix(lj, stijl) {
    const groepen = groepOpties(lj, stijl);
    const instr = Object.entries(R.INSTRUMENTEN[stijl] || {});
    const g = +lj[0];
    const cellen = groepen.map((gr) => instr.map(([k]) => {
      const blokken = instrumentBlokken(stijl, k);
      let n = 0;
      for (const b of blokken) {
        if (g === 3) {
          const ens = ensembles(stijl, 3, k);
          if (ens.some((e) => pastSamen(e.blok ? gr.sessies : [...gr.sessies, e], e.blok ? [e, b] : [b]))) n++;
        } else if (pastSamen(gr.sessies, [b])) n++;
      }
      return { n, totaal: blokken.length };
    }));
    return { groepen, instr, cellen };
  }

  // ---------- volledige analyse ----------
  let PROBLEMEN = [], PER_RIJ = new Map();

  function analyse() {
    const P = [];
    const voeg = (niveau, soort, tekst, refs) => P.push({ niveau, soort, tekst, refs });
    const L = alleLessen();

    // 1. Gegevens per rij
    for (const l of L) {
      const ref = [{ col: l.col, i: l.i }];
      const wat = `${COLLECTIES[l.col].naam}: ${l.vak || "(naamloos)"}`;
      if (!l.vak) voeg("fout", "gegevens", `${COLLECTIES[l.col].naam}: rij zonder naam`, ref);
      if (!R.LOCATIES[l.loc]) voeg("fout", "gegevens", `${wat}: onbekende locatie "${l.loc || ""}"`, ref);
      if (!DAGEN.includes(l.dag)) voeg("fout", "gegevens", `${wat}: geen geldige dag`, ref);
      if (isNaN(l.van) || isNaN(l.tot)) voeg("fout", "gegevens", `${wat}: begin- of einduur ontbreekt`, ref);
      else if (l.tot <= l.van) voeg("fout", "gegevens", `${wat}: einduur ligt voor het beginuur`, ref);
      else if (l.blok && l.tot - l.van < 60) voeg("let", "gegevens", `${wat}: blok korter dan 1 uur`, ref);
      if (!l.lkr) voeg("let", "gegevens", `${wat}: geen leerkracht`, ref);
      if (/^(ntb|nog te bepalen)$/i.test(l.lkr)) voeg("let", "gegevens", `${wat}: leerkracht nog te bepalen`, ref);
      if (l.r.controleren) voeg("let", "gegevens", `${wat}: dag/uur nog na te kijken (overgenomen uit onduidelijke pdf)`, ref);
      if ("lj" in l.r && l.col !== "VOLWASSENEN_KEUZE") {
        if (!l.lj.length) voeg("fout", "gegevens", `${wat}: geen leerjaar ingevuld`, ref);
        else if (l.lj.some((x) => !/^\d\.\d$/.test(x))) voeg("fout", "gegevens", `${wat}: leerjaar "${l.lj.join(", ")}" heeft niet de vorm 2.1`, ref);
      }
    }

    // 2. Leerkrachten: overlap en reistijd
    const perLkr = new Map();
    for (const l of L) if (l.lkr && !isNaN(l.van) && !isNaN(l.tot) && DAGEN.includes(l.dag)) {
      const k = naamSleutel(l.lkr);
      if (!perLkr.has(k)) perLkr.set(k, []);
      perLkr.get(k).push(l);
    }
    for (const lijst of perLkr.values()) {
      for (const d of DAGEN) {
        const z = lijst.filter((l) => l.dag === d).sort((a, b) => a.van - b.van);
        for (let i = 0; i < z.length; i++) for (let j = i + 1; j < z.length; j++) {
          const a = z[i], b = z[j];
          if (b.van >= a.tot) {
            if (j === i + 1 && a.loc !== b.loc && R.LOCATIES[a.loc] && R.LOCATIES[b.loc] && b.van - a.tot < reis(a.loc, b.loc))
              voeg("fout", "reistijd", `${a.lkr} (${DAGNAAM[d]}): ${b.van - a.tot} min tussen ${locNaam(a.loc)} (tot ${fmt(a.tot)}) en ${locNaam(b.loc)} (vanaf ${fmt(b.van)}), reistijd ±${reis(a.loc, b.loc)} min`, [{ col: a.col, i: a.i }, { col: b.col, i: b.i }]);
            continue;
          }
          const zelfde = a.col === b.col && a.vak === b.vak && a.loc === b.loc && a.van === b.van && a.tot === b.tot;
          if (zelfde) { voeg("let", "dubbel", `Dubbele regel: ${a.lkr}, ${omschrijf(a)}`, [{ col: a.col, i: a.i }, { col: b.col, i: b.i }]); continue; }
          const ref = [{ col: a.col, i: a.i }, { col: b.col, i: b.i }];
          const tijd = `${fmt(Math.max(a.van, b.van))}–${fmt(Math.min(a.tot, b.tot))}`;
          if (a.loc !== b.loc) voeg("fout", "overlap", `${a.lkr} staat ${DAGNAAM[d]} ${tijd} op twee locaties: ${omschrijf(a)} én ${omschrijf(b)}`, ref);
          else if (!a.blok && !b.blok) voeg("fout", "overlap", `${a.lkr} geeft ${DAGNAAM[d]} ${tijd} twee groepslessen tegelijk: ${a.vak} en ${b.vak}`, ref);
          else if (a.blok && b.blok) voeg("let", "overlap", `${a.lkr}: twee aanwezigheidsblokken overlappen ${DAGNAAM[d]} ${tijd} (${a.vak} / ${b.vak})`, ref);
          else voeg("let", "overlap", `${a.lkr}: groepsles ${(a.blok ? b : a).vak} valt ${DAGNAAM[d]} ${tijd} binnen het aanwezigheidsblok ${(a.blok ? a : b).vak}. Minder uren voor individuele les.`, ref);
        }
      }
    }

    // 3. Gelijkaardige namen (tikfout?)
    const namen = [...new Set(L.map((l) => l.lkr).filter(Boolean))];
    for (let i = 0; i < namen.length; i++) for (let j = i + 1; j < namen.length; j++) {
      const a = naamSleutel(namen[i]), b = naamSleutel(namen[j]);
      if (a !== b && a.length > 4 && lev(a, b) === 1) {
        const refs = L.filter((l) => l.lkr === namen[i] || l.lkr === namen[j]).slice(0, 12).map((l) => ({ col: l.col, i: l.i }));
        voeg("let", "naam", `Gelijkaardige namen: "${namen[i]}" en "${namen[j]}". Dezelfde leerkracht?`, refs);
      }
    }

    // 4. Reeksen: lesmomenten van één groep mogen niet botsen
    const reeksen = new Map();
    R.GROEPSVAKKEN.forEach((r, i) => { if (r.reeks) { if (!reeksen.has(r.reeks)) reeksen.set(r.reeks, []); reeksen.get(r.reeks).push({ ...sessie(r, false), i }); } });
    for (const [k, s] of reeksen) {
      const refs = s.map((x) => ({ col: "GROEPSVAKKEN", i: x.i }));
      if (s.length === 1) voeg("let", "reeks", `Reeks ${k} heeft maar één lesmoment`, refs);
      else if (!pastSamen(s, [])) voeg("fout", "reeks", `Reeks ${k}: de lesmomenten botsen met elkaar`, refs);
      if (new Set(s.map((x) => x.loc)).size > 1) voeg("let", "reeks", `Reeks ${k} ligt op meerdere locaties`, refs);
    }

    // 5. Slechte matches tussen groepsvakken en instrumenten (jongeren, 2e en 3e graad)
    for (const lj of ["2.1", "2.2", "2.3", "2.4", "3.1", "3.2", "3.3"]) for (const stijl of ["klassiek", "jpr"]) {
      const m = matrix(lj, stijl);
      if (!m.groepen.length) { if (+lj[0] === 3 || stijl === "klassiek") voeg("fout", "match", `${lj} ${stijl === "jpr" ? "JPR" : "klassiek"}: geen enkele groep gevonden`, []); continue; }
      m.instr.forEach(([k, def], c) => {
        if (!m.cellen[0][c].totaal) return; // instrument zonder blokken: aparte melding
        const n = m.cellen.reduce((a, rij) => a + (rij[c].n > 0 ? 1 : 0), 0);
        if (n === 0) voeg("fout", "match", `${lj} · ${def.naam}: met geen enkele groep te combineren`, instrumentBlokken(stijl, k).map((b) => b.ref));
        else if (n === 1 && m.groepen.length > 2) voeg("let", "match", `${lj} · ${def.naam}: past maar bij één van de ${m.groepen.length} groepen`, instrumentBlokken(stijl, k).map((b) => b.ref));
      });
      m.groepen.forEach((gr, r) => {
        const nul = m.instr.filter((_, c) => m.cellen[r][c].totaal && m.cellen[r][c].n === 0).map(([, d]) => d.naam.replace(/ \(.*\)$/, ""));
        if (nul.length) voeg("let", "match", `${lj} · ${gr.naam}: botst met alle blokken van ${nul.join(", ")}`, gr.refs);
      });
    }
    for (const stijl of ["klassiek", "jpr"]) for (const [k, def] of Object.entries(R.INSTRUMENTEN[stijl] || {}))
      if (!instrumentBlokken(stijl, k).length) voeg("fout", "match", `${def.naam}: geen enkel instrumentblok`, []);

    PROBLEMEN = P;
    PER_RIJ = new Map();
    for (const p of P) for (const r of p.refs) {
      const k = r.col + ":" + r.i;
      if (!PER_RIJ.has(k)) PER_RIJ.set(k, []);
      PER_RIJ.get(k).push(p);
    }
  }

  // ---------- opslaan ----------
  let conceptTimer = null;
  function wijzig() {
    gewijzigd = true;
    clearTimeout(conceptTimer);
    conceptTimer = setTimeout(() => {
      try { localStorage.setItem("roosterwijzer-concept", JSON.stringify(R)); localStorage.setItem("roosterwijzer-concept-tijd", new Date().toISOString()); } catch (e) { /* vol of geblokkeerd */ }
      analyse(); renderMenu(); renderOpslag(); werkRijenBij();
    }, 250);
    renderOpslag();
  }

  async function bewaarServer() {
    const knop = $("#bewaar"); if (knop) knop.disabled = true;
    try {
      const r = await fetch("api/rooster", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(R), credentials: "same-origin" });
      if (!r.ok) throw new Error((await r.text()) || r.statusText);
      gewijzigd = false; bewaardOp = new Date();
      localStorage.removeItem("roosterwijzer-concept");
      melding("Bewaard. De publieke site toont nu dit rooster.", "ok");
    } catch (e) { melding("Opslaan mislukt: " + e.message, "fout"); }
    renderOpslag();
  }

  function download() {
    const blob = new Blob([window.roosterNaarJs(R)], { type: "text/javascript" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = "rooster.js"; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    gewijzigd = false; bewaardOp = new Date(); renderOpslag();
    melding("Gedownload. Vervang data/rooster.js door dit bestand om het rooster te publiceren.", "ok");
  }

  function importeer(bestand) {
    const lezer = new FileReader();
    lezer.onload = () => {
      try {
        let t = String(lezer.result).replace(/^\s*\/\*[\s\S]*?\*\//, "").trim().replace(/^window\.ROOSTER\s*=\s*/, "").replace(/;\s*$/, "");
        const d = JSON.parse(t);
        if (!d.GROEPSVAKKEN || !d.INSTRUMENT_BLOKKEN) throw new Error("geen roosterbestand");
        R = d; wijzig(); analyse(); render();
        melding("Bestand ingeladen. Controleer en bewaar.", "ok");
      } catch (e) { melding("Kon het bestand niet lezen: " + e.message, "fout"); }
    };
    lezer.readAsText(bestand);
  }

  let meldTimer;
  function melding(tekst, soort) {
    let el = $("#toast");
    if (!el) { el = document.createElement("div"); el.id = "toast"; el.setAttribute("role", "status"); document.body.appendChild(el); }
    el.className = "toast " + soort; el.textContent = tekst; el.hidden = false;
    clearTimeout(meldTimer); meldTimer = setTimeout(() => (el.hidden = true), 5000);
  }

  // ---------- zijbalk ----------
  function renderOpslag() {
    const st = gewijzigd ? `<span class="punt geel"></span> Niet bewaarde wijzigingen` : `<span class="punt groen"></span> ${bewaardOp ? "Bewaard om " + bewaardOp.toLocaleTimeString("nl-BE", { hour: "2-digit", minute: "2-digit" }) : modus === "server" ? "Gelijk met de server" : "Gelijk met data/rooster.js"}`;
    $("#opslag").innerHTML = `
      <p class="opslagstatus" role="status">${st}</p>
      <p class="opslagmodus">${modus === "server" ? "Verbonden met de server" : "Lokaal: wijzigingen blijven in deze browser tot je downloadt"}${conceptGeladen ? " · concept hersteld" : ""}</p>
      <div class="opslagknoppen">
        ${modus === "server" ? `<button type="button" id="bewaar" class="hoofdknop" ${gewijzigd ? "" : "disabled"}>${ic("bewaar")} Bewaren en publiceren</button>` : `<button type="button" id="download" class="hoofdknop">${ic("download")} Download rooster.js</button>`}
        <button type="button" id="voorbeeld">${ic("oog")} Voorbeeld</button>
        <button type="button" id="importeer">${ic("upload")} Importeren</button>
        ${gewijzigd || conceptGeladen ? `<button type="button" id="verwerp">${ic("terug")} Verwerpen</button>` : ""}
      </div>`;
  }

  const MENU = [["overzicht", "Overzicht"], ["matrix", "Matchmatrix"], ["week", "Weekbeeld"], ["-", "Lessen"], ...Object.entries(COLLECTIES).map(([k, v]) => [k, v.naam]), ["-", "Instellingen"], ["locaties", "Locaties en reistijd"]];

  function renderMenu() {
    const fouten = PROBLEMEN.filter((p) => p.niveau === "fout").length, let_ = PROBLEMEN.filter((p) => p.niveau === "let").length;
    const telCol = (c) => { let f = 0, w = 0; R[c].forEach((_, i) => { const p = PER_RIJ.get(c + ":" + i) || []; if (p.some((x) => x.niveau === "fout")) f++; else if (p.length) w++; }); return [f, w]; };
    $("#menu").innerHTML = MENU.map(([k, n]) => {
      if (k === "-") return `<p class="menukop">${n}</p>`;
      let badge = "";
      if (k === "overzicht") badge = (fouten ? `<span class="badge fout" aria-label="${fouten} fouten">${fouten}</span>` : "") + (let_ ? `<span class="badge let" aria-label="${let_} aandachtspunten">${let_}</span>` : "");
      else if (COLLECTIES[k]) { const [f, w] = telCol(k); badge = `<span class="teller">${R[k].length}</span>` + (f ? `<span class="badge fout" aria-label="${f} rijen met fouten">${f}</span>` : w ? `<span class="badge let" aria-label="${w} rijen met aandachtspunten">${w}</span>` : ""); }
      return `<button type="button" class="menuitem ${V.tab === k ? "aan" : ""}" data-tab="${k}" ${V.tab === k ? 'aria-current="page"' : ""}><span>${esc(n)}</span><span class="badges">${badge}</span></button>`;
    }).join("");
  }

  // ---------- hoofdvenster ----------
  function render() {
    renderMenu(); renderOpslag();
    const el = $("#inhoud");
    if (V.tab === "overzicht") el.innerHTML = overzicht();
    else if (V.tab === "matrix") el.innerHTML = matrixWeergave();
    else if (V.tab === "week") el.innerHTML = weekWeergave();
    else if (V.tab === "locaties") el.innerHTML = locatiesWeergave();
    else el.innerHTML = tabel(V.tab);
    if (V.markeer) {
      const rij = document.getElementById(`rij-${V.markeer.col}-${V.markeer.i}`);
      if (rij) { rij.classList.add("gemarkeerd"); rij.scrollIntoView({ block: "center" }); rij.tabIndex = -1; rij.focus({ preventScroll: true }); }
      V.markeer = null;
    }
  }

  function kop(titel, uitleg, rechts = "") {
    return `<header class="bkop"><div><h2>${esc(titel)}</h2>${uitleg ? `<p>${uitleg}</p>` : ""}</div>${rechts}</header>`;
  }

  function overzicht() {
    const groepen = [["overlap", "Overlappingen bij leerkrachten"], ["reistijd", "Te weinig reistijd tussen locaties"], ["match", "Slechte matches: groepsvak en instrument"], ["reeks", "Groepen met meerdere lesmomenten"], ["gegevens", "Ontbrekende of foute gegevens"], ["naam", "Mogelijke tikfouten in namen"], ["dubbel", "Dubbele regels"]];
    const fouten = PROBLEMEN.filter((p) => p.niveau === "fout").length, let_ = PROBLEMEN.length - fouten;
    let h = kop("Overzicht", "Alles wat het rooster onmogelijk of moeilijk maakt. Klik op een melding om naar de les te gaan.");
    h += `<div class="kpis">
      <div class="kpi ${fouten ? "fout" : "ok"}">${ic(fouten ? "fout" : "ok")}<b>${fouten}</b><span>fouten</span></div>
      <div class="kpi let">${ic("let")}<b>${let_}</b><span>aandachtspunten</span></div>
      <div class="kpi"><b>${alleLessen().length}</b><span>lessen en blokken</span></div>
      <div class="kpi"><b>${new Set(alleLessen().map((l) => naamSleutel(l.lkr)).filter(Boolean)).size}</b><span>leerkrachten</span></div>
    </div>`;
    h += `<div class="filters" role="group" aria-label="Filter">${[["alles", "Alles"], ["fout", "Enkel fouten"], ["let", "Enkel aandachtspunten"]].map(([k, l]) => `<button type="button" class="filterknop ${V.filter === k ? "aan" : ""}" data-filter="${k}" aria-pressed="${V.filter === k}">${l}</button>`).join("")}</div>`;
    for (const [soort, titel] of groepen) {
      const lijst = PROBLEMEN.filter((p) => p.soort === soort && (V.filter === "alles" || p.niveau === V.filter)).sort((a, b) => (a.niveau === "fout" ? 0 : 1) - (b.niveau === "fout" ? 0 : 1));
      if (!lijst.length) continue;
      h += `<section class="probgroep"><h3>${esc(titel)} <span class="teller">${lijst.length}</span></h3><ul class="problemen">` +
        lijst.map((p, i) => `<li><button type="button" class="probleem ${p.niveau}" data-prob="${PROBLEMEN.indexOf(p)}" ${p.refs.length ? "" : "disabled"}>${ic(p.niveau === "fout" ? "fout" : "let")}<span>${esc(p.tekst)}</span><span class="sr">${p.niveau === "fout" ? "fout" : "aandachtspunt"}</span></button></li>`).join("") + `</ul></section>`;
    }
    if (!PROBLEMEN.length) h += `<div class="allesok">${ic("ok")} Geen problemen gevonden.</div>`;
    h += `<div id="backups"></div>`;
    if (modus === "server") laadBackups();
    return h;
  }

  async function laadBackups() {
    try {
      const r = await fetch("api/backups", { credentials: "same-origin" });
      if (!r.ok) return;
      const lijst = await r.json();
      const el = $("#backups"); if (!el) return;
      el.innerHTML = `<section class="probgroep"><h3>Vorige versies <span class="teller">${lijst.length}</span></h3><p class="uitleg">Bij elke keer bewaren wordt een kopie gemaakt. Terugzetten laadt de versie in; daarna bewaar je opnieuw.</p><ul class="backups">` +
        lijst.slice(0, 20).map((b) => `<li><span>${esc(new Date(b.tijd).toLocaleString("nl-BE"))}</span><button type="button" data-backup="${esc(b.naam)}">${ic("terug")} Terugzetten</button></li>`).join("") + `</ul></section>`;
    } catch (e) { /* geen server */ }
  }

  function waaromNiet(gr, b, stijl, k) {
    const zelfdeDag = gr.sessies.filter((x) => x.dag === b.dag);
    const raak = zelfdeDag.find((x) => x.van < b.tot && x.tot > b.van);
    if (+V.matrixLj[0] === 3 && pastSamen(gr.sessies, [b])) return "geen passend ensemble ernaast";
    if (raak && raak.van <= b.van && raak.tot >= b.tot) return `valt volledig samen met ${raak.vak} (${fmt(raak.van)}–${fmt(raak.tot)})`;
    if (raak) return `botst met ${raak.vak} (${fmt(raak.van)}–${fmt(raak.tot)}) en er blijft geen uur over`;
    const dichtbij = zelfdeDag.find((x) => x.loc !== b.loc);
    if (dichtbij) return `te weinig tijd om van ${locNaam(dichtbij.loc)} naar ${locNaam(b.loc)} te gaan (±${reis(dichtbij.loc, b.loc)} min)`;
    return "geen vrij uur binnen het blok";
  }

  function matrixWeergave() {
    const m = matrix(V.matrixLj, V.matrixStijl);
    const g3 = +V.matrixLj[0] === 3;
    let h = kop("Matchmatrix", "");
    h += `<div class="uitlegkaart">
      <p><b>Vraag die de matrix beantwoordt:</b> kan een leerling uit deze groep dit instrument volgen, zonder dat de lessen botsen?</p>
      <ul>
        <li><b>Rijen</b> = de groepen van het gekozen leerjaar (${g3 ? "Muzieklab" : "MCV, met al hun lesmomenten"}).</li>
        <li><b>Kolommen</b> = de instrumenten.</li>
        <li><b>Getal</b> = aan hoeveel aanwezigheidsblokken van een instrumentleerkracht die leerling nog een lesuur kan krijgen naast de groepsles${g3 ? " én een passend ensemble" : ""}. Reistijd tussen locaties telt mee.</li>
      </ul>
      <p><b>Voorbeeld:</b> staat er 3 bij groep A en Piano, dan zijn er 3 pianoblokken waarin een leerling van groep A nog een uur kan krijgen.</p>
      <p class="kleuren"><span><i class="c0"></i><b>0</b> geen enkele mogelijkheid: verschuif de groep of voeg een instrumentblok toe</span>
        <span><i class="c1"></i><b>1</b> maar één mogelijkheid: loopt snel vol</span>
        <span><i class="c2"></i><b>2+</b> genoeg keuze</span>
        <span><i class="cleeg">–</i> instrument heeft geen blokken</span></p>
      <p>Klik op een cel om te zien welke blokken passen en waarom de andere niet.</p>
    </div>`;
    h += `<div class="matrixfilters">
      <label>Leerjaar <select id="mlj">${["2.1", "2.2", "2.3", "2.4", "3.1", "3.2", "3.3"].map((x) => `<option ${x === V.matrixLj ? "selected" : ""}>${x}</option>`).join("")}</select></label>
      <label>Instrumenten <select id="mstijl"><option value="klassiek" ${V.matrixStijl === "klassiek" ? "selected" : ""}>Klassiek</option><option value="jpr" ${V.matrixStijl === "jpr" ? "selected" : ""}>Jazz-Pop-Rock</option></select></label></div>`;
    if (!m.groepen.length) return h + `<p class="uitleg">Geen groepen voor dit leerjaar.</p>`;
    h += `<div class="matrixwrap" tabindex="0" role="region" aria-label="Matchmatrix"><table class="matrix"><caption class="sr">Aantal combineerbare instrumentblokken per groep (rijen) en instrument (kolommen)</caption><thead><tr><th scope="col">Groep</th>` +
      m.instr.map(([, d]) => `<th scope="col"><span>${esc(d.naam.replace(/ \(.*\)$/, ""))}</span></th>`).join("") + `</tr></thead><tbody>` +
      m.groepen.map((g, r) => `<tr><th scope="row"><button type="button" class="link" data-ref='${esc(JSON.stringify(g.refs[0]))}'>${esc(g.naam)}</button><small>${g.sessies.map((x) => `${x.dag} ${fmt(x.van)}`).join(" + ")}</small></th>` +
        m.cellen[r].map((c, k) => {
          const kl = !c.totaal ? "leeg" : c.n === 0 ? "c0" : c.n === 1 ? "c1" : "c2";
          const gekozen = V.matrixCel && V.matrixCel[0] === r && V.matrixCel[1] === k;
          return `<td class="${kl}">${c.totaal ? `<button type="button" class="celknop ${gekozen ? "aan" : ""}" data-cel="${r},${k}" aria-pressed="${gekozen}" aria-label="${esc(g.naam)}, ${esc(m.instr[k][1].naam)}: ${c.n} van ${c.totaal} blokken passen">${c.n}</button>` : "–"}</td>`;
        }).join("") + `</tr>`).join("") +
      `</tbody></table></div>`;
    // Detail van de gekozen cel
    if (V.matrixCel && m.groepen[V.matrixCel[0]] && m.instr[V.matrixCel[1]]) {
      const gr = m.groepen[V.matrixCel[0]], [k, def] = m.instr[V.matrixCel[1]];
      const blokken = instrumentBlokken(V.matrixStijl, k);
      const ens = g3 ? ensembles(V.matrixStijl, 3, k) : [];
      const past = (b) => g3 ? ens.some((e) => pastSamen(e.blok ? gr.sessies : [...gr.sessies, e], e.blok ? [e, b] : [b])) : pastSamen(gr.sessies, [b]);
      h += `<section class="celdetail" aria-live="polite"><h3>${esc(gr.naam)} × ${esc(def.naam)}</h3>
        <p class="uitleg">Lessen van de groep: ${gr.sessies.map((x) => `${DAGNAAM[x.dag]} ${fmt(x.van)}–${fmt(x.tot)} (${esc(locNaam(x.loc))})`).join(" en ")}</p><ul class="bloklijst">` +
        blokken.map((b) => { const ok = past(b); return `<li class="${ok ? "ok" : "nee"}">${ic(ok ? "ok" : "fout")}<span><b>${DAGNAAM[b.dag]} ${fmt(b.van)}–${fmt(b.tot)}</b> · ${esc(locNaam(b.loc))} · ${esc(b.lkr)}<small>${ok ? "past" : esc(waaromNiet(gr, b, V.matrixStijl, k))}</small></span><button type="button" class="link" data-ref='${esc(JSON.stringify(b.ref))}'>Bewerken</button></li>`; }).join("") +
        `</ul></section>`;
    }
    return h;
  }

  // ---------- weekbeeld per leerkracht, locatie of leerjaar ----------
  function weekWeergave() {
    const L = alleLessen().filter((l) => DAGEN.includes(l.dag) && !isNaN(l.van) && !isNaN(l.tot));
    const waarden = {
      lkr: [...new Map(L.filter((l) => l.lkr).map((l) => [naamSleutel(l.lkr), l.lkr])).values()].sort((a, b) => a.localeCompare(b)),
      loc: locIds(),
      lj: [...new Set(L.flatMap((l) => l.lj))].filter((x) => /^\d\.\d$/.test(x)).sort()
    };
    if (!waarden[V.weekSoort].includes(V.weekWaarde)) V.weekWaarde = waarden[V.weekSoort][0] || "";
    const sel = L.filter((l) => V.weekSoort === "lkr" ? naamSleutel(l.lkr) === naamSleutel(V.weekWaarde) : V.weekSoort === "loc" ? l.loc === V.weekWaarde : l.lj.includes(V.weekWaarde));
    let h = kop("Weekbeeld", "Bekijk de week van één leerkracht, locatie of leerjaar. Rood omrande lessen hebben een fout. Klik op een les om ze aan te passen.");
    h += `<div class="matrixfilters">
      <label>Toon <select id="wsoort"><option value="lkr" ${V.weekSoort === "lkr" ? "selected" : ""}>Leerkracht</option><option value="loc" ${V.weekSoort === "loc" ? "selected" : ""}>Locatie</option><option value="lj" ${V.weekSoort === "lj" ? "selected" : ""}>Leerjaar</option></select></label>
      <label>${V.weekSoort === "lkr" ? "Leerkracht" : V.weekSoort === "loc" ? "Locatie" : "Leerjaar"} <select id="wwaarde">${waarden[V.weekSoort].map((w) => `<option value="${esc(w)}" ${w === V.weekWaarde ? "selected" : ""}>${esc(V.weekSoort === "loc" ? locNaam(w) : w)}</option>`).join("")}</select></label>
      <span class="legende"><i class="kgroep"></i> groepsles <i class="kblok"></i> aanwezigheidsblok</span></div>`;
    if (!sel.length) return h + `<p class="uitleg">Geen lessen.</p>`;
    let min = Math.min(...sel.map((l) => l.van)), max = Math.max(...sel.map((l) => l.tot));
    min = Math.floor(min / 60) * 60; max = Math.ceil(max / 60) * 60;
    const PX = 1.1;
    let uren = ""; for (let m = min; m <= max; m += 60) uren += `<span class="uur" style="top:${(m - min) * PX}px">${m / 60} u</span>`;
    const kols = DAGEN.map((d) => {
      const z = sel.filter((l) => l.dag === d).sort((a, b) => a.van - b.van || b.tot - a.tot);
      const banen = []; const baanVan = new Map();
      for (const l of z) { let b = banen.findIndex((eind) => eind <= l.van); if (b < 0) { b = banen.length; banen.push(0); } banen[b] = l.tot; baanVan.set(l, b); }
      const n = Math.max(banen.length, 1);
      return `<div class="bkol"><div class="bkolkop">${DAGNAAM[d]}</div><div class="bkolbody" style="height:${(max - min) * PX + 8}px">` + z.map((l) => {
        const p = PER_RIJ.get(l.col + ":" + l.i) || [];
        const niv = p.some((x) => x.niveau === "fout") ? "fout" : p.length ? "let" : "";
        const b = baanVan.get(l);
        return `<button type="button" class="bles ${l.blok ? "blok" : ""} ${niv}" data-ref='${esc(JSON.stringify({ col: l.col, i: l.i }))}' style="top:${(l.van - min) * PX}px;height:${Math.max((l.tot - l.van) * PX - 2, 30)}px;left:calc(${(b / n) * 100}% + 2px);width:calc(${100 / n}% - 4px)" title="${esc(omschrijf(l) + " · " + l.lkr + (p.length ? "\n" + p.map((x) => "• " + x.tekst).join("\n") : ""))}">
          <b>${esc(l.vak)}</b><span>${fmt(l.van)}–${fmt(l.tot)}</span><span>${esc(V.weekSoort === "lkr" ? locNaam(l.loc) : l.lkr)}</span></button>`;
      }).join("") + `</div></div>`;
    }).join("");
    return h + `<div class="bweek"><div class="burenkol"><div class="bkolkop"></div><div class="bkolbody" style="height:${(max - min) * PX + 8}px">${uren}</div></div>${kols}</div>`;
  }

  // ---------- tabellen ----------
  function alleLeerkrachten() { return [...new Set(alleLessen().map((l) => l.lkr).filter(Boolean))].sort((a, b) => a.localeCompare(b)); }
  function alleInstrumentLessen() { return [...new Set(Object.values(R.INSTRUMENTEN).flatMap((s) => Object.values(s).flatMap((x) => x.lessen)))].sort(); }

  function cel(col, i, v, r) {
    const id = `c-${col}-${i}-${v.k}`;
    const lbl = `aria-label="${esc(v.l)}, rij ${i + 1}"`;
    const w = r[v.k];
    const data = `data-col="${col}" data-i="${i}" data-k="${v.k}" data-type="${v.type}"`;
    switch (v.type) {
      case "loc": return `<select id="${id}" ${data} ${lbl}>${locIds().map((l) => `<option value="${l}" ${l === w ? "selected" : ""}>${esc(locNaam(l))}</option>`).join("")}${R.LOCATIES[w] ? "" : `<option value="${esc(w)}" selected>? ${esc(w)}</option>`}</select>`;
      case "dag": return `<select id="${id}" ${data} ${lbl}>${DAGEN.map((d) => `<option value="${d}" ${d === w ? "selected" : ""}>${DAGNAAM[d]}</option>`).join("")}</select>`;
      case "tijd": return `<input id="${id}" type="time" step="900" value="${esc(w || "")}" ${data} ${lbl}>`;
      case "keuze": return `<select id="${id}" ${data} ${lbl}>${v.opties.map((o) => `<option value="${o}" ${o === (w || "") ? "selected" : ""}>${o || "—"}</option>`).join("")}</select>`;
      case "vink": return `<input id="${id}" type="checkbox" ${w ? "checked" : ""} ${data} ${lbl}>`;
      case "lijst": case "getallen": return `<input id="${id}" type="text" autocomplete="off" value="${esc((w || []).join(", "))}" ${data} ${lbl} ${v.k === "lj" ? 'placeholder="2.1, 2.2"' : ""}>`;
      case "lkr": return `<input id="${id}" type="text" autocomplete="off" value="${esc(w || "")}" ${data} ${lbl}>`;
      case "les": { const l = alleInstrumentLessen(); if (w && !l.includes(w)) l.unshift(w);
        return `<select id="${id}" ${data} ${lbl}>${w ? "" : `<option value="" selected>— kies —</option>`}${l.map((o) => `<option value="${esc(o)}" ${o === w ? "selected" : ""}>${esc(o)}</option>`).join("")}</select>`; }
      default: return `<input id="${id}" type="text" autocomplete="off" value="${esc(w || "")}" ${data} ${lbl}>`;
    }
  }

  function rijStatus(col, i) {
    const p = PER_RIJ.get(col + ":" + i) || [];
    const niv = p.some((x) => x.niveau === "fout") ? "fout" : p.length ? "let" : "";
    return { niv, p };
  }

  function statusCel(col, i) {
    const { niv, p } = rijStatus(col, i);
    if (!niv) return `<span class="status ok" title="Geen problemen"><span class="sr">Geen problemen</span></span>`;
    return `<button type="button" class="status ${niv}" data-uitleg="${col}:${i}" aria-label="${p.length} ${niv === "fout" ? "probleem" : "aandachtspunt"}${p.length > 1 ? "en" : ""}: ${esc(p.map((x) => x.tekst).join(". "))}" title="${esc(p.map((x) => "• " + x.tekst).join("\n"))}">${ic(niv === "fout" ? "fout" : "let")}</button>`;
  }

  function tabel(col) {
    const def = COLLECTIES[col];
    const z = V.zoek.toLowerCase();
    const rijen = R[col].map((r, i) => ({ r, i })).filter(({ r }) => !z || JSON.stringify(r).toLowerCase().includes(z));
    let h = kop(def.naam, def.uitleg || "", `<div class="tabelacties">
      <label class="zoek">${ic("zoek")}<input type="search" id="zoek" value="${esc(V.zoek)}" placeholder="Zoeken" aria-label="Zoeken in ${esc(def.naam)}"></label>
      <button type="button" class="hoofdknop" id="nieuw">${ic("plus")} Rij toevoegen</button></div>`);
    h += `<div class="tabelwrap" tabindex="0" role="region" aria-label="Tabel ${esc(def.naam)}"><table class="data"><caption class="sr">${esc(def.naam)}: ${rijen.length} rijen</caption><colgroup><col class="kol-status">${def.velden.map((v) => `<col class="kol-${v.type}${v.smal ? " kol-smal" : ""}">`).join("")}<col class="kol-acties"></colgroup><thead><tr><th scope="col"><span class="sr">Status</span></th>` +
      def.velden.map((v) => `<th scope="col">${esc(v.l)}</th>`).join("") + `<th scope="col"><span class="sr">Acties</span></th></tr></thead><tbody>` +
      rijen.map(({ r, i }) => `<tr id="rij-${col}-${i}" class="${rijStatus(col, i).niv}"><td class="statuscel">${statusCel(col, i)}</td>` +
        def.velden.map((v) => `<td class="veld-${v.type}">${cel(col, i, v, r)}</td>`).join("") +
        `<td class="rijacties"><button type="button" class="ikoon" data-kopie="${i}" aria-label="Rij ${i + 1} dupliceren" title="Dupliceren">${ic("kopie")}</button><button type="button" class="ikoon" data-wis="${i}" aria-label="Rij ${i + 1} verwijderen" title="Verwijderen">${ic("prullenbak")}</button></td></tr>`).join("") +
      `</tbody></table></div>`;
    if (!rijen.length) h += `<p class="uitleg">Geen rijen${z ? " voor deze zoekopdracht" : ""}.</p>`;
    return h;
  }

  // Na een wijziging enkel de statusbolletjes bijwerken (zo blijft de focus in het veld)
  function werkRijenBij() {
    if (!COLLECTIES[V.tab]) { if (V.tab !== "locaties") render(); return; }
    document.querySelectorAll("tr[id^='rij-']").forEach((tr) => {
      const [, col, i] = tr.id.match(/^rij-(.+)-(\d+)$/);
      const s = rijStatus(col, +i);
      tr.className = s.niv;
      tr.querySelector(".statuscel").innerHTML = statusCel(col, +i);
    });
  }

  function locatiesWeergave() {
    const ids = locIds();
    let h = kop("Locaties en reistijd", "Geschatte verplaatsingstijd in minuten tussen twee locaties. Wordt gebruikt om te controleren of leerlingen en leerkrachten op tijd kunnen zijn.");
    h += `<h3 class="subkop">Namen van de locaties</h3><p class="uitleg">De code (grijs) gebruikt het rooster intern; de naam zien leerlingen.</p><div class="locs">` + ids.map((id) => `<label>Naam van locatie <code>${esc(id)}</code><input type="text" data-locnaam="${id}" value="${esc(locNaam(id))}" aria-label="Naam van locatie ${esc(id)}"></label>`).join("") + `</div>`;
    h += `<label class="standaard">Standaard reistijd (als niets is ingevuld) <input type="number" min="0" max="120" id="standaardreis" value="${R.STANDAARD_REISTIJD}"> min</label>`;
    h += `<h3 class="subkop">Reistijd tussen twee locaties</h3><p class="uitleg">Leeg laten = standaard reistijd (${R.STANDAARD_REISTIJD} min).</p><div class="reislijst">`;
    ids.forEach((a, x) => ids.forEach((b, y) => {
      if (y <= x) return;
      const w = R.REISTIJD[a + "-" + b] ?? R.REISTIJD[b + "-" + a] ?? "";
      const id = `reis-${a}-${b}`;
      h += `<div class="reisrij"><label for="${id}">${esc(locNaam(a))} <span aria-hidden="true">↔</span><span class="sr"> en </span> ${esc(locNaam(b))}</label><span class="reisveld"><input id="${id}" type="number" min="0" max="120" inputmode="numeric" data-reis="${a}-${b}" value="${w}" placeholder="${R.STANDAARD_REISTIJD}"> min</span></div>`;
    }));
    h += `</div>`;
    return h;
  }

  // ---------- gebeurtenissen ----------
  function springNaar(ref) {
    if (!ref || !COLLECTIES[ref.col]) return;
    V.tab = ref.col; V.zoek = ""; V.markeer = ref; render();
  }

  function bind() {
    $("#menu").addEventListener("click", (e) => { const b = e.target.closest("[data-tab]"); if (b) { V.tab = b.dataset.tab; V.zoek = ""; render(); $("#hoofd").scrollTop = 0; window.scrollTo(0, 0); $("#inhoud h2")?.focus?.(); } });

    $("#opslag").addEventListener("click", (e) => {
      const b = e.target.closest("button"); if (!b) return;
      if (b.id === "bewaar") bewaarServer();
      if (b.id === "download") download();
      if (b.id === "importeer") $("#importbestand").click();
      if (b.id === "voorbeeld") { try { localStorage.setItem("roosterwijzer-concept", JSON.stringify(R)); } catch (x) { /* */ } window.open("index.html?concept", "_blank", "noopener"); }
      if (b.id === "verwerp" && confirm("Alle niet bewaarde wijzigingen verwerpen?")) {
        localStorage.removeItem("roosterwijzer-concept"); conceptGeladen = false; gewijzigd = false;
        start(true);
      }
    });
    $("#importbestand").addEventListener("change", (e) => { if (e.target.files[0]) importeer(e.target.files[0]); e.target.value = ""; });

    const inh = $("#inhoud");
    inh.addEventListener("click", (e) => {
      const p = e.target.closest("[data-prob]");
      if (p) { const pr = PROBLEMEN[+p.dataset.prob]; springNaar(pr.refs.find((r) => COLLECTIES[r.col])); return; }
      const r = e.target.closest("[data-ref]");
      if (r) { springNaar(JSON.parse(r.dataset.ref)); return; }
      const mc = e.target.closest("[data-cel]");
      if (mc) { const [r, k] = mc.dataset.cel.split(",").map(Number); V.matrixCel = V.matrixCel && V.matrixCel[0] === r && V.matrixCel[1] === k ? null : [r, k]; render(); const d = $(".celdetail"); if (d) d.scrollIntoView({ block: "nearest", behavior: "smooth" }); const b = document.querySelector(`[data-cel="${r},${k}"]`); if (b) b.focus({ preventScroll: true }); return; }
      const f = e.target.closest("[data-filter]");
      if (f) { V.filter = f.dataset.filter; render(); return; }
      const bk = e.target.closest("[data-backup]");
      if (bk) { laadBackup(bk.dataset.backup); return; }
      if (e.target.closest("#nieuw")) {
        const col = V.tab, def = COLLECTIES[col];
        const leeg = {}; for (const v of def.velden) leeg[v.k] = v.type === "lijst" || v.type === "getallen" ? [] : v.type === "loc" ? "kortrijk" : v.type === "dag" ? "wo" : v.type === "vink" ? false : v.k === "van" ? "16:00" : v.k === "tot" ? "17:00" : "";
        for (const k of Object.keys(leeg)) if (leeg[k] === "" || leeg[k] === false) delete leeg[k];
        R[col].push(leeg); V.zoek = ""; wijzig(); analyse(); V.markeer = { col, i: R[col].length - 1 }; render(); return;
      }
      const k = e.target.closest("[data-kopie]");
      if (k) { const i = +k.dataset.kopie; R[V.tab].splice(i + 1, 0, kopie(R[V.tab][i])); wijzig(); analyse(); V.markeer = { col: V.tab, i: i + 1 }; render(); return; }
      const w = e.target.closest("[data-wis]");
      if (w) {
        const i = +w.dataset.wis, r0 = R[V.tab][i];
        if (confirm(`Deze rij verwijderen?\n\n${r0.vak || r0.les || ""} · ${DAGNAAM[r0.dag] || ""} ${r0.van || ""}–${r0.tot || ""} · ${r0.lkr || ""}`)) { R[V.tab].splice(i, 1); wijzig(); analyse(); render(); }
        return;
      }
      const u = e.target.closest("[data-uitleg]");
      if (u) { melding((PER_RIJ.get(u.dataset.uitleg) || []).map((x) => x.tekst).join(" · "), "info"); }
    });

    inh.addEventListener("input", (e) => {
      const x = e.target;
      if (x.id === "zoek") { V.zoek = x.value; const pos = x.selectionStart; render(); const z = $("#zoek"); z.focus(); z.setSelectionRange(pos, pos); return; }
      if (x.dataset.col && (x.type === "text" || x.type === "time")) { zetWaarde(x); }
    });
    inh.addEventListener("change", (e) => {
      const x = e.target;
      if (x.dataset.col) { zetWaarde(x); return; }
      if (x.id === "mlj") { V.matrixLj = x.value; V.matrixCel = null; render(); }
      if (x.id === "mstijl") { V.matrixStijl = x.value; V.matrixCel = null; render(); }
      if (x.id === "wsoort") { V.weekSoort = x.value; V.weekWaarde = ""; render(); }
      if (x.id === "wwaarde") { V.weekWaarde = x.value; render(); }
      if (x.dataset.locnaam) { R.LOCATIES[x.dataset.locnaam].naam = x.value; wijzig(); }
      if (x.id === "standaardreis") { R.STANDAARD_REISTIJD = +x.value || 0; wijzig(); }
      if (x.dataset.reis) {
        const [a, b] = x.dataset.reis.split("-");
        delete R.REISTIJD[b + "-" + a];
        if (x.value === "") delete R.REISTIJD[a + "-" + b]; else R.REISTIJD[a + "-" + b] = +x.value;
        wijzig();
      }
    });
    window.addEventListener("beforeunload", (e) => { if (gewijzigd && modus === "server") { e.preventDefault(); e.returnValue = ""; } });
  }

  function zetWaarde(x) {
    const r = R[x.dataset.col][+x.dataset.i], k = x.dataset.k, t = x.dataset.type;
    let v;
    if (t === "vink") v = x.checked;
    else if (t === "lijst") v = x.value.split(/[,;]+/).map((s) => s.trim()).filter(Boolean);
    else if (t === "getallen") v = x.value.split(/[,;\s]+/).map((s) => +s).filter((n) => !isNaN(n) && n > 0);
    else v = x.value.trim();
    if (v === "" || v === false || (Array.isArray(v) && !v.length && t === "getallen")) delete r[k]; else r[k] = v;
    wijzig();
  }

  async function laadBackup(naam) {
    try {
      const r = await fetch("api/backups/" + encodeURIComponent(naam), { credentials: "same-origin" });
      if (!r.ok) throw new Error(r.statusText);
      R = await r.json(); gewijzigd = true; analyse(); render();
      melding("Vorige versie ingeladen. Klik op \"Bewaren en publiceren\" om ze terug te zetten.", "ok");
    } catch (e) { melding("Kon de versie niet laden: " + e.message, "fout"); }
  }

  // ---------- opstart ----------
  async function start(negeerConcept) {
    try {
      const r = await fetch("api/rooster", { credentials: "same-origin", cache: "no-store" });
      if (r.ok && (r.headers.get("content-type") || "").includes("json")) { R = await r.json(); modus = "server"; }
    } catch (e) { /* geen server: lokaal werken */ }
    if (modus === "lokaal") R = kopie(window.ROOSTER);
    conceptGeladen = false;
    if (!negeerConcept) {
      try {
        const c = localStorage.getItem("roosterwijzer-concept");
        if (c) { R = JSON.parse(c); conceptGeladen = true; gewijzigd = true; }
      } catch (e) { /* */ }
    }
    analyse(); render();
  }

  bind();
  start(false);
  window.__BH = { get R() { return R; }, analyse: () => { analyse(); return PROBLEMEN; } };
})();
