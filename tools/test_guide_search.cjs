const { test } = require("node:test");
const assert = require("node:assert/strict");
const { guideResults } = require("../guide-search.js");

const docs = [
  { title: "SDK", url: "sdk", sections: [["Read", "See Lua API", "#read"], ["Часы", "Отсчёт минут", "#часы"]] },
  { title: "Lua API", url: "lua", sections: [["Timers", "ignite.read()", "#timers"], ["Read", "x ".repeat(200) + "ignite.read(time)", "?plain=1#L35"]] },
];

test("exact titles precede body hits and each guide appears once", () => {
  assert.deepEqual(guideResults(docs, "  LUA   api ").map(item => item.url), ["lua", "sdk#read"]);
  assert.equal(guideResults(docs, "ignite.read").length, 1);
  assert.equal(guideResults(docs, "ЧАСЫ отсчет")[0].heading, "Часы");
});

test("context includes a late literal match and its section", () => {
  const [hit] = guideResults(docs, "ignite.read(time)");
  assert.equal(hit.heading, "Read");
  assert.equal(hit.url, "lua?plain=1#L35");
  assert.ok(hit.excerpt.includes("ignite.read(time)"));
  assert.ok(hit.excerpt.length <= 202);
});

test("blank, absent and regex-like terms do not expose unrelated guides", () => {
  for (const query of [" ", "ignite.*", "[]", "unknown", "Lua таймер"]) {
    assert.deepEqual(guideResults(docs, query), []);
  }
});

test("title hits start at the document and section hits point to the selected heading", () => {
  const [title] = guideResults(docs, "Lua API");
  assert.equal(title.url, "lua");
  assert.equal(title.heading, "");
  assert.equal(guideResults(docs, "Часы")[0].url, "sdk#часы");
  assert.equal(guideResults(docs, "Timers")[0].url, "lua#timers");
});
