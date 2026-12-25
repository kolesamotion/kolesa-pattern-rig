"""Shared by build_plugin.py and build_local.py: ES modules into one script, and replacements in a page."""
import re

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
