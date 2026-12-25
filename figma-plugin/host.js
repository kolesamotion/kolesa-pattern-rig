// web/js/host.js for the Figma window: the same interface, put in its place by tools/build_plugin.py.
// The window has no origin, so localStorage and the address bar are closed to it. What has to be kept goes to code.js,
// which can reach figma.clientStorage. Clipboard and files work as in a browser.
import { host as web } from '../web/js/host.js';

const WEB_VERSION = 'https://kolesamotion.github.io/kolesa-pattern-rig/perimeter.html';
const post = (msg) => parent.postMessage({ pluginMessage: msg }, '*');

let kept = {};               // key → JSON text: a copy of the storage, so the interface can read it without waiting
const answers = new Map();   // writes that code.js has not confirmed yet
let lastId = 0;

export const host = {
  ...web,
  start(run) {
    addEventListener('message', (e) => {
      const msg = e.data && e.data.pluginMessage;
      if (!msg) return;
      if (msg.type === 'start') { kept = msg.kept; run(); }
      if (msg.type === 'stored') { answers.get(msg.id)?.(msg.ok); answers.delete(msg.id); }
    });
    post({ type: 'start' });
  },
  store: {
    get(k, d) { try { return k in kept ? JSON.parse(kept[k]) : d; } catch { return d; } },
    set(k, v) {
      const id = ++lastId, text = kept[k] = JSON.stringify(v);
      return new Promise((resolve) => { answers.set(id, resolve); post({ type: 'store', id, key: k, text }); });
    },
  },
  theme: () => (document.documentElement.classList.contains('figma-dark') ? 'dark' : 'light'),
  openedWith: () => '',
  remember() { /* no address bar; the parameters will live in the layer (stage 2) */ },
  linkTo: (q) => WEB_VERSION + '#' + q,
};
