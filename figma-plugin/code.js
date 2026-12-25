// The document side of the pattern plugin. The window is web/perimeter.html, put together by tools/build_plugin.py.
// So far it opens the window and keeps its settings; inserting into the layout is stage 2 of docs/figma-plugin-plan.md.
const post = (type, data) => figma.ui.postMessage(Object.assign({ type }, data));

// Presets are stored as one list. If they could not be read, the window starts empty, and writing would replace
// the real list with that empty one, so nothing is written until a read has worked.
let readable = false;

const handlers = {
  async start() {
    const kept = {};
    try {
      for (const key of await figma.clientStorage.keysAsync()) {
        if (key.startsWith('kp.')) kept[key] = await figma.clientStorage.getAsync(key);
      }
      readable = true;
    } catch (e) { console.error('Kolesa pattern: storage is not readable', e); }
    post('start', { kept: readable ? kept : {} });
  },
  async store({ id, key, text }) {
    let ok = readable;
    if (ok) try { await figma.clientStorage.setAsync(key, text); } catch (e) { ok = false; }
    post('stored', { id, ok });
  },
};

// 1240 × 700 is the smallest window in which perimeter keeps its full size. The smaller window is stage 3.
figma.showUI(__html__, { width: 1240, height: 700, themeColors: true });
figma.ui.onmessage = (msg) => handlers[msg.type](msg);
