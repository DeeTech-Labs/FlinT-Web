// Run from the website checkout with node --test tools/test_changelog.cjs.
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { test } = require("node:test");
const { runInNewContext } = require("node:vm");

const read = (path) => readFileSync(join(__dirname, "..", path), "utf8");
const script = read("changelog.js");

function render(page, md) {
  const elements = {
    "changelog-status": { hidden: false },
    "changelog-root": { hidden: true },
    "changelog-source": { href: read(page).match(/id="changelog-source"[^>]*href="([^"]+)"/)[1] },
  };
  runInNewContext(script, {
    document: { getElementById: (id) => elements[id] },
    window: { __FLINT_CHANGELOG_MD__: md },
    URL,
  });
  assert.equal(elements["changelog-status"].hidden, true);
  assert.equal(elements["changelog-root"].hidden, false);
  return elements["changelog-root"].innerHTML;
}

for (const [page, repo, path] of [
  ["changelog.html", "FlinT-OS", "docs/en/hardware/sensor-service.md"],
  ["flare-changelog.html", "Flint-Flare", "docs/en/background-services.md"],
]) {
  test(`resolve documentation against ${repo} on GitHub`, () => {
    const html = render(page, `## [Unreleased]\n- See [details](${path}#usage).`);
    assert.ok(html.includes(`href="https://github.com/DeeTech-Labs/${repo}/blob/main/${path}#usage"`));
  });
}

test("preserve code, escape link text and keep unsupported targets as text", () => {
  const html = render("changelog.html", [
    "## [Unreleased]",
    "- `[example](https://example.org/)`",
    "- [<guide>](https://example.org/?a=1&b=2)",
    "- [unsupported](file:///local.txt)",
    "- [unrelated](//example.org/)",
    "[Unreleased]: https://example.org/changes",
  ].join("\n"));
  assert.ok(html.includes('<code class="cl-code">[example](https://example.org/)</code>'));
  assert.ok(html.includes('href="https://example.org/?a=1&amp;b=2"'));
  assert.ok(html.includes("&lt;guide&gt;</a>"));
  assert.ok(html.includes('class="cl-ver" href="https://example.org/changes"'));
  assert.equal(html.match(/<a /g).length, 2);
});

test("retain formatting in labels and resolve only defined release references", () => {
  const html = render("changelog.html", [
    "## [constructor]",
    "- **[Read `sensor`](./docs/sensor.md)**",
    "- [Query](https://example.org/?q=`value`)",
  ].join("\n"));
  assert.ok(html.includes('<span class="cl-ver">constructor</span>'));
  assert.ok(html.includes('<strong><a href="https://github.com/DeeTech-Labs/FlinT-OS/blob/main/docs/sensor.md"'));
  assert.ok(html.includes('Read <code class="cl-code">sensor</code></a></strong>'));
  assert.ok(html.includes('href="https://example.org/?q=`value`"'));
});
