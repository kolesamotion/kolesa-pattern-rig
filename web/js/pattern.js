// Kolesa.kz 2026 brand pattern — pure geometry + SVG builder.
// No DOM access: the Figma plugin uses the same module (figma.createNodeFromSvg(buildFigmaSVG(state))).
//
// Geometry (brand book, Figma 20:1716; Cavalry rig Build/pattern_rig/rig.js):
//   ring n (1..N) = upper half-arc + lower half-arc around one centre.
//   upper centre-line radius  r0 + (n-1)*step
//   lower centre-line radius  r0 + (n-1)*step + shift*step/2   (signature "сдвиг")
//   core = filled lower half-disc, radius (r0 - step + shift*step/2) + thickness/2
//   Arcs grow from 9 o'clock (Draw). The pattern is never deformed.
//   Rings never overlap: with the shift on, a ring is at most half a step thick, so the halves only touch at the corners.

export const LIMITS = {
  rings: [1, 100, 1],   // slider stops at 20 (SLIDER_MAX in perimeter.js), the field takes up to 100
  shift: [0, 1, 0.01],
  step: [8, 300, 1],
  thickness: [1, 200, 1],
  gap: [0, 360, 1],
  twist: [-90, 90, 1],
  r0: [0, 400, 1],
  skip: [0, 19, 1],
  draw: [0, 100, 1],
  dropout: [0, 100, 1],
  seed: [1, 999, 1],
  tsRatio: [0.01, 10, 0.001],
  scale: [5, 1000, 1],
  gradAngle: [0, 360, 1],
  ringOpacity: [0, 100, 1],
  bgOpacity: [0, 100, 1],
  rotX: [-180, 180, 1],
  rotY: [-180, 180, 1],
  rotZ: [-180, 180, 1],
  camDist: [300, 20000, 10],
  panX: [-20000, 20000, 1],
  panY: [-20000, 20000, 1],
};

// Brand defaults (Figma 20:1716).
export const DEFAULTS = {
  variant: 'main',
  rings: 8, shift: 1, step: 72, thickness: 36, gap: 0, twist: 0,
  r0: 60, core: true, skip: 0, draw: 100, dropout: 0, seed: 1,
  variation: false,       // per-ring gap/angle variation (broken C-rings)
  linkTS: true,           // thickness follows step (UI only: thickness = step × tsRatio)
  tsRatio: 0.5,           // the thickest the rings may be with the shift on, see maxThickness
  threeD: false,          // real 3D: rings rotated in space, perspective camera
  rotX: 55, rotY: -25, rotZ: 0,   // degrees
  camDist: 2400,          // camera distance from the pattern centre, brand px (dolly)
  panX: 0, panY: 0,       // camera pan, brand px in the image plane
  gradient: false,
  ringColor: '#005EFF',
  bgColor: '#0077FF',
  bgOn: true,
  grad: ['#0023A6', '#0042FF', '#0023A6'],
  gradOpacity: [100, 100, 100],   // per stop, %
  ringOpacity: 100,               // %, solid ring colour
  bgOpacity: 100,                 // %
  gradAngle: 45,
  width: 1920, height: 1080,
  cx: 0.5, cy: 0.5,       // centre as a fraction of the frame
  scaleMode: 'rel',       // 'rel' = relative to frame width, 'abs' = % of brand px
  scale: 100,
};

// Variants = parameter presets on top of the current state.
export const VARIANTS = {
  main:     { shift: 1, gap: 0, twist: 0, variation: false, threeD: false, gradient: false, skip: 0, core: true, rings: 8, scaleMode: 'rel', scale: 100 },
  cropped:  { shift: 1, gap: 0, twist: 0, variation: false, threeD: false, gradient: false, skip: 3, core: false, rings: 9, scaleMode: 'rel', scale: 45 },
  '3d':     { shift: 1, gap: 0, twist: 0, variation: false, threeD: true,  gradient: false, skip: 0, core: true, rings: 8, rotX: 55, rotY: -25, rotZ: 0, camDist: 2400, panX: 0, panY: 0 },
  broken:   { shift: 0, gap: 120, twist: 0, variation: true, threeD: false, gradient: false, skip: 0, core: false, rings: 5, scaleMode: 'rel', scale: 60 },
  gradient: { shift: 1, gap: 0, twist: 0, variation: false, threeD: false, gradient: true,  skip: 0, core: true, rings: 8 },
};

// Per-ring coefficients used by the Cavalry rig for open C-rings (Figma 20:1767).
const GAP_K = [0.4, 0.8, 0.55, 0.3, 1, 0.65, 0.45, 0.9];
const ANGLE0 = [0, 135, 45, 270, 180, 90, 225, 315];

// Brand reference: in Figma 20:3150 the ring step is 11.6 % of the frame width.
const REL_STEP_OF_WIDTH = 0.116;

export function scaleFactor(s) {
  if (s.scaleMode === 'abs') return s.scale / 100;
  return (s.scale / 100) * (s.width * REL_STEP_OF_WIDTH) / 72;
}

