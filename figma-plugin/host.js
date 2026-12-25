// web/js/host.js for the Figma window: the same interface, put in its place by tools/build_plugin.py.
// The window has no origin, so localStorage and the address bar are closed to it. What has to be kept goes to code.js,
// which can reach figma.clientStorage. Clipboard and files work as in a browser.
import { host as web } from '../web/js/host.js';

const WEB_VERSION = 'https://kolesamotion.github.io/kolesa-pattern-rig/perimeter.html';
const post = (msg) => parent.postMessage({ pluginMessage: msg }, '*');

let kept = {};               // key → JSON text: a copy of the storage, so the interface can read it without waiting
let target = { kind: 'none' }, onTarget = null;
const answers = new Map();   // requests that code.js has not answered yet
let lastAsk = 0;
// Sends a request to code.js; the promise brings the answer, { ok }.
const ask = (type, data) => new Promise((resolve) => { answers.set(++lastAsk, resolve); post({ type, ask: lastAsk, ...data }); });

export const host = {
  ...web,
  start(run) {
    addEventListener('message', (e) => {
      const msg = e.data && e.data.pluginMessage;
      if (!msg) return;
      if (msg.type === 'start') { kept = msg.kept; target = msg.target; run(); }
      if (msg.type === 'target') { target = msg.target; onTarget?.(target); }
      if (msg.type === 'answer') { answers.get(msg.ask)?.(msg); answers.delete(msg.ask); }
    });
    // The interface cancels presses on its canvas, so they would leave the keyboard, and Ctrl/Cmd + Z, with the layout.
    addEventListener('pointerdown', () => window.focus(), true);
    post({ type: 'start' });
  },
  store: {
    get(k, d) { try { return k in kept ? JSON.parse(kept[k]) : d; } catch { return d; } },
    set(k, v) { return ask('store', { key: k, text: kept[k] = JSON.stringify(v) }).then((a) => a.ok); },
  },
  openedWith: () => '',
  remember() { /* no address bar: the parameters live in the layer */ },
  linkTo: (q) => WEB_VERSION + '#' + q,
  // The document. A target is what is selected: { kind, id, name, w, h, q }, where kind is
  // 'none', 'frame', 'pattern' or 'instance' (a pattern inside an instance: readable, not editable) and q its parameters.
  layer: {
    watch(fn) { onTarget = fn; fn(target); },
    insert: (data) => ask('insert', data),   // { into, beside, job: { svg, q, bg } }
    update: (data) => ask('update', data),   // { id, job, size, done }: done closes the undo step; the answer is { ok, target }
  },
  // The window itself. Its size belongs to code.js, which keeps it between openings.
  pane: {
    version: '0.3.0',   // raise it with every published build
    // theme('dark' | 'light'): Figma puts the class on <html> and changes it when the theme is switched. focus(true | false): the keys come here.
    watch({ theme, focus }) {
      const root = document.documentElement, tell = () => theme(root.classList.contains('figma-dark') ? 'dark' : 'light');
      new MutationObserver(tell).observe(root, { attributes: true, attributeFilter: ['class'] });
      addEventListener('focus', () => focus(true));
      addEventListener('blur', () => focus(false));
      tell(); focus(document.hasFocus());
    },
    resize: (data) => post({ type: 'resize', ...data }),   // { compact } or { width, height }; done: the change is over, keep it
  },
};
