/*
  Roosterwijzer – beheer: kern (opslag, aanmelden, ongedaan maken, menu)
  Onderdelen staan in beheer-week.js, beheer-tabellen.js en beheer-analyse.js.
*/
(function () {
  "use strict";
  const RW = window.RW;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  const PAD = {
    terug: '<path d="M9 14L4 9l5-5"/><path d="M4 9h11a5 5 0 010 10h-1"/>',
    vooruit: '<path d="M15 14l5-5-5-5"/><path d="M20 9H9a5 5 0 000 10h1"/>',
    bewaar: '<path d="M5 3h11l3 3v15H5z"/><path d="M8 3v5h8V3M8 21v-7h8v7"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    print: '<path d="M6 9V3h12v6"/><rect x="4" y="9" width="16" height="8" rx="2"/><path d="M7 14h10v7H7z"/>',
    download: '<path d="M12 4v11m-5-5l5 5 5-5"/><path d="M4 20h16"/>',
    upload: '<path d="M12 20V9m-5 5l5-5 5 5"/><path d="M4 4h16"/>',
    kalender: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    lijst: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
    boek: '<path d="M4 4h6a3 3 0 013 3v13a2 2 0 00-2-2H4zM20 4h-6a3 3 0 00-3 3v13a2 2 0 012-2h7z"/>',
    raster: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
    pin: '<path d="M12 21s-7-6.2-7-12a7 7 0 0114 0c0 5.8-7 12-7 12z"/><circle cx="12" cy="9" r="2.5"/>',
    vlag: '<path d="M5 21V4m0 0h11l-2 4 2 4H5"/>',
    persoon: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>',
    mensen: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0113 0"/><path d="M16 4.5a3.5 3.5 0 010 7M18 14a6 6 0 014 6"/>',
    alarm: '<path d="M12 3l9.5 17h-19z"/><path d="M12 10v4M12 17.5h.01"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7.5h.01"/>',
    vink: '<path d="M5 12.5l4.5 4.5L19 7"/>',
    kruis: '<path d="M6 6l12 12M18 6L6 18"/>',
    vuilbak: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
    kopie: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 00-1-1H5a1 1 0 00-1 1v10a1 1 0 001 1h3"/>',
    oog: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    uit: '<path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10"/>',
    pijl: '<path d="M15 18l-6-6 6-6"/>',
    raket: '<path d="M5 15c-1.5 1.5-2 5-2 5s3.5-.5 5-2"/><path d="M9 15l-3-3c2-6 8-9 14-9 0 6-3 12-9 14z"/><circle cx="15" cy="9" r="1.5"/>',
    slot: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 018 0v4"/>'
  };
  const ic = (n, klasse = "") => `<svg class="ic ${klasse}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${PAD[n] || ""}</svg>`;

  // NMBS-achtige bezettingsaanduiding: vier figuurtjes, gevuld volgens niveau
  function bezettingHtml(b, metTekst = true) {
    const z = RW.BEZETTING[b] || RW.BEZETTING.groen;
    const n = z.niveau;
    const persoon = (aan) => `<svg viewBox="0 0 10 16" class="${aan ? "aan" : ""}" aria-hidden="true"><circle cx="5" cy="3.2" r="2.6"/><path d="M1 15.5V9.5a4 4 0 018 0v6z"/></svg>`;
    return `<span class="bezetting b-${b || "groen"}" title="${esc(z.naam)}"><span class="poppetjes">${[1, 2, 3, 4].map((i) => persoon(i <= n)).join("")}</span>${metTekst ? `<span class="bezettingtekst">${esc(z.naam)}</span>` : `<span class="sr">${esc(z.naam)}</span>`}</span>`;
  }

  // ---------- toestand ----------
  const B = {
    modus: "lokaal", magicLink: false, ik: null, store: null, jaar: null,
    weergave: "overzicht", terug: [], vooruit: [], vuil: false, bewaarTimer: null, laatstBewaard: null, fout: null,
    filters: { domeinen: [], doelgroepen: [], richtingen: [], leerjaren: [], locaties: [], groep: true, individueel: true, lkr: "", zoek: "" },
    gebruikers: [], backups: [], laatsteBackup: null
  };
  const J = () => B.store && B.store.jaren[B.jaar];

  // ---------- opslag ----------
  const LOKAAL = "roosterwijzer-store";
  async function vraag(url, opties = {}) {
    const r = await fetch(url, { credentials: "same-origin", headers: { "Content-Type": "application/json" }, ...opties, body: opties.body ? JSON.stringify(opties.body) : undefined });
    let d = null; try { d = await r.json(); } catch (e) {}
    if (!r.ok) throw Object.assign(new Error((d && d.fout) || "Fout " + r.status), { status: r.status });
    return d;
  }
  function leegStore() { return { versie: 2, gepubliceerd: null, jaren: {} }; }
  function laadLokaal() { try { return JSON.parse(localStorage.getItem(LOKAAL)) || leegStore(); } catch (e) { return leegStore(); } }
  function bewaarLokaal() { try { localStorage.setItem(LOKAAL, JSON.stringify(B.store)); return true; } catch (e) { toast("Bewaren in deze browser lukte niet: " + e.message); return false; } }

  async function bewaar() {
    clearTimeout(B.bewaarTimer);
    if (!J()) return;
    if (B.modus === "lokaal") { if (bewaarLokaal()) { B.vuil = false; B.laatstBewaard = new Date(); } tekenOpslag(); return; }
    try {
      B.bezig = true; B.laatstePoging = Date.now(); tekenOpslag();
      const r = await vraag("/api/jaren/" + B.jaar, { method: "PUT", body: J() });
      J().status = r.status; B.vuil = false; B.laatstBewaard = new Date(); B.fout = null;
    } catch (e) { B.fout = e.message; if (e.status === 401) return toonAanmelden(); }
    B.bezig = false; tekenOpslag();
  }
  // Concepten bewaren automatisch; het gepubliceerde jaar enkel na een klik (het is meteen publiek)
  // Op Cloudflare telt elke bewaring (gratis plan: 1000 per dag), dus bewaren we gebundeld:
  // 4 seconden na de laatste wijziging, en hoogstens om de 20 seconden.
  function plan() {
    B.vuil = true; tekenOpslag(); noodkopie();
    clearTimeout(B.bewaarTimer);
    if (!J() || J().status === "gepubliceerd") return;
    const wacht = B.modus === "server" ? Math.max(4000, 20000 - (Date.now() - (B.laatstePoging || 0))) : 800;
    B.bewaarTimer = setTimeout(bewaar, wacht);
  }
  // Noodkopie in deze browser, zodat er nooit werk verloren gaat (bv. als de server even niet bewaart)
  function noodkopie() {
    if (B.modus !== "server" || !J()) return;
    try { localStorage.setItem("roosterwijzer-noodkopie", JSON.stringify({ tijd: Date.now(), jaar: J() })); } catch (e) {}
  }

  // ---------- ongedaan maken ----------
  const MAX_STAPPEN = 40;
  function wijzig(label, fn, { teken = true } = {}) {
    const j = J(); if (!j) return;
    B.terug.push({ label, data: JSON.stringify(j) });
    if (B.terug.length > MAX_STAPPEN) B.terug.shift();
    B.vooruit = [];
    fn(j);
    plan();
    if (!teken) return;
    // Na het aanpassen van een veld (Tab of Enter) eerst de focus laten verspringen naar het
    // volgende veld en pas dan hertekenen, zodat je vlot verder kan typen.
    // (Bij Tab staat de focus tijdens "change" al op body, dus kijken we naar het event zelf.)
    const ev = window.event, doel = ev && ev.target;
    if (ev && ev.type === "change" && doel && doel.closest && doel.closest("#inhoud, #paneel")) setTimeout(render, 0);
    else render();
  }
  function stap(van, naar, woord) {
    const s = van.pop(); if (!s) return;
    naar.push({ label: s.label, data: JSON.stringify(J()) });
    B.store.jaren[B.jaar] = JSON.parse(s.data);
    plan(); render();
    toast(`${woord}: ${s.label}`);
  }
  const ongedaan = () => stap(B.terug, B.vooruit, "Ongedaan gemaakt");
  const opnieuw = () => stap(B.vooruit, B.terug, "Opnieuw gedaan");
  document.addEventListener("keydown", (e) => {
    if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== "z" && e.key.toLowerCase() !== "y") return;
    const t = e.target;
    if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT") && !t.closest("[data-geenveldundo]")) return; // laat de browser tekst ongedaan maken
    if (!J()) return;
    e.preventDefault();
    if (e.key.toLowerCase() === "y" || e.shiftKey) opnieuw(); else ongedaan();
  });

  // ---------- meldingen ----------
  let toastTimer;
  function toast(t) { const el = $("#toast"); el.textContent = t; el.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => (el.hidden = true), 3500); }

  // ---------- focus behouden bij hertekenen ----------
  // Focus én cursorpositie bewaren bij hertekenen (anders selecteert Safari de hele tekst
  // in een zoekveld en overschrijft je volgende letter alles wat je al typte)
  function focusSleutel() {
    const a = document.activeElement;
    if (!a || !a.dataset || !a.dataset.f) return null;
    let start = null, eind = null;
    try { if (typeof a.selectionStart === "number") { start = a.selectionStart; eind = a.selectionEnd; } } catch (e) {}
    return { k: a.dataset.f, start, eind };
  }
  function herstelFocus(f) {
    if (!f) return;
    const el = document.querySelector(`[data-f="${CSS.escape(f.k)}"]`);
    if (!el) return;
    el.focus({ preventScroll: true });
    if (f.start != null) { try { el.setSelectionRange(f.start, f.eind); } catch (e) {} }
  }

  // ---------- zijbalk ----------
  const MENU = [
    { kop: "Schooljaar" },
    { id: "overzicht", naam: "Overzicht", ic: "alarm" },
    { id: "weekrooster", naam: "Weekrooster", ic: "kalender" },
    { id: "lessen", naam: "Lessen", ic: "lijst" },
    { id: "combinaties", naam: "Combinaties", ic: "raster" },
    { kop: "Instellingen" },
    { id: "leerplan", naam: "Leerplan", ic: "boek" },
    { id: "leerkrachten", naam: "Leerkrachten", ic: "persoon" },
    { id: "locaties", naam: "Locaties", ic: "pin" },
    { kop: "Algemeen" },
    { id: "schooljaren", naam: "Schooljaren & publiceren", ic: "vlag" },
    { id: "gebruikers", naam: "Gebruikers", ic: "mensen" }
  ];
  const STATUS = { concept: "Concept · niet publiek", gepubliceerd: "Gepubliceerd · publiek", archief: "Archief" };

  function tekenJaar() {
    const el = $("#jaarkaart");
    const namen = Object.keys(B.store.jaren).sort().reverse();
    if (!namen.length) { el.innerHTML = `<p class="jaarleeg">Nog geen schooljaar. Maak er een aan bij <b>Schooljaren</b>.</p>`; return; }
    const j = J();
    el.innerHTML = `<label class="veldlabel" for="jaarkeuze">Je werkt aan</label>
      <div class="select"><select id="jaarkeuze" data-f="jaarkeuze">${namen.map((n) => `<option value="${n}" ${n === B.jaar ? "selected" : ""}>${n}${B.store.gepubliceerd === n ? " (publiek)" : ""}</option>`).join("")}</select><svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></div>
      <span class="statuslabel s-${j.status}">${STATUS[j.status] || j.status}</span>`;
    $("#jaarkeuze").onchange = async (e) => {
      if (B.vuil) await bewaar();
      kiesJaar(e.target.value); render();
    };
  }
  function kiesJaar(n) {
    B.jaar = n; B.terug = []; B.vooruit = []; B.vuil = false; try { localStorage.setItem("roosterwijzer-beheerjaar", n); } catch (e) {}
    // Nieuwe standaarden (bv. een extra locatie) in concepten doorvoeren
    const j = B.store.jaren[n];
    if (j && j.status !== "gepubliceerd" && RW.bijwerken(j)) setTimeout(plan, 0);
  }

  function tekenOpslag() {
    const el = $("#opslag"); if (!el) return;
    const j = J();
    if (!j) { el.hidden = true; return; }
    el.hidden = false;
    const publiek = j.status === "gepubliceerd";
    let status;
    if (B.fout) status = `<span class="punt rood"></span> Niet bewaard: ${esc(B.fout)}`;
    else if (B.bezig) status = `<span class="punt geel"></span> Bezig met bewaren…`;
    else if (B.vuil) status = publiek ? `<span class="punt geel"></span> Niet bewaard · nog niet publiek` : `<span class="punt geel"></span> Wijzigingen…`;
    else status = `<span class="punt groen"></span> Alles bewaard${B.laatstBewaard ? " om " + B.laatstBewaard.toLocaleTimeString("nl-BE", { hour: "2-digit", minute: "2-digit" }) : ""}`;
    const t = B.terug[B.terug.length - 1], v = B.vooruit[B.vooruit.length - 1];
    el.innerHTML = `<div class="opslagstatus" aria-live="polite">${status}</div>
      <div class="opslagmodus">${B.modus === "server" ? (publiek ? "Dit jaar is publiek: wijzigingen worden pas zichtbaar als je bewaart." : "Concept: wordt automatisch bewaard, maar is niet publiek.") : "Lokale modus: bewaard in deze browser."}</div>
      <div class="ongedaanrij">
        <button type="button" id="ongedaan" data-f="ongedaan" ${t ? "" : "disabled"} title="${t ? "Ongedaan maken: " + esc(t.label) : "Niets om ongedaan te maken"} (Ctrl/Cmd+Z)">${ic("terug")}<span class="label">Ongedaan</span></button>
        <button type="button" id="opnieuw" data-f="opnieuw" ${v ? "" : "disabled"} title="${v ? "Opnieuw: " + esc(v.label) : "Niets om opnieuw te doen"} (Ctrl/Cmd+Shift+Z)">${ic("vooruit")}<span class="label">Opnieuw</span></button>
      </div>
      <p class="sr" aria-live="polite">${t ? B.terug.length + " stappen om ongedaan te maken." : ""}</p>
      ${publiek || B.modus === "lokaal" || B.fout || B.vuil ? `<button type="button" class="hoofdknop" id="bewaar" data-f="bewaar" ${B.vuil || B.fout ? "" : "disabled"}>${ic("bewaar")} <span class="label">${publiek && B.modus === "server" ? "Bewaren (meteen publiek)" : "Bewaren"}</span></button>` : ""}`;
    $("#ongedaan").onclick = ongedaan;
    $("#opnieuw").onclick = opnieuw;
    const bk = $("#bewaar");
    if (bk) bk.onclick = () => {
      if (publiek && B.modus === "server" && !confirm("Dit schooljaar is publiek. Je wijzigingen zijn meteen zichtbaar voor iedereen. Bewaren?")) return;
      bewaar();
    };
  }

  function tekenMenu() {
    const el = $("#menu");
    const telling = { overzicht: J() ? window.BH.analyse(J()).filter((p) => p.ernst === "fout").length : 0, lessen: J() ? J().lessen.length : 0 };
    el.innerHTML = MENU.map((m) => m.kop ? `<div class="menukop">${m.kop}</div>` :
      `<button type="button" class="menuitem ${B.weergave === m.id ? "aan" : ""}" data-w="${m.id}" data-f="menu-${m.id}" ${B.weergave === m.id ? 'aria-current="page"' : ""} ${!J() && !["schooljaren", "gebruikers"].includes(m.id) ? "disabled" : ""}>
        <span class="menunaam" title="${m.naam}">${ic(m.ic)} <span class="label">${m.naam}</span></span>
        ${m.id === "overzicht" && telling.overzicht ? `<span class="badge fout" title="${telling.overzicht} problemen">${telling.overzicht}<span class="sr"> problemen</span></span>` : ""}
        ${m.id === "lessen" ? `<span class="teller">${telling.lessen}</span>` : ""}
      </button>`).join("");
    $$(".menuitem", el).forEach((b) => (b.onclick = () => { B.weergave = b.dataset.w; sluitPaneel(); render(); $("#hoofd").focus(); }));
  }

  function tekenGebruiker() {
    const el = $("#gebruiker");
    if (B.modus !== "server" || !B.ik) { el.innerHTML = `<p class="klein">Lokale modus · alles staat in deze browser, zonder aanmelding.</p>`; return; }
    el.innerHTML = `<div><b>${esc(B.ik.naam || B.ik.email)}</b><span>${esc(B.ik.email)} · ${B.ik.rol}</span></div>
      <button type="button" id="afmelden" title="Afmelden">${ic("uit")}<span class="sr">Afmelden</span></button>`;
    $("#afmelden").onclick = async () => { await vraag("/api/afmelden", { method: "POST" }).catch(() => {}); location.reload(); };
  }

  // ---------- smalle zijbalk (burger) ----------
  function zetSmal(smal) {
    document.body.classList.toggle("smal", smal);
    const b = $("#burger"); if (!b) return;
    b.setAttribute("aria-expanded", String(!smal));
    b.title = smal ? "Menu groter maken" : "Menu verkleinen";
    b.querySelector(".sr").textContent = b.title;
    try { localStorage.setItem("roosterwijzer-smal", smal ? "1" : ""); } catch (e) {}
  }
  document.addEventListener("click", (e) => { if (e.target.closest("#burger")) { zetSmal(!document.body.classList.contains("smal")); const k = $("#b-kalender"); if (k) BH.render(); } });

  // ---------- versie: wanneer is deze versie gepusht, en is er een nieuwere? ----------
  async function toonVersie() {
    const el = $("#versie"), V = window.RW_VERSIE; if (!el || !V) return;
    const fmtTijd = (iso) => new Date(iso).toLocaleString("nl-BE", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
    // De versietekst opent de lijst met wijzigingen
    const knop = (punt, tekst, titel) => { el.innerHTML = `<button type="button" class="versieknop" id="versie-knop" title="${esc(titel)} · klik voor wat er veranderde"><span class="punt ${punt}"></span><span class="label">${tekst}</span></button>`; $("#versie-knop").onclick = toonWijzigingen; };
    knop("grijs", `Versie van ${fmtTijd(V.tijd)}`, "Versie van " + fmtTijd(V.tijd));
    if (!V.repo) return;
    try {
      const r = await fetch(`https://raw.githubusercontent.com/${V.repo}/main/js/versie.js?t=${Date.now()}`, { cache: "no-store" });
      if (!r.ok) return;
      const m = (await r.text()).match(/"id":\s*"([^"]+)"[\s\S]*?"tijd":\s*"([^"]+)"/);
      if (!m) return;
      // GitHub bewaart dit bestand tot 5 minuten in een cache: een oudere versie daar betekent niet dat jij achterloopt
      if (m[1] === V.id || m[2] <= V.tijd) knop("groen", `Laatste versie · ${fmtTijd(V.tijd)}`, "Je werkt met de laatste versie, van " + fmtTijd(V.tijd));
      else { knop("geel", `Nieuwere versie van ${fmtTijd(m[2])}`, "Er is een nieuwere versie, van " + fmtTijd(m[2])); el.insertAdjacentHTML("beforeend", `<button type="button" class="linkknop licht" id="herlaad">herladen</button>`); $("#herlaad").onclick = () => location.reload(); }
    } catch (e) { /* offline of geblokkeerd: enkel de versie tonen */ }
  }

  // Wijzigingen per dag, nieuwste eerst
  function toonWijzigingen() {
    const L = window.RW_WIJZIGINGEN || [];
    const dag = (iso) => new Date(iso).toLocaleDateString("nl-BE", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
    const uur = (iso) => new Date(iso).toLocaleTimeString("nl-BE", { hour: "2-digit", minute: "2-digit" });
    const perDag = [];
    for (const x of L) { const d = dag(x.t); const laatst = perDag[perDag.length - 1]; if (laatst && laatst.d === d) laatst.l.push(x); else perDag.push({ d, l: [x] }); }
    openDialoog(`<h2 id="dialoog-titel">Wat is er veranderd?</h2>
      <div class="wijzigingen">${perDag.length ? perDag.map((g) => `<section><h3>${esc(g.d)}</h3><ul>${g.l.map((x) => `<li><time datetime="${esc(x.t)}">${uur(x.t)}</time><span>${esc(x.s)}</span></li>`).join("")}</ul></section>`).join("") : "<p>Nog geen wijzigingen bekend.</p>"}</div>
      <div class="dialoogacties"><button type="button" id="wz-sluit" class="donker" autofocus>Sluiten</button></div>`, (k) => { $("#wz-sluit", k).onclick = sluitDialoog; });
  }

  // ---------- hoofdinhoud ----------
  // Staat er een voorbeeld van dit jaar open in een ander tabblad? Dan houden we het bij.
  let laatsteVoorbeeld = "";
  function vernieuwVoorbeeld() {
    try {
      const oud = localStorage.getItem("roosterwijzer-voorbeeld"); const j = J();
      if (!oud || !j || !oud.includes('"naam":' + JSON.stringify(j.naam))) return;
      const nu = JSON.stringify(j); if (nu === laatsteVoorbeeld || nu === oud) return;
      laatsteVoorbeeld = nu; localStorage.setItem("roosterwijzer-voorbeeld", nu);
    } catch (e) { /* vol of geblokkeerd */ }
  }
  function render() {
    setTimeout(vernieuwVoorbeeld, 0);
    const k = focusSleutel();
    const hoofd = $("#hoofd"), top = hoofd.scrollTop;
    if (B.jaar && !B.store.jaren[B.jaar]) B.jaar = null;
    if (!B.jaar) { const n = Object.keys(B.store.jaren).sort().reverse(); if (n.length) kiesJaar(B.store.gepubliceerd && n.includes(B.store.gepubliceerd) ? B.store.gepubliceerd : n[0]); }
    if (!J() && !["schooljaren", "gebruikers"].includes(B.weergave)) B.weergave = "schooljaren";
    tekenJaar(); tekenOpslag(); tekenMenu(); tekenGebruiker();
    const inhoud = $("#inhoud");
    const W = window.BH.weergaven[B.weergave];
    inhoud.className = "inhoud w-" + B.weergave;
    hoofd.classList.toggle("vol", ["lessen", "leerkrachten"].includes(B.weergave));
    W(inhoud);
    geenSpelling(inhoud);
    // Naar een ander onderdeel: bovenaan beginnen (anders blijft de oude scrollpositie hangen,
    // en op de tabelpagina's, waar de pagina zelf niet scrolt, zie je dan niets meer)
    const vol = hoofd.classList.contains("vol");
    hoofd.scrollTop = B.vorigeWeergave !== B.weergave || vol ? 0 : top;
    B.vorigeWeergave = B.weergave;
    // Onthoud het onderdeel in het adres (#weekrooster), zodat herladen je op dezelfde plek houdt
    if (location.hash !== "#" + B.weergave) { try { history.replaceState(null, "", "#" + B.weergave); } catch (e) {} }
    herstelFocus(k);
    if (window.BH.naRender) window.BH.naRender();
  }

  // Namen van vakken, instrumenten en leerkrachten zijn geen gewone woorden: geen rode kronkels
  function geenSpelling(el) { $$('input:not([type="checkbox"]):not([type="radio"])', el).forEach((i) => (i.spellcheck = false)); }

  // ---------- paneel (bewerken van één les) ----------
  function sluitPaneel(terug = true) {
    const p = $("#paneel"); if (p.hidden) return;
    p.hidden = true; document.body.classList.remove("paneel-open");
    const id = B.paneelLes; B.paneelLes = null;
    if (terug && B.paneelTerug && document.contains(B.paneelTerug)) B.paneelTerug.focus();
    else if (terug && id) { const el = document.querySelector(`[data-les="${CSS.escape(id)}"]`); if (el) el.focus(); }
    $$(".bles.actief").forEach((x) => x.classList.remove("actief"));
  }
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (!$("#dialoog").hidden) { sluitDialoog(); return; }
    if (!$("#paneel").hidden && !e.target.closest(".bles")) sluitPaneel();
  });

  // ---------- dialoog ----------
  let dialoogTerug = null;
  function openDialoog(html, na) {
    dialoogTerug = document.activeElement;
    const d = $("#dialoog"); d.hidden = false;
    const k = $(".dialoog", d); k.innerHTML = html;
    if (na) na(k);
    const eerste = k.querySelector("[autofocus]") || k.querySelector("button, input, select");
    if (eerste) eerste.focus();
  }
  function sluitDialoog() { $("#dialoog").hidden = true; if (dialoogTerug && document.contains(dialoogTerug)) dialoogTerug.focus(); }
  $("#dialoog").addEventListener("keydown", (e) => {
    if (e.key !== "Tab") return;
    const f = $$("button:not([disabled]), input:not([disabled]), select, a[href]", $("#dialoog")).filter((x) => x.offsetParent);
    if (!f.length) return;
    if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
    else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
  });

  // ---------- downloaden & afdrukken ----------
  function download(naam, inhoud, type = "application/json") {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([inhoud], { type }));
    a.download = naam; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  function afdrukken(titel, html) {
    const el = $("#afdruk");
    el.innerHTML = `<header class="afdrukkop"><div class="naam"><span>Conservatorium</span><span>Kortrijk</span></div><div><h1>${esc(titel)}</h1><p>Schooljaar ${esc(B.jaar || "")} · ${esc(STATUS[J()?.status] || "")} · afgedrukt op ${new Date().toLocaleString("nl-BE", { dateStyle: "long", timeStyle: "short" })}</p></div></header>${html}`;
    document.title = `${titel} ${B.jaar || ""} · Roosterwijzer`;
    window.print();
    setTimeout(() => { document.title = "Beheer · Roosterwijzer · Conservatorium Kortrijk"; }, 500);
  }

  // ---------- aanmelden ----------
  function toonAanmelden(opties = {}) {
    $("#app").hidden = true;
    const el = $("#aanmeldscherm"); el.hidden = false;
    const eerste = opties.eerste;
    el.innerHTML = `<main class="aanmeldkaart">
      <h1 class="naam"><span>Conservatorium</span><span>Kortrijk</span></h1>
      <h2>${eerste ? "Eerste beheerder" : "Aanmelden bij beheer"}</h2>
      <p>${eerste ? "Er is nog niemand met toegang. Vul je e-mailadres in: je wordt de eerste beheerder en kan daarna anderen toevoegen." : B.magicLink ? "Vul je e-mailadres in. Je krijgt een link om aan te melden." : "Vul je e-mailadres in. Enkel e-mailadressen die een beheerder heeft toegevoegd krijgen toegang."}</p>
      <form id="aanmeldform" novalidate>
        ${eerste ? `<label for="anaam">Naam</label><input id="anaam" autocomplete="name" required>` : ""}
        <label for="aemail">E-mailadres</label>
        <input id="aemail" type="email" autocomplete="email" required aria-describedby="amelding">
        <p id="amelding" class="amelding" role="alert"></p>
        <button type="submit" class="donkereknop">${eerste ? "Beheerder worden" : B.magicLink ? "Stuur me een link" : "Aanmelden"}</button>
      </form>
      <a href="index.html" class="zachtelink">${ic("pijl")} Terug naar de publieke site</a>
    </main>`;
    const f = $("#aanmeldform"), m = $("#amelding");
    $("#aemail").focus();
    f.onsubmit = async (e) => {
      e.preventDefault();
      const email = $("#aemail").value.trim();
      m.textContent = "";
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { m.textContent = "Dat is geen geldig e-mailadres."; $("#aemail").setAttribute("aria-invalid", "true"); return; }
      try {
        const r = eerste ? await vraag("/api/eerste-gebruiker", { method: "POST", body: { email, naam: $("#anaam").value } })
          : await vraag("/api/aanmelden", { method: "POST", body: { email } });
        if (r.verstuurd) { f.outerHTML = `<p class="amelding ok" role="status">Kijk in je mailbox: we stuurden een link naar <b>${esc(email)}</b>. De link is 15 minuten geldig.</p>`; return; }
        start();
      } catch (err) { m.textContent = err.message; $("#aemail").setAttribute("aria-invalid", "true"); }
    };
  }

  // ---------- opstarten ----------
  async function start() {
    let status = null;
    try { status = await vraag("/api/status"); } catch (e) { status = null; }
    if (status && status.server) {
      B.modus = "server"; B.magicLink = status.magicLink;
      if (status.eersteGebruiker) return toonAanmelden({ eerste: true });
      if (!status.ik) return toonAanmelden();
      B.ik = status.ik;
      B.store = await vraag("/api/store");
    } else {
      B.modus = "lokaal"; B.store = laadLokaal();
    }
    $("#aanmeldscherm").hidden = true; $("#app").hidden = false;
    try { zetSmal(localStorage.getItem("roosterwijzer-smal") === "1"); } catch (e) {}
    toonVersie();
    let vorig = null; try { vorig = localStorage.getItem("roosterwijzer-beheerjaar"); } catch (e) {}
    if (vorig && B.store.jaren[vorig]) kiesJaar(vorig);
    const gevraagd = location.hash.slice(1);
    B.weergave = !Object.keys(B.store.jaren).length ? "schooljaren" : (window.BH.weergaven[gevraagd] ? gevraagd : "overzicht");
    render();
  }
  window.addEventListener("beforeunload", (e) => { if (B.vuil) { e.preventDefault(); e.returnValue = ""; } });

  window.BH = Object.assign(window.BH || {}, { geenSpelling, B, J, $, $$, esc, ic, bezettingHtml, vraag, wijzig, render, bewaar, toast, openDialoog, sluitDialoog, sluitPaneel, download, afdrukken, kiesJaar, bewaarLokaal, STATUS, weergaven: (window.BH && window.BH.weergaven) || {} });
  document.addEventListener("DOMContentLoaded", start);
})();
