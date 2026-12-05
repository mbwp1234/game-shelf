# Game Shelf

A Home Assistant app (add-on): a cover wall of a game collection and a hunt list, in a sidebar panel behind Home Assistant's login.

The repository holds code only. The collection itself (`games.js` and the cover images) lives in a folder on your own storage, named by the `data_dir` option. See [DOCS.md](game_shelf/DOCS.md).

Add `https://github.com/mbwp1234/game-shelf` as an app repository, install **Game Shelf**, and turn on *Show in sidebar*.

Development: `node test/smoke.mjs`. Before the first commit in a clone, run `sh tools/install-hooks.sh`.
