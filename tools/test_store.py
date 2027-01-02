"""Exercise catalog metadata with in-memory project and ignite-check fixtures."""
import hashlib
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import compatibility
import source_previews
import store


SHA = '1234567890abcdef' * 2 + 'deadbeef'
REPO = 'https://github.com/DeeTech-Labs/Flint-IgniteSDK'
DATA = b'FLIGNIT\0\xff\r\n'


def fixture(project='calculator'):
    face = project.startswith('face-')
    identity = dict(id='flint.face.' + project[5:] if face else 'flint.' + project, name='FlinT ' + project,
                    version=3, publisher='deetech')
    component = dict(id='main', type='watchface' if face else 'app',
                     permissions=['ui.render', 'system.locale.read', 'ui.resources'])
    if project == 'notes':
        identity.update(name='Notes', version=1)
        component.update(capabilities=334019, permissions=[
            'ui.render', 'ui.navigation', 'input.focused', 'time.timer.create',
            'storage.private', 'system.locale.read'])
    manifest = dict(identity, components=[component])
    masks = {'notes': 334019, 'world-clock': 71875, 'device-info': 202947}
    info = dict(identity, required_capabilities=masks.get(project, 6339),
                contract_revision=0x20261115, runtime_compatible=True,
                package_bytes=len(DATA), components=[dict(id='main', type=2 if face else 1)],
                permissions=[dict(id=k, scope='') for k in reversed(component['permissions'])])
    return manifest, info


