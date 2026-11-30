/*
  Roosterwijzer – Cloudflare Worker
  Serveert de site (statische bestanden) en de API voor het beheer.

  Opslag in Workers KV (binding ROOSTER):
    meta              { versie, gepubliceerd, gepubliceerdOp, gepubliceerdDoor, jaren: [namen] }
    jaar:<naam>       één schooljaar (lessen, leerplan, locaties …)
    publiek           data/rooster.js van het gepubliceerde jaar
    gebruikers        [{ email, naam, rol, aangemaakt }]
    backup:<bestand>  kopie van een schooljaar
    link:<token>      eenmalige aanmeldlink (vervalt na 15 minuten)
    geheim            sleutel voor sessies (als SESSIE_GEHEIM niet ingesteld is)

  Instellingen (Cloudflare › Workers › roosterwijzer › Settings › Variables):
    MAGIC_LINK       "aan" = aanmelden via een link per e-mail. Standaard uit: een gekend e-mailadres volstaat.
    RESEND_API_KEY   (geheim) om de e-mails te versturen via resend.com, nodig als MAGIC_LINK aan staat
    MAIL_AFZENDER    bv. "Roosterwijzer <rooster@jouwdomein.be>"
    GOOGLE_MAPS_KEY  (geheim) sleutel voor de Google Routes API, om reistijden met verkeer op te halen
    SESSIE_GEHEIM    (geheim, optioneel) eigen sleutel voor sessies
*/
import kern from "../js/kern.js";
import formaat from "../js/formaat.js";

const SESSIE_DUUR = 60 * 60 * 12;      // 12 uur, in seconden
const LINK_DUUR = 60 * 15;             // 15 minuten
const BACKUP_INTERVAL = 10 * 60 * 1000;
const MAX_BACKUPS = 200;
const aan = (v) => /^(aan|ja|true|1)$/i.test(String(v || ""));

// ---------- hulp ----------
const VEILIG = { "X-Content-Type-Options": "nosniff", "Referrer-Policy": "same-origin", "X-Frame-Options": "DENY" };
const json = (data, status = 200, extra = {}) => new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...VEILIG, ...extra } });
const MAX_BODY = 8 * 1024 * 1024;
// Vergelijken in constante tijd (geen info lekken via de duur van de vergelijking)
function gelijk(a, b) { if (a.length !== b.length) return false; let v = 0; for (let i = 0; i < a.length; i++) v |= a.charCodeAt(i) ^ b.charCodeAt(i); return v === 0; }

const fout = (tekst, status = 400) => json({ fout: tekst }, status);
const geldigEmail = (e) => typeof e === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
const geldigJaar = (n) => /^\d{4}-\d{4}$/.test(n);
async function body(req) {
  const n = +(req.headers.get("Content-Length") || 0);
  if (n > MAX_BODY) throw Object.assign(new Error("Te groot (max. 8 MB)."), { status: 413 });
  const tekst = await req.text();
  if (tekst.length > MAX_BODY) throw Object.assign(new Error("Te groot (max. 8 MB)."), { status: 413 });
  try { return JSON.parse(tekst || "{}"); } catch (e) { return {}; }
}

async function leesJson(env, sleutel, standaard) { const v = await env.ROOSTER.get(sleutel, "json"); return v ?? standaard; }
async function schrijf(env, sleutel, waarde, opties) {
  try { await env.ROOSTER.put(sleutel, typeof waarde === "string" ? waarde : JSON.stringify(waarde), opties); }
  catch (e) { throw Object.assign(new Error("Bewaren lukte niet (" + e.message + "). Op het gratis plan kan Cloudflare 1000 keer per dag bewaren; probeer het later opnieuw."), { status: 503 }); }
}
const leesMeta = (env) => leesJson(env, "meta", { versie: 2, gepubliceerd: null, jaren: [] });

const controleerJaar = (j) => kern.controleerJaar(j);

