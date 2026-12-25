// Smoke tests: node test/smoke.mjs. Starts the server on a fixture folder of invented games.
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SERVER = path.join(ROOT, "game_shelf", "server.mjs");
const PAGE = fs.readFileSync(path.join(ROOT, "game_shelf", "www", "index.html"), "utf8");
let pass = 0, fail = 0;
// check() takes a VALUE. Handing it a function would pass for ever, so that is a failure too.
function check(label, cond) {
  if (typeof cond === "function") { fail++; console.log("FAIL (handed a function) " + label); return; }
  if (cond) pass++; else { fail++; console.log("FAIL " + label); }
}

const FIXTURE = `window.GAME_DATA={P:[{id:"GB",name:"Game Boy",note:"",want:"E|Starfall Courier|A fixture.\\nG|Moss Kingdom|Another."}],OWN:{GB:["Lantern Quest"]},COVERS:{"GB|Lantern Quest":{src:"covers/lq.webp",ar:0.7}}};`;
function folder(withData) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "gs-"));
  if (withData) {
    fs.writeFileSync(path.join(d, "games.js"), FIXTURE);
    fs.mkdirSync(path.join(d, "covers"));
    fs.writeFileSync(path.join(d, "covers", "lq.webp"), Buffer.from("RIFF0000WEBP"));
    fs.writeFileSync(path.join(d, "settings.json"), JSON.stringify({ title: "Fixture Shelf" }));
    fs.writeFileSync(path.join(d, ".hidden"), "no");
  }
  return d;
}
let port = 18900;
async function boot(dir, env = {}) {
  const p = ++port;
  const child = spawn(process.execPath, [SERVER], { env: { ...process.env, DATA_DIR: dir, PORT: String(p), INGRESS_ONLY: "0", ...env }, stdio: ["ignore", "pipe", "inherit"] });
  await new Promise((ok, bad) => { child.stdout.once("data", ok); child.once("exit", c => bad(new Error("server exited " + c))); });
  return { child, url: u => `http://127.0.0.1:${p}/${u}` };
}
const raw = (u, o) => fetch(u, o);
const json = async (u, o) => { const r = await fetch(u, o); return { status: r.status, body: await r.json().catch(() => null), r }; };
const post = (u, b) => json(u, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) });

// The harness itself: a false assertion must count as a failure.
{ const before = fail; check("deliberate failure (expected, proves the harness counts)", false); check("harness counts a false assertion", fail === before + 1); fail = before; pass--; }

