# Kolesa Pattern Rig

Generator of the Kolesa.kz 2026 brand pattern. Web version first, then a Figma plugin.
Figma plugin plan (in Russian): [docs/figma-plugin-plan.md](docs/figma-plugin-plan.md). Build and run it: see [Figma plugin](#figma-plugin) below.

- `web/` — static web generator (no build step). Published to GitHub Pages by `.github/workflows/pages.yml`.
  Run locally: `cd web && python3 -m http.server`, open http://localhost:8000.
- `web/js/pattern.js` — pure geometry + SVG builder, no DOM. `buildSVG` is the file for export,
  `buildFigmaSVG` the variant for `figma.createNodeFromSvg`: the `rings` group only, no background and no clip.
- `web/js/perimeter.js` — UI of `index.html`, shared with the Figma plugin: variants, format, parameters, colours, gradients,
  user presets (localStorage), share link (state in URL hash), SVG export. It reaches storage, link, clipboard,
  files and theme only through `web/js/host.js`; the plugin build swaps that file for `figma-plugin/host.js`.
- `web/js/i18n.js` — RU (default), EN, KZ.
- `web/perimeter.html` — the former address of the page: sends old links to the root with their settings.

## Geometry

Brand book: Figma `BuFCFcybmuq8pbLxwmbNbh`, node 20:1716; reference Cavalry rig `Build/pattern_rig/rig.js`.

- Ring n = upper half-arc + lower half-arc around one centre.
- Upper centre-line radius `r0 + (n−1)·step`, lower `+ shift·step/2` (signature shift).
- Rings never overlap: thickness is at most half a step with the shift on, a whole step without it (`maxThickness`). Links, presets
  and layers saved with thicker rings are brought to the limit when they are opened.
- Defaults: 8 rings, step 72, thickness 36, r0 60, shift 1, centre half-disc on.
- 3D: rings lie in z = 0, rotated by Z (in plane), X, Y and seen by a perspective camera (`camDist`); exported as filled outlines because a stroke cannot follow foreshortening.
- Navigation: 3D — LMB orbit, Ctrl/Cmd + LMB or wheel rotation Z, MMB pan, RMB drag / wheel dolly, H frame; 2D — LMB or MMB moves the pattern. Fixed focal length, so dolly also changes perspective.
- Ring colour `#005EFF` = `#0065DB` hard-light over `#0077FF`, flattened (blend modes are not exported).
- The pattern is never deformed; arcs grow from 9 o'clock.
- Relative scale 100 % = step is 11.6 % of the frame width (brand example 20:3150).

## Design system

The interface has its own small token set (`web/perimeter.css`). The Kolesa design system (claude.ai artifact `7CtkB2B4Ma1KqD6GkQBkRa`) was used by the
first version of the page: copies of its `tokens.json` and `bundle.css` live in `design/kolesa-ds/`, `python3 tools/build_ds.py`
turns them into `web/ds/kds.css`, which no page loads now. Icons are Core Icons,
exported to `web/js/icons.js`. Theme: light/dark, key D.

## Figma plugin

`python3 tools/build_plugin.py OUT_DIR` puts `manifest.json`, `code.js` and a single `ui.html` with built-in fonts into
`OUT_DIR`. In desktop Figma: Plugins → Development → Import plugin from manifest. It inserts the pattern
as a layer, into the selected frame if there is one, and edits a selected pattern in place; the parameters are stored in the
layer. `figma-plugin/code.js` works with the document and the window size, the `layer` and `pane` sections of `perimeter.js`
with the interface, `figma-plugin/window.css` holds the styles only the plugin has. Raise `version` in `figma-plugin/host.js`
with every published build. `--probe` builds the stage 0 probe (`figma-plugin/probe`) instead.

Fonts in `figma-plugin/fonts`: Golos Text and Geist Mono from Google Fonts, SIL OFL 1.1, licence texts are next to them.

## Local build

`python3 tools/build_local.py out.html` makes one self-contained HTML that opens from disk.