async function backup(env, naam, data) {
  const bestand = `${naam}-${new Date().toISOString().replace(/[:.]/g, "-")}.json`.replace(/[^\w.-]/g, "_");
  await schrijf(env, "backup:" + bestand, data, { metadata: { tijd: Date.now(), grootte: JSON.stringify(data).length } });
  // Oudste back-ups opruimen
  const lijst = await env.ROOSTER.list({ prefix: "backup:" });
  const namen = lijst.keys.map((k) => k.name).sort();
  for (const k of namen.slice(0, Math.max(0, namen.length - MAX_BACKUPS))) await env.ROOSTER.delete(k);
  return bestand;
}

async function maakPubliek(env, meta) {
  const j = meta.gepubliceerd && await leesJson(env, "jaar:" + meta.gepubliceerd, null);
  await schrijf(env, "publiek", j ? formaat.roosterNaarJs(kern.publiek(j)) : "/* Nog geen schooljaar gepubliceerd */\nwindow.ROOSTER = null;\n");
}

// ---------- sessies (ondertekende cookie) ----------
async function geheim(env) {
  if (env.SESSIE_GEHEIM) return env.SESSIE_GEHEIM;
  let g = await env.ROOSTER.get("geheim");
  if (!g) { g = [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, "0")).join(""); await schrijf(env, "geheim", g); }
  return g;
}
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
async function teken(env, tekst) {
  const sleutel = await crypto.subtle.importKey("raw", new TextEncoder().encode(await geheim(env)), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64(await crypto.subtle.sign("HMAC", sleutel, new TextEncoder().encode(tekst)));
}
async function maakSessie(env, email) {
  const waarde = b64(new TextEncoder().encode(JSON.stringify({ e: email, x: Date.now() + SESSIE_DUUR * 1000 })));
  return waarde + "." + await teken(env, waarde);
}
function cookie(req, waarde, maxAge) {
  const veilig = new URL(req.url).protocol === "https:" ? "; Secure" : "";
  return `rw_sessie=${encodeURIComponent(waarde)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${veilig}`;
}
async function leesSessie(env, req) {
  const m = (req.headers.get("Cookie") || "").match(/(?:^|;\s*)rw_sessie=([^;]+)/);
  if (!m) return null;
  const [waarde, sig] = decodeURIComponent(m[1]).split(".");
  if (!waarde || !sig || !gelijk(sig, await teken(env, waarde))) return null;
  try {
    const d = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(waarde.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0))));
    if (d.x < Date.now()) return null;
    return (await leesJson(env, "gebruikers", [])).find((u) => u.email === d.e) || null;
  } catch (e) { return null; }
}

async function verstuurLink(env, req, email) {
  const token = b64(crypto.getRandomValues(new Uint8Array(24)));
  await schrijf(env, "link:" + token, email, { expirationTtl: LINK_DUUR });
  const url = `${new URL(req.url).origin}/api/aanmelden/link?token=${token}`;
  if (env.RESEND_API_KEY && env.MAIL_AFZENDER) {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST", headers: { Authorization: "Bearer " + env.RESEND_API_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ from: env.MAIL_AFZENDER, to: email, subject: "Aanmelden bij Roosterwijzer",
        text: `Klik op deze link om aan te melden bij het beheer van Roosterwijzer:\n\n${url}\n\nDe link is 15 minuten geldig en werkt één keer. Heb je dit niet gevraagd? Dan mag je deze e-mail negeren.` })
    });
    if (!r.ok) throw Object.assign(new Error("De e-mail kon niet verstuurd worden."), { status: 502 });
  } else {
    console.log("[aanmeldlink, nog geen mailservice ingesteld]", email, url);
  }
}

