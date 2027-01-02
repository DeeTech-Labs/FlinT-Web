import assert from 'node:assert/strict';
import {mock} from 'node:test';

// Compare two isolated, deterministic instances of the actual Pages module.
// Count full RGB565 reads and RGBA allocations only during synchronous delivery.
export async function checkMoves(createSpark, locale) {
    let tick = 0;
    const single = await createSpark(() => tick);
    const grouped = await createSpark(() => tick);
    const start = Date.UTC(2026, 0, 1, 12);
    const pixels = 280 * 240;
    const interval = 15;
    const move = (x, y) => ({type: 'move', x, y});
    const down = (x, y) => ({type: 'down', x, y});
    const up = (x, y) => ({type: 'up', x, y});
    let previousToken = null, lastSingleToken = null;
    function batch(...actions) {
        let expected, actual;
        const before = tick;
        for (const action of actions) {
            tick += interval;
            expected = single.frame(start + tick, 0, locale, action);
        }
        tick = before;
        const reads = mock.method(Uint16Array.prototype, 'subarray');
        const buffers = mock.method(globalThis, 'Uint8ClampedArray');
        try {
            for (const [i, action] of actions.entries()) {
                tick += interval;
                if (i === actions.length - 1)
                    actual = grouped.frame(start + tick, 0, locale, action);
                else {
                    assert.equal(grouped.move(start + tick, 0, locale, action), undefined);
                    // Check before the endpoint gets a chance to invalidate it.
                    if (previousToken) {
                        assert.equal(grouped.presented(previousToken), false);
                        assert.equal(grouped.failed(previousToken), false);
                    }
                }
            }
            assert.equal(reads.mock.calls.filter(({arguments: [a, b]}) => b - a === pixels).length, 1);
            assert.deepEqual(buffers.mock.calls.map(call => call.arguments[0]), [pixels * 4]);
        } finally {
            mock.restoreAll();
        }
        // Includes pixels, chooser, alarm, active/foreground IDs and wake deadline.
        assert.deepEqual(actual, expected);
        previousToken = actual.acknowledgement;
        lastSingleToken = expected.acknowledgement;
        return actual;
    }
    batch(down(20, 50));
    batch(move(21, 50), move(23, 50), move(24, 50));
    batch(move(25, 50), up(26, 50));
    batch(down(16, 16));
    batch(move(14, 14), {type: 'cancel'});
    function tap(x, y) {
        batch(down(x, y));
        return batch(up(x, y));
    }
    function launcher() {
        batch(down(250, 120));
        let state = batch(move(220, 120), move(90, 120), up(30, 120));
        for (let i = 0; i < 80 && state.foreground !== 'system.launcher'; ++i)
            state = batch(undefined);
        assert.equal(state.foreground, 'system.launcher');
    }
    launcher();
    // Crossing the row boundary and coming back must invalidate the tap.
    batch(down(139, 63));
    batch(move(139, 64), move(139, 63));
    assert.equal(batch(up(139, 63)).foreground, 'system.launcher');

    batch({type: 'home'});
    batch(down(140, 120));
    tick += 600;
    const current = batch(move(140, 120), up(140, 120)).chooser;
    assert.equal(current.id, 'system.clock');
    batch(down(240, 90));
    const next = batch(move(180, 90), move(120, 90), up(82, 90)).chooser;
    assert.notEqual(next.id, current.id);
    assert.equal(next.action, 'apply');
    assert.equal(batch({type: 'home'}).chooser, null);

    // A manual clock confirmation is still awaiting presentation on touch down.
    batch(down(142, 10));
    batch(move(145, 36), up(150, 90));
    assert.equal(tap(200, 190).foreground, 'system.settings');
    tap(120, 75);
    tap(140, 187);
    tap(225, 140);
    tap(195, 200);
    const old = batch(down(140, 140)).acknowledgement;
    assert.ok(old);
    const fresh = batch(move(141, 140), up(141, 140)).acknowledgement;
    assert.ok(fresh);
    assert.notEqual(fresh, old);
    assert.equal(single.presented(lastSingleToken), true);
    assert.equal(grouped.presented(fresh), true);
    assert.equal(grouped.presented(fresh), false);
    batch({type: 'home'});

    // Find the timer without assuming the order of the factory packages.
    let app;
    for (let row = 0; row < 5; ++row) {
        launcher();
        if (row === 4) {
            batch(down(120, 190));
            batch(move(120, 130), up(120, 80));
            for (let i = 0; i < 30; ++i) batch(undefined);
        }
        app = tap(140, 36 + Math.min(row, 3) * 56).foreground;
        if (app === 'system.timer') break;
        batch({type: 'home'});
    }
    assert.equal(app, 'system.timer');
    assert.equal(tap(50, 140).alarmRinging, false);
    const expires = tick + 60000;
    batch({type: 'home'});
    // Start 1 ms before expiry so the alert arrives on the intermediate move.
    tick = expires - interval - 1;
    assert.equal(batch(down(140, 120)).alarmRinging, false);
    assert.equal(batch(move(141, 120), up(141, 120)).alarmRinging, true);
    assert.equal(tap(210, 190).alarmRinging, false);

    assert.throws(() => grouped.move(start + tick, 0, locale, {type: 'up'}), RangeError);
    const original = locale;
    const other = locale === 'ru' ? 'en' : 'ru';
    batch(down(140, 120));
    locale = other;
    const cancelled = batch(move(141, 120), up(141, 120));
    assert.equal(cancelled.chooser, null);
    // Language changes invalidate the old contact. A fresh one can start immediately.
    batch(down(140, 120));
    tick += 600;
    assert.ok(batch(up(140, 120)).chooser);
    assert.throws(() => grouped.render(grouped.faces[0], start + tick, 0, locale), /separate/);
    console.log(original, 'chooser, alarm, ACK and grouped pixels match single frames, one conversion per batch');
}
