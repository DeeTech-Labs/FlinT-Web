"""Offline coverage of the SDK commit, locale paths and search content."""
import json
import tempfile
import unittest
from urllib.parse import unquote
from pathlib import Path
from unittest.mock import patch

import guide_index as guides


class GuideIndexTests(unittest.TestCase):
    def test_section_content_and_escaped_path(self):
        source = """# Первый проект
[English](../en/README.md) · [Индекс](INDEX.md)
## Сборка
Выполни **команду** [проверки](CHECK.md).
```sh
# Shell comment
ignite doctor --json
```"""
        doc = guides.document(source, 'docs/ru/Мой проект#.md', 'b' * 40)
        self.assertEqual(doc['title'], 'Первый проект')
        self.assertEqual(doc['sections'][0][:2], ['Сборка', 'Выполни команду проверки. # Shell comment ignite doctor --json'])
        self.assertEqual(unquote(doc['sections'][0][2]), '#сборка')
        self.assertIn('/blob/' + 'b' * 40 + '/docs/ru/', doc['url'])
        self.assertTrue(doc['url'].endswith('%23.md'))
        self.assertNotIn(' ', doc['url'])

    def test_invalid_document(self):
        for source in ('', 'only text', '# Empty'):
            with self.assertRaises(ValueError):
                guides.document(source, 'docs/en/EMPTY.md', 'a' * 40)

    def test_pinned_blob_links_and_incomplete_locale(self):
        temp = guides.ROOT / 'temp'
        temp.mkdir(exist_ok=True)
        with tempfile.TemporaryDirectory(dir=temp) as directory:
            root = Path(directory)
            (root / 'downloads.html').write_text('pinned')
            revision = 'd' * 40
            pins = {'SDK': revision}
            entries = ['100644 blob ' + 'a' * 40 + '\tdocs/' + lang + '/API.md\0'
                       for lang in ('ru', 'en')]
            with (patch.object(guides, 'selected', return_value=('0.12.1-preview.4', pins)) as selected,
                  patch.object(guides, 'validate_preview') as validate,
                  patch.object(guides, 'git', side_effect=entries + [entries[0], '']),
                  patch.object(guides, 'read_markdown', return_value='# API\nignite.read') as read):
                guides.build(root, root)
                repos = {name: root / folder for name, folder in guides.PATHS.items()}
                selected.assert_called_once_with('pinned', repos)
                validate.assert_called_once_with(repos, '0.12.1-preview.4', pins)
                output = root / 'guides.data.js'
                snapshot = output.read_text()
                index = json.loads(snapshot.removeprefix('globalThis.igniteGuides = ').removesuffix(';\n'))
                self.assertEqual(index['sdk'], revision)
                self.assertEqual(index['version'], '0.12.1-preview.4')
                for lang in ('en', 'ru'):
                    path = f'docs/{lang}/API.md'
                    read.assert_any_call(repos['SDK'], revision, path)
                    self.assertEqual(index[lang][0]['url'],
                                     f'https://github.com/DeeTech-Labs/Flint-IgniteSDK/blob/{revision}/{path}')
                with self.assertRaisesRegex(ValueError, 'docs/en'):
                    guides.build(root, root)
                self.assertEqual(output.read_text(), snapshot)

    def test_duplicate_and_formatted_headings_use_exact_source_lines(self):
        source = """
# Guide
Intro
## Сеть
А
~~~sh
## Fake
~~~
## СЕТЬ
Б
### `ignite.read` and **time**
Details
## [Link](file.md)
Text
## Guide
Same as title
## Reads and timers
Details"""
        sections = guides.document(source, 'docs/en/API.md', 'b' * 40)['sections']
        self.assertEqual([target for _, _, target in sections], [
            '', '?plain=1#L4', '?plain=1#L9', '?plain=1#L11', '?plain=1#L13',
            '?plain=1#L15', '#reads-and-timers'])
        self.assertEqual(sections[3][0], 'ignite.read and time')
        self.assertEqual(sections[4][0], 'Link')

    def test_read_preserves_leading_blank_lines(self):
        with patch.object(guides.subprocess, 'check_output', return_value='\n\n# Guide\n') as run:
            self.assertEqual(guides.read_markdown('sdk', 'a' * 40, 'docs/en/G.md'), '\n\n# Guide\n')
            self.assertEqual(run.call_args.args[0][-1], 'a' * 40 + ':docs/en/G.md')
