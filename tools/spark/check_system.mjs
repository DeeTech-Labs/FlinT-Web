import assert from 'node:assert/strict';

// Replay the same finger path, RTC seed and display completions in both engines.
// The timestamps supplied by the browser deliberately jump during editing.
export async function checkSystem(createSpark, replay, verifyReplay) {
    const start = Date.UTC(2025, 0, 1, 10, 10, 30, 250);
    let oldToken;
    for (const language of ['ru', 'en']) {
        let tick = 0, utc = start, offset = 180, locale = language;
        const demo = await createSpark(() => tick);
        const trace = [], frames = [];
        let state;
        function step(type, x = 0, y = 0, dt = 20, delivered = type) {
            tick += dt;
            utc += dt;
            const input = ['down', 'move', 'up', 'cancel', 'blur', 'focus'].indexOf(delivered) + 1;
            const face = type === 'power' ? -3 : type === 'home' ? -2 : -1;
            trace.push([face, utc, dt, offset, Number(locale === 'ru'), input, x, y].join(' '));
            state = demo.frame(utc, offset, locale, type && {type, x, y});
            frames.push(state);
            return state;
        }
        function ack(success, delay = 37) {
            const token = state.acknowledgement;
            assert.ok(token);
            tick += delay;
            utc += delay;
            assert.ok(success ? demo.presented(token) : demo.failed(token));
            assert.equal(demo.presented(token), false);
            assert.equal(demo.failed(token), false);
            trace.push([success ? -4 : -5, utc, delay, offset, Number(locale === 'ru'), 0, 0, 0].join(' '));
        }
        function tap(x, y) {
            step('down', x, y);
            step('up', x, y);
        }
        function panel() {
            step('down', 142, 10);
            step('move', 145, 36);
            step('up', 150, 90);
        }
        function editor() {
            panel();
            tap(200, 190);
            assert.equal(state.foreground, 'system.settings');
            tap(120, 75);
            tap(140, 187);
            tap(225, 140); // Minute + 1
            tap(195, 200); // Confirmation
            assert.ok(state.acknowledgement);
        }
        const initial = step(undefined, 0, 0, 0);
        assert.equal(initial.nextWakeMs, start + 29750);
        panel();
        assert.notDeepEqual(state.rgba, initial.rgba);
        step('down', 220, 190);
        step('up', 80, 190);
        const tools = state;
        tap(188, 130);
        const locked = state;
        assert.notDeepEqual(locked.rgba, tools.rgba);
        step('down', 140, 180);
        step('cancel', 0, 0, 2100);
        step('up', 140, 180, 20, null);
        assert.deepEqual(state.rgba, locked.rgba);
        assert.deepEqual(step('power').rgba, tools.rgba);
        assert.deepEqual(step('home').rgba, initial.rgba);

        editor();
        if (oldToken) {
            assert.equal(demo.presented(oldToken), false);
            assert.equal(demo.failed(oldToken), false);
        }
        assert.equal(demo.presented({...state.acknowledgement}), false);
        const stale = state.acknowledgement;
        utc += 3600000;
        offset = -300;
        step();
        assert.equal(demo.presented(stale), false);
        assert.equal(demo.failed(stale), false);
        tap(140, 140); // Never presented
        assert.ok(state.acknowledgement);
        ack(false);
        assert.equal(step().acknowledgement, null);
        assert.deepEqual(step('home').rgba, initial.rgba);

        editor();
        const dismissed = state.acknowledgement;
        step('home');
        assert.equal(demo.presented(dismissed), false);
        editor();
        const hidden = state.acknowledgement;
        assert.equal(step('blur').acknowledgement, null);
        assert.equal(demo.presented(hidden), false);
        step('focus');
        step('home');

        editor();
        const question = state;
        ack(true, 250);
        step('down', 140, 140, 0); // Same instant as actual display completion
        step('up', 140, 140);
        assert.deepEqual(state.rgba, question.rgba);
        step('down', 140, 140);
        step('cancel');
        step('up', 140, 140, 20, null);
        assert.deepEqual(state.rgba, question.rgba);
        tap(140, 140);
        assert.notDeepEqual(state.rgba, question.rgba);
        const applied = tick;
        utc -= 7200000;
        step('home');
        const expected = (await createSpark()).frame(Date.UTC(2025, 0, 1, 10, 11), 180, language);
        assert.deepEqual(state.rgba, expected.rgba);
        assert.equal(state.nextWakeMs - utc, 60000 - (tick - applied));
        step(undefined, 0, 0, 60000 - (tick - applied));
        const later = (await createSpark()).frame(Date.UTC(2025, 0, 1, 10, 12), 180, language);
        assert.deepEqual(state.rgba, later.rgba);

        editor();
        const untranslated = state.acknowledgement;
        locale = language === 'ru' ? 'en' : 'ru';
        step();
        assert.equal(demo.presented(untranslated), false);
        step('home');
        step('down', 125, 110);
        locale = language;
        step(undefined, 0, 0, 20, 'cancel'); // No explicit cancel from the browser.
        const translated = state;
        step('up', 125, 110, 800, null);
        assert.equal(state.foreground, 'system.clock');
        assert.deepEqual(state.rgba, translated.rgba);
        editor();
        oldToken = state.acknowledgement; // Reset with a still outstanding confirmation.
        const draws = trace.filter(line => !/^-([45]) /.test(line));
        verifyReplay(replay(trace), draws, frames, demo.demoFaces, () => true);
        console.log(language, 'panel, touch lock, PWR, manual RTC, cancellation and frame ownership passed');
    }
}
