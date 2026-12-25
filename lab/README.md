# The Lab: fantasy quest prototypes

Two prototypes of the same idea. Nothing here touches the live homepage.

| URL | What it is |
| --- | --- |
| `/lab/` | Chooser page with the trade-offs |
| `/lab/map/` | **A. Explorable map**: walk a sprite around one painting, enter glowing places |
| `/lab/quest/` | **B. Quest scroll**: one page, chapter by chapter, paintings wash in like a tide |

## Where to edit things

```
lab/shared/
  content.js    ← ALL the words, links, experience, projects, FAQ. Edit here; both prototypes update.
  art/          ← the paintings (public domain, credited in content.js `art`)
  lab.css       ← colours/fonts (tokens at the top), quest log, mascot, bottle, scroll
  water.js      ← WebGL ripple effect (cell size, damping, strength)
  mascot.js     ← the water-drop sprite (SVG). Colour via --sprite / --sprite-deep in lab.css
  quest.js      ← quest log, XP, levels, toasts, sparkles
  sections.js   ← HTML template per place (like a Liquid include)
  bottle.js     ← message in a bottle + QR scroll
  linkedin-qr.svg
lab/map/        ← prototype A (map.js has walk speed, start point, marker logic)
lab/quest/      ← prototype B (scroll.js builds chapters from content.js)
```

Marker positions on the map are `mapX` / `mapY` (0 to 1) in `content.js` → `places`.

Progress is saved per browser in localStorage. Use **Reset quest** in the quest log to start over.

## Paintings

All from museum Open Access collections (public domain): The Met and the Art Institute of Chicago.
Full credits are in `content.js` and shown on each page.

## Round 3: `v3/`
- `v3/main.js`: chapter list (names, depths, scenery, painting, Sprout's line). Start here.
- `v3/scenery.js`: the deep canvas (fish schools, jellyfish, kelp, wreck, reef, grotto, trench + whale, seafloor).
- `v3/sprout3d.js`: Sprout in Three.js (`vendor/three.js` is a trimmed build of three r188). The "Waves" look adapts code by @leo.code.art; keep the credit.
- `v3/puzzles.js`: edit `GROUPS` (Sort the catch) and `ANSWERS` (the dive, depth = rarity).
