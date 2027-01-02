"""Build the public Spark catalog from the OS, Flare and SDK commits pinned in downloads.html."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

from compatibility import PATHS, ROOT, commit, git, validate_preview
from source_previews import selected

APPS = ('calculator', 'calendar', 'device-info', 'notes', 'stopwatch', 'timer', 'world-clock')
FACES = ('classic', 'dashboard', 'dusk', 'ember', 'essential', 'midnight', 'mono', 'orbit', 'pulse', 'terminal')
PROJECTS = (*APPS, *('face-' + face for face in FACES))
REPO = 'https://github.com/DeeTech-Labs/Flint-IgniteSDK'
CONTRACT = 0x20261115
CAP_TOUCH_BOUNDS = 65536
CAP_PREFERENCE_EVENTS = 131072
REQUIRED_CAPABILITIES = {
    'world-clock': CAP_TOUCH_BOUNDS,
    'device-info': CAP_TOUCH_BOUNDS | CAP_PREFERENCE_EVENTS,
}
# The Notes card explains these particular permissions and input requirements.
CAP_UTF8_CURSOR = 262144
NOTES_CAPABILITIES = 71875 | CAP_UTF8_CURSOR  # Includes touch bounds.
NOTES_PERMISSIONS = {'ui.render', 'ui.navigation', 'input.focused', 'time.timer.create',
                     'storage.private', 'system.locale.read'}
ASSETS = './assets/store/'


def metadata(project, manifest, info, data, sha):
    """Use the SDK validator for the bytes users receive. Reject a mismatched example."""
    face = project.startswith('face-')
    kind = 'watchface' if face else 'app'
    key = 'flint.face.' + project[5:] if face else 'flint.' + project
    if (project not in PROJECTS or info['id'] != key or info['publisher'] != 'deetech'
            or info['contract_revision'] != CONTRACT or info['runtime_compatible'] is not True
            or info['package_bytes'] != len(data) or not data or type(info['version']) is not int
            or info['version'] < 1 or not info['name'].strip()
            or any(info[k] != manifest[k] for k in ('id', 'name', 'version', 'publisher'))
            or len(manifest['components']) != 1 or manifest['components'][0]['id'] != 'main'
            or manifest['components'][0]['type'] != kind
            or info['components'] != [{'id': 'main', 'type': 2 if face else 1}]):
        raise ValueError(f'Unexpected Spark package: {project}')
    capabilities = info.get('required_capabilities')
    required = REQUIRED_CAPABILITIES.get(project, 0)
    if (type(capabilities) is not int or not 0 <= capabilities <= 2**53 - 1
            or (capabilities & required) != required):
        raise ValueError(f'Unexpected required_capabilities: {project}')
    if project == 'notes' and (capabilities != NOTES_CAPABILITIES
                               or manifest['components'][0].get('capabilities') != capabilities):
        raise ValueError(f'Unexpected required_capabilities: {project}')
    permissions = [entry['id'] for entry in info['permissions']]
    if (any(entry['scope'] for entry in info['permissions'])
            or len(permissions) != len(set(permissions))
            or (project == 'notes' and set(permissions) != NOTES_PERMISSIONS)
            or sorted(permissions) != sorted(manifest['components'][0]['permissions'])):
        raise ValueError(f'Unexpected permissions: {project}')
    item = {k: info[k] for k in ('id', 'name', 'publisher', 'version')}
    item.update(type=kind, required_capabilities=capabilities,
                permissions=sorted(permissions), bytes=len(data),
                sha256=hashlib.sha256(data).hexdigest(),
                source=f'{REPO}/tree/{sha}/examples/{project}',
                history=f'{REPO}/commits/{sha}/examples/{project}',
                download=f'{ASSETS}{key}.ignit',
                images={lang: f'{ASSETS}{key}-{lang}.png' for lang in ('en', 'ru')})
    if project in ('calculator', 'calendar'):
        item['license'] = ASSETS + 'Lato-LICENSE.txt'
    return item


def generate(sdk, build, dest, version, sha):
    from PIL import Image
    if commit(sdk, 'HEAD') != sha or git(sdk, 'status', '--porcelain', '--untracked-files=no'):
        raise ValueError('Use an unmodified checkout of the tagged SDK')
    assets = dest / 'assets/store'
    assets.mkdir(parents=True)
    cli = [sys.executable, '-B', str(sdk / 'tools/ignite.py')]
    suffix = '.exe' if os.name == 'nt' else ''
    runner, check = (build / (name + suffix) for name in ('ignite-run', 'ignite-check'))
    items = []
    for project in PROJECTS:
        source = sdk / 'examples' / project
        manifest = json.loads((source / 'project.json').read_text(encoding='utf-8'))
        package = build / 'generated/examples' / project / 'sample.ignit'
        info = json.loads(subprocess.check_output([check, package], timeout=20))
        data = package.read_bytes()
        item = metadata(project, manifest, info, data, sha)
        authors = git(sdk, 'log', '--format=%an', sha, '--', f'examples/{project}')
        item['authors'] = sorted(set(authors.splitlines()))
        if not item['authors']:
            raise ValueError(f'Missing project history: {project}')
        target = dest / item['download']
        target.write_bytes(data)
        for lang, path in item['images'].items():
            ppm = dest / 'frame.ppm'
            subprocess.run([*cli, 'run', target, '--runner', runner, '--time', '10:09:32',
                            '--locale', lang, '--frames', '1', '--press-every', '0', '--image', ppm],
                           check=True, stdout=subprocess.DEVNULL, timeout=30)
            with Image.open(ppm) as image:
                if (image.size != (280, 240) or image.mode != 'RGB'
                        or all(low == high for low, high in image.getextrema())):
                    raise ValueError(f'Invalid Spark frame for {project} ({lang})')
                image.save(dest / path)
            ppm.unlink()
        items.append(item)
    licenses = (sdk / 'NOTICE', sdk / 'LICENSE', sdk / 'LICENSES/Apache-2.0.txt')
    (assets / 'NOTICE.txt').write_text('\n\n'.join(p.read_text(encoding='utf-8') for p in licenses),
                                      encoding='utf-8')
    lato = (sdk / 'examples/calculator/Lato-LICENSE.txt').read_bytes()
    if not lato or lato != (sdk / 'examples/calendar/Lato-LICENSE.txt').read_bytes():
        raise ValueError('Review the font notices before distributing this SDK')
    (assets / 'Lato-LICENSE.txt').write_bytes(lato)
    catalog = dict(version=version, sdk=sha, contract=f'0x{CONTRACT:08x}', device='flint_spark',
                   license=ASSETS + 'NOTICE.txt', packages=items)
    (dest / 'store.data.js').write_text('globalThis.flintStore = ' + json.dumps(
        catalog, indent=2, ensure_ascii=False) + ';\n', encoding='utf-8')
    return catalog


def publish(stage, root):
    """Replace generated files only after every package and frame has passed."""
    assets = stage / 'assets/store'
    target = root / 'assets/store'
    expected = {p.name for p in assets.iterdir()}
    if target.is_symlink() or (target.exists() and any(
            p.name not in expected or p.is_symlink() or not p.is_file() for p in target.iterdir())):
        raise ValueError(f'Unexpected entries in {target}. Review before rebuilding the catalog.')
    # Preserve the validator's exact output through the transfer to the Pages job.
    files = [stage / 'store.data.js', *assets.iterdir()]
    checksums = {p.relative_to(stage).as_posix(): hashlib.sha256(p.read_bytes()).hexdigest()
                 for p in files}
    (root / 'build').mkdir(exist_ok=True)
    target.mkdir(parents=True, exist_ok=True)
    for path in assets.iterdir():
        path.replace(target / path.name)
    (stage / 'store.data.js').replace(root / 'store.data.js')
    (root / 'build/store-checksums.json').write_text(
        json.dumps(checksums, indent=2, sort_keys=True) + '\n', encoding='utf-8')


def build_catalog(checkouts_root, root=ROOT):
    repos = {name: checkouts_root / path for name, path in PATHS.items()}
    version, revisions = selected((root / 'downloads.html').read_text(encoding='utf-8'), repos)
    contract, profile, *_ = validate_preview(repos, version, revisions)
    if int(contract, 16) != CONTRACT or profile != 'flint_spark':
        raise ValueError(f'Unsupported Spark contract or profile for {version}')
    sha = revisions['SDK']
    repo = repos['SDK']
    (root / 'build').mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(prefix='store-', dir=root / 'build') as directory:
        stage = Path(directory)
        sdk = stage / 'sdk'
        build = sdk / 'build/catalog'
        # Compile only the selected tag, independently of local edits and CMake caches.
        git(repo, 'worktree', 'add', '--detach', str(sdk), sha)
        try:
            subprocess.run(['cmake', '-S', sdk, '-B', build, '-G', 'Ninja',
                            '-DCMAKE_BUILD_TYPE=Release', '-DFLINT_PLATFORM_TESTS=OFF',
                            f'-DPython3_EXECUTABLE={sys.executable}'], check=True)
            subprocess.run(['cmake', '--build', build, '--parallel', '2',
                            '--target', 'ignite-check', 'ignite-run'], check=True)
            catalog = generate(sdk, build, stage, version, sha)
        finally:
            git(repo, 'worktree', 'remove', str(sdk))
        publish(stage, root)
    print(f"Generated {len(catalog['packages'])} Spark packages from {version} ({sha})")


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--checkouts-root', type=Path, required=True)
    build_catalog(parser.parse_args().checkouts_root.resolve())
