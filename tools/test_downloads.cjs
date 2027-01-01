const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { test } = require("node:test");
const { runInNewContext } = require("node:vm");

const script = readFileSync(join(__dirname, "..", "site.js"), "utf8");

function navigate(hash, event = "hashchange") {
  const handlers = {};
  const all = { checked: false };
  const scrolls = [];
  const section = {
    matches: selector => selector === ".downloads section",
    closest(selector) { return this.matches(selector) ? this : null; },
    getClientRects: () => all.checked ? [{}] : [],
    scrollIntoView: () => scrolls.push("os"),
  };
  const heading = {
    matches: () => false,
    closest: () => section,
    scrollIntoView: () => scrolls.push("os-title"),
  };
  const targets = new Map([
    ["os", section],
    ["os-title", heading],
    ["sdk", { ...section, getClientRects: () => [{}] }],
    ["main", { matches: () => false, closest: () => null }],
  ]);
  const controls = {
    "#menu": { addEventListener() {} },
    "#language": { addEventListener() {}, setAttribute() {} },
    ".download-tools": { querySelector: selector => selector === 'input[value="all"]' && all },
    'meta[name="description"]': { content: "" },
  };
  runInNewContext(script, {
    document: {
      documentElement: {},
      querySelector: selector => controls[selector],
      querySelectorAll: () => [],
      getElementById: id => targets.get(id),
      addEventListener() {},
    },
    location: { hash },
    navigator: { language: "en" },
    window: { addEventListener: (name, listener) => { handlers[name] = listener; } },
  });
  handlers[event]();
  return { reset: all.checked, scrolls };
}

for (const [hash, id] of [
  ["#os", "os"],
  ["#os-title", "os-title"],
  ["#%6F%73", "os"],
  ["#os%2Dtitle", "os-title"],
]) {
  test(`reveal a filtered product and scroll to ${hash}`, () => {
    for (const event of ["hashchange", "pageshow"]) {
      assert.deepEqual(navigate(hash, event), { reset: true, scrolls: [id] });
    }
  });
}

test("keep the filter and native scrolling for other or visible targets", () => {
  for (const hash of ["", "#main", "#sdk", "#missing", "#%ZZ", "#%256Fs"]) {
    assert.deepEqual(navigate(hash), { reset: false, scrolls: [] }, hash);
  }
});
