const { test } = require("node:test");
const assert = require("node:assert/strict");
const { matchesPackage, readSaved, openCard, closeCard, validCapabilities, updateNotice, packageLabel, permissionLabel } = require("../store.js");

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
  for (const query of ["мировое время", "World clock offsets", "Uninstalling erases", "при удалении стираются", "flint.world-clock"]) {
    assert.equal(matchesPackage(clock, "app", query, saved), true);
    assert.equal(matchesPackage(clock, "watchface", query, saved), false);
  }
});

test("closing several cards leaves Home one Back away and preserves Forward", () => {
  const catalog = new URL("https://flint.deetech.ru/store.html?q=1#main");
  const entries = [{ url: new URL("/", catalog) }, { url: catalog, state: { tab: 2 } }];
  let index = 1;
  const history = {
    get state() { return entries[index].state; },
    pushState(state, title, href) {
      entries.splice(index + 1, entries.length, { state, url: new URL(href) });
      index++;
    },
    back() { index--; },
    forward() { index++; },
  };
  for (const pkg of [timer, orbit, timer]) {
    const currentTarget = new URL("#" + pkg.id, catalog);
    let prevented = false;
    let opened = false;
    openCard({ currentTarget, button: 0, preventDefault() { prevented = true; } },
      history, () => { opened = true; });
    assert.ok(prevented && opened);
    assert.equal(entries[index].url.href, currentTarget.href);
    closeCard(history, entries[index].url);
    assert.equal(entries[index].url, catalog);
    assert.deepEqual(history.state, { tab: 2 });
  }
  history.back();
  assert.equal(entries[index].url.pathname, "/");
  history.forward();
  history.forward();
  assert.equal(entries[index].url.hash, "#flint.timer");
});

test("direct package URLs close in place and keep the query and unrelated state", () => {
  const url = new URL("https://flint.deetech.ru/store.html?q=timer#flint.timer");
  const state = { tab: 2 };
  let replacement;
  closeCard({ state, replaceState(...args) { replacement = args; } }, url);
  assert.deepEqual(replacement, [state, "", "https://flint.deetech.ru/store.html?q=timer"]);
});

test("modified, secondary and cancelled clicks retain native link behaviour", () => {
  for (const option of ["ctrlKey", "metaKey", "shiftKey", "altKey", "defaultPrevented", "button"]) {
    openCard({ button: 0, [option]: 1, preventDefault: assert.fail }, { pushState: assert.fail }, assert.fail);
  }
});

test("Device Info is searchable by both names and its exact ID", () => {
  const device = { id: "flint.device-info", name: "Device Info", type: "app", publisher: "deetech", authors: [] };
  for (const query of ["Об устройстве", "Device Info", "flint.device-info"]) {
    assert.equal(matchesPackage(device, "app", query, saved), true);
    assert.equal(matchesPackage(device, "watchface", query, saved), false);
  }
  assert.equal(matchesPackage(device, "app", "flint.device.info", saved), false);
});

test("transfer requires safe capability masks and touch bounds for World Clock", () => {
  for (const id of ["flint.timer", "flint.face.orbit", "flint.world-clock", "flint.notes"]) {
    for (const mask of [undefined, null, true, "71875", 1.5, -1, 2 ** 53]) {
      assert.equal(validCapabilities({ id, required_capabilities: mask }), false);
    }
  }
  const clock = { id: "flint.world-clock", required_capabilities: 71875 };
  assert.ok(validCapabilities(clock));
  assert.equal(validCapabilities({ ...clock, required_capabilities: 6339 }), false);
  assert.ok(validCapabilities({ ...timer, required_capabilities: 6337 }));
});

test("only apps requiring touch bounds show the localized OS update instruction", () => {
  const version = "0.3.0-preview.6";
  const app = { ...timer, required_capabilities: 71875 };
  for (const lang of ["ru", "en"]) {
    const notice = updateNotice(app, version, lang);
    assert.ok(notice.includes(version));
    assert.match(notice, lang === "ru" ? /^Если Ignite Hub.*обнови FlinT OS.*заново/ : /^If Ignite Hub.*update FlinT OS.*reconnect/);
    assert.doesNotMatch(notice, /65536|71875/);
    assert.equal(updateNotice({ ...app, required_capabilities: 6337 }, version, lang), "");
    assert.equal(updateNotice({ ...app, type: "watchface" }, version, lang), "");
  }
});

test("Device Info requires both touch bounds and preference events during transfer", () => {
  const device = { id: "flint.device-info", type: "app", required_capabilities: 202947 };
  assert.ok(validCapabilities(device));
  for (const mask of [6339, 71875, 137411, undefined, "202947"]) {
    assert.equal(validCapabilities({ ...device, required_capabilities: mask }), false);
  }
});

