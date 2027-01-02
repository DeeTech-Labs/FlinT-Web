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

test("exit and reset ignore stale loads, including rejection after a newer frame", async () => {
  const requests = [];
  const view = fixture({
    load: () => new Promise((resolve, reject) => requests.push({ resolve, reject })),
    paint: instance => { view.events.push(instance); },
  });
  const first = view.start();
  view.stop();
  const second = view.start();
  view.stop();
  const third = view.start();
  requests[2].resolve("new");
  await third;
  requests[0].resolve("old");
  requests[1].reject(new Error("old error"));
  await Promise.all([first, second]);
  view.refresh();
  assert.deepEqual(view.events, ["loading", "loading", "loading", "new", "new"]);
});

test("hidden demo sends cancel and blur, suspends timers and wakes on focus", async () => {
  const view = fixture({
    paint: (_, now, offset, action) => {
      view.events.push(action?.type ?? "tick");
      return now + 1000;
    },
  });
  await view.start();
  view.send({ type: "down", x: 20, y: 20 });
  view.visible = false;
  for (const type of ["cancel", "blur", "up"]) view.send({ type });
  view.refresh();
  assert.equal(view.timers.size, 0);
  view.visible = true;
  view.send({ type: "focus" });
  assert.deepEqual(view.events.slice(2), ["tick", "down", "cancel", "blur", "focus"]);
  assert.equal(view.timers.size, 1);
  view.stop();
  assert.equal(view.timers.size, 0);
});

const { sparkPoint, sparkInput } = sparkPlayer;
const rect = { left: 10, top: 20, width: 231, height: 198 };
test("scaled glass maps into 280 × 240, including all four R5 arcs", () => {
  for (const [x, y, valid] of [[0, 0, false], [12, 12, false], [12, 13, true], [43, 0, true], [140, 120, true]]) {
    for (const cx of [x, 279 - x]) for (const cy of [y, 239 - y]) {
      const point = sparkPoint(rect, {
        clientX: rect.left + (cx + 0.5) * rect.width / 280,
        clientY: rect.top + (cy + 0.5) * rect.height / 240,
      });
      assert.deepEqual(point, valid ? { x: cx, y: cy } : undefined);
    }
  }
});

function controls({ accepts, deliver } = {}) {
  const events = [], captured = new Set();
  const canvas = Object.assign(new EventTarget(), {
    ownerDocument: new EventTarget(),
    dataset: {},
    parentElement: { style: { setProperty() {} } },
    getBoundingClientRect: () => rect,
    setPointerCapture: id => captured.add(id),
    hasPointerCapture: id => captured.has(id),
    releasePointerCapture: id => captured.delete(id),
  });
  const input = sparkInput(canvas, () => state.active, deliver ?? (event => events.push(event)), accepts);
  const state = {
    input, events, active: true,
    fire(type, params = {}) {
      const { timeStamp, ...fields } = params;
      const e = Object.assign(new Event(type, { cancelable: true }), {
        pointerId: 1, isPrimary: true, button: 0, clientX: 126, clientY: 120, ...fields,
      });
      if (timeStamp !== undefined) Object.defineProperty(e, "timeStamp", { value: timeStamp });
      if (type === "pointerdown") canvas.ownerDocument.dispatchEvent(e);
      canvas.dispatchEvent(e);
      return e.defaultPrevented;
    },
  };
  return state;
}

test("outside, lost capture, second touch or blur cancels once, never activates on return", () => {
  for (const [type, params] of [
    ["pointermove", { clientX: 10, clientY: 20 }], ["pointerup", { clientX: -1 }],
    ["pointerdown", { pointerId: 2, isPrimary: false }], ["pointerdown", { pointerId: 2 }],
    ["pointermove", { getCoalescedEvents: () => [{ clientX: 0, clientY: 100 }] }],
    ["pointercancel"], ["lostpointercapture"], ["pointerleave"], ["blur"],
  ]) {
    const { fire, events } = controls();
    fire("pointerdown");
    fire(type, params);
    fire("pointermove");
    fire("pointerup");
    assert.deepEqual(events.map(e => e.type), ["down", "cancel"], type);
  }
});