class StoreMetadataTests(unittest.TestCase):
    def test_catalog_links_and_licenses(self):
        apps = ('calculator', 'calendar', 'device-info', 'notes', 'stopwatch', 'timer', 'world-clock')
        faces = ('classic', 'dashboard', 'dusk', 'ember', 'essential', 'midnight', 'mono',
                 'orbit', 'pulse', 'terminal')
        self.assertCountEqual(store.PROJECTS, [*apps, *('face-' + name for name in faces)])
        for project in store.PROJECTS:
            with self.subTest(project=project):
                item = store.metadata(project, *fixture(project), DATA, SHA)
                key = 'flint.' + project if project in apps else 'flint.face.' + project[5:]
                self.assertEqual(item['id'], key)
                self.assertEqual(item['type'], 'app' if project in apps else 'watchface')
                self.assertEqual(item['source'], f'{REPO}/tree/{SHA}/examples/{project}')
                self.assertEqual(item['history'], f'{REPO}/commits/{SHA}/examples/{project}')
                self.assertEqual(item['download'], f'./assets/store/{key}.ignit')
                self.assertEqual(item['images'], {'ru': f'./assets/store/{key}-ru.png',
                                                  'en': f'./assets/store/{key}-en.png'})
                if project in ('calculator', 'calendar'):
                    self.assertEqual(item['license'], './assets/store/Lato-LICENSE.txt')
                else:
                    self.assertNotIn('license', item)

    def test_apps_reject_dotted_identity(self):
        for project in ('world-clock', 'device-info'):
            manifest, info = fixture(project)
            manifest['id'] = info['id'] = 'flint.' + project.replace('-', '.')
            with self.subTest(project=project), self.assertRaises(ValueError):
                store.metadata(project, manifest, info, DATA, SHA)

    def test_world_clock_version_must_match_even_with_identical_capabilities(self):
        manifest, info = fixture('world-clock')
        self.assertEqual(info['required_capabilities'], 71875)
        for version in (2, 3, 4):
            manifest['version'] = version
            info['version'] = version
            item = store.metadata('world-clock', manifest, info, DATA, SHA)
            self.assertEqual(item['version'], version)
            info['version'] = 3 if version != 3 else 2
            with self.assertRaisesRegex(ValueError, 'Unexpected Spark package: world-clock'):
                store.metadata('world-clock', manifest, info, DATA, SHA)

    def test_required_capabilities_from_validator(self):
        for project, mask in [('device-info', 202947), ('world-clock', 71875), ('timer', 6337), ('face-orbit', 195)]:
            manifest, info = fixture(project)
            info['required_capabilities'] = mask
            item = store.metadata(project, manifest, info, DATA, SHA)
            self.assertEqual(item['required_capabilities'], mask)

    def test_reject_invalid_capabilities(self):
        for project in ('timer', 'face-orbit', 'world-clock', 'device-info', 'notes'):
            manifest, info = fixture(project)
            del info['required_capabilities']
            with self.assertRaisesRegex(ValueError, 'required_capabilities'):
                store.metadata(project, manifest, info, DATA, SHA)
            for mask in (None, True, '71875', 1.5, -1, 2**53):
                with self.subTest(project=project, mask=mask), self.assertRaisesRegex(ValueError, 'required_capabilities'):
                    store.metadata(project, manifest, dict(info, required_capabilities=mask), DATA, SHA)
        manifest, info = fixture('world-clock')
        info['required_capabilities'] = 6339
        with self.assertRaisesRegex(ValueError, 'required_capabilities'):
            store.metadata('world-clock', manifest, info, DATA, SHA)

    def test_notes_identity_and_mask(self):
        manifest, info = fixture('notes')
        item = store.metadata('notes', manifest, info, DATA, SHA)
        self.assertEqual((item['publisher'], item['version'], item['required_capabilities']),
                         ('deetech', 1, 334019))
        for key, value in [('version', 2), ('id', 'flint.world-clock'), ('publisher', 'other'),
                           ('required_capabilities', 6339), ('required_capabilities', 65536),
                           ('required_capabilities', 71875), ('required_capabilities', 268483),
                           ('required_capabilities', 202947)]:
            with self.subTest(key=key, value=value), self.assertRaises(ValueError):
                store.metadata('notes', manifest, dict(info, **{key: value}), DATA, SHA)
        manifest['components'][0]['capabilities'] = 71875
        with self.assertRaisesRegex(ValueError, 'required_capabilities'):
            store.metadata('notes', manifest, info, DATA, SHA)

        with self.assertRaisesRegex(ValueError, 'required_capabilities'):
            store.metadata('notes', manifest, dict(info, required_capabilities=71875), DATA, SHA)

    def test_notes_permission_copy_must_match_even_if_both_sources_change(self):
        for permission in [*fixture('notes')[0]['components'][0]['permissions'], 'time.read']:
            manifest, info = fixture('notes')
            permissions = manifest['components'][0]['permissions']
            if permission in permissions:
                permissions.remove(permission)
            else:
                permissions.append(permission)
            info['permissions'] = [dict(id=k, scope='') for k in permissions]
            with self.subTest(permission=permission), self.assertRaisesRegex(ValueError, 'permissions'):
                store.metadata('notes', manifest, info, DATA, SHA)

    def test_device_info_requires_both_capabilities(self):
        manifest, info = fixture('device-info')
        for mask in (6339, 71875, 137411):
            with self.subTest(mask=mask), self.assertRaisesRegex(ValueError, 'required_capabilities'):
                store.metadata('device-info', manifest, dict(info, required_capabilities=mask), DATA, SHA)

    def test_metadata_describes_downloaded_bytes(self):
        manifest, info = fixture()
        manifest['name'] = info['name'] = 'Калькулятор'
        for data in (DATA, DATA[::-1]):
            item = store.metadata('calculator', manifest, info, data, SHA)
            for key in ('name', 'publisher', 'version'):
                self.assertEqual(item[key], manifest[key])
            self.assertEqual(item['bytes'], len(data))
            self.assertEqual(item['sha256'], hashlib.sha256(data).hexdigest())
            self.assertEqual(item['permissions'], ['system.locale.read', 'ui.render', 'ui.resources'])

    def test_project_must_be_listed_even_with_matching_id(self):
        for project in ('other', 'face-other', '../calculator', 'face-../classic', '/timer'):
            with self.subTest(project=project), self.assertRaises(ValueError):
                store.metadata(project, *fixture(project), DATA, SHA)

    def test_project_and_package_identity(self):
        for key, value in (('id', 'flint.timer'), ('name', 'Timer'),
                           ('publisher', 'other'), ('version', 4)):
            manifest, info = fixture()
            manifest[key] = value
            with self.subTest(mismatch=key), self.assertRaises(ValueError):
                store.metadata('calculator', manifest, info, DATA, SHA)
        for key, value in (('id', 'flint.timer'), ('publisher', 'other'), ('name', '  '),
                           ('version', 0), ('version', True), ('version', 1.5)):
            manifest, info = fixture()
            manifest[key] = info[key] = value
            with self.subTest(key=key, value=value), self.assertRaises(ValueError):
                store.metadata('calculator', manifest, info, DATA, SHA)

    def test_single_main_component_of_the_expected_type(self):
        cases = (('calculator', 'watchface', 2), ('face-orbit', 'app', 1))
        for project, wrong_kind, wrong_type in cases:
            for index, kind in enumerate((wrong_kind, wrong_type)):
                for change in ('empty', 'extra', 'id', 'type'):
                    pair = fixture(project)
                    components = pair[index]['components']
                    if change == 'empty':
                        components.clear()
                    elif change == 'extra':
                        components.append(dict(components[0], id='extra'))
                    else:
                        components[0][change] = 'other' if change == 'id' else kind
                    source = 'manifest' if index == 0 else 'ignite-check'
                    with self.subTest(project=project, source=source, change=change):
                        with self.assertRaises(ValueError):
                            store.metadata(project, *pair, DATA, SHA)

    def test_rejects_scoped_or_mismatched_permissions(self):
        manifest, info = fixture()
        permissions = info['permissions']
        for entries in ([dict(permissions[0], scope='file'), *permissions[1:]], permissions[1:],
                        [dict(id='system.info', scope=''), *permissions[1:]],
                        [*permissions, dict(id='system.info', scope='')]):
            with self.subTest(entries=entries), self.assertRaises(ValueError):
                store.metadata('calculator', manifest, dict(info, permissions=entries), DATA, SHA)

    def test_duplicate_permission_in_both_sources(self):
        manifest, info = fixture()
        permissions = info['permissions']
        # A duplicate in both sources still compares equal after sorting.
        manifest['components'][0]['permissions'].append(permissions[0]['id'])
        permissions.append(permissions[0].copy())
        with self.assertRaises(ValueError):
            store.metadata('calculator', manifest, info, DATA, SHA)

    def test_rejects_incompatible_contract_or_invalid_size(self):
        manifest, info = fixture()
        for key, value in (('contract_revision', 0x20261114), ('runtime_compatible', False),
                           ('runtime_compatible', 1), ('package_bytes', len(DATA) + 1)):
            with self.subTest(key=key, value=value), self.assertRaises(ValueError):
                store.metadata('calculator', manifest, dict(info, **{key: value}), DATA, SHA)
        with self.assertRaises(ValueError):
            store.metadata('calculator', manifest, dict(info, package_bytes=0), b'', SHA)


