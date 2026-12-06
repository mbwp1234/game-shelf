# Game Shelf

Your game collection as boxes on shelves, one plank per system at the boxes' real sizes, plus a hunt list with tiers. Open a game to turn its case in 3D, open it, flip it to the back, and see where its dump lives on your NAS and how to play it on a Steam Deck or in Delta on an iPhone.

## Your data

The app ships with no games. It reads them from the folder named by `data_dir` (default `/share/games`):

- `games.js` sets `window.GAME_DATA = {P, OWN, COVERS}`:
  - `P`: the systems, each `{id, name, note, want}`, where `want` holds one `Tier|Title|Note` line per hunted game (tiers E essential, D deep cut, G grail).
  - `OWN[systemId]`: the titles you own.
  - `COVERS["systemId|Title"]`: `{src, ar}`, where `src` is a relative path such as `covers/x.webp` and `ar` is width ÷ height.
- `covers/`: the images `COVERS` points at.
- `settings.json` (optional): `{"title": "My Game Shelf"}`.
- `got.json` is written by the app when you mark a hunted game as got.
- `roms.json` (optional): where each owned game's dump lives. Build it with `node tools/index-roms.mjs <data_dir> <roms_dir> --root <Server/Share/…/ROMS>` from any machine that can see both folders, and again whenever the ROM folders change. `rom-overrides.json` next to it can pin a game to files (`{"GC|Title": ["Game Cube/file.zip"]}`) or to none (`[]`). Without `roms.json` the page says nothing about backups rather than calling everything missing.

Point the folder at network storage (Settings → System → Storage → Add network storage, usage **Share**) so the list never has to live in this repository or in `/config/www`, which is served without a login.

A missing cover falls back to a drawn banner cover. When `games.js` cannot be found the page says so instead of showing an empty shelf.

Edits to `games.js` show on the next reload; it is never cached.
