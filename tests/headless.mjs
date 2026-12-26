// Runs a program on the simulated board without a page, in virtual time.
const { default: createSimupico } = await import(`../port/${process.env.SIMUPICO_BUILD ?? "build"}/simupico.mjs`);

/** The simplest board: nothing attached, pins follow their drivers and pulls. */
export class BareHost {
    constructor(files, limitNs) {
        this.files = files;
        this.limitNs = limitNs;
        this.out = "";
        this.done = new Promise((resolve) => (this.finish = resolve));
        this.decoder = new TextDecoder();
        this.calls = { pins: 0, i2c: 0, spi: 0, yield: 0, bitstream: 0 };
        this.led = [];
        this.pwms = new Map();
    }
    get pinWords() {
        const at = this.module._sim_pins >> 2;
        return this.module.HEAPU32.subarray(at, at + 6);
    }
    advance() { return Infinity; }
    pins(now) {
        this.calls.pins++;
        const w = this.pinWords;
        w[4] = ((w[0] & w[1]) | (~w[1] & w[2])) & 0x3fffffff;
        if ((this.led.at(-1)?.[1] ?? 0) !== w[5]) {
            this.led.push([now / 1e6, w[5]]);
        }
        return Infinity;
    }
    uartTx() { return Infinity; }
    pwm(now, pin, hz, duty) { this.pwms.set(pin, { hz, duty }); }
    adc(now, ch) { return ch === 4 || ch === 8 ? 890 : 2048; }
    i2c() { this.calls.i2c++; return -1; }
    spi(now, bus, src, dst) { this.calls.spi++; dst?.fill(0xff); }
    bitstream() { this.calls.bitstream++; }
    stdout(bytes) {
        const text = this.decoder.decode(bytes, { stream: true });
        this.out += text;
        // Back at the prompt: the program has ended.
        if (this.out.endsWith("\r\n>>> ")) this.finish("prompt");
    }
    yield(now) {
        this.calls.yield++;
        this.now = now;
        if (now >= this.limitNs) {
            this.finish("time");
            return new Promise(() => {});
        }
        return this.limitNs;
    }
    reboot(cause) { this.finish(`reboot ${cause}`); }
}

const enc = (s) => (typeof s === "string" ? new TextEncoder().encode(s) : s);

export async function run(files, { seconds = 5, Host = BareHost } = {}) {
    const host = new Host(Object.entries(files).map(([path, data]) => ({ path, data: enc(data) })), seconds * 1e9);
    const module = await createSimupico({ host });
    host.module = module;
    const started = performance.now();
    let failure;
    module.ccall("sim_main", null, ["number", "number"], [1, 12345], { async: true })
        .catch((e) => { failure = e; host.finish("crash"); });
    const end = await host.done;
    return { end, out: host.out, host, failure, wallMs: performance.now() - started };
}