function rng(seed) {   // mulberry32
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const f = (v) => (Math.round(v * 100) / 100).toString();
const rad = (d) => (d * Math.PI) / 180;

// Arc on screen coords (y down). Angles in degrees, 0 = 3 o'clock, 90 = 6 o'clock,
// 180 = 9 o'clock, 270 = 12 o'clock. Draws from a0 to a1 (either direction, |a1-a0| <= 360).
function arcPath(r, a0, a1) {
  const span = a1 - a0;
  if (Math.abs(span) < 0.01 || r <= 0) return '';
  const sweep = span > 0 ? 1 : 0;
  if (Math.abs(span) >= 359.99) {   // full circle = two halves
    const m = a0 + span / 2;
    return arcPath(r, a0, m) + ' ' + arcPath(r, m, a1).replace(/^M[^A]+/, '');
  }
  const large = Math.abs(span) > 180 ? 1 : 0;
  const x0 = r * Math.cos(rad(a0)), y0 = r * Math.sin(rad(a0));
  const x1 = r * Math.cos(rad(a1)), y1 = r * Math.sin(rad(a1));
  return `M${f(x0)} ${f(y0)}A${f(r)} ${f(r)} 0 ${large} ${sweep} ${f(x1)} ${f(y1)}`;
}


// Rings may touch but not overlap. The centre lines of neighbouring rings are step·(1 − shift/2) apart where the upper halves
// meet the lower ones: half a step with the shift on, a whole step without it. Between 0 and 1 the shift is only being animated.
export const maxThickness = (s) => s.step * (1 - s.shift / 2);
// The same for a state about to be shown or saved: the controls must say what is drawn.
export function fitThickness(s) {
  s.thickness = Math.min(s.thickness, maxThickness(s));
  s.tsRatio = Math.min(s.tsRatio, maxThickness(s) / s.step);
  return s;
}

// Ring geometry in pattern-local units (centre 0,0, before scale): a list of arcs {r, a0, a1}
// per ring (angles as in arcPath), the ring thickness and the core half-disc radius.
export function buildRings(s) {
  const rand = rng(s.seed * 9973);
  const d = Math.max(0, Math.min(100, s.draw)) / 100;
  const thick = Math.min(s.thickness, maxThickness(s));
  const out = [];
  for (let n = 1; n <= s.rings; n++) {
    const hidden = rand() < s.dropout / 100;
    if (n <= s.skip || hidden) continue;
    const ru = s.r0 + (n - 1) * s.step;
    const rl = ru + (s.shift * s.step) / 2;
    const g = Math.max(0, Math.min(360, s.variation ? s.gap * GAP_K[n % 8] : s.gap));
    const rot = n * s.twist + (s.variation ? ANGLE0[n % 8] : 0);
    // Gap sits at 3 o'clock: half is cut from the upper arc, half from the lower one.
    const half = Math.max(0, 180 - g / 2) * d;
    const arcs = [];
    if (half > 0.01) {
      arcs.push({ r: ru, a0: 180 + rot, a1: 180 + rot + half });
      arcs.push({ r: rl, a0: 180 + rot, a1: 180 + rot - half });
    }
    if (arcs.length) out.push({ n, arcs });
  }
  let coreR = 0;
  if (s.core && s.skip === 0 && s.shift > 0) coreR = Math.max(0, s.r0 - s.step + (s.shift * s.step) / 2 + thick / 2);
  return { rings: out, thick, coreR };
}

// 3D: the pattern lies in the plane z = 0; it is turned by rotZ (in its plane), tilted by rotX,
// turned by rotY, then seen by a perspective camera at distance camDist looking at the centre.
// The focal length is fixed (FOCAL), so moving the camera closer (dolly) both enlarges the pattern
// and strengthens perspective, like a real camera in Cinema 4D. Pan shifts the image plane.
export const FOCAL = 2400;
export function makeProjector(s) {
  const cz = Math.cos(rad(s.rotZ)), sz = Math.sin(rad(s.rotZ));
  const cx = Math.cos(rad(s.rotX)), sx = Math.sin(rad(s.rotX));
  const cy = Math.cos(rad(s.rotY)), sy = Math.sin(rad(s.rotY));
  const D = s.camDist, px = s.panX || 0, py = s.panY || 0;
  return (x, y) => {
    const x1 = x * cz - y * sz, y1 = x * sz + y * cz;
    const y2 = y1 * cx, z2 = y1 * sx;
    const x3 = x1 * cy + z2 * sy, z3 = -x1 * sy + z2 * cy;
    const w = FOCAL / Math.max(D * 0.05, D + z3);
    return [x3 * w + px, y2 * w + py];
  };
}

function sampleArc(r, a0, a1) {
  const n = Math.max(2, Math.ceil(Math.abs(a1 - a0) / 2.5));
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const a = rad(a0 + ((a1 - a0) * i) / n);
    pts.push([r * Math.cos(a), r * Math.sin(a)]);
  }
  return pts;
}
const poly = (pts, P) => 'M' + pts.map(([x, y]) => { const [X, Y] = P(x, y); return `${f(X)} ${f(Y)}`; }).join('L') + 'Z';

