import json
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
