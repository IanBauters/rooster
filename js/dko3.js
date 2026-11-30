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
  // Kolommen zoeken op naam; elke kolom is optioneel behalve een naam (of voornaam + familienaam)
  // Groepsvak of individueel (instrument, zang)? Een gok op basis van de naam; aan te passen bij Leerplan
  function soortVan(vak) {
    const v = norm(vak);
    if (/mcv|lab\b|lab$|groepsmusiceren|combo|koor|atelier|studio|theorie|geschiedenis|cultuur|compositie|arrangeren|contrapunt|improvisatie|opmaatjes|springveer|plankgast|dans|drama|theater|zorgklas|ontdekking|radio|schrijven|spreken|comedy|literair|klanklab|electronics|musical|prelude|maken/.test(v)) return "groep";
    return "individueel";
  }
  function kolommen(kop) {
    const k = kop.map(norm), zoek = (...res) => { for (const re of res) { const i = k.findIndex((x) => re.test(x)); if (i >= 0) return i; } return -1; };
    return {
      naam: zoek(/^naam$/, /^(volledige )?naam\b/, /personeelslid/),
      voornaam: zoek(/^voornaam/), familienaam: zoek(/^(familie|achter)naam/),
      rol: zoek(/^rol/), actief: zoek(/actieve opdracht/),
      account: zoek(/e-?mailadres account/, /^e-?mail(adres)?$/),
      school: zoek(/e-?mailadres van de school/),
      trans: zoek(/transactioneel/), marketing: zoek(/marketing/),
      vestiging: zoek(/vestiging/, /^locatie/),
      vakken: zoek(/^vakken/, /^vak$/)
    };
  }
  const bruikbaar = (K) => K.naam >= 0 || K.voornaam >= 0 || K.familienaam >= 0;
  function kiesEmail(r, K) {
    const cel = (i) => (i >= 0 ? String(r[i] ?? "") : "");
    const lijst = [cel(K.school), ...cel(K.trans).split(/[,;]/), cel(K.account), ...cel(K.marketing).split(/[,;]/)].map((x) => x.trim()).filter((x) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x));
    return lijst.find((x) => /@kortrijk\.be$/i.test(x)) || lijst[0] || "";
  }
  function naarLeerkrachten(rijen, opties = {}) {
    if (!rijen.length) throw new Error("Het bestand is leeg.");
    // De kopregel is de eerste regel met een kolom "naam" (soms staat er eerst een titel)
    let kopRij = rijen.slice(0, 10).findIndex((r) => bruikbaar(kolommen(r)));
    if (kopRij < 0) throw new Error("Geen kolom met de naam gevonden. Vink bij het exporteren minstens de kolom \"naam\" aan.");
    const K = kolommen(rijen[kopRij]);
    const cel = (r, i) => (i >= 0 ? String(r[i] ?? "").trim() : "");
    const uit = [];
    for (const r of rijen.slice(kopRij + 1)) {
      const naam = K.naam >= 0 ? naamVan(cel(r, K.naam)) : [cel(r, K.voornaam), cel(r, K.familienaam)].filter(Boolean).join(" ");
      if (!naam) continue;
      const rol = norm(cel(r, K.rol));
      const actief = K.actief < 0 || norm(cel(r, K.actief)) !== "nee";
      const leerkracht = K.rol < 0 || !rol || /leerkracht|interim/.test(rol);
      const vakken = [...new Set(cel(r, K.vakken).split(/[,;](?![^(]*\))/).map((x) => vakVan(x.trim())).filter(Boolean))];
      uit.push({
        naam, email: kiesEmail(r, K), vakken, domeinen: [...new Set(vakken.map(domeinVan))],
        vestigingen: cel(r, K.vestiging).split(/[,;]/).map((x) => x.trim()).filter(Boolean),
        overslaan: !leerkracht ? "geen leerkracht" : (!actief && !opties.ookInactief ? "geen actieve opdracht" : "")
      });
    }
    if (!uit.length) throw new Error("Er staan geen personeelsleden in het bestand.");
    // Welke gegevens ontbreken, zodat we dat kunnen tonen
    uit.ontbreekt = [K.vakken < 0 && "vakken", K.vestiging < 0 && "vestigingsplaatsen", K.account < 0 && K.trans < 0 && K.school < 0 && "e-mailadres", K.rol < 0 && "rol(len)", K.actief < 0 && "actieve opdrachten"].filter(Boolean);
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

  root.DKO3 = { leesBestand, naarLeerkrachten, vergelijk, naamVan, vakVan, domeinVan, soortVan };
  if (typeof module !== "undefined" && module.exports) module.exports = root.DKO3;
})(typeof window !== "undefined" ? window : globalThis);