// Band of an arc as a closed outline (outer edge forward, inner edge back), projected.
function bandPath(arc, t, P) {
  const outer = sampleArc(arc.r + t / 2, arc.a0, arc.a1);
  const inner = sampleArc(Math.max(0, arc.r - t / 2), arc.a1, arc.a0);
  return poly(outer.concat(inner), P);
}

// Opacity attribute only when it isn't 100 %, so default exports stay unchanged.
const alphaAttr = (name, pct) => (pct == null || +pct >= 100 ? '' : ` ${name}="${+(Math.max(0, +pct) / 100).toFixed(3)}"`);
const esc = (c) => String(c).replace(/[^#0-9a-fA-F]/g, '');

// The "rings" group in its place in the format, with the gradient it may refer to.
function ringsLayer(s) {
  const outerR = s.r0 + (s.rings - 1) * s.step + s.step / 2 + Math.min(s.thickness, maxThickness(s)) / 2;

  let defs = '';
  let paint = esc(s.ringColor);
  if (s.gradient) {
    const a = rad(s.gradAngle);
    const dx = Math.cos(a) * outerR, dy = Math.sin(a) * outerR;
    defs = `<defs><linearGradient id="kp-grad" gradientUnits="userSpaceOnUse" x1="${f(-dx)}" y1="${f(-dy)}" x2="${f(dx)}" y2="${f(dy)}">` +
      ['0', '0.5', '1'].map((o, i) => `<stop offset="${o}" stop-color="${esc(s.grad[i])}"${alphaAttr('stop-opacity', s.gradOpacity?.[i])}/>`).join('') +
      `</linearGradient></defs>`;
    paint = 'url(#kp-grad)';
  }

  const { body, tf } = ringsGroup(s, paint);
  const ringsAlpha = s.gradient ? '' : alphaAttr('opacity', s.ringOpacity);   // rings never overlap, so group opacity = fill opacity
  return { defs, rings: `<g id="rings" transform="${tf}"${ringsAlpha}>${body}</g>` };
}
const svgTag = (W, H) => `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" fill="none">`;

export function buildSVG(s) {
  const W = s.width, H = s.height, { defs, rings } = ringsLayer(s);
  const bg = s.bgOn ? `<rect id="background" width="${W}" height="${H}" fill="${esc(s.bgColor)}"${alphaAttr('fill-opacity', s.bgOpacity)}/>` : '';
  return svgTag(W, H) + `${defs}<clipPath id="kp-clip"><rect width="${W}" height="${H}"/></clipPath>` +
    `<g id="Kolesa pattern">${bg}<g clip-path="url(#kp-clip)">${rings}</g></g></svg>`;
}

// For figma.createNodeFromSvg: the rings alone. In Figma the background is the fill of the frame and the frame itself
// clips, so a background rectangle and a clip path would only leave an extra layer and a mask.
export function buildFigmaSVG(s) {
  const { defs, rings } = ringsLayer(s);
  return svgTag(s.width, s.height) + defs + rings + '</svg>';
}

// Rings (and core) in pattern-local units plus the transform that places them in the format.
function ringsGroup(s, paint) {
  const W = s.width, H = s.height;
  const k = scaleFactor(s);
  const cx = s.cx * W, cy = s.cy * H;
  const { rings, thick, coreR } = buildRings(s);
  let body = '';
  if (s.threeD) {
    // Projected rings are filled outlines: a stroke can't follow perspective foreshortening.
    const P = makeProjector(s);
    if (coreR > 0) body += `<path id="core" d="${poly(sampleArc(coreR, 180, 0), P)}" fill="${paint}"/>`;
    for (const r of rings) {
      body += `<path id="ring-${r.n}" d="${r.arcs.map((a) => bandPath(a, thick, P)).join('')}" fill="${paint}"/>`;
    }
  } else {
    if (coreR > 0) body += `<path id="core" d="M${f(-coreR)} 0A${f(coreR)} ${f(coreR)} 0 0 0 ${f(coreR)} 0Z" fill="${paint}"/>`;
    const sw = f(thick);
    for (const r of rings) {
      body += `<path id="ring-${r.n}" d="${r.arcs.map((a) => arcPath(a.r, a.a0, a.a1)).join(' ')}" stroke="${paint}" stroke-width="${sw}" fill="none"/>`;
    }
  }

  // In 2D the pattern turns in its plane by rotZ (in 3D rotZ is part of the projection).
  const rot2d = !s.threeD && s.rotZ ? ` rotate(${f(s.rotZ)})` : '';
  const tf = `translate(${f(cx)} ${f(cy)}) scale(${f(k)})${rot2d}`;
  return { body, tf };
}

// Preview-only: the same rings drawn across a larger viewport (format px; x/y may be negative),
// in one flat colour, no background, no clipping. Shows how the pattern continues past the format.
export function buildGhostSVG(s, x, y, w, h, color = 'currentColor') {
  const { body, tf } = ringsGroup(s, color);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${f(x)} ${f(y)} ${f(w)} ${f(h)}" preserveAspectRatio="none" fill="none">` +
    `<g transform="${tf}">${body.replace(/ id="[^"]*"/g, '')}</g></svg>`;
}
