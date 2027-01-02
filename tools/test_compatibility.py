import json
import tempfile
from pathlib import Path
import unittest
from unittest.mock import patch

import compatibility as matrix


class CompatibilityTests(unittest.TestCase):
    def setUp(self):
        self.repos = {name: name for name in matrix.PROJECTS}
        self.data = {
            'sources': {'OS': 'a' * 40, 'Flare': 'b' * 40},
            'releases': {name: {} for name in self.repos},
        }
        self.pin = 'c' * 40
        self.contract = ('0x12345678', 'flint_spark', '1', '2', '3')

    def test_published_only(self):
        stable = dict(draft=False, prerelease=False, tag_name='v1.2.3', published_at='2026-01-01')
        pages = json.dumps([dict(stable, draft=True)]) + json.dumps([dict(stable, prerelease=True), stable])
        with patch.object(matrix, 'run', return_value=pages), patch.object(matrix, 'commit', return_value=self.pin):
            self.assertEqual(matrix.published('OS', 'OS'), {'v1.2.3': self.pin})

    def test_invalid_release_response(self):
        for value in ('', '{}', '[{}]', '[{"draft":false}]'):
            with self.subTest(value=value), patch.object(matrix, 'run', return_value=value):
                with self.assertRaises((ValueError, KeyError)):
                    matrix.published('OS', 'OS')

    def test_source_and_release_pins(self):
        os = ('1.2.3', 'a' * 40, self.pin, self.contract)
        flare = ('1.2.3', 'b' * 40, self.pin, self.contract)
        with patch.object(matrix, 'product', side_effect=[os, flare]):
            html = matrix.render(self.repos, self.data)
            self.assertIn('No published', html)
            self.assertIn('Source · Same SDK', html)
        for name in ('OS', 'Flare'):
            self.data['releases'][name]['v1.2.3'] = self.data['sources'][name]
        with patch.object(matrix, 'commit', side_effect=lambda repo, ref: self.data['sources'][repo]):
            with patch.object(matrix, 'product', side_effect=[os, flare, os, flare]):
                html = matrix.render(self.repos, self.data)
                self.assertNotIn('No published', html)
                self.assertEqual(html.count('Same SDK'), 2)
            # Identical versions, short prefixes and contract values cannot prove pin identity.
            other = (*flare[:2], self.pin[:-1] + 'd', self.contract)
            with patch.object(matrix, 'product', side_effect=[os, other, os, other]):
                html = matrix.render(self.repos, self.data)
                self.assertIn('No published', html)
                self.assertIn('Different SDK pins', html)
                self.assertIn(other[2], html)
                self.assertNotIn('Same SDK', html)
            self.data['releases']['OS']['v1.2.3'] = 'd' * 40
            with self.assertRaisesRegex(ValueError, 'Invalid release reference'):
                matrix.render(self.repos, self.data)

    def test_damaged_contract(self):
        header = '''inline constexpr uint16_t ApiVersion = 1, PackageVersion = 2, ProtocolVersion = 3;
inline constexpr uint32_t ContractRevision = 0x12345678;
inline constexpr std::string_view DeviceProfile = "flint_spark";'''
        with patch.object(matrix, 'read', return_value=header):
            self.assertEqual(matrix.sdk('SDK', self.pin), self.contract)
        for bad in (header + '\n' + header, header.replace('0x12345678', 'bad'),
                    header.replace('ProtocolVersion = 3', 'ProtocolVersion = 0'),
                    header.replace('flint_spark', '<script>')):
            with patch.object(matrix, 'read', return_value=bad):
                with self.assertRaises(ValueError):
                    matrix.sdk('SDK', self.pin)

    def test_pin_must_be_gitlink(self):
        for entry in ('', '100644 blob ' + self.pin + '\tplatform', '160000 commit abc\tplatform'):
            with patch.object(matrix, 'git', return_value=entry):
                with self.assertRaises(ValueError):
                    matrix.product(self.repos, 'OS', 'a' * 40)

    def test_preview_checks_both_products_and_all_contract_fields(self):
        pins = dict(self.data['sources'], SDK=self.pin)
        version = '0.12.4-preview.10'
        items = [('0.12.4', pins[name], self.pin, self.contract) for name in ('OS', 'Flare')]
        with patch.object(matrix, 'sdk', return_value=self.contract), patch.object(
                matrix, 'product', side_effect=items):
            html = matrix.preview_row(self.repos, version, pins)
            self.assertIn(version, html)
            for pin in pins.values():
                self.assertIn('/commit/' + pin, html)
            for field in self.contract:
                self.assertIn(f'<span>{field}</span>', html)
        for index in range(2):
            for field, value in [(0, '0.12.5'), (2, 'd' * 40), (3, self.contract[:-1] + ('4',))]:
                changed = list(items)
                item = list(items[index])
                item[field] = value
                changed[index] = tuple(item)
                with self.subTest(index=index, field=field), patch.object(
                        matrix, 'sdk', return_value=self.contract), patch.object(
                        matrix, 'product', side_effect=changed), self.assertRaises(ValueError):
                    matrix.preview_row(self.repos, version, pins)

    def test_preview_refresh_is_independent_of_release_refresh(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            page = root / 'os.html'
            inputs = root / 'compatibility.json'
            inputs.write_text(json.dumps(self.data))
            (root / 'downloads.html').write_text('selected')
            page.write_text('\n'.join([matrix.START, 'stable', matrix.END,
                                        matrix.PREVIEW_START, 'old', matrix.PREVIEW_END]))
            with (patch.multiple(matrix, ROOT=root, PAGE=page, INPUT=inputs),
                  patch('source_previews.selected', return_value=('0.10.1-preview.3', {})),
                  patch.object(matrix, 'preview_row', return_value='pinned'),
                  patch.object(matrix, 'snapshot', return_value=self.data) as snapshot,
                  patch.object(matrix, 'render', return_value='updated stable')):
                with patch('sys.argv', ['compatibility.py', '--refresh-preview']):
                    matrix.main()
                self.assertIn('\nstable\n', page.read_text())
                self.assertIn('\npinned\n', page.read_text())
                snapshot.assert_not_called()
                with patch('sys.argv', ['compatibility.py', '--refresh']):
                    matrix.main()
                snapshot.assert_called_once()
                self.assertIn('\nupdated stable\n', page.read_text())
                self.assertIn('\npinned\n', page.read_text())
                with patch('sys.argv', ['compatibility.py']):
                    matrix.main()
