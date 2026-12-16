"""Check local assets, page links and anchor targets with the standard library."""
from html.parser import HTMLParser
from xml.etree import ElementTree
import re
from pathlib import Path
from urllib.parse import urlsplit, unquote

ROOT = Path(__file__).resolve().parents[1]

class Page(HTMLParser):
    def __init__(self, path):
        super().__init__()
        self.links = []
        self.ids = set()
        self.controls = set()
        self.feed(path.read_text(encoding='utf-8'))
    def handle_starttag(self, tag, attributes):
        attrs = dict(attributes)
        if 'id' in attrs:
            assert attrs['id'] not in self.ids, f'Duplicate ID: {attrs["id"]}'
            self.ids.add(attrs['id'])
        if tag == "label" and "for" in attrs:
            self.controls.add(attrs["for"])
        for name in ("aria-controls", "aria-describedby"):
            self.controls.update(attrs.get(name, "").split())
        for name in ('href', 'src'):
            if name in attrs:
                self.links.append(attrs[name])
        if 'srcset' in attrs:
            self.links.extend(item.strip().split()[0] for item in attrs['srcset'].split(','))

pages = {path: Page(path) for path in ROOT.glob('*.html')}
symbols = {}
for path in (ROOT / 'assets').glob('*.svg'):
    ids = [node.attrib['id'] for node in ElementTree.parse(path).iter() if 'id' in node.attrib]
    assert len(set(ids)) == len(ids), f'{path.name}: duplicate SVG ID'
    symbols[path.resolve()] = set(ids)

for path, page in pages.items():
    missing = page.controls - page.ids
    assert not missing, f'{path.name}: missing control or description: {missing}'
    for link in page.links:
        url = urlsplit(link)
        if url.scheme or url.netloc:
            continue
        target = (path.parent / unquote(url.path)).resolve() if url.path else path
        assert target.is_relative_to(ROOT), f'Outside website: {link}'
        assert target.is_file(), f'{path.name}: Missing {link}'
        if url.fragment and target in pages:
            assert unquote(url.fragment) in pages[target].ids, f'{path.name}: Missing anchor {link}'
        if url.fragment and target in symbols:
            assert unquote(url.fragment) in symbols[target], f'{path.name}: missing SVG symbol {link}'

for path in ROOT.glob('*.css'):
    for link in re.findall(r"""url\(\s*['"]?([^'")\s]+)""", path.read_text(encoding='utf-8')):
        url = urlsplit(link)
        if not url.scheme and not url.netloc and url.path:
            target = (path.parent / unquote(url.path)).resolve()
            assert target.is_relative_to(ROOT) and target.is_file(), f'{path.name}: missing asset {link}'

print(f'Checked links, assets, controls and anchors in {len(pages)} pages')
