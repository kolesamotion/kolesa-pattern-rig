"""Build the Figma plugin folder that Figma opens through "Import plugin from manifest".
Usage: python3 tools/build_plugin.py OUT_DIR
Each web module gets its own scope: names such as `rad` exist in more than one file."""
import re, shutil, sys, pathlib
root = pathlib.Path(__file__).resolve().parent.parent
src, out = root / 'figma-plugin' / 'probe', pathlib.Path(sys.argv[1])

def module(name):
    s = (root / 'web' / 'js' / (name + '.js')).read_text(encoding='utf-8')
    names = re.findall(r'^export (?:const|function) (\w+)', s, flags=re.M)
    body = re.sub(r'^export (const|function) ', r'\1 ', s, flags=re.M)
    assert not re.search(r'^(import|export)\b', body, flags=re.M), name + ': unsupported import/export'
    return 'const %s = (() => {\n%s\nreturn { %s };\n})();' % (name, body, ', '.join(names))

out.mkdir(parents=True, exist_ok=True)
html = (src / 'ui.html').read_text(encoding='utf-8')
assert html.count('/* @module pattern */') == 1
(out / 'ui.html').write_text(html.replace('/* @module pattern */', module('pattern')), encoding='utf-8')
for f in ('manifest.json', 'code.js'):
    shutil.copy(src / f, out / f)
print('ok', out, sum(p.stat().st_size for p in out.iterdir()), 'bytes')