test("keyboard and pointer emit physical gestures only in demo mode", () => {
  const view = controls();
  const { fire, events } = view;
  view.active = false;
  fire("pointerdown");
  assert.equal(fire("keydown", { key: "ArrowLeft" }), false);
  assert.deepEqual(events, []);
  view.active = true;
  fire("keydown", { key: "ArrowUp" });
  fire("keydown", { key: "Enter" });
  fire("keydown", { key: "Enter", repeat: true });
  fire("keyup", { key: "Enter" });
  assert.deepEqual(events.splice(0), [{ type: "down", x: 140, y: 110 }, { type: "up", x: 140, y: 110 }]);
  fire("keydown", { key: "ArrowLeft", shiftKey: true });
  assert.deepEqual(events.map(e => e.type), ["down", "move", "up"]);
  assert.ok(events[0].x > events[2].x);
  events.length = 0;
  fire("pointerdown");
  fire("pointermove", { clientX: 80 });
  fire("pointerup", { clientX: 30 });
  assert.deepEqual(events.map(e => e.type), ["down", "move", "up"]);
});

test("a wake at the current instant completes transitions, null waits for input", async () => {
  let calls = 0;
  const view = fixture({ paint: (_, now) => ++calls === 1 ? now : null });
  await view.start();
  const [[tick, delay]] = view.timers;
  assert.equal(delay, 1);
  tick();
  assert.equal(view.timers.size, 0);
});

test("a demo loaded in the background starts blurred and resumes explicitly", async () => {
  const view = fixture({
    interactive: () => true,
    paint: (_, now, offset, action) => { view.events.push(action.type); return now + 1000; },
  });
  const request = view.start();
  view.visible = false;
  await request;
  assert.equal(view.events.at(-1), "blur");
  assert.equal(view.timers.size, 0);
  view.visible = true;
  view.send({ type: "focus" });
  assert.equal(view.events.at(-1), "focus");
});

test("Home cancels any contact and restores the saved clock without a swipe or selection", () => {
  const { input, events, fire } = controls();
  fire("pointerdown");
  input.home();
  fire("pointerup");
  assert.deepEqual(events.map(event => event.type), ["down", "cancel", "home"]);
  assert.deepEqual(events.at(-1), { type: "home" });
});

test("Shift+Up keeps the native bottom-edge gesture", () => {
  const { fire, events } = controls();
  fire("keydown", { key: "ArrowUp", shiftKey: true });
  assert.deepEqual(events, [
    { type: "down", x: 140, y: 228 }, { type: "move", x: 140, y: 120 }, { type: "up", x: 140, y: 12 },
  ]);
});

test("only confirmed quick faces carry into demo, the demo also recognizes the stock clock", () => {
  const { sparkVisibleFace } = sparkPlayer;
  const faces = ["flint.face.essential", "flint.face.dusk", "flint.face.mono"];
  const preview = { faces, demoFaces: [...faces, "system.clock"] };
  for (const activeId of preview.demoFaces) {
    const frame = { activeId, foreground: activeId };
    assert.equal(sparkVisibleFace(preview, frame, false), activeId === "system.clock" ? null : activeId);
    assert.equal(sparkVisibleFace(preview, frame, true), activeId);
    assert.equal(sparkVisibleFace(preview, { activeId, foreground: "system.alarms" }, true), null);
  }
  assert.equal(sparkVisibleFace(preview, { activeId: "unknown", foreground: "unknown" }, true), null);
});

function atPixel(x, y) {
  return {
    clientX: rect.left + (x + 0.5) * rect.width / 280,
    clientY: rect.top + (y + 0.5) * rect.height / 240,
  };
}

for (const [x, y, dx, dy] of [[268, 42, 270, 43], [139, 63, 139, 64]]) {
  test(`coalesced excursion from (${x}, ${y}) reaches Core once in each direction`, () => {
    const { fire, events } = controls();
    const origin = atPixel(x, y);
    fire("pointerdown", origin);
    fire("pointermove", { ...origin, getCoalescedEvents: () => [atPixel(dx, dy), origin] });
    fire("pointerup", origin);
    assert.deepEqual(events, [
      { type: "down", x, y },
      { type: "move", x: dx, y: dy },
      { type: "move", x, y },
      { type: "up", x, y },
    ]);
  });
}

