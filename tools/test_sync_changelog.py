"""Offline checks for the product changelog refresh."""
import io
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import sync_changelog as sync


class SyncTests(unittest.TestCase):
    def setUp(self):
        temp = sync.ROOT / "temp"
        temp.mkdir(exist_ok=True)
        directory = tempfile.TemporaryDirectory(dir=temp)
        self.addCleanup(directory.cleanup)
        self.root = Path(directory.name)
        (self.root / "changelogs").mkdir()
        for product, _, output in sync.PRODUCTS:
            (self.root / "changelogs" / f"{product}.md").write_bytes(b"# Old\n## [Unreleased]\n")
            (self.root / output).write_bytes(b"previous data")

    def refresh(self, *responses):
        downloads = [io.BytesIO(data) for data in responses]
        with patch.object(sync, "ROOT", self.root), patch.object(sync, "urlopen", side_effect=downloads):
            sync.main(["--fetch"])

    def test_failed_validation_preserves_both_products(self):
        before = {p: p.read_bytes() for p in self.root.rglob("*") if p.is_file()}
        for heading in (b"## Missing brackets", b"## [Unreleased] -  "):
            with self.subTest(heading=heading):
                with self.assertRaisesRegex(ValueError, "Flint-Flare"):
                    self.refresh(b"# Changelog\n## [Unreleased]\n", b"# Changelog\n" + heading + b"\n")
                self.assertEqual(before, {p: p.read_bytes() for p in self.root.rglob("*") if p.is_file()})

    def test_refresh_keeps_markdown_and_browser_data_in_sync(self):
        data = ["# Log\n## [1.0.0] - 2026-01-01\n", "# Log\n## [Unreleased]\n- Часы\n"]
        self.refresh(*(md.replace("\n", "\r\n").encode("utf-8-sig") for md in data))
        for (product, _, output), md in zip(sync.PRODUCTS, data):
            snapshot = self.root / "changelogs" / f"{product}.md"
            self.assertEqual(snapshot.read_text(encoding="utf-8"), md)
            script = (self.root / output).read_text(encoding="utf-8")
            self.assertEqual(json.loads(script.split(" = ", 1)[1].rstrip(";\n")), md)

    def test_offline_generation_leaves_snapshots_untouched(self):
        snapshot = self.root / "changelogs/os.md"
        original = b"# Changelog\n## [Unreleased]\r\n"
        snapshot.write_bytes(original)
        with patch.object(sync, "ROOT", self.root), patch.object(sync, "urlopen") as fetch:
            sync.main([])
        fetch.assert_not_called()
        self.assertEqual(snapshot.read_bytes(), original)
        self.assertIn("Unreleased", (self.root / "changelog.data.js").read_text(encoding="utf-8"))