/* ---- page ---- */
check("page: the title is the app's name alone", /<title>Game Shelf<\/title>/.test(PAGE));
check("page: house drawer pasted exactly once", PAGE.split("house-drawer v1 BEGIN").length === 2 && PAGE.split("house-drawer v1 END").length === 2);
check("page: menu button is wired", /getElementById\("hamenu"\)\.onclick=/.test(PAGE));
check("page: home goes back to the dashboard page you left", PAGE.includes("window.PurdyHouseDrawer.home()"));
check("page: home sits bottom left, not in the header", /\.homeorb\{position:fixed;left:/.test(PAGE) && PAGE.indexOf('id="homeorb"') < PAGE.indexOf('<header class="top">'));
check("page: home orb is wired", /getElementById\("homeorb"\)\.onclick=/.test(PAGE));
check("page: kiosk subscribe asks for safe areas", /kioskMode:true,handleSafeArea:true/.test(PAGE));
check("page: insets read through --sa-*", !/[^(]env\(safe-area-inset/.test(PAGE.replace(/var\(--sa-\w+,env\(safe-area-inset-\w+,0px\)\)/g, "")));
check("page: marks go through api/got", PAGE.includes('api("POST","api/got"'));
check("page: localStorage marks handed over", PAGE.includes("ops:old.map"));
check("page: missing data has its own message", PAGE.includes("reach the games folder"));
// The pasted drawer is verbatim from its canonical copy (its one `|| 0` is a timestamp); the rest is ours.
const OURS = PAGE.replace(/\/\* house-drawer v1 BEGIN[\s\S]*house-drawer v1 END \*\//, "");
check("page: no zero-hiding defaults", !/\?\? 0\)|\|\| 0\)/.test(OURS));
check("page: only relative URLs for data", !/["'(]\/(games\.js|covers\/|api\/)/.test(PAGE));
for (const m of PAGE.matchAll(/<script(?![^>]*src)[^>]*>([\s\S]*?)<\/script>/g)) {
  try { new Function(m[1].replace(/^\s*\(async\(\)=>/, "(async()=>")); check("page: inline script parses", true); }
  catch (e) { check("page: inline script parses: " + e.message, false); }
}

check("page: dump index read relatively", PAGE.includes('fetch("roms.json"'));
check("page: no index is not the same as no dump", PAGE.includes("ROMS?(ROMS.games[") && PAGE.includes("No NAS index yet"));
check("page: header A, search with / shortcut", PAGE.includes('id="q"') && PAGE.includes('e.key==="/"'));
check("page: drag release bound to the window", PAGE.includes('window.addEventListener("pointerup",endDrag)'));
check("page: the case turns on both axes with no clamp", PAGE.includes("pose.rx=drag.rx-dy*.45") && !/pose\.rx=Math\.max\(-70/.test(PAGE));
check("page: the stage owns the gesture", PAGE.includes("cursor:grab;touch-action:none;"));
check("page: backs read relatively", PAGE.includes('fetch("backs.json"'));
check("page: a missing back is made, not left blank", PAGE.includes("else madeBack(bb,s,g,m,"));
check("page: every system with a case has a printed spine", ["GC","Wii","WiiU","NSW","DS","3DS","PS2","X360","N64","GBA","GB","GBC"].every(k => new RegExp("\\b" + k + ':\\{bg:"').test(PAGE) || PAGE.includes('"' + k + '":{bg:"')));
check("page: the floor shadow does not tilt with the case", /floor: `[^`]*translateY\(\$\{drop\}px\) rotateX\(90deg\)/.test(PAGE));
check("page: an open case has walls inside", (PAGE.match(/kind: 'wall'/g) || []).length === 4 && PAGE.includes("lidF.push(...walls("));
check("page: the disc sits on a spindle", PAGE.includes("e.appendChild(box(m.spindle))"));
check("page: the disc sheen is turned by paint", PAGE.includes('sheen:obj.querySelector(".dsheen")') && PAGE.includes("parts.sheen.style.transform"));
check("page: a cancelled drag restores the pose", /pointercancel"&&drag\.live\)\{pose\.rx=drag\.rx/.test(PAGE));

/* ---- ROM index matcher (invented names) ---- */
const { match, words } = await import(path.join(ROOT, "tools", "index-roms.mjs"));
const F = n => ({ path: "X/" + n, size: 1 });
const files = [F("Moss Kingdom (USA).zip"), F("Moss Kingdom 2 (USA).zip"), F("Lantern Quest (World) (Disc 1).zip"), F("Lantern Quest (World) (Disc 2).zip"),
  F("Lantern Quest - Night Edition (USA).zip"), F("Starfall Courier [0100ABC][v0][BASE].nsp"), F("Starfall Courier 1.2.0 [0100ABD][v65536][UPD].nsp"),
  F("Five-0 Runner (USA).zip"), F("Grand Theft Pony (USA).zip"), F("Pocket Ranch (USA).wua"), F("Legend of Zelda, The - Moss Tower (USA).zip")];
const names = r => r.map(f => f.path.slice(2));
check("index: a number in the file but not the title loses", names(match("Moss Kingdom", files)).join() === "Moss Kingdom (USA).zip");
check("index: the numbered one still matches its own title", names(match("Moss Kingdom 2", files)).join() === "Moss Kingdom 2 (USA).zip");
check("index: discs stay together", match("Lantern Quest", files).length === 2);
check("index: a base game and its update stay together", match("Starfall Courier", files).length === 2);
check("index: a lone 0 reads as O", names(match("Five-O Runner", files)).join() === "Five-0 Runner (USA).zip");
check("index: a file named with fewer words still matches", names(match("Pocket Ranch: Deluxe Barn", files)).join() === "Pocket Ranch (USA).wua");
check("index: one shared word is not a match", match("Pocket Pony", files).length === 0);
check("index: titles without the series prefix match", names(match("Moss Tower", files)).join() === "Legend of Zelda, The - Moss Tower (USA).zip");
check("index: accents fold", words("Pokémon").join() === "pokemon");

/* ---- server, data mounted ---- */
const dir = folder(true);
const A = await boot(dir);
try {
  let r = await raw(A.url(""));
  check("/ serves the page", r.status === 200 && (await r.text()).includes('id="ttl"'));
  r = await raw(A.url("games.js"));
  check("games.js comes from the data folder", r.status === 200 && (await r.text()).includes("Lantern Quest"));
  check("games.js is not cached", r.headers.get("cache-control") === "no-cache");
  r = await raw(A.url("covers/lq.webp"));
  check("covers come from the data folder", r.status === 200 && r.headers.get("content-type") === "image/webp");
  check("covers may be cached", /max-age/.test(r.headers.get("cache-control")));
  check("a missing cover is a 404", (await raw(A.url("covers/none.webp"))).status === 404);
  check("traversal refused", (await raw(A.url("..%2f..%2fetc%2fpasswd"))).status === 404);
  check("encoded traversal refused", (await raw(A.url("covers/%2e%2e/%2e%2e/server.mjs"))).status === 404);
  check("dot files refused", (await raw(A.url(".hidden"))).status === 404);
  check("POST to a file refused", (await raw(A.url("games.js"), { method: "POST" })).status === 405);

  let s = await json(A.url("api/state"));
  check("state: mounted", s.status === 200 && s.body.mounted === true);
  check("state: title from settings", s.body.title === "Fixture Shelf");
  check("state: no marks yet", Object.keys(s.body.got).length === 0);

  s = await post(A.url("api/got"), { key: "GB|Moss Kingdom", on: true });
  check("got: one mark", s.status === 200 && !!s.body.got["GB|Moss Kingdom"]);
  check("got: written to got.json", !!JSON.parse(fs.readFileSync(path.join(dir, "got.json"), "utf8"))["GB|Moss Kingdom"]);
  s = await post(A.url("api/got"), { ops: [{ key: "GB|Starfall Courier", on: true }, { key: "GB|Moss Kingdom", on: false }] });
  check("got: batch applies in order", s.status === 200 && !!s.body.got["GB|Starfall Courier"] && !s.body.got["GB|Moss Kingdom"]);
  const [x, y] = await Promise.all([post(A.url("api/got"), { key: "a|1", on: true }), post(A.url("api/got"), { key: "a|2", on: true })]);
  const after = JSON.parse(fs.readFileSync(path.join(dir, "got.json"), "utf8"));
  check("got: concurrent writes both land", x.status === 200 && y.status === 200 && after["a|1"] && after["a|2"]);
  check("got: bad op refused", (await post(A.url("api/got"), { key: "x" })).status === 400);
  check("got: non-boolean refused", (await post(A.url("api/got"), { key: "x", on: "yes" })).status === 400);
  check("got: broken JSON refused", (await raw(A.url("api/got"), { method: "POST", body: "{" })).status === 400);
  check("unknown api is 404", (await json(A.url("api/nope"))).status === 404);
} finally { A.child.kill(); }

/* ---- server, folder not mounted ---- */
const empty = folder(false);
const B = await boot(empty);
try {
  const r = await raw(B.url("games.js"));
  check("unmounted: games.js is a null stub, not a 404", r.status === 200 && (await r.text()).includes("GAME_DATA=null"));
  const s = await json(B.url("api/state"));
  check("unmounted: state says so", s.body.mounted === false);
  check("unmounted: marks refused", (await post(B.url("api/got"), { key: "GB|x", on: true })).status === 503);
  check("unmounted: nothing written under the mount point", !fs.existsSync(path.join(empty, "got.json")));
  check("unmounted: the page still loads", (await raw(B.url(""))).status === 200);
} finally { B.child.kill(); }

/* ---- ingress only ---- */
const C = await boot(dir, { INGRESS_ONLY: "1" });
try { check("ingress only: a direct request is refused", (await raw(C.url(""))).status === 403); }
finally { C.child.kill(); }

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
