"""Render the latest coordinated source preview from local Git tags."""
import argparse
import re
from pathlib import Path

from compatibility import PATHS, PROJECTS, ROOT, commit, git

PREFIX = {'OS': 'v', 'Flare': 'v', 'SDK': 'spark-v'}
NUMBER = r'(0|[1-9][0-9]*)'
VERSION = re.compile(rf'0\.{NUMBER}\.{NUMBER}-preview\.{NUMBER}')
START = '      <!-- source-preview:start -->'
END = '      <!-- source-preview:end -->'


def preview_version(project, tag):
    if tag.startswith(PREFIX[project]):
        match = VERSION.fullmatch(tag[len(PREFIX[project]):])
        if match:
            return tuple(map(int, match.groups()))
    return None


def tag_name(project, version):
    minor, patch, number = version
    return f'{PREFIX[project]}0.{minor}.{patch}-preview.{number}'


def latest(checkouts_root):
    repos = {name: checkouts_root / directory for name, directory in PATHS.items()}
    versions = []
    for name, repo in repos.items():
        tags = git(repo, 'tag', '--list', PREFIX[name] + '0.*-preview.*').splitlines()
        versions.append({v for tag in tags if (v := preview_version(name, tag)) is not None})
    for version in sorted(set.intersection(*versions), reverse=True):
        revisions = {}
        for name, repo in repos.items():
            ref = 'refs/tags/' + tag_name(name, version)
            if git(repo, 'cat-file', '-t', ref + '^{}') != 'commit':
                break
            revisions[name] = commit(repo, ref)
        if len(revisions) != len(repos):
            continue
        entry = f'160000 commit {revisions["SDK"]}\tplatform'
        if all(git(repos[name], 'ls-tree', revisions[name], '--', 'platform') == entry
               for name in ('OS', 'Flare')):
            return version, revisions
    return None


def render(preview):
    if preview is None:
        return '      <p data-ru="Согласованного набора пока нет.">No matching source set yet.</p>'
    version, revisions = preview
    links = []
    for name, project in PROJECTS.items():
        tag = tag_name(name, version)
        links.append(f'        <a href="https://github.com/DeeTech-Labs/{project}/tree/{tag}" '
                     f'data-commit="{revisions[name]}">{project} · {tag}</a>')
    return '      <div class="download-links">\n' + '\n'.join(links) + '\n      </div>'


def selected(page, repos):
    """Resolve only the complete, canonical preview already selected in Downloads."""
    if page.count(START) != 1 or page.count(END) != 1 or page.index(END) < page.index(START):
        raise ValueError('Invalid source preview markers')
    block = page.split(START)[1].split(END)[0]
    links = re.findall(r'/tree/([^"]+)" data-commit="([0-9a-f]{40})"', block)
    if len(links) != len(PROJECTS):
        raise ValueError('Expected three pinned source preview links')
    version = preview_version('OS', links[0][0])
    pins = {name: revision for name, (_, revision) in zip(PROJECTS, links)}
    if version is None or block != '\n' + render((version, pins)) + '\n':
        raise ValueError('Inconsistent source preview links')
    for name, pin in pins.items():
        tag = tag_name(name, version)
        if commit(repos[name], 'refs/tags/' + tag) != pin:
            raise ValueError(f'{name} tag {tag} differs from Downloads')
    return tag_name('OS', version).removeprefix('v'), pins


def refresh(page, checkouts_root):
    original = page.read_text(encoding='utf-8')
    if original.count(START) != 1 or original.count(END) != 1 or original.index(END) < original.index(START):
        raise ValueError('Invalid source preview markers')
    block = render(latest(checkouts_root))
    updated = original[:original.index(START)] + START + '\n' + block + '\n' + original[original.index(END):]
    if updated != original:
        page.write_text(updated, encoding='utf-8')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--checkouts-root', type=Path, required=True)
    refresh(ROOT / 'downloads.html', parser.parse_args().checkouts_root)
