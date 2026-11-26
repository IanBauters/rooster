/*
  Roosterwijzer – server
  - Toont de publieke site (index.html) en de beheerpagina (beheer.html).
  - Bewaart het rooster in DATA_DIR/rooster.json en maakt bij elke wijziging een back-up.
  - Geen extra pakketten nodig: enkel Node.js 18 of nieuwer.

  Instellingen (omgevingsvariabelen):
    PORT               poort (standaard 8080)
    DATA_DIR           map voor rooster.json en back-ups (standaard ./data-live)
    BEHEER_GEBRUIKER   gebruikersnaam voor de beheerpagina (standaard "beheer")
    BEHEER_WACHTWOORD  wachtwoord voor de beheerpagina (verplicht om te kunnen bewaren)
*/
"use strict";
const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { roosterNaarJs, roosterNaarJson } = require("../js/formaat.js");

const ROOT = path.resolve(__dirname, "..");
const PORT = +process.env.PORT || 8080;
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(ROOT, "data-live"));
const BACKUP_DIR = path.join(DATA_DIR, "backups");
const GEBRUIKER = process.env.BEHEER_GEBRUIKER || "beheer";
const WACHTWOORD = process.env.BEHEER_WACHTWOORD || "";
const MAX_BACKUPS = 200;

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".ico": "image/x-icon", ".md": "text/plain; charset=utf-8" };

// ---------- gegevens ----------
fs.mkdirSync(BACKUP_DIR, { recursive: true });
const ROOSTER = path.join(DATA_DIR, "rooster.json");
if (!fs.existsSync(ROOSTER)) {
  fs.copyFileSync(path.join(ROOT, "data", "rooster.json"), ROOSTER);
  console.log("Startgegevens gekopieerd naar", ROOSTER);
}
let roosterJs = null;
function leesRooster() { return JSON.parse(fs.readFileSync(ROOSTER, "utf8")); }
function maakJs() { roosterJs = roosterNaarJs(leesRooster()); }
maakJs();

function controleer(d) {
  const fouten = [];
  if (!d || typeof d !== "object") return ["Geen geldig rooster"];
  for (const k of ["LOCATIES", "REISTIJD", "INSTRUMENTEN"]) if (!d[k] || typeof d[k] !== "object") fouten.push(`${k} ontbreekt`);
  for (const k of ["INSTRUMENT_BLOKKEN", "GROEPSVAKKEN", "GROEPSMUSICEREN", "KEUZEVAKKEN", "CARROUSEL", "PAD_INDIVIDUEEL", "PRELUDE", "VOLWASSENEN_MCV", "VOLWASSENEN_MUZIEKLAB", "VOLWASSENEN_KEUZE"])
    if (!Array.isArray(d[k])) fouten.push(`${k} ontbreekt`);
  if (JSON.stringify(d).length > 5_000_000) fouten.push("Bestand te groot");
  return fouten;
}

function bewaar(d) {
  const stempel = new Date().toISOString().replace(/[:.]/g, "-");
  fs.copyFileSync(ROOSTER, path.join(BACKUP_DIR, `rooster-${stempel}.json`));
  const tmp = ROOSTER + ".tmp";
  fs.writeFileSync(tmp, roosterNaarJson(d));
  fs.renameSync(tmp, ROOSTER);
  maakJs();
  // Oudste back-ups opruimen
  const lijst = fs.readdirSync(BACKUP_DIR).filter((f) => f.endsWith(".json")).sort();
  for (const f of lijst.slice(0, Math.max(0, lijst.length - MAX_BACKUPS))) fs.unlinkSync(path.join(BACKUP_DIR, f));
}

// ---------- beveiliging ----------
function gelijk(a, b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}
function ingelogd(req) {
  if (!WACHTWOORD) return false;
  const h = req.headers.authorization || "";
  if (!h.startsWith("Basic ")) return false;
  const [g, ...w] = Buffer.from(h.slice(6), "base64").toString("utf8").split(":");
  return gelijk(g, GEBRUIKER) && gelijk(w.join(":"), WACHTWOORD);
}
function vraagLogin(res) {
  res.writeHead(401, { "WWW-Authenticate": 'Basic realm="Roosterwijzer beheer", charset="UTF-8"', "Content-Type": "text/plain; charset=utf-8" });
  res.end(WACHTWOORD ? "Aanmelden vereist" : "Beheer is uitgeschakeld: stel BEHEER_WACHTWOORD in.");
}
const BEVEILIGD = (p) => p === "/beheer.html" || p === "/js/beheer.js" || p === "/css/beheer.css" || p.startsWith("/api/");

