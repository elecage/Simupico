// JavaScript side of simhost.h. `Module.host` is the board model; see
// ../web/src/board or the headless one in tests/headless.mjs.
addToLibrary({
    js_advance: (now) => Module.host.advance(now),
    js_pins: (now) => Module.host.pins(now),
    js_uart_tx: (at, id, pin, baud, byte) => Module.host.uartTx(at, id, pin, baud, byte),
    js_net: (pin) => Module.host.netOf(pin),
    js_pwm: (now, pin, hz, duty) => Module.host.pwm(now, pin, hz, duty),
    js_adc: (now, ch) => Module.host.adc(now, ch),
    js_i2c: (now, id, scl, sda, hz, addr, flags, buf, len) =>
        Module.host.i2c(now, { id, scl, sda, hz }, addr, flags, HEAPU8.subarray(buf, buf + len)),
    js_spi: (now, id, sck, mosi, miso, hz, mode, src, dst, len) =>
        Module.host.spi(now, { id, sck, mosi, miso, hz, mode }, HEAPU8.subarray(src, src + len), dst ? HEAPU8.subarray(dst, dst + len) : null),
    js_bitstream: (now, pin, timing, buf, len) =>
        Module.host.bitstream(now, pin, HEAPU32.subarray(timing >> 2, (timing >> 2) + 4), HEAPU8.subarray(buf, buf + len)),
    js_stdout: (p, len) => Module.host.stdout(HEAPU8.slice(p, p + len)),

    js_wifi: (now, what, p, len) => Module.host.wifi(now, what, HEAPU8.slice(p, p + len)),
    js_wifi_stations: (p, max) => {
        const macs = Module.host.wifiStations().slice(0, max);
        macs.forEach((mac, i) => HEAPU8.set(mac, p + 6 * i));
        return macs.length;
    },
    js_ble: (now, what, p, len) => Module.host.ble(now, what, HEAPU8.slice(p, p + len)),
    js_net_tx: (now, itf, p, len) => Module.host.netTx(now, itf, HEAPU8.slice(p, p + len)),
    js_net_next: (now) => Module.host.netNext(now),
    js_net_rx: (now, p, max) => {
        const got = Module.host.netRx(now);
        if (!got || got.data.length > max) {
            return 0;
        }
        HEAPU8.set(got.data, p);
        return got.kind << 16 | got.data.length;
    },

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
