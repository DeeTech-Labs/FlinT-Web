const { test } = require("node:test");
const assert = require("node:assert/strict");
const { guideResults } = require("../guide-search.js");

const docs = [
  { title: "SDK", url: "sdk", sections: [["Read", "See Lua API"], ["Часы", "Отсчёт минут"]] },
  { title: "Lua API", url: "lua", sections: [["Timers", "ignite.read()"], ["Read", "x ".repeat(200) + "ignite.read(time)"]] },
];

test("exact titles precede body hits and each guide appears once", () => {
  assert.deepEqual(guideResults(docs, "  LUA   api ").map(item => item.url), ["lua", "sdk"]);
  assert.equal(guideResults(docs, "ignite.read").length, 1);
  assert.equal(guideResults(docs, "ЧАСЫ отсчет")[0].heading, "Часы");
});

test("context includes a late literal match and its section", () => {
  const [hit] = guideResults(docs, "ignite.read(time)");
  assert.equal(hit.heading, "Read");
  assert.ok(hit.excerpt.includes("ignite.read(time)"));
  assert.ok(hit.excerpt.length <= 202);
});

test("blank, absent and regex-like terms do not expose unrelated guides", () => {
  for (const query of [" ", "ignite.*", "[]", "unknown", "Lua таймер"]) {
    assert.deepEqual(guideResults(docs, query), []);
  }
});
