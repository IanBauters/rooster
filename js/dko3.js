/*
  Roosterwijzer – leerkrachten inlezen uit een export van DKO3 (Personeel › Alle personeelsleden).
  Het bestand wordt enkel in de browser gelezen. We nemen alleen naam, e-mailadres, vakken en
  vestigingsplaatsen over; alle andere kolommen (rijksregisternummer, adres, rekeningnummer …)
  worden genegeerd en nergens bewaard.
*/
(function (root) {
  "use strict";

  // ---------- .xlsx lezen (zip + XML), zonder bibliotheken ----------
  async function inflateRaw(bytes) {
    const ds = new DecompressionStream("deflate-raw");
    const stream = new Blob([bytes]).stream().pipeThrough(ds);
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }
  async function leesZip(buf) {
    const d = new DataView(buf), u8 = new Uint8Array(buf);
    let eocd = -1;
    for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 70000); i--) if (d.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    if (eocd < 0) throw new Error("geen zip");
    const n = d.getUint16(eocd + 10, true);
    let p = d.getUint32(eocd + 16, true);
    const bestanden = {};
    for (let k = 0; k < n; k++) {
      if (d.getUint32(p, true) !== 0x02014b50) break;
      const methode = d.getUint16(p + 10, true), csize = d.getUint32(p + 20, true);
      const nlen = d.getUint16(p + 28, true), elen = d.getUint16(p + 30, true), clen = d.getUint16(p + 32, true);
      const lokaal = d.getUint32(p + 42, true);
      const naam = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nlen));
      const start = lokaal + 30 + d.getUint16(lokaal + 26, true) + d.getUint16(lokaal + 28, true);
      const data = u8.subarray(start, start + csize);
      bestanden[naam] = { methode, data };
      p += 46 + nlen + elen + clen;
    }
    return {
      async tekst(naam) {
        const f = bestanden[naam]; if (!f) return null;
        const b = f.methode === 0 ? f.data : await inflateRaw(f.data);
        return new TextDecoder().decode(b);
      }
    };
  }
  const kolomNr = (ref) => { let n = 0; for (const c of ref.replace(/\d+/g, "")) n = n * 26 + c.charCodeAt(0) - 64; return n - 1; };
  async function leesXlsx(buf) {
    const zip = await leesZip(buf);
    const xml = (t) => new DOMParser().parseFromString(t, "application/xml");
    const ssTekst = await zip.tekst("xl/sharedStrings.xml");
    const strings = ssTekst ? [...xml(ssTekst).getElementsByTagName("si")].map((si) => [...si.getElementsByTagName("t")].map((t) => t.textContent).join("")) : [];
    const blad = await zip.tekst("xl/worksheets/sheet1.xml");
    if (!blad) throw new Error("geen werkblad");
    const rijen = [];
    for (const r of xml(blad).getElementsByTagName("row")) {
      const rij = [];
      for (const c of r.getElementsByTagName("c")) {
        const t = c.getAttribute("t"), v = c.getElementsByTagName("v")[0];
        let w = "";
        if (t === "s" && v) w = strings[+v.textContent] ?? "";
        else if (t === "inlineStr") w = [...c.getElementsByTagName("t")].map((x) => x.textContent).join("");
        else if (v) w = v.textContent;
        rij[kolomNr(c.getAttribute("r"))] = w;
      }
      rijen.push(Array.from(rij, (x) => x ?? ""));
    }
    return rijen;
  }
  function leesCsv(tekst) {
    const lijn = tekst.split(/\r?\n/)[0];
    const sep = (lijn.match(/;/g) || []).length >= (lijn.match(/,/g) || []).length ? ";" : ",";
    const rijen = []; let rij = [], veld = "", q = false;
    for (let i = 0; i < tekst.length; i++) {
      const c = tekst[i];
      if (q) { if (c === '"' && tekst[i + 1] === '"') { veld += '"'; i++; } else if (c === '"') q = false; else veld += c; }
      else if (c === '"') q = true;
      else if (c === sep) { rij.push(veld); veld = ""; }
      else if (c === "\n" || c === "\r") { if (c === "\r" && tekst[i + 1] === "\n") i++; rij.push(veld); rijen.push(rij); rij = []; veld = ""; }
      else veld += c;
    }
    if (veld || rij.length) { rij.push(veld); rijen.push(rij); }
    return rijen.filter((r) => r.some((x) => x.trim()));
  }
  async function leesBestand(file) {
    const buf = await file.arrayBuffer();
    const kop = new Uint8Array(buf.slice(0, 4));
    if (kop[0] === 0x50 && kop[1] === 0x4b) return leesXlsx(buf);              // .xlsx (zip)
    if (kop[0] === 0xd0 && kop[1] === 0xcf) throw new Error("Dit is een oud Excel-bestand (.xls). Kies in DKO3 bij \"Exporteren naar\" Microsoft Excel 2007 (.xlsx) of CSV.");
    return leesCsv(new TextDecoder().decode(buf));
  }

  // ---------- van rijen naar leerkrachten ----------
  const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim();
  // "Ackaert, Renaat" → "Renaat Ackaert"
  const naamVan = (s) => { const m = String(s || "").trim().match(/^([^,]+),\s*(.+)$/); return m ? `${m[2].trim()} ${m[1].trim()}` : String(s || "").trim(); };
  // "Cello (klassiek)" → "Cello"
  const vakVan = (s) => String(s || "").replace(/\s*\([^)]*\)\s*$/, "").trim();
  function domeinVan(vak) {
    const v = norm(vak);
    if (/dans|ballet|hedendaags|springveer|beweging/.test(v)) return "dans";
    if (/woord|drama|theater|toneel|voordracht|spreek|spreken|plankgast|vertel|literair|podium|schrijf|schrijven|comedy|radio|presenter/.test(v)) return "woord";
    return "muziek";
  }
  function kolommen(kop) {
    const k = kop.map(norm), zoek = (re) => k.findIndex((x) => re.test(x));
    return {
      naam: zoek(/^naam$/), rol: zoek(/^rol/), actief: zoek(/actieve opdracht/), account: zoek(/^e-?mailadres account/),
      school: zoek(/e-?mailadres van de school/), trans: zoek(/transactioneel.*komma\)/), vestiging: zoek(/vestiging/), vakken: zoek(/^vakken/)
    };
  }
  function kiesEmail(r, K) {
    const lijst = [r[K.school], ...(String(r[K.trans] ?? "").split(/[,;]/)), r[K.account]].map((x) => String(x || "").trim()).filter((x) => /@/.test(x));
    return lijst.find((x) => /@kortrijk\.be$/i.test(x)) || lijst[0] || "";
  }
  function naarLeerkrachten(rijen, opties = {}) {
    if (!rijen.length) throw new Error("Het bestand is leeg.");
    const K = kolommen(rijen[0]);
    if (K.naam < 0) throw new Error("Geen kolom \"naam\" gevonden. Is dit de lijst Alle personeelsleden uit DKO3?");
    const uit = [];
    for (const r of rijen.slice(1)) {
      const naam = naamVan(r[K.naam]);
      if (!naam) continue;
      const rol = norm(r[K.rol]);
      const actief = K.actief < 0 || norm(r[K.actief]) !== "nee";
      const leerkracht = K.rol < 0 || /leerkracht|interim/.test(rol);
      const vakkenRuw = K.vakken < 0 ? [] : String(r[K.vakken]).split(/,(?![^(]*\))/).map((x) => x.trim()).filter(Boolean);
      const vakken = [...new Set(vakkenRuw.map(vakVan).filter(Boolean))];
      uit.push({
        naam, email: kiesEmail(r, K), vakken, domeinen: [...new Set(vakken.map(domeinVan))],
        vestigingen: K.vestiging < 0 ? [] : String(r[K.vestiging]).split(",").map((x) => x.trim()).filter(Boolean),
        overslaan: !leerkracht ? "geen leerkracht" : (!actief && !opties.ookInactief ? "geen actieve opdracht" : "")
      });
    }
    return uit;
  }

  // Vergelijk met de leerkrachten die er al zijn: nieuw, bij te werken of ongewijzigd
  function vergelijk(bestaand, nieuw) {
    return nieuw.map((n) => {
      const b = bestaand.find((x) => (n.email && x.email && norm(x.email) === norm(n.email)) || norm(x.naam) === norm(n.naam) || norm(naamVan(x.naam)) === norm(n.naam));
      if (n.overslaan) return { ...n, actie: "overslaan", bestaand: b };
      if (!b) return { ...n, actie: "nieuw" };
      const extraVakken = n.vakken.filter((v) => !(b.vakken || []).some((x) => norm(x) === norm(v)));
      const wijzig = extraVakken.length || (!b.email && n.email) || n.domeinen.some((d) => !(b.domeinen || []).includes(d)) || n.vestigingen.some((v) => !(b.vestigingen || []).includes(v));
      return { ...n, actie: wijzig ? "bijwerken" : "ongewijzigd", bestaand: b, extraVakken };
    });
  }

  root.DKO3 = { leesBestand, naarLeerkrachten, vergelijk, naamVan, vakVan, domeinVan };
})(typeof window !== "undefined" ? window : globalThis);
