"""Bundle web/ into one self-contained HTML that opens from disk (file://), no server needed.
Usage: python3 tools/build_local.py OUT.html"""
import pathlib, sys
from bundle import bundle, put, read
web = pathlib.Path(__file__).resolve().parent.parent / 'web'
html = read(web / 'index.html')
html = put(html, r'<link rel="stylesheet" href="perimeter\.css[^"]*">', '<style>\n' + read(web / 'perimeter.css') + '</style>')
html = put(html, r'<script type="module" src="js/perimeter\.js[^"]*"></script>', '<script>\n' + bundle(web / 'js' / 'perimeter.js') + '\n</script>')
pathlib.Path(sys.argv[1]).write_text(html, encoding='utf-8')
print('ok', len(html))
