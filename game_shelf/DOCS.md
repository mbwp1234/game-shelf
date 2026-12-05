# Game Shelf

A cover wall of your game collection, one shelf per system, plus a hunt list with tiers.

## Your data

The app ships with no games. It reads them from the folder named by `data_dir` (default `/share/games`):

- `games.js` sets `window.GAME_DATA = {P, OWN, COVERS}`:
  - `P`: the systems, each `{id, name, note, want}`, where `want` holds one `Tier|Title|Note` line per hunted game (tiers E essential, D deep cut, G grail).
  - `OWN[systemId]`: the titles you own.
  - `COVERS["systemId|Title"]`: `{src, ar}`, where `src` is a relative path such as `covers/x.webp` and `ar` is width ÷ height.
- `covers/`: the images `COVERS` points at.
- `settings.json` (optional): `{"title": "My Game Shelf"}`.
- `got.json` is written by the app when you mark a hunted game as got.

Point the folder at network storage (Settings → System → Storage → Add network storage, usage **Share**) so the list never has to live in this repository or in `/config/www`, which is served without a login.

A missing cover falls back to a drawn banner cover. When `games.js` cannot be found the page says so instead of showing an empty shelf.

Edits to `games.js` show on the next reload; it is never cached.
