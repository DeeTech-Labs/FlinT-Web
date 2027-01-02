"""Render the OS compatibility section from committed Git objects and GitHub releases."""
import argparse
import json
import re
import subprocess
import tomllib
from html import escape
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PAGE = ROOT / 'os.html'
INPUT = ROOT / 'tools/compatibility.json'
PROJECTS = {'OS': 'FlinT-OS', 'Flare': 'Flint-Flare', 'SDK': 'Flint-IgniteSDK'}
PATHS = {'OS': 'flint_os', 'Flare': 'flint_flare', 'SDK': 'Flint-IgniteSDK'}
START = '    <!-- compatibility:start -->'
END = '    <!-- compatibility:end -->'
PREVIEW_START = '    <!-- preview-compatibility:start -->'
PREVIEW_END = '    <!-- preview-compatibility:end -->'


def run(*args):
    return subprocess.check_output(args, text=True).strip()


def git(repo, *args):
    return run('git', '-C', str(repo), *args)


def sha(value):
    if not isinstance(value, str) or not re.fullmatch('[0-9a-f]{40}', value):
        raise ValueError(f'Invalid commit: {value}')
    return value


def commit(repo, ref):
    return sha(git(repo, 'rev-parse', '--verify', '--end-of-options', ref + '^{commit}'))


def github_releases(name):
    url = f'repos/DeeTech-Labs/{PROJECTS[name]}/releases?per_page=100'
    response = run('gh', 'api', '--paginate', url)
    pages = []
    while response:
        page, end = json.JSONDecoder().raw_decode(response)
        pages.append(page)
        response = response[end:].lstrip()
    if not pages or not all(isinstance(page, list) for page in pages):
        raise ValueError('Invalid releases response')
    for page in pages:
        for release in page:
            if type(release['draft']) is not bool or type(release['prerelease']) is not bool:
                raise ValueError('Invalid release flags')
            if not release['draft']:
                yield release


def published(repo, name):
    result = {}
    for release in github_releases(name):
        if release['prerelease']:
            continue
        tag = release['tag_name']
        if not release['published_at'] or not re.fullmatch(r'v?\d+\.\d+\.\d+', tag):
            raise ValueError(f'Unsupported release: {tag}')
        if tag in result:
            raise ValueError(f'Duplicate release: {tag}')
        result[tag] = commit(repo, 'refs/tags/' + tag)
    return result


def snapshot(repos):
    return {
        'sources': {name: commit(repos[name], 'refs/heads/main') for name in ('OS', 'Flare')},
        'releases': {name: published(repos[name], name) for name in PROJECTS},
    }


def one(pattern, source):
    values = re.findall(pattern, source, re.MULTILINE)
    if len(values) != 1:
        raise ValueError(f'Expected one occurrence of {pattern}')
    return values[0]


def read(repo, revision, path):
    return git(repo, 'show', f'{sha(revision)}:{path}')


def sdk(repo, pin):
    header = read(repo, pin, 'include/flint/contracts.h')
    revision = one(r'^inline constexpr uint32_t ContractRevision = (0x[\da-fA-F]{8});$', header)
    profile = one(r'^inline constexpr std::string_view DeviceProfile = "([a-z0-9_]+)";$', header)
    versions = [one(r'\b' + field + r' = ([1-9]\d*)[,;]', header)
                for field in ('ApiVersion', 'PackageVersion', 'ProtocolVersion')]
    return revision, profile, *versions


def product(repos, name, source):
    repo = repos[name]
    pin = one(r'^160000 commit ([0-9a-f]{40})\tplatform$', git(repo, 'ls-tree', sha(source), 'platform'))
    if one(r'^\s*url = (\S+)$', read(repo, source, '.gitmodules')) != (
            'https://github.com/DeeTech-Labs/Flint-IgniteSDK.git'):
        raise ValueError('Unexpected SDK origin')
    contract = sdk(repos['SDK'], pin)
    if name == 'OS':
        config = read(repo, source, 'config/version.cmake')
        version = '.'.join(one(r'^set\(FLINT_OS_VERSION_' + part + r' (\d+)\)$', config)
                           for part in ('MAJOR', 'MINOR', 'PATCH'))
        guard = read(repo, source, 'cmake/flint_platform.cmake')
        device = read(repo, source, f'config/devices/{contract[1]}/device.toml')
        if not tomllib.loads(device)['name']:
            raise ValueError('Missing device name')
    else:
        guard = read(repo, source, 'CMakeLists.txt')
        version = one(r'^project\(FlintFlare VERSION (\d+\.\d+\.\d+) ', guard)
    for field, expected in zip(('ContractRevision', 'DeviceProfile'), contract):
        literal = expected if field == 'ContractRevision' else r'\"' + expected + r'\"'
        condition = field + r'[ \t]*=[ \t]*' + literal + r'[ \t]*;'
        actual = one(r'^\s*if\(NOT \w+ MATCHES "(' + field + r'.*)"\)$', guard)
        if actual != condition:
            raise ValueError(f'{name} {field} differs from SDK {pin}')
    return version, source, pin, contract


def link(name, revision, label):
    return (f'<a href="https://github.com/DeeTech-Labs/{PROJECTS[name]}/commit/{revision}" '
            f'title="{revision}">{escape(label)}</a>')


