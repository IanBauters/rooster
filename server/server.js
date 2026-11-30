/*
  Roosterwijzer – server (Node.js 18+, geen extra pakketten)

  - Publieke site:   /            (toont enkel het gepubliceerde schooljaar)
  - Beheer:          /beheer.html (aanmelden met e-mailadres)
  - Gegevens:        DATA_DIR/store.json   (alle schooljaren, ook concepten)
                     DATA_DIR/gebruikers.json
                     DATA_DIR/backups/     (kopie bij elke bewaring en elke publicatie)

  Omgevingsvariabelen:
    PORT                 poort (standaard 8080)
    DATA_DIR             map voor gegevens (standaard ./data-live)
    SESSIE_GEHEIM        geheime sleutel voor sessies (optioneel; anders aangemaakt in DATA_DIR/.sessiegeheim)
    MAGIC_LINK           "aan" = aanmelden via link per e-mail; standaard UIT: een gekend e-mailadres volstaat
    PUBLIEKE_URL         bv. https://rooster.conservatorium.be (voor de link in de e-mail)
    COOKIE_SECURE        "aan" als de site via https bereikt wordt
*/
"use strict";
const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { roosterNaarJs } = require("../js/formaat.js");
const RW = require("../js/kern.js");

const ROOT = path.resolve(__dirname, "..");
const PORT = +process.env.PORT || 8080;
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(ROOT, "data-live"));
const BACKUP_DIR = path.join(DATA_DIR, "backups");
const STORE = path.join(DATA_DIR, "store.json");
const GEBRUIKERS = path.join(DATA_DIR, "gebruikers.json");
const UITBOX = path.join(DATA_DIR, "mail-uitbox.log");
// Geheime sleutel voor sessies: uit de omgeving, anders één keer aangemaakt en bewaard in de gegevensmap
fs.mkdirSync(DATA_DIR, { recursive: true });
const GEHEIM = process.env.SESSIE_GEHEIM || (() => {
  const f = path.join(DATA_DIR, ".sessiegeheim");
  try { return fs.readFileSync(f, "utf8").trim(); } catch (e) { const g = crypto.randomBytes(32).toString("hex"); fs.writeFileSync(f, g, { mode: 0o600 }); return g; }
})();
const MAGIC_LINK = /^(aan|ja|true|1)$/i.test(process.env.MAGIC_LINK || "");
const COOKIE_SECURE = /^(aan|ja|true|1)$/i.test(process.env.COOKIE_SECURE || "");
const PUBLIEKE_URL = (process.env.PUBLIEKE_URL || "").replace(/\/$/, "");
const SESSIE_DUUR = 1000 * 60 * 60 * 12; // 12 uur
const LINK_DUUR = 1000 * 60 * 15;        // 15 minuten
const MAX_BACKUPS = 300;

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".ico": "image/x-icon", ".woff2": "font/woff2", ".txt": "text/plain; charset=utf-8" };

// ---------- opslag ----------
fs.mkdirSync(BACKUP_DIR, { recursive: true });
const lees = (f, standaard) => { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch (e) { return standaard; } };
function schrijf(f, data) { const tmp = f + ".tmp"; fs.writeFileSync(tmp, JSON.stringify(data, null, 1)); fs.renameSync(tmp, f); }
if (!fs.existsSync(STORE)) schrijf(STORE, { versie: 2, gepubliceerd: null, jaren: {} });
if (!fs.existsSync(GEBRUIKERS)) schrijf(GEBRUIKERS, []);

let roosterJs = "";
function maakPubliek() {
  const s = lees(STORE, { jaren: {} });
  const j = s.gepubliceerd && s.jaren[s.gepubliceerd];
  roosterJs = j ? roosterNaarJs(RW.publiek(j)) : "/* Nog geen schooljaar gepubliceerd */\nwindow.ROOSTER = null;\n";
}
maakPubliek();

