"""Refresh the static download centre from published GitHub releases."""
from datetime import datetime
from html import escape
from urllib.parse import quote

from compatibility import PROJECTS, ROOT, github_releases

PAGE = ROOT / 'downloads.html'


def segment(value):
    if not isinstance(value, str) or not value.strip() or value in ('.', '..'):
        raise ValueError('Missing or invalid GitHub path component')
    if '/' in value or '\\' in value or not value.isprintable():
        raise ValueError(f'Invalid GitHub path component: {value!r}')
    return quote(value, safe='')


def latest(name):
    channels = {}
    for release in github_releases(name):
        published = datetime.strptime(release['published_at'], '%Y-%m-%dT%H:%M:%SZ')
        preview = release['prerelease']
        if preview not in channels or published > channels[preview][0]:
            channels[preview] = (published, release)
    return channels


def release_links(name, published, release):
    base = f'https://github.com/DeeTech-Labs/{PROJECTS[name]}/releases'
    tag = release['tag_name']
    ref = segment(tag)
    links = [f'<a href="{base}/tag/{ref}">{escape(tag)}</a> <time>{published.date()}</time>']
    assets = release['assets']
    if not isinstance(assets, list):
        raise ValueError('Invalid release assets')
    for asset in assets:
        if asset['state'] != 'uploaded' or asset['size'] <= 0:
            continue
        filename = asset['name']
        url = f'{base}/download/{ref}/{segment(filename)}'
        if url != asset['browser_download_url']:
            raise ValueError(f'Unexpected GitHub asset URL for {filename}')
        # Firmware and factory images require a board and build check on the release page.
        if name == 'OS':
            links.append(f'<span>{escape(filename)}</span>')
        else:
            links.append(f'<a href="{escape(url)}" download>{escape(filename)}</a>')
    return '<br>'.join(links)


def render(name):
    releases = latest(name)
    rows = []
    for preview, en, ru in [(False, 'Stable', 'Стабильная'), (True, 'Preview', 'Предварительная')]:
        if preview in releases:
            value = release_links(name, *releases[preview])
        else:
            value = '<span data-ru="Нет выпусков">No releases</span>'
        rows.append(f'          <div><dt data-ru="{ru}">{en}</dt><dd>{value}</dd></div>')
    return '        <dl>\n' + '\n'.join(rows) + '\n        </dl>'


def refresh(page):
    html = page.read_text(encoding='utf-8')
    for name in PROJECTS:
        start = f'        <!-- {name}:start -->'
        end = f'        <!-- {name}:end -->'
        if html.count(start) != 1 or html.count(end) != 1 or html.index(start) > html.index(end):
            raise ValueError(f'Invalid {name} download markers')
        html = html[:html.index(start)] + start + '\n' + render(name) + '\n' + html[html.index(end):]
    page.write_text(html, encoding='utf-8')


if __name__ == '__main__':
    refresh(PAGE)