def row(os, flare, releases, source=False):
    shared = os[2] == flare[2]
    if shared:
        status = ('Same SDK', 'Общий SDK')
    else:
        status = ('Different SDK pins', 'Разные пины SDK')
    if source:
        status = ('Source · ' + status[0], 'Исходники · ' + status[1])
    cells = [link(name, item[1], item[0]) for name, item in (('OS', os), ('Flare', flare))]
    pins = [os] if shared else [os, flare]
    labels = []
    for _, _, pin, _ in pins:
        tags = [tag for tag, revision in releases['SDK'].items() if revision == pin]
        labels.append(link('SDK', pin, ' '.join(tags + [pin[:12]])))
    cells.append('<br>'.join(labels))
    for index in range(5):
        cells.append('<br>'.join(item[3][index] for item in pins))
    en, ru = status
    return (f'          <tr><th scope="row" data-ru="{ru}">{en}</th>'
            + ''.join(f'<td><span>{cell}</span></td>' for cell in cells) + '</tr>')


def render(repos, data):
    releases = data['releases']
    if (set(data) != {'sources', 'releases'} or set(releases) != set(PROJECTS)
            or set(data['sources']) != {'OS', 'Flare'}):
        raise ValueError('Invalid matrix inputs')
    products = {}
    for name, tags in releases.items():
        if not isinstance(tags, dict):
            raise ValueError(f'Invalid releases for {name}')
        for tag, revision in tags.items():
            if (not re.fullmatch(r'v?\d+\.\d+\.\d+', tag)
                    or commit(repos[name], 'refs/tags/' + tag) != sha(revision)):
                raise ValueError(f'Invalid release reference: {name} {tag}')
            if name != 'SDK':
                item = product(repos, name, revision)
                if item[0] != tag.removeprefix('v'):
                    raise ValueError(f'{name} version differs from {tag}')
                products.setdefault(name, []).append(item)
    rows = []
    for os in products.get('OS', []):
        for flare in products.get('Flare', []):
            if os[2] == flare[2]:
                rows.append(row(os, flare, releases))
    if not rows:
        rows.append('          <tr><td colspan="9" data-ru="Нет опубликованных пар OS и Flare с общим SDK.">No published OS and Flare pairs share an SDK pin.</td></tr>')
    os = product(repos, 'OS', data['sources']['OS'])
    flare = product(repos, 'Flare', data['sources']['Flare'])
    rows.append(row(os, flare, releases, source=True))
    return '\n'.join(rows)


def validate_preview(repos, version, pins):
    base = version.split('-preview.')[0]
    contract = sdk(repos['SDK'], pins['SDK'])
    for name in ('OS', 'Flare'):
        actual, _, pin, fields = product(repos, name, pins[name])
        if actual != base or pin != pins['SDK'] or fields != contract:
            raise ValueError(f'{name} does not match source preview {version}')
    return contract


def preview_row(repos, version, pins):
    contract = validate_preview(repos, version, pins)
    base = version.split('-preview.')[0]
    cells = [link(name, pins[name], base) for name in ('OS', 'Flare')]
    cells.append(link('SDK', pins['SDK'], pins['SDK'][:12]))
    cells.extend(contract)
    return (f'          <tr><th scope="row">{version}</th>'
            + ''.join(f'<td><span>{cell}</span></td>' for cell in cells) + '</tr>')


def replace_block(page, start, end, content):
    if page.count(start) != 1 or page.count(end) != 1 or page.index(start) > page.index(end):
        raise ValueError(f'Invalid matrix markers: {start}')
    return page[:page.index(start)] + start + '\n' + content + '\n' + page[page.index(end):]


def main():
    from source_previews import selected

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--checkouts-root', type=Path, default=ROOT.parent)
    for name in PROJECTS:
        parser.add_argument('--' + name.lower(), type=Path)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument('--refresh-preview', action='store_true', help='Update only the pinned Downloads preview using local tags')
    mode.add_argument('--refresh', action='store_true', help='Read main and published releases via gh')
    args = parser.parse_args()
    repos = {name: getattr(args, name.lower()) or args.checkouts_root / PATHS[name] for name in PROJECTS}
    page = PAGE.read_text()
    if page.find(END) < 0 or page.index(END) >= page.find(PREVIEW_START):
        raise ValueError('Expected a separate preview group after the compatibility matrix')
    version, pins = selected((ROOT / 'downloads.html').read_text(), repos)
    preview = preview_row(repos, version, pins)
    updated = replace_block(page, PREVIEW_START, PREVIEW_END, preview)
    if args.refresh_preview:
        if page != updated:
            PAGE.write_text(updated)
        return
    if page != updated:
        parser.error('Stale source preview. Check Downloads and run --refresh-preview.')
    data = snapshot(repos) if args.refresh else json.loads(INPUT.read_text())
    updated = replace_block(page, START, END, render(repos, data))
    if args.refresh:
        INPUT.write_text(json.dumps(data, indent=2, sort_keys=True) + '\n')
        PAGE.write_text(updated)
    elif page != updated:
        parser.error('Stale compatibility matrix. Run with --refresh.')


if __name__ == '__main__':
    main()
