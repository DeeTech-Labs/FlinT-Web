// Integration test for the built module. No web server or package downloads.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

const [output, native, sha, version] = process.argv.slice(2);
const {createSpark} = await import(pathToFileURL(join(output, 'spark.mjs')));
const preview = await createSpark();
assert.equal(preview.sdk, sha);
assert.equal(preview.version, version);
assert.deepEqual(preview.faces, ['flint.face.essential', 'flint.face.dusk', 'flint.face.mono']);
assert.deepEqual(preview.demoFaces, [...preview.faces, 'system.clock']);
const [essential, dusk, mono] = preview.faces;
const {render} = preview;
const minute = Date.UTC(2025, 0, 1, 10, 10);
const midnight = Date.UTC(2025, 0, 2);
let count = 0;

// ignite-run starts at local time on Jan 1, 2025 and advances 33 ms per frame.
// 31 frames cross the actual second boundary, including the date change.
function compare(id, locale, offset, boundary, after) {
    const utc = boundary - offset * 60000 + (after ? 0 : -1);
    const {rgba, nextWakeMs} = render(id, utc, offset, locale);
    const label = [id, locale, offset, new Date(utc).toISOString()].join(' ');
    assert.equal(nextWakeMs, boundary - offset * 60000 + (after ? 60000 : 0), label);
    assert.ok(rgba instanceof Uint8ClampedArray);
    assert.equal(rgba.length, 280 * 240 * 4);
    const pkg = join(native, 'generated/examples', 'face-' + id.split('.').at(-1), 'sample.ignit');
    const file = join(native, 'reference.ppm');
    const time = boundary === minute ? '10:09:59' : '23:59:59';
    const result = execFileSync(join(native, 'ignite-run'), [
        pkg, after ? '31' : '1', '0', file, '--time', time, '--locale', locale,
    ]);
    assert.equal(JSON.parse(result).lua_peak_bytes, 0);
    const ppm = readFileSync(file);
    const header = Buffer.from('P6\n280 240\n255\n');
    assert.ok(ppm.subarray(0, header.length).equals(header));
    assert.equal(ppm.length, header.length + 280 * 240 * 3);
    for (let i = 0, j = header.length; i < rgba.length; i++) {
        const expected = i % 4 === 3 ? 255 : ppm[j++];
        if (rgba[i] !== expected)
            assert.fail(`${label} byte ${i}: ${rgba[i]} != ${expected}`);
    }
    count++;
    return rgba;
}

for (const locale of ['ru', 'en']) {
    for (const id of preview.faces) {
        for (const [boundary, offset] of [[minute, -285], [midnight, 60]]) {
            const before = compare(id, locale, offset, boundary, false);
            const after = compare(id, locale, offset, boundary, true);
            assert.ok(!Buffer.from(before).equals(Buffer.from(after)));
        }
    }
}

// Switch without advancing time. Old buffers remain valid after the next paint.
const first = compare(essential, 'ru', 840, minute, false);
compare(dusk, 'ru', 840, minute, false);
compare(mono, 'en', 840, minute, false);
assert.deepEqual(first, compare(essential, 'ru', 840, minute, false));
compare(dusk, 'en', -720, midnight, true);

// At one instant a change in the browser's offset alone crosses local midnight.
const sameInstant = midnight - 60000;
const early = render(mono, sameInstant, 0, 'en');
const late = render(mono, sameInstant, 1, 'en');
assert.ok(!Buffer.from(early.rgba).equals(Buffer.from(late.rgba)));
assert.equal(early.nextWakeMs, late.nextWakeMs);
assert.deepEqual(late.rgba, compare(mono, 'en', 1, midnight, true));
assert.deepEqual(early, render(mono, sameInstant, 0, 'en'));

for (const args of [
    ['flint.face.orbit', minute, 0, 'en'], ['../sample.ignit', minute, 0, 'en'],
    [new Uint8Array(1), minute, 0, 'ru'], [essential, minute, 0, 'de'],
    ...[NaN, Infinity, 0, 1699999999999, 4102444801000, minute + 0.5].map(t => [dusk, t, 0, 'en']),
    ...[undefined, '0', NaN, -721, 841, 0.5].map(n => [mono, minute, n, 'ru']),
]) assert.throws(() => render(...args), RangeError);
compare(essential, 'en', 0, minute, true);
// Separate MEMFS and clock state for concurrent previews, including the RTC limits.
const other = await createSpark();
for (const utc of [1700000000000, 4102444800999, Date.UTC(2024, 1, 29, 23, 59, 59, 999)]) {
    const frame = other.render(dusk, utc, 0, 'ru');
    assert.equal(frame.nextWakeMs, utc - utc % 60000 + 60000);
    render(essential, minute, 180, 'en');
    assert.deepEqual(other.render(dusk, utc, 0, 'ru'), frame);
}
console.log(`Spark ${version} ${sha}: ${count} exact native frames and wake times, input checks passed`);

// A module evaluation failure survives a second import of the same URL.
// Restore the real file and verify a retry bypasses both cached failures.
for (const dependency of ['core.mjs', 'selection.mjs']) {
    const dir = mkdtempSync(join(native, 'retry-'));
    try {
        for (const file of ['spark.mjs', 'selection.mjs', 'core.mjs', 'core.wasm'])
            copyFileSync(join(output, file), join(dir, file));
        const entry = pathToFileURL(join(dir, 'spark.mjs')).href;
        const damaged = join(dir, dependency);
        writeFileSync(damaged, 'throw new Error("interrupted module");\n' + readFileSync(damaged, 'utf8'));
        const load = async query => (await import(entry + query)).createSpark();
        await assert.rejects(load(''), /interrupted module/);
        copyFileSync(join(output, dependency), damaged);
        await assert.rejects(load('?retry=0'), /interrupted module/);
        await assert.rejects(load('?retry=invalid'), /interrupted module/);
        const recovered = await load('?retry=1');
        assert.deepEqual(recovered.render(dusk, minute, 0, 'ru'), render(dusk, minute, 0, 'ru'));
    } finally {
        rmSync(dir, {recursive: true, force: true});
    }
}
console.log('Recovered from cached failures of both Spark imports');
