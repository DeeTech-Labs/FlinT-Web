"use strict";

// Run on the generated upload and again after the Pages job downloads it.
const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const { validCapabilities } = require("../store.js");

const root = path.resolve(__dirname, "..");
const read = name => fs.readFileSync(path.join(root, name));
const checksums = JSON.parse(read("build/store-checksums.json").toString("utf8"));
function verified(name) {
  const bytes = read(name);
  assert.equal(createHash("sha256").update(bytes).digest("hex"), checksums[name], name);
  return bytes;
}
const data = verified("store.data.js").toString("utf8");
const prefix = "globalThis.flintStore = ";
assert(data.startsWith(prefix) && data.endsWith(";\n"), "Malformed store.data.js");
const catalog = JSON.parse(data.slice(prefix.length, -2));
const tags = read("downloads.html").toString("utf8");
for (const [repo, prefix] of [["FlinT-OS", "v"], ["Flint-Flare", "v"], ["Flint-IgniteSDK", "spark-v"]]) {
  const tag = repo + "/tree/" + prefix + catalog.version;
  assert(tags.includes(tag + '"' + (repo === "Flint-IgniteSDK" ? ' data-commit="' + catalog.sdk + '"' : "")),
    "Mismatched source preview for " + repo);
}

const referenced = new Set();
function asset(url, file) {
  assert.equal(url, "./assets/store/" + file);
  referenced.add(file);
  const bytes = verified("assets/store/" + file);
  assert(bytes.length, "Empty " + file);
  return bytes;
}
asset(catalog.license, "NOTICE.txt");
const expectedIds = new Set([
  "flint.calculator", "flint.calendar", "flint.device-info", "flint.notes", "flint.stopwatch", "flint.timer", "flint.world-clock",
  "flint.face.classic", "flint.face.dashboard", "flint.face.dusk", "flint.face.ember",
  "flint.face.essential", "flint.face.midnight", "flint.face.mono", "flint.face.orbit",
  "flint.face.pulse", "flint.face.terminal",
]);
const ids = new Set();
for (const item of catalog.packages) {
  assert(expectedIds.has(item.id), "Unexpected package " + item.id);
  assert(validCapabilities(item), "Invalid required_capabilities for " + item.id);
  assert(!ids.has(item.id), "Duplicate " + item.id);
  ids.add(item.id);
  assert(item.authors.length && item.authors.every(name => name.trim()));
  if (item.id === "flint.notes") {
    assert.equal(item.publisher, "deetech");
    assert.equal(item.name, "Notes");
    assert.equal(item.type, "app");
    assert.deepEqual(item.permissions, ["input.focused", "storage.private", "system.locale.read",
      "time.timer.create", "ui.navigation", "ui.render"]);
  }
  if (item.license) asset(item.license, "Lato-LICENSE.txt");
  const bytes = asset(item.download, item.id + ".ignit");
  assert.equal(bytes.length, item.bytes, item.id);
  assert.equal(createHash("sha256").update(bytes).digest("hex"), item.sha256, item.id);
  for (const lang of ["ru", "en"]) {
    const png = asset(item.images[lang], item.id + "-" + lang + ".png");
    assert.equal(png.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
    assert.equal(png.readUInt32BE(16), 280);
    assert.equal(png.readUInt32BE(20), 240);
  }
  if (item.id === "flint.notes") {
    assert.notEqual(checksums["assets/store/flint.notes-ru.png"], checksums["assets/store/flint.notes-en.png"],
      "Notes needs localized screenshots");
  }
}
assert.deepEqual(ids, expectedIds);
assert.deepEqual(new Set(fs.readdirSync(path.join(root, "assets/store"))), referenced);
assert.equal(Object.keys(checksums).length, referenced.size + 1);
console.log("Checked %d downloads, %d localized frames and notices for %s",
  ids.size, ids.size * 2, catalog.version);
