// Probe plugin (stage 0 of docs/figma-plugin-plan.md): everything that touches the document.
// The window builds the SVG, this file turns it into layers and reports what Figma did.
const KEY = 'pattern', PART = 'part', STORE = 'probe-results';

const post = (type, data) => figma.ui.postMessage(Object.assign({ type }, data));
const isPattern = (n) => n.type === 'FRAME' && n.getPluginData(KEY) !== '';
const paramsOf = (n) => JSON.parse(n.getPluginData(KEY));
const ringsGroup = (n) => n.children.find((c) => c.getPluginData(PART) === 'rings');
const paint = ({ hex, opacity }) => ({
  type: 'SOLID', opacity,
  color: { r: parseInt(hex.slice(1, 3), 16) / 255, g: parseInt(hex.slice(3, 5), 16) / 255, b: parseInt(hex.slice(5, 7), 16) / 255 },
});

// SVG → frame with a single "rings" group. The group keeps one common opacity,
// Center constraints keep the rings round when the frame is stretched.
function build({ svg, bg }) {
  const frame = figma.createNodeFromSvg(svg);
  const rings = frame.findOne((n) => n.name === 'rings');
  if (rings) {
    frame.appendChild(rings);
    for (const v of rings.children) v.constraints = { horizontal: 'CENTER', vertical: 'CENTER' };
    rings.setPluginData(PART, 'rings');
  }
  for (const c of [...frame.children]) if (c !== rings) c.remove();
  frame.name = 'Kolesa pattern';
  frame.clipsContent = true;
  frame.fills = bg ? [paint(bg)] : [];
  return { frame, rings };
}

// The layer id is stored too: a copy carries the id of its original, that is how a copy is recognised.
const remember = (node, params) => node.setPluginData(KEY, JSON.stringify(Object.assign({}, params, { id: node.id })));

function insert(msg) {
  const target = describe(), selected = figma.currentPage.selection[0];
  const { frame } = build(msg);
  if (target.kind === 'frame') {
    selected.insertChild(0, frame);
    if (selected.layoutMode !== 'NONE') frame.layoutPositioning = 'ABSOLUTE';
    frame.x = 0; frame.y = 0;
    frame.constraints = { horizontal: 'STRETCH', vertical: 'STRETCH' };
  } else if (target.kind === 'pattern') {   // next to the selected one, not on top of it
    const box = selected.absoluteBoundingBox;
    frame.x = box.x + box.width + 100; frame.y = box.y;
  } else {
    frame.x = Math.round(figma.viewport.center.x - frame.width / 2);
    frame.y = Math.round(figma.viewport.center.y - frame.height / 2);
  }
  frame.setRelaunchData({ edit: '' });
  remember(frame, msg.params);
  figma.currentPage.selection = [frame];
  if (target.kind !== 'frame') figma.viewport.scrollAndZoomIntoView([frame]);
  figma.commitUndo();
  watch(frame);
}

function update(node, msg) {
  const { frame, rings } = build(msg);
  const old = ringsGroup(node);
  if (rings) node.insertChild(old ? node.children.indexOf(old) : 0, rings);
  if (old) old.remove();
  frame.remove();
  node.fills = msg.bg ? [paint(msg.bg)] : [];
  if (msg.params) remember(node, msg.params);
}

function describe() {
  const sel = figma.currentPage.selection;
  if (sel.length !== 1) return { kind: 'none' };
  const n = sel[0], size = { w: Math.round(n.width), h: Math.round(n.height) };
  for (let p = n; p && p.type !== 'PAGE'; p = p.parent) if (p.type === 'INSTANCE') return { kind: 'instance' };
  if (isPattern(n)) { const params = paramsOf(n); return Object.assign({ kind: 'pattern', params, copy: params.id !== n.id }, size); }
  return n.type === 'FRAME' ? Object.assign({ kind: 'frame' }, size) : { kind: 'none' };
}