function backup(naam, data) {
  const stempel = new Date().toISOString().replace(/[:.]/g, "-");
  const bestand = `${naam}-${stempel}.json`.replace(/[^\w.-]/g, "_");
  fs.writeFileSync(path.join(BACKUP_DIR, bestand), JSON.stringify(data, null, 1));
  const lijst = fs.readdirSync(BACKUP_DIR).filter((f) => f.endsWith(".json")).sort();
  for (const f of lijst.slice(0, Math.max(0, lijst.length - MAX_BACKUPS))) fs.unlinkSync(path.join(BACKUP_DIR, f));
  return bestand;
}

const laatsteBackup = {};
const geldigJaar = (n) => /^\d{4}-\d{4}$/.test(n);
function controleerJaar(j) {
  const f = [];
  if (!j || typeof j !== "object") return ["Geen geldig schooljaar"];
  if (!Array.isArray(j.lessen)) f.push("lessen ontbreekt");
  if (!j.leerplan || !Array.isArray(j.leerplan.graden)) f.push("leerplan ontbreekt");
  if (!j.locaties || typeof j.locaties !== "object") f.push("locaties ontbreekt");
  if (JSON.stringify(j).length > 8_000_000) f.push("te groot");
  return f;
}

// ---------- sessies ----------
const teken = (s) => crypto.createHmac("sha256", GEHEIM).update(s).digest("base64url");
function maakSessie(email) {
  const waarde = Buffer.from(JSON.stringify({ e: email, x: Date.now() + SESSIE_DUUR })).toString("base64url");
  return waarde + "." + teken(waarde);
}
function leesSessie(req) {
  const c = Object.fromEntries((req.headers.cookie || "").split(/;\s*/).filter(Boolean).map((p) => { const i = p.indexOf("="); return [p.slice(0, i), decodeURIComponent(p.slice(i + 1))]; }));
  const s = c.rw_sessie; if (!s) return null;
  const [waarde, sig] = s.split(".");
  if (!waarde || !sig) return null;
  const a = Buffer.from(sig), b = Buffer.from(teken(waarde));
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const d = JSON.parse(Buffer.from(waarde, "base64url").toString());
    if (d.x < Date.now()) return null;
    const g = lees(GEBRUIKERS, []).find((u) => u.email === d.e);
    return g || null;
  } catch (e) { return null; }
}
const cookie = (waarde, maxAge) => `rw_sessie=${encodeURIComponent(waarde)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${COOKIE_SECURE ? "; Secure" : ""}`;

// Eenmalige aanmeldlinks (in het geheugen; vervallen na 15 minuten)
const links = new Map();
function verstuurLink(email, req) {
  const token = crypto.randomBytes(24).toString("base64url");
  links.set(token, { email, x: Date.now() + LINK_DUUR });
  const basis = PUBLIEKE_URL || `http://${req.headers.host}`;
  const url = `${basis}/api/aanmelden/link?token=${token}`;
  // E-mail versturen: nog niet gekoppeld. De link komt in de uitbox (en in het logboek).
  // Koppel hier later de mailserver van de stad (SMTP) of een mailservice.
  const tekst = `${new Date().toISOString()}  Aan: ${email}\n  Onderwerp: Aanmelden bij Roosterwijzer\n  Link (15 min geldig): ${url}\n\n`;
  fs.appendFileSync(UITBOX, tekst);
  console.log("[aanmeldlink]", email, url);
}