// ---------- antwoorden ----------
function stuur(res, code, body, type = "application/json; charset=utf-8", extra = {}) {
  res.writeHead(code, { "Content-Type": type, "X-Content-Type-Options": "nosniff", "Referrer-Policy": "same-origin", ...extra });
  res.end(body);
}
function leesBody(req, max = 6_000_000) {
  return new Promise((ok, nok) => {
    let n = 0; const delen = [];
    req.on("data", (c) => { n += c.length; if (n > max) { nok(new Error("te groot")); req.destroy(); } else delen.push(c); });
    req.on("end", () => ok(Buffer.concat(delen).toString("utf8")));
    req.on("error", nok);
  });
}

const server = http.createServer(async (req, res) => {
  let p;
  try { p = decodeURIComponent(new URL(req.url, "http://x").pathname); } catch (e) { return stuur(res, 400, "Ongeldige URL", "text/plain"); }
  if (p === "/") p = "/index.html";

  if (BEVEILIGD(p) && !ingelogd(req)) return vraagLogin(res);

  try {
    // API
    if (p === "/api/rooster" && req.method === "GET") return stuur(res, 200, fs.readFileSync(ROOSTER), undefined, { "Cache-Control": "no-store" });
    if (p === "/api/rooster" && req.method === "PUT") {
      const d = JSON.parse(await leesBody(req));
      const fouten = controleer(d);
      if (fouten.length) return stuur(res, 400, fouten.join(", "), "text/plain; charset=utf-8");
      bewaar(d);
      console.log(new Date().toISOString(), "rooster bewaard");
      return stuur(res, 200, JSON.stringify({ ok: true }));
    }
    if (p === "/api/backups" && req.method === "GET") {
      const lijst = fs.readdirSync(BACKUP_DIR).filter((f) => /^rooster-.+\.json$/.test(f)).sort().reverse()
        .map((f) => ({ naam: f, tijd: fs.statSync(path.join(BACKUP_DIR, f)).mtime }));
      return stuur(res, 200, JSON.stringify(lijst));
    }
    const bm = p.match(/^\/api\/backups\/(rooster-[\w-]+\.json)$/);
    if (bm && req.method === "GET") {
      const f = path.join(BACKUP_DIR, bm[1]);
      if (!fs.existsSync(f)) return stuur(res, 404, "Niet gevonden", "text/plain");
      return stuur(res, 200, fs.readFileSync(f));
    }
    if (p.startsWith("/api/")) return stuur(res, 404, "Onbekend", "text/plain");

    // Het actuele rooster voor de publieke site
    if (p === "/data/rooster.js") return stuur(res, 200, roosterJs, TYPES[".js"], { "Cache-Control": "no-cache" });
    if (p === "/data/rooster.json") return stuur(res, 403, "Geen toegang", "text/plain");

    // Statische bestanden (enkel binnen de app-map, niet de server of data-live)
    if (req.method !== "GET" && req.method !== "HEAD") return stuur(res, 405, "Niet toegestaan", "text/plain");
    const f = path.normalize(path.join(ROOT, p));
    const rel = path.relative(ROOT, f);
    if (rel.startsWith("..") || /^(server|data-live|node_modules|\.git)(\/|\\|$)/.test(rel) || path.basename(f).startsWith(".")) return stuur(res, 404, "Niet gevonden", "text/plain");
    if (!fs.existsSync(f) || !fs.statSync(f).isFile()) return stuur(res, 404, "Niet gevonden", "text/plain");
    return stuur(res, 200, fs.readFileSync(f), TYPES[path.extname(f)] || "application/octet-stream", { "Cache-Control": "no-cache" });
  } catch (e) {
    console.error(e);
    return stuur(res, 500, "Er ging iets mis: " + e.message, "text/plain; charset=utf-8");
  }
});

server.listen(PORT, () => {
  console.log(`Roosterwijzer draait op poort ${PORT}`);
  console.log(`Gegevens: ${DATA_DIR}`);
  if (!WACHTWOORD) console.log("Let op: BEHEER_WACHTWOORD is niet ingesteld, de beheerpagina is uitgeschakeld.");
});
