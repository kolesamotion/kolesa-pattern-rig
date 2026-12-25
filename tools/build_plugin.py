"""Build a plugin folder that Figma opens through "Import plugin from manifest".
Usage: python3 tools/build_plugin.py [--probe] OUT_DIR
Without a flag: the pattern plugin, i.e. web/perimeter.html with figma-plugin/host.js, window.css and the fonts built in.
--probe: the stage 0 probe, figma-plugin/probe."""
import argparse, base64, pathlib, re
root = pathlib.Path(__file__).resolve().parent.parent
web, plugin = root / 'web', root / 'figma-plugin'
read = lambda p: p.read_text(encoding='utf-8')

def bundle(entry, swap=None):
    """One plain script out of an ES module and what it imports. Each module keeps its own scope: names such as
    `rad` exist in more than one file. swap = (module, replacement); only the replacement sees the original."""
    names, parts = {}, []
    def add(path):
        if path in names:
            return names[path]
        def bind(m):
            dep = (path.parent / m[2].split('?')[0]).resolve()
            if swap and dep == swap[0] and path != swap[1]:
                dep = swap[1]
            return 'const {%s} = %s;' % (m[1].replace(' as ', ': '), add(dep))
        body = re.sub(r"^import \{(.*?)\} from '(.*?)';$", bind, read(path), flags=re.M)
        exports = re.findall(r'^export (?:const|(?:async )?function) (\w+)', body, flags=re.M)
        body = re.sub(r'^export (?=const |function |async function )', '', body, flags=re.M)
        assert not re.search(r'^(import|export)\b', body, flags=re.M), '%s: unsupported import / export' % path.name
        names[path] = 'm%d_%s' % (len(parts), re.sub(r'\W', '_', path.stem))
        parts.append('const %s = (() => {\n%s\nreturn { %s };\n})();' % (names[path], body, ', '.join(exports)))
        return names[path]
    add(entry.resolve())
    js = "'use strict';\n" + '\n'.join(parts)
    assert '</script' not in js.lower() and '<!--' not in js, 'the script would break the page it is put into'
    return js

def put(html, pattern, text):
    html, n = re.subn(pattern, lambda m: text, html, flags=re.M)
    assert n == 1, '%s: found %d times' % (pattern, n)
    return html

def pattern_window():
    fonts = re.sub(r'url\(([\w-]+\.woff2)\)', lambda m: 'url(data:font/woff2;base64,%s)' % base64.b64encode((plugin / 'fonts' / m[1]).read_bytes()).decode(), read(plugin / 'fonts' / 'fonts.css'))
    html = read(web / 'perimeter.html')
    html = put(html, r'^<link rel="icon" .*>\n', '')
    html = put(html, r'^<link rel="preconnect" href="https://fonts\.googleapis\.com">\n', '')
    html = put(html, r'^<link rel="preconnect" href="https://fonts\.gstatic\.com" crossorigin>\n', '')
    html = put(html, r'^<link href="https://fonts\.googleapis\.com/.*" rel="stylesheet">$', '<style>\n' + fonts + '</style>')
    html = put(html, r'<link rel="stylesheet" href="perimeter\.css[^"]*">', '<style>\n' + read(web / 'perimeter.css') + read(plugin / 'window.css') + '</style>')
    js = bundle(web / 'js' / 'perimeter.js', swap=((web / 'js' / 'host.js').resolve(), (plugin / 'host.js').resolve()))
    html = put(html, r'<script type="module" src="js/perimeter\.js[^"]*"></script>', '<script>\n' + js + '\n</script>')
    assert not re.search(r'<(?:link|script|img)\b[^>]*(?:href|src)=', html), 'the window must not load anything'
    return html

def probe_window():
    return put(read(plugin / 'probe' / 'ui.html'), r'/\* @module pattern \*/', bundle(web / 'js' / 'pattern.js').replace('const m0_pattern =', 'const pattern ='))

args = argparse.ArgumentParser()
args.add_argument('--probe', action='store_true')
args.add_argument('out', type=pathlib.Path)
args = args.parse_args()
src = plugin / 'probe' if args.probe else plugin
files = {f: read(src / f) for f in ('manifest.json', 'code.js')}
files['ui.html'] = probe_window() if args.probe else pattern_window()
args.out.mkdir(parents=True, exist_ok=True)
for name, text in files.items():
    (args.out / name).write_text(text, encoding='utf-8', newline='\n')
print('ok', args.out, sum((args.out / f).stat().st_size for f in files), 'bytes')