test("an unreported endpoint follows the samples and release is not duplicated", () => {
  const { fire, events } = controls();
  fire("pointerdown", atPixel(20, 50));
  fire("pointermove", { ...atPixel(24, 50), getCoalescedEvents: () => [atPixel(21, 50), atPixel(23, 50)] });
  fire("pointerup", { ...atPixel(26, 50), getCoalescedEvents: () => [atPixel(25, 50), atPixel(26, 50)] });
  assert.deepEqual(events.map(({ type, x }) => [type, x]), [
    ["down", 20], ["move", 21], ["move", 23], ["move", 24], ["move", 25], ["up", 26],
  ]);
});

test("a coalesced excursion outside R5 cancels before re-entry and suppresses release", () => {
  const { fire, events } = controls();
  const origin = atPixel(16, 16);
  fire("pointerdown", origin);
  fire("pointermove", { ...origin, getCoalescedEvents: () => [atPixel(14, 14), atPixel(10, 10), origin] });
  fire("pointerup", origin);
  assert.deepEqual(events, [{ type: "down", x: 16, y: 16 }, { type: "move", x: 14, y: 14 }, { type: "cancel" }]);
});

test("grouped motion presents only the endpoint, release or first cancellation", async () => {
  const deliveries = [];
  const view = fixture({
    sample(_, now, offset, action) { deliveries.push(["sample", action.type, action.x]); },
    paint(_, now, offset, action) {
      if (action) deliveries.push(["paint", action.type, action.x]);
      return now + 1000;
    },
  });
  await view.start();
  const { fire } = controls({ deliver: view.send });
  fire("pointerdown", atPixel(20, 50));
  fire("pointermove", { ...atPixel(24, 50), getCoalescedEvents: () => [atPixel(21, 50), atPixel(23, 50)] });
  assert.equal(view.timers.size, 1);
  fire("pointerup", { ...atPixel(26, 50), getCoalescedEvents: () => [atPixel(25, 50), atPixel(26, 50)] });
  fire("pointerdown", atPixel(16, 16));
  fire("pointermove", { ...atPixel(16, 16), getCoalescedEvents: () => [atPixel(14, 14), atPixel(10, 10)] });
  fire("pointerup", atPixel(16, 16));
  assert.deepEqual(deliveries, [
    ["paint", "down", 20], ["sample", "move", 21], ["sample", "move", 23], ["paint", "move", 24],
    ["sample", "move", 25], ["paint", "up", 26],
    ["paint", "down", 16], ["sample", "move", 14], ["paint", "cancel", undefined],
  ]);
  assert.equal(view.timers.size, 1);
});

function displayFixture() {
  const callbacks = new Map();
  const events = [];
  const demo = {
    presented(token) { events.push(["presented", token]); return true; },
    failed(token) { events.push(["failed", token]); return true; },
  };
  let id = 0;
  const state = { events, callbacks, demo, visible: true, lost: false };
  const display = sparkPlayer.sparkDisplay({
    visible: () => state.visible,
    lost: () => state.lost,
    fail: error => events.push(["error", error.message]),
    clock: {
      requestAnimationFrame(fn) { callbacks.set(++id, fn); return id; },
      cancelAnimationFrame(key) { callbacks.delete(key); },
      performance: { now: () => 100 },
    },
  });
  return Object.assign(state, display, {
    paint(token, draw = () => {}) {
      display.show(state.demo, { acknowledgement: token }, draw);
    },
    step() {
      assert.equal(callbacks.size, 1);
      const [[key, fn]] = callbacks;
      callbacks.delete(key);
      fn();
    },
  });
}

test("only the drawn token is presented after two animation frames", () => {
  const d = displayFixture();
  const token = Object.freeze({});
  d.paint(null);
  assert.equal(d.callbacks.size, 0);
  d.paint(token, () => d.events.push(["paint"]));
  d.step();
  assert.deepEqual(d.events, [["paint"]]);
  d.step();
  assert.equal(d.events[1][0], "presented");
  assert.equal(d.events[1][1], token);
  assert.equal(d.callbacks.size, 0);
});

test("a new frame, blur, Home and reset invalidate even a queued second callback", () => {
  const d = displayFixture();
  for (const replacement of ["invalidate", "no receipt", "reset", "redraw"]) {
    const token = {};
    d.paint(token);
    d.step();
    const [stale] = d.callbacks.values();
    if (replacement === "invalidate") d.invalidate();
    else if (replacement === "no receipt") d.paint(null);
    else {
      if (replacement === "reset") d.demo = { ...d.demo, presented() { throw Error("old receipt"); } };
      d.paint(token);
    }
    stale();
    assert.deepEqual(d.events, []);
    d.invalidate();
  }
});

