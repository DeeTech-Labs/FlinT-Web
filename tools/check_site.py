"""Check local assets, links and anchor targets in the GitHub Pages file set."""
import posixpath
import re
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit, unquote
from xml.etree import ElementTree

ROOT = Path(__file__).resolve().parents[1]


class Page(HTMLParser):
    def __init__(self, path):
        super().__init__()
        self.name = path.name
        self.links = []
        self.ids = set()
        self.controls = set()
        self.feed(path.read_text(encoding='utf-8'))
        self.close()

    def handle_starttag(self, tag, attributes):
        attrs = dict(attributes)
        if 'id' in attrs:
            if attrs['id'] in self.ids:
                raise ValueError(f'{self.name}: duplicate ID: {attrs["id"]}')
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


def published_files():
    # Match "Prepare public files" in .github/workflows/pages.yml. URL paths must
    # retain their exact spelling even when the local filesystem ignores case.
    missing = {'index.html', '.nojekyll', '*.css', '*.js', 'assets/'}
    for path in ROOT.iterdir():
        if path.name == 'assets' and path.is_dir() and not path.is_symlink():
            missing.discard('assets/')
            for asset in path.rglob('*'):
                if asset.is_file() and asset.resolve().is_relative_to(ROOT):
                    yield asset
        elif path.name in ('.nojekyll', 'CNAME') or (
                not path.name.startswith('.') and path.suffix in ('.html', '.css', '.js')):
            if path.is_file() and path.resolve().is_relative_to(ROOT):
                missing.discard(path.name)
                missing.discard('*' + path.suffix)
                yield path
    if missing:
        raise ValueError(f'Missing Pages inputs: {", ".join(sorted(missing))}')


def check_link(source, link, files, anchors):
    url = urlsplit(link)
    if url.scheme or url.netloc:
        return
    target = source
    if url.path:
        path = unquote(url.path)
        if path.endswith('/') or posixpath.basename(path) in ('.', '..'):
            path = posixpath.join(path, 'index.html')
        if path.startswith('/'):
            path = path.lstrip('/')
        else:
            path = posixpath.join(posixpath.dirname(source), path)
        target = posixpath.normpath(path)
    if target not in files:
        raise ValueError(f'{source}: no published file matching {link}')
    if url.fragment and target in anchors and unquote(url.fragment) not in anchors[target]:
        raise ValueError(f'{source}: missing anchor or SVG symbol {link}')


def main():
    files = {path.relative_to(ROOT).as_posix(): path for path in published_files()}
    pages = {name: Page(path) for name, path in files.items() if name.endswith('.html')}
    anchors = {name: page.ids for name, page in pages.items()}
    for name, path in files.items():
        if name.endswith('.svg'):
            ids = [node.attrib['id'] for node in ElementTree.parse(path).iter() if 'id' in node.attrib]
            if len(set(ids)) != len(ids):
                raise ValueError(f'{name}: duplicate SVG ID')
            anchors[name] = set(ids)

    for name, page in pages.items():
        missing = page.controls - page.ids
        if missing:
            raise ValueError(f'{name}: missing control or description: {missing}')
        for link in page.links:
            check_link(name, link, files, anchors)

    for name, path in files.items():
        if name.endswith('.css'):
            for link in re.findall(r"""url\(\s*['"]?([^'")\s]+)""", path.read_text(encoding='utf-8')):
                check_link(name, link, files, anchors)

    print(f'Checked links, assets, controls and anchors in {len(pages)} pages')


if __name__ == '__main__':
    try:
        main()
    except ValueError as error:
        raise SystemExit(str(error)) from error
