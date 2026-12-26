// JavaScript side of simhost.h. `Module.host` is the board model; see
// ../web/src/board or the headless one in tests/headless.mjs.
addToLibrary({
    js_advance: (now) => Module.host.advance(now),
    js_pins: (now) => Module.host.pins(now),
    js_uart_tx: (at, id, pin, baud, byte) => Module.host.uartTx(at, id, pin, baud, byte),
    js_pwm: (now, pin, hz, duty) => Module.host.pwm(now, pin, hz, duty),
    js_adc: (now, ch) => Module.host.adc(now, ch),
    js_i2c: (now, id, scl, sda, hz, addr, flags, buf, len) =>
        Module.host.i2c(now, { id, scl, sda, hz }, addr, flags, HEAPU8.subarray(buf, buf + len)),
    js_spi: (now, id, sck, mosi, miso, hz, mode, src, dst, len) =>
        Module.host.spi(now, { id, sck, mosi, miso, hz, mode }, HEAPU8.subarray(src, src + len), dst ? HEAPU8.subarray(dst, dst + len) : null),
    js_bitstream: (now, pin, timing, buf, len) =>
        Module.host.bitstream(now, pin, HEAPU32.subarray(timing >> 2, (timing >> 2) + 4), HEAPU8.subarray(buf, buf + len)),
    js_stdout: (p, len) => Module.host.stdout(HEAPU8.slice(p, p + len)),

    // The host answers with a number to go on at once, or a promise of one.
    js_yield__async: true,
    js_yield: (now) => Asyncify.handleSleep((wake) => {
        const next = Module.host.yield(now);
        if (typeof next === "number") {
            wake(next);
        } else {
            next.then(wake);
        }
    }),
    js_reboot__async: true,
    js_reboot: (cause, ms) => Asyncify.handleSleep(() => {
        Module.host.reboot(cause, ms);
    }),
});