// ---------- reistijden met verkeer ----------
// Brusselse tijd → UTC-verschuiving (winter +01:00, zomer +02:00)
function brusselsOffset(datumUtc) {
  const t = new Intl.DateTimeFormat("en-US", { timeZone: "Europe/Brussels", timeZoneName: "shortOffset" }).formatToParts(datumUtc).find((x) => x.type === "timeZoneName").value;
  const m = t.match(/GMT([+-]\d+)/); const u = m ? +m[1] : 1;
  return (u < 0 ? "-" : "+") + String(Math.abs(u)).padStart(2, "0") + ":00";
}
async function haalReistijden(env, j) {
  const ids = Object.keys(j.locaties).filter((id) => (j.locaties[id].adres || "").trim());
  if (ids.length < 2) throw Object.assign(new Error("Vul eerst bij minstens twee locaties een adres in."), { status: 400 });
  const punt = (id) => ({ waypoint: { address: j.locaties[id].adres.trim() } });
  const dagNr = { ma: 1, di: 2, wo: 3, do: 4, vr: 5, za: 6 };
  // Een gewone week, minstens 7 dagen vooruit (Google voorspelt het verkeer voor die tijdstippen)
  const datumVoor = (dag) => { const d = new Date(Date.now() + 7 * 864e5); while (d.getUTCDay() !== dagNr[dag]) d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10); };
  const momenten = [];
  for (const [dag, uren] of Object.entries(kern.REIS_MOMENTEN)) for (const u of uren) momenten.push({ dag, u, datum: datumVoor(dag) });
  const slots = {}, fouten = [];
  const vraag1 = async ({ dag, u, datum }) => {
    const lokaal = `${datum}T${String(u).padStart(2, "0")}:00:00`;
    const vertrek = lokaal + brusselsOffset(new Date(lokaal + "Z"));
    const r = await fetch("https://routes.googleapis.com/distanceMatrix/v2:computeRouteMatrix", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Goog-Api-Key": env.GOOGLE_MAPS_KEY, "X-Goog-FieldMask": "originIndex,destinationIndex,duration,status,condition" },
      body: JSON.stringify({ origins: ids.map(punt), destinations: ids.map(punt), travelMode: "DRIVE", routingPreference: "TRAFFIC_AWARE_OPTIMAL", trafficModel: "BEST_GUESS", departureTime: vertrek, languageCode: "nl-BE", regionCode: "be" })
    });
    if (!r.ok) { const t = await r.text(); fouten.push(`${dag} ${u}u: ${r.status} ${t.slice(0, 200)}`); return; }
    const lijst = await r.json();
    const s = {};
    for (const e of lijst) {
      if (e.originIndex === e.destinationIndex || e.condition !== "ROUTE_EXISTS" || !e.duration) continue;
      s[ids[e.originIndex] + ">" + ids[e.destinationIndex]] = Math.ceil(parseFloat(e.duration) / 60);
    }
    slots[`${dag}-${u}`] = s;
  };
  for (let i = 0; i < momenten.length; i += 6) await Promise.all(momenten.slice(i, i + 6).map(vraag1));
  if (!Object.keys(slots).length) throw Object.assign(new Error("Google gaf geen reistijden terug. " + (fouten[0] || "")), { status: 502 });
  return { actief: true, opgehaald: new Date().toISOString(), locaties: ids, elementen: momenten.length * ids.length * ids.length, slots, fouten };
}