class StorePublicationTests(unittest.TestCase):
    def setUp(self):
        temp = store.ROOT / 'temp'
        temp.mkdir(exist_ok=True)
        directory = tempfile.TemporaryDirectory(dir=temp)
        self.addCleanup(directory.cleanup)
        self.root = Path(directory.name)
        self.stage = self.root / 'stage'
        self.files = ('store.data.js', 'assets/store/flint.timer.ignit',
                      'assets/store/flint.timer-ru.png', 'assets/store/NOTICE.txt')

    def prepare(self, version):
        (self.stage / 'assets/store').mkdir(parents=True, exist_ok=True)
        for name in self.files:
            (self.stage / name).write_bytes(version + name.encode())

    def check_files(self, folder, version):
        for name in self.files:
            self.assertEqual((folder / name).read_bytes(), version + name.encode())

    def test_republish_replaces_generated_files_only(self):
        other = self.root / 'assets/logo.png'
        for version in (b'first', b'second'):
            self.prepare(version)
            store.publish(self.stage, self.root)
            self.check_files(self.root, version)
            checksums = json.loads((self.root / 'build/store-checksums.json').read_text())
            self.assertEqual(checksums, {name: hashlib.sha256(version + name.encode()).hexdigest()
                                         for name in self.files})
            if version == b'first':
                other.write_bytes(b'logo')
        self.assertEqual(other.read_bytes(), b'logo')

    def test_unexpected_file_blocks_all_replacements(self):
        self.prepare(b'old')
        store.publish(self.stage, self.root)
        other = self.root / 'assets/store/local.ignit'
        other.write_bytes(b'local package')
        self.prepare(b'new')
        with self.assertRaisesRegex(ValueError, 'Unexpected entries'):
            store.publish(self.stage, self.root)
        self.assertEqual(other.read_bytes(), b'local package')
        self.check_files(self.root, b'old')
        self.check_files(self.stage, b'new')

    def preview_fixture(self):
        self.downloads = self.root / 'downloads.html'
        self.pins = {'OS': 'a' * 40, 'Flare': 'b' * 40, 'SDK': 'c' * 40}
        self.contract = ('0x20261115', 'flint_spark', '1', '1', '1')
        block = source_previews.render(((3, 0, 6), self.pins))
        self.downloads.write_text(f'{source_previews.START}\n{block}\n{source_previews.END}')
        self.tags = {}
        self.products = {}
        for number, pins in [(6, self.pins), (8, dict(OS='d' * 40, Flare='e' * 40, SDK='f' * 40))]:
            for name, pin in pins.items():
                tag = source_previews.tag_name(name, (3, 0, number))
                self.tags[self.root / store.PATHS[name], 'refs/tags/' + tag] = pin
                if name != 'SDK':
                    self.products[pin] = ('0.3.0', pin, pins['SDK'], self.contract)

    def run_pinned_build(self):
        def resolve(repo, ref):
            if (repo, ref) not in self.tags:
                raise store.subprocess.CalledProcessError(128, 'git rev-parse')
            return self.tags[repo, ref]

        with (patch.object(source_previews, 'commit', side_effect=resolve),
              patch.object(compatibility, 'sdk', return_value=self.contract),
              patch.object(compatibility, 'product', side_effect=lambda repos, name, pin: self.products[pin]),
              patch.object(store.subprocess, 'run') as run,
              patch.object(store, 'generate', return_value={'packages': []}) as generate,
              patch.object(store, 'publish'), patch('builtins.print')):
            store.build_catalog(self.root, root=self.root)
            self.assertEqual(run.call_count, 2)
            return generate.call_args.args[-2:]

    def test_store_build_ignores_newer_coordinated_preview(self):
        self.preview_fixture()
        original = self.downloads.read_bytes()
        with patch.object(store, 'git') as git:
            self.assertEqual(self.run_pinned_build(), ('0.3.0-preview.6', self.pins['SDK']))
            self.assertEqual(git.call_args_list[0].args[-1], self.pins['SDK'])
        self.assertEqual(self.downloads.read_bytes(), original)

    def test_changed_or_missing_selected_tag_stops_before_checkout(self):
        for new_pin in [None, 'f' * 40]:
            self.preview_fixture()
            key = self.root / store.PATHS['SDK'], 'refs/tags/spark-v0.3.0-preview.6'
            if new_pin is None:
                del self.tags[key]
            else:
                self.tags[key] = new_pin
            with patch.object(store, 'git') as git:
                with self.assertRaises((ValueError, store.subprocess.CalledProcessError)):
                    self.run_pinned_build()
                git.assert_not_called()

    def test_wrong_gitlink_or_version_stops_before_checkout(self):
        for name in ('OS', 'Flare'):
            for version, pin in [('0.3.0', 'f' * 40), ('0.3.1', 'c' * 40)]:
                self.preview_fixture()
                revision = self.pins[name]
                self.products[revision] = (version, revision, pin, self.contract)
                with patch.object(store, 'git') as git:
                    with self.assertRaisesRegex(ValueError, 'does not match source preview'):
                        self.run_pinned_build()
                    git.assert_not_called()

    def test_unsupported_contract_or_profile_stops_before_checkout(self):
        for contract, profile in [('0x20261114', 'flint_spark'), ('0x20261115', 'other')]:
            self.preview_fixture()
            self.contract = (contract, profile, '1', '1', '1')
            for revision, product in self.products.items():
                self.products[revision] = (*product[:3], self.contract)
            with patch.object(store, 'git') as git:
                with self.assertRaisesRegex(ValueError, 'Unsupported Spark contract or profile'):
                    self.run_pinned_build()
                git.assert_not_called()
