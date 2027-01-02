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
    const move = (x, y) => ({type: 'move', x, y});
    function batch(...actions) {
        let expected, actual;
        const before = tick;
        for (const action of actions) {
            tick += 15;
            expected = single.frame(start + tick, 0, locale, action);
        }
        tick = before;
        const reads = mock.method(Uint16Array.prototype, 'subarray');
        const buffers = mock.method(globalThis, 'Uint8ClampedArray');
        try {
            for (const [i, action] of actions.entries()) {
                tick += 15;
                if (i === actions.length - 1)
                    actual = grouped.frame(start + tick, 0, locale, action);
                else
                    assert.equal(grouped.move(start + tick, 0, locale, action), undefined);
            }
            assert.equal(reads.mock.calls.filter(({arguments: [a, b]}) => b - a === pixels).length, 1);
            assert.deepEqual(buffers.mock.calls.map(call => call.arguments[0]), [pixels * 4]);
        } finally {
            mock.restoreAll();
        }
        assert.deepEqual(actual, expected);
        return actual;
    }
    batch({type: 'down', x: 20, y: 50});
    batch(move(21, 50), move(23, 50), move(24, 50));
    batch(move(25, 50), {type: 'up', x: 26, y: 50});
    batch({type: 'down', x: 16, y: 16});
    batch(move(14, 14), {type: 'cancel'});
    batch({type: 'down', x: 250, y: 120});
    let state = batch(move(220, 120), move(90, 120), {type: 'up', x: 30, y: 120});
    for (let i = 0; i < 80 && state.foreground !== 'system.launcher'; ++i)
        state = batch(undefined);
    assert.equal(state.foreground, 'system.launcher');
    // Crossing the row boundary and coming back must invalidate the tap.
    batch({type: 'down', x: 139, y: 63});
    batch(move(139, 64), move(139, 63));
    assert.equal(batch({type: 'up', x: 139, y: 63}).foreground, 'system.launcher');
    assert.throws(() => grouped.move(start + tick, 0, locale, {type: 'up'}), RangeError);
    console.log(locale, 'grouped input matches single frames, one conversion and 268800 RGBA bytes per batch');
}
