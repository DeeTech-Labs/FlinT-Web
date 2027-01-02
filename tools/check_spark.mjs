// Exercise the actual browser bundle before and after the Pages artifact transfer.
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { createSpark } from '../assets/spark/spark.mjs';
import { checkMoves } from './spark/check_moves.mjs';

const root = new URL('../', import.meta.url);
const files = await readdir(new URL('assets/spark/', root));
assert.deepEqual(files.sort(), ['NOTICE.txt', 'core.mjs', 'core.wasm', 'selection.mjs', 'spark.mjs']);
const read = file => readFile(new URL(file, root), 'utf8');
const downloads = await read('downloads.html');
const html = await read('spark.html');
const preview = await createSpark();
assert.match(preview.sdk, /^[a-f0-9]{40}$/);
assert.ok(downloads.includes('Flint-IgniteSDK/tree/spark-v' + preview.version +
  '" data-commit="' + preview.sdk + '"'), 'Spark demo and Downloads must use the same SDK');
assert.ok((await read('assets/spark/NOTICE.txt')).includes('Lato'));
const options = Array.from(html.matchAll(/\bvalue="(flint\.face\.[^"]+)"/g), match => match[1]);
assert.deepEqual(options, preview.faces, 'The face selector must match the bundled packages');
const now = Date.UTC(2026, 0, 1, 23, 59, 59);
for (const id of options) {
  const { rgba, nextWakeMs } = preview.render(id, now, 0, 'en');
  assert.equal(rgba.length, 280 * 240 * 4);
  assert.equal(nextWakeMs, now + 1000);
}
console.log('Verified Spark module, SDK revision, notices and watch faces:', preview.version);
for (const locale of ['ru', 'en']) await checkMoves(createSpark, locale);
