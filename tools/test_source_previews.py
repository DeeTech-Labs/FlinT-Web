import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import downloads
import source_previews as previews


class SourcePreviewTests(unittest.TestCase):
    def setUp(self):
        self.repos = {name: Path(folder) for name, folder in previews.PATHS.items()}
        self.tags = {repo: {} for repo in self.repos.values()}
        self.pins = {}
        self.types = {}
        self.sdk = 'c' * 40
        self.entry = f'160000 commit {self.sdk}\tplatform'

    def add_set(self, n, minor=3, patch=0):
        for name, repo in self.repos.items():
            tag = previews.tag_name(name, (minor, patch, n))
            rev = {'OS': 'a', 'Flare': 'b', 'SDK': 'c'}[name] * 40
            self.tags[repo][tag] = rev
            self.pins[repo, rev] = self.entry

    def git(self, repo, cmd, *args):
        if cmd == 'tag':
            return '\n'.join(self.tags[repo])
        if cmd == 'cat-file':
            return self.types.get((repo, args[-1]), 'commit')
        if cmd == 'ls-tree':
            return self.pins[repo, args[0]]
        self.fail(cmd)

    def select(self):
        with patch.object(previews, 'git', self.git), patch.object(
                previews, 'commit', side_effect=lambda repo, ref: self.tags[repo][ref.removeprefix('refs/tags/')]):
            return previews.latest(Path('.'))

    def test_selects_highest_complete_number(self):
        for n in (10, 2, 12):
            self.add_set(n)
        del self.tags[self.repos['Flare']]['v0.3.0-preview.12']
        self.assertEqual(self.select()[0], (3, 0, 10))
        self.add_set(12, minor=9, patch=11)
        self.add_set(3, minor=10, patch=2)
        self.add_set(1, minor=10, patch=10)
        self.assertEqual(self.select()[0], (10, 10, 1))
        for name, prefix in previews.PREFIX.items():
            for suffix in ('1.0.0-preview.9', '1.0.0', '0.4.0', '0.04.0-preview.1',
                           '0.3.0-preview.01', '0.3.00-preview.1', '0.3.0-preview.3-rc'):
                self.assertIsNone(previews.preview_version(name, prefix + suffix))
        self.assertIsNone(previews.preview_version('SDK', 'v0.3.0-preview.12'))
        self.assertIsNone(previews.preview_version('OS', 'spark-v0.3.0-preview.12'))

    def test_skips_wrong_gitlinks_or_noncommit_tag(self):
        self.add_set(1)
        self.add_set(2)
        for name in ('OS', 'Flare'):
            repo = self.repos[name]
            self.tags[repo]['v0.3.0-preview.2'] = 'd' * 40
            for entry in ('', '100644 blob ' + self.sdk + '\tplatform',
                          '160000 commit ' + 'e' * 40 + '\tplatform'):
                self.pins[repo, 'd' * 40] = entry
                self.assertEqual(self.select()[0], (3, 0, 1))
            self.pins[repo, 'd' * 40] = self.entry
        self.types[self.repos['SDK'], 'refs/tags/spark-v0.3.0-preview.2^{}'] = 'blob'
        self.assertEqual(self.select()[0], (3, 0, 1))

    def test_refresh_composes_with_release_generator(self):
        temp = previews.ROOT / 'temp'
        temp.mkdir(exist_ok=True)
        with tempfile.TemporaryDirectory(dir=temp) as directory:
            page = Path(directory) / 'downloads.html'
            page.write_bytes(downloads.PAGE.read_bytes())
            self.assertIsNone(self.select())
            with patch.object(previews, 'latest', return_value=None):
                previews.refresh(page, Path('.'))
            self.assertIn('No matching source set yet', page.read_text())
            self.assertNotIn('/tree/', page.read_text())
            self.add_set(10)
            chosen = self.select()
            with patch.object(previews, 'latest', return_value=chosen):
                previews.refresh(page, Path('.'))
                first = page.read_text()
                for name, project in previews.PROJECTS.items():
                    url = f'https://github.com/DeeTech-Labs/{project}/tree/{previews.tag_name(name, (3, 0, 10))}'
                    self.assertIn(f'href="{url}" data-commit="{chosen[1][name]}"', first)
                release = dict(tag_name='v0.1.0', published_at='2026-01-01T00:00:00Z',
                               prerelease=False, assets=[])
                with patch.object(downloads, 'github_releases', return_value=[release]):
                    downloads.refresh(page)
                snapshot = page.read_text()
                self.assertIn('/releases/tag/v0.1.0', snapshot)
                self.assertIn(previews.render(chosen), snapshot)
                previews.refresh(page, Path('.'))
                self.assertEqual(snapshot, page.read_text())


class PinnedPreviewTests(unittest.TestCase):
    def setUp(self):
        self.repos = {name: name for name in previews.PROJECTS}
        self.pins = {name: key * 40 for name, key in zip(self.repos, 'abc')}
        self.version = (10, 2, 11)
        self.block = previews.render((self.version, self.pins))
        self.page = previews.START + '\n' + self.block + '\n' + previews.END

    def test_only_exact_pinned_tags_are_read(self):
        def resolve(repo, ref):
            self.assertEqual(ref, 'refs/tags/' + previews.tag_name(repo, self.version))
            return self.pins[repo]
        with patch.object(previews, 'commit', side_effect=resolve), patch.object(
                previews, 'latest', side_effect=AssertionError):
            self.assertEqual(previews.selected(self.page, self.repos), ('0.10.2-preview.11', self.pins))

    def test_moved_tag_rejected_for_each_repo(self):
        for name in self.repos:
            moved = dict(self.pins, **{name: 'd' * 40})
            with self.subTest(name=name), patch.object(
                    previews, 'commit', side_effect=lambda repo, ref: moved[repo]), self.assertRaises(ValueError):
                previews.selected(self.page, self.repos)

    def test_inconsistent_downloads_rejected_before_git(self):
        for page in (self.page + previews.END, self.page.replace(self.block, ''),
                     self.page.replace('preview.11', 'preview.12', 1),
                     self.page.replace('spark-v', 'v'), self.page.replace('0.10.2', '1.0.0'),
                     self.page.replace(self.pins['OS'], 'a' * 39),
                     self.page.replace('Flint-Flare', 'FlinT-OS')):
            with self.subTest(page=page), patch.object(
                    previews, 'commit', side_effect=AssertionError), self.assertRaises(ValueError):
                previews.selected(page, self.repos)