test("visibility and context are rechecked on both frames; errors never acknowledge", () => {
  for (const afterFirst of [false, true]) for (const lost of [false, true]) {
    const d = displayFixture();
    const token = {};
    d.paint(token);
    if (afterFirst) d.step();
    d.lost = lost;
    d.visible = lost;
    d.step();
    assert.deepEqual(d.events[0], ["failed", token]);
    assert.equal(d.events.length, lost ? 2 : 1);
    assert.equal(d.callbacks.size, 0);
  }
  const d = displayFixture();
  const token = {};
  d.paint(token, () => { throw Error("putImageData"); });
  assert.deepEqual(d.events, [["failed", token], ["error", "putImageData"]]);
  assert.equal(d.callbacks.size, 0);
});

test("an unaccepted receipt cannot enable input on an unconfirmed frame", () => {
  const d = displayFixture();
  d.demo.presented = () => false;
  d.paint({});
  d.step();
  d.step();
  assert.deepEqual(d.events, [["error", "Spark frame rejected"]]);
});

test("ignore pointer and keyboard input through ACK, keep immediate taps on normal frames", () => {
  const d = displayFixture();
  const { fire, events } = controls({ accepts: d.accepts });
  function tap(timeStamp) {
    fire("pointerdown", { timeStamp });
    fire("pointerup", { timeStamp: 105 });
    fire("keydown", { timeStamp, key: "Enter" });
    fire("keyup", { timeStamp: 105, key: "Enter" });
  }
  tap(0);
  assert.deepEqual(events.splice(0).map(e => e.type), ["down", "up", "down", "up"]);
  d.paint({});
  tap(50);
  d.step();
  tap(75);
  d.step();
  tap(99);
  tap(100);
  assert.deepEqual(events, []);
  d.paint(null);
  tap(101);
  assert.deepEqual(events.map(e => e.type), ["down", "up", "down", "up"]);
});

test("an old release or coalesced sample cancels instead of completing a fresh contact", () => {
  const d = displayFixture();
  const { fire, events } = controls({ accepts: d.accepts });
  d.paint({});
  d.step();
  d.step();
  fire("pointerdown", { timeStamp: 101 });
  fire("pointermove", { timeStamp: 102, getCoalescedEvents: () => [{ ...atPixel(140, 120), timeStamp: 100 }] });
  fire("pointerup", { timeStamp: 103 });
  fire("keydown", { timeStamp: 105, key: " " });
  fire("keyup", { timeStamp: 99, key: " " });
  assert.deepEqual(events.map(e => e.type), ["down", "cancel", "down", "cancel"]);
});

test("PWR cancels a held contact and works without a canvas gesture", () => {
  const { input, events, fire } = controls();
  fire("keydown", { key: "Enter" });
  input.power();
  fire("keyup", { key: "Enter" });
  input.power();
  assert.deepEqual(events.map(e => e.type), ["down", "cancel", "power", "power"]);
});

test("keyboard swipes between quick settings pages avoid the brightness slider", () => {
  const { fire, events } = controls();
  for (const key of ["ArrowLeft", "ArrowRight"]) {
    fire("keydown", { key, shiftKey: true });
    const swipe = events.splice(0);
    assert.deepEqual(swipe.map(e => e.type), ["down", "move", "up"]);
    assert.ok(swipe.every(e => e.y > 43 && e.y < 106));
    assert.ok(Math.abs(swipe[0].x - swipe[2].x) >= 100);
  }
});

test("all keyboard corner stops leave the cursor ring inside R5", () => {
  for (const vertical of ["ArrowUp", "ArrowDown"]) for (const horizontal of ["ArrowLeft", "ArrowRight"]) {
    const { fire, events } = controls();
    for (const key of [vertical, horizontal]) for (let i = 0; i < 18; i++) fire("keydown", { key });
    fire("keydown", { key: "Enter" });
    const [{ x, y }] = events;
    const dx = 43 - Math.min(x, 279 - x), dy = 43 - Math.min(y, 239 - y);
    assert.ok(Math.hypot(dx, dy) + 10 <= 43);
  }
});

