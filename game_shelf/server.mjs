// Game Shelf server: the page from this app, the collection from your own folder.
// No dependencies. Nothing personal lives in this repo. DATA_DIR holds:
//   games.js          window.GAME_DATA = {P, OWN, COVERS}
//   covers/*.webp     box art, referenced from COVERS[key].src as "covers/<file>"
//   settings.json     optional: {"title": "..."}
//   got.json          hunt-list "got it" marks, written by this app only
// Any path is served from DATA_DIR when the file is there, else from the bundled www/.
import http from "node:http";
import fs from "node:fs/promises";
import { readFileSync, existsSync, createReadStream } from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
function options() { try { return JSON.parse(readFileSync("/data/options.json", "utf8")); } catch { return {}; } }
const OPT = options();
const DATA_DIR = path.resolve(process.env.DATA_DIR || OPT.data_dir || "/share/games");
const WWW = path.join(HERE, "www");
const PORT = +(process.env.PORT || 8099);
// Ingress traffic always arrives from the Supervisor's proxy; anything else is refused,
// so there is no open port and no login of its own: HA's login is the login.
const INGRESS_ONLY = process.env.INGRESS_ONLY !== "0";
const INGRESS_IP = "172.30.32.2";
const GOT = path.join(DATA_DIR, "got.json"), SETTINGS = path.join(DATA_DIR, "settings.json");
const KEY = /^[^\u0000-\u001f]{1,200}$/;

// The folder is a network share. If it is not mounted, the empty directory under it
// must not grow a got.json of its own: games.js is the marker that it is there.
const mounted = () => existsSync(path.join(DATA_DIR, "games.js"));

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json; charset=utf-8",
  ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".svg": "image/svg+xml", ".css": "text/css; charset=utf-8" };

async function readJSON(file, dflt) {
  try { return JSON.parse(await fs.readFile(file, "utf8")); }
  catch (e) { if (e.code === "ENOENT") return dflt; throw e; }
}
async function writeJSON(file, obj) {
  const tmp = file + ".tmp-" + process.pid + "-" + crypto.randomBytes(3).toString("hex");
  await fs.writeFile(tmp, JSON.stringify(obj, null, 2) + "\n");
  await fs.rename(tmp, file);
}
let chain = Promise.resolve();
const serial = fn => { const p = chain.then(fn, fn); chain = p.catch(() => {}); return p; };

// A path under root, or null. Decoded once, no dot segments, no escape from root.
export function inside(root, urlPath) {
  let rel;
  try { rel = decodeURIComponent(urlPath); } catch { return null; }
  if (rel.includes("\0")) return null;
  rel = rel.replace(/^\/+/, "");
  if (!rel || rel.endsWith("/")) rel += "index.html";
  if (rel.split("/").some(s => s === ".." || s === "." || s.startsWith("."))) return null;
  const full = path.resolve(root, rel);
  return full.startsWith(root + path.sep) ? full : null;
}
async function isFile(f) { try { return (await fs.stat(f)).isFile(); } catch { return false; } }

function send(res, code, body, type = "application/json; charset=utf-8", extra = {}) {
  res.writeHead(code, { "Content-Type": type, "Cache-Control": "no-cache", "X-Content-Type-Options": "nosniff", ...extra });
  res.end(typeof body === "string" || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}
function body(req) {
  return new Promise((ok, bad) => {
    let n = 0; const parts = [];
    req.on("data", c => { n += c.length; if (n > 64 * 1024) { bad(Object.assign(new Error("too big"), { code: 413 })); req.destroy(); } else parts.push(c); });
    req.on("end", () => { try { ok(JSON.parse(Buffer.concat(parts).toString("utf8") || "{}")); } catch { bad(Object.assign(new Error("bad json"), { code: 400 })); } });
    req.on("error", bad);
  });
}

async function state() {
  const s = await readJSON(SETTINGS, {});
  const got = await readJSON(GOT, {});
  return { mounted: mounted(), title: typeof s.title === "string" ? s.title : "", got: got && typeof got === "object" ? got : {} };
}

async function api(req, res, route) {
  if (route === "api/state" && req.method === "GET") return send(res, 200, await state());
  if (route === "api/got" && req.method === "POST") {
    if (!mounted()) return send(res, 503, { error: "The games folder is not mounted." });
    const b = await body(req);
    // One mark, or a batch (the first load hands over marks this browser kept itself).
    const ops = Array.isArray(b.ops) ? b.ops : [b];
    if (!ops.length || ops.length > 500 || ops.some(o => typeof o.key !== "string" || !KEY.test(o.key) || typeof o.on !== "boolean"))
      return send(res, 400, { error: "Expected {key, on}." });
    const got = await serial(async () => {
      const g = await readJSON(GOT, {});
      for (const o of ops) { if (o.on) g[o.key] = g[o.key] || new Date().toISOString(); else delete g[o.key]; }
      await writeJSON(GOT, g);
      return g;
    });
    return send(res, 200, { got });
  }
  return send(res, 404, { error: "Not found." });
}

async function handle(req, res) {
  if (INGRESS_ONLY && req.socket.remoteAddress?.replace(/^::ffff:/, "") !== INGRESS_IP) return send(res, 403, { error: "Ingress only." });
  const url = new URL(req.url, "http://x");
  const route = url.pathname.replace(/^\/+/, "");
  if (route.startsWith("api/")) return api(req, res, route);
  if (req.method !== "GET" && req.method !== "HEAD") return send(res, 405, { error: "Method not allowed." });
  // Data first, so the folder can carry its own games.js and covers; the page always comes
  // from the app, so a stray index.html on the share cannot replace it.
  const fromData = route !== "" && route !== "index.html" ? inside(DATA_DIR, url.pathname) : null;
  let file = fromData && await isFile(fromData) ? fromData : inside(WWW, url.pathname);
  if (!file || !await isFile(file)) {
    if (route === "games.js") return send(res, 200, "window.GAME_DATA=null;\n", TYPES[".js"]);
    return send(res, 404, "Not found", "text/plain; charset=utf-8");
  }
  const ext = path.extname(file).toLowerCase();
  const cache = route.startsWith("covers/") ? "public, max-age=604800" : "no-cache";
  const st = await fs.stat(file);
  res.writeHead(200, { "Content-Type": TYPES[ext] || "application/octet-stream", "Content-Length": st.size, "Cache-Control": cache, "X-Content-Type-Options": "nosniff" });
  if (req.method === "HEAD") return res.end();
  createReadStream(file).on("error", () => res.destroy()).pipe(res);
}

export function start(port = PORT) {
  const srv = http.createServer((req, res) => handle(req, res).catch(e => {
    if (!res.headersSent) send(res, e.code >= 400 && e.code < 600 ? e.code : 500, { error: e.code >= 400 ? e.message : "Something went wrong." });
    else res.destroy();
    if (!(e.code >= 400)) console.error(e);
  }));
  return new Promise(ok => srv.listen(port, () => ok(srv)));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  start().then(() => console.log(`Game Shelf on :${PORT}, data in ${DATA_DIR}${mounted() ? "" : " (games.js not found: is the folder mounted?)"}`));
}