test("preference events take priority in the localized OS update guidance", () => {
  const app = { id: "flint.device-info", type: "app", required_capabilities: 202947 };
  const version = "0.3.0-preview.7";
  for (const lang of ["ru", "en"]) {
    const notice = updateNotice(app, version, lang);
    assert.ok(notice.includes(version));
    assert.match(notice, lang === "ru" ? /языка или режима питания.*подключись заново/ : /language or power mode changes.*reconnect/);
    assert.doesNotMatch(notice, /пальца|finger|65536|131072|202947/);
    assert.equal(updateNotice({ ...app, required_capabilities: 137411 }, version, lang), notice);
    assert.equal(updateNotice({ ...app, type: "watchface" }, version, lang), "");
  }
});

test("World Clock card and details use the package version in both languages", () => {
  const clock = { id: "flint.world-clock", type: "app", required_capabilities: 71875 };
  for (const version of [2, 3, 4]) {
    const pkg = { ...clock, version };
    assert.equal(packageLabel(pkg, "en"), "App · v" + version);
    assert.equal(packageLabel(pkg, "ru"), "Приложение · v" + version);
  }
});

test("World Clock explains manual time only for the preview that supports it", () => {
  const clock = { id: "flint.world-clock", type: "app", required_capabilities: 71875 };
  const first = "0.4.0-preview.1";
  const second = "0.4.0-preview.2";
  for (const lang of ["ru", "en"]) {
    const v3 = { ...clock, version: 3 };
    const v4 = { ...clock, version: 4 };
    assert.match(packageLabel(v3, lang), /v3$/);
    assert.match(packageLabel(v4, lang), /v4$/);
    const earlier = updateNotice(v3, first, lang);
    assert.equal(earlier, updateNotice({ ...clock, id: "flint.timer" }, first, lang));
    assert.ok(earlier.includes(first) && !earlier.includes(second));
    assert.doesNotMatch(earlier, /manual|checkpoint|Check time|вручную|Сверьте время|отметки/);

    const current = updateNotice(v4, second, lang);
    assert.ok(current.includes(second) && !current.includes(first));
    assert.match(current, lang === "ru"
      ? /вручную.*Сверьте время.*исчезнет.*из сохранённой отметки.*вернётся.*Ignite Hub.*заново/
      : /Check time.*clears.*manual.*returns after a checkpoint restore.*Ignite Hub.*reconnect/);
  }
});

const notes = { id: "flint.notes", type: "app", name: "Notes", version: 1, publisher: "deetech",
  authors: ["deexsed"], required_capabilities: 334019 };

test("Notes is searchable by title, author, ID and storage warning in both languages", () => {
  for (const query of ["Заметки без шифрования", "Notes without encryption", "flint.notes", "deexsed", "deetech",
    "удалить приложение сотрутся", "uninstalling erases"]) {
    assert.ok(matchesPackage(notes, "app", query, saved));
    assert.equal(matchesPackage(notes, "watchface", query, saved), false);
  }
  assert.equal(packageLabel(notes, "ru"), "Приложение · v1");
  assert.equal(packageLabel(notes, "en"), "App · v1");
});

test("Notes requires the reviewed mask and explains touch bounds", () => {
  assert.ok(validCapabilities(notes));
  for (const mask of [6339, 65536, 202947, 71875, 268483, 334019 + 2 ** 32]) {
    assert.equal(validCapabilities({ ...notes, required_capabilities: mask }), false);
  }
  assert.match(updateNotice(notes, "preview", "ru"), /UTF-8.*пальца.*FlinT OS.*preview.*заново/);
  assert.match(updateNotice(notes, "preview", "en"), /UTF-8.*touch bounds.*FlinT OS.*preview.*reconnect/);
});

test("Notes explains what it uses each permission for without relabelling other apps", () => {
  for (const [id, en, ru] of [
    ["input.focused", "taps", "касаний"], ["ui.render", "keyboard", "клавиатуры"],
    ["ui.navigation", "launcher", "списку приложений"], ["storage.private", "delete", "удаление"],
    ["time.timer.create", "Disable periodic updates", "Отключение периодических обновлений"],
    ["system.locale.read", "language at launch", "языка интерфейса при запуске"],
  ]) {
    for (const [lang, meaning] of [["en", en], ["ru", ru]]) {
      const label = permissionLabel(notes, id, lang);
      assert.ok(label.startsWith(id) && label.includes(meaning));
      assert.equal(permissionLabel(timer, id, lang), id);
    }
  }
});
