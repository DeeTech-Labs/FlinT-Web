const { test } = require("node:test");
const assert = require("node:assert/strict");
const sparkPlayer = require("../spark-live.js");

function fixture(options = {}) {
  const timers = new Map();
  const state = { events: [], visible: true, timers };
  const player = sparkPlayer({
    clock: {
      setTimeout(fn, delay) { timers.set(fn, delay); return fn; },
      clearTimeout(fn) { timers.delete(fn); },
    },
    visible: () => state.visible,
    load: async () => { state.events.push("import"); return {}; },
    loading: () => state.events.push("loading"),
    failed: error => state.events.push(error.message),
    paint: (_, now, offset) => {
      assert.ok(Math.abs(Date.now() - now) < 1000);
      assert.equal(offset, -new Date(now).getTimezoneOffset());
      state.events.push("paint");
      return now + 60000;
    },
    ...options,
  });
  return Object.assign(state, player);
}

test("no eager import, coalesce pending choices and replace a single wake on refresh", async () => {
  const view = fixture();
  view.refresh();
  assert.deepEqual(view.events, []);
  await Promise.all([view.start(), view.start()]);
  assert.deepEqual(view.events, ["loading", "import", "paint"]);
  assert.equal(view.timers.size, 1);
  const [[tick, delay]] = view.timers;
  assert.ok(delay > 59000 && delay <= 60000);
  tick();
  view.refresh();
  await view.start();
  assert.equal(view.timers.size, 1);
  view.visible = false;
  view.refresh();
  assert.equal(view.timers.size, 0);
  tick();
  assert.deepEqual(view.events, ["loading", "import", "paint", "paint", "paint", "paint"]);
  view.visible = true;
  view.refresh();
  assert.equal(view.events.length, 7);
  assert.equal(view.timers.size, 1);
});

test("leaving during load defers the first frame until visible", async () => {
  const view = fixture({ paint: () => { view.events.push("static"); return 0; } });
  const request = view.start();
  view.visible = false;
  await request;
  assert.deepEqual(view.events, ["loading", "import"]);
  view.visible = true;
  view.refresh();
  assert.equal(view.events.at(-1), "static");
  assert.equal(view.timers.size, 0);
});

test("failed import or render requires explicit retry and leaves no pending timer", async () => {
  let attempts = 0;
  const view = fixture({
    load: async () => {
      if (++attempts === 1) throw new Error("offline");
      return {};
    },
    paint: () => {
      if (attempts === 2) throw new Error("render");
      return Date.now() + 1000;
    },
  });
  await view.start();
  view.refresh();
  await view.start();
  view.refresh();
  assert.deepEqual(view.events, ["loading", "offline", "loading", "render"]);
  assert.equal(view.timers.size, 0);
  await view.start();
  assert.equal(view.timers.size, 1);
});

test("a failed face switch stops the preceding face until retry", async () => {
  let paints = 0;
  const view = fixture({
    paint: (_, now) => {
      if (++paints === 2) throw new Error("unavailable");
      return now + 60000;
    },
  });
  await view.start();
  assert.equal(view.timers.size, 1);
  await view.start();
  assert.equal(view.events.at(-1), "unavailable");
  assert.equal(view.timers.size, 0);
  view.refresh();
  assert.equal(paints, 2);
  await view.start();
  assert.equal(paints, 3);
  assert.equal(view.timers.size, 1);
});
