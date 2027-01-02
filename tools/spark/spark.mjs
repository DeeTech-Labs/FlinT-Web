// Changing the entry URL alone does not invalidate failed dependency imports.
const retry = new URL(import.meta.url).searchParams.get('retry');
const suffix = /^[1-9][0-9]*$/.test(retry) ? '?retry=' + retry : '';

export async function createSpark() {
    const [{default: init}, {sdk, version, faces}] = await Promise.all([
        import('./core.mjs' + suffix),
        import('./selection.mjs' + suffix),
    ]);
    const core = suffix
        ? await init({locateFile: path => new URL(path + suffix, import.meta.url).href})
        : await init();
    const start = core._spark_pixels() / 2;
    function render(id, utcMs, offsetMinutes, locale) {
        const face = faces.indexOf(id);
        if (face < 0 || !['ru', 'en'].includes(locale))
            throw new RangeError('Unknown Spark watchface or locale');
        if (!Number.isInteger(utcMs) || utcMs < 1700000000000 || utcMs >= 4102444801000 ||
            !Number.isInteger(offsetMinutes) || offsetMinutes < -720 || offsetMinutes > 840)
            throw new RangeError('Invalid Spark time or UTC offset');
        const nextWakeMs = core._spark_render(face, utcMs, offsetMinutes, Number(locale === 'ru'));
        if (nextWakeMs <= utcMs)
            throw new Error(`Spark Core render failed (${nextWakeMs})`);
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
        return {rgba, nextWakeMs};
    }
    return Object.freeze({sdk, version, faces, render});
}
