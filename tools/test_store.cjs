const { test } = require("node:test");
const assert = require("node:assert/strict");
const { matchesPackage, readSaved } = require("../store.js");

const timer = { id: "flint.timer", type: "app", name: "Timer", publisher: "deetech", authors: ["deexsed"] };
const orbit = { id: "flint.face.orbit", type: "watchface", name: "Orbit", publisher: "deetech", authors: ["deexsed"] };
const saved = new Set([orbit.id]);

function results(category, query = "") {
  return [timer, orbit].filter(pkg => matchesPackage(pkg, category, query, saved));
}

test("categories select only the requested package type", () => {
  assert.deepEqual(results("all", "  "), [timer, orbit]);
  assert.deepEqual(results("app"), [timer]);
  assert.deepEqual(results("watchface"), [orbit]);
  assert.deepEqual(results("unknown"), []);
});

test("search combines words across locales, names, IDs, publishers and descriptions", () => {
  assert.deepEqual(results("all", " ТАЙМЕР  deeTech\tcountdown "), [timer]);
  assert.deepEqual(results("all", "DeExSeD таймер"), [timer]);
  assert.deepEqual(results("all", "ORBIT кольцо"), [orbit]);
  assert.deepEqual(results("all", "flint.face."), [orbit]);
  assert.deepEqual(results("all", "timer orbit"), []);
  assert.deepEqual(results("all", ".*"), []);
});

test("search respects category and favourite filters", () => {
  assert.deepEqual(results("app", "орбита"), []);
  assert.deepEqual(results("saved", "Timer"), []);
  assert.deepEqual(results("saved", "орбита"), [orbit]);
  assert.deepEqual(results("saved"), [orbit]);
});

test("local favourites tolerate missing, damaged and duplicate entries", () => {
  for (const value of [null, "{", "{}", "false", '"flint.timer"']) {
    assert.deepEqual(readSaved(value), new Set());
  }
  assert.deepEqual(readSaved(JSON.stringify([orbit.id, null, 2, orbit.id])), saved);
});

test("calendar search describes local events without advertising reminders", () => {
  const calendar = { id: "flint.calendar", type: "app", name: "Calendar", publisher: "deetech", authors: ["deexsed"] };
  for (const query of ["reminder", "напоминан"]) {
    assert.equal(matchesPackage(calendar, "app", query, saved), false);
  }
  for (const query of ["months today", "месяцы дате"]) {
    assert.equal(matchesPackage(calendar, "app", query, saved), true);
  }
});

test("World Clock is searchable in both languages under Apps", () => {
  const clock = { id: "flint.world-clock", name: "World Clock", type: "app", publisher: "deetech", authors: [] };
  for (const query of ["мировое время", "World clock offsets", "flint.world-clock"]) {
    assert.equal(matchesPackage(clock, "app", query, saved), true);
    assert.equal(matchesPackage(clock, "watchface", query, saved), false);
  }
});