// Undo check: after an outside change the stored parameters and the visible rings must still agree.
// nodechange is the intended signal; the slow poll below tells whether it was missed.
let watched = null, seen = '', timer = 0;
const snapshot = (n) => { const g = ringsGroup(n); return { params: paramsOf(n).rings, layers: g ? g.children.filter((c) => /^ring-/.test(c.name)).length : 0 }; };
function watch(node) { watched = node.id; seen = JSON.stringify(snapshot(node)); }
async function compare(via) {
  const n = watched && await figma.getNodeByIdAsync(watched);
  if (!watched) return;
  if (!n || n.removed) { watched = null; post('undone', { gone: true, via }); return; }
  if (!isPattern(n)) return;
  const now = snapshot(n), key = JSON.stringify(now);
  if (key !== seen) { seen = key; post('undone', Object.assign(now, { via })); post('selection', describe()); }
}
function onNodeChange(e) {
  post('changes', { n: e.nodeChanges.length });
  clearTimeout(timer);
  timer = setTimeout(() => compare('событие'), 80);
}
setInterval(() => compare('опрос'), 1500);
let page = figma.currentPage;
page.on('nodechange', onNodeChange);
figma.on('currentpagechange', () => {
  page.off('nodechange', onNodeChange);
  page = figma.currentPage;
  page.on('nodechange', onNodeChange);
  post('selection', describe());
});
figma.on('selectionchange', () => {
  const d = describe();
  // Undo can bring the selection back before nodechange arrives, so the same layer keeps its last snapshot.
  if (d.kind === 'pattern' && figma.currentPage.selection[0].id !== watched) watch(figma.currentPage.selection[0]);
  post('selection', d);
});

const handlers = {
  async ready() {
    let results = {}, storage = 'да';
    try { results = (await figma.clientStorage.getAsync(STORE)) || {}; } catch (e) { storage = 'нет: ' + e.message; }
    const d = describe();
    if (d.kind === 'pattern') watch(figma.currentPage.selection[0]);
    post('init', { results, storage, command: figma.command || '', selection: d });
  },
  save: ({ results }) => figma.clientStorage.setAsync(STORE, results),
  insert(msg) { insert(msg); post('inserted', {}); },
  update(msg) {
    const n = figma.currentPage.selection[0], t = Date.now();
    if (describe().kind !== 'pattern') return;
    update(n, msg);
    watch(n);
    figma.commitUndo();
    post('updated', { ms: Date.now() - t });
  },
  // One undo step on a temporary layer: parameters and rings must both return from 5 to 8.
  // The layer leaves by undoing its own insertion, so the history stays as it was. A plain remove()
  // joins the next undo step, and undoing the slider then brought the layer back.
  async undoSelf({ before, after }) {
    const { frame } = build(before), state = () => (frame.removed ? 'слоя нет' : `параметры ${paramsOf(frame).rings}, слои ${snapshot(frame).layers}`);
    const undo = () => { figma.triggerUndo(); return new Promise((r) => setTimeout(r, 300)); };
    frame.x = figma.viewport.center.x; frame.y = figma.viewport.center.y;
    try {
      remember(frame, before.params); figma.commitUndo();
      update(frame, after); figma.commitUndo();
      const was = state();
      await undo();
      const now = state();
      await undo();
      post('undoSelf', { was, now });
    } finally { if (!frame.removed) { frame.remove(); figma.commitUndo(); } }
  },
  // Runs on a temporary frame that is removed at the end.
  speed({ jobs }) {
    const { frame } = build(jobs[0]);
    frame.x = figma.viewport.center.x; frame.y = figma.viewport.center.y;
    const out = {};
    try {
      for (const job of jobs) {
        const t = Date.now();
        for (let i = 0; i < job.times; i++) update(frame, job);
        out[job.name] = Math.round((Date.now() - t) / job.times);
      }
    } finally { frame.remove(); }
    post('speed', { out });
  },
  close: () => figma.closePlugin(),
};
figma.showUI(__html__, { width: 420, height: 720, themeColors: true });
figma.ui.onmessage = async (msg) => {
  try { await handlers[msg.type](msg); } catch (e) { post('error', { where: msg.type, text: String(e.message || e) }); }
};
