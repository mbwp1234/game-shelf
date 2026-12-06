#!/usr/bin/env node
// Writes roms.json into the data folder: for every owned game, the dump files on the NAS
// that hold it. Run it on any machine that can see both folders, whenever ROMS changes:
//
//   node tools/index-roms.mjs <data_dir> <roms_dir> [--root <label>]
//
// --root is how the page names the folder, server first ("Server/Share/Games/ROMS"); the iPhone
// steps say to connect to that first part.
//
// The page reads roms.json to say where a game lives and whether it is backed up. Nothing
// here names a game: the titles come from games.js and the files from the folder.
// Matching is by words: every word of the title must appear in the file name, and the file
// with the fewest extra words wins, so "Moss Kingdom" finds "Moss Kingdom (USA)" and not "Moss Kingdom 2".
// Files that tie (Disc 1 / Disc 2, a base game and its update) are kept together.
// <data_dir>/rom-overrides.json may pin a game: {"GC|Title": ["Game Cube/file.zip"]} or
// {"GC|Title": []} for "no dump on purpose". <data_dir>/rom-folders.json names the folder
// for each system ({"GC": "My GameCube folder"}) where it differs from the defaults below.
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

export const FOLDERS = { GB: "GB", GBC: "GBC", GBA: "GBA", DS: "DS", "3DS": "3DS", N64: "N64", GC: "GameCube",
  Wii: "Wii", WiiU: "Wii U", NSW: "Switch", PS2: "PS2", X360: "Xbox 360", SNES: "SNES", PS1: "PS1" };
const DUMP = /\.(zip|7z|gb|gbc|gba|nds|3ds|cci|cia|z64|n64|v64|iso|rvz|gcz|ciso|wbfs|wua|wud|rpx|chd|cso|nsp|nsz|xci|xcz)$/i;
const STOP = new Set(["the", "a", "of", "and", "legend", "zelda", "version", "edition"]);

export function words(s, file) {
  let t = s.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase();
  if (file) t = t.replace(/\.[a-z0-9]+$/, "").replace(/\([^)]*\)|\[[^\]]*\]/g, " ").replace(/\b\d+\.\d+(\.\d+)?\b/g, " ");
  t = t.replace(/&/g, " and ").replace(/['’]/g, "").replace(/[^a-z0-9]+/g, " ").replace(/\bgta\b/g, "grand theft auto");
  // A lone 0 is how some dumps spell an O ("Runner-0").
  return t.split(" ").filter(w => w && !STOP.has(w)).map(w => w === "0" ? "o" : w);
}

export function match(title, files) {
  const want = words(title);
  if (!want.length) return [];
  const named = files.map(f => ({ f, have: words(path.basename(f.path), true) }));
  // Every title word in the file name, fewest extra words wins.
  let best = Infinity, top = [];
  for (const n of named) {
    if (!want.every(w => n.have.includes(w))) continue;
    const extra = n.have.filter(w => !want.includes(w)).length;
    if (extra < best) { best = extra; top = [n]; } else if (extra === best) top.push(n);
  }
  // Else a dump named with fewer words than the title ("Pocket Ranch" for "Pocket Ranch:
  // Deluxe Barn"): every file word in the title, two words at least, most words wins.
  if (!top.length) {
    let most = 1;
    for (const n of named) {
      if (n.have.length < 2 || !n.have.every(w => want.includes(w))) continue;
      if (n.have.length > most) { most = n.have.length; top = [n]; } else if (n.have.length === most) top.push(n);
    }
  }
  // Ties stay together only when they are the same name (Disc 1 and Disc 2, a game and its
  // update); two different games that tie are not one game.
  const same = top.length ? top[0].have.join(" ") : "";
  return top.filter(n => n.have.join(" ") === same).map(n => n.f).sort((a, b) => a.path.localeCompare(b.path, "en", { numeric: true }));
}

function list(root, rel) {
  const dir = path.join(root, rel);
  let names = [];
  try { names = fs.readdirSync(dir, { withFileTypes: true }); } catch { return []; }
  return names.filter(d => d.isFile() && DUMP.test(d.name) && !/^\[BIOS\]/i.test(d.name))
    .map(d => ({ path: rel + "/" + d.name, size: fs.statSync(path.join(dir, d.name)).size }));
}

function main([dataDir, romsDir]) {
  if (!dataDir || !romsDir) { console.error("usage: node tools/index-roms.mjs <data_dir> <roms_dir>"); process.exit(2); }
  const ctx = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(dataDir, "games.js"), "utf8"), ctx);
  const { P, OWN } = ctx.window.GAME_DATA;
  let pins = {};
  try { pins = JSON.parse(fs.readFileSync(path.join(dataDir, "rom-overrides.json"), "utf8")); } catch {}
  let named = {};
  try { named = JSON.parse(fs.readFileSync(path.join(dataDir, "rom-folders.json"), "utf8")); } catch {}
  const folders = { ...FOLDERS, ...named };
  const all = Object.fromEntries(Object.entries(folders).map(([k, rel]) => [k, list(romsDir, rel)]));
  const every = Object.values(all).flat();
  const games = {};
  let found = 0, owned = 0;
  for (const p of P) for (const t of OWN[p.id] || p.own || []) {
    owned++;
    const key = p.id + "|" + t;
    let hits;
    if (Array.isArray(pins[key])) hits = pins[key].map(r => every.find(f => f.path === r) || { path: r, size: null });
    else hits = (all[p.id] || []).length ? match(t, all[p.id]) : [];
    // A dump filed under the wrong system's folder still counts, and the path says where.
    if (!hits.length && !Array.isArray(pins[key])) hits = match(t, every).filter(f => f.size != null).slice(0, 4);
    if (hits.length) found++;
    games[key] = hits;
  }
  const ri = process.argv.indexOf("--root");
  const root = ri > 0 && process.argv[ri + 1] ? process.argv[ri + 1] : path.basename(romsDir);
  const out = { v: 1, at: new Date().toISOString(), root, folders, games };
  fs.writeFileSync(path.join(dataDir, "roms.json"), JSON.stringify(out, null, 1) + "\n");
  console.log(`${found} of ${owned} owned games have a dump.`);
  if (process.argv.includes("--show")) for (const [k, v] of Object.entries(games)) console.log(v.length ? "  " : "! ", k, "→", v.map(f => f.path).join(" + "));
}

if (import.meta.url === "file://" + path.resolve(process.argv[1] || "")) main(process.argv.slice(2).filter((a, k, all) => !a.startsWith("--") && all[k - 1] !== "--root"));
