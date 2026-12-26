# Changelog

## 0.5.0
- The same bar as every other house app: Home on the left, Shelf, Hunt and Pick one in the middle, Apps on the right. On a desk it is a rail down the left.
- The header is the title, the search and the systems. Nothing else.

## 0.4.0
- Home moves to the bottom left corner on a phone, where every other house app keeps it.
- Home goes back to the dashboard page you left (same tab, same place on the page) instead of always opening the top of Home.
- The title fits beside the header buttons on a phone.

## 0.3.1
- Inside the cases: moulded walls give an open case depth, the disc sits on the case's spindle with a clear rim and a rainbow data ring whose light turns as you rotate it, a paper insert is tucked behind the manual, the system name is moulded into the tray, and DS and Switch cards carry their ridges.

## 0.3.0
- Cases look like the real thing: real back covers under the sleeve (from TheGamesDB, `tools/fetch-backs.py` writes `backs.json`), printed spines per system, a manual in the lid, discs with a clear hub ring, game cards with labels, cardboard cartons with printed tops.
- A back with no scan is laid out like a real one, with screenshots where libretro has them.
- The NAS path is a label stuck on the back. The floor shadow stays on the floor as the case turns.

## 0.2.1
- Bigger boxes on a phone, about three across.
- The case turns freely on both axes, all the way round, with a mouse or a finger. On a phone the stage takes the drag; scroll from the panel below it.

## 0.2.0
- New look: a quiet header (title, search with a / shortcut, hunt list, play something) over a row that jumps to each system.
- Boxes stand on shelves at their real sizes, one scrolling plank per system.
- A game opens as a 3D case or box: drag to turn it, Spin, Flip to the back, Open a case to the disc or card, and walk the shelf by its spines.
- Where it lives: the dump's folder and file on the NAS, from `roms.json`, with Copy path.
- Play it on: Steam Deck (EmuDeck) and iPhone (Delta), each with its emulator, whether it's ready, and the steps.
- Each shelf says whether every game on it has a dump on the NAS.
- The size slider, the A–Z sort and the light theme are gone.

## 0.1.0
- First release: the cover wall and hunt list as a Home Assistant app with a sidebar panel.
- The collection is read from `data_dir`; the app carries no games of its own.
- Hunt-list "got it" marks are kept in `got.json` in the data folder, so every device sees them. Marks a browser kept before are handed over on its first visit.
- On a phone inside Home Assistant the page draws its own menu button and a Home button.
