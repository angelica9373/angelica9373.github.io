# angelica9373.github.io

My personal site. Plain HTML, CSS and a little JS. No build step: edit a file, push, and GitHub Pages updates in about a minute.

Live at **https://angelica9373.github.io**

## How the styling works

The whole look comes from 4 attributes on the `<html>` tag in `index.html`:

```html
<html data-type="y2k" data-color="y2k" data-layout="y2k" data-fx="sparkles grain marquee reveal">
```

| Attribute     | Controls                                   | Folder                 |
|---------------|--------------------------------------------|------------------------|
| `data-type`   | fonts, heading weight, letter spacing      | `css/layers/type/`     |
| `data-color`  | palette, background, gradients             | `css/layers/color/`    |
| `data-layout` | corner radius, borders, shadows, spacing   | `css/layers/layout/`   |
| `data-fx`     | effects, space-separated so they stack     | `css/layers/fx/`       |

Mixing styles = pointing each attribute at a different layer, e.g. Y2K colors with brutalist layout:
`data-color="y2k" data-layout="brutalist"`. Remove an attribute (or set it to empty) to fall back to the plain defaults.

### Try combos live

Open the site with `?remix` on the end (`https://angelica9373.github.io/?remix`, or locally). A panel lets you flip layers and prints the exact attributes to paste back into `index.html`. Visitors never see it.

## Files

```
index.html            content + the 4 style attributes
css/tokens.css        every design variable with its default value (the menu of what you can change)
css/base.css          page structure; reads the variables, rarely needs edits
css/layers.css        @imports every layer file
css/layers/_template.css   copy this to start a new layer
css/layers/type|color|layout|fx/*.css
js/main.js            reveal-on-scroll, sparkle cursor, ?remix panel, list of layer names
assets/               headshot, resume, favicon
```

## Make a new style layer (example: brutalist layout)

1. Copy `css/layers/_template.css` to `css/layers/layout/brutalist.css`.
2. Change the selector to `[data-layout="brutalist"]` and set only the variables you want (see `css/tokens.css`):
   ```css
   [data-layout="brutalist"] {
     --radius: 0;
     --radius-btn: 0;
     --border-w: 3px;
     --shadow: 6px 6px 0 #000;
     --card-blur: 0px;
   }
   ```
3. Add `@import url("layers/layout/brutalist.css");` to `css/layers.css`.
4. Add `"brutalist"` to the `layout` list at the top of `js/main.js` so it shows in the remix panel.
5. Set `data-layout="brutalist"` in `index.html`.

Need a new font? Add it to the Google Fonts `<link>` in `index.html`, then use it in a type layer.
FX layers use `~=` so several can be on at once: `[data-fx~="glitch"] .hero__title { ... }`.

## Placeholders to swap

- `assets/headshot.svg` → your photo (e.g. `assets/headshot.jpg`, then update the `<img src>` in `index.html`)
- `assets/resume.pdf` → your real resume, same filename
- FAQ answers in `index.html` say "Your answer here."
- "See full breakdown" links still point to the Framer case-study pages until those get rebuilt here.

## Run locally

```bash
python3 -m http.server 8000
# open http://localhost:8000/?remix
```