test("a locale switch cancels in the old language before a separate input-free frame", () => {
  const calls = [];
  const locale = sparkPlayer.sparkLocale("ru",
    () => calls.push([locale.current, "cancel"]),
    () => calls.push([locale.current, undefined]));
  locale.change("ru");
  locale.change("en");
  assert.deepEqual(calls, [["ru", "cancel"], ["en", undefined]]);
});

test("ringing or dismissing an alarm interrupts a hold, ordinary alarm taps still work", () => {
  for (const ringing of [true, false]) {
    const { fire, input, events } = controls();
    const calls = [];
    const demo = {
      frame(now, offset, lang, action) {
        calls.push(action?.type);
        return { alarmRinging: ringing };
      },
    };
    fire("pointerdown");
    sparkPlayer.sparkDemoFrame(demo, 10, 180, "ru", undefined, !ringing, input);
    fire("pointerup");
    assert.deepEqual(events.splice(0).map(e => e.type), ["down"]);
    assert.deepEqual(calls.splice(0), [undefined, "cancel"]);
    fire("pointerdown");
    sparkPlayer.sparkDemoFrame(demo, 20, 180, "ru", undefined, ringing, input);
    fire("pointerup");
    assert.deepEqual(events.map(e => e.type), ["down", "up"]);
    assert.deepEqual(calls, [undefined]);
  }
});

test("Home and PWR may interrupt presentation, but delayed pre-ACK clicks are stale", () => {
  const d = displayFixture();
  d.paint({});
  assert.equal(d.fresh({ timeStamp: 99 }), true);
  d.step();
  d.step();
  assert.equal(d.fresh({ timeStamp: 100 }), false);
  assert.equal(d.fresh({ timeStamp: 101 }), true);
});

function pickerFixture(accepts) {
  const markup = require("node:fs").readFileSync(require.resolve("../spark.html"), "utf8");
  const doc = {}, taps = [], announcements = [];
  const canvas = {
    setAttribute(key, value) { this[key] = value; },
    focus() { doc.activeElement = canvas; doc.nameOnFocus = this["aria-label"]; },
  };
  canvas.focus();
  const buttons = {};
  const pattern = /<button [^>]*data-picker="([^"]+)" aria-label="([^"]+)" data-label-ru="([^"]+)"/g;
  for (const [, picker, en, ru] of markup.matchAll(pattern)) {
    buttons[picker] = Object.assign(new EventTarget(), {
      dataset: { picker }, en, ru,
      focus() { doc.activeElement = this; },
      click() { this.dispatchEvent(new Event("click")); },
    });
  }
  const group = {
    ownerDocument: doc,
    querySelectorAll: () => Object.values(buttons),
    contains: element => Object.values(buttons).includes(element),
    getAttribute(key) { return this[key]; },
    setAttribute(key, value) { this[key] = value; },
  };
  const live = {
    get textContent() { return announcements.at(-1) ?? ""; },
    set textContent(text) { announcements.push(text); },
  };
  const ui = sparkPlayer.sparkPicker(group, live, canvas, (x, y) => taps.push([x, y]), accepts);
  const names = lang => group.hidden ? [] :
    Object.values(buttons).filter(b => !b.hidden).map(b => b[lang]);
  return { doc, canvas, group, buttons, taps, announcements, names, ...ui };
}

const clockFrame = { activeId: "system.clock", foreground: "system.clock", chooser: null };
const stockChoice = { id: "system.clock", name: "FlinT Spark", index: 1, count: 4,
  selected: true, action: "done", preview: false, error: null };
const candidate = { ...stockChoice, id: "flint.face.essential", name: "Essential",
  index: 2, selected: false, action: "apply" };

