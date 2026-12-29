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

## v4: `v4/`
Built from the v4 design brief. Everything in the scene is glowing characters; everything readable is plain HTML.
- `v4/index.html` + `v4/v4.css`: all sections (Surface, About 40 m, Experience 120 m, Projects 260 m, Tools 480 m, Contact 1000 m), Skip to menu, slim depth marker. Each section's real depth is its `data-depth`. Colour tokens at the top of the CSS. Edit words directly in the HTML.
- `v4/deep.js`: the manta ray (a real 3D mesh, shaped and flapped in its vertex shader) rendered to one pixel per character cell, then drawn as glyphs with the water or marine snow. Lowers its character count automatically on slow phones.
- `v4/deep.js` scenes: last light (About), currents (Experience), one abstract motif per project drawn inside its `.proj__scene` box, ribbons (Tools), the ember seafloor (Contact). The scene and the ray dim under text. The ray roams the whole screen, keeps to open water when there is room, and follows the cursor on desktop.
- `v4/main.js`: scroll to depth (interpolated between sections), which scene is showing, headings that resolve from characters once, fade-ins, and the no-3D fallback.
- Fish: small schools of `><>` character fish, simulated on the CPU in `deep.js` (`_fishStep`) and written to a tiny image the glyph pass reads. They scatter from the cursor, a finger and the ray.
- Project scenes react to the pointer (hover on desktop, touch on phones): lights gather to it, the wall clears under it, a lens shows the street map, holding stops the digit stream, competitors light up near it.
- Opening wave: plays once per visit (sessionStorage `v4-wave`), skipped with reduced motion. Drawn in the glyph pass (`uIntro`), written from scratch.
- Fish shapes: the main school swims into a shape per section (`SHAPES` in `deep.js`: bars, arrow, pin, robot, mail), placed in the biggest open patch of water on screen (`spot`, from `main.js`).
- Other sea creatures (`_critSeed`/`_critStep`/`_critDraw` in `deep.js`): jellyfish in the upper water, an eel in the middle, an anglerfish lure in the deep, drawn into the fish image. Gentle swells keep rolling at the surface.
- Experience: the fish fill a shopping cart drawn in gold characters (`CARTS` in `deep.js`). The seafloor grows a reef (kelp and coral in the quad shader) and a crab walks along it.
- Questions (700 m) holds the FAQ. "Reel me back to the top" in Contact drops a fishing line that hooks the cursor and scrolls to the top (`#reel` in `main.js`); reduced motion jumps straight up.
- The Resume button still points at the placeholder `assets/resume.pdf`.
- Resume button still points to the placeholder `assets/resume.pdf` until the one-page public resume is added.

## v5: `v5/`
The fish journey, video game look: a second take on the same resume site, to compare with v4. Thirteen pages: surface (the fish leaps), open ocean, reef (2), kelp forest, reef market (5 projects and a tool stall), ocean floor (crab FAQ) and contact, where the fish takes the bait, rides the line up and slips away at the top.
- `v5/index.html` + `v5/v5.css`: all the words and the page styling. Each `<section class="page">` is one page and one camera shot.
- The story: one line per page in `data-tale` on each section. The red crab (`pal` in `ocean.js`) meets the fish on the reef and walks along the market with it. `ride()` in `main.js` and `ocean.js` is the trip up on the line.
- `v5/main.js`: scrolling. A normal scroll glides to the next page, a slow one moves freely (`push > 55` is the line between them, `LONG` is how long the big trips take). Also the crab stories. On phones the page handles the swipes itself: a page longer than the screen scrolls to its end first (the small gold arrow shows there is more), and the next swipe moves on.
- `v5/ocean.js`: the journey. `SHOTS` at the top holds one camera shot per page (depth, distance, angle, where the fish rests). Also how the fish swims, the lure, small fish, bubbles, foam between places and lens effects. The ending starts on the ocean floor: the hook sinks in (`drop`) as the fish swims over from the crabs, then `reel`, `hop` and `freed` pull it up, let it slip off and hop back in, all in one shot. While the camera breaks the surface (`split`), both worlds are drawn and joined at the waterline. Lowers its resolution by itself on slow devices, only while the page rests.
- `v5/surface.js`: the sunlit sea, far islands (`LAND`) and the fish's wake; the sky's colours are `skyColor` in `kit.js`. `v5/crab.js`: the three crabs; the short text on their cards is in `CARDS`, the full answers are the `.story` cards in `index.html`. `v5/fish.js`: the mahi-mahi. `v5/reef.js`: sand, rock and corals.
- `v5/market.js`: the reef market. `STALLS` holds each stall's sign, awning colours and goods; `FILL` has one function per kind of stall. The street replaces a stretch of the reef while you are there (`market()` in `kit.js`), and its lantern light is `lamps()` in `kit.js`. `cull` in `reef.js` skips corals that are out of view.
- `v5/glow.js`: `WORLDS` gives each page its own water: the colour looking down, ahead and up, how much sunlight is left, how strongly corals and plants glow, and the sunbeams. Also the small glowing jellyfish. The glow itself is `alive()` in `kit.js`: it brightens where you point and where the fish swims.
- The big waves are `ROLL` in `v5/surface.js` (direction, length, height, speed). They only rise away from the fish, so the water around it stays calm.
- `v5/octopus.js`: the AI sidekick on the Tools page. It acts out the skills: the three AI ones are in `SHOWS` (a recipe scroll, baby octopus helpers, sorting sea finds) and play in turn; any other skill gets a glowing jar and a card with the project it was used in. The skills are buttons in `index.html`: `data-skill` is the act, `data-used` is the project on the card. Its place, height and size are in `OCTO` in `ocean.js`.
- `v5/whale.js`: the whale that drifts past far behind the fish on the About page.
- `v5/wreck.js`: the shipwreck and the treasure chest on the last page. Where they lie is in `LOST` in `ocean.js`. The chest opens when the fish arrives, and a tap throws coins.
- `v5/sculpt.js`: turns blended blobs into smooth meshes (used for the crabs and the octopus). `v5/kit.js`: water, sky and lantern light, generated textures, wind ripples (`rippleTexture`, `RIPPLES`).
- `v5/blender/` + `v5/bake/`: the market's light is worked out in Blender. `export.js` writes the market's shapes to a folder, `bake.py` lights them in Cycles and saves two small pictures (about 0.9 MB together) that the page reads. Run both again after changing the shapes in `market.js`, and put the new point count in `BAKED` in `kit.js`; until then the page uses its simpler built-in light.
- `v5/vendor/three.js`: trimmed build of three r188. No model files; the shapes are generated in code and the only pictures are the baked light.
