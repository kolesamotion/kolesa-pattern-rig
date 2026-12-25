# Kolesa Pattern Rig

Generator of the Kolesa.kz 2026 brand pattern. Web version first, then a Figma plugin.
Figma plugin plan (in Russian): [docs/figma-plugin-plan.md](docs/figma-plugin-plan.md). Stage 0 probe: `figma-plugin/probe`, built with `python3 tools/build_plugin.py OUT_DIR`.

- `web/` — static web generator (no build step). Published to GitHub Pages by `.github/workflows/pages.yml`.
  Run locally: `cd web && python3 -m http.server`, open http://localhost:8000.
- `web/js/pattern.js` — pure geometry + SVG builder, no DOM. The Figma plugin will reuse it
  (`figma.createNodeFromSvg(buildSVG(state))`).
- `web/js/app.js` — UI: variants, format presets / custom size, sliders, drag, colours, gradients,
  user presets (localStorage), share link (state in URL hash), SVG export, copy for Figma.
- `web/js/i18n.js` — RU (default), EN, KZ.

## Geometry

Brand book: Figma `BuFCFcybmuq8pbLxwmbNbh`, node 20:1716; reference Cavalry rig `Build/pattern_rig/rig.js`.

- Ring n = upper half-arc + lower half-arc around one centre.
- Upper centre-line radius `r0 + (n−1)·step`, lower `+ shift·step/2` (signature shift).
- Defaults: 8 rings, step 72, thickness 40, r0 60, shift 1, centre half-disc on.
- 3D: rings lie in z = 0, rotated by Z (in plane), X, Y and seen by a perspective camera (`camDist`); exported as filled outlines because a stroke cannot follow foreshortening.
- Navigation: 3D — LMB orbit, Ctrl/Cmd + LMB or wheel rotation Z, MMB pan, RMB drag / wheel dolly, H frame; 2D — LMB or MMB moves the pattern. Fixed focal length, so dolly also changes perspective.
- Ring colour `#005EFF` = `#0065DB` hard-light over `#0077FF`, flattened (blend modes are not exported).
- The pattern is never deformed; arcs grow from 9 o'clock.
- Relative scale 100 % = step is 11.6 % of the frame width (brand example 20:3150).

## Design system

UI follows the Kolesa design system (claude.ai artifact `7CtkB2B4Ma1KqD6GkQBkRa`). Copies of its `tokens.json`
and `bundle.css` live in `design/kolesa-ds/`; `python3 tools/build_ds.py` regenerates `web/ds/kds.css`
(token variables for light/dark + the `kds-btn`, `kds-input`, `kds-tabs`… styles). Icons are Core Icons,
exported to `web/js/icons.js`. Theme: light/dark, key D.

## Local build

`python3 tools/build_local.py out.html` makes one self-contained HTML that opens from disk.
