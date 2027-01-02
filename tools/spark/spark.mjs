// Changing the entry URL alone does not invalidate failed dependency imports.
const retry = new URL(import.meta.url).searchParams.get('retry');
const suffix = /^[1-9][0-9]*$/.test(retry) ? '?retry=' + retry : '';

export async function createSpark(monotonic = () => performance.now()) {
    const [{default: init}, {sdk, version, faces}] = await Promise.all([
        import('./core.mjs' + suffix),
        import('./selection.mjs' + suffix),
    ]);
    const core = suffix
        ? await init({locateFile: path => new URL(path + suffix, import.meta.url).href})
        : await init();
    const start = core._spark_pixels() / 2;
    const events = ['down', 'move', 'up', 'cancel', 'blur', 'focus'];
    let pressed = false;
    let focused = true;
    const quickFaces = Object.freeze(faces.filter(id => id !== 'system.clock'));
    let previousId;
    let previousTick;
    let previousLocale;
    let interactive;
    let pending = null;

    function timestamp() {
        const tick = Math.floor(monotonic());
        if (!Number.isSafeInteger(tick) || tick < 0 || tick < previousTick)
            throw new RangeError('Invalid monotonic Spark time');
        return tick;
    }

    function acknowledge(token, presented) {
        if (pending === null || token !== pending) return false;
        const tick = timestamp();
        pending = null;
        const accepted = core._spark_ack(Number(presented), tick - previousTick);
        previousTick = tick;
        return Boolean(accepted);
    }

    function switchScreen(face) {
        const input = pressed ? events.indexOf('cancel') + 1 : 0;
        pressed = false;
        return {face, input};
    }

    function normalize(action) {
        if (action === undefined) return {};
        const type = action?.type;
        if (type === 'home') return switchScreen(-2);
        if (type === 'power') return switchScreen(-3);
        if (type === 'select') {
            const face = faces.indexOf(action.id);
            if (face < 0) throw new RangeError('Unknown Spark watchface');
            return switchScreen(face);
        }
        const input = events.indexOf(type) + 1;
        if (!input) throw new RangeError('Unknown Spark input');
        if (type === 'blur' || type === 'focus') {
            const focus = type === 'focus';
            if (focus === focused) return {};
            focused = focus;
            pressed = false;
            return {input};
        }
        // A release from an old contact cannot activate the next screen.
        if (!focused || (type === 'down' ? pressed : !pressed)) return {};
        if (type === 'cancel') {
            pressed = false;
            return {input};
        }
        const {x, y} = action;
        if (!Number.isInteger(x) || !Number.isInteger(y) ||
            x < 0 || x >= 280 || y < 0 || y >= 240)
            throw new RangeError('Invalid Spark coordinates');
        pressed = type !== 'up';
        return {input, x, y};
    }

    function advance(demo, utcMs, offsetMinutes, locale, action) {
        if (!['ru', 'en'].includes(locale))
            throw new RangeError('Unknown Spark locale');
        if (!Number.isInteger(utcMs) || utcMs < 1700000000000 || utcMs >= 4102444801000 ||
            !Number.isInteger(offsetMinutes) || offsetMinutes < -720 || offsetMinutes > 840)
            throw new RangeError('Invalid Spark time or UTC offset');
        if (interactive !== undefined && interactive !== demo)
            throw new Error('Use separate Spark instances for preview and demo');
        const tick = timestamp();
        const elapsed = tick - (previousTick ?? tick);
        // Do not forward a release (or start a contact) across languages.
        const changing = previousLocale !== undefined && previousLocale !== locale;
        if (changing && ['down', 'move', 'up'].includes(action?.type))
            action = undefined;
        const event = changing && !action ? switchScreen(-1) : normalize(action);
        const {face = -1, input = 0, x = 0, y = 0} = event;
        pending = null;
        interactive = demo;
        const wake = core._spark_render(face, utcMs, elapsed, offsetMinutes, Number(locale === 'ru'),
            input, x, y, Number(demo));
        if (wake < 0)
            throw new Error(`Spark Core render failed (${wake})`);
        previousTick = tick;
        previousLocale = locale;
        return wake || null;
    }

    // Intermediate samples advance the same interactive session and invalidate
    // its prior token. Only a displayed frame may receive a new token.
    function move(utcMs, offsetMinutes, locale, action) {
        if (action?.type !== 'move') throw new RangeError('Expected an intermediate move');
        advance(true, utcMs, offsetMinutes, locale, action);
    }

    function draw(demo, utcMs, offsetMinutes, locale, action) {
        const nextWakeMs = advance(demo, utcMs, offsetMinutes, locale, action);
        const activeId = faces[core._spark_face()];
        const foreground = core.UTF8ToString(core._spark_foreground());
        const pixels = core.HEAPU16.subarray(start, start + 280 * 240);
        const rgba = new Uint8ClampedArray(280 * 240 * 4);
        let i = 0;
        // Match ignite-run's integer RGB565 expansion, including truncation.
        for (const pixel of pixels) {
            rgba[i++] = Math.floor((pixel >> 11) * 255 / 31);
            rgba[i++] = Math.floor(((pixel >> 5) & 63) * 255 / 63);
            rgba[i++] = Math.floor((pixel & 31) * 255 / 31);
            rgba[i++] = 255;
        }
        previousId = foreground === activeId ? activeId : undefined;
        const result = {rgba, nextWakeMs, activeId, foreground};
        if (demo) {
            const chooser = core._spark_chooser();
            result.chooser = chooser ? JSON.parse(core.UTF8ToString(chooser)) : null;
            // Identity binds the token to this instance and this exact draw.
            if (focused && core._spark_pending()) pending = Object.freeze({});
            result.acknowledgement = pending;
            result.alarmRinging = Boolean(core._spark_alarm());
        }
        return result;
    }
    function frame(utcMs, offsetMinutes, locale, action) {
        return draw(true, utcMs, offsetMinutes, locale, action);
    }
    function render(id, utcMs, offsetMinutes, locale) {
        if (!faces.includes(id)) throw new RangeError('Unknown Spark watchface');
        return draw(false, utcMs, offsetMinutes, locale,
            previousId === id ? undefined : {type: 'select', id});
    }
    return Object.freeze({sdk, version, faces: quickFaces, demoFaces: faces, render, frame, move,
        presented: token => acknowledge(token, true),
        failed: token => acknowledge(token, false),
    });
}
