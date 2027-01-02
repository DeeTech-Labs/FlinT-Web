"""Build the offline Ignite guide search index from the SDK pinned in Downloads."""
import argparse
import json
import re
from pathlib import Path
from urllib.parse import quote

from compatibility import PATHS, PROJECTS, ROOT, git, read, validate_preview
from source_previews import selected


def plain(text):
    text = re.sub(r'!?\[([^\]]*)\]\([^)]+\)', r'\1', text)
    return ' '.join(text.replace('`', '').replace('**', '').split())


def document(markdown, path, revision):
    title = heading = fence = ''
    sections = []
    lines = []
    for line in markdown.splitlines():
        marker = re.match(r'^ {0,3}(`{3,}|~{3,})', line)
        if marker and (not fence or marker[1].startswith(fence)):
            fence = '' if fence else marker[1]
            continue
        header = not fence and re.match(r'^ {0,3}(#{1,6})\s+(.+)', line)
        if header:
            if lines or heading:
                sections.append([heading, ' '.join(lines)])
            lines = []
            if not title:
                title = plain(header[2])
            else:
                heading = plain(header[2])
            continue
        if not fence and (line.startswith('<!--') or re.fullmatch(r'[ |:-]+', line)
                          or re.fullmatch(r'\[.+\]\(.+\)( · \[.+\]\(.+\))+', line)):
            continue
        if not fence and line.startswith('|'):
            line = ' · '.join(cell.strip() for cell in line.strip('|').split('|'))
        value = line.strip() if fence else plain(line)
        if value:
            lines.append(value)
    if lines or heading:
        sections.append([heading, ' '.join(lines)])
    if not title or not sections:
        raise ValueError(f'Missing guide title or content: {path}')
    url = f'https://github.com/DeeTech-Labs/{PROJECTS["SDK"]}/blob/{revision}/{quote(path)}'
    return dict(title=title, url=url, sections=sections)


def build(checkouts_root, root=ROOT):
    repos = {name: checkouts_root / path for name, path in PATHS.items()}
    version, pins = selected((root / 'downloads.html').read_text(encoding='utf-8'), repos)
    validate_preview(repos, version, pins)
    sdk, revision = repos['SDK'], pins['SDK']
    index = dict(version=version, sdk=revision)
    for lang in ('ru', 'en'):
        folder = f'docs/{lang}/'
        entries = git(sdk, 'ls-tree', '-rz', revision, '--', folder)
        guides = []
        for entry in entries.split('\0'):
            if not entry.endswith('.md'):
                continue
            mode, path = entry.split('\t', 1)
            if not mode.startswith('100') or not path.startswith(folder):
                raise ValueError(f'Expected regular guide: {path}')
            guides.append(document(read(sdk, revision, path), path, revision))
        if not guides:
            raise ValueError(f'Missing SDK guides under {folder}')
        index[lang] = guides
    data = json.dumps(index, ensure_ascii=False, separators=(',', ':'))
    (root / 'guides.data.js').write_text('globalThis.igniteGuides = ' + data + ';\n', encoding='utf-8')
    print(f"Indexed {len(index['ru'])} RU and {len(index['en'])} EN guides for {version} ({revision})")


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--checkouts-root', type=Path, required=True)
    build(parser.parse_args().checkouts_root)
