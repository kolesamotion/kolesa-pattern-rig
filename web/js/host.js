// What the interface needs from its surroundings: storage, the link, clipboard, files, the starting theme.
// This is the browser version. The Figma plugin is built with figma-plugin/host.js in its place, so the interface itself
// never touches localStorage, the address bar or matchMedia.
export const host = {
  // Runs the interface once its storage can be read. In a browser that is at once.
  start(run) { run(); },
  store: {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    // Says whether the value was really kept: true / false here, a promise of it in the plugin. Read it with await.
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } },
  },
  theme: () => (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'),
  // The state lives in the URL hash: the query the page was opened with, the current one, and a link to share.
  openedWith: () => location.hash.slice(1),
  remember(q) { history.replaceState(null, '', '#' + q); },
  linkTo: (q) => location.href.split('#')[0] + '#' + q,
  async copyText(txt) {
    try { await navigator.clipboard.writeText(txt); return true; } catch {
      const ta = document.createElement('textarea'); ta.value = txt; document.body.appendChild(ta); ta.select();
      let ok = false; try { ok = document.execCommand('copy'); } catch { /* ignore */ }
      ta.remove(); return ok;
    }
  },
  saveSVG(name, svg) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  },
};
