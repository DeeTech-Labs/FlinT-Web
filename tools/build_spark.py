"""Build and test the embedded Spark watchfaces from the site's pinned SDK."""
import argparse
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tarfile
import tempfile

from compatibility import PATHS, ROOT, validate_preview
from source_previews import selected
from store import CONTRACT, metadata

FACES = ('essential', 'dusk', 'mono')
FACTORY = ('locale', 'locale-ru', 'theme', 'clock', 'watchfaces', 'launcher',
           'calendar', 'timer', 'alarms', 'settings', 'status', 'operations')
MODULE = ROOT / 'tools/spark'
NOTICES = ('NOTICE', 'LICENSE', 'LICENSES/Apache-2.0.txt',
           'LICENSES/PolyForm-Noncommercial-1.0.0.txt', 'include/flint/graphics/fonts/Lato-LICENSE.txt')


def run(*args):
    subprocess.run(args, check=True)


def configure(source, build, *args, wasm=False):
    prefix = ['emcmake'] if wasm else []
    run(*prefix, 'cmake', '-S', source, '-B', build, '-G', 'Ninja',
        '-DCMAKE_BUILD_TYPE=Release', f'-DPython3_EXECUTABLE={sys.executable}', *args)


def bundle(sdk, native, stage, version, sha):
    factory = stage / 'factory'
    factory.mkdir()
    for name in FACTORY:
        package = native / 'generated/factory' / (name + '.ignit')
        info = json.loads(subprocess.check_output([native / 'ignite-check', package]))
        if (info['id'] != 'system.' + name or info['publisher'] != 'deetech'
                or info['contract_revision'] != CONTRACT or info['runtime_compatible'] is not True
                or info['package_bytes'] != package.stat().st_size):
            raise ValueError(f'Unexpected Spark factory package: {name}')
        shutil.copyfile(package, factory / package.name)
    examples = stage / 'examples'
    examples.mkdir()
    ids = []
    for name in FACES:
        project = 'face-' + name
        manifest = json.loads((sdk / 'examples' / project / 'project.json').read_text('utf-8'))
        package = native / 'generated/examples' / project / 'sample.ignit'
        info = json.loads(subprocess.check_output([native / 'ignite-check', package]))
        data = package.read_bytes()
        item = metadata(project, manifest, info, data, sha)
        component = manifest['components'][0]
        if component.get('role') != 'clock' or 'logic' in component:
            raise ValueError(f'Expected a declarative clock: {project}')
        ids.append(item['id'])
        (examples / (item['id'] + '.ignit')).write_bytes(data)
    ids.append('system.clock')
    (stage / 'faces.inc').write_text(',\n'.join(map(json.dumps, ids)), encoding='utf-8')
    (stage / 'selection.mjs').write_text(
        f'export const sdk = "{sha}", version = "{version}", faces = Object.freeze({json.dumps(ids)});\n',
        encoding='utf-8')
    notices = [(sdk / path).read_text('utf-8') for path in NOTICES]
    lua = (sdk / 'third_party/lua/lua.h').read_text('utf-8')
    notices.append(lua[lua.index('* Copyright (C) 1994-'):].split('*/')[0])
    (stage / 'NOTICE.txt').write_text('\n\n'.join(notices), encoding='utf-8')


def wasm(sdk, native, stage, version, sha):
    bundle(sdk, native, stage, version, sha)
    run('cmake', '--install', native, '--prefix', stage / 'platform')
    configure(MODULE, stage / 'reference', f'-DBUNDLE={stage}')
    run('cmake', '--build', stage / 'reference', '-j1', '--target', 'reference')
    build = stage / 'wasm'
    configure(MODULE, build, f'-DSDK={sdk}', f'-DBUNDLE={stage}', wasm=True)
    run('cmake', '--build', build, '-j1', '--target', 'core')
    output = stage / 'spark'
    output.mkdir()
    for path in (MODULE / 'spark.mjs', stage / 'selection.mjs', stage / 'NOTICE.txt',
                 build / 'core.mjs', build / 'core.wasm'):
        shutil.copyfile(path, output / path.name)
    run('node', MODULE / 'check_frames.mjs', output, native, sha, version)
    run('node', MODULE / 'check_gestures.mjs', output)
    shutil.copytree(output, ROOT / 'build/spark', dirs_exist_ok=True)


def build(checkouts):
    repos = {name: checkouts / path for name, path in PATHS.items()}
    version, pins = selected((ROOT / 'downloads.html').read_text('utf-8'), repos)
    contract, profile, *_ = validate_preview(repos, version, pins)
    if int(contract, 16) != CONTRACT or profile != 'flint_spark':
        raise ValueError(f'Unsupported Spark contract or profile for {version}')
    sha = pins['SDK']
    print(f'Building Spark {version} from {sha}', flush=True)
    for name in ('temp', 'build'):
        (ROOT / name).mkdir(exist_ok=True)
    os.environ.update(TMPDIR=str(ROOT / 'temp'), TEMP=str(ROOT / 'temp'), EMCC_CORES='1',
                      BINARYEN_CORES='1', PYTHONDONTWRITEBYTECODE='1')
    with (tempfile.TemporaryDirectory(dir=ROOT / 'temp') as source,
          tempfile.TemporaryDirectory(dir=ROOT / 'build') as directory):
        sdk, stage = Path(source), Path(directory)
        archive = sdk / 'sdk.tar'
        run('git', '-C', repos['SDK'], 'archive', '--output', archive, sha)
        with tarfile.open(archive) as files:
            files.extractall(sdk, filter='data')
        native = stage / 'native'
        configure(sdk, native, '-DFLINT_PLATFORM_TESTS=OFF', '-DFLINT_ENABLE_LUA=ON')
        run('cmake', '--build', native, '-j1', '--target', 'ignite-check', 'ignite-run')
        wasm(sdk, native, stage, version, sha)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--checkouts-root', required=True, type=Path)
    build(parser.parse_args().checkouts_root.resolve())