// ---------- hulp ----------
function stuur(res, code, body, type = "application/json; charset=utf-8", extra = {}) {
  res.writeHead(code, { "Content-Type": type, "X-Content-Type-Options": "nosniff", "Referrer-Policy": "same-origin", "Cache-Control": "no-store", ...extra });
  res.end(typeof body === "string" || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}
function leesBody(req, max = 9_000_000) {
  return new Promise((ok, nok) => {
    let n = 0; const delen = [];
    req.on("data", (c) => { n += c.length; if (n > max) { nok(new Error("te groot")); req.destroy(); } else delen.push(c); });
    req.on("end", () => { try { ok(delen.length ? JSON.parse(Buffer.concat(delen).toString("utf8")) : {}); } catch (e) { nok(new Error("ongeldige JSON")); } });
    req.on("error", nok);
  });
}
const geldigEmail = (e) => typeof e === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

// ---------- routes ----------
async function api(req, res, p) {
  const ik = leesSessie(req);
  const m = req.method;

  // Aanmelden
  if (p === "/api/status" && m === "GET") {
    return stuur(res, 200, { server: true, magicLink: MAGIC_LINK, eersteGebruiker: lees(GEBRUIKERS, []).length === 0, ik: ik ? { email: ik.email, naam: ik.naam, rol: ik.rol } : null });
  }
  if (p === "/api/aanmelden" && m === "POST") {
    const { email } = await leesBody(req);
    const e = String(email || "").trim().toLowerCase();
    if (!geldigEmail(e)) return stuur(res, 400, { fout: "Geen geldig e-mailadres." });
    const g = lees(GEBRUIKERS, []).find((u) => u.email === e);
    if (!g) return stuur(res, 403, { fout: "Dit e-mailadres heeft geen toegang. Vraag een beheerder om je toe te voegen." });
    if (MAGIC_LINK) { verstuurLink(e, req); return stuur(res, 200, { verstuurd: true }); }
    return stuur(res, 200, { ok: true }, undefined, { "Set-Cookie": cookie(maakSessie(e), SESSIE_DUUR / 1000) });
  }
  if (p === "/api/aanmelden/link" && m === "GET") {
    const token = new URL(req.url, "http://x").searchParams.get("token");
    const l = token && links.get(token);
    links.delete(token);
    if (!l || l.x < Date.now()) return stuur(res, 400, "Deze aanmeldlink is ongeldig of vervallen. Vraag een nieuwe aan.", "text/plain; charset=utf-8");
    return stuur(res, 302, "", "text/plain", { Location: "/beheer.html", "Set-Cookie": cookie(maakSessie(l.email), SESSIE_DUUR / 1000) });
  }
  if (p === "/api/eerste-gebruiker" && m === "POST") {
    const lijst = lees(GEBRUIKERS, []);
    if (lijst.length) return stuur(res, 409, { fout: "Er is al een beheerder." });
    const { email, naam } = await leesBody(req);
    const e = String(email || "").trim().toLowerCase();
    if (!geldigEmail(e)) return stuur(res, 400, { fout: "Geen geldig e-mailadres." });
    schrijf(GEBRUIKERS, [{ email: e, naam: String(naam || "").slice(0, 80), rol: "beheerder", aangemaakt: new Date().toISOString() }]);
    return stuur(res, 200, { ok: true }, undefined, { "Set-Cookie": cookie(maakSessie(e), SESSIE_DUUR / 1000) });
  }
  if (p === "/api/afmelden" && m === "POST") return stuur(res, 200, { ok: true }, undefined, { "Set-Cookie": cookie("", 0) });

  // Vanaf hier: aangemeld
  if (!ik) return stuur(res, 401, { fout: "Niet aangemeld" });

  // Gebruikers (enkel beheerders)
  if (p === "/api/gebruikers") {
    if (m === "GET") return stuur(res, 200, lees(GEBRUIKERS, []));
    if (ik.rol !== "beheerder") return stuur(res, 403, { fout: "Enkel beheerders kunnen gebruikers beheren." });
    if (m === "POST") {
      const { email, naam, rol } = await leesBody(req);
      const e = String(email || "").trim().toLowerCase();
      if (!geldigEmail(e)) return stuur(res, 400, { fout: "Geen geldig e-mailadres." });
      const lijst = lees(GEBRUIKERS, []);
      if (lijst.some((u) => u.email === e)) return stuur(res, 409, { fout: "Deze gebruiker bestaat al." });
      lijst.push({ email: e, naam: String(naam || "").slice(0, 80), rol: rol === "beheerder" ? "beheerder" : "redacteur", aangemaakt: new Date().toISOString(), door: ik.email });
      schrijf(GEBRUIKERS, lijst);
      return stuur(res, 200, lijst);
    }
  }
  const gm = p.match(/^\/api\/gebruikers\/(.+)$/);
  if (gm) {
    if (ik.rol !== "beheerder") return stuur(res, 403, { fout: "Enkel beheerders kunnen gebruikers beheren." });
    const e = decodeURIComponent(gm[1]).toLowerCase();
    let lijst = lees(GEBRUIKERS, []);
    if (m === "DELETE") {
      if (e === ik.email) return stuur(res, 400, { fout: "Je kan jezelf niet verwijderen." });
      lijst = lijst.filter((u) => u.email !== e);
      if (!lijst.some((u) => u.rol === "beheerder")) return stuur(res, 400, { fout: "Er moet minstens één beheerder overblijven." });
      schrijf(GEBRUIKERS, lijst); return stuur(res, 200, lijst);
    }
    if (m === "PUT") {
      const { rol, naam } = await leesBody(req);
      const u = lijst.find((x) => x.email === e); if (!u) return stuur(res, 404, { fout: "Onbekend" });
      if (rol) u.rol = rol === "beheerder" ? "beheerder" : "redacteur";
      if (naam !== undefined) u.naam = String(naam).slice(0, 80);
      if (!lijst.some((x) => x.rol === "beheerder")) return stuur(res, 400, { fout: "Er moet minstens één beheerder overblijven." });
      schrijf(GEBRUIKERS, lijst); return stuur(res, 200, lijst);
    }
  }

  // Schooljaren
  if (p === "/api/store" && m === "GET") return stuur(res, 200, lees(STORE, {}));
  const jm = p.match(/^\/api\/jaren\/(\d{4}-\d{4})$/);
  if (jm) {
    const naam = jm[1];
    const s = lees(STORE, { jaren: {} });
    if (m === "PUT") {
      const j = await leesBody(req);
      const f = controleerJaar(j); if (f.length) return stuur(res, 400, { fout: f.join(", ") });
      j.naam = naam;
      j.status = s.gepubliceerd === naam ? "gepubliceerd" : (s.jaren[naam]?.status === "archief" ? "archief" : "concept");
      // Kopie bij bewaren, hoogstens om de 10 minuten per schooljaar (concepten bewaren automatisch)
      if (s.jaren[naam] && Date.now() - (laatsteBackup[naam] || 0) > 10 * 60 * 1000) { backup(naam, s.jaren[naam]); laatsteBackup[naam] = Date.now(); }
      s.jaren[naam] = j; schrijf(STORE, s);
      if (s.gepubliceerd === naam) maakPubliek();
      return stuur(res, 200, { ok: true, status: j.status });
    }
    if (m === "DELETE") {
      if (s.gepubliceerd === naam) return stuur(res, 400, { fout: "Het gepubliceerde schooljaar kan je niet verwijderen." });
      if (!s.jaren[naam]) return stuur(res, 404, { fout: "Onbekend schooljaar" });
      backup(naam + "-verwijderd", s.jaren[naam]);
      delete s.jaren[naam]; schrijf(STORE, s);
      return stuur(res, 200, { ok: true });
    }
  }
  if (p === "/api/jaren" && m === "POST") {
    const { naam, kopieVan } = await leesBody(req);
    if (!geldigJaar(naam)) return stuur(res, 400, { fout: "Schrijf het schooljaar als 2027-2028." });
    const s = lees(STORE, { jaren: {} });
    if (s.jaren[naam]) return stuur(res, 409, { fout: "Dit schooljaar bestaat al." });
    let j = RW.nieuwJaar(naam);
    if (kopieVan && s.jaren[kopieVan]) { j = JSON.parse(JSON.stringify(s.jaren[kopieVan])); j.naam = naam; j.status = "concept"; }
    s.jaren[naam] = j; schrijf(STORE, s);
    return stuur(res, 200, { ok: true });
  }
  const pm = p.match(/^\/api\/publiceer\/(\d{4}-\d{4})$/);
  if (pm && m === "POST") {
    if (ik.rol !== "beheerder") return stuur(res, 403, { fout: "Enkel beheerders kunnen publiceren." });
    const naam = pm[1];
    const { bevestigingen } = await leesBody(req);
    if (!Array.isArray(bevestigingen) || bevestigingen.length < 5 || !bevestigingen.every((x) => x === true)) return stuur(res, 400, { fout: "Alle bevestigingen zijn nodig." });
    const s = lees(STORE, { jaren: {} });
    if (!s.jaren[naam]) return stuur(res, 404, { fout: "Onbekend schooljaar" });
    let vorigeBackup = null;
    if (s.gepubliceerd && s.jaren[s.gepubliceerd]) {
      vorigeBackup = backup("gepubliceerd-" + s.gepubliceerd, s.jaren[s.gepubliceerd]);
      if (s.gepubliceerd !== naam) s.jaren[s.gepubliceerd].status = "archief";
    }
    s.jaren[naam].status = "gepubliceerd";
    s.gepubliceerd = naam; s.gepubliceerdOp = new Date().toISOString(); s.gepubliceerdDoor = ik.email;
    schrijf(STORE, s); maakPubliek();
    console.log(new Date().toISOString(), "gepubliceerd:", naam, "door", ik.email);
    return stuur(res, 200, { ok: true, backup: vorigeBackup });
  }
  if (p === "/api/backups" && m === "GET") {
    const lijst = fs.readdirSync(BACKUP_DIR).filter((f) => f.endsWith(".json")).sort().reverse().map((f) => ({ naam: f, tijd: fs.statSync(path.join(BACKUP_DIR, f)).mtime, grootte: fs.statSync(path.join(BACKUP_DIR, f)).size }));
    return stuur(res, 200, lijst);
  }
  const bm = p.match(/^\/api\/backups\/([\w.-]+\.json)$/);
  if (bm && m === "GET") {
    const f = path.join(BACKUP_DIR, bm[1]);
    if (!fs.existsSync(f)) return stuur(res, 404, { fout: "Niet gevonden" });
    return stuur(res, 200, fs.readFileSync(f), "application/json; charset=utf-8", { "Content-Disposition": `attachment; filename="${bm[1]}"` });
  }
  return stuur(res, 404, { fout: "Onbekend" });
}

const server = http.createServer(async (req, res) => {
  let p;
  try { p = decodeURIComponent(new URL(req.url, "http://x").pathname); } catch (e) { return stuur(res, 400, "Ongeldige URL", "text/plain"); }
  if (p === "/") p = "/index.html";
  try {
    if (p.startsWith("/api/")) return await api(req, res, p);
    if (p === "/data/rooster.js") return stuur(res, 200, roosterJs, TYPES[".js"], { "Cache-Control": "no-cache" });
    if (req.method !== "GET" && req.method !== "HEAD") return stuur(res, 405, "Niet toegestaan", "text/plain");
    const f = path.normalize(path.join(ROOT, p));
    const rel = path.relative(ROOT, f);
    if (rel.startsWith("..") || /^(server|data-live|node_modules|synology|\.git)(\/|\\|$)/.test(rel) || path.basename(f).startsWith(".")) return stuur(res, 404, "Niet gevonden", "text/plain");
    if (!fs.existsSync(f) || !fs.statSync(f).isFile()) return stuur(res, 404, "Niet gevonden", "text/plain");
    return stuur(res, 200, fs.readFileSync(f), TYPES[path.extname(f)] || "application/octet-stream", { "Cache-Control": "no-cache" });
  } catch (e) {
    console.error(e);
    return stuur(res, 500, { fout: "Er ging iets mis: " + e.message });
  }
});

server.listen(PORT, () => {
  console.log(`Roosterwijzer draait op poort ${PORT} · gegevens in ${DATA_DIR}`);
  console.log(MAGIC_LINK ? "Aanmelden via e-maillink: AAN" : "Aanmelden via e-maillink: UIT (een gekend e-mailadres volstaat)");
});
