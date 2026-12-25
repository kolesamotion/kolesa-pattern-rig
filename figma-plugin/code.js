// The document side of the pattern plugin. The window is web/perimeter.html, put together by tools/build_plugin.py:
// it owns the parameters and draws the SVG. This file turns the SVG into layers, keeps the parameters in the layer,
// and tells the window what is selected.
const KEY = 'pattern', PART = 'part', VERSION = 1;
const post = (type, data) => figma.ui.postMessage(Object.assign({ type }, data));

// ---------- the pattern as a layer: frame "Kolesa pattern" (its fill is the background) > group "rings" ----------
// The parameters live in the frame as the same query string the web version keeps in its link.
const read = (n) => { try { const d = JSON.parse(n.getPluginData(KEY)); return typeof d.q === 'string' ? d.q : null; } catch (e) { return null; } };
const write = (n, q) => n.setPluginData(KEY, JSON.stringify({ v: VERSION, q }));
const ringsOf = (n) => n.children.find((c) => c.getPluginData(PART) === 'rings');
const channel = (hex, i) => parseInt(hex.slice(i, i + 2), 16) / 255;
const fill = (bg) => (bg ? [{ type: 'SOLID', opacity: bg.opacity, color: { r: channel(bg.color, 1), g: channel(bg.color, 3), b: channel(bg.color, 5) } }] : []);

// A new frame at the top of the page. With no visible rings the SVG has no layers and the frame stays empty.
function build({ svg, q, bg }) {
  const frame = figma.createNodeFromSvg(svg), rings = frame.children.find((c) => c.name === 'rings');
  if (rings) {
    rings.setPluginData(PART, 'rings');
    // The import leaves Scale, which would squeeze the rings into ovals when the frame is stretched.
    for (const c of rings.children) c.constraints = { horizontal: 'CENTER', vertical: 'CENTER' };
  }
  frame.name = 'Kolesa pattern';
  frame.clipsContent = true;
  frame.fills = fill(bg);
  write(frame, q);
  frame.setRelaunchData({ edit: '' });
  return frame;
}

// into = id of the frame to fill, beside = id of the pattern a copy is made of, neither = the middle of the screen.
async function insert({ into, beside, job }) {
  const home = into && await figma.getNodeByIdAsync(into), model = beside && await figma.getNodeByIdAsync(beside);
  if (into && !home) return false;
  const frame = build(job);
  try {
    if (home) {
      const { width, height } = home;   // before the insertion: a hugging frame would grow around the pattern
      // Under everything else, but above a pattern that is already there: below it the new one would not be seen.
      home.insertChild(home.children.reduce((at, c, i) => (read(c) === null ? at : i + 1), 0), frame);
      if (home.layoutMode !== 'NONE') frame.layoutPositioning = 'ABSOLUTE';
      frame.resize(width, height);
      frame.x = 0; frame.y = 0;
      frame.constraints = { horizontal: 'STRETCH', vertical: 'STRETCH' };
    } else {
      const { x, y } = figma.viewport.center;
      frame.x = Math.round(x - frame.width / 2); frame.y = Math.round(y - frame.height / 2);
      if (model) {   // to the right of the whole artboard the original is in, so the copy covers nothing there
        let board = model;
        while (board.parent.type !== 'PAGE') board = board.parent;
        const a = board.absoluteBoundingBox, m = model.absoluteBoundingBox;
        if (a && m) { frame.x = Math.round(a.x + a.width + 100); frame.y = Math.round(m.y); }
      }
      const v = figma.viewport.bounds;
      if (frame.x < v.x || frame.y < v.y || frame.x + frame.width > v.x + v.width || frame.y + frame.height > v.y + v.height) figma.viewport.scrollAndZoomIntoView([frame]);
    }
  } catch (e) { frame.remove(); throw e; }
  figma.currentPage.selection = [frame];
  figma.commitUndo();
  tell();
}

// Only what the plugin made is replaced: the name, the place, effects and layers added by hand stay.
// Changes pile up into one undo step until `done`, so a drag of a slider is undone at once.
async function update({ id, job, size, done }) {
  const node = await figma.getNodeByIdAsync(id);
  if (!node || node.removed || read(node) === null) return;   // deleted meanwhile: nothing to write to
  if (job) {
    if (size) node.resize(size.width, size.height);
    const next = build(job), rings = ringsOf(next), old = ringsOf(node);
    try {
      if (rings) node.insertChild(old ? node.children.indexOf(old) : 0, rings);
      if (old) old.remove();
      node.fills = fill(job.bg);
      write(node, job.q);
    } finally { next.remove(); }
  }
  if (done) figma.commitUndo();
}

// ---------- what the window works on ----------
function describe() {
  const sel = figma.currentPage.selection, n = sel[0];
  if (sel.length !== 1) return { kind: 'none' };
  const q = read(n), about = { id: n.id, name: n.name, w: n.width, h: n.height };
  for (let p = n; p && p.type !== 'PAGE'; p = p.parent) {
    if (p.type === 'INSTANCE') return q === null ? { kind: 'none' } : Object.assign({ kind: 'instance', q }, about);
  }
  if (n.type !== 'FRAME' && n.type !== 'COMPONENT') return { kind: 'none' };
  return Object.assign(q === null ? { kind: 'frame' } : { kind: 'pattern', q }, about);
}
// Undo on the canvas, a resize, a rename or a colleague's edit change the layer without changing the selection.
let told = '', timer = 0, page = null;
function tell() {
  const target = describe(), text = JSON.stringify(target);
  if (text === told) return;
  told = text;
  post('target', { target });
}
const onNodeChange = () => { clearTimeout(timer); timer = setTimeout(tell, 80); };
function watchPage() {
  if (page) page.off('nodechange', onNodeChange);
  page = figma.currentPage;
  page.on('nodechange', onNodeChange);
}

// ---------- settings of the window ----------
// Presets are stored as one list. If they could not be read, the window starts empty, and writing would replace
// the real list with that empty one, so nothing is written until a read has worked.
let readable = false;
async function start() {
  const kept = {};
  try {
    for (const key of await figma.clientStorage.keysAsync()) {
      if (key.startsWith('kp.')) kept[key] = await figma.clientStorage.getAsync(key);
    }
    readable = true;
  } catch (e) { console.error('Kolesa pattern: storage is not readable', e); }
  const target = describe();
  told = JSON.stringify(target);
  post('start', { kept: readable ? kept : {}, target });
  watchPage();
  figma.on('selectionchange', tell);
  figma.on('currentpagechange', () => { watchPage(); tell(); });
}
async function store({ key, text }) {
  if (!readable) return false;
  await figma.clientStorage.setAsync(key, text);
}

// 1240 × 700 is the smallest window in which perimeter keeps its full size. The smaller window is stage 3.
figma.showUI(__html__, { width: 1240, height: 700, themeColors: true });
// One at a time and in order. A message with `ask` gets an answer: ok is false when the work failed. The answer to an update
// also says what the layer is now: it may have been renamed, resized or deselected while the update was on its way.
const handlers = { start, store, insert, update };
let queue = Promise.resolve();
figma.ui.onmessage = (msg) => {
  queue = queue.then(async () => {
    let ok = false;
    try { ok = (await handlers[msg.type](msg)) !== false; } catch (e) { console.error('Kolesa pattern: ' + msg.type, e); }
    if (!msg.ask) return;
    if (msg.type !== 'update') return post('answer', { ask: msg.ask, ok });
    const target = describe();
    told = JSON.stringify(target);
    post('answer', { ask: msg.ask, ok, target });
  });
};