test("chooser names and actions come from the frame even when foreground never changes", () => {
  const ui = pickerFixture();
  assert.equal(ui.update(clockFrame, "en"), "system.clock");
  assert.deepEqual(ui.names("en"), []);
  const frame = { ...clockFrame, chooser: stockChoice };
  assert.equal(ui.update(frame, "en"), "Watch faces, FlinT Spark, 1 of 4, Current");
  assert.deepEqual(ui.names("en"), ["Back", "Previous watch face", "Next watch face",
    "Preview", "Default watch face", "Done"]);
  ui.buttons.next.click();
  ui.buttons.apply.click();
  assert.deepEqual(ui.taps, [[252, 90]]);
  ui.update(frame, "en");
  assert.equal(ui.announcements.length, 1);
  frame.chooser = candidate;
  assert.equal(ui.update(frame, "ru"), "Циферблаты, Essential, 2 из 4, Не выбран");
  assert.deepEqual(ui.names("ru"), ["Назад", "Предыдущий циферблат", "Следующий циферблат",
    "Посмотреть", "Штатный циферблат", "Выбрать"]);
  for (const key of ["previous", "preview", "stock", "apply", "back"]) ui.buttons[key].click();
  assert.deepEqual(ui.taps.slice(1), [[28, 90], [140, 150], [70, 204], [207, 204], [28, 28]]);
  frame.chooser = { ...candidate, error: "Ошибка записи" };
  assert.match(ui.update(frame, "ru"), /Ошибка записи$/);
  assert.equal(ui.update(clockFrame, "ru"), "system.clock");
  assert.equal(ui.announcements.at(-1), "Выбор циферблата закрыт");
});

test("preview isolates the return button; successful selection restores canvas focus and announces once", () => {
  const ui = pickerFixture();
  const frame = { ...clockFrame, chooser: candidate };
  ui.update(frame, "en");
  ui.buttons.preview.focus();
  const preview = { ...frame, chooser: { ...candidate, preview: true } };
  assert.equal(ui.update(preview, "en"), "Preview, Essential, 2 of 4, Not selected");
  assert.deepEqual(ui.names("en"), ["Return to watch faces"]);
  assert.equal(ui.doc.activeElement, ui.buttons.return);
  ui.buttons.return.click();
  assert.deepEqual(ui.taps, [[140, 120]]);
  ui.update(frame, "en");
  assert.equal(ui.doc.activeElement, ui.buttons.preview);
  ui.buttons.apply.focus();
  const selected = { activeId: candidate.id, foreground: candidate.id, chooser: null };
  assert.equal(ui.update(selected, "en"), "Essential");
  assert.equal(ui.doc.activeElement, ui.canvas);
  assert.equal(ui.doc.nameOnFocus, "Spark · Essential");
  assert.deepEqual(ui.names("en"), []);
  ui.update(selected, "en");
  assert.deepEqual(ui.announcements.slice(-2), ["Watch faces, Essential, 2 of 4, Not selected",
    "Current watch face — Essential"]);
  ui.clear();
  assert.equal(ui.announcements.at(-1), "");
  ui.buttons.apply.click();
  assert.equal(ui.taps.length, 1);
});

test("launcher overlay uses Core's action even if the highlighted face is selected", () => {
  const ui = pickerFixture();
  const frame = { ...clockFrame, foreground: "system.launcher",
    chooser: { ...stockChoice, action: "apply" } };
  assert.match(ui.update(frame, "en"), /Current$/);
  assert.equal(ui.names("en").at(-1), "Apply");
  ui.buttons.apply.focus();
  ui.update({ ...frame, chooser: stockChoice }, "ru");
  assert.equal(ui.doc.activeElement, ui.buttons.done);
  ui.buttons.done.click();
  assert.deepEqual(ui.taps, [[207, 204]]);
  ui.clear();
  assert.deepEqual(ui.names("ru"), []);
});

test("chooser buttons reject delayed pre-ACK clicks and yield focus to an alarm", () => {
  const display = displayFixture();
  const ui = pickerFixture(display.accepts);
  const frame = { ...clockFrame, chooser: candidate };
  display.paint({});
  display.step();
  display.step();
  ui.update(frame, "en");
  ui.buttons.apply.focus();
  const click = timeStamp => {
    const event = new Event("click");
    Object.defineProperty(event, "timeStamp", { value: timeStamp });
    ui.buttons.apply.dispatchEvent(event);
  };
  click(100);
  assert.deepEqual(ui.taps, []);
  click(101);
  assert.deepEqual(ui.taps, [[207, 204]]);
  ui.update({ ...frame, alarmRinging: true }, "en", "Watch alert");
  assert.equal(ui.doc.activeElement, ui.canvas);
  assert.equal(ui.doc.nameOnFocus, "Spark · Watch alert");
  assert.deepEqual(ui.names("en"), []);
  assert.equal(ui.announcements.at(-1), "");
  click(102);
  assert.equal(ui.taps.length, 1);
});
