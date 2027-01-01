import json
import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import check_site
import downloads


def release(tag, day, preview=False):
    return dict(tag_name=tag, published_at=f'2026-01-{day:02}T12:00:00Z',
                prerelease=preview, draft=False, assets=[])


def asset(repo, tag, name):
    base = f'https://github.com/DeeTech-Labs/{repo}/releases/download'
    return dict(state='uploaded', size=512, name=name,
                browser_download_url=f'{base}/{tag}/{name}')


class DownloadsTests(unittest.TestCase):
    def setUp(self):
        self.temp = downloads.ROOT / 'temp'
        self.temp.mkdir(exist_ok=True)

    def test_empty_releases_keep_build_and_source_links(self):
        with tempfile.TemporaryDirectory(dir=self.temp) as directory:
            page = Path(directory) / 'downloads.html'
            page.write_text(downloads.PAGE.read_text())
            with patch('compatibility.run', return_value='[]'):
                downloads.refresh(page)
                html = page.read_text()
                downloads.refresh(page)
                self.assertEqual(page.read_text(), html)
            self.assertEqual(html.count('No releases'), 6)
            for project in downloads.PROJECTS.values():
                self.assertIn(f'href="https://github.com/DeeTech-Labs/{project}"', html)
            for path in ('building.md', 'BUILD.md', 'SDK.md', 'examples/counter/main.lua'):
                self.assertIn(path, html)

    def test_failed_refresh_preserves_page(self):
        for error in (subprocess.CalledProcessError(1, 'gh'), 'invalid', '{}'):
            with self.subTest(error=error), tempfile.TemporaryDirectory(dir=self.temp) as directory:
                page = Path(directory) / 'downloads.html'
                original = downloads.PAGE.read_text()
                page.write_text(original)
                with patch('compatibility.run', side_effect=[json.dumps([release('test', 1)]), error]):
                    with self.assertRaises((subprocess.CalledProcessError, ValueError)):
                        downloads.refresh(page)
                self.assertEqual(original, page.read_text())

    def test_newest_publication_per_channel_across_pages(self):
        first = [release('old', 1), dict(release('draft', 8), draft=True), release('preview', 6, True)]
        second = [release('stable', 3), release('older-preview', 4, True)]
        with patch('compatibility.run', return_value=json.dumps(first) + json.dumps(second)):
            html = downloads.render('SDK')
        self.assertIn('/releases/tag/stable"', html)
        self.assertIn('/releases/tag/preview"', html)
        self.assertNotIn('old', html)
        self.assertNotIn('draft', html)
        self.assertLess(html.index('Stable'), html.index('/tag/stable'))
        self.assertLess(html.index('/tag/stable'), html.index('Preview'))
        self.assertLess(html.index('Preview'), html.index('/tag/preview'))

    def test_release_without_files_and_unsafe_tags(self):
        with patch('compatibility.run', return_value=json.dumps([release('a<b', 3, True)])):
            html = downloads.render('Flare')
        self.assertIn('/tag/a%3Cb', html)
        self.assertIn('a&lt;b', html)
        self.assertNotIn('/download/', html)
        self.assertEqual(html.count('No releases'), 1)
        for tag in ('.', '..', '', 'a/./b', 'a/../b', '/v1', 'a/', 'a//b', 'a\\b'):
            with patch('compatibility.run', return_value=json.dumps([release(tag, 1)])):
                with self.assertRaises(ValueError):
                    downloads.render('Flare')

    def test_preview_tag_with_segments_and_assets(self):
        preview = release('preview/v1', 2, True)
        for path in ('preview/v1', 'preview%2Fv1'):
            with self.subTest(path=path):
                file = asset('Flint-IgniteSDK', path, 'sdk.zip')
                preview['assets'] = [file, dict(state='uploaded', size=0)]
                releases = [release('v1.0.0', 1), preview]
                with patch('compatibility.run', return_value=json.dumps(releases)):
                    html = downloads.render('SDK')
                self.assertIn('/tag/v1.0.0"', html)
                self.assertIn('/tag/preview/v1">preview/v1</a>', html)
                self.assertIn(file['browser_download_url'], html)

    def test_tag_with_docs_path_survives_site_preflight(self):
        preview = release('docs/en/v1+test', 1, True)
        preview['assets'] = [asset('Flint-IgniteSDK', 'docs/en/v1%2Btest', 'sdk.zip')]
        with patch('downloads.github_releases', return_value=[preview]):
            html = downloads.render('SDK')
        self.assertIn('/tag/docs/en/v1%2Btest"', html)
        with tempfile.TemporaryDirectory(dir=self.temp) as directory:
            page = Path(directory) / 'downloads.html'
            page.write_text(html)
            check_site.check_docs({page.name: check_site.Page(page)}, Path(directory))

    def test_malformed_assets_preserve_page(self):
        preview = release('preview/v1', 1, True)
        valid = asset('Flint-Flare', 'preview/v1', 'app.zip')
        invalid = [dict(valid, size=value) for value in (True, False, -1, 1.5, '512', None)]
        invalid.extend([dict(valid, state='corrupt'), dict(valid, state='starter', size=True),
                        asset('Flint-Flare', 'preview/v1', 'extra/app.zip'),
                        asset('Flint-Flare', 'preview/v1', '.'),
                        asset('Flint-Flare', 'preview/v1', '..'),
                        dict(valid, browser_download_url=valid['browser_download_url'].replace(
                            'preview/v1', 'preview/v2'))])
        original = downloads.PAGE.read_text()
        with tempfile.TemporaryDirectory(dir=self.temp) as directory:
            page = Path(directory) / 'downloads.html'
            page.write_text(original)
            for item in invalid:
                preview['assets'] = [valid, item]
                with self.subTest(item=item), patch('downloads.github_releases',
                        side_effect=lambda name: [preview] if name == 'Flare' else []):
                    with self.assertRaises(ValueError):
                        downloads.refresh(page)
                    self.assertEqual(page.read_text(), original)

    def test_firmware_only_links_to_release(self):
        os = release('test', 1)
        os['assets'] = [asset('FlinT-OS', 'test', name) for name in ('factory.bin', 'firmware.bin')]
        with patch('compatibility.run', return_value=json.dumps([os])):
            html = downloads.render('OS')
        self.assertIn('factory.bin', html)
        self.assertIn('firmware.bin', html)
        self.assertIn('/releases/tag/test', html)
        self.assertNotIn('/download/', html)

    def test_assets_require_exact_origin_tag_and_name(self):
        flare = release('test', 1)
        flare['assets'] = [asset('Flint-Flare', 'test', name)
                           for name in ('linux.AppImage', 'macOS.dmg', 'windows.exe')]
        flare['assets'].append(dict(state='starter', size=0))
        with patch('compatibility.run', return_value=json.dumps([flare])):
            html = downloads.render('Flare')
        for item in flare['assets'][:3]:
            self.assertIn(item['browser_download_url'], html)
        for bad in ('https://example.com/file', 'javascript:bad', 'https://github.com/another/release'):
            flare['assets'][0]['browser_download_url'] = bad
            with patch('compatibility.run', return_value=json.dumps([flare])):
                with self.assertRaises(ValueError):
                    downloads.render('Flare')
