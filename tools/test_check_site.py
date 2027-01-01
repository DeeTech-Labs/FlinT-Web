"""Exercise the Pages preflight CLI on a miniature offline checkout."""
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


class SiteChecks(unittest.TestCase):
    def setUp(self):
        temp = ROOT / "temp"
        temp.mkdir(exist_ok=True)
        directory = tempfile.TemporaryDirectory(dir=temp)
        self.addCleanup(directory.cleanup)
        self.site = Path(directory.name) / "flint_web"
        (self.site / "tools").mkdir(parents=True)
        shutil.copyfile(ROOT / "tools/check_site.py", self.site / "tools/check_site.py")
        self.write(".nojekyll", "")
        self.write("index.html", '<a href="guide.html#start">Guide</a>')
        self.write("guide.html", '<main id="start"></main>')
        self.write("assets/icons.svg", '<svg><g id="menu"/></svg>')
        self.write("assets/nested/Logo.png", "")
        self.write("site.js", "")
        self.write("styles.css", 'body { background: url("./assets/nested/Logo.png"); }')

    def write(self, name, text):
        path = self.site / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text, encoding="utf-8")

    def check(self, *, optimized=False, docs=False):
        command = [sys.executable, "-B"]
        if optimized:
            command.append("-O")
        command.append("tools/check_site.py")
        if docs:
            command.extend(["--checkouts-root", str(self.site.parent)])
        return subprocess.run(command, cwd=self.site,
                              capture_output=True, text=True, timeout=10)

    def test_localized_docs(self):
        links = []
        for repo, folder in (("FlinT-OS", "flint_os"), ("Flint-Flare", "flint_flare"),
                             ("Flint-IgniteSDK", "Flint-IgniteSDK"), ("FlinT-Web", "flint_web")):
            for language in ("en", "ru"):
                file = self.site.parent / folder / "docs" / language / "Guide.md"
                file.parent.mkdir(parents=True)
                file.touch()
            links.append(f'<a href="https://github.com/DeeTech-Labs/{repo}/blob/main/'
                         'docs/en/Guide.md?plain=1#start">Guide</a>')
        self.write("assets/info.html", "\n".join(links))
        result = self.check(docs=True)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn("8 distinct", result.stdout)

    def test_missing_localized_docs(self):
        base = "https://github.com/DeeTech-Labs/FlinT-Web/blob/main/docs"
        self.write("docs/en/Guide.md", "")
        self.write("docs/ru/guide.md", "")
        for path, missing in (("en/Guide.md", "ru/Guide.md"), ("en/Lost.md", "en/Lost.md"),
                              ("ru/Lost.md", "ru/Lost.md"), ("en/../../index.html", "..")):
            with self.subTest(path=path):
                self.write("index.html", f'<a href="{base}/{path}">Guide</a>')
                result = self.check(docs=True, optimized=True)
                self.assertNotEqual(result.returncode, 0)
                self.assertIn("index.html", result.stderr)
                self.assertIn(missing, result.stderr)

    def test_published_links(self):
        self.write("assets/nested/theme.css", 'body { background: url("../nested/Logo.png"); }')
        self.write("assets/info.html", '<a href="../guide.html#start">Guide</a>')
        self.write("index.html", """
            <a href="/guide.html?q=docs#st%61rt">Guide</a>
            <a href="https://example.org/docs/">External</a>
            <a href="./assets/info.html">Info</a>
            <img srcset="assets/nested/%4Cogo.png 1x, ./assets/nested/Logo.png 2x">
            <svg><use href="./assets/icons.svg#menu"></use></svg>
            <script src="./site.js"></script>""")
        result = self.check()
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn("3 pages", result.stdout)

    def test_entry_point_is_required(self):
        (self.site / "index.html").unlink()
        result = self.check(optimized=True)
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("index.html", result.stderr)

    def test_pages_copy_requires_root_inputs_even_without_links(self):
        self.write("styles.css", "")
        for name in ("assets/nested/theme.css", "assets/nested/app.js", ".draft.css", ".draft.js"):
            self.write(name, "")
        for name, detail in ((".nojekyll", ".nojekyll"), ("styles.css", "*.css"),
                             ("site.js", "*.js"), ("assets", "assets/")):
            original = self.site / name
            current = original
            for replacement in ("held", name.upper()):
                current = current.rename(self.site / replacement)
                with self.subTest(name=name, replacement=replacement):
                    result = self.check(optimized=True)
                    self.assertNotEqual(result.returncode, 0)
                    self.assertIn(detail, result.stderr)
            current.rename(self.site / "held").rename(original)

    def test_optimization_keeps_validation_enabled(self):
        for html, detail in (
            ('<p id="same"></p><b id="same"></b>', "same"),
            ('<button aria-controls="missing"></button>', "missing"),
            ('<img src="absent.png">', "absent.png"),
            ('<a href="../index.html">Outside</a>', "../index.html"),
            ('<a href="guide.html#absent">Guide</a>', "guide.html#absent"),
            ('<use href="assets/icons.svg#absent">', "icons.svg#absent"),
        ):
            with self.subTest(html=html):
                self.write("index.html", html)
                result = self.check(optimized=True)
                self.assertNotEqual(result.returncode, 0)
                self.assertIn(detail, result.stderr)

    def test_only_exact_published_names_can_be_linked(self):
        for name in ("docs/guide.html", "README.md", "draft.HTML", ".draft.js"):
            self.write(name, "")
        for link in ("docs/guide.html", "README.md", "draft.HTML", ".draft.js",
                     "Guide.html", "Assets/icons.svg", "assets/nested/logo.png"):
            with self.subTest(link=link):
                self.write("index.html", f'<a href="{link}">Link</a>')
                result = self.check()
                self.assertNotEqual(result.returncode, 0)
                self.assertIn(link, result.stderr)

    def test_stylesheet_uses_same_public_paths(self):
        self.write("docs/local.png", "")
        for link in ("docs/local.png", "assets/Nested/Logo.png", "missing.png"):
            with self.subTest(link=link):
                self.write("styles.css", f'body {{ background: url("{link}"); }}')
                result = self.check(optimized=True)
                self.assertNotEqual(result.returncode, 0)
                self.assertIn(link, result.stderr)

    def test_nested_svg_ids_are_checked_with_optimization(self):
        self.write("assets/nested/duplicate.svg", '<svg><g id="a"/><g id="a"/></svg>')
        result = self.check(optimized=True)
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("duplicate.svg", result.stderr)