// ---------- API ----------
async function api(req, env, p) {
  const m = req.method;
  if (m !== "GET" && m !== "HEAD") {
    const herkomst = req.headers.get("Origin");
    if (herkomst && herkomst !== new URL(req.url).origin) return fout("Verzoek van een andere site geweigerd.", 403);
  }
  const ik = await leesSessie(env, req);
  const magicLink = aan(env.MAGIC_LINK);

  if (p === "/api/status" && m === "GET") {
    const g = await leesJson(env, "gebruikers", []);
    return json({ server: true, magicLink, eersteGebruiker: g.length === 0, ik: ik ? { email: ik.email, naam: ik.naam, rol: ik.rol } : null });
  }
  if (p === "/api/aanmelden" && m === "POST") {
    const e = String((await body(req)).email || "").trim().toLowerCase();
    if (!geldigEmail(e)) return fout("Geen geldig e-mailadres.");
    const g = (await leesJson(env, "gebruikers", [])).find((u) => u.email === e);
    // Met de link per e-mail zeggen we niet of een adres bestaat (anders kan men adressen uittesten)
    if (magicLink) { if (g) await verstuurLink(env, req, e); return json({ verstuurd: true }); }
    if (!g) return fout("Dit e-mailadres heeft geen toegang. Vraag een beheerder om je toe te voegen.", 403);
    return json({ ok: true }, 200, { "Set-Cookie": cookie(req, await maakSessie(env, e), SESSIE_DUUR) });
  }
  if (p === "/api/aanmelden/link" && m === "GET") {
    const token = new URL(req.url).searchParams.get("token") || "";
    const email = token && await env.ROOSTER.get("link:" + token);
    if (!email) return new Response("Deze aanmeldlink is ongeldig of vervallen. Vraag een nieuwe aan.", { status: 400, headers: { "Content-Type": "text/plain; charset=utf-8" } });
    await env.ROOSTER.delete("link:" + token);
    return new Response(null, { status: 302, headers: { Location: "/beheer.html", "Set-Cookie": cookie(req, await maakSessie(env, email), SESSIE_DUUR) } });
  }
  if (p === "/api/eerste-gebruiker" && m === "POST") {
    if ((await leesJson(env, "gebruikers", [])).length) return fout("Er is al een beheerder.", 409);
    const b = await body(req), e = String(b.email || "").trim().toLowerCase();
    if (!geldigEmail(e)) return fout("Geen geldig e-mailadres.");
    await schrijf(env, "gebruikers", [{ email: e, naam: String(b.naam || "").slice(0, 80), rol: "beheerder", aangemaakt: new Date().toISOString() }]);
    return json({ ok: true }, 200, { "Set-Cookie": cookie(req, await maakSessie(env, e), SESSIE_DUUR) });
  }
  if (p === "/api/afmelden" && m === "POST") return json({ ok: true }, 200, { "Set-Cookie": cookie(req, "", 0) });

  if (!ik) return fout("Niet aangemeld", 401);
  const beheerder = ik.rol === "beheerder";

  // Gebruikers
  if (p === "/api/gebruikers") {
    if (m === "GET") return json(await leesJson(env, "gebruikers", []));
    if (!beheerder) return fout("Enkel beheerders kunnen gebruikers beheren.", 403);
    if (m === "POST") {
      const b = await body(req), e = String(b.email || "").trim().toLowerCase();
      if (!geldigEmail(e)) return fout("Geen geldig e-mailadres.");
      const lijst = await leesJson(env, "gebruikers", []);
      if (lijst.some((u) => u.email === e)) return fout("Deze gebruiker bestaat al.", 409);
      lijst.push({ email: e, naam: String(b.naam || "").slice(0, 80), rol: b.rol === "beheerder" ? "beheerder" : "redacteur", aangemaakt: new Date().toISOString(), door: ik.email });
      await schrijf(env, "gebruikers", lijst);
      return json(lijst);
    }
  }
  const gm = p.match(/^\/api\/gebruikers\/(.+)$/);
  if (gm) {
    if (!beheerder) return fout("Enkel beheerders kunnen gebruikers beheren.", 403);
    const e = decodeURIComponent(gm[1]).toLowerCase();
    let lijst = await leesJson(env, "gebruikers", []);
    if (m === "DELETE") {
      if (e === ik.email) return fout("Je kan jezelf niet verwijderen.");
      lijst = lijst.filter((u) => u.email !== e);
    } else if (m === "PUT") {
      const b = await body(req), u = lijst.find((x) => x.email === e);
      if (!u) return fout("Onbekend", 404);
      if (b.rol) u.rol = b.rol === "beheerder" ? "beheerder" : "redacteur";
      if (b.naam !== undefined) u.naam = String(b.naam).slice(0, 80);
    } else return fout("Onbekend", 404);
    if (!lijst.some((u) => u.rol === "beheerder")) return fout("Er moet minstens één beheerder overblijven.");
    await schrijf(env, "gebruikers", lijst);
    return json(lijst);
  }

  // Schooljaren
  if (p === "/api/store" && m === "GET") {
    const meta = await leesMeta(env);
    const jaren = {};
    for (const n of meta.jaren) { const j = await leesJson(env, "jaar:" + n, null); if (j) jaren[n] = j; }
    return json({ ...meta, jaren });
  }
  const jm = p.match(/^\/api\/jaren\/(\d{4}-\d{4})$/);
  if (jm) {
    const naam = jm[1], meta = await leesMeta(env);
    if (m === "PUT") {
      if (meta.gepubliceerd === naam && !beheerder) return fout("Het publieke schooljaar kan enkel een beheerder aanpassen. Werk in een concept of vraag een beheerder.", 403);
      const j = await body(req);
      const f = controleerJaar(j); if (f.length) return fout(f.join(", "));
      const oud = await leesJson(env, "jaar:" + naam, null);
      j.naam = naam;
      j.status = meta.gepubliceerd === naam ? "gepubliceerd" : (oud && oud.status === "archief" ? "archief" : "concept");
      // Kopie hoogstens om de 10 minuten per schooljaar (concepten bewaren automatisch)
      if (oud && Date.now() - (oud._backupOp || 0) > BACKUP_INTERVAL) { await backup(env, naam, oud); j._backupOp = Date.now(); }
      else j._backupOp = oud ? oud._backupOp : Date.now();
      await schrijf(env, "jaar:" + naam, j);
      if (!meta.jaren.includes(naam)) { meta.jaren.push(naam); await schrijf(env, "meta", meta); }
      if (meta.gepubliceerd === naam) await maakPubliek(env, meta);
      return json({ ok: true, status: j.status });
    }
    if (m === "DELETE") {
      if (!beheerder) return fout("Enkel beheerders kunnen een schooljaar verwijderen.", 403);
      if (meta.gepubliceerd === naam) return fout("Het gepubliceerde schooljaar kan je niet verwijderen.");
      const oud = await leesJson(env, "jaar:" + naam, null);
      if (!oud) return fout("Onbekend schooljaar", 404);
      await backup(env, naam + "-verwijderd", oud);
      await env.ROOSTER.delete("jaar:" + naam);
      meta.jaren = meta.jaren.filter((x) => x !== naam); await schrijf(env, "meta", meta);
      return json({ ok: true });
    }
  }
  if (p === "/api/jaren" && m === "POST") {
    const { naam } = await body(req);
    if (!geldigJaar(naam)) return fout("Schrijf het schooljaar als 2027-2028.");
    const meta = await leesMeta(env);
    if (meta.jaren.includes(naam)) return fout("Dit schooljaar bestaat al.", 409);
    const j = kern.nieuwJaar(naam);
    await schrijf(env, "jaar:" + naam, j);
    meta.jaren.push(naam); await schrijf(env, "meta", meta);
    return json({ ok: true });
  }
  const pm = p.match(/^\/api\/publiceer\/(\d{4}-\d{4})$/);
  if (pm && m === "POST") {
    if (!beheerder) return fout("Enkel beheerders kunnen publiceren.", 403);
    const naam = pm[1], { bevestigingen } = await body(req);
    if (!Array.isArray(bevestigingen) || bevestigingen.length < 5 || !bevestigingen.every((x) => x === true)) return fout("Alle bevestigingen zijn nodig.");
    const meta = await leesMeta(env);
    const nieuw = await leesJson(env, "jaar:" + naam, null);
    if (!nieuw) return fout("Onbekend schooljaar", 404);
    let vorigeBackup = null;
    if (meta.gepubliceerd) {
      const vorig = await leesJson(env, "jaar:" + meta.gepubliceerd, null);
      if (vorig) {
        vorigeBackup = await backup(env, "gepubliceerd-" + meta.gepubliceerd, vorig);
        if (meta.gepubliceerd !== naam) { vorig.status = "archief"; await schrijf(env, "jaar:" + meta.gepubliceerd, vorig); }
      }
    }
    nieuw.status = "gepubliceerd"; await schrijf(env, "jaar:" + naam, nieuw);
    Object.assign(meta, { gepubliceerd: naam, gepubliceerdOp: new Date().toISOString(), gepubliceerdDoor: ik.email });
    await schrijf(env, "meta", meta);
    await maakPubliek(env, meta);
    return json({ ok: true, backup: vorigeBackup });
  }

  // Reistijden met verkeer (Google Routes API, auto)
  const rm = p.match(/^\/api\/reistijden\/(\d{4}-\d{4})$/);
  if (rm && m === "POST") {
    if (!beheerder) return fout("Enkel beheerders kunnen reistijden ophalen.", 403);
    if (!env.GOOGLE_MAPS_KEY) return fout("Er is nog geen Google-sleutel ingesteld (GOOGLE_MAPS_KEY). Zie README.");
    const j = await leesJson(env, "jaar:" + rm[1], null);
    if (!j) return fout("Onbekend schooljaar", 404);
    return json(await haalReistijden(env, j));
  }

  // Back-ups
  if (p === "/api/backups" && m === "GET") {
    const lijst = await env.ROOSTER.list({ prefix: "backup:" });
    return json(lijst.keys.map((k) => ({ naam: k.name.slice(7), tijd: k.metadata?.tijd || null, grootte: k.metadata?.grootte || 0 })).sort((a, b) => b.naam.localeCompare(a.naam)));
  }
  const bm = p.match(/^\/api\/backups\/([\w.-]+\.json)$/);
  if (bm && m === "GET") {
    const v = await env.ROOSTER.get("backup:" + bm[1]);
    if (!v) return fout("Niet gevonden", 404);
    return new Response(v, { headers: { "Content-Type": "application/json; charset=utf-8", "Content-Disposition": `attachment; filename="${bm[1]}"`, ...VEILIG } });
  }

  // Volledige back-up: alle schooljaren + gebruikers (om te verhuizen naar een ander account)
  if (p === "/api/export" && m === "GET") {
    if (!beheerder) return fout("Enkel beheerders kunnen een volledige back-up maken.", 403);
    const meta = await leesMeta(env), jaren = {};
    for (const n of meta.jaren) { const j = await leesJson(env, "jaar:" + n, null); if (j) jaren[n] = j; }
    return json({ soort: "roosterwijzer-volledig", versie: 2, gemaakt: new Date().toISOString(), meta, jaren, gebruikers: await leesJson(env, "gebruikers", []) });
  }
  if (p === "/api/import" && m === "POST") {
    if (!beheerder) return fout("Enkel beheerders kunnen een volledige back-up terugzetten.", 403);
    const b = await body(req);
    if (b.soort !== "roosterwijzer-volledig" || !b.jaren || typeof b.jaren !== "object") return fout("Dit is geen volledige back-up van Roosterwijzer.");
    if (b.meta && b.meta.gepubliceerd && !geldigJaar(b.meta.gepubliceerd)) return fout("Ongeldige back-up.");
    for (const [n, j] of Object.entries(b.jaren)) { if (!geldigJaar(n) || controleerJaar(j).length) return fout(`Schooljaar ${n} in de back-up is ongeldig.`); }
    // Wat er nu staat eerst bewaren
    const huidig = await leesMeta(env);
    for (const n of huidig.jaren) { const j = await leesJson(env, "jaar:" + n, null); if (j) await backup(env, n + "-voor-terugzetten", j); }
    for (const [n, j] of Object.entries(b.jaren)) { j.naam = n; await schrijf(env, "jaar:" + n, j); }
    const meta = { versie: 2, gepubliceerd: b.meta && b.jaren[b.meta.gepubliceerd] ? b.meta.gepubliceerd : null, gepubliceerdOp: b.meta?.gepubliceerdOp || null, jaren: [...new Set([...huidig.jaren, ...Object.keys(b.jaren)])] };
    await schrijf(env, "meta", meta);
    if (Array.isArray(b.gebruikers) && b.gebruikers.length) {
      const lijst = await leesJson(env, "gebruikers", []);
      for (const u of b.gebruikers) if (geldigEmail(u.email) && !lijst.some((x) => x.email === u.email)) lijst.push({ email: u.email, naam: u.naam || "", rol: u.rol === "beheerder" ? "beheerder" : "redacteur", aangemaakt: u.aangemaakt || new Date().toISOString() });
      await schrijf(env, "gebruikers", lijst);
    }
    await maakPubliek(env, meta);
    return json({ ok: true, jaren: Object.keys(b.jaren) });
  }
  return fout("Onbekend", 404);
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    try {
      if (url.pathname.startsWith("/api/")) return await api(req, env, url.pathname);
      if (url.pathname === "/data/rooster.js") {
        const js = (await env.ROOSTER.get("publiek")) || "/* Nog geen schooljaar gepubliceerd */\nwindow.ROOSTER = null;\n";
        return new Response(js, { headers: { "Content-Type": "text/javascript; charset=utf-8", "Cache-Control": "no-cache", ...VEILIG } });
      }
      return env.ASSETS.fetch(req);
    } catch (e) {
      console.error(e);
      return fout(e.status ? e.message : "Er ging iets mis: " + e.message, e.status || 500);
    }
  }
};
