import assert from 'node:assert/strict';
import {checkSystem} from './check_system.mjs';
import {execFileSync} from 'node:child_process';
import {cpSync, mkdtempSync, rmSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

const stage = join(process.argv[2], '..');
const {createSpark} = await import(pathToFileURL(join(process.argv[2], 'spark.mjs')));
const start = Date.UTC(2025, 0, 1, 10, 10);
function replay(trace, args = []) {
    const dir = mkdtempSync(join(stage, 'replay-'));
    try {
        for (const folder of ['factory', 'examples'])
            cpSync(join(stage, folder), join(dir, folder), {recursive: true});
        return execFileSync(join(stage, 'reference/reference'), args, {
            cwd: dir, input: trace.join('\n') + '\n', maxBuffer: 24 * 1024 * 1024,
        });
    } finally {
        rmSync(dir, {recursive: true, force: true});
    }
}

function verifyReplay(bytes, trace, frames, faces, comparePixels) {
    let pos = 0;
    for (const [i, frame] of frames.entries()) {
        const eol = bytes.indexOf(10, pos);
        assert.ok(eol >= pos);
        const header = [frame.nextWakeMs ?? 0, faces.indexOf(frame.activeId), frame.foreground,
            Number(frame.acknowledgement !== null), Number(frame.alarmRinging)];
        assert.equal(bytes.toString('ascii', pos, eol), header.join(' '), trace[i]);
        pos = eol + 1;
        const end = bytes.indexOf(10, pos);
        assert.ok(end >= pos);
        const native = JSON.parse(bytes.toString('utf8', pos, end));
        pos = end + 1;
        // Directory order can change both the ordinal and the adjacent face.
        for (const choice of [native, frame.chooser]) {
            if (choice === null) continue;
            assert.ok(faces.includes(choice.id));
            assert.ok(choice.name.length > 0);
            assert.equal(choice.count, faces.length);
            assert.ok(Number.isInteger(choice.index) && choice.index >= 1 && choice.index <= choice.count);
            assert.equal(choice.error, null);
        }
        if (frame.chooser === null) {
            assert.equal(native, null, trace[i]);
        } else {
            assert.ok(native);
            for (const key of ['selected', 'preview', 'action', 'count', 'error'])
                assert.equal(native[key], frame.chooser[key], trace[i]);
            if (frame.chooser.selected || comparePixels(i)) {
                assert.equal(native.id, frame.chooser.id);
                assert.equal(native.name, frame.chooser.name);
            }
        }
        if (comparePixels(i)) {
            for (let j = 0; j < frame.rgba.length; j += 4) {
                const pixel = bytes.readUInt16LE(pos + j / 2);
                const rgb = frame.rgba;
                const restored = Math.round(rgb[j] * 31 / 255) * 2048 +
                    Math.round(rgb[j + 1] * 63 / 255) * 32 + Math.round(rgb[j + 2] * 31 / 255);
                if (pixel !== restored) assert.fail(`frame ${i}, pixel ${j / 4} differs`);
            }
        }
        pos += 280 * 240 * 2;
    }
    assert.equal(pos, bytes.length);
}

for (const lang of ['ru', 'en']) {
    let now = start;
    let monotonic = 0;
    const demo = await createSpark(() => monotonic);
    let state;
    const trace = [];
    const frames = [];
    function step(action, delay = 0, ignored = false, correction = 0) {
        monotonic += delay;
        now += delay + correction;
        state = demo.frame(now, 0, lang, action);
        assert.ok(state.nextWakeMs === null || state.nextWakeMs >= now);
        const kinds = ['down', 'move', 'up', 'cancel', 'blur', 'focus'];
        const input = ignored ? 0 : kinds.indexOf(action?.type) + 1;
        const face = action?.type === 'home' ? -2 : demo.demoFaces.indexOf(action?.id);
        trace.push([face, now, delay, 0, Number(lang === 'ru'),
            input, action?.x ?? 0, action?.y ?? 0].join(' '));
        frames.push(state);
        return state;
    }
    function tap(x, y) {
        step({type: 'down', x, y});
        step({type: 'up', x, y}, 30);
    }
    function swipe(x, y, endX, endY) {
        step({type: 'down', x, y});
        step({type: 'move', x: endX, y: endY}, 65);
        step({type: 'up', x: endX, y: endY}, 40);
    }
    const stock = 'system.clock';
    const [essential] = demo.demoFaces;
    assert.equal(step().activeId, stock);
    assert.equal(state.chooser, null);
    step({type: 'down', x: 140, y: 120});
    step({type: 'up', x: 140, y: 120}, 600);
    const current = state.chooser;
    assert.ok(current);
    assert.deepEqual(current, {
        id: stock, name: 'FlinT Spark', index: current.index, count: demo.demoFaces.length,
        selected: true, action: 'done', preview: false, error: null,
    });
    tap(140, 150);
    assert.deepEqual(state.chooser, {...current, preview: true});
    tap(140, 120);
    assert.deepEqual(state.chooser, current);
    tap(207, 204);
    assert.equal(state.chooser, null);
    step({type: 'down', x: 140, y: 120});
    step({type: 'up', x: 140, y: 120}, 600);
    tap(28, 28);
    assert.equal(state.chooser, null);
    step({type: 'select', id: essential});
    const down = {type: 'down', x: 120, y: 110};
    for (const jump of [-100, 3600000]) {
        step(undefined, 0, false, start - now);
        step(down);
        const released = step({...down, type: 'up'}, 50, false, jump - 50);
        const reference = (await createSpark()).render(essential, start + monotonic, 0, lang);
        assert.deepEqual(released.rgba, reference.rgba);
        assert.equal(released.nextWakeMs - now, 60000 - monotonic);
    }
    const first = step(undefined, 0, false, start - now);
    assert.equal(step(down).nextWakeMs, now + 600);
    assert.deepEqual(step(undefined, 599).rgba, first.rgba);
    step({type: 'cancel'});
    assert.deepEqual(step(undefined, 10).rgba, first.rgba);
    step(down);
    step({type: 'blur'}, 100);
    step(down, 0, true);
    assert.deepEqual(step(undefined, 700).rgba, first.rgba);
    step({type: 'focus'});
    step(down);
    const chooser = step(undefined, 600);
    // Native readdir and MEMFS can enumerate installed faces and launcher
    // rows differently. Compare full images only for order-independent views.
    const chooserStart = frames.length - 1;
    assert.ok(!Buffer.from(chooser.rgba).equals(Buffer.from(first.rgba)));
    step({type: 'up', x: 120, y: 110});
    const original = state.chooser;
    assert.equal(original.id, essential);
    tap(252, 90);
    const next = state.chooser;
    assert.equal(next.index, original.index % original.count + 1);
    assert.notEqual(next.id, essential);
    assert.equal(next.selected, false);
    assert.equal(next.action, 'apply');
    tap(28, 90);
    assert.deepEqual(state.chooser, original);
    swipe(240, 90, 82, 91);
    assert.deepEqual(state.chooser, next);
    assert.equal(state.activeId, essential);
    const restored = frames.length;
    assert.deepEqual(step({type: 'home'}).rgba, first.rgba);
    assert.equal(state.foreground, essential);
    assert.equal(state.chooser, null);
    step(down);
    step({...down, type: 'up'}, 600);
    swipe(240, 90, 82, 91);
    tap(70, 204);
    assert.equal(state.chooser.id, stock);
    assert.equal(state.chooser.selected, false);
    assert.equal(state.chooser.action, 'apply');
    const stockIndex = frames.length - 1;
    tap(207, 204);
    assert.equal(state.chooser, null);
    assert.equal(state.activeId, stock);
    assert.deepEqual(state.rgba, (await createSpark()).frame(now, 0, lang).rgba);
    const edgeStart = frames.length;
    swipe(268, 120, 80, 120);
    for (let i = 0; i < 80 && state.foreground === stock; i++) {
        assert.ok(state.nextWakeMs !== null && state.nextWakeMs <= now + 100);
        step(undefined, state.nextWakeMs - now);
    }
    assert.equal(state.foreground, 'system.launcher');
    swipe(140, 235, 140, 150);
    assert.equal(state.foreground, stock);
    verifyReplay(replay(trace), trace, frames, demo.demoFaces, i =>
        i < chooserStart || i === restored || (i >= stockIndex && i < edgeStart) || i === frames.length - 1);
    console.log(lang, 'hold, cancel, focus, stock, launcher and home passed');
}

// An initially hidden tab must not start a hold or keep old input on resume.
let hiddenTick = 0;
const offscreen = await createSpark(() => hiddenTick);
const stock = offscreen.frame(start, 0, 'en', {type: 'blur'});
const down = {type: 'down', x: 160, y: 100};
assert.deepEqual(offscreen.frame(start, 0, 'en', down), stock);
const resumed = offscreen.frame(start + 1000, 0, 'en', {type: 'focus'});
assert.deepEqual(resumed.rgba, stock.rgba);
assert.equal(resumed.nextWakeMs, stock.nextWakeMs + 1000);
assert.throws(() => offscreen.frame(start, 0, 'en', {...down, x: 280}), RangeError);
assert.throws(() => offscreen.frame(start, 0, 'en', {...down, y: -1}), RangeError);
assert.throws(() => offscreen.frame(start, 0, 'en', {type: 'launch'}), RangeError);
assert.throws(() => offscreen.frame(start, 0, 'en', {type: 'select', id: 'system.launcher'}), RangeError);
const held = offscreen.frame(start + 1000, 0, 'en', down);
hiddenTick += 600;
const picker = offscreen.frame(held.nextWakeMs, 0, 'en');
const russian = offscreen.frame(held.nextWakeMs, 0, 'ru');
assert.ok(!Buffer.from(picker.rgba).equals(Buffer.from(russian.rgba)));
assert.ok(picker.chooser);
assert.deepEqual(russian.chooser, picker.chooser);
const selected = offscreen.frame(held.nextWakeMs, 0, 'ru', {type: 'select', id: 'flint.face.mono'});
assert.equal(selected.activeId, 'flint.face.mono');
assert.equal(selected.chooser, null);
assert.deepEqual(offscreen.frame(held.nextWakeMs, 0, 'ru', {type: 'up', x: 160, y: 100}), selected);
assert.deepEqual((await createSpark()).frame(start, 0, 'en'), stock);
console.log('Hidden startup, locale switch, radio selection and fresh reset passed');

// Exercise each visible app, regardless of MEMFS enumeration order. The
// chooser keeps the launcher as its foreground until a face is applied.
const opened = new Set();
for (let row = 0; row < 5; ++row) {
    let now = start + 20000;
    let tick = 0;
    const trace = [];
    const frames = [];
    let demo = await createSpark(() => tick);
    let state;
    function input(type, x = 0, y = 0, dt = 0, correction = 0) {
        now += dt + correction;
        tick += dt;
        const kind = ['down', 'move', 'up'].indexOf(type) + 1;
        trace.push([type === 'home' ? -2 : -1, now, dt, 0, 0, kind, x, y].join(' '));
        state = demo.frame(now, 0, 'en', type && {type, x, y});
        frames.push(state);
    }
    function swipe(x, y, endX, endY) {
        input('down', x, y);
        input('move', endX, endY, 80);
        input('up', endX, endY, 30);
        for (let i = 0; i < 100 && state.nextWakeMs !== null && state.nextWakeMs - now < 100; ++i)
            input(undefined, 0, 0, state.nextWakeMs - now);
    }
    function openRow() {
        swipe(265, 100, 45, 100);
        assert.equal(state.foreground, 'system.launcher');
        if (row === 4) swipe(120, 190, 120, 80);
        const y = 36 + Math.min(row, 3) * 56;
        input('down', 140, y);
        input('up', 140, y, 50);
    }
    input();
    openRow();
    const app = state.foreground;
    if (app !== 'system.launcher') assert.equal(state.chooser, null);
    opened.add(app);
    if (app === 'system.alarms') {
        const index = trace.length;
        function tap(x, y) {
            input('down', x, y);
            input('up', x, y, 25);
        }
        tap(140, 80); // Add the default 07:00 one-shot alarm.
        tap(140, 200);
        input('home');
        const untilSeven = Date.UTC(2025, 0, 2, 7) - now;
        input(undefined, 0, 0, untilSeven - 1);
        assert.equal(state.alarmRinging, false);
        input(undefined, 0, 0, 1);
        assert.equal(state.alarmRinging, true);
        const alarm = state;
        tap(210, 190);
        assert.equal(state.alarmRinging, false);
        assert.ok(!Buffer.from(state.rgba).equals(Buffer.from(alarm.rgba)));
        const actions = trace.slice(index);
        verifyReplay(replay(actions, ['--alarms']), actions, frames.slice(index),
            demo.demoFaces, () => true);
        openRow();
    }
    if (state.foreground === 'system.timer') {
        const timerIndex = trace.length;
        input('down', 50, 140);
        input('up', 50, 140, 30); // one-minute preset
        const running = state;
        const timerStart = tick;
        for (const correction of [3600000, -7200000]) {
            input(undefined, 0, 0, 100, correction);
            assert.deepEqual(state.rgba, running.rgba);
            assert.equal(state.nextWakeMs - now, 1000 - (tick - timerStart));
        }
        input(undefined, 0, 0, 59799);
        assert.equal(state.nextWakeMs - now, 1);
        const last = state;
        input(undefined, 0, 0, 1);
        assert.ok(!Buffer.from(last.rgba).equals(Buffer.from(state.rgba)));
        assert.equal(state.alarmRinging, true);
        input('down', 210, 190);
        input('up', 210, 190, 30);
        assert.equal(state.alarmRinging, false);
        const timerTrace = trace.slice(timerIndex);
        verifyReplay(replay(timerTrace, ['--timer']), timerTrace, frames.slice(timerIndex),
            demo.demoFaces, () => true);
    }
    if (state.foreground === 'system.launcher') {
        input('down', 30, 28);
        input('up', 30, 28, 30);
        assert.equal(state.chooser, null);
    } else {
        const localized = demo.frame(now, 0, 'ru');
        assert.equal(localized.foreground, state.foreground);
        assert.ok(!Buffer.from(localized.rgba).equals(Buffer.from(state.rgba)), state.foreground);
        demo.frame(now, 0, 'en');
    }
    swipe(140, 235, 140, 115);
    assert.equal(state.foreground, 'system.clock');

    // The chooser launched from the menu still reports system.launcher.
    // Check pixels as well as IDs to rule out a leftover overlay.
    for (const id of ['system.clock', 'flint.face.dusk']) {
        demo = await createSpark(() => tick);
        demo.frame(now, 0, 'en', id === 'system.clock' ? undefined : {type: 'select', id});
        openRow();
        assert.equal(state.foreground, app);
        const fromApp = trace.length;
        let started;
        if (app === 'system.launcher') {
            assert.equal(state.chooser.id, id);
            assert.equal(state.chooser.selected, true);
            assert.equal(state.chooser.action, 'apply');
            const picker = state;
            swipe(240, 90, 82, 91);
            assert.ok(!Buffer.from(picker.rgba).equals(Buffer.from(state.rgba)));
        } else if (app === 'system.timer') {
            input('down', 50, 140);
            input('up', 50, 140, 30);
            started = tick;
        }
        input('home');
        assert.equal(state.foreground, id);
        assert.equal(state.chooser, null);
        assert.equal(state.activeId, id);
        const expected = (await createSpark()).render(id, now, 0, 'en');
        assert.ok(Buffer.from(state.rgba).equals(Buffer.from(expected.rgba)), app + ' → ' + id);
        if (started !== undefined) {
            if (id === 'system.clock') {
                const actions = trace.slice(fromApp);
                verifyReplay(replay(actions, ['--timer']), actions, frames.slice(fromApp),
                    demo.demoFaces, () => true);
            }
            input(undefined, 0, 0, 1250);
            openRow();
            assert.equal(state.foreground, app);
            assert.equal(state.nextWakeMs - now, 1000 - (tick - started) % 1000);
            // The original countdown must expire exactly on its original deadline.
            input(undefined, 0, 0, 59999 - (tick - started));
            assert.equal(state.nextWakeMs - now, 1);
        }
    }
}
assert.deepEqual(opened, new Set(['system.alarms', 'system.timer', 'system.calendar',
    'system.settings', 'system.launcher']));
console.log('All factory menu entries and application locale changes passed');

// Traverse the actual installed order. Applying each candidate must update
// the external radio ID and leave the new role in place on scheduled frames.
const session = await createSpark(() => at - start);
const visited = new Set();
let at = start;
for (let page = 0; page < session.demoFaces.length; ++page) {
    function show(type, x, y, delay = 15) {
        at += delay;
        return session.frame(at, 0, 'en', {type, x, y});
    }
    show('down', 120, 120);
    show('up', 120, 120, 600);
    show('down', 240, 90);
    show('up', 82, 90, 90);
    const candidate = show('down', 207, 204).chooser;
    assert.equal(candidate.action, 'apply');
    const applied = show('up', 207, 204);
    assert.equal(applied.chooser, null);
    assert.equal(applied.activeId, candidate.id);
    visited.add(applied.activeId);
    assert.equal(applied.activeId, applied.foreground);
    assert.equal(session.frame(++at, 0, 'en').activeId, applied.activeId);
}
assert.deepEqual(visited, new Set(session.demoFaces));
console.log('All chooser selections persisted');

await checkSystem(createSpark, replay, verifyReplay);
